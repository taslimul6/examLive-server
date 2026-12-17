import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { parseWith } from '../../middleware/validate.js';
import { ok } from '../../lib/response.js';
import { paginationSchema, skipOf } from '../../lib/pagination.js';
import { attempts, exams, subjects } from '../../db/collections.js';
import { finalizeIfExpired, isResultVisible } from '../attempts/attempts.service.js';

export const historyRouter = Router();
const studentOnly = [requireAuth, requireRole('student')];

const q = paginationSchema.extend({ subjectSlug: z.string().optional() });

// মেয়াদোত্তীর্ণ চলমান Attempt-গুলো তালিকা দেখানোর আগে ফাইনালাইজ (লেজি)
async function finalizeMyExpired(studentId: string) {
  const now = new Date();
  const list = await attempts().find({ studentId, status: 'in_progress', endsAt: { $lte: now } }).limit(20).toArray();
  for (const a of list) {
    const e = await exams().findOne({ _id: a.examId });
    if (e) await finalizeIfExpired(a, e, now);
  }
}

historyRouter.get('/attempts', ...studentOnly, async (req, res) => {
  const p = parseWith(q, req.query);
  await finalizeMyExpired(req.user!.id);
  const filter = { studentId: req.user!.id, status: { $in: ['submitted', 'auto_submitted'] as const } };
  const total = await attempts().countDocuments({ ...filter, status: { $in: ['submitted', 'auto_submitted'] } });
  const list = await attempts()
    .find({ ...filter, status: { $in: ['submitted', 'auto_submitted'] } }, { projection: { answers: 0, questionOrder: 0, flags: 0 } })
    .sort({ submittedAt: -1 })
    .skip(skipOf(p))
    .limit(p.limit)
    .toArray();
  const es = await exams().find({ _id: { $in: list.map((a) => a.examId) } }, { projection: { items: 0 } }).toArray();
  const byId = new Map(es.map((e) => [e._id.toString(), e]));
  const now = new Date();
  const rows = list
    .map((a) => {
      const e = byId.get(a.examId.toString());
      const visible = !!e && isResultVisible(e, now);
      return {
        attemptId: a._id.toString(),
        exam: { id: a.examId.toString(), title: e?.title ?? '—', subjectSlug: e?.subjectSlug ?? '' },
        attemptNo: a.attemptNo,
        status: a.status,
        submittedAt: a.submittedAt ?? null,
        resultAvailable: visible,
        resultVisibility: e?.resultVisibility ?? null,
        availableAt: e?.resultVisibility === 'after_window' ? (e.endAt ?? null) : null,
        result: visible && a.result ? { score: a.result.score, totalMarks: a.result.totalMarks, percentage: a.result.percentage, correct: a.result.correct, wrong: a.result.wrong, skipped: a.result.skipped } : null,
      };
    })
    .filter((r) => !p.subjectSlug || r.exam.subjectSlug === p.subjectSlug);
  ok(res, rows, { page: p.page, limit: p.limit, total });
});

historyRouter.get('/stats', ...studentOnly, async (req, res) => {
  await finalizeMyExpired(req.user!.id);
  const list = await attempts()
    .find({ studentId: req.user!.id, status: { $in: ['submitted', 'auto_submitted'] } }, { projection: { answers: 0, questionOrder: 0, flags: 0 } })
    .sort({ submittedAt: 1 })
    .limit(300)
    .toArray();
  const es = await exams().find({ _id: { $in: list.map((a) => a.examId) } }, { projection: { items: 0 } }).toArray();
  const exById = new Map(es.map((e) => [e._id.toString(), e]));
  const subs = await subjects().find({}).toArray();
  const subName = new Map(subs.map((s) => [s.slug, s.nameBn]));
  const chName = new Map<string, string>(subs.flatMap((s) => s.chapters.map((c): [string, string] => [`${s.slug}/${c.id}`, c.nameBn])));

  const bySubject = new Map<string, { sum: number; n: number }>();
  const byChapter = new Map<string, { correct: number; total: number; subject: string; chapterId: string }>();
  const trend: { at: Date | null; title: string; percentage: number }[] = [];
  let sum = 0;
  let n = 0;

  for (const a of list) {
    const e = exById.get(a.examId.toString());
    if (!e || !isResultVisible(e) || !a.result) continue; // প্রকাশিত ফলাফলই শুধু
    n++;
    sum += a.result.percentage;
    trend.push({ at: a.submittedAt ?? null, title: e.title, percentage: a.result.percentage });
    const s = bySubject.get(e.subjectSlug) ?? { sum: 0, n: 0 };
    s.sum += a.result.percentage;
    s.n++;
    bySubject.set(e.subjectSlug, s);
    for (const c of a.result.byChapter) {
      const k = `${e.subjectSlug}/${c.chapterId}`;
      const cur = byChapter.get(k) ?? { correct: 0, total: 0, subject: e.subjectSlug, chapterId: c.chapterId };
      cur.correct += c.correct;
      cur.total += c.correct + c.wrong + c.skipped;
      byChapter.set(k, cur);
    }
  }

  const weak = [...byChapter.entries()]
    .filter(([, v]) => v.total >= 3)
    .map(([k, v]) => ({
      subjectSlug: v.subject,
      subjectName: subName.get(v.subject) ?? v.subject,
      chapterId: v.chapterId,
      chapterName: chName.get(k) ?? v.chapterId,
      accuracy: Math.round((v.correct / v.total) * 100),
      questions: v.total,
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 5);

  ok(res, {
    totalExams: n,
    averagePercentage: n ? Math.round((sum / n) * 100) / 100 : 0,
    bySubject: [...bySubject.entries()].map(([slug, v]) => ({ subjectSlug: slug, nameBn: subName.get(slug) ?? slug, average: Math.round((v.sum / v.n) * 100) / 100, exams: v.n })),
    trend: trend.slice(-20),
    weakChapters: weak,
  });
});
