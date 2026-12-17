import { Router } from 'express';
import { ObjectId, type Filter } from 'mongodb';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { parseWith, validateBody } from '../../middleware/validate.js';
import { AppError } from '../../lib/errors.js';
import { ok } from '../../lib/response.js';
import { paginationSchema, skipOf } from '../../lib/pagination.js';
import {
  logAudit,
  teacherApplications,
  users,
  type TeacherApplicationDoc,
  type UserDoc,
} from '../../db/collections.js';
import { setRole, setStatus, findUser } from '../users/users.service.js';
import { ROLES, STATUSES } from '../users/profile.schema.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

const objectId = (v: string) => {
  if (!ObjectId.isValid(v)) throw AppError.notFound();
  return new ObjectId(v);
};

// ───── শিক্ষক আবেদন ─────

const appListQuery = paginationSchema.extend({
  status: z.enum(['pending', 'approved', 'rejected']).default('pending'),
});

adminRouter.get('/teacher-applications', async (req, res) => {
  const q = parseWith(appListQuery, req.query);
  const filter: Filter<TeacherApplicationDoc> = { status: q.status };
  const [items, total] = await Promise.all([
    teacherApplications().find(filter).sort({ createdAt: -1 }).skip(skipOf(q)).limit(q.limit).toArray(),
    teacherApplications().countDocuments(filter),
  ]);

  // আবেদনকারীর নাম/ইমেইল সংযুক্ত করা
  const userIds = items.map((a) => new ObjectId(a.userId));
  const userDocs = await users().find({ _id: { $in: userIds } }).toArray();
  const byId = new Map(userDocs.map((u) => [u._id.toString(), u]));

  ok(
    res,
    items.map((a) => ({
      id: a._id.toString(),
      status: a.status,
      subjects: a.subjects,
      institution: a.institution,
      experience: a.experience,
      rejectionReason: a.rejectionReason ?? null,
      createdAt: a.createdAt,
      applicant: {
        id: a.userId,
        name: byId.get(a.userId)?.name ?? '—',
        email: byId.get(a.userId)?.email ?? '—',
      },
    })),
    { page: q.page, limit: q.limit, total },
  );
});

adminRouter.post('/teacher-applications/:id/approve', async (req, res) => {
  const _id = objectId(String(req.params.id));
  const now = new Date();
  const app = await teacherApplications().findOneAndUpdate(
    { _id, status: 'pending' },
    { $set: { status: 'approved', reviewedBy: req.user!.id, reviewedAt: now, updatedAt: now } },
    { returnDocument: 'after' },
  );
  if (!app) throw AppError.rule('APPLICATION_NOT_PENDING', 'আবেদনটি অপেক্ষমাণ নেই বা পাওয়া যায়নি');

  await setRole(app.userId, 'teacher');
  await logAudit({
    actorId: req.user!.id,
    action: 'teacher.approved',
    targetType: 'user',
    targetId: app.userId,
  });
  ok(res, { id: _id.toString(), status: 'approved' });
});

const rejectSchema = z.object({ reason: z.string().trim().min(3).max(300) }).strict();

adminRouter.post(
  '/teacher-applications/:id/reject',
  validateBody(rejectSchema),
  async (req, res) => {
    const _id = objectId(String(req.params.id));
    const now = new Date();
    const app = await teacherApplications().findOneAndUpdate(
      { _id, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          rejectionReason: req.body.reason,
          reviewedBy: req.user!.id,
          reviewedAt: now,
          updatedAt: now,
        },
      },
      { returnDocument: 'after' },
    );
    if (!app) throw AppError.rule('APPLICATION_NOT_PENDING', 'আবেদনটি অপেক্ষমাণ নেই বা পাওয়া যায়নি');
    await logAudit({
      actorId: req.user!.id,
      action: 'teacher.rejected',
      targetType: 'user',
      targetId: app.userId,
      meta: { reason: req.body.reason },
    });
    ok(res, { id: _id.toString(), status: 'rejected' });
  },
);

// ───── ব্যবহারকারী ব্যবস্থাপনা ─────

const userListQuery = paginationSchema.extend({
  role: z.enum(ROLES).optional(),
  status: z.enum(STATUSES).optional(),
  q: z.string().trim().max(80).optional(),
});

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

adminRouter.get('/users', async (req, res) => {
  const q = parseWith(userListQuery, req.query);
  const filter: Filter<UserDoc> = {};
  if (q.role) filter.role = q.role;
  if (q.status) filter.status = q.status;
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    users().find(filter).sort({ createdAt: -1 }).skip(skipOf(q)).limit(q.limit).toArray(),
    users().countDocuments(filter),
  ]);
  ok(
    res,
    items.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      role: u.role ?? 'student',
      status: u.status ?? 'active',
      institution: u.institution ?? null,
      createdAt: u.createdAt,
    })),
    { page: q.page, limit: q.limit, total },
  );
});

const statusSchema = z.object({ status: z.enum(STATUSES) }).strict();

adminRouter.patch('/users/:id/status', validateBody(statusSchema), async (req, res) => {
  const id = String(req.params.id);
  objectId(id);
  if (id === req.user!.id) throw AppError.rule('CANNOT_BLOCK_SELF', 'নিজের অ্যাকাউন্ট ব্লক করা যাবে না');

  const target = await findUser(id);
  if (!target) throw AppError.notFound('ব্যবহারকারী পাওয়া যায়নি');
  if ((target as { role?: string }).role === 'admin') {
    throw AppError.rule('CANNOT_BLOCK_ADMIN', 'অন্য Admin-কে ব্লক করা যাবে না');
  }

  await setStatus(id, req.body.status);
  await logAudit({
    actorId: req.user!.id,
    action: req.body.status === 'blocked' ? 'user.blocked' : 'user.unblocked',
    targetType: 'user',
    targetId: id,
  });
  ok(res, { id, status: req.body.status });
});
