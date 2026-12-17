import { z } from 'zod';

export const GROUPS = ['science', 'humanities', 'business'] as const;
export const CLASS_LEVELS = ['xi', 'xii'] as const;
export const ROLES = ['student', 'teacher', 'admin'] as const;
export const STATUSES = ['active', 'blocked'] as const;

export type Role = (typeof ROLES)[number];
export type UserStatus = (typeof STATUSES)[number];

const phone = z
  .string()
  .trim()
  .regex(/^(\+?88)?01[3-9]\d{8}$/, 'সঠিক মোবাইল নম্বর দিন');

/** PATCH /me — শুধু এই ফিল্ডগুলো বদলানো যাবে; role/status/email নয় */
export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    phone: phone.nullable(),
    institution: z.string().trim().max(120).nullable(),
    group: z.enum(GROUPS).nullable(),
    classLevel: z.enum(CLASS_LEVELS).nullable(),
  })
  .partial()
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
