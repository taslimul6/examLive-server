import { createHmac } from 'node:crypto';
import { applyPendingForExam } from '../analytics/analytics.service.js';
import { Router } from 'express';
import { ObjectId, type Filter } from 'mongodb';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { parseWith, validateBody } from '../../middleware/validate.js';
import { AppError } from '../../lib/errors.js';
import { created, ok } from '../../lib/response.js';
import { paginationSchema, skipOf } from '../../lib/pagination.js';
import { shuffle } from '../../lib/scoring.js';
import {
  attempts,
  batches,
  exams,
  logAudit,
  questions,
  subjects,
  users,
  type Difficulty,
  type ExamDoc,
  type ExamItem,
  type QuestionDoc,
} from '../../db/collections.js';
import { chapterExists } from '../subjects/subjects.service.js';
import { finalizeAttempt, finalizeExpiredForExam } from '../attempts/attempts.service.js';

export const examsRouter = Router();
examsRouter.use(requireAuth, requireRole('teacher'));

export const hashCode = (code: string) =>
  createHmac('sha256', env.BETTER_AUTH_SECRET).update(`exam-code:${code.trim().toUpperCase()}`).digest('hex');

const oid = (v: string) => {
  if (!ObjectId.isValid(v)) throw AppError.notFound('পরীক্ষা পাওয়া যায়নি');
  return new ObjectId(v);
};

// ───── স্কিমা ─────

const accessSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('public') }),
  z.object({ type: z.literal('batch'), batchIds: z.array(z.string()).min(1, 'কমপক্ষে একটি ব্যাচ বেছে নিন').max(20) }),
  z.object({ type: z.literal('code'), code: z.string().trim().min(4, 'কোড কমপক্ষে ৪ অক্ষরের').max(20) }),
]);

const examFields = {
  title: z.string().trim().min(3).max(120),
  subjectSlug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/),
  instructions: z.string().trim().max(2000).optional(),
  durationMin: z.number().int().min(1).max(300),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  marksPerQuestion: z.number().positive().max(100).default(1),
  negativeMarking: z.number().min(0).max(100).default(0),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  maxAttempts: z.number().int().min(1).max(10).default(1),
  resultVisibility: z.enum(['instant', 'after_window', 'manual']).default('instant'),
  showExplanations: z.boolean().default(true),
  access: accessSchema.default({ type: 'public' }),
};

const createSchema = z.object(examFields).strict();
const updateSchema = z.object(examFields).partial().strict();

// ───── DTO ─────

function dto(e: ExamDoc, extra: Record<string, unknown> = {}) {
  return {
    id: e._id.toString(),
    title: e.title,
    subjectSlug: e.subjectSlug,
    instructions: e.instructions ?? null,
    status: e.status,
    startAt: e.startAt ?? null,
    endAt: e.endAt ?? null,
    durationMin: e.durationMin,
    marksPerQuestion: e.marksPerQuestion,
    negativeMarking: e.negativeMarking,
    shuffleQuestions: e.shuffleQuestions,
    shuffleOptions: e.shuffleOptions,
    maxAttempts: e.maxAttempts,
    resultVisibility: e.resultVisibility,
    showExplanations: e.showExplanations,
    resultsReleased: e.resultsReleased,
    access: {
      type: e.access.type,
      batchIds: e.access.batchIds?.map((b) => b.toString()) ?? [],
      codeHint: e.access.codeHint ?? null,
    },
    questionCount: e.questionCount ?? e.questionIds.length,
    totalMarks: e.totalMarks ?? e.questionIds.length * e.marksPerQuestion,
    publishedAt: e.publishedAt ?? null,
    createdAt: e.createdAt,
    ...extra,
  };
}

async function normalizeAccess(
  examId: ObjectId,
  access: z.infer<typeof accessSchema>,
  teacherId: string,
): Promise<ExamDoc['access']> {
  if (access.type === 'public') return { type: 'public' };
  if (access.type === 'code') {
    const code = access.code.trim().toUpperCase();
    return { type: 'code', codeHash: hashCode(code), codeHint: `••${code.slice(-2)}` };
  }
  const ids = access.batchIds.map((b) => {
    if (!ObjectId.isValid(b)) throw AppError.validation([{ path: 'access.batchIds', message: 'ব্যাচ সঠিক নয়' }]);
    return new ObjectId(b);
  });
  const own = await batches().countDocuments({ _id: { $in: ids }, teacherId, archivedAt: null });
  if (own !== ids.length) throw AppError.validation([{ path: 'access.batchIds', message: 'শুধু নিজের ব্যাচ বেছে নেওয়া যাবে' }]);
  return { type: 'batch', batchIds: ids };
}

async function ownExam(id: string, teacherId: string): Promise<ExamDoc> {
  const e = await exams().findOne({ _id: oid(id), createdBy: teacherId, archivedAt: null });
  if (!e) throw AppError.notFound('পরীক্ষা পাওয়া যায়নি');
  return e;
}

function validateWindow(startAt?: Date, endAt?: Date, durationMin?: number) {
  if (startAt && endAt) {
    if (startAt >= endAt) throw AppError.validation([{ path: 'endAt', message: 'শেষের সময় শুরুর পরে হতে হবে' }]);
    if (durationMin && durationMin * 60_000 > endAt.getTime() - startAt.getTime()) {
      throw AppError.validation([{ path: 'durationMin', message: 'সময়কাল উইন্ডোর চেয়ে বেশি হতে পারে না' }]);
    }
  }
}

// ───── CRUD ─────

examsRouter.post('/', validateBody(createSchema), async (req, res) => {
  const b = req.body as z.infer<typeof createSchema>;
  validateWindow(b.startAt, b.endAt, b.durationMin);
  const _id = new ObjectId();
  const now = new Date();
  const access = await normalizeAccess(_id, b.access, req.user!.id);
  const doc: ExamDoc = {
    _id,
    title: b.title,
    subjectSlug: b.subjectSlug,
    instructions: b.instructions,
    createdBy: req.user!.id,
    status: 'draft',
    startAt: b.startAt,
    endAt: b.endAt,
    durationMin: b.durationMin,
    marksPerQuestion: b.marksPerQuestion,
    negativeMarking: b.negativeMarking,
    shuffleQuestions: b.shuffleQuestions,
    shuffleOptions: b.shuffleOptions,
    maxAttempts: b.maxAttempts,
    resultVisibility: b.resultVisibility,
    showExplanations: b.showExplanations,
    resultsReleased: false,
    access,
    questionIds: [],
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await exams().insertOne(doc);
  created(res, dto(doc));
});

const listQuery = paginationSchema.extend({ status: z.enum(['draft', 'published', 'closed']).optional() });

examsRouter.get('/', async (req, res) => {
  const q = parseWith(listQuery, req.query);
  const filter: Filter<ExamDoc> = { createdBy: req.user!.id, archivedAt: null };
  if (q.status) filter.status = q.status;
  const [items, total] = await Promise.all([
    exams().find(filter).sort({ createdAt: -1 }).skip(skipOf(q)).limit(q.limit).toArray(),
    exams().countDocuments(filter),
  ]);
  const counts = await attempts()
    .aggregate<{ _id: ObjectId; n: number }>([
      { $match: { examId: { $in: items.map((e) => e._id) } } },
      { $group: { _id: '$examId', n: { $sum: 1 } } },
    ])
    .toArray();
  const m = new Map(counts.map((c) => [c._id.toString(), c.n]));
  ok(res, items.map((e) => dto(e, { attemptCount: m.get(e._id.toString()) ?? 0 })), {
    page: q.page,
    limit: q.limit,
    total,
  });
});

examsRouter.get('/:id', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  const ids = e.status === 'draft' ? e.questionIds : (e.items ?? []).map((i) => i.questionId);
  const qs = await questions().find({ _id: { $in: ids } }).toArray();
  const byId = new Map(qs.map((x) => [x._id.toString(), x]));
  const questionList = (e.status === 'draft' ? ids : ids)
    .map((id) => {
      const snap = e.items?.find((i) => i.questionId.equals(id));
      const src = byId.get(id.toString());
      if (snap) return { id: id.toString(), text: snap.text, difficulty: snap.difficulty, chapterId: snap.chapterId, correctKey: snap.correctKey };
      if (src) return { id: id.toString(), text: src.text, difficulty: src.difficulty, chapterId: src.chapterId, correctKey: src.correctKey };
      return null;
    })
    .filter(Boolean);
  ok(res, dto(e, { questions: questionList }));
});

examsRouter.patch('/:id', validateBody(updateSchema), async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  const b = req.body as z.infer<typeof updateSchema>;

  if (e.status !== 'draft') {
    // প্রকাশের পর শুধু endAt বাড়ানো যায়
    const keys = Object.keys(b);
    if (e.status === 'closed' || keys.some((k) => k !== 'endAt')) {
      throw AppError.rule('EXAM_LOCKED', 'প্রকাশের পর শুধু শেষের সময় বাড়ানো যায়');
    }
    if (!b.endAt || !e.endAt || b.endAt <= e.endAt) {
      throw AppError.rule('EXAM_LOCKED', 'শেষের সময় আগের চেয়ে পরে হতে হবে');
    }
    await exams().updateOne({ _id: e._id }, { $set: { endAt: b.endAt, updatedAt: new Date() } });
    return ok(res, { updated: true });
  }

  validateWindow(b.startAt ?? e.startAt, b.endAt ?? e.endAt, b.durationMin ?? e.durationMin);
  const { access, ...rest } = b;
  const $set: Record<string, unknown> = { ...rest, updatedAt: new Date() };
  if (access) $set.access = await normalizeAccess(e._id, access, req.user!.id);
  await exams().updateOne({ _id: e._id }, { $set });
  ok(res, { updated: true });
});

examsRouter.delete('/:id', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  if (e.status === 'draft' && !(await attempts().countDocuments({ examId: e._id }))) {
    await exams().deleteOne({ _id: e._id });
  } else {
    await exams().updateOne({ _id: e._id }, { $set: { archivedAt: new Date(), updatedAt: new Date() } });
  }
  ok(res, { deleted: true });
});

// ───── প্রশ্ন সেট ─────

async function usableQuestions(ids: ObjectId[], teacherId: string, subjectSlug: string) {
  const found = await questions()
    .find({
      _id: { $in: ids },
      archivedAt: null,
      reviewStatus: 'approved',
      subjectSlug,
      $or: [{ createdBy: teacherId }, { visibility: 'public' }],
    })
    .toArray();
  return found;
}

examsRouter.put(
  '/:id/questions',
  validateBody(z.object({ questionIds: z.array(z.string()).max(200) }).strict()),
  async (req, res) => {
    const e = await ownExam(String(req.params.id), req.user!.id);
    if (e.status !== 'draft') throw AppError.rule('EXAM_LOCKED', 'প্রকাশের পর প্রশ্ন বদলানো যায় না');
    const ids = [...new Set(req.body.questionIds as string[])].map((x) => {
      if (!ObjectId.isValid(x)) throw AppError.validation([{ path: 'questionIds', message: 'প্রশ্ন আইডি সঠিক নয়' }]);
      return new ObjectId(x);
    });
    const found = await usableQuestions(ids, req.user!.id, e.subjectSlug);
    if (found.length !== ids.length) {
      throw AppError.validation([{ path: 'questionIds', message: 'কিছু প্রশ্ন ব্যবহারযোগ্য নয় (বিষয় মেলে না, অনুমোদিত নয়, বা আপনার নয়)' }]);
    }
    await exams().updateOne({ _id: e._id }, { $set: { questionIds: ids, updatedAt: new Date() } });
    ok(res, { count: ids.length });
  },
);

// ───── অটো-সিলেকশন ─────

const autoSchema = z
  .object({
    subjectSlug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/),
    chapters: z.array(z.object({ chapterId: z.string(), count: z.number().int().min(1).max(100) })).min(1).max(30),
    difficultyMix: z
      .object({ easy: z.number().min(0), medium: z.number().min(0), hard: z.number().min(0) })
      .optional(),
    sources: z.array(z.enum(['mine', 'public_verified'])).min(1).default(['mine', 'public_verified']),
    excludeIds: z.array(z.string()).max(500).default([]),
  })
  .strict();

/** বড়-ভগ্নাংশ পদ্ধতিতে count-কে mix অনুযায়ী ভাগ */
export function splitByMix(count: number, mix: Record<Difficulty, number>): Record<Difficulty, number> {
  const total = mix.easy + mix.medium + mix.hard;
  const keys: Difficulty[] = ['easy', 'medium', 'hard'];
  if (total <= 0) return { easy: 0, medium: count, hard: 0 };
  const raw = keys.map((k) => ({ k, v: (mix[k] / total) * count }));
  const out = Object.fromEntries(raw.map((r) => [r.k, Math.floor(r.v)])) as Record<Difficulty, number>;
  let rem = count - keys.reduce((s, k) => s + out[k], 0);
  for (const r of [...raw].sort((a, b) => b.v - Math.floor(b.v) - (a.v - Math.floor(a.v)))) {
    if (rem <= 0) break;
    out[r.k]++;
    rem--;
  }
  return out;
}

examsRouter.post('/auto-select', validateBody(autoSchema), async (req, res) => {
  const b = req.body as z.infer<typeof autoSchema>;
  const exclude = b.excludeIds.filter(ObjectId.isValid).map((x) => new ObjectId(x));
  const sourceOr: Filter<QuestionDoc>[] = [];
  if (b.sources.includes('mine')) sourceOr.push({ createdBy: req.user!.id });
  if (b.sources.includes('public_verified')) sourceOr.push({ visibility: 'public', verified: true });

  const picked: ObjectId[] = [];
  const shortfall: { chapterId: string; requested: number; found: number }[] = [];

  for (const ch of b.chapters) {
    if (!(await chapterExists(b.subjectSlug, ch.chapterId))) {
      throw AppError.validation([{ path: 'chapters', message: `অধ্যায় ${ch.chapterId} সঠিক নয়` }]);
    }
    const pool = await questions()
      .find(
        {
          subjectSlug: b.subjectSlug,
          chapterId: ch.chapterId,
          archivedAt: null,
          reviewStatus: 'approved',
          _id: { $nin: [...exclude, ...picked] },
          $or: sourceOr,
        },
        { projection: { _id: 1, difficulty: 1 } },
      )
      .limit(3000)
      .toArray();

    const by: Record<Difficulty, ObjectId[]> = {
      easy: shuffle(pool.filter((p) => p.difficulty === 'easy').map((p) => p._id)),
      medium: shuffle(pool.filter((p) => p.difficulty === 'medium').map((p) => p._id)),
      hard: shuffle(pool.filter((p) => p.difficulty === 'hard').map((p) => p._id)),
    };
    const want = b.difficultyMix ? splitByMix(ch.count, b.difficultyMix) : null;
    const chosen: ObjectId[] = [];
    if (want) {
      for (const k of ['easy', 'medium', 'hard'] as Difficulty[]) chosen.push(...by[k].splice(0, want[k]));
    }
    // ঘাটতি অন্য কঠিনতা থেকে পূরণ (বা mix না থাকলে সরাসরি র‍্যান্ডম)
    const rest = shuffle([...by.easy, ...by.medium, ...by.hard]);
    chosen.push(...rest.slice(0, Math.max(0, ch.count - chosen.length)));
    picked.push(...chosen);
    if (chosen.length < ch.count) shortfall.push({ chapterId: ch.chapterId, requested: ch.count, found: chosen.length });
  }

  ok(res, { questionIds: picked.map((p) => p.toString()), shortfall });
});

// ───── প্রকাশ / বন্ধ ─────

examsRouter.post('/:id/publish', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  if (e.status !== 'draft') throw AppError.rule('EXAM_LOCKED', 'পরীক্ষা ইতিমধ্যে প্রকাশিত');

  const problems: string[] = [];
  if (!e.questionIds.length) problems.push('কমপক্ষে ১টি প্রশ্ন যোগ করুন');
  if (!e.startAt || !e.endAt) problems.push('শুরু ও শেষের সময় দিন');
  else {
    if (e.endAt <= new Date()) problems.push('শেষের সময় ভবিষ্যতে হতে হবে');
    if (e.durationMin * 60_000 > e.endAt.getTime() - e.startAt.getTime()) problems.push('সময়কাল উইন্ডোর চেয়ে বেশি');
  }
  if (e.access.type === 'batch' && !e.access.batchIds?.length) problems.push('ব্যাচ বেছে নিন');
  if (e.access.type === 'code' && !e.access.codeHash) problems.push('অ্যাক্সেস কোড দিন');

  const found = e.questionIds.length ? await usableQuestions(e.questionIds, req.user!.id, e.subjectSlug) : [];
  if (e.questionIds.length && found.length !== e.questionIds.length) problems.push('কিছু প্রশ্ন আর ব্যবহারযোগ্য নয়');
  if (problems.length) throw AppError.rule('PUBLISH_VALIDATION', 'প্রকাশের আগে ঠিক করুন', problems);

  const byId = new Map(found.map((q) => [q._id.toString(), q]));
  const items: ExamItem[] = e.questionIds.map((id, i) => {
    const q = byId.get(id.toString())!;
    return {
      questionId: q._id,
      order: i + 1,
      text: q.text,
      imageUrl: q.imageUrl,
      options: q.options,
      correctKey: q.correctKey,
      explanation: q.explanation,
      chapterId: q.chapterId,
      difficulty: q.difficulty,
      subjectSlug: q.subjectSlug,
      topic: q.topic?.trim() || null,
      tags: q.tags ?? [],
    };
  });

  const r = await exams().updateOne(
    { _id: e._id, status: 'draft' },
    {
      $set: {
        status: 'published',
        items,
        questionCount: items.length,
        totalMarks: items.length * e.marksPerQuestion,
        publishedAt: new Date(),
        updatedAt: new Date(),
      },
    },
  );
  if (!r.matchedCount) throw AppError.rule('EXAM_LOCKED', 'পরীক্ষা ইতিমধ্যে প্রকাশিত');
  await questions().updateMany({ _id: { $in: e.questionIds } }, { $inc: { usageCount: 1 } });
  await logAudit({ actorId: req.user!.id, action: 'exam.published', targetType: 'exam', targetId: e._id.toString() });
  ok(res, { published: true, questionCount: items.length });
});

examsRouter.post('/:id/close', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  if (e.status !== 'published') throw AppError.rule('EXAM_LOCKED', 'শুধু প্রকাশিত পরীক্ষা বন্ধ করা যায়');
  await exams().updateOne({ _id: e._id }, { $set: { status: 'closed', updatedAt: new Date() } });
  // চলমান সবার উত্তর এখনই জমা
  const running = await attempts().find({ examId: e._id, status: 'in_progress' }).toArray();
  for (const a of running) await finalizeAttempt(a, e, 'auto');
  ok(res, { closed: true, finalized: running.length });
});

examsRouter.post('/:id/release-results', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  await exams().updateOne({ _id: e._id }, { $set: { resultsReleased: true, updatedAt: new Date() } });
  // প্রকাশের সঙ্গে সঙ্গে সবার অ্যানালিটিক্স রোলআপ
  const fresh = await exams().findOne({ _id: e._id });
  if (fresh) await applyPendingForExam(fresh).catch(() => 0);
  await logAudit({ actorId: req.user!.id, action: 'results.released', targetType: 'exam', targetId: e._id.toString() });
  ok(res, { released: true });
});

// ───── ফলাফল / রিপোর্ট ─────

async function bestAttempts(e: ExamDoc) {
  await finalizeExpiredForExam(e);
  const all = await attempts()
    .find({ examId: e._id, status: { $in: ['submitted', 'auto_submitted'] } })
    .sort({ 'result.score': -1, submittedAt: 1 })
    .toArray();
  const best = new Map<string, (typeof all)[number]>();
  for (const a of all) if (!best.has(a.studentId)) best.set(a.studentId, a);
  const rows = [...best.values()].sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0));
  const us = await users()
    .find({ _id: { $in: rows.map((r) => new ObjectId(r.studentId)) } })
    .toArray();
  const byId = new Map(us.map((u) => [u._id.toString(), u]));
  let lastScore = Number.NaN;
  let lastRank = 0;
  return rows.map((a, i) => {
    const score = a.result?.score ?? 0;
    const rank = score === lastScore ? lastRank : i + 1;
    lastScore = score;
    lastRank = rank;
    const u = byId.get(a.studentId);
    return {
      rank,
      attemptId: a._id.toString(),
      studentId: a.studentId,
      name: u?.name ?? '—',
      email: u?.email ?? '—',
      institution: u?.institution ?? '',
      status: a.status,
      score,
      totalMarks: a.result?.totalMarks ?? 0,
      percentage: a.result?.percentage ?? 0,
      correct: a.result?.correct ?? 0,
      wrong: a.result?.wrong ?? 0,
      skipped: a.result?.skipped ?? 0,
      submittedAt: a.submittedAt ?? null,
      flagCount: a.flags.filter((f) => f.type === 'tab_hidden' || f.type === 'copy_attempt').length,
    };
  });
}

examsRouter.get('/:id/results', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  ok(res, await bestAttempts(e));
});

const csvCell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // CSV/Excel ফর্মুলা ইনজেকশন প্রতিরোধ
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

examsRouter.get('/:id/results.csv', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  const rows = await bestAttempts(e);
  const head = ['র‍্যাংক', 'নাম', 'ইমেইল', 'প্রতিষ্ঠান', 'নম্বর', 'মোট', 'শতাংশ', 'সঠিক', 'ভুল', 'বাদ', 'সন্দেহজনক ঘটনা', 'জমার সময়'];
  const lines = [head.join(',')].concat(
    rows.map((r) =>
      [r.rank, r.name, r.email, r.institution, r.score, r.totalMarks, r.percentage, r.correct, r.wrong, r.skipped, r.flagCount, r.submittedAt?.toISOString() ?? '']
        .map(csvCell)
        .join(','),
    ),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="results-${e._id}.csv"`);
  res.send('\uFEFF' + lines.join('\n')); // BOM — Excel-এ বাংলা ঠিক দেখাতে
});

examsRouter.get('/:id/analytics', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  const rows = await bestAttempts(e);
  const scores = rows.map((r) => r.percentage).sort((a, b) => a - b);
  const n = scores.length;
  const avg = n ? scores.reduce((s, x) => s + x, 0) / n : 0;
  const median = n ? (n % 2 ? scores[(n - 1) / 2]! : (scores[n / 2 - 1]! + scores[n / 2]!) / 2) : 0;
  const buckets = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i * 10 + 10, count: 0 }));
  for (const s of scores) buckets[Math.min(9, Math.floor(s / 10))]!.count++;

  // প্রশ্নভিত্তিক সঠিক-হার
  const all = await attempts()
    .find({ examId: e._id, status: { $in: ['submitted', 'auto_submitted'] } }, { projection: { answers: 1 } })
    .toArray();
  const perQuestion = (e.items ?? []).map((it) => {
    let correct = 0;
    let wrong = 0;
    for (const a of all) {
      const k = a.answers[it.questionId.toString()]?.key;
      if (!k) continue;
      if (k === it.correctKey) correct++;
      else wrong++;
    }
    const answered = correct + wrong;
    return {
      questionId: it.questionId.toString(),
      order: it.order,
      text: it.text,
      correctKey: it.correctKey,
      correct,
      wrong,
      skipped: all.length - answered,
      correctRate: answered ? Math.round((correct / answered) * 100) : 0,
    };
  });

  const subj = await subjects().findOne({ slug: e.subjectSlug });
  ok(res, {
    participants: n,
    average: Math.round(avg * 100) / 100,
    median: Math.round(median * 100) / 100,
    highest: n ? scores[n - 1] : 0,
    lowest: n ? scores[0] : 0,
    distribution: buckets,
    perQuestion,
    chapterNames: Object.fromEntries((subj?.chapters ?? []).map((c) => [c.id, c.nameBn])),
  });
});

examsRouter.get('/:id/attempts/:attemptId', async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user!.id);
  const a = await attempts().findOne({ _id: oid(String(req.params.attemptId)), examId: e._id });
  if (!a) throw AppError.notFound('Attempt পাওয়া যায়নি');
  ok(res, {
    id: a._id.toString(),
    studentId: a.studentId,
    status: a.status,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt ?? null,
    result: a.result ?? null,
    flags: a.flags,
  });
});
