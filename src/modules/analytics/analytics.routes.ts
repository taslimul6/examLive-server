import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { parseWith } from '../../middleware/validate.js';
import { ok } from '../../lib/response.js';
import {
  attempts,
  exams,
  questions,
  responses,
  studentStats,
  subjects,
  type StudentStatDoc,
} from '../../db/collections.js';
import { FORMULA_VERSION, derive, mergeStats, type StatCore } from '../../lib/analytics.js';
import { isResultVisible } from '../attempts/attempts.service.js';
import { ensureStudentAnalytics } from './analytics.service.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth, requireRole('student'));
// পড়ার আগে অপেক্ষমাণ attempt (ব্যাকফিল/ফল-প্রকাশ) প্রসেস
analyticsRouter.use(async (req, _res, next) => {
  try {
    await ensureStudentAnalytics(req.user!.id);
    next();
  } catch (e) {
    next(e);
  }
});

const r2 = (n: number) => Math.round(n * 100) / 100;

/** স্টাট (একক সেল বা মার্জড) → API-র মান */
function view(s: StatCore) {
  const d = derive(s);
  const overall = s.wAnswered ? (s.wCorrect / s.wAnswered) * 100 : null;
  const recent = s.ewma == null ? null : s.ewma * 100;
  const delta = overall != null && recent != null ? recent - overall : 0;
  return {
    questions: s.n,
    correct: s.correct,
    wrong: s.wrong,
    skipped: s.skipped,
    accuracy: d.accuracy,
    mastery: d.mastery,
    level: d.level,
    confidence: d.confidence,
    priority: d.priority,
    trend: delta > 3 ? 'up' : delta < -3 ? 'down' : 'flat',
    byDifficulty: Object.fromEntries(
      (['easy', 'medium', 'hard'] as const).map((k) => {
        const b = s.byDifficulty[k];
        const a = b.correct + b.wrong;
        return [k, { ...b, accuracy: a ? r2((b.correct / a) * 100) : null }];
      }),
    ),
    hardAccuracy: d.hardAccuracy,
    hardRating: s.hardN ? s.hardRating : null,
    skipRate: d.skipRate,
    avgTimeMs: d.avgTimeMs,
    changedAnswerCount: s.changedAnswerCount,
    marks: s.marks,
    lastAt: s.lastAt,
  };
}

async function names() {
  const subs = await subjects().find({}).toArray();
  return {
    subject: new Map(subs.map((s) => [s.slug, s.nameBn])),
    chapter: new Map(subs.flatMap((s) => s.chapters.map((c): [string, string] => [`${s.slug}/${c.id}`, c.nameBn]))),
  };
}

function group<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    const a = m.get(k);
    if (a) a.push(x);
    else m.set(k, [x]);
  }
  return m;
}

const myCells = (studentId: string) => studentStats().find({ studentId }).toArray();

/** প্রকাশিত ফলাফলসহ জমা-দেওয়া attempt (সর্বশেষ ৩০০) */
async function visibleAttempts(studentId: string) {
  const list = await attempts()
    .find(
      { studentId, status: { $in: ['submitted', 'auto_submitted'] } },
      { projection: { answers: 0, questionOrder: 0, flags: 0 } },
    )
    .sort({ submittedAt: -1 })
    .limit(300)
    .toArray();
  const es = await exams()
    .find({ _id: { $in: list.map((a) => a.examId) } }, { projection: { items: 0 } })
    .toArray();
  const byId = new Map(es.map((e) => [e._id.toString(), e]));
  const now = new Date();
  const rows = [];
  let pending = 0;
  for (const a of list) {
    const e = byId.get(a.examId.toString());
    if (!e || !a.result) continue;
    if (!isResultVisible(e, now)) {
      pending++;
      continue;
    }
    rows.push({ a, e });
  }
  return { rows: rows.reverse(), pending }; // পুরনো → নতুন
}

// ───── সংক্ষিপ্তসার ─────
analyticsRouter.get('/overview', async (req, res) => {
  const [cells, { rows, pending }] = await Promise.all([myCells(req.user!.id), visibleAttempts(req.user!.id)]);
  const pcts = rows.map((x) => x.a.result!.percentage);
  const sum = pcts.reduce((s, x) => s + x, 0);
  const last5 = pcts.slice(-5);
  const prev5 = pcts.slice(-10, -5);
  const avg = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
  const merged = mergeStats(cells);
  res.setHeader('Cache-Control', 'no-store');
  ok(res, {
    formulaVersion: FORMULA_VERSION,
    totalExams: rows.length,
    pendingResults: pending,
    averagePercentage: rows.length ? r2(sum / rows.length) : 0,
    bestPercentage: pcts.length ? Math.max(...pcts) : 0,
    lastPercentage: pcts.length ? pcts[pcts.length - 1] : null,
    recentChange: avg(last5) != null && avg(prev5) != null ? r2(avg(last5)! - avg(prev5)!) : null,
    overall: view(merged),
    trend: rows.slice(-20).map(({ a, e }) => ({
      attemptId: a._id.toString(),
      title: e.title,
      at: a.submittedAt ?? null,
      percentage: a.result!.percentage,
      score: a.result!.score,
      totalMarks: a.result!.totalMarks,
    })),
  });
});

// ───── বিষয় / অধ্যায় / টপিক ─────
analyticsRouter.get('/subjects', async (req, res) => {
  const [cells, nm] = await Promise.all([myCells(req.user!.id), names()]);
  const out = [...group(cells, (c) => c.subjectSlug).entries()].map(([slug, list]) => ({
    subjectSlug: slug,
    nameBn: nm.subject.get(slug) ?? slug,
    chapters: new Set(list.map((c) => c.chapterId)).size,
    ...view(mergeStats(list)),
  }));
  ok(res, out.sort((a, b) => b.priority - a.priority));
});

analyticsRouter.get('/subjects/:slug/chapters', async (req, res) => {
  const slug = String(req.params.slug);
  const [cells, nm] = await Promise.all([studentStats().find({ studentId: req.user!.id, subjectSlug: slug }).toArray(), names()]);
  const out = [...group(cells, (c) => c.chapterId).entries()].map(([chapterId, list]) => ({
    chapterId,
    nameBn: nm.chapter.get(`${slug}/${chapterId}`) ?? chapterId,
    topics: list.filter((c) => c.topic).length,
    ...view(mergeStats(list)),
  }));
  ok(res, out.sort((a, b) => a.chapterId.localeCompare(b.chapterId)));
});

analyticsRouter.get('/subjects/:slug/chapters/:chapterId/topics', async (req, res) => {
  const cells = await studentStats()
    .find({ studentId: req.user!.id, subjectSlug: String(req.params.slug), chapterId: String(req.params.chapterId) })
    .toArray();
  ok(res, cells.map((c) => ({ topic: c.topic ?? 'অন্যান্য (টপিক নির্ধারিত নয়)', mapped: !!c.topic, ...view(c) })).sort((a, b) => b.priority - a.priority));
});

// ───── দুর্বলতা ও অগ্রাধিকার ─────
const weakQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(10), subject: z.string().optional() });

function reason(v: ReturnType<typeof view>): string {
  const t = v.trend === 'down' ? ' · সাম্প্রতিক ফল নিচের দিকে' : v.trend === 'up' ? ' · সাম্প্রতিক উন্নতি হচ্ছে' : '';
  return `${v.questions}টি প্রশ্নে সঠিক-হার ${v.accuracy}%${t}`;
}

analyticsRouter.get('/weak', async (req, res) => {
  const q = parseWith(weakQuery, req.query);
  const [all, nm] = await Promise.all([myCells(req.user!.id), names()]);
  const cells = q.subject ? all.filter((c) => c.subjectSlug === q.subject) : all;
  const pick = (v: ReturnType<typeof view>) => v.level === 'weak' || v.level === 'developing';

  const chapters = [...group(cells, (c) => `${c.subjectSlug}/${c.chapterId}`).entries()]
    .map(([k, list]) => {
      const v = view(mergeStats(list));
      return { subjectSlug: list[0]!.subjectSlug, subjectName: nm.subject.get(list[0]!.subjectSlug) ?? '', chapterId: list[0]!.chapterId, chapterName: nm.chapter.get(k) ?? list[0]!.chapterId, ...v, reason: reason(v) };
    })
    .filter(pick)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, q.limit);

  const topics = cells
    .filter((c) => c.topic)
    .map((c: StudentStatDoc) => {
      const v = view(c);
      return { subjectSlug: c.subjectSlug, subjectName: nm.subject.get(c.subjectSlug) ?? '', chapterId: c.chapterId, chapterName: nm.chapter.get(`${c.subjectSlug}/${c.chapterId}`) ?? c.chapterId, topic: c.topic!, ...v, reason: reason(v) };
    })
    .filter(pick)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, q.limit);

  const strong = [...group(cells, (c) => `${c.subjectSlug}/${c.chapterId}`).entries()]
    .map(([k, list]) => ({ chapterName: nm.chapter.get(k) ?? k, subjectName: nm.subject.get(list[0]!.subjectSlug) ?? '', ...view(mergeStats(list)) }))
    .filter((v) => v.level === 'strong')
    .sort((a, b) => b.mastery - a.mastery)
    .slice(0, 5);

  ok(res, { chapters, topics, strong });
});

// ───── কঠিন প্রশ্ন ─────
analyticsRouter.get('/hard-questions', async (req, res) => {
  const sid = req.user!.id;
  const cells = await myCells(sid);
  const merged = view(mergeStats(cells));
  const applied = await attempts()
    .find({ studentId: sid, analyticsAppliedAt: { $ne: null } }, { projection: { _id: 1 } })
    .sort({ submittedAt: -1 })
    .limit(300)
    .toArray();
  const missed = await responses()
    .find({ studentId: sid, attemptId: { $in: applied.map((a) => a._id) }, difficulty: 'hard', outcome: 'wrong' })
    .sort({ submittedAt: -1 })
    .limit(30)
    .toArray();
  const qs = await questions().find({ _id: { $in: missed.map((m) => m.questionId) } }).toArray();
  const qById = new Map(qs.map((x) => [x._id.toString(), x]));
  const nm = await names();
  ok(res, {
    byDifficulty: merged.byDifficulty,
    hardAccuracy: merged.hardAccuracy,
    hardRating: merged.hardRating,
    missed: missed.map((m) => {
      const q = qById.get(m.questionId.toString());
      return {
        questionId: m.questionId.toString(),
        text: q?.text ?? '(প্রশ্ন আর নেই)',
        options: q?.options ?? [],
        yourKey: m.selectedKey,
        correctKey: m.correctKey,
        explanation: q?.explanation ?? null,
        subjectName: nm.subject.get(m.subjectSlug) ?? m.subjectSlug,
        chapterName: nm.chapter.get(`${m.subjectSlug}/${m.chapterId}`) ?? m.chapterId,
        topic: m.topic,
        at: m.submittedAt,
      };
    }),
  });
});

// ───── সময়ভিত্তিক ধারা ─────
const timelineQuery = z.object({ granularity: z.enum(['week', 'month']).default('week'), buckets: z.coerce.number().int().min(2).max(52).default(12) });

function bucketStart(d: Date, g: 'week' | 'month'): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), g === 'month' ? 1 : d.getUTCDate()));
  if (g === 'week') x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); // সোমবার
  return x.toISOString().slice(0, 10);
}

analyticsRouter.get('/timeline', async (req, res) => {
  const q = parseWith(timelineQuery, req.query);
  const { rows } = await visibleAttempts(req.user!.id);
  const b = new Map<string, { sum: number; n: number }>();
  for (const { a } of rows) {
    if (!a.submittedAt) continue;
    const k = bucketStart(a.submittedAt, q.granularity);
    const cur = b.get(k) ?? { sum: 0, n: 0 };
    cur.sum += a.result!.percentage;
    cur.n++;
    b.set(k, cur);
  }
  const series = [...b.entries()]
    .sort(([x], [y]) => x.localeCompare(y))
    .slice(-q.buckets)
    .map(([from, v]) => ({ from, exams: v.n, averagePercentage: r2(v.sum / v.n) }));
  ok(res, { granularity: q.granularity, series });
});
