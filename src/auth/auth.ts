import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { bearer } from 'better-auth/plugins/bearer';
import { jwt } from 'better-auth/plugins/jwt';
import { z } from 'zod';
import { env, isProd } from '../config/env.js';
import { db } from '../db/client.js';
import { logger } from '../lib/logger.js';
import { GROUPS, CLASS_LEVELS } from '../modules/users/profile.schema.js';

/** সাইন-আপের বাড়তি ফিল্ডের কঠোর যাচাই (Better Auth নিজে enum যাচাই করে না) */
const signUpSchema = z.object({
  name: z.string().trim().min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে').max(80),
  email: z.email('সঠিক ইমেইল দিন').max(160),
  password: z.string().min(8, 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে').max(128),
  phone: z.string().trim().regex(/^(\+?88)?01[3-9]\d{8}$/, 'সঠিক মোবাইল নম্বর দিন').optional(),
  institution: z.string().trim().max(120).optional(),
  group: z.enum(GROUPS).optional(),
  classLevel: z.enum(CLASS_LEVELS).optional(),
});

export const auth = betterAuth({
  appName: 'examLive',
  baseURL: env.API_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.WEB_ORIGIN],

  database: mongodbAdapter(db, { transaction: false }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: false, // MVP; পরে true
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      // TODO(স্প্রিন্ট ৭): Resend দিয়ে ইমেইল পাঠানো। এখন শুধু ডেভে লগ।
      if (!isProd) logger.info({ to: user.email, url }, 'পাসওয়ার্ড রিসেট লিংক (dev)');
    },
  },

  ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        socialProviders: {
          google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
        },
        account: { accountLinking: { enabled: true, trustedProviders: ['google'] } },
      }
    : {}),

  user: {
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'student', input: false },
      status: { type: 'string', required: false, defaultValue: 'active', input: false },
      phone: { type: 'string', required: false },
      institution: { type: 'string', required: false },
      group: { type: 'string', required: false },
      classLevel: { type: 'string', required: false },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // role/status বদল সঙ্গে সঙ্গে কার্যকর রাখতে কুকি-ক্যাশ বন্ধ
    cookieCache: { enabled: false },
  },

  advanced: {
    useSecureCookies: isProd,
    defaultCookieAttributes: { sameSite: 'lax', httpOnly: true, secure: isProd },
    ...(env.COOKIE_DOMAIN
      ? { crossSubDomainCookies: { enabled: true, domain: env.COOKIE_DOMAIN } }
      : {}),
    ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
  },

  // সার্ভারলেসে ইনস্ট্যান্সভেদে মেমরি আলাদা, তাই ডেটাবেসে সংরক্ষণ
  rateLimit: {
    enabled: true,
    storage: 'database',
    window: 60,
    max: 120,
    customRules: {
      '/sign-in/email': { window: 60, max: 10 },
      '/sign-up/email': { window: 60, max: 10 },
      '/request-password-reset': { window: 60, max: 5 },
      '/reset-password': { window: 60, max: 10 },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/sign-up/email') {
        const parsed = signUpSchema.safeParse(ctx.body);
        if (!parsed.success) {
          throw new APIError('BAD_REQUEST', {
            message: parsed.error.issues[0]?.message ?? 'ইনপুট সঠিক নয়',
          });
        }
      }
    }),
  },

  databaseHooks: {
    session: {
      create: {
        before: async (session, ctx) => {
          const user = await ctx?.context.internalAdapter.findUserById(session.userId);
          if ((user as { status?: string } | null)?.status === 'blocked') {
            throw new APIError('FORBIDDEN', { message: 'আপনার অ্যাকাউন্ট ব্লক করা আছে' });
          }
        },
      },
    },
  },

  plugins: [jwt(), bearer()],
});

export type Auth = typeof auth;
