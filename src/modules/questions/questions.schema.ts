import { z } from 'zod';

export const OPT_KEYS = ['A', 'B', 'C', 'D'] as const;
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

const optionSchema = z.object({
  key: z.enum(OPT_KEYS),
  text: z.string().trim().min(1, 'অপশন খালি রাখা যাবে না').max(500),
});

const base = {
  subjectSlug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/),
  chapterId: z.string().trim().regex(/^ch-\d{2,3}$/),
  topic: z.string().trim().max(120).optional(),
  text: z.string().trim().min(5, 'প্রশ্ন কমপক্ষে ৫ অক্ষরের হতে হবে').max(2000),
  imageUrl: z.url().max(500).optional(),
  options: z.array(optionSchema).length(4, 'ঠিক ৪টি অপশন দিন'),
  correctKey: z.enum(OPT_KEYS),
  explanation: z.string().trim().max(2000).optional(),
  difficulty: z.enum(DIFFICULTIES).default('medium'),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  visibility: z.enum(['private', 'public']).default('private'),
  origin: z
    .object({
      exam: z.string().trim().min(1).max(60),
      year: z.string().trim().max(20).optional(),
      note: z.string().trim().max(120).optional(),
    })
    .optional(),
};

function refine<T extends { options: { key: string }[]; correctKey: string }>(v: T, ctx: z.RefinementCtx) {
  const keys = new Set(v.options.map((o) => o.key));
  if (keys.size !== 4) {
    ctx.addIssue({ code: 'custom', path: ['options'], message: 'অপশনের কী A, B, C, D অনন্য হতে হবে' });
  }
  if (!keys.has(v.correctKey)) {
    ctx.addIssue({ code: 'custom', path: ['correctKey'], message: 'সঠিক উত্তর অপশনের মধ্যে থাকতে হবে' });
  }
}

export const createQuestionSchema = z.object(base).strict().superRefine(refine);

export const updateQuestionSchema = z
  .object(base)
  .partial()
  .strict()
  .superRefine((v, ctx) => {
    if (v.options) {
      const keys = new Set(v.options.map((o) => o.key));
      if (keys.size !== 4) {
        ctx.addIssue({ code: 'custom', path: ['options'], message: 'অপশনের কী A, B, C, D অনন্য হতে হবে' });
      }
      if (v.correctKey && !keys.has(v.correctKey)) {
        ctx.addIssue({ code: 'custom', path: ['correctKey'], message: 'সঠিক উত্তর অপশনের মধ্যে থাকতে হবে' });
      }
    }
  });

export const importRowsSchema = z.object({
  rows: z.array(z.unknown()).min(1).max(500),
  dryRun: z.boolean().default(false),
});

export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
