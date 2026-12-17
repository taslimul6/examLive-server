import { Router } from 'express';
import { ObjectId, type Filter } from 'mongodb';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { parseWith, validateBody } from '../../middleware/validate.js';
import { answersLimiter, unlockLimiter } from '../../middleware/rate-limit.js';
import { AppError } from '../../lib/errors.js';
import { ok } from '../../lib/response.js';
import { paginationSchema, skipOf } from '../../lib/pagination.js';
import {
  attempts,
  batchMembers,
  examUnlocks,
  exams,
  subjects,
  type AttemptDoc,
  type ExamDoc,
} from '../../db/collections.js';
import { hashCode } from '../exams/exams.routes.js';
import {
  finalizeAttempt,
  finalizeIfExpired,
  hasExamAccess,
  isResultVisible,
  rankOf,
  saveAnswers,
  startAttempt,
} from './attempts.service.js';

const oid = (v: string, msg = 'পাওয়া যায়নি') => {
  if (!ObjectId.isValid(v)) throw AppError.notFound(msg);
  return new ObjectId(v);
};

// ═════ পরীক্ষার তালিকা ও শুরু ═════
export const studentExamsRouter = Router();
studentExamsRouter.use(requireAuth, requireRole('student'));

function examCard(e: ExamDoc, mine: AttemptDoc[], now: Date) {
  const my = mine.filter((a) => a.examId.equals(e._id));
  const running = my.find((a) => a.status === 'in_progress' && a.endsAt > now);
  const done = my.filter((a) => a.status !== 'in_progress');
  let phase: 'upcoming' | 'live' | 'past' = 'past';
  if (e.status === 'published' && e.startAt && e.endAt) {
    phase = now < e.startAt ? 'upcoming' : now < e.endAt ? 'live' : 'past';
  }
  return {
    id: e._id.toString(),
    title: e.title,
    subjectSlug: e.subjectSlug,
    phase,
    startAt: e.startAt ?? null,
    endAt: e.endAt ?? null,
    durationMin: e.durationMin,
    questionCount: e.questionCount ?? 0,
    totalMarks: e.totalMarks ?? 0,
    negativeMarking: e.negativeMarking,
    accessType: e.access.type,
    attemptsUsed: my.length,
    maxAttempts: e.maxAttempts,
    hasRunningAttempt: !!running,
    submittedCount: done.length,
    lastAttemptId: done.at(-1)?._id.toString() ?? running?._id.toString() ?? null,
  };
}

async function accessibleFilter(studentId: string): Promise<Filter<ExamDoc>> {
  const ms = await batchMembers().find({ studentId, status: 'active' }).toArray();
  const unlocked = await examUnlocks().find({ studentId }).toArray();
  return {
    archivedAt: null,
    status: { $in: ['published', 'closed'] },
    $or: [
      { 'access.type': 'public' },
      { 'access.type': 'batch', 'access.batchIds': { $in: ms.map((m) => m.batchId) } },
      { _id: { $in: unlocked.map((u) => u.examId) } },
    ],
  };
}

const listQuery = paginationSchema.extend({ tab: z.enum(['upcoming', 'live', 'past']).default('live') });

studentExamsRouter.get('/', async (req, res) => {
  const q = parseWith(listQuery, req.query);
  const now = new Date();
  const base = await accessibleFilter(req.user!.id);
  const timeFilter: Filter<ExamDoc> =
    q.tab === 'upcoming'
      ? { status: 'published', startAt: { $gt: now } }
      : q.tab === 'live'
        ? { status: 'published', startAt: { $lte: now }, endAt: { $gt: now } }
        : { $or: [{ status: 'closed' }, { endAt: { $lte: now } }] };
  const filter: Filter<ExamDoc> = { $and: [base, timeFilter] };

  const sort: Record<string, 1 | -1> = q.tab === 'past' ? { endAt: -1 } : { startAt: 1 };
  const [items, total] = await Promise.all([
    exams().find(filter, { projection: { items: 0 } }).sort(sort).skip(skipOf(q)).limit(q.limit).toArray(),
    exams().countDocuments(filter),
  ]);
  const mine = await attempts()
    .find({ studentId: req.user!.id, examId: { $in: items.map((e) => e._id) } }, { projection: { answers: 0, questionOrder: 0 } })
    .sort({ attemptNo: 1 })
    .toArray();
  ok(res, items.map((e) => examCard(e, mine, now)), { page: q.page, limit: q.limit, total });
});

// কোড দিয়ে পরীক্ষা আনলক (এই রুট /:id এর আগে)
studentExamsRouter.post(
  '/unlock',
  unlockLimiter,
  validateBody(z.object({ code: z.string().trim().min(4).max(20) }).strict()),
  async (req, res) => {
    const found = await exams()
      .find({ 'access.type': 'code', 'access.codeHash': hashCode(req.body.code), status: { $in: ['published', 'closed'] }, archivedAt: null }, { projection: { items: 0 } })
      .toArray();
    if (!found.length) throw AppError.rule('EXAM_CODE_INVALID', 'এই কোডে কোনো পরীক্ষা পাওয়া যায়নি');
    for (const e of found) {
      await examUnlocks().updateOne(
        { examId: e._id, studentId: req.user!.id },
        { $setOnInsert: { at: new Date() } },
        { upsert: true },
      );
    }
    ok(res, found.map((e) => ({ id: e._id.toString(), title: e.title })));
  },
);

studentExamsRouter.get('/:id', async (req, res) => {
  const e = await exams().findOne({ _id: oid(String(req.params.id)), archivedAt: null, status: { $in: ['published', 'closed'] } }, { projection: { items: 0 } });
  if (!e || !(await hasExamAccess(e, req.user!.id))) throw AppError.notFound('পরীক্ষা পাওয়া যায়নি');
  const now = new Date();
  const mine = await attempts()
    .find({ examId: e._id, studentId: req.user!.id }, { projection: { answers: 0, questionOrder: 0 } })
    .sort({ attemptNo: 1 })
    .toArray();
  const subject = await subjects().findOne({ slug: e.subjectSlug });
  ok(res, {
    ...examCard(e, mine, now),
    instructions: e.instructions ?? null,
    subjectName: subject?.nameBn ?? e.subjectSlug,
    resultVisibility: e.resultVisibility,
    attempts: mine.map((a) => ({ id: a._id.toString(), attemptNo: a.attemptNo, status: a.status, submittedAt: a.submittedAt ?? null })),
    serverNow: now,
  });
});

function attemptPayload(exam: ExamDoc, a: AttemptDoc, now: Date, resumed: boolean) {
  const byId = new Map((exam.items ?? []).map((i) => [i.questionId.toString(), i]));
  return {
    attemptId: a._id.toString(),
    resumed,
    serverNow: now,
    startedAt: a.startedAt,
    endsAt: a.endsAt,
    sessionId: a.sessionId,
    exam: {
      title: exam.title,
      instructions: exam.instructions ?? null,
      questionCount: a.questionOrder.length,
      marksPerQuestion: exam.marksPerQuestion,
      negativeMarking: exam.negativeMarking,
    },
    // ⚠ কখনো correctKey / explanation নয়
    questions: a.questionOrder.map((o, idx) => {
      const it = byId.get(o.questionId.toString())!;
      const opts = new Map(it.options.map((x) => [x.key, x.text]));
      return {
        id: o.questionId.toString(),
        order: idx + 1,
        text: it.text,
        imageUrl: it.imageUrl ?? null,
        options: o.optionOrder.map((k) => ({ key: k, text: opts.get(k) ?? '' })),
      };
    }),
    answers: Object.fromEntries(
      Object.entries(a.answers).map(([qid, v]) => [qid, { key: v.key, marked: !!v.marked }]),
    ),
  };
}

studentExamsRouter.post('/:id/start', async (req, res) => {
  const e = await exams().findOne({ _id: oid(String(req.params.id)), archivedAt: null });
  if (!e) throw AppError.notFound('পরীক্ষা পাওয়া যায়নি');
  const now = new Date();
  const { attempt, resumed } = await startAttempt(e, req.user!.id, now);
  ok(res, attemptPayload(e, attempt, now, resumed));
});

// ═════ Attempt ═════
export const attemptsRouter = Router();
attemptsRouter.use(requireAuth, requireRole('student'));

async function loadOwn(id: string, studentId: string) {
  const a = await attempts().findOne({ _id: oid(id, 'Attempt পাওয়া যায়নি'), studentId });
  if (!a) throw AppError.notFound('Attempt পাওয়া যায়নি');
  const exam = await exams().findOne({ _id: a.examId });
  if (!exam) throw AppError.notFound('পরীক্ষা পাওয়া যায়নি');
  return { a, exam };
}

const answersSchema = z
  .object({
    sessionId: z.string().min(1),
    answers: z
      .array(
        z.object({
          questionId: z.string().regex(/^[a-f0-9]{24}$/),
          key: z.enum(['A', 'B', 'C', 'D']).nullable(),
          marked: z.boolean().optional(),
          // ঐচ্ছিক আচরণ-তথ্য (ক্লায়েন্ট ক্রমযোগ মান পাঠায়)
          timeMs: z.number().int().min(0).max(36_000_000).optional(),
          visits: z.number().int().min(0).max(1000).optional(),
          changes: z.number().int().min(0).max(1000).optional(),
        }),
      )
      .min(1)
      .max(50),
  })
  .strict();

attemptsRouter.patch('/:id/answers', answersLimiter, validateBody(answersSchema), async (req, res) => {
  const now = new Date();
  const r = await saveAnswers(oid(String(req.params.id), 'Attempt পাওয়া যায়নি'), req.user!.id, req.body.sessionId, req.body.answers, now);
  ok(res, { saved: r.saved, serverNow: now, endsAt: r.endsAt });
});

const flagSchema = z
  .object({
    type: z.enum(['tab_hidden', 'tab_visible', 'copy_attempt']),
    meta: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

attemptsRouter.post('/:id/flags', validateBody(flagSchema), async (req, res) => {
  const r = await attempts().updateOne(
    { _id: oid(String(req.params.id), 'Attempt পাওয়া যায়নি'), studentId: req.user!.id, status: 'in_progress' },
    { $push: { flags: { $each: [{ type: req.body.type, at: new Date(), meta: req.body.meta }], $slice: -200 } } },
  );
  ok(res, { logged: r.matchedCount > 0 });
});

attemptsRouter.get('/:id', async (req, res) => {
  const { a, exam } = await loadOwn(String(req.params.id), req.user!.id);
  const fresh = await finalizeIfExpired(a, exam);
  ok(res, { id: fresh._id.toString(), status: fresh.status, endsAt: fresh.endsAt, serverNow: new Date(), examId: exam._id.toString() });
});

function resultPayload(exam: ExamDoc, a: AttemptDoc, rank: number | null) {
  const visible = isResultVisible(exam) && a.status !== 'in_progress';
  return {
    attemptId: a._id.toString(),
    status: a.status,
    resultAvailable: visible,
    resultVisibility: exam.resultVisibility,
    result: visible && a.result ? { ...a.result, rank } : null,
  };
}

const submitSchema = z
  .object({ sessionId: z.string().optional(), answers: answersSchema.shape.answers.optional() })
  .strict();

attemptsRouter.post('/:id/submit', validateBody(submitSchema), async (req, res) => {
  const { a, exam } = await loadOwn(String(req.params.id), req.user!.id);
  const now = new Date();
  let cur = a;

  if (cur.status === 'in_progress') {
    if (req.body.sessionId && req.body.sessionId !== cur.sessionId) {
      throw new AppError(409, 'SESSION_SUPERSEDED', 'অন্য ডিভাইসে পরীক্ষা চালু হয়েছে');
    }
    // শেষ মুহূর্তের অসিঙ্কড উত্তর (গ্রেসের মধ্যে হলে)
    if (req.body.answers?.length && req.body.sessionId) {
      try {
        await saveAnswers(cur._id, req.user!.id, req.body.sessionId, req.body.answers, now);
      } catch {
        /* মেয়াদোত্তীর্ণ হলেও জমা চলবে */
      }
      cur = (await attempts().findOne({ _id: cur._id })) ?? cur;
    }
    cur = await finalizeAttempt(cur, exam, 'manual', now);
  }
  const rank = cur.result && isResultVisible(exam) ? await rankOf(exam._id, cur.result.score) : null;
  ok(res, resultPayload(exam, cur, rank));
});

/** পরীক্ষার ফল কখন দেখা যাবে — স্টুডেন্টকে জানানোর জন্য */
function availability(exam: ExamDoc) {
  return {
    resultVisibility: exam.resultVisibility,
    availableAt: exam.resultVisibility === 'after_window' ? (exam.endAt ?? null) : null,
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

attemptsRouter.get('/:id/result', async (req, res) => {
  const { a, exam } = await loadOwn(String(req.params.id), req.user!.id);
  const cur = await finalizeIfExpired(a, exam);
  if (cur.status === 'in_progress') throw AppError.rule('ATTEMPT_IN_PROGRESS', 'পরীক্ষা এখনো চলছে');
  const base = { exam: { id: exam._id.toString(), title: exam.title, subjectSlug: exam.subjectSlug }, ...availability(exam) };
  if (!isResultVisible(exam)) {
    // ত্রুটি নয়: জমা সফল, ফল অপেক্ষমাণ — কখন আসবে সেটাসহ জানানো
    return ok(res, { ...base, pending: true, status: cur.status, submittedAt: cur.submittedAt ?? null });
  }

  const rank = cur.result ? await rankOf(exam._id, cur.result.score) : null;
  const subject = await subjects().findOne({ slug: exam.subjectSlug });
  const names = new Map((subject?.chapters ?? []).map((c) => [c.id, c.nameBn]));
  const items = exam.items ?? [];
  const byId = new Map(items.map((i) => [i.questionId.toString(), i]));
  const myPct = cur.result?.percentage ?? 0;

  // সহপাঠীদের তুলনা: প্রতি স্টুডেন্টের সেরা চেষ্টা
  const best = await attempts()
    .aggregate<{ _id: string; best: number }>([
      { $match: { examId: exam._id, status: { $in: ['submitted', 'auto_submitted'] } } },
      { $group: { _id: '$studentId', best: { $max: '$result.percentage' } } },
    ])
    .toArray();
  const n = best.length;
  const bests = best.map((b) => b.best);
  const stats = {
    participants: n,
    average: n ? r2(bests.reduce((s, x) => s + x, 0) / n) : 0,
    highest: n ? Math.max(...bests) : 0,
    percentile: n > 1 ? Math.round((bests.filter((b) => b < myPct).length / (n - 1)) * 100) : null,
  };

  // প্রশ্নভিত্তিক সহপাঠী-সঠিকহার (সর্বোচ্চ ২০০০ attempt)
  const others = await attempts()
    .find({ examId: exam._id, status: { $in: ['submitted', 'auto_submitted'] } }, { projection: { answers: 1 } })
    .limit(2000)
    .toArray();
  const classRate = new Map<string, number | null>();
  for (const it of items) {
    let c = 0;
    let w = 0;
    for (const o of others) {
      const k = o.answers[it.questionId.toString()]?.key;
      if (!k) continue;
      if (k === it.correctKey) c++;
      else w++;
    }
    classRate.set(it.questionId.toString(), c + w >= 5 ? Math.round((c / (c + w)) * 100) : null);
  }

  // কঠিনতা ও টপিকভিত্তিক ব্রেকডাউন (আমার উত্তর থেকে)
  type Bk = { correct: number; wrong: number; skipped: number };
  const mk = (): Bk => ({ correct: 0, wrong: 0, skipped: 0 });
  const diff = { easy: mk(), medium: mk(), hard: mk() };
  const topics = new Map<string, Bk>();
  let timeSum = 0;
  let timeN = 0;
  for (const it of items) {
    const ans = cur.answers[it.questionId.toString()];
    const o: keyof Bk = !ans?.key ? 'skipped' : ans.key === it.correctKey ? 'correct' : 'wrong';
    diff[it.difficulty][o]++;
    if (it.topic) {
      const t = topics.get(it.topic) ?? mk();
      t[o]++;
      topics.set(it.topic, t);
    }
    if (typeof ans?.timeMs === 'number') {
      timeSum += ans.timeMs;
      timeN++;
    }
  }
  const durationSec = cur.submittedAt ? Math.max(0, Math.round((cur.submittedAt.getTime() - cur.startedAt.getTime()) / 1000)) : null;

  ok(res, {
    ...base,
    pending: false,
    submittedAt: cur.submittedAt ?? null,
    startedAt: cur.startedAt,
    durationSec,
    allowedSec: exam.durationMin * 60,
    avgTimePerQuestionMs: timeN ? Math.round(timeSum / timeN) : null,
    attemptNo: cur.attemptNo,
    status: cur.status,
    marksPerQuestion: exam.marksPerQuestion,
    negativeMarking: exam.negativeMarking,
    result: {
      ...cur.result,
      rank,
      byChapter: (cur.result?.byChapter ?? []).map((c) => ({ ...c, nameBn: names.get(c.chapterId) ?? c.chapterId })),
    },
    stats,
    byDifficulty: diff,
    byTopic: [...topics.entries()].map(([topic, v]) => ({ topic, ...v })),
    review: cur.questionOrder.map((o, idx) => {
      const it = byId.get(o.questionId.toString())!;
      const opts = new Map(it.options.map((x) => [x.key, x.text]));
      const ans = cur.answers[o.questionId.toString()];
      return {
        questionId: o.questionId.toString(),
        order: idx + 1,
        text: it.text,
        imageUrl: it.imageUrl ?? null,
        options: o.optionOrder.map((k) => ({ key: k, text: opts.get(k) ?? '' })),
        yourKey: ans?.key ?? null,
        correctKey: it.correctKey,
        explanation: exam.showExplanations ? (it.explanation ?? null) : null,
        difficulty: it.difficulty,
        chapterId: it.chapterId,
        chapterName: names.get(it.chapterId) ?? it.chapterId,
        topic: it.topic ?? null,
        timeMs: typeof ans?.timeMs === 'number' ? ans.timeMs : null,
        classCorrectRate: classRate.get(o.questionId.toString()) ?? null,
        marked: !!ans?.marked,
      };
    }),
  });
});
