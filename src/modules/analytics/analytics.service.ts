import { MongoBulkWriteError, ObjectId } from 'mongodb';
import {
  attempts,
  exams,
  questionStats,
  questions,
  responses,
  studentStats,
  type AttemptDoc,
  type ExamDoc,
  type ExamItem,
  type QuestionStatDoc,
  type ResponseDoc,
  type StudentStatDoc,
} from '../../db/collections.js';
import {
  CONFIG,
  FORMULA_VERSION,
  buildFacts,
  derive,
  emptyQuestionStat,
  emptyStat,
  empiricalDifficulty,
  foldAttempt,
  foldQuestion,
  pValue,
  type StatCore,
} from '../../lib/analytics.js';
import { logger } from '../../lib/logger.js';
import { isResultVisible } from '../attempts/attempts.service.js';

const FINAL = ['submitted', 'auto_submitted'] as const;

/** পুরনো স্ন্যাপশটে `topic`/`tags` নেই — মূল প্রশ্ন থেকে পূরণ (শুধু অনুপস্থিত হলে) */
async function withTopics(items: ExamItem[], subjectSlug: string): Promise<ExamItem[]> {
  const missing = items.filter((i) => i.topic === undefined).map((i) => i.questionId);
  const src = new Map<string, { topic: string | null; tags: string[] }>();
  if (missing.length) {
    const qs = await questions()
      .find({ _id: { $in: missing } }, { projection: { topic: 1, tags: 1 } })
      .toArray();
    for (const q of qs) src.set(q._id.toString(), { topic: q.topic?.trim() || null, tags: q.tags ?? [] });
  }
  return items.map((i) => {
    if (i.topic !== undefined) return { ...i, subjectSlug: i.subjectSlug ?? subjectSlug };
    const m = src.get(i.questionId.toString());
    return { ...i, subjectSlug: i.subjectSlug ?? subjectSlug, topic: m?.topic ?? null, tags: m?.tags ?? [] };
  });
}

function isAllDuplicates(e: unknown): boolean {
  if (!(e instanceof MongoBulkWriteError)) return false;
  const we = ([] as { code?: number }[]).concat(e.writeErrors as never);
  return we.length > 0 && we.every((w) => w.code === 11000);
}

/** ধাপ ১: attempt-এর প্রশ্নভিত্তিক ফ্যাক্ট (আইডেমপোটেন্ট) */
export async function recordFacts(attempt: AttemptDoc, exam: ExamDoc): Promise<void> {
  if (attempt.status === 'in_progress' || !attempt.result || attempt.analyticsFactsAt) return;
  const items = await withTopics(exam.items ?? [], exam.subjectSlug);
  if (!items.length) return;

  const drafts = buildFacts(
    items,
    attempt.answers,
    { marksPerQuestion: exam.marksPerQuestion, negativeMarking: exam.negativeMarking },
    { subjectSlug: exam.subjectSlug, attemptNo: attempt.attemptNo },
  );
  const qids = items.map((i) => i.questionId);
  const qs = await questionStats().find({ _id: { $in: qids } }, { projection: { rating: 1 } }).toArray();
  const ratings = new Map(qs.map((q) => [q._id.toString(), q.rating]));
  const now = new Date();
  const submittedAt = attempt.submittedAt ?? attempt.endsAt;

  const docs = drafts.map(
    (d): Omit<ResponseDoc, '_id'> => ({
      attemptId: attempt._id,
      examId: exam._id,
      studentId: attempt.studentId,
      attemptNo: attempt.attemptNo,
      questionId: new ObjectId(d.questionId),
      subjectSlug: d.subjectSlug,
      chapterId: d.chapterId,
      topic: d.topic,
      difficulty: d.difficulty,
      tags: d.tags,
      selectedKey: d.selectedKey,
      correctKey: d.correctKey,
      outcome: d.outcome,
      marksAwarded: d.marksAwarded,
      timeMs: d.timeMs,
      visits: d.visits,
      changes: d.changes,
      marked: d.marked,
      position: d.position,
      submittedAt,
      qRatingAtTime: ratings.get(d.questionId) ?? CONFIG.seedRating[d.difficulty],
      weight: d.weight,
      createdAt: now,
    }),
  );
  try {
    await responses().insertMany(docs as ResponseDoc[], { ordered: false });
  } catch (e) {
    if (!isAllDuplicates(e)) throw e;
  }
  await attempts().updateOne({ _id: attempt._id }, { $set: { analyticsFactsAt: now } });
}

/** ডেটাবেস ডকুমেন্ট থেকে `_id` বাদ: structuredClone ObjectId নষ্ট করে, আর replaceOne-এ `_id` বদলানো যায় না */
function stripDoc<T extends { _id?: unknown }>(doc: T): Omit<T, '_id'> {
  const { _id: _ignored, ...rest } = doc;
  void _ignored;
  return rest;
}

type CellKey = string;
const cellKey = (f: Pick<ResponseDoc, 'subjectSlug' | 'chapterId' | 'topic'>): CellKey =>
  `${f.subjectSlug}\u0000${f.chapterId}\u0000${f.topic ?? ''}`;

function statDoc(
  base: { studentId: string; subjectSlug: string; chapterId: string; topic: string | null },
  core: StatCore,
): Omit<StudentStatDoc, '_id'> {
  const d = derive(core);
  return {
    ...base,
    ...core,
    mastery: d.mastery,
    masteryEwma: d.masteryEwma,
    confidence: d.confidence,
    level: d.level,
    priority: d.priority,
    version: FORMULA_VERSION,
    updatedAt: new Date(),
  };
}

/** ধাপ ২: ফল দৃশ্যমান হলে রোলআপ (একবারই — `analyticsAppliedAt` দাবি করে) */
export async function applyRollups(attempt: AttemptDoc, exam: ExamDoc): Promise<boolean> {
  if (!attempt.analyticsFactsAt || attempt.analyticsAppliedAt) return false;
  if (!isResultVisible(exam)) return false;

  const now = new Date();
  const claimed = await attempts().findOneAndUpdate(
    { _id: attempt._id, analyticsAppliedAt: null },
    { $set: { analyticsAppliedAt: now } },
  );
  if (!claimed) return false;

  try {
    const facts = await responses().find({ attemptId: attempt._id }).toArray();
    const at = attempt.submittedAt ?? attempt.endsAt;

    const cells = new Map<CellKey, ResponseDoc[]>();
    for (const f of facts) {
      const k = cellKey(f);
      const list = cells.get(k);
      if (list) list.push(f);
      else cells.set(k, [f]);
    }

    const studentRatingByQuestion = new Map<string, number>();
    const writes = [];
    for (const list of cells.values()) {
      const first = list[0]!;
      const filter = {
        studentId: attempt.studentId,
        subjectSlug: first.subjectSlug,
        chapterId: first.chapterId,
        topic: first.topic,
      };
      const existing = await studentStats().findOne(filter);
      const prev: StatCore = existing ? stripDoc(existing) : emptyStat();
      for (const f of list) studentRatingByQuestion.set(f.questionId.toString(), prev.hardRating);
      const next = foldAttempt(prev, list, at);
      writes.push({ replaceOne: { filter, replacement: statDoc(filter, next), upsert: true } });
    }
    if (writes.length) await studentStats().bulkWrite(writes);

    // প্রশ্নের কঠিনতা শুধু প্রথম চেষ্টা থেকে (রিটেকে প্রশ্ন আগে দেখা)
    if (attempt.attemptNo === 1) {
      const ids = facts.map((f) => f.questionId);
      const existing = await questionStats().find({ _id: { $in: ids } }).toArray();
      const byId = new Map(existing.map((q) => [q._id.toString(), q]));
      const qWrites = facts.map((f) => {
        const ex = byId.get(f.questionId.toString());
        const prev = ex ? stripDoc(ex) : emptyQuestionStat(f.difficulty);
        const next = foldQuestion(prev, {
          outcome: f.outcome,
          selectedKey: f.selectedKey,
          timeMs: f.timeMs,
          studentRating: studentRatingByQuestion.get(f.questionId.toString()) ?? CONFIG.eloStart,
        });
        const doc: Omit<QuestionStatDoc, '_id'> = {
          ...next,
          subjectSlug: f.subjectSlug,
          chapterId: f.chapterId,
          topic: f.topic,
          declaredDifficulty: f.difficulty,
          pValue: pValue(next),
          empiricalDifficulty: empiricalDifficulty(next),
          updatedAt: new Date(),
        };
        return { replaceOne: { filter: { _id: f.questionId }, replacement: doc, upsert: true } };
      });
      if (qWrites.length) await questionStats().bulkWrite(qWrites);
    }
    return true;
  } catch (e) {
    // দাবি ফেরত — পরের চেষ্টায় আবার হবে
    await attempts().updateOne({ _id: attempt._id }, { $set: { analyticsAppliedAt: null } });
    throw e;
  }
}

/** finalizeAttempt থেকে কল; ব্যর্থ হলে জমা আটকায় না */
export async function recordAndApply(attempt: AttemptDoc, exam: ExamDoc): Promise<void> {
  try {
    await recordFacts(attempt, exam);
    const fresh = (await attempts().findOne({ _id: attempt._id })) ?? attempt;
    await applyRollups(fresh, exam);
  } catch (e) {
    logger.error({ err: e, attemptId: attempt._id.toString() }, 'analytics: ফ্যাক্ট/রোলআপ ব্যর্থ');
  }
}

/**
 * স্টুডেন্টের অপেক্ষমাণ attempt-গুলো এখনই প্রসেস: (ক) ফিচারের আগের পুরনো attempt-এর ব্যাকফিল,
 * (খ) ফল-প্রকাশে (উইন্ডো শেষ/রিলিজ) এখন দৃশ্যমান হওয়া attempt। অ্যানালিটিক্স পড়ার আগে কল হয়।
 */
export async function ensureStudentAnalytics(studentId: string, max = 40): Promise<number> {
  const list = await attempts()
    .find({ studentId, status: { $in: [...FINAL] }, analyticsAppliedAt: null })
    .sort({ submittedAt: 1 })
    .limit(max)
    .toArray();
  const cache = new Map<string, ExamDoc | null>();
  let done = 0;
  for (const a of list) {
    const key = a.examId.toString();
    if (!cache.has(key)) cache.set(key, await exams().findOne({ _id: a.examId }));
    const exam = cache.get(key);
    if (!exam) continue;
    try {
      await recordFacts(a, exam);
      const fresh = (await attempts().findOne({ _id: a._id })) ?? a;
      if (await applyRollups(fresh, exam)) done++;
    } catch (e) {
      logger.error({ err: e, attemptId: a._id.toString() }, 'analytics: অপেক্ষমাণ প্রসেস ব্যর্থ');
    }
  }
  return done;
}

/** ফল প্রকাশ/শিডিউলারে: এক পরীক্ষার সব অপেক্ষমাণ attempt */
export async function applyPendingForExam(exam: ExamDoc, limit = 500): Promise<number> {
  const list = await attempts()
    .find({ examId: exam._id, status: { $in: [...FINAL] }, analyticsAppliedAt: null })
    .sort({ submittedAt: 1 })
    .limit(limit)
    .toArray();
  let done = 0;
  for (const a of list) {
    try {
      await recordFacts(a, exam);
      const fresh = (await attempts().findOne({ _id: a._id })) ?? a;
      if (await applyRollups(fresh, exam)) done++;
    } catch (e) {
      logger.error({ err: e, attemptId: a._id.toString() }, 'analytics: পরীক্ষাভিত্তিক প্রসেস ব্যর্থ');
    }
  }
  return done;
}
