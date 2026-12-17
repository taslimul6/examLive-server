import { randomUUID } from 'node:crypto';
import { MongoServerError, ObjectId } from 'mongodb';
import {
  attempts,
  batchMembers,
  examUnlocks,
  exams,
  type AttemptDoc,
  type ExamDoc,
  type OptKey,
} from '../../db/collections.js';
import { AppError } from '../../lib/errors.js';
import { computeEndsAt, scoreAttempt, shuffle } from '../../lib/scoring.js';
import { recordAndApply } from '../analytics/analytics.service.js';

export const GRACE_MS = 5_000;
const KEYS: OptKey[] = ['A', 'B', 'C', 'D'];

// ───── অ্যাক্সেস ─────

export async function hasExamAccess(exam: ExamDoc, studentId: string): Promise<boolean> {
  switch (exam.access.type) {
    case 'public':
      return true;
    case 'batch': {
      const ids = exam.access.batchIds ?? [];
      if (!ids.length) return false;
      return !!(await batchMembers().findOne({ batchId: { $in: ids }, studentId, status: 'active' }));
    }
    case 'code':
      return !!(await examUnlocks().findOne({ examId: exam._id, studentId }));
  }
}

// ───── ফাইনালাইজ ─────

/**
 * অ্যাটমিক ও আইডেমপোটেন্ট: শুধু `in_progress` থাকলেই জমা হয়।
 * মেয়াদোত্তীর্ণ হলে `submittedAt = endsAt` ও status `auto_submitted`।
 */
export async function finalizeAttempt(
  attempt: AttemptDoc,
  exam: ExamDoc,
  mode: 'manual' | 'auto',
  now = new Date(),
): Promise<AttemptDoc> {
  if (attempt.status !== 'in_progress') return attempt;
  const items = exam.items ?? [];
  const result = scoreAttempt(items, attempt.answers, {
    marksPerQuestion: exam.marksPerQuestion,
    negativeMarking: exam.negativeMarking,
  });
  const expired = now.getTime() >= attempt.endsAt.getTime();
  const status = mode === 'auto' || expired ? 'auto_submitted' : 'submitted';
  const submittedAt = status === 'auto_submitted' && expired ? attempt.endsAt : now;

  const updated = await attempts().findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    { $set: { status, submittedAt, result, updatedAt: now } },
    { returnDocument: 'after' },
  );
  if (updated) {
    // অ্যানালিটিক্স ব্যর্থ হলেও জমা আটকায় না (ভেতরে try/catch)
    await recordAndApply(updated, exam);
    return updated;
  }
  // অন্য রিকোয়েস্ট আগেই জমা নিয়েছে → বর্তমান অবস্থা ফেরত
  return (await attempts().findOne({ _id: attempt._id })) ?? attempt;
}

/** লেজি ফাইনালাইজ: মেয়াদ শেষ হলে তখনই জমা ধরা */
export async function finalizeIfExpired(attempt: AttemptDoc, exam: ExamDoc, now = new Date()) {
  if (attempt.status === 'in_progress' && now.getTime() >= attempt.endsAt.getTime()) {
    return finalizeAttempt(attempt, exam, 'auto', now);
  }
  return attempt;
}

/** একটি পরীক্ষার সব মেয়াদোত্তীর্ণ Attempt ফাইনালাইজ */
export async function finalizeExpiredForExam(exam: ExamDoc, now = new Date()) {
  const list = await attempts().find({ examId: exam._id, status: 'in_progress', endsAt: { $lte: now } }).toArray();
  for (const a of list) await finalizeAttempt(a, exam, 'auto', now);
  return list.length;
}

/** শিডিউলার: সব পরীক্ষার মেয়াদোত্তীর্ণ Attempt (ব্যাচে) */
export async function finalizeAllExpired(batchSize = 200, now = new Date()) {
  const list = await attempts().find({ status: 'in_progress', endsAt: { $lte: now } }).limit(batchSize).toArray();
  const cache = new Map<string, ExamDoc | null>();
  let done = 0;
  for (const a of list) {
    const key = a.examId.toString();
    if (!cache.has(key)) cache.set(key, await exams().findOne({ _id: a.examId }));
    const exam = cache.get(key);
    if (!exam) continue;
    await finalizeAttempt(a, exam, 'auto', now);
    done++;
  }
  return done;
}

// ───── শুরু ─────

export interface StartResult {
  attempt: AttemptDoc;
  resumed: boolean;
}

export async function startAttempt(exam: ExamDoc, studentId: string, now = new Date()): Promise<StartResult> {
  if (exam.status !== 'published' || !exam.items?.length || !exam.startAt || !exam.endAt) {
    throw AppError.rule('EXAM_NOT_OPEN', 'পরীক্ষা এখন চালু নেই');
  }
  if (!(await hasExamAccess(exam, studentId))) {
    throw new AppError(403, 'EXAM_ACCESS_DENIED', 'এই পরীক্ষায় আপনার প্রবেশাধিকার নেই');
  }

  // চলমান Attempt থাকলে পুনরুদ্ধার (সময়/উইন্ডো চেকের আগেই — চলমান পরীক্ষা শেষ করার সুযোগ থাকবে)
  const running = await attempts().findOne({ examId: exam._id, studentId, status: 'in_progress' });
  if (running) {
    if (now.getTime() >= running.endsAt.getTime()) {
      await finalizeAttempt(running, exam, 'auto', now);
      throw AppError.rule('ATTEMPT_EXPIRED', 'আপনার সময় শেষ হয়ে গেছে');
    }
    const sessionId = randomUUID();
    const updated = await attempts().findOneAndUpdate(
      { _id: running._id, status: 'in_progress' },
      { $set: { sessionId, updatedAt: now }, $push: { flags: { type: 'reconnect', at: now } } },
      { returnDocument: 'after' },
    );
    return { attempt: updated ?? running, resumed: true };
  }

  if (now < exam.startAt || now >= exam.endAt) {
    throw AppError.rule('EXAM_NOT_OPEN', 'পরীক্ষা এখন চালু নেই');
  }

  const used = await attempts().countDocuments({ examId: exam._id, studentId });
  if (used >= exam.maxAttempts) {
    throw AppError.rule('ATTEMPT_LIMIT_REACHED', 'এই পরীক্ষায় আপনার সব চেষ্টা শেষ');
  }

  const items = exam.items;
  const ordered = exam.shuffleQuestions ? shuffle(items) : [...items];
  const doc: Omit<AttemptDoc, '_id'> = {
    examId: exam._id,
    studentId,
    attemptNo: used + 1,
    status: 'in_progress',
    startedAt: now,
    endsAt: computeEndsAt(now, exam.durationMin, exam.endAt),
    questionOrder: ordered.map((it) => ({
      questionId: it.questionId,
      optionOrder: exam.shuffleOptions ? shuffle(KEYS) : [...KEYS],
    })),
    answers: {},
    sessionId: randomUUID(),
    flags: [],
    createdAt: now,
    updatedAt: now,
  };

  try {
    const r = await attempts().insertOne(doc as AttemptDoc);
    return { attempt: { ...doc, _id: r.insertedId } as AttemptDoc, resumed: false };
  } catch (e) {
    // দুই ট্যাবে একসঙ্গে শুরু: ইউনিক ইনডেক্স একটিকে আটকায় → বিদ্যমানটি ফেরত
    if (e instanceof MongoServerError && e.code === 11000) {
      const existing = await attempts().findOne({ examId: exam._id, studentId, status: 'in_progress' });
      if (existing) return { attempt: existing, resumed: true };
    }
    throw e;
  }
}

// ───── উত্তর সেভ ─────

export interface AnswerInput {
  questionId: string;
  key: OptKey | null;
  marked?: boolean;
  timeMs?: number;
  visits?: number;
  changes?: number;
}

export async function saveAnswers(
  attemptId: ObjectId,
  studentId: string,
  sessionId: string,
  inputs: AnswerInput[],
  now = new Date(),
) {
  const attempt = await attempts().findOne({ _id: attemptId, studentId });
  if (!attempt) throw AppError.notFound('Attempt পাওয়া যায়নি');
  if (attempt.status !== 'in_progress') {
    throw new AppError(409, 'ATTEMPT_ALREADY_SUBMITTED', 'আপনি ইতিমধ্যে জমা দিয়েছেন');
  }
  if (attempt.sessionId !== sessionId) {
    throw new AppError(409, 'SESSION_SUPERSEDED', 'অন্য ডিভাইসে পরীক্ষা চালু হয়েছে');
  }
  if (now.getTime() > attempt.endsAt.getTime() + GRACE_MS) {
    throw AppError.rule('ATTEMPT_EXPIRED', 'সময় শেষ, উত্তর গ্রহণযোগ্য নয়');
  }

  const valid = new Set(attempt.questionOrder.map((o) => o.questionId.toString()));
  const $set: Record<string, unknown> = { updatedAt: now };
  for (const a of inputs) {
    if (!valid.has(a.questionId)) continue; // অন্য প্রশ্নের উত্তর ঢোকানো নয়
    $set[`answers.${a.questionId}`] = {
      key: a.key,
      at: now,
      ...(a.marked ? { marked: true } : {}),
      ...(a.timeMs != null ? { timeMs: a.timeMs } : {}),
      ...(a.visits != null ? { visits: a.visits } : {}),
      ...(a.changes != null ? { changes: a.changes } : {}),
    };
  }
  const saved = Object.keys($set).length - 1;
  if (saved > 0) {
    const r = await attempts().updateOne(
      { _id: attemptId, studentId, status: 'in_progress', sessionId, endsAt: { $gt: new Date(now.getTime() - GRACE_MS) } },
      { $set },
    );
    if (!r.matchedCount) throw AppError.rule('ATTEMPT_EXPIRED', 'সময় শেষ, উত্তর গ্রহণযোগ্য নয়');
  }
  return { saved, endsAt: attempt.endsAt };
}

// ───── ফলাফল দৃশ্যমানতা ─────

export function isResultVisible(exam: ExamDoc, now = new Date()): boolean {
  switch (exam.resultVisibility) {
    case 'instant':
      return true;
    case 'after_window':
      return !!exam.endAt && now.getTime() >= exam.endAt.getTime();
    case 'manual':
      return exam.resultsReleased;
  }
}

/** একই শিক্ষার্থীর সর্বোচ্চ স্কোর ও র‍্যাংক (সমান স্কোরে সমান র‍্যাংক) */
export async function rankOf(examId: ObjectId, score: number): Promise<number> {
  const better = await attempts()
    .aggregate<{ n: number }>([
      { $match: { examId, status: { $in: ['submitted', 'auto_submitted'] } } },
      { $group: { _id: '$studentId', best: { $max: '$result.score' } } },
      { $match: { best: { $gt: score } } },
      { $count: 'n' },
    ])
    .toArray();
  return (better[0]?.n ?? 0) + 1;
}
