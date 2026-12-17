import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { parseWith } from '../../middleware/validate.js';
import { AppError } from '../../lib/errors.js';
import { ok } from '../../lib/response.js';
import {
  attempts,
  batchMembers,
  batches,
  exams,
  responses,
  subjects,
  users,
  type ResponseDoc,
} from '../../db/collections.js';
import { emptyStat, foldAttempt, mergeStats, type StatCore } from '../../lib/analytics.js';
import { ensureStudentAnalytics } from '../analytics/analytics.service.js';
import { group, names, r2, view } from '../analytics/analytics.views.js';

/**
 * শিক্ষকের স্টুডেন্ট তালিকা ও প্রোফাইল।
 * স্টুডেন্ট "আমার" = আমার ব্যাচের সক্রিয় সদস্য অথবা আমার পরীক্ষায় অংশ নিয়েছে।
 * অ্যানালিটিক্স ও রেকর্ড শুধু আমার পরীক্ষাগুলো থেকে — অন্য শিক্ষকের পরীক্ষার তথ্য নয়।
 */
export const teacherStudentsRouter = Router();
teacherStudentsRouter.use(requireAuth, requireRole('teacher'));

const FINAL = ['submitted', 'auto_submitted'] as const;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function scope(teacherId: string) {
  const [myBatches, myExams] = await Promise.all([
    batches().find({ teacherId, archivedAt: null }).toArray(),
    exams().find({ createdBy: teacherId, status: { $in: ['published', 'closed'] } }, { projection: { items: 0 } }).toArray(),
  ]);
  const members = myBatches.length
    ? await batchMembers().find({ batchId: { $in: myBatches.map((b) => b._id) }, status: 'active' }).toArray()
    : [];
  return { myBatches, myExams, members, examIds: myExams.map((e) => e._id) };
}

type Scope = Awaited<ReturnType<typeof scope>>;

async function assertMine(sc: Scope, studentId: string) {
  if (sc.members.some((m) => m.studentId === studentId)) return;
  if (sc.examIds.length && (await attempts().findOne({ studentId, examId: { $in: sc.examIds } }, { projection: { _id: 1 } }))) return;
  throw AppError.notFound('স্টুডেন্ট পাওয়া যায়নি');
}

// ───── তালিকা ─────
const listQuery = z.object({
  q: z.string().trim().max(80).optional(),
  batchId: z.string().regex(/^[a-f0-9]{24}$/).optional(),
  sort: z.enum(['name', 'avg', 'recent', 'exams']).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

teacherStudentsRouter.get('/', async (req, res) => {
  const q = parseWith(listQuery, req.query);
  const sc = await scope(req.user!.id);

  if (q.batchId && !sc.myBatches.some((b) => b._id.toString() === q.batchId)) throw AppError.notFound('ব্যাচ পাওয়া যায়নি');

  const batchOf = new Map<string, string[]>(); // studentId → ব্যাচের নাম
  const batchName = new Map(sc.myBatches.map((b) => [b._id.toString(), b.name]));
  const inBatch = new Set<string>();
  for (const m of sc.members) {
    const arr = batchOf.get(m.studentId) ?? [];
    arr.push(batchName.get(m.batchId.toString()) ?? '');
    batchOf.set(m.studentId, arr);
    if (!q.batchId || m.batchId.toString() === q.batchId) inBatch.add(m.studentId);
  }

  // পরীক্ষার পরিসংখ্যান (শুধু আমার পরীক্ষায়)
  const agg = sc.examIds.length
    ? await attempts()
        .aggregate<{ _id: string; exams: ObjectId[]; attempts: number; avg: number; last: Date | null }>([
          { $match: { examId: { $in: sc.examIds }, status: { $in: [...FINAL] } } },
          { $group: { _id: '$studentId', exams: { $addToSet: '$examId' }, attempts: { $sum: 1 }, avg: { $avg: '$result.percentage' }, last: { $max: '$submittedAt' } } },
        ])
        .toArray()
    : [];
  const stat = new Map(agg.map((a) => [a._id, a]));

  // স্টুডেন্ট-সেট: ব্যাচ-সদস্য + পরীক্ষার্থী (ব্যাচ-ফিল্টার থাকলে শুধু সেই ব্যাচ)
  const ids = new Set<string>(inBatch);
  if (!q.batchId) for (const a of agg) ids.add(a._id);

  const filter: Record<string, unknown> = { _id: { $in: [...ids].filter((i) => ObjectId.isValid(i)).map((i) => new ObjectId(i)) } };
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { institution: rx }];
  }
  const us = await users().find(filter).toArray();

  const rows = us.map((u) => {
    const id = u._id.toString();
    const s = stat.get(id);
    return {
      id,
      name: u.name,
      email: u.email,
      institution: u.institution ?? null,
      classLevel: u.classLevel ?? null,
      group: u.group ?? null,
      status: u.status ?? 'active',
      batches: [...new Set(batchOf.get(id) ?? [])],
      examsTaken: s?.exams.length ?? 0,
      attempts: s?.attempts ?? 0,
      averagePercentage: s ? r2(s.avg) : null,
      lastActiveAt: s?.last ?? null,
    };
  });

  const cmp = {
    name: (a: (typeof rows)[number], b: (typeof rows)[number]) => a.name.localeCompare(b.name, 'bn'),
    avg: (a: (typeof rows)[number], b: (typeof rows)[number]) => (b.averagePercentage ?? -1) - (a.averagePercentage ?? -1),
    exams: (a: (typeof rows)[number], b: (typeof rows)[number]) => b.examsTaken - a.examsTaken,
    recent: (a: (typeof rows)[number], b: (typeof rows)[number]) => (b.lastActiveAt?.getTime() ?? 0) - (a.lastActiveAt?.getTime() ?? 0),
  }[q.sort];
  rows.sort(cmp);

  const total = rows.length;
  ok(res, rows.slice((q.page - 1) * q.limit, q.page * q.limit), { page: q.page, limit: q.limit, total });
});

// ───── প্রোফাইল ─────
teacherStudentsRouter.get('/:id', async (req, res) => {
  const sid = String(req.params.id);
  if (!ObjectId.isValid(sid)) throw AppError.notFound('স্টুডেন্ট পাওয়া যায়নি');
  const sc = await scope(req.user!.id);
  await assertMine(sc, sid);

  const user = await users().findOne({ _id: new ObjectId(sid) });
  if (!user) throw AppError.notFound('স্টুডেন্ট পাওয়া যায়নি');

  // অপেক্ষমাণ/পুরনো attempt-এর ফ্যাক্ট নিশ্চিত
  await ensureStudentAnalytics(sid).catch(() => 0);

  const examById = new Map(sc.myExams.map((e) => [e._id.toString(), e]));
  const mine = sc.examIds.length
    ? await attempts()
        .find({ studentId: sid, examId: { $in: sc.examIds }, status: { $in: [...FINAL, 'in_progress'] } }, { projection: { answers: 0, questionOrder: 0 } })
        .sort({ startedAt: -1 })
        .toArray()
    : [];

  // প্রতি পরীক্ষার ক্লাস-গড় (তুলনার জন্য)
  const classAvg = mine.length
    ? await attempts()
        .aggregate<{ _id: ObjectId; avg: number; n: number }>([
          { $match: { examId: { $in: [...new Set(mine.map((a) => a.examId.toString()))].map((i) => new ObjectId(i)) }, status: { $in: [...FINAL] } } },
          { $group: { _id: '$examId', avg: { $avg: '$result.percentage' }, n: { $sum: 1 } } },
        ])
        .toArray()
    : [];
  const avgByExam = new Map(classAvg.map((c) => [c._id.toString(), c]));

  const records = mine.map((a) => {
    const e = examById.get(a.examId.toString());
    const ca = avgByExam.get(a.examId.toString());
    return {
      attemptId: a._id.toString(),
      examId: a.examId.toString(),
      examTitle: e?.title ?? '—',
      subjectSlug: e?.subjectSlug ?? '',
      attemptNo: a.attemptNo,
      status: a.status,
      startedAt: a.startedAt,
      submittedAt: a.submittedAt ?? null,
      durationSec: a.submittedAt ? Math.max(0, Math.round((a.submittedAt.getTime() - a.startedAt.getTime()) / 1000)) : null,
      allowedSec: e ? e.durationMin * 60 : null,
      result: a.result ?? null,
      classAverage: ca ? r2(ca.avg) : null,
      participants: ca?.n ?? null,
      tabSwitches: a.flags.filter((f) => f.type === 'tab_hidden').length,
      copyAttempts: a.flags.filter((f) => f.type === 'copy_attempt').length,
    };
  });

  // বিশ্লেষণ: শুধু আমার পরীক্ষার ফ্যাক্ট থেকে (ফ্যাক্ট-টেবিল ঠিক এই কাটের জন্যই)
  const facts: ResponseDoc[] = sc.examIds.length
    ? await responses().find({ studentId: sid, examId: { $in: sc.examIds } }).sort({ submittedAt: 1 }).limit(20000).toArray()
    : [];
  const cells = new Map<string, StatCore & { subjectSlug: string; chapterId: string; topic: string | null }>();
  const byCell = group(facts, (f) => `${f.subjectSlug}\u0000${f.chapterId}\u0000${f.topic ?? ''}`);
  for (const list of byCell.values()) {
    let core = emptyStat();
    for (const att of group(list, (f) => f.attemptId.toString()).values()) core = foldAttempt(core, att, att[0]!.submittedAt);
    const f0 = list[0]!;
    cells.set(`${f0.subjectSlug}/${f0.chapterId}/${f0.topic ?? ''}`, { ...core, subjectSlug: f0.subjectSlug, chapterId: f0.chapterId, topic: f0.topic });
  }
  const nm = await names();
  const all = [...cells.values()];

  const subjectsOut = [...group(all, (c) => c.subjectSlug).entries()].map(([slug, list]) => ({
    subjectSlug: slug,
    nameBn: nm.subject.get(slug) ?? slug,
    ...view(mergeStats(list)),
    chapters: [...group(list, (c) => c.chapterId).entries()]
      .map(([chapterId, cl]) => ({
        chapterId,
        nameBn: nm.chapter.get(`${slug}/${chapterId}`) ?? chapterId,
        ...view(mergeStats(cl)),
        topics: cl.filter((c) => c.topic).map((c) => ({ topic: c.topic!, ...view(c) })).sort((a, b) => b.priority - a.priority),
      }))
      .sort((a, b) => a.chapterId.localeCompare(b.chapterId)),
  })).sort((a, b) => b.priority - a.priority);

  const weakChapters = subjectsOut
    .flatMap((s) => s.chapters.map((c) => ({ subjectName: s.nameBn, chapterName: c.nameBn, ...c, topics: undefined })))
    .filter((c) => c.level === 'weak' || c.level === 'developing')
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6);

  const done = records.filter((r) => r.result);
  const pcts = done.map((r) => r.result!.percentage);
  ok(res, {
    student: {
      id: sid,
      name: user.name,
      email: user.email,
      phone: user.phone ?? null,
      institution: user.institution ?? null,
      classLevel: user.classLevel ?? null,
      group: user.group ?? null,
      status: user.status ?? 'active',
      joinedAt: user.createdAt,
      batches: sc.members
        .filter((m) => m.studentId === sid)
        .map((m) => ({ id: m.batchId.toString(), name: sc.myBatches.find((b) => b._id.equals(m.batchId))?.name ?? '', joinedAt: m.joinedAt })),
    },
    summary: {
      examsTaken: new Set(done.map((r) => r.examId)).size,
      attempts: done.length,
      inProgress: records.filter((r) => r.status === 'in_progress').length,
      averagePercentage: pcts.length ? r2(pcts.reduce((s, x) => s + x, 0) / pcts.length) : null,
      bestPercentage: pcts.length ? Math.max(...pcts) : null,
      lastPercentage: done[0]?.result?.percentage ?? null,
      overall: view(mergeStats(all)),
    },
    trend: [...done].reverse().slice(-20).map((r) => ({ attemptId: r.attemptId, title: r.examTitle, at: r.submittedAt, percentage: r.result!.percentage, classAverage: r.classAverage })),
    subjects: subjectsOut,
    weakChapters,
    records,
  });
});

// ───── একটি attempt-এর পূর্ণ রিভিউ ─────
teacherStudentsRouter.get('/:id/attempts/:attemptId', async (req, res) => {
  const sid = String(req.params.id);
  const aid = String(req.params.attemptId);
  if (!ObjectId.isValid(sid) || !ObjectId.isValid(aid)) throw AppError.notFound();
  const sc = await scope(req.user!.id);
  const a = await attempts().findOne({ _id: new ObjectId(aid), studentId: sid });
  const exam = a ? sc.myExams.find((e) => e._id.equals(a.examId)) : undefined;
  if (!a || !exam) throw AppError.notFound('Attempt পাওয়া যায়নি'); // শুধু আমার পরীক্ষা

  const full = await exams().findOne({ _id: exam._id });
  const items = new Map((full?.items ?? []).map((i) => [i.questionId.toString(), i]));
  const subject = await subjects().findOne({ slug: exam.subjectSlug });
  const chName = new Map((subject?.chapters ?? []).map((c) => [c.id, c.nameBn]));

  ok(res, {
    exam: { id: exam._id.toString(), title: exam.title },
    status: a.status,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt ?? null,
    result: a.result ?? null,
    flags: {
      tabHidden: a.flags.filter((f) => f.type === 'tab_hidden').length,
      copyAttempts: a.flags.filter((f) => f.type === 'copy_attempt').length,
      reconnects: a.flags.filter((f) => f.type === 'reconnect').length,
    },
    review: a.questionOrder.map((o, idx) => {
      const it = items.get(o.questionId.toString());
      const opts = new Map((it?.options ?? []).map((x) => [x.key, x.text]));
      const ans = a.answers[o.questionId.toString()];
      return {
        questionId: o.questionId.toString(),
        order: idx + 1,
        text: it?.text ?? '',
        options: o.optionOrder.map((k) => ({ key: k, text: opts.get(k) ?? '' })),
        yourKey: ans?.key ?? null,
        correctKey: it?.correctKey ?? null,
        explanation: it?.explanation ?? null,
        difficulty: it?.difficulty ?? 'medium',
        chapterName: chName.get(it?.chapterId ?? '') ?? it?.chapterId ?? '',
        topic: it?.topic ?? null,
        timeMs: typeof ans?.timeMs === 'number' ? ans.timeMs : null,
        changes: typeof ans?.changes === 'number' ? ans.changes : null,
      };
    }),
  });
});

