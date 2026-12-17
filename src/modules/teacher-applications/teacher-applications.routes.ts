import { Router } from 'express';
import { MongoServerError } from 'mongodb';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError } from '../../lib/errors.js';
import { created, ok } from '../../lib/response.js';
import { teacherApplications } from '../../db/collections.js';

export const teacherApplicationsRouter = Router();

const applySchema = z
  .object({
    subjects: z
      .array(z.string().trim().regex(/^[a-z0-9-]{2,40}$/, 'বিষয়ের স্লাগ সঠিক নয়'))
      .min(1, 'কমপক্ষে একটি বিষয় বেছে নিন')
      .max(10),
    institution: z.string().trim().min(2).max(120),
    experience: z.string().trim().min(10, 'অভিজ্ঞতা সম্পর্কে একটু বিস্তারিত লিখুন').max(1000),
  })
  .strict();

teacherApplicationsRouter.use(requireAuth);

// আবেদন — শুধু শিক্ষার্থী
teacherApplicationsRouter.post(
  '/',
  requireRole('student'),
  validateBody(applySchema),
  async (req, res) => {
    const now = new Date();
    try {
      const doc = {
        userId: req.user!.id,
        ...req.body,
        status: 'pending' as const,
        createdAt: now,
        updatedAt: now,
      };
      const r = await teacherApplications().insertOne(doc as never);
      created(res, { id: r.insertedId.toString(), status: 'pending' });
    } catch (e) {
      // partial unique index: এক ব্যবহারকারীর একটির বেশি pending নয়
      if (e instanceof MongoServerError && e.code === 11000) {
        throw AppError.conflict('আপনার একটি আবেদন ইতিমধ্যে অপেক্ষমাণ আছে');
      }
      throw e;
    }
  },
);

teacherApplicationsRouter.get('/mine', async (req, res) => {
  const app = await teacherApplications()
    .find({ userId: req.user!.id })
    .sort({ createdAt: -1 })
    .limit(1)
    .next();
  ok(
    res,
    app
      ? {
          id: app._id.toString(),
          status: app.status,
          subjects: app.subjects,
          institution: app.institution,
          rejectionReason: app.rejectionReason ?? null,
          createdAt: app.createdAt,
        }
      : null,
  );
});
