import { subjects } from '../../db/collections.js';
import { derive, type StatCore } from '../../lib/analytics.js';

export const r2 = (n: number) => Math.round(n * 100) / 100;

/** স্টাট (একক সেল বা মার্জড) → API-র মান */
export function view(s: StatCore) {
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

export async function names() {
  const subs = await subjects().find({}).toArray();
  return {
    subject: new Map(subs.map((s) => [s.slug, s.nameBn])),
    chapter: new Map(subs.flatMap((s) => s.chapters.map((c): [string, string] => [`${s.slug}/${c.id}`, c.nameBn]))),
  };
}

export function group<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    const a = m.get(k);
    if (a) a.push(x);
    else m.set(k, [x]);
  }
  return m;
}

