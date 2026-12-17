import type { AttemptResult, AttemptDoc, ExamItem, OptKey } from '../db/collections.js';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface ScoringRules {
  marksPerQuestion: number;
  negativeMarking: number;
}

/**
 * খাঁটি ফাংশন: স্ন্যাপশট আইটেম + উত্তর → ফলাফল।
 * মোট স্কোর ০-এর নিচে যায় না।
 */
export function scoreAttempt(
  items: Pick<ExamItem, 'questionId' | 'correctKey' | 'chapterId'>[],
  answers: AttemptDoc['answers'],
  rules: ScoringRules,
): AttemptResult {
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  const byChapter = new Map<string, { correct: number; wrong: number; skipped: number }>();

  for (const it of items) {
    const a: OptKey | null | undefined = answers[it.questionId.toString()]?.key;
    const ch = byChapter.get(it.chapterId) ?? { correct: 0, wrong: 0, skipped: 0 };
    if (!a) {
      skipped++;
      ch.skipped++;
    } else if (a === it.correctKey) {
      correct++;
      ch.correct++;
    } else {
      wrong++;
      ch.wrong++;
    }
    byChapter.set(it.chapterId, ch);
  }

  const totalMarks = round2(items.length * rules.marksPerQuestion);
  const raw = correct * rules.marksPerQuestion - wrong * rules.negativeMarking;
  const score = Math.max(0, round2(raw));
  const percentage = totalMarks > 0 ? round2((score / totalMarks) * 100) : 0;

  return {
    score,
    totalMarks,
    percentage,
    correct,
    wrong,
    skipped,
    byChapter: [...byChapter.entries()].map(([chapterId, v]) => ({ chapterId, ...v })),
  };
}

/** Fisher–Yates; `rand` ইনজেক্টেবল (টেস্টে নির্ধারিত) */
export function shuffle<T>(arr: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** endsAt = min(now + duration, window শেষ) */
export function computeEndsAt(now: Date, durationMin: number, windowEnd: Date): Date {
  return new Date(Math.min(now.getTime() + durationMin * 60_000, windowEnd.getTime()));
}
