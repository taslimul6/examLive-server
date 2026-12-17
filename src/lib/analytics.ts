import type { Difficulty, ExamItem, OptKey } from '../db/collections.js';

/**
 * স্টুডেন্ট অ্যানালিটিক্সের খাঁটি ফাংশন (ডেটাবেস ছাড়া, টেস্টযোগ্য)।
 * ফর্মুলা বদলালে FORMULA_VERSION বাড়ান এবং `analytics:rebuild` চালান।
 * নকশা: docs/12-STUDENT-ANALYTICS.md
 */
export const FORMULA_VERSION = 1;

export const CONFIG = {
  /** কঠিনতা-ওজন: কঠিন সঠিক উত্তর বেশি বাড়ায় */
  diffWeight: { easy: 0.8, medium: 1, hard: 1.3 } as Record<Difficulty, number>,
  priorAlpha: 2,
  priorBeta: 2,
  ewmaLambda: 0.6,
  /** ৫০% ওভারঅল + ৫০% সাম্প্রতিক */
  ewmaShare: 0.5,
  retakeWeight: 0.5,
  skipActual: 0.3,
  eloStart: 1500,
  eloScale: 400,
  kStudentNew: 40,
  kStudent: 24,
  kStudentNewUntil: 20,
  kQuestion: 8,
  confidenceFullAt: 15,
  insufficientBelow: 0.3,
  weakBelow: 50,
  strongFrom: 75,
  trendPenalty: 0.2,
  recentKeep: 10,
  seedRating: { easy: 1300, medium: 1500, hard: 1700 } as Record<Difficulty, number>,
  empiricalMinN: 30,
};

export type Outcome = 'correct' | 'wrong' | 'skipped';

const round2 = (n: number) => Math.round(n * 100) / 100;

// ───── ফ্যাক্ট তৈরি ─────

export interface AnswerLite {
  key: OptKey | null;
  marked?: boolean;
  timeMs?: number;
  visits?: number;
  changes?: number;
}

export interface FactDraft {
  questionId: string;
  subjectSlug: string;
  chapterId: string;
  topic: string | null;
  difficulty: Difficulty;
  tags: string[];
  selectedKey: OptKey | null;
  correctKey: OptKey;
  outcome: Outcome;
  marksAwarded: number;
  timeMs: number | null;
  visits: number | null;
  changes: number | null;
  marked: boolean;
  position: number;
  weight: number;
}

/** পরীক্ষার স্ন্যাপশট + উত্তর → প্রশ্নভিত্তিক ফ্যাক্ট (কোনো I/O নেই) */
export function buildFacts(
  items: ExamItem[],
  answers: Record<string, AnswerLite>,
  rules: { marksPerQuestion: number; negativeMarking: number },
  ctx: { subjectSlug: string; attemptNo: number },
): FactDraft[] {
  const weight = ctx.attemptNo > 1 ? CONFIG.retakeWeight : 1;
  return items.map((it, i) => {
    const a = answers[it.questionId.toString()];
    const key = a?.key ?? null;
    const outcome: Outcome = !key ? 'skipped' : key === it.correctKey ? 'correct' : 'wrong';
    const marksAwarded =
      outcome === 'correct' ? rules.marksPerQuestion : outcome === 'wrong' ? -rules.negativeMarking : 0;
    return {
      questionId: it.questionId.toString(),
      subjectSlug: it.subjectSlug ?? ctx.subjectSlug,
      chapterId: it.chapterId,
      topic: it.topic?.trim() || null,
      difficulty: it.difficulty,
      tags: it.tags ?? [],
      selectedKey: key,
      correctKey: it.correctKey,
      outcome,
      marksAwarded: round2(marksAwarded),
      timeMs: typeof a?.timeMs === 'number' ? a.timeMs : null,
      visits: typeof a?.visits === 'number' ? a.visits : null,
      changes: typeof a?.changes === 'number' ? a.changes : null,
      marked: !!a?.marked,
      position: it.order ?? i + 1,
      weight,
    };
  });
}

// ───── Elo ─────

export function eloExpected(studentRating: number, questionRating: number): number {
  return 1 / (1 + Math.pow(10, (questionRating - studentRating) / CONFIG.eloScale));
}

export function actualScore(outcome: Outcome): number {
  return outcome === 'correct' ? 1 : outcome === 'wrong' ? 0 : CONFIG.skipActual;
}

export function studentK(hardN: number): number {
  return hardN < CONFIG.kStudentNewUntil ? CONFIG.kStudentNew : CONFIG.kStudent;
}

// ───── স্টুডেন্ট রোলআপ ─────

export interface DiffBucket {
  n: number;
  correct: number;
  wrong: number;
  skipped: number;
}

export interface StatCore {
  /** ওজনসহ নয়, প্রকৃত প্রশ্নসংখ্যা */
  n: number;
  correct: number;
  wrong: number;
  skipped: number;
  marks: number;
  /** কঠিনতা × রিটেক ওজনসহ: সঠিক / উত্তর-দেওয়া (স্কিপ বাদ) */
  wCorrect: number;
  wAnswered: number;
  byDifficulty: Record<Difficulty, DiffBucket>;
  timeMsSum: number;
  timeN: number;
  changedAnswerCount: number;
  /** সাম্প্রতিক-সংবেদী সঠিক-হার (০–১); null = এখনো নেই */
  ewma: number | null;
  hardRating: number;
  hardN: number;
  recent: { at: Date; correct: number; n: number }[];
  firstAt: Date | null;
  lastAt: Date | null;
}

export type Level = 'weak' | 'developing' | 'strong' | 'insufficient';

export interface Derived {
  mastery: number;
  masteryEwma: number;
  confidence: number;
  level: Level;
  priority: number;
  accuracy: number;
  hardAccuracy: number | null;
  skipRate: number;
  avgTimeMs: number | null;
}

const emptyBucket = (): DiffBucket => ({ n: 0, correct: 0, wrong: 0, skipped: 0 });

export function emptyStat(): StatCore {
  return {
    n: 0,
    correct: 0,
    wrong: 0,
    skipped: 0,
    marks: 0,
    wCorrect: 0,
    wAnswered: 0,
    byDifficulty: { easy: emptyBucket(), medium: emptyBucket(), hard: emptyBucket() },
    timeMsSum: 0,
    timeN: 0,
    changedAnswerCount: 0,
    ewma: null,
    hardRating: CONFIG.eloStart,
    hardN: 0,
    recent: [],
    firstAt: null,
    lastAt: null,
  };
}

/** রোলআপে যাওয়া ফ্যাক্টের ন্যূনতম রূপ */
export interface FactLite {
  outcome: Outcome;
  difficulty: Difficulty;
  weight: number;
  marksAwarded: number;
  timeMs: number | null;
  changes: number | null;
  qRatingAtTime: number | null;
}

/** এক attempt-এর এক সেলের ফ্যাক্টগুলো স্টাটে মেশানো (ইমিউটেবল) */
export function foldAttempt(prev: StatCore, facts: FactLite[], at: Date): StatCore {
  const s: StatCore = structuredClone(prev);
  let aCorrect = 0;
  let aAnswered = 0;

  for (const f of facts) {
    const dw = CONFIG.diffWeight[f.difficulty] * f.weight;
    s.n++;
    s.marks = round2(s.marks + f.marksAwarded * f.weight);
    const b = s.byDifficulty[f.difficulty];
    b.n++;
    if (f.outcome === 'correct') {
      s.correct++;
      b.correct++;
      s.wCorrect += dw;
      s.wAnswered += dw;
      aCorrect += dw;
      aAnswered += dw;
    } else if (f.outcome === 'wrong') {
      s.wrong++;
      b.wrong++;
      s.wAnswered += dw;
      aAnswered += dw;
    } else {
      s.skipped++;
      b.skipped++;
    }
    if (f.timeMs != null) {
      s.timeMsSum += f.timeMs;
      s.timeN++;
    }
    if (f.changes != null) s.changedAnswerCount += f.changes;

    if (f.difficulty === 'hard') {
      const expected = eloExpected(s.hardRating, f.qRatingAtTime ?? CONFIG.seedRating.hard);
      s.hardRating += studentK(s.hardN) * f.weight * (actualScore(f.outcome) - expected);
      s.hardN++;
    }
  }

  if (aAnswered > 0) {
    const acc = aCorrect / aAnswered;
    s.ewma = s.ewma == null ? acc : CONFIG.ewmaLambda * acc + (1 - CONFIG.ewmaLambda) * s.ewma;
  }
  const answeredCount = facts.filter((f) => f.outcome !== 'skipped').length;
  if (answeredCount > 0) {
    s.recent.push({ at, correct: facts.filter((f) => f.outcome === 'correct').length, n: answeredCount });
    if (s.recent.length > CONFIG.recentKeep) s.recent = s.recent.slice(-CONFIG.recentKeep);
  }
  s.firstAt = s.firstAt ?? at;
  s.lastAt = !s.lastAt || at > s.lastAt ? at : s.lastAt;
  s.hardRating = round2(s.hardRating);
  return s;
}

/** একাধিক সেল যোগ করে (অধ্যায়/বিষয় স্তরে) একটি স্টাট বানায়; ewma ওজনসহ গড় */
export function mergeStats(list: StatCore[]): StatCore {
  const m = emptyStat();
  let ewmaW = 0;
  let ewmaSum = 0;
  let hardW = 0;
  let hardSum = 0;
  for (const s of list) {
    m.n += s.n;
    m.correct += s.correct;
    m.wrong += s.wrong;
    m.skipped += s.skipped;
    m.marks = round2(m.marks + s.marks);
    m.wCorrect += s.wCorrect;
    m.wAnswered += s.wAnswered;
    for (const d of ['easy', 'medium', 'hard'] as const) {
      m.byDifficulty[d].n += s.byDifficulty[d].n;
      m.byDifficulty[d].correct += s.byDifficulty[d].correct;
      m.byDifficulty[d].wrong += s.byDifficulty[d].wrong;
      m.byDifficulty[d].skipped += s.byDifficulty[d].skipped;
    }
    m.timeMsSum += s.timeMsSum;
    m.timeN += s.timeN;
    m.changedAnswerCount += s.changedAnswerCount;
    if (s.ewma != null) {
      ewmaW += s.wAnswered;
      ewmaSum += s.ewma * s.wAnswered;
    }
    if (s.hardN > 0) {
      hardW += s.hardN;
      hardSum += s.hardRating * s.hardN;
    }
    m.hardN += s.hardN;
    if (s.firstAt && (!m.firstAt || s.firstAt < m.firstAt)) m.firstAt = s.firstAt;
    if (s.lastAt && (!m.lastAt || s.lastAt > m.lastAt)) m.lastAt = s.lastAt;
  }
  m.ewma = ewmaW > 0 ? ewmaSum / ewmaW : null;
  m.hardRating = hardW > 0 ? round2(hardSum / hardW) : CONFIG.eloStart;
  return m;
}

/** গণনা থেকে mastery/level/priority — ডেটাবেসে রাখা মান আর API-র মান একই ফাংশনে */
export function derive(s: StatCore, importance = 1): Derived {
  const { priorAlpha: a, priorBeta: b } = CONFIG;
  const overall = ((s.wCorrect + a) / (s.wAnswered + a + b)) * 100;
  const ewmaPct = s.ewma == null ? overall : s.ewma * 100;
  const mastery = round2(overall * (1 - CONFIG.ewmaShare) + ewmaPct * CONFIG.ewmaShare);
  const answered = s.correct + s.wrong;
  const confidence = round2(Math.min(1, answered / CONFIG.confidenceFullAt));
  const level: Level =
    confidence < CONFIG.insufficientBelow
      ? 'insufficient'
      : mastery < CONFIG.weakBelow
        ? 'weak'
        : mastery < CONFIG.strongFrom
          ? 'developing'
          : 'strong';
  const falling = s.ewma != null && s.ewma * 100 < overall - 3;
  const priority = round2((100 - mastery) * confidence * importance * (1 + (falling ? CONFIG.trendPenalty : 0)));
  const hard = s.byDifficulty.hard;
  const hardAnswered = hard.correct + hard.wrong;
  return {
    mastery,
    masteryEwma: round2(ewmaPct),
    confidence,
    level,
    priority,
    accuracy: answered ? round2((s.correct / answered) * 100) : 0,
    hardAccuracy: hardAnswered ? round2((hard.correct / hardAnswered) * 100) : null,
    skipRate: s.n ? round2((s.skipped / s.n) * 100) : 0,
    avgTimeMs: s.timeN ? Math.round(s.timeMsSum / s.timeN) : null,
  };
}

// ───── প্রশ্ন-পরিসংখ্যান ─────

export interface QuestionStatCore {
  n: number;
  correct: number;
  wrong: number;
  skipped: number;
  optionCounts: Record<OptKey, number>;
  timeMsSum: number;
  timeN: number;
  rating: number;
}

export function emptyQuestionStat(difficulty: Difficulty): QuestionStatCore {
  return {
    n: 0,
    correct: 0,
    wrong: 0,
    skipped: 0,
    optionCounts: { A: 0, B: 0, C: 0, D: 0 },
    timeMsSum: 0,
    timeN: 0,
    rating: CONFIG.seedRating[difficulty],
  };
}

export interface QFact {
  outcome: Outcome;
  selectedKey: OptKey | null;
  timeMs: number | null;
  /** ঐ মুহূর্তের স্টুডেন্টের হার্ড/সাধারণ রেটিং (প্রশ্ন-রেটিং আপডেটে) */
  studentRating: number;
}

/** প্রথম চেষ্টাই প্রশ্নের কঠিনতা মাপে — রিটেক বাদ দেওয়া হয় (কলার ফিল্টার করে) */
export function foldQuestion(prev: QuestionStatCore, f: QFact): QuestionStatCore {
  const s = structuredClone(prev);
  s.n++;
  if (f.outcome === 'correct') s.correct++;
  else if (f.outcome === 'wrong') s.wrong++;
  else s.skipped++;
  if (f.selectedKey) s.optionCounts[f.selectedKey]++;
  if (f.timeMs != null) {
    s.timeMsSum += f.timeMs;
    s.timeN++;
  }
  if (f.outcome !== 'skipped') {
    // প্রশ্নের রেটিং স্টুডেন্টের উল্টো দিকে নড়ে (সঠিক হলে প্রশ্ন সহজ → রেটিং কমে)
    const expected = eloExpected(f.studentRating, s.rating);
    s.rating = round2(s.rating - CONFIG.kQuestion * ((f.outcome === 'correct' ? 1 : 0) - expected));
  }
  return s;
}

export function pValue(s: Pick<QuestionStatCore, 'correct' | 'wrong'>): number | null {
  const a = s.correct + s.wrong;
  return a ? round2((s.correct / a) * 100) / 100 : null;
}

/** বাস্তব কঠিনতা: যথেষ্ট নমুনা হলে সঠিক-হার থেকে */
export function empiricalDifficulty(s: Pick<QuestionStatCore, 'correct' | 'wrong'>): Difficulty | null {
  const a = s.correct + s.wrong;
  if (a < CONFIG.empiricalMinN) return null;
  const p = s.correct / a;
  return p >= 0.7 ? 'easy' : p >= 0.4 ? 'medium' : 'hard';
}

/** `topic`-কে ডেটাবেস-কী করতে: খালি/অনুপস্থিত = null */
export const topicKey = (t?: string | null) => (t && t.trim() ? t.trim() : null);
