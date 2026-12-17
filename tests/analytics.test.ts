import { describe, expect, it } from 'vitest';
import { ObjectId } from 'mongodb';
import {
  CONFIG,
  buildFacts,
  derive,
  eloExpected,
  emptyQuestionStat,
  emptyStat,
  empiricalDifficulty,
  foldAttempt,
  foldQuestion,
  mergeStats,
  type FactLite,
} from '../src/lib/analytics.js';
import type { ExamItem } from '../src/db/collections.js';

const item = (correctKey: 'A' | 'B' | 'C' | 'D', difficulty: 'easy' | 'medium' | 'hard' = 'medium', topic?: string): ExamItem => ({
  questionId: new ObjectId(),
  order: 1,
  text: 'q',
  options: [],
  correctKey,
  chapterId: 'ch-01',
  difficulty,
  topic,
});

const fact = (outcome: FactLite['outcome'], difficulty: FactLite['difficulty'] = 'medium', weight = 1): FactLite => ({
  outcome,
  difficulty,
  weight,
  marksAwarded: outcome === 'correct' ? 1 : outcome === 'wrong' ? -0.25 : 0,
  timeMs: null,
  changes: null,
  qRatingAtTime: null,
});

describe('buildFacts', () => {
  const items = [item('A', 'easy', 'গতি'), item('B', 'hard'), item('C')];
  const ans = {
    [items[0]!.questionId.toString()]: { key: 'A' as const, timeMs: 5000, changes: 1 },
    [items[1]!.questionId.toString()]: { key: 'C' as const },
  };

  it('সঠিক/ভুল/বাদ ও নম্বর (নেগেটিভসহ)', () => {
    const f = buildFacts(items, ans, { marksPerQuestion: 1, negativeMarking: 0.25 }, { subjectSlug: 'physics-1st', attemptNo: 1 });
    expect(f.map((x) => x.outcome)).toEqual(['correct', 'wrong', 'skipped']);
    expect(f.map((x) => x.marksAwarded)).toEqual([1, -0.25, 0]);
    expect(f[0]).toMatchObject({ topic: 'গতি', timeMs: 5000, changes: 1, subjectSlug: 'physics-1st' });
    expect(f[2]!.topic).toBeNull();
  });

  it('রিটেকে ওজন কমে', () => {
    const f = buildFacts(items, ans, { marksPerQuestion: 1, negativeMarking: 0 }, { subjectSlug: 's', attemptNo: 2 });
    expect(f.every((x) => x.weight === CONFIG.retakeWeight)).toBe(true);
  });
});

describe('foldAttempt / derive', () => {
  it('ছোট নমুনায় ১০০% নয় (স্মুদিং) ও অপর্যাপ্ত তথ্য', () => {
    const s = foldAttempt(emptyStat(), [fact('correct'), fact('correct')], new Date());
    const d = derive(s);
    expect(d.mastery).toBeLessThan(100);
    expect(d.level).toBe('insufficient');
  });

  it('অনেক ভুল → weak, অনেক সঠিক → strong', () => {
    const wrong = foldAttempt(emptyStat(), Array.from({ length: 20 }, () => fact('wrong')), new Date());
    const right = foldAttempt(emptyStat(), Array.from({ length: 20 }, () => fact('correct')), new Date());
    expect(derive(wrong).level).toBe('weak');
    expect(derive(right).level).toBe('strong');
    expect(derive(wrong).priority).toBeGreaterThan(derive(right).priority);
  });

  it('স্কিপ নিরপেক্ষ: সঠিক-হারে প্রভাব নেই কিন্তু গণনা হয়', () => {
    const s = foldAttempt(emptyStat(), [fact('correct'), fact('skipped'), fact('skipped')], new Date());
    expect(s).toMatchObject({ n: 3, correct: 1, skipped: 2 });
    expect(derive(s).accuracy).toBe(100);
    expect(derive(s).skipRate).toBeCloseTo(66.67, 1);
  });

  it('কঠিন সঠিক উত্তর হার্ড-রেটিং বাড়ায়, ভুল কমায়', () => {
    const up = foldAttempt(emptyStat(), [fact('correct', 'hard')], new Date());
    const down = foldAttempt(emptyStat(), [fact('wrong', 'hard')], new Date());
    expect(up.hardRating).toBeGreaterThan(CONFIG.eloStart);
    expect(down.hardRating).toBeLessThan(CONFIG.eloStart);
    expect(foldAttempt(emptyStat(), [fact('correct', 'easy')], new Date()).hardRating).toBe(CONFIG.eloStart);
  });

  it('ইমিউটেবল: আগের স্টাট বদলায় না', () => {
    const a = emptyStat();
    foldAttempt(a, [fact('correct')], new Date());
    expect(a.n).toBe(0);
  });

  it('সাম্প্রতিক অবনতি ধরা পড়ে (ewma < ওভারঅল)', () => {
    let s = foldAttempt(emptyStat(), Array.from({ length: 10 }, () => fact('correct')), new Date('2026-01-01'));
    s = foldAttempt(s, Array.from({ length: 10 }, () => fact('wrong')), new Date('2026-02-01'));
    expect(s.ewma! * 100).toBeLessThan((s.wCorrect / s.wAnswered) * 100);
    expect(s.recent).toHaveLength(2);
  });

  it('mergeStats যোগফল ও ক্রমিক ফোল্ডের সঙ্গে সঙ্গত', () => {
    const a = foldAttempt(emptyStat(), [fact('correct'), fact('wrong')], new Date());
    const b = foldAttempt(emptyStat(), [fact('correct', 'hard')], new Date());
    const m = mergeStats([a, b]);
    expect(m).toMatchObject({ n: 3, correct: 2, wrong: 1 });
    expect(m.byDifficulty.hard.n).toBe(1);
  });
});

describe('Elo ও প্রশ্ন-পরিসংখ্যান', () => {
  it('সমান রেটিংয়ে প্রত্যাশা ০.৫', () => {
    expect(eloExpected(1500, 1500)).toBeCloseTo(0.5);
  });

  it('সঠিক উত্তরে প্রশ্ন-রেটিং কমে, ভুলে বাড়ে; অপশন গোনা হয়', () => {
    const q0 = emptyQuestionStat('hard');
    const right = foldQuestion(q0, { outcome: 'correct', selectedKey: 'A', timeMs: 1000, studentRating: 1500 });
    const wrong = foldQuestion(q0, { outcome: 'wrong', selectedKey: 'B', timeMs: null, studentRating: 1500 });
    expect(right.rating).toBeLessThan(q0.rating);
    expect(wrong.rating).toBeGreaterThan(q0.rating);
    expect(right.optionCounts.A).toBe(1);
    expect(wrong.optionCounts.B).toBe(1);
  });

  it('বাস্তব কঠিনতা কেবল যথেষ্ট নমুনায়', () => {
    expect(empiricalDifficulty({ correct: 5, wrong: 5 })).toBeNull();
    expect(empiricalDifficulty({ correct: 10, wrong: 40 })).toBe('hard');
    expect(empiricalDifficulty({ correct: 40, wrong: 10 })).toBe('easy');
  });
});
