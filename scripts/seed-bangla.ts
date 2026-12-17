/**
 * বাংলা ১ম/২য় পত্রের প্রশ্ন সিড:
 *  - du-bangla.json / mat.json: ঢাবি ও মেডিকেল (MAT) ভর্তি পরীক্ষার প্রশ্ন (প্রশ্ন+অপশন পাবলিক পেজ থেকে; উত্তর-কী আমার দেওয়া) → pending_review
 *  - bangla-authored.ts: মৌলিক প্রশ্ন → approved
 * আইডেমপোটেন্ট। ব্যবহার: npm run seed-bangla
 */
import { readFileSync } from 'node:fs';
import { ObjectId } from 'mongodb';
import { closeClient } from '../src/db/client.js';
import { questions, users, type OptKey, type QuestionDoc } from '../src/db/collections.js';
import { syncIndexes } from '../src/db/indexes.js';
import { SUBJECT_SEEDS } from '../src/db/subjects.seed.js';
import { subjects } from '../src/db/collections.js';
import { AUTHORED } from './data/bangla-authored.js';
import { AUTHORED_2 } from './data/bangla-authored-2.js';
import { AUTHORED_3A } from './data/bangla-authored-3a.js';
import { AUTHORED_3B } from './data/bangla-authored-3b.js';
import { map2nd } from './data/bangla2-map.js';

const TEACHER_EMAIL = process.env.DEMO_TEACHER_EMAIL ?? 'teacher@examlive.local';
const KEYS: OptKey[] = ['A', 'B', 'C', 'D'];

interface Scraped {
  exam?: string;
  sid: string;
  year: string;
  note: string;
  subject: 'bangla-1st' | 'bangla-2nd';
  chapter: string;
  topic: string;
  text: string;
  opts: [string, string, string, string];
  correct: number;
}

/** প্রথম ব্যাচের মৌলিক প্রশ্নের নতুন অধ্যায় (পাঠ্য-ভিত্তিক সিলেবাস অনুযায়ী) */
function remapOld(subject: string, chapter: string, topic: string, text: string): string {
  if (subject === 'bangla-1st') {
    const rules: [RegExp, string][] = [
      [/অপরিচিতা/, 'ch-01'],
      [/বিলাসী/, 'ch-02'],
      [/'আমার পথ'/, 'ch-03'],
      [/মানব-কল্যাণ/, 'ch-04'],
      [/মাসি-পিসি/, 'ch-05'],
      [/বায়ান্নর/, 'ch-06'],
      [/রেইনকোট/, 'ch-07'],
      [/বিদ্রোহী/, 'ch-10'],
      [/লালসালু/, 'ch-11'],
      [/সিরাজউদ্দৌলা/, 'ch-12'],
      [/চর্যাপদ/, 'ch-14'],
    ];
    for (const [re, ch] of rules) if (re.test(text)) return ch;
    return 'ch-13';
  }
  const t2: Record<string, string> = {
    'সন্ধি': 'ch-04', 'সমাস': 'ch-04', 'উপসর্গ': 'ch-04',
    'কারক-বিভক্তি': 'ch-03', 'লিঙ্গ': 'ch-03',
    'বানান': 'ch-02',
    'এককথায় প্রকাশ': 'ch-07', 'বাগধারা': 'ch-07', 'পরিভাষা': 'ch-07', 'প্রতিশব্দ': 'ch-07', 'বিপরীত শব্দ': 'ch-07',
    'বাক্যতত্ত্ব': 'ch-05',
    'ধ্বনিতত্ত্ব': 'ch-01',
  };
  return t2[topic] ?? chapter;
}

async function syncBanglaChapters() {
  for (const slug of ['bangla-1st', 'bangla-2nd', 'english-1st', 'english-2nd']) {
    const seed = SUBJECT_SEEDS.find((x) => x.slug === slug)!;
    await subjects().updateOne(
      { slug },
      {
        $set: {
          chapters: seed.chapters.map((nameBn, i) => ({ id: `ch-${String(i + 1).padStart(2, '0')}`, no: i + 1, nameBn, topics: [] })),
          updatedAt: new Date(),
        },
      },
    );
  }
}

async function main() {
  await syncIndexes();
  await syncBanglaChapters();
  const teacher = await users().findOne({ email: TEACHER_EMAIL });
  if (!teacher) throw new Error('আগে `npm run seed-demo` চালান (ডেমো শিক্ষক নেই)');
  const teacherId = teacher._id.toString();
  const now = new Date();
  let added = 0;
  let skipped = 0;

  const NATIVE = new Set<string>();
  const insert = async (d0: Omit<QuestionDoc, '_id' | 'createdBy' | 'usageCount' | 'archivedAt' | 'createdAt' | 'updatedAt'>) => {
    const d = d0.subjectSlug === 'bangla-2nd' && !NATIVE.has(d0.text) ? { ...d0, chapterId: map2nd(d0.chapterId, d0.topic, d0.text) } : d0;
    const found = await questions().findOne({ createdBy: teacherId, text: d.text, 'options.0.text': d.options[0]!.text });
    if (found) {
      // আগে থেকে থাকলে শুধু বিষয়/অধ্যায়/টপিক হালনাগাদ (নতুন সিলেবাস অনুযায়ী)
      await questions().updateOne(
        { _id: found._id },
        { $set: { subjectSlug: d.subjectSlug, chapterId: d.chapterId, ...(d.topic ? { topic: d.topic } : {}) } },
      );
      skipped++;
      return;
    }
    await questions().insertOne({
      _id: new ObjectId(),
      ...d,
      createdBy: teacherId,
      usageCount: 0,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    added++;
  };

  const load = (f: string) => JSON.parse(readFileSync(new URL(`./data/${f}`, import.meta.url), 'utf8')) as Scraped[];
  const scraped = [...load('du-bangla.json'), ...load('mat.json')];
  for (const s of scraped) {
    await insert({
      subjectSlug: s.subject,
      chapterId: s.chapter,
      ...(s.topic ? { topic: s.topic } : {}),
      text: s.text,
      options: s.opts.map((t, i) => ({ key: KEYS[i]!, text: t })),
      correctKey: KEYS[s.correct]!,
      difficulty: 'medium',
      tags: [s.exam ?? 'ঢাবি', 'ভর্তি-পরীক্ষা', 'যাচাই-বাকি'],
      origin: { exam: s.exam ?? 'ঢাবি', year: s.year, ...(s.note ? { note: s.note } : {}) },
      visibility: 'public',
      verified: false,
      source: 'import',
      reviewStatus: 'pending_review',
    });
  }

  for (const a of [...AUTHORED_3A, ...AUTHORED_3B]) NATIVE.add(a[3]);
  const authored = [...AUTHORED.map((a) => [a[0], remapOld(a[0], a[1], a[2], a[3]), ...a.slice(2)] as typeof a), ...AUTHORED_2, ...AUTHORED_3A, ...AUTHORED_3B];
  for (const [subjectSlug, chapterId, topic, text, opts, correct, explanation, difficulty] of authored) {
    await insert({
      subjectSlug,
      chapterId,
      topic,
      text,
      options: opts.map((t, i) => ({ key: KEYS[i]!, text: t })),
      correctKey: KEYS[correct]!,
      explanation,
      difficulty,
      tags: ['বাংলা', topic],
      visibility: 'public',
      verified: false,
      source: 'manual',
      reviewStatus: 'approved',
    });
  }

  console.log(`✅ যোগ হয়েছে: ${added}, আগে থেকেই ছিল: ${skipped}`);
  await closeClient();
}

main().catch(async (e) => {
  console.error(e);
  await closeClient();
  process.exit(1);
});
