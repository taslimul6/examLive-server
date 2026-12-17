import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { MongoServerError, ObjectId } from 'mongodb';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError } from '../../lib/errors.js';
import { created, ok } from '../../lib/response.js';
import { batchMembers, batches, users, type BatchDoc } from '../../db/collections.js';

// অস্পষ্ট অক্ষর (0/O, 1/I) বাদ
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const oid = (v: string) => {
  if (!ObjectId.isValid(v)) throw AppError.notFound('ব্যাচ পাওয়া যায়নি');
  return new ObjectId(v);
};

const dto = (b: BatchDoc, memberCount?: number) => ({
  id: b._id.toString(),
  name: b.name,
  description: b.description ?? null,
  joinCode: b.joinCode,
  joinEnabled: b.joinEnabled,
  createdAt: b.createdAt,
  ...(memberCount !== undefined ? { memberCount } : {}),
});

async function insertWithUniqueCode(base: Omit<BatchDoc, '_id' | 'joinCode'>) {
  for (let i = 0; i < 6; i++) {
    try {
      const doc = { ...base, joinCode: genCode() };
      const r = await batches().insertOne(doc as BatchDoc);
      return { ...doc, _id: r.insertedId } as BatchDoc;
    } catch (e) {
      if (!(e instanceof MongoServerError && e.code === 11000)) throw e;
    }
  }
  throw new AppError(500, 'INTERNAL', 'কোড তৈরি করা যায়নি, আবার চেষ্টা করুন');
}

// ───── শিক্ষক ─────
export const batchesRouter = Router();
batchesRouter.use(requireAuth, requireRole('teacher'));

batchesRouter.post(
  '/',
  validateBody(z.object({ name: z.string().trim().min(2).max(80), description: z.string().trim().max(300).optional() }).strict()),
  async (req, res) => {
    const now = new Date();
    const b = await insertWithUniqueCode({
      teacherId: req.user!.id,
      name: req.body.name,
      description: req.body.description,
      joinEnabled: true,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    created(res, dto(b, 0));
  },
);

batchesRouter.get('/', async (req, res) => {
  const items = await batches().find({ teacherId: req.user!.id, archivedAt: null }).sort({ createdAt: -1 }).toArray();
  const counts = await batchMembers()
    .aggregate<{ _id: ObjectId; n: number }>([
      { $match: { batchId: { $in: items.map((b) => b._id) }, status: 'active' } },
      { $group: { _id: '$batchId', n: { $sum: 1 } } },
    ])
    .toArray();
  const m = new Map(counts.map((c) => [c._id.toString(), c.n]));
  ok(res, items.map((b) => dto(b, m.get(b._id.toString()) ?? 0)));
});

batchesRouter.patch(
  '/:id',
  validateBody(
    z
      .object({
        name: z.string().trim().min(2).max(80),
        description: z.string().trim().max(300),
        joinEnabled: z.boolean(),
      })
      .partial()
      .strict(),
  ),
  async (req, res) => {
    const r = await batches().updateOne(
      { _id: oid(String(req.params.id)), teacherId: req.user!.id, archivedAt: null },
      { $set: { ...req.body, updatedAt: new Date() } },
    );
    if (!r.matchedCount) throw AppError.notFound('ব্যাচ পাওয়া যায়নি');
    ok(res, { updated: true });
  },
);

batchesRouter.post('/:id/regenerate-code', async (req, res) => {
  const _id = oid(String(req.params.id));
  for (let i = 0; i < 6; i++) {
    try {
      const code = genCode();
      const r = await batches().updateOne(
        { _id, teacherId: req.user!.id, archivedAt: null },
        { $set: { joinCode: code, updatedAt: new Date() } },
      );
      if (!r.matchedCount) throw AppError.notFound('ব্যাচ পাওয়া যায়নি');
      return ok(res, { joinCode: code });
    } catch (e) {
      if (!(e instanceof MongoServerError && e.code === 11000)) throw e;
    }
  }
  throw new AppError(500, 'INTERNAL', 'কোড তৈরি করা যায়নি');
});

batchesRouter.delete('/:id', async (req, res) => {
  const r = await batches().updateOne(
    { _id: oid(String(req.params.id)), teacherId: req.user!.id, archivedAt: null },
    { $set: { archivedAt: new Date(), joinEnabled: false, updatedAt: new Date() } },
  );
  if (!r.matchedCount) throw AppError.notFound('ব্যাচ পাওয়া যায়নি');
  ok(res, { archived: true });
});

batchesRouter.get('/:id/members', async (req, res) => {
  const _id = oid(String(req.params.id));
  const b = await batches().findOne({ _id, teacherId: req.user!.id, archivedAt: null });
  if (!b) throw AppError.notFound('ব্যাচ পাওয়া যায়নি');
  const ms = await batchMembers().find({ batchId: _id, status: 'active' }).sort({ joinedAt: -1 }).toArray();
  const us = await users()
    .find({ _id: { $in: ms.map((m) => new ObjectId(m.studentId)) } })
    .toArray();
  const byId = new Map(us.map((u) => [u._id.toString(), u]));
  ok(
    res,
    ms.map((m) => ({
      studentId: m.studentId,
      name: byId.get(m.studentId)?.name ?? '—',
      email: byId.get(m.studentId)?.email ?? '—',
      institution: byId.get(m.studentId)?.institution ?? null,
      joinedAt: m.joinedAt,
    })),
  );
});

batchesRouter.delete('/:id/members/:studentId', async (req, res) => {
  const _id = oid(String(req.params.id));
  const b = await batches().findOne({ _id, teacherId: req.user!.id });
  if (!b) throw AppError.notFound('ব্যাচ পাওয়া যায়নি');
  await batchMembers().updateOne(
    { batchId: _id, studentId: String(req.params.studentId) },
    { $set: { status: 'removed' } },
  );
  ok(res, { removed: true });
});

// ───── শিক্ষার্থী ─────
export const studentBatchesRouter = Router();
studentBatchesRouter.use(requireAuth, requireRole('student'));

studentBatchesRouter.post(
  '/join',
  validateBody(z.object({ joinCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,10}$/, 'কোড সঠিক নয়') }).strict()),
  async (req, res) => {
    const b = await batches().findOne({ joinCode: req.body.joinCode, archivedAt: null });
    if (!b || !b.joinEnabled) throw AppError.rule('BATCH_NOT_FOUND', 'এই কোডে কোনো ব্যাচ পাওয়া যায়নি');
    await batchMembers().updateOne(
      { batchId: b._id, studentId: req.user!.id },
      { $set: { status: 'active' }, $setOnInsert: { joinedAt: new Date() } },
      { upsert: true },
    );
    ok(res, { id: b._id.toString(), name: b.name });
  },
);

studentBatchesRouter.get('/', async (req, res) => {
  const ms = await batchMembers().find({ studentId: req.user!.id, status: 'active' }).toArray();
  const bs = await batches().find({ _id: { $in: ms.map((m) => m.batchId) }, archivedAt: null }).toArray();
  ok(res, bs.map((b) => ({ id: b._id.toString(), name: b.name, description: b.description ?? null })));
});

studentBatchesRouter.delete('/:batchId', async (req, res) => {
  await batchMembers().updateOne(
    { batchId: oid(String(req.params.batchId)), studentId: req.user!.id },
    { $set: { status: 'removed' } },
  );
  ok(res, { left: true });
});
