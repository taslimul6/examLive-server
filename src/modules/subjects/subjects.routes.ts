import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError } from '../../lib/errors.js';
import { ok } from '../../lib/response.js';
import { subjects } from '../../db/collections.js';

export const subjectsRouter = Router();

subjectsRouter.get('/', requireAuth, async (_req, res) => {
  const items = await subjects().find({ isActive: true }).sort({ slug: 1 }).toArray();
  ok(
    res,
    items.map((s) => ({
      slug: s.slug,
      nameBn: s.nameBn,
      nameEn: s.nameEn,
      group: s.group,
      chapters: s.chapters,
    })),
  );
});

const chapterSchema = z.object({
  nameBn: z.string().trim().min(2).max(120),
});

subjectsRouter.post(
  '/:slug/chapters',
  requireAuth,
  requireRole('admin'),
  validateBody(chapterSchema),
  async (req, res) => {
    const s = await subjects().findOne({ slug: String(req.params.slug) });
    if (!s) throw AppError.notFound('বিষয় পাওয়া যায়নি');
    const no = Math.max(0, ...s.chapters.map((c) => c.no)) + 1; // কখনো পুনর্ব্যবহার নয়
    const id = `ch-${String(no).padStart(2, '0')}`;
    await subjects().updateOne(
      { slug: s.slug },
      {
        $push: { chapters: { id, no, nameBn: req.body.nameBn, topics: [] } },
        $set: { updatedAt: new Date() },
      },
    );
    ok(res, { id, no, nameBn: req.body.nameBn });
  },
);
