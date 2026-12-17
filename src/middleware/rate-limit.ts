import { rateLimit } from 'express-rate-limit';
import type { Request } from 'express';

/**
 * ⚠ মেমরি-স্টোর: সার্ভারলেসে প্রতি ইনস্ট্যান্সে আলাদা গণনা হয়।
 * MVP-র জন্য যথেষ্ট; লঞ্চের আগে স্থায়ী স্টোরে (Mongo/Redis) সরানো হবে (ডক ১১ দ্রষ্টব্য)।
 */
const byUser = (req: Request) => req.user?.id ?? req.ip ?? 'anon';

const make = (windowMs: number, limit: number, message: string) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator: byUser,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
    handler: (_req, res) =>
      res.status(429).json({ error: { code: 'RATE_LIMITED', message } }),
  });

export const generalLimiter = make(60_000, 240, 'অনেক বেশি অনুরোধ, একটু পরে চেষ্টা করুন');
export const unlockLimiter = make(60_000, 8, 'অনেকবার ভুল কোড দিয়েছেন, ১ মিনিট পরে চেষ্টা করুন');
export const answersLimiter = make(60_000, 120, 'অনেক দ্রুত উত্তর পাঠানো হচ্ছে');
export const aiLimiter = make(60 * 60_000, 10, 'AI ব্যবহারের ঘণ্টাভিত্তিক সীমা শেষ');
