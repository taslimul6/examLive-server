import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_URL: z.string().url().default('http://localhost:4000'),
  WEB_ORIGIN: z.string().url().default('http://localhost:3200'),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI আবশ্যক'),
  MONGODB_DB: z.string().min(1).default('examlive_dev'),

  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET কমপক্ষে ৩২ অক্ষরের হতে হবে'),
  COOKIE_DOMAIN: z.string().optional().default(''),

  CRON_SECRET: z.string().min(8).default('change-me-now'),

  // AI প্রশ্ন জেনারেশন (ঐচ্ছিক — না থাকলে ফিচার বন্ধ থাকে)
  ANTHROPIC_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().default('claude-sonnet-5-5'),
  AI_DAILY_CALL_LIMIT: z.coerce.number().int().min(0).default(5),

  // Google লগইন (ঐচ্ছিক — দুটোই থাকলে চালু হয়)
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),

  // কিছু নেটওয়ার্কে Node-এর SRV লুকআপ ব্যর্থ হয় (querySrv ECONNREFUSED)।
  // তখন কমা-দিয়ে পাবলিক DNS দিন, যেমন: 8.8.8.8,1.1.1.1
  DNS_SERVERS: z.string().optional().default(''),
});

export type Env = z.infer<typeof schema>;

function load(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`এনভায়রনমেন্ট ভেরিয়েবল ভুল বা অনুপস্থিত:\n${issues}`);
  }
  return parsed.data;
}

export const env: Env = load();
export const isProd = env.NODE_ENV === 'production';
