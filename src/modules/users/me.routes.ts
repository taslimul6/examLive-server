import { Router } from 'express';
import { requireAuth } from '../../auth/middleware.js';
import { validateBody } from '../../middleware/validate.js';
import { ok } from '../../lib/response.js';
import { updateProfileSchema } from './profile.schema.js';
import { updateProfile } from './users.service.js';
import { teacherApplications } from '../../db/collections.js';

export const meRouter = Router();

meRouter.use(requireAuth);

meRouter.get('/', async (req, res) => {
  const user = req.user!;
  // শিক্ষক-আবেদনের সর্বশেষ অবস্থা (UI-তে "আবেদন করুন" না "অপেক্ষমাণ" দেখাতে)
  const app = await teacherApplications()
    .find({ userId: user.id })
    .sort({ createdAt: -1 })
    .limit(1)
    .next();
  ok(res, {
    ...user,
    teacherApplication: app ? { status: app.status, rejectionReason: app.rejectionReason ?? null } : null,
  });
});

meRouter.patch('/', validateBody(updateProfileSchema), async (req, res) => {
  await updateProfile(req.user!.id, req.body);
  ok(res, { updated: true });
});
