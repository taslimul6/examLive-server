/**
 * ডেমো ডেটা: ডেমো শিক্ষক + নমুনা প্রশ্ন + ২টি প্রকাশিত পাবলিক পরীক্ষা (দ্রুত টেস্টের জন্য)।
 * আইডেমপোটেন্ট — আবার চালালে ডুপ্লিকেট হয় না।
 * ব্যবহার: npm run seed-demo
 */
import { ObjectId } from 'mongodb';
import { auth } from '../src/auth/auth.js';
import { closeClient } from '../src/db/client.js';
import {
  exams,
  questions,
  users,
  type Difficulty,
  type ExamDoc,
  type ExamItem,
  type OptKey,
  type QuestionDoc,
} from '../src/db/collections.js';
import { syncIndexes } from '../src/db/indexes.js';
import { seedSubjects } from '../src/modules/subjects/subjects.service.js';
import { setRole } from '../src/modules/users/users.service.js';

const TEACHER_EMAIL = process.env.DEMO_TEACHER_EMAIL ?? 'teacher@examlive.local';
const TEACHER_PASSWORD = process.env.DEMO_TEACHER_PASSWORD ?? 'Teacher@12345';

type Q = [subject: string, chapter: string, text: string, opts: [string, string, string, string], correct: 0 | 1 | 2 | 3, explanation: string, diff: Difficulty];

const PHYSICS = 'physics-1st';
const ICT = 'ict';

const DATA: Q[] = [
  [PHYSICS, 'ch-02', 'দুটি ভেক্টরের মধ্যবর্তী কোণ $0^\\circ$ হলে তাদের লব্ধির মান কত?', ['$A + B$', '$A - B$', '$\\sqrt{A^2 + B^2}$', 'শূন্য'], 0, '$\\theta = 0^\\circ$ হলে $\\cos\\theta = 1$, তাই $R = A + B$ (সর্বোচ্চ)।', 'easy'],
  [PHYSICS, 'ch-02', 'নিচের কোনটি স্কেলার রাশি?', ['বেগ', 'ত্বরণ', 'কাজ', 'সরণ'], 2, 'কাজ = বল ও সরণের ডট গুণফল, যা একটি স্কেলার।', 'easy'],
  [PHYSICS, 'ch-02', 'নিচের কোনটি ভেক্টর রাশি?', ['দ্রুতি', 'ভর', 'শক্তি', 'ত্বরণ'], 3, 'ত্বরণের মান ও দিক দুটোই আছে।', 'easy'],
  [PHYSICS, 'ch-02', 'পরস্পর লম্ব দুটি ভেক্টরের ডট গুণফল কত?', ['১', '−১', 'শূন্য', 'অসীম'], 2, '$\\vec{A}\\cdot\\vec{B} = AB\\cos 90^\\circ = 0$', 'medium'],
  [PHYSICS, 'ch-02', 'একটি ভেক্টরের সঙ্গে নিজের ক্রস গুণফল ($\\vec{A}\\times\\vec{A}$) কত?', ['$A^2$', 'শূন্য ভেক্টর', '$2A$', '১'], 1, '$\\sin 0^\\circ = 0$ হওয়ায় ক্রস গুণফল শূন্য ভেক্টর।', 'medium'],
  [PHYSICS, 'ch-03', 'স্থির অবস্থান থেকে সমত্বরণ $a$ নিয়ে $t$ সময়ে অতিক্রান্ত দূরত্ব কত?', ['$at$', '$\\frac{1}{2}at^2$', '$at^2$', '$2at$'], 1, '$s = ut + \\frac{1}{2}at^2$, এখানে $u = 0$।', 'easy'],
  [PHYSICS, 'ch-03', 'বেগ-সময় লেখচিত্রের নিচের ক্ষেত্রফল কী নির্দেশ করে?', ['ত্বরণ', 'সরণ', 'বল', 'ভরবেগ'], 1, 'বেগ × সময় = সরণ।', 'medium'],
  [PHYSICS, 'ch-03', 'প্রক্ষিপ্ত বস্তুর পাল্লা সর্বাধিক হয় কত কোণে নিক্ষেপ করলে?', ['$30^\\circ$', '$45^\\circ$', '$60^\\circ$', '$90^\\circ$'], 1, '$R = \\frac{u^2\\sin 2\\theta}{g}$ সর্বোচ্চ হয় $\\theta = 45^\\circ$ এ।', 'medium'],
  [PHYSICS, 'ch-03', 'পৃথিবীপৃষ্ঠে অভিকর্ষজ ত্বরণের মান প্রায় কত?', ['$9.8\\ \\text{m/s}^2$', '$8.9\\ \\text{m/s}^2$', '$10.8\\ \\text{m/s}^2$', '$6.67\\ \\text{m/s}^2$'], 0, 'গড় মান $g \\approx 9.8\\ \\text{m/s}^2$।', 'easy'],
  [PHYSICS, 'ch-03', 'কোনো বস্তুকে খাড়া উপরে ছুঁড়লে সর্বোচ্চ উচ্চতায় তার বেগ কত?', ['সর্বোচ্চ', 'শূন্য', '$g$', 'নিক্ষেপ বেগের অর্ধেক'], 1, 'সর্বোচ্চ বিন্দুতে মুহূর্তের জন্য বেগ শূন্য হয়।', 'easy'],
  [PHYSICS, 'ch-05', 'কাজের SI একক কোনটি?', ['ওয়াট', 'নিউটন', 'জুল', 'পাস্কাল'], 2, '১ জুল = ১ নিউটন × ১ মিটার।', 'easy'],
  [PHYSICS, 'ch-05', 'গতিশক্তির সূত্র কোনটি?', ['$mgh$', '$\\frac{1}{2}mv^2$', '$mv$', '$\\frac{1}{2}kx$'], 1, '$K = \\frac{1}{2}mv^2$', 'easy'],
  [PHYSICS, 'ch-05', 'ক্ষমতার SI একক কী?', ['জুল', 'ওয়াট', 'নিউটন', 'হার্জ'], 1, 'ক্ষমতা = কাজ/সময়; একক ওয়াট (J/s)।', 'easy'],
  [PHYSICS, 'ch-05', '১ কিলোওয়াট-ঘণ্টা (kWh) কত জুলের সমান?', ['$3.6 \\times 10^3$', '$3.6 \\times 10^5$', '$3.6 \\times 10^6$', '$3.6 \\times 10^9$'], 2, '$1000\\ \\text{W} \\times 3600\\ \\text{s} = 3.6\\times10^6\\ \\text{J}$', 'medium'],

  [ICT, 'ch-03', 'বাইনারি সংখ্যা $1010_2$ এর দশমিক মান কত?', ['৮', '১০', '১২', '১৪'], 1, '$8 + 0 + 2 + 0 = 10$', 'easy'],
  [ICT, 'ch-03', 'অকটাল সংখ্যা পদ্ধতির ভিত্তি কত?', ['২', '৮', '১০', '১৬'], 1, 'অকটালের অঙ্ক ০–৭, ভিত্তি ৮।', 'easy'],
  [ICT, 'ch-03', 'হেক্সাডেসিমাল সংখ্যা পদ্ধতির ভিত্তি কত?', ['৮', '১০', '১২', '১৬'], 3, 'অঙ্ক ০–৯ ও A–F, ভিত্তি ১৬।', 'easy'],
  [ICT, 'ch-03', 'দশমিক ৫-এর বাইনারি রূপ কোনটি?', ['$100_2$', '$101_2$', '$110_2$', '$111_2$'], 1, '$5 = 4 + 1 = 101_2$', 'medium'],
  [ICT, 'ch-04', 'ওয়েব পেজ তৈরির মার্কআপ ভাষা কোনটি?', ['C', 'Python', 'HTML', 'SQL'], 2, 'HTML (HyperText Markup Language) ওয়েব পেজের কাঠামো তৈরি করে।', 'easy'],
  [ICT, 'ch-06', 'ডেটাবেজ থেকে তথ্য খোঁজার জন্য প্রচলিত ভাষা কোনটি?', ['HTML', 'CSS', 'SQL', 'XML'], 2, 'SQL (Structured Query Language) ডেটাবেজে কুয়েরি করতে ব্যবহৃত হয়।', 'easy'],
];

const KEYS: OptKey[] = ['A', 'B', 'C', 'D'];

async function ensureTeacher() {
  let u = await users().findOne({ email: TEACHER_EMAIL });
  if (!u) {
    await auth.api.signUpEmail({
      body: { name: 'ডেমো শিক্ষক', email: TEACHER_EMAIL, password: TEACHER_PASSWORD, institution: 'ডেমো কলেজ' },
    });
    u = await users().findOne({ email: TEACHER_EMAIL });
  }
  if (!u) throw new Error('ডেমো শিক্ষক তৈরি হয়নি');
  await setRole(u._id.toString(), 'teacher');
  return u._id.toString();
}

async function ensureQuestions(teacherId: string) {
  const now = new Date();
  const out: QuestionDoc[] = [];
  for (const [subjectSlug, chapterId, text, opts, correct, explanation, difficulty] of DATA) {
    const found = await questions().findOne({ createdBy: teacherId, text, archivedAt: null });
    if (found) {
      out.push(found);
      continue;
    }
    const doc = {
      _id: new ObjectId(),
      subjectSlug,
      chapterId,
      text,
      options: opts.map((t, i) => ({ key: KEYS[i]!, text: t })),
      correctKey: KEYS[correct]!,
      explanation,
      difficulty,
      tags: ['demo'],
      visibility: 'public',
      verified: true,
      source: 'manual',
      reviewStatus: 'approved',
      createdBy: teacherId,
      usageCount: 0,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    } satisfies QuestionDoc;
    await questions().insertOne(doc);
    out.push(doc);
  }
  return out;
}

async function ensureExam(teacherId: string, title: string, subjectSlug: string, durationMin: number, qs: QuestionDoc[]) {
  if (await exams().findOne({ createdBy: teacherId, title })) return false;
  const now = new Date();
  const items: ExamItem[] = qs.map((q, i) => ({
    questionId: q._id,
    order: i + 1,
    text: q.text,
    options: q.options,
    correctKey: q.correctKey,
    explanation: q.explanation,
    chapterId: q.chapterId,
    difficulty: q.difficulty,
  }));
  const doc: ExamDoc = {
    _id: new ObjectId(),
    title,
    subjectSlug,
    instructions: 'সব প্রশ্নের উত্তর দিন। প্রতিটি ভুল উত্তরে ০.২৫ নম্বর কাটা যাবে।',
    createdBy: teacherId,
    status: 'published',
    startAt: new Date(now.getTime() - 60 * 60_000),
    endAt: new Date(now.getTime() + 30 * 24 * 3600_000),
    durationMin,
    marksPerQuestion: 1,
    negativeMarking: 0.25,
    shuffleQuestions: true,
    shuffleOptions: true,
    maxAttempts: 3,
    resultVisibility: 'instant',
    showExplanations: true,
    resultsReleased: false,
    access: { type: 'public' },
    questionIds: qs.map((q) => q._id),
    items,
    questionCount: items.length,
    totalMarks: items.length,
    publishedAt: now,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await exams().insertOne(doc);
  return true;
}

await syncIndexes();
await seedSubjects();
const teacherId = await ensureTeacher();
const qs = await ensureQuestions(teacherId);
const a = await ensureExam(teacherId, 'ডেমো: পদার্থবিজ্ঞান ১ম পত্র — মডেল টেস্ট', PHYSICS, 15, qs.filter((q) => q.subjectSlug === PHYSICS));
const b = await ensureExam(teacherId, 'ডেমো: ICT — সংখ্যা পদ্ধতি ও ওয়েব', ICT, 10, qs.filter((q) => q.subjectSlug === ICT));
console.log(`✔ ডেমো শিক্ষক: ${TEACHER_EMAIL}`);
console.log(`✔ প্রশ্ন: ${qs.length}টি, নতুন পরীক্ষা: ${[a, b].filter(Boolean).length}টি`);
await closeClient();
