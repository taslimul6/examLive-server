import type { AuthoredQ } from './bangla-authored.js';
export type Diff = 'easy' | 'medium' | 'hard';
export interface Origin { exam: string; year?: string; note?: string }
/** [subject, chapter, topic, text, options[4], correctIndex, explanation, difficulty, origin?] */
export type MoreQ = [string, string, string, string, [string, string, string, string], 0 | 1 | 2 | 3, string, Diff, Origin?];

function pos(text: string): 0 | 1 | 2 | 3 {
  let h = 0;
  for (const c of text) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return (h % 4) as 0 | 1 | 2 | 3;
}

/** নিজের লেখা মৌলিক প্রশ্ন: Q(chapter, topic, text, right, [w1,w2,w3], explanation, diff) */
export function builder(subject: string) {
  return (chapter: string, topic: string, text: string, right: string, wrong: [string, string, string], explanation: string, diff: Diff = 'medium'): MoreQ => {
    const p = pos(text + right);
    const opts = [...wrong] as string[];
    opts.splice(p, 0, right);
    return [subject, chapter, topic, text, opts as [string, string, string, string], p, explanation, diff];
  };
}

/**
 * পাবলিক পেজ থেকে সংগৃহীত প্রশ্ন (প্রশ্ন+অপশন সংগৃহীত; উত্তর-কী আমাদের দেওয়া → pending_review):
 * S(chapter, topic, text, [A,B,C,D], correctIndex, explanation, {exam, year, note})
 */
export function scraped(subject: string) {
  return (chapter: string, topic: string, text: string, opts: [string, string, string, string], correct: 0 | 1 | 2 | 3, explanation: string, origin: Origin, diff: Diff = 'medium'): MoreQ =>
    [subject, chapter, topic, text, opts, correct, explanation, diff, origin];
}
export type { AuthoredQ };
