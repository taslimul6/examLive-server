import { Router } from 'express';
import { ObjectId, type Filter } from 'mongodb';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { parseWith, validateBody } from '../../middleware/validate.js';
import { AppError } from '../../lib/errors.js';
import { created, ok } from '../../lib/response.js';
import { paginationSchema, skipOf } from '../../lib/pagination.js';
import { questions, type QuestionDoc } from '../../db/collections.js';
import { chapterExists } from '../subjects/subjects.service.js';
import {
  createQuestionSchema,
  DIFFICULTIES,
  importRowsSchema,
  updateQuestionSchema,
} from './questions.schema.js';

export const questionsRouter = Router();
questionsRouter.use(requireAuth, requireRole('teacher', 'admin'));

const oid = (v: string) => {
  if (!ObjectId.isValid(v)) throw AppError.notFound('প্রশ্ন পাওয়া যায়নি');
  return new ObjectId(v);
};

export function toQuestionDto(q: QuestionDoc, opts: { includeAnswer?: boolean } = { includeAnswer: true }) {
  return {
    id: q._id.toString(),
    subjectSlug: q.subjectSlug,
    chapterId: q.chapterId,
    topic: q.topic ?? null,
    text: q.text,
    imageUrl: q.imageUrl ?? null,
    options: q.options,
    ...(opts.includeAnswer ? { correctKey: q.correctKey, explanation: q.explanation ?? null } : {}),
    difficulty: q.difficulty,
    tags: q.tags,
    origin: q.origin ?? null,
    visibility: q.visibility,
    verified: q.verified,
    source: q.source,
    reviewStatus: q.reviewStatus,
    createdBy: q.createdBy,
    usageCount: q.usageCount,
    createdAt: q.createdAt,
  };
}

const listQuery = paginationSchema.extend({
  scope: z.enum(['mine', 'public']).default('mine'),
  subjectSlug: z.string().optional(),
  chapterId: z.string().optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  reviewStatus: z.enum(['approved', 'pending_review']).optional(),
  exam: z.string().trim().max(60).optional(),
  year: z.string().trim().max(20).optional(),
  q: z.string().trim().max(80).optional(),
});

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

questionsRouter.get('/', async (req, res) => {
  const q = parseWith(listQuery, req.query);
  const filter: Filter<QuestionDoc> = { archivedAt: null };
  if (q.scope === 'mine') {
    filter.createdBy = req.user!.id;
    if (q.reviewStatus) filter.reviewStatus = q.reviewStatus;
  } else {
    filter.visibility = 'public';
    filter.reviewStatus = 'approved';
  }
  if (q.subjectSlug) filter.subjectSlug = q.subjectSlug;
  if (q.chapterId) filter.chapterId = q.chapterId;
  if (q.difficulty) filter.difficulty = q.difficulty;
  if (q.exam) filter['origin.exam'] = q.exam;
  if (q.year) filter['origin.year'] = q.year;
  if (q.q) filter.text = { $regex: escapeRegex(q.q), $options: 'i' };

  const [items, total] = await Promise.all([
    questions().find(filter).sort({ createdAt: -1 }).skip(skipOf(q)).limit(q.limit).toArray(),
    questions().countDocuments(filter),
  ]);
  ok(
    res,
    items.map((x) => toQuestionDto(x)),
    { page: q.page, limit: q.limit, total },
  );
});

// প্রশ্ন ব্যাংকের পরিসংখ্যান (মোট, বিষয়ভিত্তিক, পরীক্ষাভিত্তিক)
questionsRouter.get('/stats', async (req, res) => {
  const scope = req.query.scope === 'public' ? 'public' : 'mine';
  const match: Filter<QuestionDoc> =
    scope === 'mine'
      ? { archivedAt: null, createdBy: req.user!.id }
      : { archivedAt: null, visibility: 'public', reviewStatus: 'approved' };
  const [r] = await questions()
    .aggregate<{
      total: { n: number }[];
      bySubject: { _id: string; n: number }[];
      byExam: { _id: string; n: number }[];
      pending: { n: number }[];
    }>([
      { $match: match },
      {
        $facet: {
          total: [{ $count: 'n' }],
          bySubject: [{ $group: { _id: '$subjectSlug', n: { $sum: 1 } } }, { $sort: { n: -1 } }],
          byExam: [{ $match: { 'origin.exam': { $exists: true } } }, { $group: { _id: '$origin.exam', n: { $sum: 1 } } }, { $sort: { n: -1 } }],
          pending: [{ $match: { reviewStatus: 'pending_review' } }, { $count: 'n' }],
        },
      },
    ])
    .toArray();
  ok(res, {
    total: r?.total[0]?.n ?? 0,
    pending: r?.pending[0]?.n ?? 0,
    bySubject: (r?.bySubject ?? []).map((x) => ({ subjectSlug: x._id, count: x.n })),
    byExam: (r?.byExam ?? []).map((x) => ({ exam: x._id, count: x.n })),
  });
});

async function buildDoc(
  input: z.infer<typeof createQuestionSchema>,
  userId: string,
  source: QuestionDoc['source'],
): Promise<Omit<QuestionDoc, '_id'>> {
  if (!(await chapterExists(input.subjectSlug, input.chapterId))) {
    throw AppError.validation([{ path: 'chapterId', message: 'বিষয়/অধ্যায় সঠিক নয়' }]);
  }
  const now = new Date();
  return {
    ...input,
    tags: input.tags ?? [],
    verified: false,
    source,
    reviewStatus: 'approved',
    createdBy: userId,
    usageCount: 0,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

questionsRouter.post('/', validateBody(createQuestionSchema), async (req, res) => {
  const doc = await buildDoc(req.body, req.user!.id, 'manual');
  const r = await questions().insertOne(doc as QuestionDoc);
  created(res, { id: r.insertedId.toString() });
});

// বাল্ক ইম্পোর্ট (CSV ক্লায়েন্টে পার্স হয়ে JSON সারি হিসেবে আসে)
questionsRouter.post('/import', validateBody(importRowsSchema), async (req, res) => {
  const { rows, dryRun } = req.body as z.infer<typeof importRowsSchema>;
  const report: { row: number; ok: boolean; errors?: string[] }[] = [];
  const valid: Omit<QuestionDoc, '_id'>[] = [];

  for (let i = 0; i < rows.length; i++) {
    const parsed = createQuestionSchema.safeParse(rows[i]);
    if (!parsed.success) {
      report.push({ row: i + 1, ok: false, errors: parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`) });
      continue;
    }
    try {
      valid.push(await buildDoc(parsed.data, req.user!.id, 'import'));
      report.push({ row: i + 1, ok: true });
    } catch (e) {
      report.push({ row: i + 1, ok: false, errors: [e instanceof AppError ? 'বিষয়/অধ্যায় সঠিক নয়' : 'ত্রুটি'] });
    }
  }
  if (!dryRun && valid.length) await questions().insertMany(valid as QuestionDoc[]);
  ok(res, { total: rows.length, valid: valid.length, invalid: rows.length - valid.length, inserted: dryRun ? 0 : valid.length, report });
});

// AI খসড়া রিভিউ
const reviewSchema = z
  .object({ approve: z.array(z.string()).max(100).default([]), reject: z.array(z.string()).max(100).default([]) })
  .strict();

questionsRouter.post('/review', validateBody(reviewSchema), async (req, res) => {
  const approve = (req.body.approve as string[]).filter(ObjectId.isValid).map((x) => new ObjectId(x));
  const reject = (req.body.reject as string[]).filter(ObjectId.isValid).map((x) => new ObjectId(x));
  const now = new Date();
  const a = approve.length
    ? await questions().updateMany(
        { _id: { $in: approve }, createdBy: req.user!.id, reviewStatus: 'pending_review' },
        { $set: { reviewStatus: 'approved', updatedAt: now } },
      )
    : { modifiedCount: 0 };
  const r = reject.length
    ? await questions().updateMany(
        { _id: { $in: reject }, createdBy: req.user!.id, reviewStatus: 'pending_review' },
        { $set: { archivedAt: now, updatedAt: now } },
      )
    : { modifiedCount: 0 };
  ok(res, { approved: a.modifiedCount, rejected: r.modifiedCount });
});

questionsRouter.get('/:id', async (req, res) => {
  const q = await questions().findOne({ _id: oid(String(req.params.id)), archivedAt: null });
  if (!q) throw AppError.notFound('প্রশ্ন পাওয়া যায়নি');
  const isOwner = q.createdBy === req.user!.id;
  const readable = isOwner || req.user!.role === 'admin' || (q.visibility === 'public' && q.reviewStatus === 'approved');
  if (!readable) throw AppError.notFound('প্রশ্ন পাওয়া যায়নি');
  ok(res, toQuestionDto(q));
});

questionsRouter.patch('/:id', validateBody(updateQuestionSchema), async (req, res) => {
  const _id = oid(String(req.params.id));
  const patch = req.body as Partial<QuestionDoc>;
  if (patch.subjectSlug || patch.chapterId) {
    const cur = await questions().findOne({ _id, createdBy: req.user!.id });
    if (!cur) throw AppError.notFound('প্রশ্ন পাওয়া যায়নি');
    const s = patch.subjectSlug ?? cur.subjectSlug;
    const c = patch.chapterId ?? cur.chapterId;
    if (!(await chapterExists(s, c))) {
      throw AppError.validation([{ path: 'chapterId', message: 'বিষয়/অধ্যায় সঠিক নয়' }]);
    }
  }
  // মালিকানা ফিল্টারেই (IDOR এড়াতে)
  const filter: Filter<QuestionDoc> = { _id, archivedAt: null };
  if (req.user!.role !== 'admin') filter.createdBy = req.user!.id;
  const r = await questions().updateOne(filter, { $set: { ...patch, updatedAt: new Date() } });
  if (!r.matchedCount) throw AppError.notFound('প্রশ্ন পাওয়া যায়নি');
  ok(res, { updated: true });
});

questionsRouter.delete('/:id', async (req, res) => {
  const filter: Filter<QuestionDoc> = { _id: oid(String(req.params.id)), archivedAt: null };
  if (req.user!.role !== 'admin') filter.createdBy = req.user!.id;
  const r = await questions().updateOne(filter, { $set: { archivedAt: new Date(), updatedAt: new Date() } });
  if (!r.matchedCount) throw AppError.notFound('প্রশ্ন পাওয়া যায়নি');
  ok(res, { archived: true });
});

questionsRouter.patch(
  '/:id/visibility',
  validateBody(z.object({ visibility: z.enum(['private', 'public']) }).strict()),
  async (req, res) => {
    const r = await questions().updateOne(
      { _id: oid(String(req.params.id)), createdBy: req.user!.id, archivedAt: null },
      { $set: { visibility: req.body.visibility, ...(req.body.visibility === 'private' ? { verified: false } : {}), updatedAt: new Date() } },
    );
    if (!r.matchedCount) throw AppError.notFound('প্রশ্ন পাওয়া যায়নি');
    ok(res, { visibility: req.body.visibility });
  },
);

// Admin: যাচাইকৃত চিহ্নিত করা
export const adminQuestionsRouter = Router();
adminQuestionsRouter.use(requireAuth, requireRole('admin'));
adminQuestionsRouter.patch(
  '/:id/verify',
  validateBody(z.object({ verified: z.boolean() }).strict()),
  async (req, res) => {
    const r = await questions().updateOne(
      { _id: oid(String(req.params.id)), visibility: 'public', archivedAt: null },
      { $set: { verified: req.body.verified, updatedAt: new Date() } },
    );
    if (!r.matchedCount) throw AppError.notFound('পাবলিক প্রশ্ন পাওয়া যায়নি');
    ok(res, { verified: req.body.verified });
  },
);
