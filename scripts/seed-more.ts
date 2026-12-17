/** সব বিষয়ের অতিরিক্ত অধ্যায়ভিত্তিক মৌলিক প্রশ্ন সিড। আইডেমপোটেন্ট। ব্যবহার: npm run seed-more */
import { ObjectId } from 'mongodb';
import { closeClient } from '../src/db/client.js';
import { questions, users, type OptKey } from '../src/db/collections.js';
import { syncIndexes } from '../src/db/indexes.js';
import { ALL_MORE } from './data/more/index.js';

const KEYS: OptKey[] = ['A', 'B', 'C', 'D'];
const TEACHER_EMAIL = process.env.DEMO_TEACHER_EMAIL ?? 'teacher@examlive.local';

async function main() {
  await syncIndexes();
  const teacher = await users().findOne({ email: TEACHER_EMAIL });
  if (!teacher) throw new Error('আগে `npm run seed-demo` চালান');
  const createdBy = teacher._id.toString();
  const now = new Date();
  let added = 0, skipped = 0;
  for (const [subjectSlug, chapterId, topic, text, opts, correct, explanation, difficulty, origin] of ALL_MORE) {
    const found = await questions().findOne({ createdBy, text, 'options.0.text': opts[0] });
    if (found) { skipped++; continue; }
    await questions().insertOne({
      _id: new ObjectId(), subjectSlug, chapterId, topic, text,
      options: opts.map((t, i) => ({ key: KEYS[i]!, text: t })),
      correctKey: KEYS[correct]!, explanation, difficulty,
      ...(origin ? { origin, tags: [topic, origin.exam, 'ভর্তি-পরীক্ষা', 'যাচাই-বাকি'], source: 'import' as const, reviewStatus: 'pending_review' as const } : { tags: [topic], source: 'manual' as const, reviewStatus: 'approved' as const }),
      visibility: 'public', verified: false,
      createdBy, usageCount: 0, archivedAt: null, createdAt: now, updatedAt: now,
    });
    added++;
  }
  console.log(`✅ যোগ হয়েছে: ${added}, আগে থেকেই ছিল: ${skipped}`);
  await closeClient();
}
main().catch(async (e) => { console.error(e); await closeClient(); process.exit(1); });
