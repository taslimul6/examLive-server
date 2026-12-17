import { describe, expect, it } from 'vitest';
import { ObjectId } from 'mongodb';
import { computeEndsAt, scoreAttempt, shuffle } from '../src/lib/scoring.js';

const q = (correctKey: 'A' | 'B' | 'C' | 'D', chapterId = 'ch-01') => ({
  questionId: new ObjectId(),
  correctKey,
  chapterId,
});

describe('scoreAttempt', () => {
  const items = [q('A'), q('B'), q('C', 'ch-02'), q('D', 'ch-02')];
  const ans = (picks: (string | null)[]) =>
    Object.fromEntries(
      items.map((it, i) => [it.questionId.toString(), { key: picks[i] as never, at: new Date() }]),
    );

  it('সব সঠিক', () => {
    const r = scoreAttempt(items, ans(['A', 'B', 'C', 'D']), { marksPerQuestion: 1, negativeMarking: 0 });
    expect(r).toMatchObject({ score: 4, totalMarks: 4, percentage: 100, correct: 4, wrong: 0, skipped: 0 });
  });

  it('সব ভুল + নেগেটিভ মার্কিং → ০-এর নিচে নয়', () => {
    const r = scoreAttempt(items, ans(['B', 'A', 'A', 'A']), { marksPerQuestion: 1, negativeMarking: 0.5 });
    expect(r.score).toBe(0);
    expect(r.wrong).toBe(4);
  });

  it('সব বাদ', () => {
    const r = scoreAttempt(items, {}, { marksPerQuestion: 2, negativeMarking: 0.5 });
    expect(r).toMatchObject({ score: 0, totalMarks: 8, skipped: 4 });
  });

  it('মিশ্র + নেগেটিভ ০.২৫ + রাউন্ডিং', () => {
    const r = scoreAttempt(items, ans(['A', 'A', null, 'D']), { marksPerQuestion: 1, negativeMarking: 0.25 });
    expect(r).toMatchObject({ correct: 2, wrong: 1, skipped: 1, score: 1.75, percentage: 43.75 });
  });

  it('অধ্যায়ভিত্তিক হিসাব', () => {
    const r = scoreAttempt(items, ans(['A', 'A', 'C', null]), { marksPerQuestion: 1, negativeMarking: 0 });
    const c1 = r.byChapter.find((c) => c.chapterId === 'ch-01')!;
    const c2 = r.byChapter.find((c) => c.chapterId === 'ch-02')!;
    expect(c1).toMatchObject({ correct: 1, wrong: 1, skipped: 0 });
    expect(c2).toMatchObject({ correct: 1, wrong: 0, skipped: 1 });
  });

  it('key: null মানে বাদ', () => {
    const r = scoreAttempt(items, ans([null, null, null, null]), { marksPerQuestion: 1, negativeMarking: 1 });
    expect(r.skipped).toBe(4);
  });
});

describe('shuffle', () => {
  it('একই উপাদান, মূল অ্যারে অপরিবর্তিত', () => {
    const src = [1, 2, 3, 4, 5, 6];
    const out = shuffle(src);
    expect([...out].sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('নির্ধারিত random দিয়ে পুনরুৎপাদনযোগ্য', () => {
    const mk = () => {
      let s = 1;
      return () => (s = (s * 16807) % 2147483647) / 2147483647;
    };
    expect(shuffle([1, 2, 3, 4, 5], mk())).toEqual(shuffle([1, 2, 3, 4, 5], mk()));
  });
});

describe('computeEndsAt', () => {
  it('duration < window → now + duration', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    expect(computeEndsAt(now, 30, new Date('2026-01-01T12:00:00Z')).toISOString()).toBe('2026-01-01T10:30:00.000Z');
  });
  it('window শেষ কাছে → window শেষেই সীমিত', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    expect(computeEndsAt(now, 30, new Date('2026-01-01T10:10:00Z')).toISOString()).toBe('2026-01-01T10:10:00.000Z');
  });
});
