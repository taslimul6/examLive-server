// src/app.ts
import { randomUUID as randomUUID2 } from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { toNodeHandler } from "better-auth/node";

// src/auth/auth.ts
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { bearer } from "better-auth/plugins/bearer";
import { jwt } from "better-auth/plugins/jwt";
import { z as z3 } from "zod";

// src/config/env.ts
import "dotenv/config";
import { z } from "zod";
var schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4e3),
  API_URL: z.string().url().default("http://localhost:4000"),
  WEB_ORIGIN: z.string().url().default("http://localhost:3200"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI \u0986\u09AC\u09B6\u09CD\u09AF\u0995"),
  MONGODB_DB: z.string().min(1).default("examlive_dev"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09E9\u09E8 \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7"),
  COOKIE_DOMAIN: z.string().optional().default(""),
  CRON_SECRET: z.string().min(8).default("change-me-now"),
  // AI প্রশ্ন জেনারেশন (ঐচ্ছিক — না থাকলে ফিচার বন্ধ থাকে)
  ANTHROPIC_API_KEY: z.string().optional().default(""),
  AI_MODEL: z.string().default("claude-sonnet-5-5"),
  AI_DAILY_CALL_LIMIT: z.coerce.number().int().min(0).default(5),
  // Google লগইন (ঐচ্ছিক — দুটোই থাকলে চালু হয়)
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  // কিছু নেটওয়ার্কে Node-এর SRV লুকআপ ব্যর্থ হয় (querySrv ECONNREFUSED)।
  // তখন কমা-দিয়ে পাবলিক DNS দিন, যেমন: 8.8.8.8,1.1.1.1
  DNS_SERVERS: z.string().optional().default("")
});
function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`\u098F\u09A8\u09AD\u09BE\u09AF\u09BC\u09B0\u09A8\u09AE\u09C7\u09A8\u09CD\u099F \u09AD\u09C7\u09B0\u09BF\u09AF\u09BC\u09C7\u09AC\u09B2 \u09AD\u09C1\u09B2 \u09AC\u09BE \u0985\u09A8\u09C1\u09AA\u09B8\u09CD\u09A5\u09BF\u09A4:
${issues}`);
  }
  return parsed.data;
}
var env = load();
var isProd = env.NODE_ENV === "production";

// src/db/client.ts
import dns from "node:dns";
import { MongoClient } from "mongodb";
if (env.DNS_SERVERS) {
  dns.setServers(
    env.DNS_SERVERS.split(",").map((s) => s.trim()).filter(Boolean)
  );
}
var g = globalThis;
var mongoClient = g.__examliveMongo ??= new MongoClient(env.MONGODB_URI, {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5e3
});
var db = mongoClient.db(env.MONGODB_DB);
async function pingDb() {
  await db.command({ ping: 1 });
  return true;
}

// src/lib/logger.ts
import { pino } from "pino";
var logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : isProd ? "info" : "debug",
  redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]']
});

// src/modules/users/profile.schema.ts
import { z as z2 } from "zod";
var GROUPS = ["science", "humanities", "business"];
var CLASS_LEVELS = ["xi", "xii"];
var ROLES = ["student", "teacher", "admin"];
var STATUSES = ["active", "blocked"];
var phone = z2.string().trim().regex(/^(\+?88)?01[3-9]\d{8}$/, "\u09B8\u09A0\u09BF\u0995 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09AE\u09CD\u09AC\u09B0 \u09A6\u09BF\u09A8");
var updateProfileSchema = z2.object({
  name: z2.string().trim().min(2).max(80),
  phone: phone.nullable(),
  institution: z2.string().trim().max(120).nullable(),
  group: z2.enum(GROUPS).nullable(),
  classLevel: z2.enum(CLASS_LEVELS).nullable()
}).partial().strict();

// src/auth/auth.ts
var signUpSchema = z3.object({
  name: z3.string().trim().min(2, "\u09A8\u09BE\u09AE \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09E8 \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7").max(80),
  email: z3.email("\u09B8\u09A0\u09BF\u0995 \u0987\u09AE\u09C7\u0987\u09B2 \u09A6\u09BF\u09A8").max(160),
  password: z3.string().min(8, "\u09AA\u09BE\u09B8\u0993\u09AF\u09BC\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EE \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7").max(128),
  phone: z3.string().trim().regex(/^(\+?88)?01[3-9]\d{8}$/, "\u09B8\u09A0\u09BF\u0995 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09AE\u09CD\u09AC\u09B0 \u09A6\u09BF\u09A8").optional(),
  institution: z3.string().trim().max(120).optional(),
  group: z3.enum(GROUPS).optional(),
  classLevel: z3.enum(CLASS_LEVELS).optional()
});
var auth = betterAuth({
  appName: "examLive",
  baseURL: env.API_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.WEB_ORIGIN],
  database: mongodbAdapter(db, { transaction: false }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: false,
    // MVP; পরে true
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      if (!isProd) logger.info({ to: user.email, url }, "\u09AA\u09BE\u09B8\u0993\u09AF\u09BC\u09BE\u09B0\u09CD\u09A1 \u09B0\u09BF\u09B8\u09C7\u099F \u09B2\u09BF\u0982\u0995 (dev)");
    }
  },
  ...env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? {
    socialProviders: {
      google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
    },
    account: { accountLinking: { enabled: true, trustedProviders: ["google"] } }
  } : {},
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "student", input: false },
      status: { type: "string", required: false, defaultValue: "active", input: false },
      phone: { type: "string", required: false },
      institution: { type: "string", required: false },
      group: { type: "string", required: false },
      classLevel: { type: "string", required: false }
    }
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // role/status বদল সঙ্গে সঙ্গে কার্যকর রাখতে কুকি-ক্যাশ বন্ধ
    cookieCache: { enabled: false }
  },
  advanced: {
    useSecureCookies: isProd,
    defaultCookieAttributes: { sameSite: "lax", httpOnly: true, secure: isProd },
    ...env.COOKIE_DOMAIN ? { crossSubDomainCookies: { enabled: true, domain: env.COOKIE_DOMAIN } } : {},
    ipAddress: { ipAddressHeaders: ["x-forwarded-for"] }
  },
  // সার্ভারলেসে ইনস্ট্যান্সভেদে মেমরি আলাদা, তাই ডেটাবেসে সংরক্ষণ
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 120,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 10 },
      "/request-password-reset": { window: 60, max: 5 },
      "/reset-password": { window: 60, max: 10 }
    }
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email") {
        const parsed = signUpSchema.safeParse(ctx.body);
        if (!parsed.success) {
          throw new APIError("BAD_REQUEST", {
            message: parsed.error.issues[0]?.message ?? "\u0987\u09A8\u09AA\u09C1\u099F \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC"
          });
        }
      }
    })
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session, ctx) => {
          const user = await ctx?.context.internalAdapter.findUserById(session.userId);
          if (user?.status === "blocked") {
            throw new APIError("FORBIDDEN", { message: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AC\u09CD\u09B2\u0995 \u0995\u09B0\u09BE \u0986\u099B\u09C7" });
          }
        }
      }
    }
  },
  plugins: [jwt(), bearer()]
});

// src/routes.ts
import { Router as Router13 } from "express";

// src/middleware/rate-limit.ts
import { rateLimit } from "express-rate-limit";
var byUser = (req) => req.user?.id ?? req.ip ?? "anon";
var make = (windowMs, limit, message) => rateLimit({
  windowMs,
  limit,
  keyGenerator: byUser,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => res.status(429).json({ error: { code: "RATE_LIMITED", message } })
});
var generalLimiter = make(6e4, 240, "\u0985\u09A8\u09C7\u0995 \u09AC\u09C7\u09B6\u09BF \u0985\u09A8\u09C1\u09B0\u09CB\u09A7, \u098F\u0995\u099F\u09C1 \u09AA\u09B0\u09C7 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8");
var unlockLimiter = make(6e4, 8, "\u0985\u09A8\u09C7\u0995\u09AC\u09BE\u09B0 \u09AD\u09C1\u09B2 \u0995\u09CB\u09A1 \u09A6\u09BF\u09AF\u09BC\u09C7\u099B\u09C7\u09A8, \u09E7 \u09AE\u09BF\u09A8\u09BF\u099F \u09AA\u09B0\u09C7 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8");
var answersLimiter = make(6e4, 120, "\u0985\u09A8\u09C7\u0995 \u09A6\u09CD\u09B0\u09C1\u09A4 \u0989\u09A4\u09CD\u09A4\u09B0 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09B9\u099A\u09CD\u099B\u09C7");
var aiLimiter = make(60 * 6e4, 10, "AI \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u09C7\u09B0 \u0998\u09A3\u09CD\u099F\u09BE\u09AD\u09BF\u09A4\u09CD\u09A4\u09BF\u0995 \u09B8\u09C0\u09AE\u09BE \u09B6\u09C7\u09B7");

// src/modules/users/me.routes.ts
import { Router } from "express";

// src/auth/middleware.ts
import { fromNodeHeaders } from "better-auth/node";

// src/lib/errors.ts
var AppError = class _AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.name = "AppError";
  }
  status;
  code;
  details;
  static validation(details, message = "\u0987\u09A8\u09AA\u09C1\u099F \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC") {
    return new _AppError(400, "VALIDATION_ERROR", message, details);
  }
  static unauthenticated(message = "\u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09BE \u09AA\u09CD\u09B0\u09AF\u09BC\u09CB\u099C\u09A8") {
    return new _AppError(401, "UNAUTHENTICATED", message);
  }
  static forbidden(message = "\u0986\u09AA\u09A8\u09BE\u09B0 \u098F\u0987 \u0995\u09BE\u099C\u09C7\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987") {
    return new _AppError(403, "FORBIDDEN", message);
  }
  static notFound(message = "\u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF") {
    return new _AppError(404, "NOT_FOUND", message);
  }
  static conflict(message) {
    return new _AppError(409, "CONFLICT", message);
  }
  /** ব্যবসায়িক নিয়ম ভঙ্গ (HTTP 422) — নির্দিষ্ট কোডসহ */
  static rule(code, message, details) {
    return new _AppError(422, code, message, details);
  }
};

// src/auth/middleware.ts
var requireAuth = async (req, _res, next) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) throw AppError.unauthenticated();
  const u = session.user;
  if (u.status === "blocked") {
    throw new AppError(403, "ACCOUNT_BLOCKED", "\u0986\u09AA\u09A8\u09BE\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AC\u09CD\u09B2\u0995 \u0995\u09B0\u09BE \u0986\u099B\u09C7");
  }
  req.user = {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role ?? "student",
    status: u.status ?? "active",
    phone: u.phone ?? null,
    institution: u.institution ?? null,
    group: u.group ?? null,
    classLevel: u.classLevel ?? null
  };
  next();
};
var requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) throw AppError.unauthenticated();
  if (!roles.includes(req.user.role)) throw AppError.forbidden();
  next();
};

// src/middleware/validate.ts
function parse(schema2, data) {
  const r = schema2.safeParse(data);
  if (!r.success) {
    throw AppError.validation(
      r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
    );
  }
  return r.data;
}
var validateBody = (schema2) => (req, _res, next) => {
  req.body = parse(schema2, req.body);
  next();
};

// src/lib/response.ts
function ok(res, data, meta) {
  return res.status(200).json(meta ? { data, meta } : { data });
}
function created(res, data) {
  return res.status(201).json({ data });
}

// src/modules/users/users.service.ts
async function internal() {
  return (await auth.$context).internalAdapter;
}
async function updateProfile(userId, data) {
  const ia = await internal();
  return ia.updateUser(userId, data);
}
async function setRole(userId, role) {
  const ia = await internal();
  return ia.updateUser(userId, { role });
}
async function setStatus(userId, status) {
  const ia = await internal();
  await ia.updateUser(userId, { status });
  if (status === "blocked") await ia.deleteUserSessions(userId);
}
async function findUser(userId) {
  const ia = await internal();
  return ia.findUserById(userId);
}

// src/db/collections.ts
var users = () => db.collection("user");
var teacherApplications = () => db.collection("teacherApplications");
var auditLogs = () => db.collection("auditLogs");
var subjects = () => db.collection("subjects");
var questions = () => db.collection("questions");
var batches = () => db.collection("batches");
var batchMembers = () => db.collection("batchMembers");
var exams = () => db.collection("exams");
var attempts = () => db.collection("attempts");
var responses = () => db.collection("responses");
var studentStats = () => db.collection("studentStats");
var questionStats = () => db.collection("questionStats");
var examUnlocks = () => db.collection("examUnlocks");
var aiGenerations = () => db.collection("aiGenerations");
async function logAudit(entry) {
  await auditLogs().insertOne({ ...entry, at: /* @__PURE__ */ new Date() });
}

// src/modules/users/me.routes.ts
var meRouter = Router();
meRouter.use(requireAuth);
meRouter.get("/", async (req, res) => {
  const user = req.user;
  const app2 = await teacherApplications().find({ userId: user.id }).sort({ createdAt: -1 }).limit(1).next();
  ok(res, {
    ...user,
    teacherApplication: app2 ? { status: app2.status, rejectionReason: app2.rejectionReason ?? null } : null
  });
});
meRouter.patch("/", validateBody(updateProfileSchema), async (req, res) => {
  await updateProfile(req.user.id, req.body);
  ok(res, { updated: true });
});

// src/modules/users/history.routes.ts
import { Router as Router2 } from "express";
import { z as z5 } from "zod";

// src/lib/pagination.ts
import { z as z4 } from "zod";
var paginationSchema = z4.object({
  page: z4.coerce.number().int().min(1).default(1),
  limit: z4.coerce.number().int().min(1).max(100).default(20)
});
var skipOf = ({ page, limit }) => (page - 1) * limit;

// src/modules/attempts/attempts.service.ts
import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";

// src/lib/scoring.ts
var round2 = (n) => Math.round(n * 100) / 100;
function scoreAttempt(items, answers, rules) {
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  const byChapter = /* @__PURE__ */ new Map();
  for (const it of items) {
    const a = answers[it.questionId.toString()]?.key;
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
  const percentage = totalMarks > 0 ? round2(score / totalMarks * 100) : 0;
  return {
    score,
    totalMarks,
    percentage,
    correct,
    wrong,
    skipped,
    byChapter: [...byChapter.entries()].map(([chapterId, v]) => ({ chapterId, ...v }))
  };
}
function shuffle(arr, rand = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function computeEndsAt(now, durationMin, windowEnd) {
  return new Date(Math.min(now.getTime() + durationMin * 6e4, windowEnd.getTime()));
}

// src/modules/analytics/analytics.service.ts
import { MongoBulkWriteError, ObjectId } from "mongodb";

// src/lib/analytics.ts
var FORMULA_VERSION = 1;
var CONFIG = {
  /** কঠিনতা-ওজন: কঠিন সঠিক উত্তর বেশি বাড়ায় */
  diffWeight: { easy: 0.8, medium: 1, hard: 1.3 },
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
  seedRating: { easy: 1300, medium: 1500, hard: 1700 },
  empiricalMinN: 30
};
var round22 = (n) => Math.round(n * 100) / 100;
function buildFacts(items, answers, rules, ctx) {
  const weight = ctx.attemptNo > 1 ? CONFIG.retakeWeight : 1;
  return items.map((it, i) => {
    const a = answers[it.questionId.toString()];
    const key = a?.key ?? null;
    const outcome = !key ? "skipped" : key === it.correctKey ? "correct" : "wrong";
    const marksAwarded = outcome === "correct" ? rules.marksPerQuestion : outcome === "wrong" ? -rules.negativeMarking : 0;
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
      marksAwarded: round22(marksAwarded),
      timeMs: typeof a?.timeMs === "number" ? a.timeMs : null,
      visits: typeof a?.visits === "number" ? a.visits : null,
      changes: typeof a?.changes === "number" ? a.changes : null,
      marked: !!a?.marked,
      position: it.order ?? i + 1,
      weight
    };
  });
}
function eloExpected(studentRating, questionRating) {
  return 1 / (1 + Math.pow(10, (questionRating - studentRating) / CONFIG.eloScale));
}
function actualScore(outcome) {
  return outcome === "correct" ? 1 : outcome === "wrong" ? 0 : CONFIG.skipActual;
}
function studentK(hardN) {
  return hardN < CONFIG.kStudentNewUntil ? CONFIG.kStudentNew : CONFIG.kStudent;
}
var emptyBucket = () => ({ n: 0, correct: 0, wrong: 0, skipped: 0 });
function emptyStat() {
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
    lastAt: null
  };
}
function foldAttempt(prev, facts, at) {
  const s = structuredClone(prev);
  let aCorrect = 0;
  let aAnswered = 0;
  for (const f of facts) {
    const dw = CONFIG.diffWeight[f.difficulty] * f.weight;
    s.n++;
    s.marks = round22(s.marks + f.marksAwarded * f.weight);
    const b = s.byDifficulty[f.difficulty];
    b.n++;
    if (f.outcome === "correct") {
      s.correct++;
      b.correct++;
      s.wCorrect += dw;
      s.wAnswered += dw;
      aCorrect += dw;
      aAnswered += dw;
    } else if (f.outcome === "wrong") {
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
    if (f.difficulty === "hard") {
      const expected = eloExpected(s.hardRating, f.qRatingAtTime ?? CONFIG.seedRating.hard);
      s.hardRating += studentK(s.hardN) * f.weight * (actualScore(f.outcome) - expected);
      s.hardN++;
    }
  }
  if (aAnswered > 0) {
    const acc = aCorrect / aAnswered;
    s.ewma = s.ewma == null ? acc : CONFIG.ewmaLambda * acc + (1 - CONFIG.ewmaLambda) * s.ewma;
  }
  const answeredCount = facts.filter((f) => f.outcome !== "skipped").length;
  if (answeredCount > 0) {
    s.recent.push({ at, correct: facts.filter((f) => f.outcome === "correct").length, n: answeredCount });
    if (s.recent.length > CONFIG.recentKeep) s.recent = s.recent.slice(-CONFIG.recentKeep);
  }
  s.firstAt = s.firstAt ?? at;
  s.lastAt = !s.lastAt || at > s.lastAt ? at : s.lastAt;
  s.hardRating = round22(s.hardRating);
  return s;
}
function mergeStats(list) {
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
    m.marks = round22(m.marks + s.marks);
    m.wCorrect += s.wCorrect;
    m.wAnswered += s.wAnswered;
    for (const d of ["easy", "medium", "hard"]) {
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
  m.hardRating = hardW > 0 ? round22(hardSum / hardW) : CONFIG.eloStart;
  return m;
}
function derive(s, importance = 1) {
  const { priorAlpha: a, priorBeta: b } = CONFIG;
  const overall = (s.wCorrect + a) / (s.wAnswered + a + b) * 100;
  const ewmaPct = s.ewma == null ? overall : s.ewma * 100;
  const mastery = round22(overall * (1 - CONFIG.ewmaShare) + ewmaPct * CONFIG.ewmaShare);
  const answered = s.correct + s.wrong;
  const confidence = round22(Math.min(1, answered / CONFIG.confidenceFullAt));
  const level = confidence < CONFIG.insufficientBelow ? "insufficient" : mastery < CONFIG.weakBelow ? "weak" : mastery < CONFIG.strongFrom ? "developing" : "strong";
  const falling = s.ewma != null && s.ewma * 100 < overall - 3;
  const priority = round22((100 - mastery) * confidence * importance * (1 + (falling ? CONFIG.trendPenalty : 0)));
  const hard = s.byDifficulty.hard;
  const hardAnswered = hard.correct + hard.wrong;
  return {
    mastery,
    masteryEwma: round22(ewmaPct),
    confidence,
    level,
    priority,
    accuracy: answered ? round22(s.correct / answered * 100) : 0,
    hardAccuracy: hardAnswered ? round22(hard.correct / hardAnswered * 100) : null,
    skipRate: s.n ? round22(s.skipped / s.n * 100) : 0,
    avgTimeMs: s.timeN ? Math.round(s.timeMsSum / s.timeN) : null
  };
}
function emptyQuestionStat(difficulty) {
  return {
    n: 0,
    correct: 0,
    wrong: 0,
    skipped: 0,
    optionCounts: { A: 0, B: 0, C: 0, D: 0 },
    timeMsSum: 0,
    timeN: 0,
    rating: CONFIG.seedRating[difficulty]
  };
}
function foldQuestion(prev, f) {
  const s = structuredClone(prev);
  s.n++;
  if (f.outcome === "correct") s.correct++;
  else if (f.outcome === "wrong") s.wrong++;
  else s.skipped++;
  if (f.selectedKey) s.optionCounts[f.selectedKey]++;
  if (f.timeMs != null) {
    s.timeMsSum += f.timeMs;
    s.timeN++;
  }
  if (f.outcome !== "skipped") {
    const expected = eloExpected(f.studentRating, s.rating);
    s.rating = round22(s.rating - CONFIG.kQuestion * ((f.outcome === "correct" ? 1 : 0) - expected));
  }
  return s;
}
function pValue(s) {
  const a = s.correct + s.wrong;
  return a ? round22(s.correct / a * 100) / 100 : null;
}
function empiricalDifficulty(s) {
  const a = s.correct + s.wrong;
  if (a < CONFIG.empiricalMinN) return null;
  const p = s.correct / a;
  return p >= 0.7 ? "easy" : p >= 0.4 ? "medium" : "hard";
}

// src/modules/analytics/analytics.service.ts
var FINAL = ["submitted", "auto_submitted"];
async function withTopics(items, subjectSlug) {
  const missing = items.filter((i) => i.topic === void 0).map((i) => i.questionId);
  const src = /* @__PURE__ */ new Map();
  if (missing.length) {
    const qs = await questions().find({ _id: { $in: missing } }, { projection: { topic: 1, tags: 1 } }).toArray();
    for (const q2 of qs) src.set(q2._id.toString(), { topic: q2.topic?.trim() || null, tags: q2.tags ?? [] });
  }
  return items.map((i) => {
    if (i.topic !== void 0) return { ...i, subjectSlug: i.subjectSlug ?? subjectSlug };
    const m = src.get(i.questionId.toString());
    return { ...i, subjectSlug: i.subjectSlug ?? subjectSlug, topic: m?.topic ?? null, tags: m?.tags ?? [] };
  });
}
function isAllDuplicates(e) {
  if (!(e instanceof MongoBulkWriteError)) return false;
  const we = [].concat(e.writeErrors);
  return we.length > 0 && we.every((w) => w.code === 11e3);
}
async function recordFacts(attempt, exam) {
  if (attempt.status === "in_progress" || !attempt.result || attempt.analyticsFactsAt) return;
  const items = await withTopics(exam.items ?? [], exam.subjectSlug);
  if (!items.length) return;
  const drafts = buildFacts(
    items,
    attempt.answers,
    { marksPerQuestion: exam.marksPerQuestion, negativeMarking: exam.negativeMarking },
    { subjectSlug: exam.subjectSlug, attemptNo: attempt.attemptNo }
  );
  const qids = items.map((i) => i.questionId);
  const qs = await questionStats().find({ _id: { $in: qids } }, { projection: { rating: 1 } }).toArray();
  const ratings = new Map(qs.map((q2) => [q2._id.toString(), q2.rating]));
  const now = /* @__PURE__ */ new Date();
  const submittedAt = attempt.submittedAt ?? attempt.endsAt;
  const docs = drafts.map(
    (d) => ({
      attemptId: attempt._id,
      examId: exam._id,
      studentId: attempt.studentId,
      attemptNo: attempt.attemptNo,
      questionId: new ObjectId(d.questionId),
      subjectSlug: d.subjectSlug,
      chapterId: d.chapterId,
      topic: d.topic,
      difficulty: d.difficulty,
      tags: d.tags,
      selectedKey: d.selectedKey,
      correctKey: d.correctKey,
      outcome: d.outcome,
      marksAwarded: d.marksAwarded,
      timeMs: d.timeMs,
      visits: d.visits,
      changes: d.changes,
      marked: d.marked,
      position: d.position,
      submittedAt,
      qRatingAtTime: ratings.get(d.questionId) ?? CONFIG.seedRating[d.difficulty],
      weight: d.weight,
      createdAt: now
    })
  );
  try {
    await responses().insertMany(docs, { ordered: false });
  } catch (e) {
    if (!isAllDuplicates(e)) throw e;
  }
  await attempts().updateOne({ _id: attempt._id }, { $set: { analyticsFactsAt: now } });
}
function stripDoc(doc) {
  const { _id: _ignored, ...rest } = doc;
  void _ignored;
  return rest;
}
var cellKey = (f) => `${f.subjectSlug}\0${f.chapterId}\0${f.topic ?? ""}`;
function statDoc(base2, core) {
  const d = derive(core);
  return {
    ...base2,
    ...core,
    mastery: d.mastery,
    masteryEwma: d.masteryEwma,
    confidence: d.confidence,
    level: d.level,
    priority: d.priority,
    version: FORMULA_VERSION,
    updatedAt: /* @__PURE__ */ new Date()
  };
}
async function applyRollups(attempt, exam) {
  if (!attempt.analyticsFactsAt || attempt.analyticsAppliedAt) return false;
  if (!isResultVisible(exam)) return false;
  const now = /* @__PURE__ */ new Date();
  const claimed = await attempts().findOneAndUpdate(
    { _id: attempt._id, analyticsAppliedAt: null },
    { $set: { analyticsAppliedAt: now } }
  );
  if (!claimed) return false;
  try {
    const facts = await responses().find({ attemptId: attempt._id }).toArray();
    const at = attempt.submittedAt ?? attempt.endsAt;
    const cells = /* @__PURE__ */ new Map();
    for (const f of facts) {
      const k = cellKey(f);
      const list = cells.get(k);
      if (list) list.push(f);
      else cells.set(k, [f]);
    }
    const studentRatingByQuestion = /* @__PURE__ */ new Map();
    const writes = [];
    for (const list of cells.values()) {
      const first = list[0];
      const filter = {
        studentId: attempt.studentId,
        subjectSlug: first.subjectSlug,
        chapterId: first.chapterId,
        topic: first.topic
      };
      const existing = await studentStats().findOne(filter);
      const prev = existing ? stripDoc(existing) : emptyStat();
      for (const f of list) studentRatingByQuestion.set(f.questionId.toString(), prev.hardRating);
      const next = foldAttempt(prev, list, at);
      writes.push({ replaceOne: { filter, replacement: statDoc(filter, next), upsert: true } });
    }
    if (writes.length) await studentStats().bulkWrite(writes);
    if (attempt.attemptNo === 1) {
      const ids = facts.map((f) => f.questionId);
      const existing = await questionStats().find({ _id: { $in: ids } }).toArray();
      const byId = new Map(existing.map((q2) => [q2._id.toString(), q2]));
      const qWrites = facts.map((f) => {
        const ex = byId.get(f.questionId.toString());
        const prev = ex ? stripDoc(ex) : emptyQuestionStat(f.difficulty);
        const next = foldQuestion(prev, {
          outcome: f.outcome,
          selectedKey: f.selectedKey,
          timeMs: f.timeMs,
          studentRating: studentRatingByQuestion.get(f.questionId.toString()) ?? CONFIG.eloStart
        });
        const doc = {
          ...next,
          subjectSlug: f.subjectSlug,
          chapterId: f.chapterId,
          topic: f.topic,
          declaredDifficulty: f.difficulty,
          pValue: pValue(next),
          empiricalDifficulty: empiricalDifficulty(next),
          updatedAt: /* @__PURE__ */ new Date()
        };
        return { replaceOne: { filter: { _id: f.questionId }, replacement: doc, upsert: true } };
      });
      if (qWrites.length) await questionStats().bulkWrite(qWrites);
    }
    return true;
  } catch (e) {
    await attempts().updateOne({ _id: attempt._id }, { $set: { analyticsAppliedAt: null } });
    throw e;
  }
}
async function recordAndApply(attempt, exam) {
  try {
    await recordFacts(attempt, exam);
    const fresh = await attempts().findOne({ _id: attempt._id }) ?? attempt;
    await applyRollups(fresh, exam);
  } catch (e) {
    logger.error({ err: e, attemptId: attempt._id.toString() }, "analytics: \u09AB\u09CD\u09AF\u09BE\u0995\u09CD\u099F/\u09B0\u09CB\u09B2\u0986\u09AA \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5");
  }
}
async function ensureStudentAnalytics(studentId, max = 40) {
  const list = await attempts().find({ studentId, status: { $in: [...FINAL] }, analyticsAppliedAt: null }).sort({ submittedAt: 1 }).limit(max).toArray();
  const cache = /* @__PURE__ */ new Map();
  let done = 0;
  for (const a of list) {
    const key = a.examId.toString();
    if (!cache.has(key)) cache.set(key, await exams().findOne({ _id: a.examId }));
    const exam = cache.get(key);
    if (!exam) continue;
    try {
      await recordFacts(a, exam);
      const fresh = await attempts().findOne({ _id: a._id }) ?? a;
      if (await applyRollups(fresh, exam)) done++;
    } catch (e) {
      logger.error({ err: e, attemptId: a._id.toString() }, "analytics: \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09AE\u09BE\u09A3 \u09AA\u09CD\u09B0\u09B8\u09C7\u09B8 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5");
    }
  }
  return done;
}
async function applyPendingForExam(exam, limit = 500) {
  const list = await attempts().find({ examId: exam._id, status: { $in: [...FINAL] }, analyticsAppliedAt: null }).sort({ submittedAt: 1 }).limit(limit).toArray();
  let done = 0;
  for (const a of list) {
    try {
      await recordFacts(a, exam);
      const fresh = await attempts().findOne({ _id: a._id }) ?? a;
      if (await applyRollups(fresh, exam)) done++;
    } catch (e) {
      logger.error({ err: e, attemptId: a._id.toString() }, "analytics: \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE\u09AD\u09BF\u09A4\u09CD\u09A4\u09BF\u0995 \u09AA\u09CD\u09B0\u09B8\u09C7\u09B8 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5");
    }
  }
  return done;
}

// src/modules/attempts/attempts.service.ts
var GRACE_MS = 5e3;
var KEYS = ["A", "B", "C", "D"];
async function hasExamAccess(exam, studentId) {
  switch (exam.access.type) {
    case "public":
      return true;
    case "batch": {
      const ids = exam.access.batchIds ?? [];
      if (!ids.length) return false;
      return !!await batchMembers().findOne({ batchId: { $in: ids }, studentId, status: "active" });
    }
    case "code":
      return !!await examUnlocks().findOne({ examId: exam._id, studentId });
  }
}
async function finalizeAttempt(attempt, exam, mode, now = /* @__PURE__ */ new Date()) {
  if (attempt.status !== "in_progress") return attempt;
  const items = exam.items ?? [];
  const result = scoreAttempt(items, attempt.answers, {
    marksPerQuestion: exam.marksPerQuestion,
    negativeMarking: exam.negativeMarking
  });
  const expired = now.getTime() >= attempt.endsAt.getTime();
  const status = mode === "auto" || expired ? "auto_submitted" : "submitted";
  const submittedAt = status === "auto_submitted" && expired ? attempt.endsAt : now;
  const updated = await attempts().findOneAndUpdate(
    { _id: attempt._id, status: "in_progress" },
    { $set: { status, submittedAt, result, updatedAt: now } },
    { returnDocument: "after" }
  );
  if (updated) {
    await recordAndApply(updated, exam);
    return updated;
  }
  return await attempts().findOne({ _id: attempt._id }) ?? attempt;
}
async function finalizeIfExpired(attempt, exam, now = /* @__PURE__ */ new Date()) {
  if (attempt.status === "in_progress" && now.getTime() >= attempt.endsAt.getTime()) {
    return finalizeAttempt(attempt, exam, "auto", now);
  }
  return attempt;
}
async function finalizeExpiredForExam(exam, now = /* @__PURE__ */ new Date()) {
  const list = await attempts().find({ examId: exam._id, status: "in_progress", endsAt: { $lte: now } }).toArray();
  for (const a of list) await finalizeAttempt(a, exam, "auto", now);
  return list.length;
}
async function finalizeAllExpired(batchSize = 200, now = /* @__PURE__ */ new Date()) {
  const list = await attempts().find({ status: "in_progress", endsAt: { $lte: now } }).limit(batchSize).toArray();
  const cache = /* @__PURE__ */ new Map();
  let done = 0;
  for (const a of list) {
    const key = a.examId.toString();
    if (!cache.has(key)) cache.set(key, await exams().findOne({ _id: a.examId }));
    const exam = cache.get(key);
    if (!exam) continue;
    await finalizeAttempt(a, exam, "auto", now);
    done++;
  }
  return done;
}
async function startAttempt(exam, studentId, now = /* @__PURE__ */ new Date()) {
  if (exam.status !== "published" || !exam.items?.length || !exam.startAt || !exam.endAt) {
    throw AppError.rule("EXAM_NOT_OPEN", "\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u098F\u0996\u09A8 \u099A\u09BE\u09B2\u09C1 \u09A8\u09C7\u0987");
  }
  if (!await hasExamAccess(exam, studentId)) {
    throw new AppError(403, "EXAM_ACCESS_DENIED", "\u098F\u0987 \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE\u09AF\u09BC \u0986\u09AA\u09A8\u09BE\u09B0 \u09AA\u09CD\u09B0\u09AC\u09C7\u09B6\u09BE\u09A7\u09BF\u0995\u09BE\u09B0 \u09A8\u09C7\u0987");
  }
  const running = await attempts().findOne({ examId: exam._id, studentId, status: "in_progress" });
  if (running) {
    if (now.getTime() >= running.endsAt.getTime()) {
      await finalizeAttempt(running, exam, "auto", now);
      throw AppError.rule("ATTEMPT_EXPIRED", "\u0986\u09AA\u09A8\u09BE\u09B0 \u09B8\u09AE\u09AF\u09BC \u09B6\u09C7\u09B7 \u09B9\u09AF\u09BC\u09C7 \u0997\u09C7\u099B\u09C7");
    }
    const sessionId = randomUUID();
    const updated = await attempts().findOneAndUpdate(
      { _id: running._id, status: "in_progress" },
      { $set: { sessionId, updatedAt: now }, $push: { flags: { type: "reconnect", at: now } } },
      { returnDocument: "after" }
    );
    return { attempt: updated ?? running, resumed: true };
  }
  if (now < exam.startAt || now >= exam.endAt) {
    throw AppError.rule("EXAM_NOT_OPEN", "\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u098F\u0996\u09A8 \u099A\u09BE\u09B2\u09C1 \u09A8\u09C7\u0987");
  }
  const used = await attempts().countDocuments({ examId: exam._id, studentId });
  if (used >= exam.maxAttempts) {
    throw AppError.rule("ATTEMPT_LIMIT_REACHED", "\u098F\u0987 \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE\u09AF\u09BC \u0986\u09AA\u09A8\u09BE\u09B0 \u09B8\u09AC \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u09B6\u09C7\u09B7");
  }
  const items = exam.items;
  const ordered = exam.shuffleQuestions ? shuffle(items) : [...items];
  const doc = {
    examId: exam._id,
    studentId,
    attemptNo: used + 1,
    status: "in_progress",
    startedAt: now,
    endsAt: computeEndsAt(now, exam.durationMin, exam.endAt),
    questionOrder: ordered.map((it) => ({
      questionId: it.questionId,
      optionOrder: exam.shuffleOptions ? shuffle(KEYS) : [...KEYS]
    })),
    answers: {},
    sessionId: randomUUID(),
    flags: [],
    createdAt: now,
    updatedAt: now
  };
  try {
    const r = await attempts().insertOne(doc);
    return { attempt: { ...doc, _id: r.insertedId }, resumed: false };
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11e3) {
      const existing = await attempts().findOne({ examId: exam._id, studentId, status: "in_progress" });
      if (existing) return { attempt: existing, resumed: true };
    }
    throw e;
  }
}
async function saveAnswers(attemptId, studentId, sessionId, inputs, now = /* @__PURE__ */ new Date()) {
  const attempt = await attempts().findOne({ _id: attemptId, studentId });
  if (!attempt) throw AppError.notFound("Attempt \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  if (attempt.status !== "in_progress") {
    throw new AppError(409, "ATTEMPT_ALREADY_SUBMITTED", "\u0986\u09AA\u09A8\u09BF \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7 \u099C\u09AE\u09BE \u09A6\u09BF\u09AF\u09BC\u09C7\u099B\u09C7\u09A8");
  }
  if (attempt.sessionId !== sessionId) {
    throw new AppError(409, "SESSION_SUPERSEDED", "\u0985\u09A8\u09CD\u09AF \u09A1\u09BF\u09AD\u09BE\u0987\u09B8\u09C7 \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u099A\u09BE\u09B2\u09C1 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7");
  }
  if (now.getTime() > attempt.endsAt.getTime() + GRACE_MS) {
    throw AppError.rule("ATTEMPT_EXPIRED", "\u09B8\u09AE\u09AF\u09BC \u09B6\u09C7\u09B7, \u0989\u09A4\u09CD\u09A4\u09B0 \u0997\u09CD\u09B0\u09B9\u09A3\u09AF\u09CB\u0997\u09CD\u09AF \u09A8\u09AF\u09BC");
  }
  const valid = new Set(attempt.questionOrder.map((o) => o.questionId.toString()));
  const $set = { updatedAt: now };
  for (const a of inputs) {
    if (!valid.has(a.questionId)) continue;
    $set[`answers.${a.questionId}`] = {
      key: a.key,
      at: now,
      ...a.marked ? { marked: true } : {},
      ...a.timeMs != null ? { timeMs: a.timeMs } : {},
      ...a.visits != null ? { visits: a.visits } : {},
      ...a.changes != null ? { changes: a.changes } : {}
    };
  }
  const saved = Object.keys($set).length - 1;
  if (saved > 0) {
    const r = await attempts().updateOne(
      { _id: attemptId, studentId, status: "in_progress", sessionId, endsAt: { $gt: new Date(now.getTime() - GRACE_MS) } },
      { $set }
    );
    if (!r.matchedCount) throw AppError.rule("ATTEMPT_EXPIRED", "\u09B8\u09AE\u09AF\u09BC \u09B6\u09C7\u09B7, \u0989\u09A4\u09CD\u09A4\u09B0 \u0997\u09CD\u09B0\u09B9\u09A3\u09AF\u09CB\u0997\u09CD\u09AF \u09A8\u09AF\u09BC");
  }
  return { saved, endsAt: attempt.endsAt };
}
function isResultVisible(exam, now = /* @__PURE__ */ new Date()) {
  switch (exam.resultVisibility) {
    case "instant":
      return true;
    case "after_window":
      return !!exam.endAt && now.getTime() >= exam.endAt.getTime();
    case "manual":
      return exam.resultsReleased;
  }
}
async function rankOf(examId, score) {
  const better = await attempts().aggregate([
    { $match: { examId, status: { $in: ["submitted", "auto_submitted"] } } },
    { $group: { _id: "$studentId", best: { $max: "$result.score" } } },
    { $match: { best: { $gt: score } } },
    { $count: "n" }
  ]).toArray();
  return (better[0]?.n ?? 0) + 1;
}

// src/modules/users/history.routes.ts
var historyRouter = Router2();
var studentOnly = [requireAuth, requireRole("student")];
var q = paginationSchema.extend({ subjectSlug: z5.string().optional() });
async function finalizeMyExpired(studentId) {
  const now = /* @__PURE__ */ new Date();
  const list = await attempts().find({ studentId, status: "in_progress", endsAt: { $lte: now } }).limit(20).toArray();
  for (const a of list) {
    const e = await exams().findOne({ _id: a.examId });
    if (e) await finalizeIfExpired(a, e, now);
  }
}
historyRouter.get("/attempts", ...studentOnly, async (req, res) => {
  const p = parse(q, req.query);
  await finalizeMyExpired(req.user.id);
  const filter = { studentId: req.user.id, status: { $in: ["submitted", "auto_submitted"] } };
  const total = await attempts().countDocuments({ ...filter, status: { $in: ["submitted", "auto_submitted"] } });
  const list = await attempts().find({ ...filter, status: { $in: ["submitted", "auto_submitted"] } }, { projection: { answers: 0, questionOrder: 0, flags: 0 } }).sort({ submittedAt: -1 }).skip(skipOf(p)).limit(p.limit).toArray();
  const es = await exams().find({ _id: { $in: list.map((a) => a.examId) } }, { projection: { items: 0 } }).toArray();
  const byId = new Map(es.map((e) => [e._id.toString(), e]));
  const now = /* @__PURE__ */ new Date();
  const rows = list.map((a) => {
    const e = byId.get(a.examId.toString());
    const visible = !!e && isResultVisible(e, now);
    return {
      attemptId: a._id.toString(),
      exam: { id: a.examId.toString(), title: e?.title ?? "\u2014", subjectSlug: e?.subjectSlug ?? "" },
      attemptNo: a.attemptNo,
      status: a.status,
      submittedAt: a.submittedAt ?? null,
      resultAvailable: visible,
      resultVisibility: e?.resultVisibility ?? null,
      availableAt: e?.resultVisibility === "after_window" ? e.endAt ?? null : null,
      result: visible && a.result ? { score: a.result.score, totalMarks: a.result.totalMarks, percentage: a.result.percentage, correct: a.result.correct, wrong: a.result.wrong, skipped: a.result.skipped } : null
    };
  }).filter((r) => !p.subjectSlug || r.exam.subjectSlug === p.subjectSlug);
  ok(res, rows, { page: p.page, limit: p.limit, total });
});
historyRouter.get("/stats", ...studentOnly, async (req, res) => {
  await finalizeMyExpired(req.user.id);
  const list = await attempts().find({ studentId: req.user.id, status: { $in: ["submitted", "auto_submitted"] } }, { projection: { answers: 0, questionOrder: 0, flags: 0 } }).sort({ submittedAt: 1 }).limit(300).toArray();
  const es = await exams().find({ _id: { $in: list.map((a) => a.examId) } }, { projection: { items: 0 } }).toArray();
  const exById = new Map(es.map((e) => [e._id.toString(), e]));
  const subs = await subjects().find({}).toArray();
  const subName = new Map(subs.map((s) => [s.slug, s.nameBn]));
  const chName = new Map(subs.flatMap((s) => s.chapters.map((c) => [`${s.slug}/${c.id}`, c.nameBn])));
  const bySubject = /* @__PURE__ */ new Map();
  const byChapter = /* @__PURE__ */ new Map();
  const trend = [];
  let sum = 0;
  let n = 0;
  for (const a of list) {
    const e = exById.get(a.examId.toString());
    if (!e || !isResultVisible(e) || !a.result) continue;
    n++;
    sum += a.result.percentage;
    trend.push({ at: a.submittedAt ?? null, title: e.title, percentage: a.result.percentage });
    const s = bySubject.get(e.subjectSlug) ?? { sum: 0, n: 0 };
    s.sum += a.result.percentage;
    s.n++;
    bySubject.set(e.subjectSlug, s);
    for (const c of a.result.byChapter) {
      const k = `${e.subjectSlug}/${c.chapterId}`;
      const cur = byChapter.get(k) ?? { correct: 0, total: 0, subject: e.subjectSlug, chapterId: c.chapterId };
      cur.correct += c.correct;
      cur.total += c.correct + c.wrong + c.skipped;
      byChapter.set(k, cur);
    }
  }
  const weak = [...byChapter.entries()].filter(([, v]) => v.total >= 3).map(([k, v]) => ({
    subjectSlug: v.subject,
    subjectName: subName.get(v.subject) ?? v.subject,
    chapterId: v.chapterId,
    chapterName: chName.get(k) ?? v.chapterId,
    accuracy: Math.round(v.correct / v.total * 100),
    questions: v.total
  })).sort((a, b) => a.accuracy - b.accuracy).slice(0, 5);
  ok(res, {
    totalExams: n,
    averagePercentage: n ? Math.round(sum / n * 100) / 100 : 0,
    bySubject: [...bySubject.entries()].map(([slug, v]) => ({ subjectSlug: slug, nameBn: subName.get(slug) ?? slug, average: Math.round(v.sum / v.n * 100) / 100, exams: v.n })),
    trend: trend.slice(-20),
    weakChapters: weak
  });
});

// src/modules/analytics/analytics.routes.ts
import { Router as Router3 } from "express";
import { z as z6 } from "zod";

// src/modules/analytics/analytics.views.ts
var r2 = (n) => Math.round(n * 100) / 100;
function view(s) {
  const d = derive(s);
  const overall = s.wAnswered ? s.wCorrect / s.wAnswered * 100 : null;
  const recent = s.ewma == null ? null : s.ewma * 100;
  const delta = overall != null && recent != null ? recent - overall : 0;
  return {
    questions: s.n,
    correct: s.correct,
    wrong: s.wrong,
    skipped: s.skipped,
    accuracy: d.accuracy,
    mastery: d.mastery,
    level: d.level,
    confidence: d.confidence,
    priority: d.priority,
    trend: delta > 3 ? "up" : delta < -3 ? "down" : "flat",
    byDifficulty: Object.fromEntries(
      ["easy", "medium", "hard"].map((k) => {
        const b = s.byDifficulty[k];
        const a = b.correct + b.wrong;
        return [k, { ...b, accuracy: a ? r2(b.correct / a * 100) : null }];
      })
    ),
    hardAccuracy: d.hardAccuracy,
    hardRating: s.hardN ? s.hardRating : null,
    skipRate: d.skipRate,
    avgTimeMs: d.avgTimeMs,
    changedAnswerCount: s.changedAnswerCount,
    marks: s.marks,
    lastAt: s.lastAt
  };
}
async function names() {
  const subs = await subjects().find({}).toArray();
  return {
    subject: new Map(subs.map((s) => [s.slug, s.nameBn])),
    chapter: new Map(subs.flatMap((s) => s.chapters.map((c) => [`${s.slug}/${c.id}`, c.nameBn])))
  };
}
function group(list, key) {
  const m = /* @__PURE__ */ new Map();
  for (const x of list) {
    const k = key(x);
    const a = m.get(k);
    if (a) a.push(x);
    else m.set(k, [x]);
  }
  return m;
}

// src/modules/analytics/analytics.routes.ts
var analyticsRouter = Router3();
analyticsRouter.use(requireAuth, requireRole("student"));
analyticsRouter.use(async (req, _res, next) => {
  try {
    await ensureStudentAnalytics(req.user.id);
    next();
  } catch (e) {
    next(e);
  }
});
var myCells = (studentId) => studentStats().find({ studentId }).toArray();
async function visibleAttempts(studentId) {
  const list = await attempts().find(
    { studentId, status: { $in: ["submitted", "auto_submitted"] } },
    { projection: { answers: 0, questionOrder: 0, flags: 0 } }
  ).sort({ submittedAt: -1 }).limit(300).toArray();
  const es = await exams().find({ _id: { $in: list.map((a) => a.examId) } }, { projection: { items: 0 } }).toArray();
  const byId = new Map(es.map((e) => [e._id.toString(), e]));
  const now = /* @__PURE__ */ new Date();
  const rows = [];
  let pending = 0;
  for (const a of list) {
    const e = byId.get(a.examId.toString());
    if (!e || !a.result) continue;
    if (!isResultVisible(e, now)) {
      pending++;
      continue;
    }
    rows.push({ a, e });
  }
  return { rows: rows.reverse(), pending };
}
analyticsRouter.get("/overview", async (req, res) => {
  const [cells, { rows, pending }] = await Promise.all([myCells(req.user.id), visibleAttempts(req.user.id)]);
  const pcts = rows.map((x) => x.a.result.percentage);
  const sum = pcts.reduce((s, x) => s + x, 0);
  const last5 = pcts.slice(-5);
  const prev5 = pcts.slice(-10, -5);
  const avg = (l) => l.length ? l.reduce((s, x) => s + x, 0) / l.length : null;
  const merged = mergeStats(cells);
  res.setHeader("Cache-Control", "no-store");
  ok(res, {
    formulaVersion: FORMULA_VERSION,
    totalExams: rows.length,
    pendingResults: pending,
    averagePercentage: rows.length ? r2(sum / rows.length) : 0,
    bestPercentage: pcts.length ? Math.max(...pcts) : 0,
    lastPercentage: pcts.length ? pcts[pcts.length - 1] : null,
    recentChange: avg(last5) != null && avg(prev5) != null ? r2(avg(last5) - avg(prev5)) : null,
    overall: view(merged),
    trend: rows.slice(-20).map(({ a, e }) => ({
      attemptId: a._id.toString(),
      title: e.title,
      at: a.submittedAt ?? null,
      percentage: a.result.percentage,
      score: a.result.score,
      totalMarks: a.result.totalMarks
    }))
  });
});
analyticsRouter.get("/subjects", async (req, res) => {
  const [cells, nm] = await Promise.all([myCells(req.user.id), names()]);
  const out = [...group(cells, (c) => c.subjectSlug).entries()].map(([slug, list]) => ({
    subjectSlug: slug,
    nameBn: nm.subject.get(slug) ?? slug,
    chapters: new Set(list.map((c) => c.chapterId)).size,
    ...view(mergeStats(list))
  }));
  ok(res, out.sort((a, b) => b.priority - a.priority));
});
analyticsRouter.get("/subjects/:slug/chapters", async (req, res) => {
  const slug = String(req.params.slug);
  const [cells, nm] = await Promise.all([studentStats().find({ studentId: req.user.id, subjectSlug: slug }).toArray(), names()]);
  const out = [...group(cells, (c) => c.chapterId).entries()].map(([chapterId, list]) => ({
    chapterId,
    nameBn: nm.chapter.get(`${slug}/${chapterId}`) ?? chapterId,
    topics: list.filter((c) => c.topic).length,
    ...view(mergeStats(list))
  }));
  ok(res, out.sort((a, b) => a.chapterId.localeCompare(b.chapterId)));
});
analyticsRouter.get("/subjects/:slug/chapters/:chapterId/topics", async (req, res) => {
  const cells = await studentStats().find({ studentId: req.user.id, subjectSlug: String(req.params.slug), chapterId: String(req.params.chapterId) }).toArray();
  ok(res, cells.map((c) => ({ topic: c.topic ?? "\u0985\u09A8\u09CD\u09AF\u09BE\u09A8\u09CD\u09AF (\u099F\u09AA\u09BF\u0995 \u09A8\u09BF\u09B0\u09CD\u09A7\u09BE\u09B0\u09BF\u09A4 \u09A8\u09AF\u09BC)", mapped: !!c.topic, ...view(c) })).sort((a, b) => b.priority - a.priority));
});
var weakQuery = z6.object({ limit: z6.coerce.number().int().min(1).max(50).default(10), subject: z6.string().optional() });
function reason(v) {
  const t = v.trend === "down" ? " \xB7 \u09B8\u09BE\u09AE\u09CD\u09AA\u09CD\u09B0\u09A4\u09BF\u0995 \u09AB\u09B2 \u09A8\u09BF\u099A\u09C7\u09B0 \u09A6\u09BF\u0995\u09C7" : v.trend === "up" ? " \xB7 \u09B8\u09BE\u09AE\u09CD\u09AA\u09CD\u09B0\u09A4\u09BF\u0995 \u0989\u09A8\u09CD\u09A8\u09A4\u09BF \u09B9\u099A\u09CD\u099B\u09C7" : "";
  return `${v.questions}\u099F\u09BF \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u09C7 \u09B8\u09A0\u09BF\u0995-\u09B9\u09BE\u09B0 ${v.accuracy}%${t}`;
}
analyticsRouter.get("/weak", async (req, res) => {
  const q2 = parse(weakQuery, req.query);
  const [all, nm] = await Promise.all([myCells(req.user.id), names()]);
  const cells = q2.subject ? all.filter((c) => c.subjectSlug === q2.subject) : all;
  const pick = (v) => v.level === "weak" || v.level === "developing";
  const chapters = [...group(cells, (c) => `${c.subjectSlug}/${c.chapterId}`).entries()].map(([k, list]) => {
    const v = view(mergeStats(list));
    return { subjectSlug: list[0].subjectSlug, subjectName: nm.subject.get(list[0].subjectSlug) ?? "", chapterId: list[0].chapterId, chapterName: nm.chapter.get(k) ?? list[0].chapterId, ...v, reason: reason(v) };
  }).filter(pick).sort((a, b) => b.priority - a.priority).slice(0, q2.limit);
  const topics = cells.filter((c) => c.topic).map((c) => {
    const v = view(c);
    return { subjectSlug: c.subjectSlug, subjectName: nm.subject.get(c.subjectSlug) ?? "", chapterId: c.chapterId, chapterName: nm.chapter.get(`${c.subjectSlug}/${c.chapterId}`) ?? c.chapterId, topic: c.topic, ...v, reason: reason(v) };
  }).filter(pick).sort((a, b) => b.priority - a.priority).slice(0, q2.limit);
  const strong = [...group(cells, (c) => `${c.subjectSlug}/${c.chapterId}`).entries()].map(([k, list]) => ({ chapterName: nm.chapter.get(k) ?? k, subjectName: nm.subject.get(list[0].subjectSlug) ?? "", ...view(mergeStats(list)) })).filter((v) => v.level === "strong").sort((a, b) => b.mastery - a.mastery).slice(0, 5);
  ok(res, { chapters, topics, strong });
});
analyticsRouter.get("/hard-questions", async (req, res) => {
  const sid = req.user.id;
  const cells = await myCells(sid);
  const merged = view(mergeStats(cells));
  const applied = await attempts().find({ studentId: sid, analyticsAppliedAt: { $ne: null } }, { projection: { _id: 1 } }).sort({ submittedAt: -1 }).limit(300).toArray();
  const missed = await responses().find({ studentId: sid, attemptId: { $in: applied.map((a) => a._id) }, difficulty: "hard", outcome: "wrong" }).sort({ submittedAt: -1 }).limit(30).toArray();
  const qs = await questions().find({ _id: { $in: missed.map((m) => m.questionId) } }).toArray();
  const qById = new Map(qs.map((x) => [x._id.toString(), x]));
  const nm = await names();
  ok(res, {
    byDifficulty: merged.byDifficulty,
    hardAccuracy: merged.hardAccuracy,
    hardRating: merged.hardRating,
    missed: missed.map((m) => {
      const q2 = qById.get(m.questionId.toString());
      return {
        questionId: m.questionId.toString(),
        text: q2?.text ?? "(\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u0986\u09B0 \u09A8\u09C7\u0987)",
        options: q2?.options ?? [],
        yourKey: m.selectedKey,
        correctKey: m.correctKey,
        explanation: q2?.explanation ?? null,
        subjectName: nm.subject.get(m.subjectSlug) ?? m.subjectSlug,
        chapterName: nm.chapter.get(`${m.subjectSlug}/${m.chapterId}`) ?? m.chapterId,
        topic: m.topic,
        at: m.submittedAt
      };
    })
  });
});
var timelineQuery = z6.object({ granularity: z6.enum(["week", "month"]).default("week"), buckets: z6.coerce.number().int().min(2).max(52).default(12) });
function bucketStart(d, g2) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), g2 === "month" ? 1 : d.getUTCDate()));
  if (g2 === "week") x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7);
  return x.toISOString().slice(0, 10);
}
analyticsRouter.get("/timeline", async (req, res) => {
  const q2 = parse(timelineQuery, req.query);
  const { rows } = await visibleAttempts(req.user.id);
  const b = /* @__PURE__ */ new Map();
  for (const { a } of rows) {
    if (!a.submittedAt) continue;
    const k = bucketStart(a.submittedAt, q2.granularity);
    const cur = b.get(k) ?? { sum: 0, n: 0 };
    cur.sum += a.result.percentage;
    cur.n++;
    b.set(k, cur);
  }
  const series = [...b.entries()].sort(([x], [y]) => x.localeCompare(y)).slice(-q2.buckets).map(([from, v]) => ({ from, exams: v.n, averagePercentage: r2(v.sum / v.n) }));
  ok(res, { granularity: q2.granularity, series });
});

// src/modules/teacher-applications/teacher-applications.routes.ts
import { Router as Router4 } from "express";
import { MongoServerError as MongoServerError2 } from "mongodb";
import { z as z7 } from "zod";
var teacherApplicationsRouter = Router4();
var applySchema = z7.object({
  subjects: z7.array(z7.string().trim().regex(/^[a-z0-9-]{2,40}$/, "\u09AC\u09BF\u09B7\u09AF\u09BC\u09C7\u09B0 \u09B8\u09CD\u09B2\u09BE\u0997 \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC")).min(1, "\u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u098F\u0995\u099F\u09BF \u09AC\u09BF\u09B7\u09AF\u09BC \u09AC\u09C7\u099B\u09C7 \u09A8\u09BF\u09A8").max(10),
  institution: z7.string().trim().min(2).max(120),
  experience: z7.string().trim().min(10, "\u0985\u09AD\u09BF\u099C\u09CD\u099E\u09A4\u09BE \u09B8\u09AE\u09CD\u09AA\u09B0\u09CD\u0995\u09C7 \u098F\u0995\u099F\u09C1 \u09AC\u09BF\u09B8\u09CD\u09A4\u09BE\u09B0\u09BF\u09A4 \u09B2\u09BF\u0996\u09C1\u09A8").max(1e3)
}).strict();
teacherApplicationsRouter.use(requireAuth);
teacherApplicationsRouter.post(
  "/",
  requireRole("student"),
  validateBody(applySchema),
  async (req, res) => {
    const now = /* @__PURE__ */ new Date();
    try {
      const doc = {
        userId: req.user.id,
        ...req.body,
        status: "pending",
        createdAt: now,
        updatedAt: now
      };
      const r = await teacherApplications().insertOne(doc);
      created(res, { id: r.insertedId.toString(), status: "pending" });
    } catch (e) {
      if (e instanceof MongoServerError2 && e.code === 11e3) {
        throw AppError.conflict("\u0986\u09AA\u09A8\u09BE\u09B0 \u098F\u0995\u099F\u09BF \u0986\u09AC\u09C7\u09A6\u09A8 \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7 \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09AE\u09BE\u09A3 \u0986\u099B\u09C7");
      }
      throw e;
    }
  }
);
teacherApplicationsRouter.get("/mine", async (req, res) => {
  const app2 = await teacherApplications().find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(1).next();
  ok(
    res,
    app2 ? {
      id: app2._id.toString(),
      status: app2.status,
      subjects: app2.subjects,
      institution: app2.institution,
      rejectionReason: app2.rejectionReason ?? null,
      createdAt: app2.createdAt
    } : null
  );
});

// src/modules/admin/admin.routes.ts
import { Router as Router5 } from "express";
import { ObjectId as ObjectId3 } from "mongodb";
import { z as z8 } from "zod";
var adminRouter = Router5();
adminRouter.use(requireAuth, requireRole("admin"));
var objectId = (v) => {
  if (!ObjectId3.isValid(v)) throw AppError.notFound();
  return new ObjectId3(v);
};
var appListQuery = paginationSchema.extend({
  status: z8.enum(["pending", "approved", "rejected"]).default("pending")
});
adminRouter.get("/teacher-applications", async (req, res) => {
  const q2 = parse(appListQuery, req.query);
  const filter = { status: q2.status };
  const [items, total] = await Promise.all([
    teacherApplications().find(filter).sort({ createdAt: -1 }).skip(skipOf(q2)).limit(q2.limit).toArray(),
    teacherApplications().countDocuments(filter)
  ]);
  const userIds = items.map((a) => new ObjectId3(a.userId));
  const userDocs = await users().find({ _id: { $in: userIds } }).toArray();
  const byId = new Map(userDocs.map((u) => [u._id.toString(), u]));
  ok(
    res,
    items.map((a) => ({
      id: a._id.toString(),
      status: a.status,
      subjects: a.subjects,
      institution: a.institution,
      experience: a.experience,
      rejectionReason: a.rejectionReason ?? null,
      createdAt: a.createdAt,
      applicant: {
        id: a.userId,
        name: byId.get(a.userId)?.name ?? "\u2014",
        email: byId.get(a.userId)?.email ?? "\u2014"
      }
    })),
    { page: q2.page, limit: q2.limit, total }
  );
});
adminRouter.post("/teacher-applications/:id/approve", async (req, res) => {
  const _id = objectId(String(req.params.id));
  const now = /* @__PURE__ */ new Date();
  const app2 = await teacherApplications().findOneAndUpdate(
    { _id, status: "pending" },
    { $set: { status: "approved", reviewedBy: req.user.id, reviewedAt: now, updatedAt: now } },
    { returnDocument: "after" }
  );
  if (!app2) throw AppError.rule("APPLICATION_NOT_PENDING", "\u0986\u09AC\u09C7\u09A6\u09A8\u099F\u09BF \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09AE\u09BE\u09A3 \u09A8\u09C7\u0987 \u09AC\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  await setRole(app2.userId, "teacher");
  await logAudit({
    actorId: req.user.id,
    action: "teacher.approved",
    targetType: "user",
    targetId: app2.userId
  });
  ok(res, { id: _id.toString(), status: "approved" });
});
var rejectSchema = z8.object({ reason: z8.string().trim().min(3).max(300) }).strict();
adminRouter.post(
  "/teacher-applications/:id/reject",
  validateBody(rejectSchema),
  async (req, res) => {
    const _id = objectId(String(req.params.id));
    const now = /* @__PURE__ */ new Date();
    const app2 = await teacherApplications().findOneAndUpdate(
      { _id, status: "pending" },
      {
        $set: {
          status: "rejected",
          rejectionReason: req.body.reason,
          reviewedBy: req.user.id,
          reviewedAt: now,
          updatedAt: now
        }
      },
      { returnDocument: "after" }
    );
    if (!app2) throw AppError.rule("APPLICATION_NOT_PENDING", "\u0986\u09AC\u09C7\u09A6\u09A8\u099F\u09BF \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09AE\u09BE\u09A3 \u09A8\u09C7\u0987 \u09AC\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    await logAudit({
      actorId: req.user.id,
      action: "teacher.rejected",
      targetType: "user",
      targetId: app2.userId,
      meta: { reason: req.body.reason }
    });
    ok(res, { id: _id.toString(), status: "rejected" });
  }
);
var userListQuery = paginationSchema.extend({
  role: z8.enum(ROLES).optional(),
  status: z8.enum(STATUSES).optional(),
  q: z8.string().trim().max(80).optional()
});
var escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
adminRouter.get("/users", async (req, res) => {
  const q2 = parse(userListQuery, req.query);
  const filter = {};
  if (q2.role) filter.role = q2.role;
  if (q2.status) filter.status = q2.status;
  if (q2.q) {
    const rx = new RegExp(escapeRegex(q2.q), "i");
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    users().find(filter).sort({ createdAt: -1 }).skip(skipOf(q2)).limit(q2.limit).toArray(),
    users().countDocuments(filter)
  ]);
  ok(
    res,
    items.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      role: u.role ?? "student",
      status: u.status ?? "active",
      institution: u.institution ?? null,
      createdAt: u.createdAt
    })),
    { page: q2.page, limit: q2.limit, total }
  );
});
var statusSchema = z8.object({ status: z8.enum(STATUSES) }).strict();
adminRouter.patch("/users/:id/status", validateBody(statusSchema), async (req, res) => {
  const id = String(req.params.id);
  objectId(id);
  if (id === req.user.id) throw AppError.rule("CANNOT_BLOCK_SELF", "\u09A8\u09BF\u099C\u09C7\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AC\u09CD\u09B2\u0995 \u0995\u09B0\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE");
  const target = await findUser(id);
  if (!target) throw AppError.notFound("\u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u0995\u09BE\u09B0\u09C0 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  if (target.role === "admin") {
    throw AppError.rule("CANNOT_BLOCK_ADMIN", "\u0985\u09A8\u09CD\u09AF Admin-\u0995\u09C7 \u09AC\u09CD\u09B2\u0995 \u0995\u09B0\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE");
  }
  await setStatus(id, req.body.status);
  await logAudit({
    actorId: req.user.id,
    action: req.body.status === "blocked" ? "user.blocked" : "user.unblocked",
    targetType: "user",
    targetId: id
  });
  ok(res, { id, status: req.body.status });
});

// src/modules/subjects/subjects.routes.ts
import { Router as Router6 } from "express";
import { z as z9 } from "zod";
var subjectsRouter = Router6();
subjectsRouter.get("/", requireAuth, async (_req, res) => {
  const items = await subjects().find({ isActive: true }).sort({ slug: 1 }).toArray();
  ok(
    res,
    items.map((s) => ({
      slug: s.slug,
      nameBn: s.nameBn,
      nameEn: s.nameEn,
      group: s.group,
      chapters: s.chapters
    }))
  );
});
var chapterSchema = z9.object({
  nameBn: z9.string().trim().min(2).max(120)
});
subjectsRouter.post(
  "/:slug/chapters",
  requireAuth,
  requireRole("admin"),
  validateBody(chapterSchema),
  async (req, res) => {
    const s = await subjects().findOne({ slug: String(req.params.slug) });
    if (!s) throw AppError.notFound("\u09AC\u09BF\u09B7\u09AF\u09BC \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    const no = Math.max(0, ...s.chapters.map((c) => c.no)) + 1;
    const id = `ch-${String(no).padStart(2, "0")}`;
    await subjects().updateOne(
      { slug: s.slug },
      {
        $push: { chapters: { id, no, nameBn: req.body.nameBn, topics: [] } },
        $set: { updatedAt: /* @__PURE__ */ new Date() }
      }
    );
    ok(res, { id, no, nameBn: req.body.nameBn });
  }
);

// src/modules/questions/questions.routes.ts
import { Router as Router7 } from "express";
import { ObjectId as ObjectId4 } from "mongodb";
import { z as z11 } from "zod";

// src/modules/subjects/subjects.service.ts
async function getSubject(slug) {
  return subjects().findOne({ slug, isActive: true });
}
async function chapterExists(slug, chapterId) {
  const s = await getSubject(slug);
  return !!s?.chapters.some((c) => c.id === chapterId);
}

// src/modules/questions/questions.schema.ts
import { z as z10 } from "zod";
var OPT_KEYS = ["A", "B", "C", "D"];
var DIFFICULTIES = ["easy", "medium", "hard"];
var optionSchema = z10.object({
  key: z10.enum(OPT_KEYS),
  text: z10.string().trim().min(1, "\u0985\u09AA\u09B6\u09A8 \u0996\u09BE\u09B2\u09BF \u09B0\u09BE\u0996\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE").max(500)
});
var base = {
  subjectSlug: z10.string().trim().regex(/^[a-z0-9-]{2,40}$/),
  chapterId: z10.string().trim().regex(/^ch-\d{2,3}$/),
  topic: z10.string().trim().max(120).optional(),
  text: z10.string().trim().min(5, "\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EB \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7").max(2e3),
  imageUrl: z10.url().max(500).optional(),
  options: z10.array(optionSchema).length(4, "\u09A0\u09BF\u0995 \u09EA\u099F\u09BF \u0985\u09AA\u09B6\u09A8 \u09A6\u09BF\u09A8"),
  correctKey: z10.enum(OPT_KEYS),
  explanation: z10.string().trim().max(2e3).optional(),
  difficulty: z10.enum(DIFFICULTIES).default("medium"),
  tags: z10.array(z10.string().trim().min(1).max(40)).max(10).default([]),
  visibility: z10.enum(["private", "public"]).default("private"),
  origin: z10.object({
    exam: z10.string().trim().min(1).max(60),
    year: z10.string().trim().max(20).optional(),
    note: z10.string().trim().max(120).optional()
  }).optional()
};
function refine(v, ctx) {
  const keys = new Set(v.options.map((o) => o.key));
  if (keys.size !== 4) {
    ctx.addIssue({ code: "custom", path: ["options"], message: "\u0985\u09AA\u09B6\u09A8\u09C7\u09B0 \u0995\u09C0 A, B, C, D \u0985\u09A8\u09A8\u09CD\u09AF \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7" });
  }
  if (!keys.has(v.correctKey)) {
    ctx.addIssue({ code: "custom", path: ["correctKey"], message: "\u09B8\u09A0\u09BF\u0995 \u0989\u09A4\u09CD\u09A4\u09B0 \u0985\u09AA\u09B6\u09A8\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09A5\u09BE\u0995\u09A4\u09C7 \u09B9\u09AC\u09C7" });
  }
}
var createQuestionSchema = z10.object(base).strict().superRefine(refine);
var updateQuestionSchema = z10.object(base).partial().strict().superRefine((v, ctx) => {
  if (v.options) {
    const keys = new Set(v.options.map((o) => o.key));
    if (keys.size !== 4) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "\u0985\u09AA\u09B6\u09A8\u09C7\u09B0 \u0995\u09C0 A, B, C, D \u0985\u09A8\u09A8\u09CD\u09AF \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7" });
    }
    if (v.correctKey && !keys.has(v.correctKey)) {
      ctx.addIssue({ code: "custom", path: ["correctKey"], message: "\u09B8\u09A0\u09BF\u0995 \u0989\u09A4\u09CD\u09A4\u09B0 \u0985\u09AA\u09B6\u09A8\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09A5\u09BE\u0995\u09A4\u09C7 \u09B9\u09AC\u09C7" });
    }
  }
});
var importRowsSchema = z10.object({
  rows: z10.array(z10.unknown()).min(1).max(500),
  dryRun: z10.boolean().default(false)
});

// src/modules/questions/questions.routes.ts
var questionsRouter = Router7();
questionsRouter.use(requireAuth, requireRole("teacher", "admin"));
var oid = (v) => {
  if (!ObjectId4.isValid(v)) throw AppError.notFound("\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  return new ObjectId4(v);
};
function toQuestionDto(q2, opts = { includeAnswer: true }) {
  return {
    id: q2._id.toString(),
    subjectSlug: q2.subjectSlug,
    chapterId: q2.chapterId,
    topic: q2.topic ?? null,
    text: q2.text,
    imageUrl: q2.imageUrl ?? null,
    options: q2.options,
    ...opts.includeAnswer ? { correctKey: q2.correctKey, explanation: q2.explanation ?? null } : {},
    difficulty: q2.difficulty,
    tags: q2.tags,
    origin: q2.origin ?? null,
    visibility: q2.visibility,
    verified: q2.verified,
    source: q2.source,
    reviewStatus: q2.reviewStatus,
    createdBy: q2.createdBy,
    usageCount: q2.usageCount,
    createdAt: q2.createdAt
  };
}
var listQuery = paginationSchema.extend({
  scope: z11.enum(["mine", "public"]).default("mine"),
  subjectSlug: z11.string().optional(),
  chapterId: z11.string().optional(),
  difficulty: z11.enum(DIFFICULTIES).optional(),
  reviewStatus: z11.enum(["approved", "pending_review"]).optional(),
  exam: z11.string().trim().max(60).optional(),
  year: z11.string().trim().max(20).optional(),
  q: z11.string().trim().max(80).optional()
});
var escapeRegex2 = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
questionsRouter.get("/", async (req, res) => {
  const q2 = parse(listQuery, req.query);
  const filter = { archivedAt: null };
  if (q2.scope === "mine") {
    filter.createdBy = req.user.id;
    if (q2.reviewStatus) filter.reviewStatus = q2.reviewStatus;
  } else {
    filter.visibility = "public";
    filter.reviewStatus = "approved";
  }
  if (q2.subjectSlug) filter.subjectSlug = q2.subjectSlug;
  if (q2.chapterId) filter.chapterId = q2.chapterId;
  if (q2.difficulty) filter.difficulty = q2.difficulty;
  if (q2.exam) filter["origin.exam"] = q2.exam;
  if (q2.year) filter["origin.year"] = q2.year;
  if (q2.q) filter.text = { $regex: escapeRegex2(q2.q), $options: "i" };
  const [items, total] = await Promise.all([
    questions().find(filter).sort({ createdAt: -1 }).skip(skipOf(q2)).limit(q2.limit).toArray(),
    questions().countDocuments(filter)
  ]);
  ok(
    res,
    items.map((x) => toQuestionDto(x)),
    { page: q2.page, limit: q2.limit, total }
  );
});
questionsRouter.get("/stats", async (req, res) => {
  const scope2 = req.query.scope === "public" ? "public" : "mine";
  const match = scope2 === "mine" ? { archivedAt: null, createdBy: req.user.id } : { archivedAt: null, visibility: "public", reviewStatus: "approved" };
  const [r] = await questions().aggregate([
    { $match: match },
    {
      $facet: {
        total: [{ $count: "n" }],
        bySubject: [{ $group: { _id: "$subjectSlug", n: { $sum: 1 } } }, { $sort: { n: -1 } }],
        byExam: [{ $match: { "origin.exam": { $exists: true } } }, { $group: { _id: "$origin.exam", n: { $sum: 1 } } }, { $sort: { n: -1 } }],
        pending: [{ $match: { reviewStatus: "pending_review" } }, { $count: "n" }]
      }
    }
  ]).toArray();
  ok(res, {
    total: r?.total[0]?.n ?? 0,
    pending: r?.pending[0]?.n ?? 0,
    bySubject: (r?.bySubject ?? []).map((x) => ({ subjectSlug: x._id, count: x.n })),
    byExam: (r?.byExam ?? []).map((x) => ({ exam: x._id, count: x.n }))
  });
});
async function buildDoc(input, userId, source) {
  if (!await chapterExists(input.subjectSlug, input.chapterId)) {
    throw AppError.validation([{ path: "chapterId", message: "\u09AC\u09BF\u09B7\u09AF\u09BC/\u0985\u09A7\u09CD\u09AF\u09BE\u09AF\u09BC \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC" }]);
  }
  const now = /* @__PURE__ */ new Date();
  return {
    ...input,
    tags: input.tags ?? [],
    verified: false,
    source,
    reviewStatus: "approved",
    createdBy: userId,
    usageCount: 0,
    archivedAt: null,
    createdAt: now,
    updatedAt: now
  };
}
questionsRouter.post("/", validateBody(createQuestionSchema), async (req, res) => {
  const doc = await buildDoc(req.body, req.user.id, "manual");
  const r = await questions().insertOne(doc);
  created(res, { id: r.insertedId.toString() });
});
questionsRouter.post("/import", validateBody(importRowsSchema), async (req, res) => {
  const { rows, dryRun } = req.body;
  const report = [];
  const valid = [];
  for (let i = 0; i < rows.length; i++) {
    const parsed = createQuestionSchema.safeParse(rows[i]);
    if (!parsed.success) {
      report.push({ row: i + 1, ok: false, errors: parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`) });
      continue;
    }
    try {
      valid.push(await buildDoc(parsed.data, req.user.id, "import"));
      report.push({ row: i + 1, ok: true });
    } catch (e) {
      report.push({ row: i + 1, ok: false, errors: [e instanceof AppError ? "\u09AC\u09BF\u09B7\u09AF\u09BC/\u0985\u09A7\u09CD\u09AF\u09BE\u09AF\u09BC \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC" : "\u09A4\u09CD\u09B0\u09C1\u099F\u09BF"] });
    }
  }
  if (!dryRun && valid.length) await questions().insertMany(valid);
  ok(res, { total: rows.length, valid: valid.length, invalid: rows.length - valid.length, inserted: dryRun ? 0 : valid.length, report });
});
var reviewSchema = z11.object({ approve: z11.array(z11.string()).max(100).default([]), reject: z11.array(z11.string()).max(100).default([]) }).strict();
questionsRouter.post("/review", validateBody(reviewSchema), async (req, res) => {
  const approve = req.body.approve.filter(ObjectId4.isValid).map((x) => new ObjectId4(x));
  const reject = req.body.reject.filter(ObjectId4.isValid).map((x) => new ObjectId4(x));
  const now = /* @__PURE__ */ new Date();
  const a = approve.length ? await questions().updateMany(
    { _id: { $in: approve }, createdBy: req.user.id, reviewStatus: "pending_review" },
    { $set: { reviewStatus: "approved", updatedAt: now } }
  ) : { modifiedCount: 0 };
  const r = reject.length ? await questions().updateMany(
    { _id: { $in: reject }, createdBy: req.user.id, reviewStatus: "pending_review" },
    { $set: { archivedAt: now, updatedAt: now } }
  ) : { modifiedCount: 0 };
  ok(res, { approved: a.modifiedCount, rejected: r.modifiedCount });
});
questionsRouter.get("/:id", async (req, res) => {
  const q2 = await questions().findOne({ _id: oid(String(req.params.id)), archivedAt: null });
  if (!q2) throw AppError.notFound("\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const isOwner = q2.createdBy === req.user.id;
  const readable = isOwner || req.user.role === "admin" || q2.visibility === "public" && q2.reviewStatus === "approved";
  if (!readable) throw AppError.notFound("\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  ok(res, toQuestionDto(q2));
});
questionsRouter.patch("/:id", validateBody(updateQuestionSchema), async (req, res) => {
  const _id = oid(String(req.params.id));
  const patch = req.body;
  if (patch.subjectSlug || patch.chapterId) {
    const cur = await questions().findOne({ _id, createdBy: req.user.id });
    if (!cur) throw AppError.notFound("\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    const s = patch.subjectSlug ?? cur.subjectSlug;
    const c = patch.chapterId ?? cur.chapterId;
    if (!await chapterExists(s, c)) {
      throw AppError.validation([{ path: "chapterId", message: "\u09AC\u09BF\u09B7\u09AF\u09BC/\u0985\u09A7\u09CD\u09AF\u09BE\u09AF\u09BC \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC" }]);
    }
  }
  const filter = { _id, archivedAt: null };
  if (req.user.role !== "admin") filter.createdBy = req.user.id;
  const r = await questions().updateOne(filter, { $set: { ...patch, updatedAt: /* @__PURE__ */ new Date() } });
  if (!r.matchedCount) throw AppError.notFound("\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  ok(res, { updated: true });
});
questionsRouter.delete("/:id", async (req, res) => {
  const filter = { _id: oid(String(req.params.id)), archivedAt: null };
  if (req.user.role !== "admin") filter.createdBy = req.user.id;
  const r = await questions().updateOne(filter, { $set: { archivedAt: /* @__PURE__ */ new Date(), updatedAt: /* @__PURE__ */ new Date() } });
  if (!r.matchedCount) throw AppError.notFound("\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  ok(res, { archived: true });
});
questionsRouter.patch(
  "/:id/visibility",
  validateBody(z11.object({ visibility: z11.enum(["private", "public"]) }).strict()),
  async (req, res) => {
    const r = await questions().updateOne(
      { _id: oid(String(req.params.id)), createdBy: req.user.id, archivedAt: null },
      { $set: { visibility: req.body.visibility, ...req.body.visibility === "private" ? { verified: false } : {}, updatedAt: /* @__PURE__ */ new Date() } }
    );
    if (!r.matchedCount) throw AppError.notFound("\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    ok(res, { visibility: req.body.visibility });
  }
);
var adminQuestionsRouter = Router7();
adminQuestionsRouter.use(requireAuth, requireRole("admin"));
adminQuestionsRouter.patch(
  "/:id/verify",
  validateBody(z11.object({ verified: z11.boolean() }).strict()),
  async (req, res) => {
    const r = await questions().updateOne(
      { _id: oid(String(req.params.id)), visibility: "public", archivedAt: null },
      { $set: { verified: req.body.verified, updatedAt: /* @__PURE__ */ new Date() } }
    );
    if (!r.matchedCount) throw AppError.notFound("\u09AA\u09BE\u09AC\u09B2\u09BF\u0995 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    ok(res, { verified: req.body.verified });
  }
);

// src/modules/batches/batches.routes.ts
import { randomInt } from "node:crypto";
import { Router as Router8 } from "express";
import { MongoServerError as MongoServerError3, ObjectId as ObjectId5 } from "mongodb";
import { z as z12 } from "zod";
var ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var genCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
var oid2 = (v) => {
  if (!ObjectId5.isValid(v)) throw AppError.notFound("\u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  return new ObjectId5(v);
};
var dto = (b, memberCount) => ({
  id: b._id.toString(),
  name: b.name,
  description: b.description ?? null,
  joinCode: b.joinCode,
  joinEnabled: b.joinEnabled,
  createdAt: b.createdAt,
  ...memberCount !== void 0 ? { memberCount } : {}
});
async function insertWithUniqueCode(base2) {
  for (let i = 0; i < 6; i++) {
    try {
      const doc = { ...base2, joinCode: genCode() };
      const r = await batches().insertOne(doc);
      return { ...doc, _id: r.insertedId };
    } catch (e) {
      if (!(e instanceof MongoServerError3 && e.code === 11e3)) throw e;
    }
  }
  throw new AppError(500, "INTERNAL", "\u0995\u09CB\u09A1 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF, \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8");
}
var batchesRouter = Router8();
batchesRouter.use(requireAuth, requireRole("teacher"));
batchesRouter.post(
  "/",
  validateBody(z12.object({ name: z12.string().trim().min(2).max(80), description: z12.string().trim().max(300).optional() }).strict()),
  async (req, res) => {
    const now = /* @__PURE__ */ new Date();
    const b = await insertWithUniqueCode({
      teacherId: req.user.id,
      name: req.body.name,
      description: req.body.description,
      joinEnabled: true,
      archivedAt: null,
      createdAt: now,
      updatedAt: now
    });
    created(res, dto(b, 0));
  }
);
batchesRouter.get("/", async (req, res) => {
  const items = await batches().find({ teacherId: req.user.id, archivedAt: null }).sort({ createdAt: -1 }).toArray();
  const counts = await batchMembers().aggregate([
    { $match: { batchId: { $in: items.map((b) => b._id) }, status: "active" } },
    { $group: { _id: "$batchId", n: { $sum: 1 } } }
  ]).toArray();
  const m = new Map(counts.map((c) => [c._id.toString(), c.n]));
  ok(res, items.map((b) => dto(b, m.get(b._id.toString()) ?? 0)));
});
batchesRouter.patch(
  "/:id",
  validateBody(
    z12.object({
      name: z12.string().trim().min(2).max(80),
      description: z12.string().trim().max(300),
      joinEnabled: z12.boolean()
    }).partial().strict()
  ),
  async (req, res) => {
    const r = await batches().updateOne(
      { _id: oid2(String(req.params.id)), teacherId: req.user.id, archivedAt: null },
      { $set: { ...req.body, updatedAt: /* @__PURE__ */ new Date() } }
    );
    if (!r.matchedCount) throw AppError.notFound("\u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    ok(res, { updated: true });
  }
);
batchesRouter.post("/:id/regenerate-code", async (req, res) => {
  const _id = oid2(String(req.params.id));
  for (let i = 0; i < 6; i++) {
    try {
      const code = genCode();
      const r = await batches().updateOne(
        { _id, teacherId: req.user.id, archivedAt: null },
        { $set: { joinCode: code, updatedAt: /* @__PURE__ */ new Date() } }
      );
      if (!r.matchedCount) throw AppError.notFound("\u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
      return ok(res, { joinCode: code });
    } catch (e) {
      if (!(e instanceof MongoServerError3 && e.code === 11e3)) throw e;
    }
  }
  throw new AppError(500, "INTERNAL", "\u0995\u09CB\u09A1 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
});
batchesRouter.delete("/:id", async (req, res) => {
  const r = await batches().updateOne(
    { _id: oid2(String(req.params.id)), teacherId: req.user.id, archivedAt: null },
    { $set: { archivedAt: /* @__PURE__ */ new Date(), joinEnabled: false, updatedAt: /* @__PURE__ */ new Date() } }
  );
  if (!r.matchedCount) throw AppError.notFound("\u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  ok(res, { archived: true });
});
batchesRouter.get("/:id/members", async (req, res) => {
  const _id = oid2(String(req.params.id));
  const b = await batches().findOne({ _id, teacherId: req.user.id, archivedAt: null });
  if (!b) throw AppError.notFound("\u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const ms = await batchMembers().find({ batchId: _id, status: "active" }).sort({ joinedAt: -1 }).toArray();
  const us = await users().find({ _id: { $in: ms.map((m) => new ObjectId5(m.studentId)) } }).toArray();
  const byId = new Map(us.map((u) => [u._id.toString(), u]));
  ok(
    res,
    ms.map((m) => ({
      studentId: m.studentId,
      name: byId.get(m.studentId)?.name ?? "\u2014",
      email: byId.get(m.studentId)?.email ?? "\u2014",
      institution: byId.get(m.studentId)?.institution ?? null,
      joinedAt: m.joinedAt
    }))
  );
});
batchesRouter.delete("/:id/members/:studentId", async (req, res) => {
  const _id = oid2(String(req.params.id));
  const b = await batches().findOne({ _id, teacherId: req.user.id });
  if (!b) throw AppError.notFound("\u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  await batchMembers().updateOne(
    { batchId: _id, studentId: String(req.params.studentId) },
    { $set: { status: "removed" } }
  );
  ok(res, { removed: true });
});
var studentBatchesRouter = Router8();
studentBatchesRouter.use(requireAuth, requireRole("student"));
studentBatchesRouter.post(
  "/join",
  validateBody(z12.object({ joinCode: z12.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,10}$/, "\u0995\u09CB\u09A1 \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC") }).strict()),
  async (req, res) => {
    const b = await batches().findOne({ joinCode: req.body.joinCode, archivedAt: null });
    if (!b || !b.joinEnabled) throw AppError.rule("BATCH_NOT_FOUND", "\u098F\u0987 \u0995\u09CB\u09A1\u09C7 \u0995\u09CB\u09A8\u09CB \u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    await batchMembers().updateOne(
      { batchId: b._id, studentId: req.user.id },
      { $set: { status: "active" }, $setOnInsert: { joinedAt: /* @__PURE__ */ new Date() } },
      { upsert: true }
    );
    ok(res, { id: b._id.toString(), name: b.name });
  }
);
studentBatchesRouter.get("/", async (req, res) => {
  const ms = await batchMembers().find({ studentId: req.user.id, status: "active" }).toArray();
  const bs = await batches().find({ _id: { $in: ms.map((m) => m.batchId) }, archivedAt: null }).toArray();
  ok(res, bs.map((b) => ({ id: b._id.toString(), name: b.name, description: b.description ?? null })));
});
studentBatchesRouter.delete("/:batchId", async (req, res) => {
  await batchMembers().updateOne(
    { batchId: oid2(String(req.params.batchId)), studentId: req.user.id },
    { $set: { status: "removed" } }
  );
  ok(res, { left: true });
});

// src/modules/exams/exams.routes.ts
import { createHmac } from "node:crypto";
import { Router as Router9 } from "express";
import { ObjectId as ObjectId6 } from "mongodb";
import { z as z13 } from "zod";
var examsRouter = Router9();
examsRouter.use(requireAuth, requireRole("teacher"));
var hashCode = (code) => createHmac("sha256", env.BETTER_AUTH_SECRET).update(`exam-code:${code.trim().toUpperCase()}`).digest("hex");
var oid3 = (v) => {
  if (!ObjectId6.isValid(v)) throw AppError.notFound("\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  return new ObjectId6(v);
};
var accessSchema = z13.discriminatedUnion("type", [
  z13.object({ type: z13.literal("public") }),
  z13.object({ type: z13.literal("batch"), batchIds: z13.array(z13.string()).min(1, "\u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u098F\u0995\u099F\u09BF \u09AC\u09CD\u09AF\u09BE\u099A \u09AC\u09C7\u099B\u09C7 \u09A8\u09BF\u09A8").max(20) }),
  z13.object({ type: z13.literal("code"), code: z13.string().trim().min(4, "\u0995\u09CB\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EA \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0").max(20) })
]);
var examFields = {
  title: z13.string().trim().min(3).max(120),
  subjectSlug: z13.string().trim().regex(/^[a-z0-9-]{2,40}$/),
  instructions: z13.string().trim().max(2e3).optional(),
  durationMin: z13.number().int().min(1).max(300),
  startAt: z13.coerce.date().optional(),
  endAt: z13.coerce.date().optional(),
  marksPerQuestion: z13.number().positive().max(100).default(1),
  negativeMarking: z13.number().min(0).max(100).default(0),
  shuffleQuestions: z13.boolean().default(true),
  shuffleOptions: z13.boolean().default(true),
  maxAttempts: z13.number().int().min(1).max(10).default(1),
  resultVisibility: z13.enum(["instant", "after_window", "manual"]).default("instant"),
  showExplanations: z13.boolean().default(true),
  access: accessSchema.default({ type: "public" })
};
var createSchema = z13.object(examFields).strict();
var updateSchema = z13.object(examFields).partial().strict();
function dto2(e, extra = {}) {
  return {
    id: e._id.toString(),
    title: e.title,
    subjectSlug: e.subjectSlug,
    instructions: e.instructions ?? null,
    status: e.status,
    startAt: e.startAt ?? null,
    endAt: e.endAt ?? null,
    durationMin: e.durationMin,
    marksPerQuestion: e.marksPerQuestion,
    negativeMarking: e.negativeMarking,
    shuffleQuestions: e.shuffleQuestions,
    shuffleOptions: e.shuffleOptions,
    maxAttempts: e.maxAttempts,
    resultVisibility: e.resultVisibility,
    showExplanations: e.showExplanations,
    resultsReleased: e.resultsReleased,
    access: {
      type: e.access.type,
      batchIds: e.access.batchIds?.map((b) => b.toString()) ?? [],
      codeHint: e.access.codeHint ?? null
    },
    questionCount: e.questionCount ?? e.questionIds.length,
    totalMarks: e.totalMarks ?? e.questionIds.length * e.marksPerQuestion,
    publishedAt: e.publishedAt ?? null,
    createdAt: e.createdAt,
    ...extra
  };
}
async function normalizeAccess(examId, access, teacherId) {
  if (access.type === "public") return { type: "public" };
  if (access.type === "code") {
    const code = access.code.trim().toUpperCase();
    return { type: "code", codeHash: hashCode(code), codeHint: `\u2022\u2022${code.slice(-2)}` };
  }
  const ids = access.batchIds.map((b) => {
    if (!ObjectId6.isValid(b)) throw AppError.validation([{ path: "access.batchIds", message: "\u09AC\u09CD\u09AF\u09BE\u099A \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC" }]);
    return new ObjectId6(b);
  });
  const own = await batches().countDocuments({ _id: { $in: ids }, teacherId, archivedAt: null });
  if (own !== ids.length) throw AppError.validation([{ path: "access.batchIds", message: "\u09B6\u09C1\u09A7\u09C1 \u09A8\u09BF\u099C\u09C7\u09B0 \u09AC\u09CD\u09AF\u09BE\u099A \u09AC\u09C7\u099B\u09C7 \u09A8\u09C7\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AC\u09C7" }]);
  return { type: "batch", batchIds: ids };
}
async function ownExam(id, teacherId) {
  const e = await exams().findOne({ _id: oid3(id), createdBy: teacherId, archivedAt: null });
  if (!e) throw AppError.notFound("\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  return e;
}
function validateWindow(startAt, endAt, durationMin) {
  if (startAt && endAt) {
    if (startAt >= endAt) throw AppError.validation([{ path: "endAt", message: "\u09B6\u09C7\u09B7\u09C7\u09B0 \u09B8\u09AE\u09AF\u09BC \u09B6\u09C1\u09B0\u09C1\u09B0 \u09AA\u09B0\u09C7 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7" }]);
    if (durationMin && durationMin * 6e4 > endAt.getTime() - startAt.getTime()) {
      throw AppError.validation([{ path: "durationMin", message: "\u09B8\u09AE\u09AF\u09BC\u0995\u09BE\u09B2 \u0989\u0987\u09A8\u09CD\u09A1\u09CB\u09B0 \u099A\u09C7\u09AF\u09BC\u09C7 \u09AC\u09C7\u09B6\u09BF \u09B9\u09A4\u09C7 \u09AA\u09BE\u09B0\u09C7 \u09A8\u09BE" }]);
    }
  }
}
examsRouter.post("/", validateBody(createSchema), async (req, res) => {
  const b = req.body;
  validateWindow(b.startAt, b.endAt, b.durationMin);
  const _id = new ObjectId6();
  const now = /* @__PURE__ */ new Date();
  const access = await normalizeAccess(_id, b.access, req.user.id);
  const doc = {
    _id,
    title: b.title,
    subjectSlug: b.subjectSlug,
    instructions: b.instructions,
    createdBy: req.user.id,
    status: "draft",
    startAt: b.startAt,
    endAt: b.endAt,
    durationMin: b.durationMin,
    marksPerQuestion: b.marksPerQuestion,
    negativeMarking: b.negativeMarking,
    shuffleQuestions: b.shuffleQuestions,
    shuffleOptions: b.shuffleOptions,
    maxAttempts: b.maxAttempts,
    resultVisibility: b.resultVisibility,
    showExplanations: b.showExplanations,
    resultsReleased: false,
    access,
    questionIds: [],
    archivedAt: null,
    createdAt: now,
    updatedAt: now
  };
  await exams().insertOne(doc);
  created(res, dto2(doc));
});
var listQuery2 = paginationSchema.extend({ status: z13.enum(["draft", "published", "closed"]).optional() });
examsRouter.get("/", async (req, res) => {
  const q2 = parse(listQuery2, req.query);
  const filter = { createdBy: req.user.id, archivedAt: null };
  if (q2.status) filter.status = q2.status;
  const [items, total] = await Promise.all([
    exams().find(filter).sort({ createdAt: -1 }).skip(skipOf(q2)).limit(q2.limit).toArray(),
    exams().countDocuments(filter)
  ]);
  const counts = await attempts().aggregate([
    { $match: { examId: { $in: items.map((e) => e._id) } } },
    { $group: { _id: "$examId", n: { $sum: 1 } } }
  ]).toArray();
  const m = new Map(counts.map((c) => [c._id.toString(), c.n]));
  ok(res, items.map((e) => dto2(e, { attemptCount: m.get(e._id.toString()) ?? 0 })), {
    page: q2.page,
    limit: q2.limit,
    total
  });
});
examsRouter.get("/:id", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  const ids = e.status === "draft" ? e.questionIds : (e.items ?? []).map((i) => i.questionId);
  const qs = await questions().find({ _id: { $in: ids } }).toArray();
  const byId = new Map(qs.map((x) => [x._id.toString(), x]));
  const questionList = (e.status === "draft" ? ids : ids).map((id) => {
    const snap = e.items?.find((i) => i.questionId.equals(id));
    const src = byId.get(id.toString());
    if (snap) return { id: id.toString(), text: snap.text, difficulty: snap.difficulty, chapterId: snap.chapterId, correctKey: snap.correctKey };
    if (src) return { id: id.toString(), text: src.text, difficulty: src.difficulty, chapterId: src.chapterId, correctKey: src.correctKey };
    return null;
  }).filter(Boolean);
  ok(res, dto2(e, { questions: questionList }));
});
examsRouter.patch("/:id", validateBody(updateSchema), async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  const b = req.body;
  if (e.status !== "draft") {
    const keys = Object.keys(b);
    if (e.status === "closed" || keys.some((k) => k !== "endAt")) {
      throw AppError.rule("EXAM_LOCKED", "\u09AA\u09CD\u09B0\u0995\u09BE\u09B6\u09C7\u09B0 \u09AA\u09B0 \u09B6\u09C1\u09A7\u09C1 \u09B6\u09C7\u09B7\u09C7\u09B0 \u09B8\u09AE\u09AF\u09BC \u09AC\u09BE\u09A1\u09BC\u09BE\u09A8\u09CB \u09AF\u09BE\u09AF\u09BC");
    }
    if (!b.endAt || !e.endAt || b.endAt <= e.endAt) {
      throw AppError.rule("EXAM_LOCKED", "\u09B6\u09C7\u09B7\u09C7\u09B0 \u09B8\u09AE\u09AF\u09BC \u0986\u0997\u09C7\u09B0 \u099A\u09C7\u09AF\u09BC\u09C7 \u09AA\u09B0\u09C7 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7");
    }
    await exams().updateOne({ _id: e._id }, { $set: { endAt: b.endAt, updatedAt: /* @__PURE__ */ new Date() } });
    return ok(res, { updated: true });
  }
  validateWindow(b.startAt ?? e.startAt, b.endAt ?? e.endAt, b.durationMin ?? e.durationMin);
  const { access, ...rest } = b;
  const $set = { ...rest, updatedAt: /* @__PURE__ */ new Date() };
  if (access) $set.access = await normalizeAccess(e._id, access, req.user.id);
  await exams().updateOne({ _id: e._id }, { $set });
  ok(res, { updated: true });
});
examsRouter.delete("/:id", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  if (e.status === "draft" && !await attempts().countDocuments({ examId: e._id })) {
    await exams().deleteOne({ _id: e._id });
  } else {
    await exams().updateOne({ _id: e._id }, { $set: { archivedAt: /* @__PURE__ */ new Date(), updatedAt: /* @__PURE__ */ new Date() } });
  }
  ok(res, { deleted: true });
});
async function usableQuestions(ids, teacherId, subjectSlug) {
  const found = await questions().find({
    _id: { $in: ids },
    archivedAt: null,
    reviewStatus: "approved",
    subjectSlug,
    $or: [{ createdBy: teacherId }, { visibility: "public" }]
  }).toArray();
  return found;
}
examsRouter.put(
  "/:id/questions",
  validateBody(z13.object({ questionIds: z13.array(z13.string()).max(200) }).strict()),
  async (req, res) => {
    const e = await ownExam(String(req.params.id), req.user.id);
    if (e.status !== "draft") throw AppError.rule("EXAM_LOCKED", "\u09AA\u09CD\u09B0\u0995\u09BE\u09B6\u09C7\u09B0 \u09AA\u09B0 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AC\u09A6\u09B2\u09BE\u09A8\u09CB \u09AF\u09BE\u09AF\u09BC \u09A8\u09BE");
    const ids = [...new Set(req.body.questionIds)].map((x) => {
      if (!ObjectId6.isValid(x)) throw AppError.validation([{ path: "questionIds", message: "\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u0986\u0987\u09A1\u09BF \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC" }]);
      return new ObjectId6(x);
    });
    const found = await usableQuestions(ids, req.user.id, e.subjectSlug);
    if (found.length !== ids.length) {
      throw AppError.validation([{ path: "questionIds", message: "\u0995\u09BF\u099B\u09C1 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u09AF\u09CB\u0997\u09CD\u09AF \u09A8\u09AF\u09BC (\u09AC\u09BF\u09B7\u09AF\u09BC \u09AE\u09C7\u09B2\u09C7 \u09A8\u09BE, \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09A8\u09AF\u09BC, \u09AC\u09BE \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09AF\u09BC)" }]);
    }
    await exams().updateOne({ _id: e._id }, { $set: { questionIds: ids, updatedAt: /* @__PURE__ */ new Date() } });
    ok(res, { count: ids.length });
  }
);
var autoSchema = z13.object({
  subjectSlug: z13.string().trim().regex(/^[a-z0-9-]{2,40}$/),
  chapters: z13.array(z13.object({ chapterId: z13.string(), count: z13.number().int().min(1).max(100) })).min(1).max(30),
  difficultyMix: z13.object({ easy: z13.number().min(0), medium: z13.number().min(0), hard: z13.number().min(0) }).optional(),
  sources: z13.array(z13.enum(["mine", "public_verified"])).min(1).default(["mine", "public_verified"]),
  excludeIds: z13.array(z13.string()).max(500).default([])
}).strict();
function splitByMix(count, mix) {
  const total = mix.easy + mix.medium + mix.hard;
  const keys = ["easy", "medium", "hard"];
  if (total <= 0) return { easy: 0, medium: count, hard: 0 };
  const raw = keys.map((k) => ({ k, v: mix[k] / total * count }));
  const out = Object.fromEntries(raw.map((r) => [r.k, Math.floor(r.v)]));
  let rem = count - keys.reduce((s, k) => s + out[k], 0);
  for (const r of [...raw].sort((a, b) => b.v - Math.floor(b.v) - (a.v - Math.floor(a.v)))) {
    if (rem <= 0) break;
    out[r.k]++;
    rem--;
  }
  return out;
}
examsRouter.post("/auto-select", validateBody(autoSchema), async (req, res) => {
  const b = req.body;
  const exclude = b.excludeIds.filter(ObjectId6.isValid).map((x) => new ObjectId6(x));
  const sourceOr = [];
  if (b.sources.includes("mine")) sourceOr.push({ createdBy: req.user.id });
  if (b.sources.includes("public_verified")) sourceOr.push({ visibility: "public", verified: true });
  const picked = [];
  const shortfall = [];
  for (const ch of b.chapters) {
    if (!await chapterExists(b.subjectSlug, ch.chapterId)) {
      throw AppError.validation([{ path: "chapters", message: `\u0985\u09A7\u09CD\u09AF\u09BE\u09AF\u09BC ${ch.chapterId} \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC` }]);
    }
    const pool = await questions().find(
      {
        subjectSlug: b.subjectSlug,
        chapterId: ch.chapterId,
        archivedAt: null,
        reviewStatus: "approved",
        _id: { $nin: [...exclude, ...picked] },
        $or: sourceOr
      },
      { projection: { _id: 1, difficulty: 1 } }
    ).limit(3e3).toArray();
    const by = {
      easy: shuffle(pool.filter((p) => p.difficulty === "easy").map((p) => p._id)),
      medium: shuffle(pool.filter((p) => p.difficulty === "medium").map((p) => p._id)),
      hard: shuffle(pool.filter((p) => p.difficulty === "hard").map((p) => p._id))
    };
    const want = b.difficultyMix ? splitByMix(ch.count, b.difficultyMix) : null;
    const chosen = [];
    if (want) {
      for (const k of ["easy", "medium", "hard"]) chosen.push(...by[k].splice(0, want[k]));
    }
    const rest = shuffle([...by.easy, ...by.medium, ...by.hard]);
    chosen.push(...rest.slice(0, Math.max(0, ch.count - chosen.length)));
    picked.push(...chosen);
    if (chosen.length < ch.count) shortfall.push({ chapterId: ch.chapterId, requested: ch.count, found: chosen.length });
  }
  ok(res, { questionIds: picked.map((p) => p.toString()), shortfall });
});
examsRouter.post("/:id/publish", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  if (e.status !== "draft") throw AppError.rule("EXAM_LOCKED", "\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7 \u09AA\u09CD\u09B0\u0995\u09BE\u09B6\u09BF\u09A4");
  const problems = [];
  if (!e.questionIds.length) problems.push("\u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09E7\u099F\u09BF \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AF\u09CB\u0997 \u0995\u09B0\u09C1\u09A8");
  if (!e.startAt || !e.endAt) problems.push("\u09B6\u09C1\u09B0\u09C1 \u0993 \u09B6\u09C7\u09B7\u09C7\u09B0 \u09B8\u09AE\u09AF\u09BC \u09A6\u09BF\u09A8");
  else {
    if (e.endAt <= /* @__PURE__ */ new Date()) problems.push("\u09B6\u09C7\u09B7\u09C7\u09B0 \u09B8\u09AE\u09AF\u09BC \u09AD\u09AC\u09BF\u09B7\u09CD\u09AF\u09A4\u09C7 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7");
    if (e.durationMin * 6e4 > e.endAt.getTime() - e.startAt.getTime()) problems.push("\u09B8\u09AE\u09AF\u09BC\u0995\u09BE\u09B2 \u0989\u0987\u09A8\u09CD\u09A1\u09CB\u09B0 \u099A\u09C7\u09AF\u09BC\u09C7 \u09AC\u09C7\u09B6\u09BF");
  }
  if (e.access.type === "batch" && !e.access.batchIds?.length) problems.push("\u09AC\u09CD\u09AF\u09BE\u099A \u09AC\u09C7\u099B\u09C7 \u09A8\u09BF\u09A8");
  if (e.access.type === "code" && !e.access.codeHash) problems.push("\u0985\u09CD\u09AF\u09BE\u0995\u09CD\u09B8\u09C7\u09B8 \u0995\u09CB\u09A1 \u09A6\u09BF\u09A8");
  const found = e.questionIds.length ? await usableQuestions(e.questionIds, req.user.id, e.subjectSlug) : [];
  if (e.questionIds.length && found.length !== e.questionIds.length) problems.push("\u0995\u09BF\u099B\u09C1 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u0986\u09B0 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u09AF\u09CB\u0997\u09CD\u09AF \u09A8\u09AF\u09BC");
  if (problems.length) throw AppError.rule("PUBLISH_VALIDATION", "\u09AA\u09CD\u09B0\u0995\u09BE\u09B6\u09C7\u09B0 \u0986\u0997\u09C7 \u09A0\u09BF\u0995 \u0995\u09B0\u09C1\u09A8", problems);
  const byId = new Map(found.map((q2) => [q2._id.toString(), q2]));
  const items = e.questionIds.map((id, i) => {
    const q2 = byId.get(id.toString());
    return {
      questionId: q2._id,
      order: i + 1,
      text: q2.text,
      imageUrl: q2.imageUrl,
      options: q2.options,
      correctKey: q2.correctKey,
      explanation: q2.explanation,
      chapterId: q2.chapterId,
      difficulty: q2.difficulty,
      subjectSlug: q2.subjectSlug,
      topic: q2.topic?.trim() || null,
      tags: q2.tags ?? []
    };
  });
  const r = await exams().updateOne(
    { _id: e._id, status: "draft" },
    {
      $set: {
        status: "published",
        items,
        questionCount: items.length,
        totalMarks: items.length * e.marksPerQuestion,
        publishedAt: /* @__PURE__ */ new Date(),
        updatedAt: /* @__PURE__ */ new Date()
      }
    }
  );
  if (!r.matchedCount) throw AppError.rule("EXAM_LOCKED", "\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7 \u09AA\u09CD\u09B0\u0995\u09BE\u09B6\u09BF\u09A4");
  await questions().updateMany({ _id: { $in: e.questionIds } }, { $inc: { usageCount: 1 } });
  await logAudit({ actorId: req.user.id, action: "exam.published", targetType: "exam", targetId: e._id.toString() });
  ok(res, { published: true, questionCount: items.length });
});
examsRouter.post("/:id/close", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  if (e.status !== "published") throw AppError.rule("EXAM_LOCKED", "\u09B6\u09C1\u09A7\u09C1 \u09AA\u09CD\u09B0\u0995\u09BE\u09B6\u09BF\u09A4 \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC");
  await exams().updateOne({ _id: e._id }, { $set: { status: "closed", updatedAt: /* @__PURE__ */ new Date() } });
  const running = await attempts().find({ examId: e._id, status: "in_progress" }).toArray();
  for (const a of running) await finalizeAttempt(a, e, "auto");
  ok(res, { closed: true, finalized: running.length });
});
examsRouter.post("/:id/release-results", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  await exams().updateOne({ _id: e._id }, { $set: { resultsReleased: true, updatedAt: /* @__PURE__ */ new Date() } });
  const fresh = await exams().findOne({ _id: e._id });
  if (fresh) await applyPendingForExam(fresh).catch(() => 0);
  await logAudit({ actorId: req.user.id, action: "results.released", targetType: "exam", targetId: e._id.toString() });
  ok(res, { released: true });
});
async function bestAttempts(e) {
  await finalizeExpiredForExam(e);
  const all = await attempts().find({ examId: e._id, status: { $in: ["submitted", "auto_submitted"] } }).sort({ "result.score": -1, submittedAt: 1 }).toArray();
  const best = /* @__PURE__ */ new Map();
  for (const a of all) if (!best.has(a.studentId)) best.set(a.studentId, a);
  const rows = [...best.values()].sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0));
  const us = await users().find({ _id: { $in: rows.map((r) => new ObjectId6(r.studentId)) } }).toArray();
  const byId = new Map(us.map((u) => [u._id.toString(), u]));
  let lastScore = Number.NaN;
  let lastRank = 0;
  return rows.map((a, i) => {
    const score = a.result?.score ?? 0;
    const rank = score === lastScore ? lastRank : i + 1;
    lastScore = score;
    lastRank = rank;
    const u = byId.get(a.studentId);
    return {
      rank,
      attemptId: a._id.toString(),
      studentId: a.studentId,
      name: u?.name ?? "\u2014",
      email: u?.email ?? "\u2014",
      institution: u?.institution ?? "",
      status: a.status,
      score,
      totalMarks: a.result?.totalMarks ?? 0,
      percentage: a.result?.percentage ?? 0,
      correct: a.result?.correct ?? 0,
      wrong: a.result?.wrong ?? 0,
      skipped: a.result?.skipped ?? 0,
      submittedAt: a.submittedAt ?? null,
      flagCount: a.flags.filter((f) => f.type === "tab_hidden" || f.type === "copy_attempt").length
    };
  });
}
examsRouter.get("/:id/results", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  ok(res, await bestAttempts(e));
});
var csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
examsRouter.get("/:id/results.csv", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  const rows = await bestAttempts(e);
  const head = ["\u09B0\u200D\u09CD\u09AF\u09BE\u0982\u0995", "\u09A8\u09BE\u09AE", "\u0987\u09AE\u09C7\u0987\u09B2", "\u09AA\u09CD\u09B0\u09A4\u09BF\u09B7\u09CD\u09A0\u09BE\u09A8", "\u09A8\u09AE\u09CD\u09AC\u09B0", "\u09AE\u09CB\u099F", "\u09B6\u09A4\u09BE\u0982\u09B6", "\u09B8\u09A0\u09BF\u0995", "\u09AD\u09C1\u09B2", "\u09AC\u09BE\u09A6", "\u09B8\u09A8\u09CD\u09A6\u09C7\u09B9\u099C\u09A8\u0995 \u0998\u099F\u09A8\u09BE", "\u099C\u09AE\u09BE\u09B0 \u09B8\u09AE\u09AF\u09BC"];
  const lines = [head.join(",")].concat(
    rows.map(
      (r) => [r.rank, r.name, r.email, r.institution, r.score, r.totalMarks, r.percentage, r.correct, r.wrong, r.skipped, r.flagCount, r.submittedAt?.toISOString() ?? ""].map(csvCell).join(",")
    )
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="results-${e._id}.csv"`);
  res.send("\uFEFF" + lines.join("\n"));
});
examsRouter.get("/:id/analytics", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  const rows = await bestAttempts(e);
  const scores = rows.map((r) => r.percentage).sort((a, b) => a - b);
  const n = scores.length;
  const avg = n ? scores.reduce((s, x) => s + x, 0) / n : 0;
  const median = n ? n % 2 ? scores[(n - 1) / 2] : (scores[n / 2 - 1] + scores[n / 2]) / 2 : 0;
  const buckets = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i * 10 + 10, count: 0 }));
  for (const s of scores) buckets[Math.min(9, Math.floor(s / 10))].count++;
  const all = await attempts().find({ examId: e._id, status: { $in: ["submitted", "auto_submitted"] } }, { projection: { answers: 1 } }).toArray();
  const perQuestion = (e.items ?? []).map((it) => {
    let correct = 0;
    let wrong = 0;
    for (const a of all) {
      const k = a.answers[it.questionId.toString()]?.key;
      if (!k) continue;
      if (k === it.correctKey) correct++;
      else wrong++;
    }
    const answered = correct + wrong;
    return {
      questionId: it.questionId.toString(),
      order: it.order,
      text: it.text,
      correctKey: it.correctKey,
      correct,
      wrong,
      skipped: all.length - answered,
      correctRate: answered ? Math.round(correct / answered * 100) : 0
    };
  });
  const subj = await subjects().findOne({ slug: e.subjectSlug });
  ok(res, {
    participants: n,
    average: Math.round(avg * 100) / 100,
    median: Math.round(median * 100) / 100,
    highest: n ? scores[n - 1] : 0,
    lowest: n ? scores[0] : 0,
    distribution: buckets,
    perQuestion,
    chapterNames: Object.fromEntries((subj?.chapters ?? []).map((c) => [c.id, c.nameBn]))
  });
});
examsRouter.get("/:id/attempts/:attemptId", async (req, res) => {
  const e = await ownExam(String(req.params.id), req.user.id);
  const a = await attempts().findOne({ _id: oid3(String(req.params.attemptId)), examId: e._id });
  if (!a) throw AppError.notFound("Attempt \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  ok(res, {
    id: a._id.toString(),
    studentId: a.studentId,
    status: a.status,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt ?? null,
    result: a.result ?? null,
    flags: a.flags
  });
});

// src/modules/attempts/student.routes.ts
import { Router as Router10 } from "express";
import { ObjectId as ObjectId7 } from "mongodb";
import { z as z14 } from "zod";
var oid4 = (v, msg = "\u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF") => {
  if (!ObjectId7.isValid(v)) throw AppError.notFound(msg);
  return new ObjectId7(v);
};
var studentExamsRouter = Router10();
studentExamsRouter.use(requireAuth, requireRole("student"));
function examCard(e, mine, now) {
  const my = mine.filter((a) => a.examId.equals(e._id));
  const running = my.find((a) => a.status === "in_progress" && a.endsAt > now);
  const done = my.filter((a) => a.status !== "in_progress");
  let phase = "past";
  if (e.status === "published" && e.startAt && e.endAt) {
    phase = now < e.startAt ? "upcoming" : now < e.endAt ? "live" : "past";
  }
  return {
    id: e._id.toString(),
    title: e.title,
    subjectSlug: e.subjectSlug,
    phase,
    startAt: e.startAt ?? null,
    endAt: e.endAt ?? null,
    durationMin: e.durationMin,
    questionCount: e.questionCount ?? 0,
    totalMarks: e.totalMarks ?? 0,
    negativeMarking: e.negativeMarking,
    accessType: e.access.type,
    attemptsUsed: my.length,
    maxAttempts: e.maxAttempts,
    hasRunningAttempt: !!running,
    submittedCount: done.length,
    lastAttemptId: done.at(-1)?._id.toString() ?? running?._id.toString() ?? null
  };
}
async function accessibleFilter(studentId) {
  const ms = await batchMembers().find({ studentId, status: "active" }).toArray();
  const unlocked = await examUnlocks().find({ studentId }).toArray();
  return {
    archivedAt: null,
    status: { $in: ["published", "closed"] },
    $or: [
      { "access.type": "public" },
      { "access.type": "batch", "access.batchIds": { $in: ms.map((m) => m.batchId) } },
      { _id: { $in: unlocked.map((u) => u.examId) } }
    ]
  };
}
var listQuery3 = paginationSchema.extend({ tab: z14.enum(["upcoming", "live", "past"]).default("live") });
studentExamsRouter.get("/", async (req, res) => {
  const q2 = parse(listQuery3, req.query);
  const now = /* @__PURE__ */ new Date();
  const base2 = await accessibleFilter(req.user.id);
  const timeFilter = q2.tab === "upcoming" ? { status: "published", startAt: { $gt: now } } : q2.tab === "live" ? { status: "published", startAt: { $lte: now }, endAt: { $gt: now } } : { $or: [{ status: "closed" }, { endAt: { $lte: now } }] };
  const filter = { $and: [base2, timeFilter] };
  const sort = q2.tab === "past" ? { endAt: -1 } : { startAt: 1 };
  const [items, total] = await Promise.all([
    exams().find(filter, { projection: { items: 0 } }).sort(sort).skip(skipOf(q2)).limit(q2.limit).toArray(),
    exams().countDocuments(filter)
  ]);
  const mine = await attempts().find({ studentId: req.user.id, examId: { $in: items.map((e) => e._id) } }, { projection: { answers: 0, questionOrder: 0 } }).sort({ attemptNo: 1 }).toArray();
  ok(res, items.map((e) => examCard(e, mine, now)), { page: q2.page, limit: q2.limit, total });
});
studentExamsRouter.post(
  "/unlock",
  unlockLimiter,
  validateBody(z14.object({ code: z14.string().trim().min(4).max(20) }).strict()),
  async (req, res) => {
    const found = await exams().find({ "access.type": "code", "access.codeHash": hashCode(req.body.code), status: { $in: ["published", "closed"] }, archivedAt: null }, { projection: { items: 0 } }).toArray();
    if (!found.length) throw AppError.rule("EXAM_CODE_INVALID", "\u098F\u0987 \u0995\u09CB\u09A1\u09C7 \u0995\u09CB\u09A8\u09CB \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
    for (const e of found) {
      await examUnlocks().updateOne(
        { examId: e._id, studentId: req.user.id },
        { $setOnInsert: { at: /* @__PURE__ */ new Date() } },
        { upsert: true }
      );
    }
    ok(res, found.map((e) => ({ id: e._id.toString(), title: e.title })));
  }
);
studentExamsRouter.get("/:id", async (req, res) => {
  const e = await exams().findOne({ _id: oid4(String(req.params.id)), archivedAt: null, status: { $in: ["published", "closed"] } }, { projection: { items: 0 } });
  if (!e || !await hasExamAccess(e, req.user.id)) throw AppError.notFound("\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const now = /* @__PURE__ */ new Date();
  const mine = await attempts().find({ examId: e._id, studentId: req.user.id }, { projection: { answers: 0, questionOrder: 0 } }).sort({ attemptNo: 1 }).toArray();
  const subject = await subjects().findOne({ slug: e.subjectSlug });
  ok(res, {
    ...examCard(e, mine, now),
    instructions: e.instructions ?? null,
    subjectName: subject?.nameBn ?? e.subjectSlug,
    resultVisibility: e.resultVisibility,
    attempts: mine.map((a) => ({ id: a._id.toString(), attemptNo: a.attemptNo, status: a.status, submittedAt: a.submittedAt ?? null })),
    serverNow: now
  });
});
function attemptPayload(exam, a, now, resumed) {
  const byId = new Map((exam.items ?? []).map((i) => [i.questionId.toString(), i]));
  return {
    attemptId: a._id.toString(),
    resumed,
    serverNow: now,
    startedAt: a.startedAt,
    endsAt: a.endsAt,
    sessionId: a.sessionId,
    exam: {
      title: exam.title,
      instructions: exam.instructions ?? null,
      questionCount: a.questionOrder.length,
      marksPerQuestion: exam.marksPerQuestion,
      negativeMarking: exam.negativeMarking
    },
    // ⚠ কখনো correctKey / explanation নয়
    questions: a.questionOrder.map((o, idx) => {
      const it = byId.get(o.questionId.toString());
      const opts = new Map(it.options.map((x) => [x.key, x.text]));
      return {
        id: o.questionId.toString(),
        order: idx + 1,
        text: it.text,
        imageUrl: it.imageUrl ?? null,
        options: o.optionOrder.map((k) => ({ key: k, text: opts.get(k) ?? "" }))
      };
    }),
    answers: Object.fromEntries(
      Object.entries(a.answers).map(([qid, v]) => [qid, { key: v.key, marked: !!v.marked }])
    )
  };
}
studentExamsRouter.post("/:id/start", async (req, res) => {
  const e = await exams().findOne({ _id: oid4(String(req.params.id)), archivedAt: null });
  if (!e) throw AppError.notFound("\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const now = /* @__PURE__ */ new Date();
  const { attempt, resumed } = await startAttempt(e, req.user.id, now);
  ok(res, attemptPayload(e, attempt, now, resumed));
});
var attemptsRouter = Router10();
attemptsRouter.use(requireAuth, requireRole("student"));
async function loadOwn(id, studentId) {
  const a = await attempts().findOne({ _id: oid4(id, "Attempt \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF"), studentId });
  if (!a) throw AppError.notFound("Attempt \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const exam = await exams().findOne({ _id: a.examId });
  if (!exam) throw AppError.notFound("\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  return { a, exam };
}
var answersSchema = z14.object({
  sessionId: z14.string().min(1),
  answers: z14.array(
    z14.object({
      questionId: z14.string().regex(/^[a-f0-9]{24}$/),
      key: z14.enum(["A", "B", "C", "D"]).nullable(),
      marked: z14.boolean().optional(),
      // ঐচ্ছিক আচরণ-তথ্য (ক্লায়েন্ট ক্রমযোগ মান পাঠায়)
      timeMs: z14.number().int().min(0).max(36e6).optional(),
      visits: z14.number().int().min(0).max(1e3).optional(),
      changes: z14.number().int().min(0).max(1e3).optional()
    })
  ).min(1).max(50)
}).strict();
attemptsRouter.patch("/:id/answers", answersLimiter, validateBody(answersSchema), async (req, res) => {
  const now = /* @__PURE__ */ new Date();
  const r = await saveAnswers(oid4(String(req.params.id), "Attempt \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF"), req.user.id, req.body.sessionId, req.body.answers, now);
  ok(res, { saved: r.saved, serverNow: now, endsAt: r.endsAt });
});
var flagSchema = z14.object({
  type: z14.enum(["tab_hidden", "tab_visible", "copy_attempt"]),
  meta: z14.record(z14.string(), z14.unknown()).optional()
}).strict();
attemptsRouter.post("/:id/flags", validateBody(flagSchema), async (req, res) => {
  const r = await attempts().updateOne(
    { _id: oid4(String(req.params.id), "Attempt \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF"), studentId: req.user.id, status: "in_progress" },
    { $push: { flags: { $each: [{ type: req.body.type, at: /* @__PURE__ */ new Date(), meta: req.body.meta }], $slice: -200 } } }
  );
  ok(res, { logged: r.matchedCount > 0 });
});
attemptsRouter.get("/:id", async (req, res) => {
  const { a, exam } = await loadOwn(String(req.params.id), req.user.id);
  const fresh = await finalizeIfExpired(a, exam);
  ok(res, { id: fresh._id.toString(), status: fresh.status, endsAt: fresh.endsAt, serverNow: /* @__PURE__ */ new Date(), examId: exam._id.toString() });
});
function resultPayload(exam, a, rank) {
  const visible = isResultVisible(exam) && a.status !== "in_progress";
  return {
    attemptId: a._id.toString(),
    status: a.status,
    resultAvailable: visible,
    resultVisibility: exam.resultVisibility,
    result: visible && a.result ? { ...a.result, rank } : null
  };
}
var submitSchema = z14.object({ sessionId: z14.string().optional(), answers: answersSchema.shape.answers.optional() }).strict();
attemptsRouter.post("/:id/submit", validateBody(submitSchema), async (req, res) => {
  const { a, exam } = await loadOwn(String(req.params.id), req.user.id);
  const now = /* @__PURE__ */ new Date();
  let cur = a;
  if (cur.status === "in_progress") {
    if (req.body.sessionId && req.body.sessionId !== cur.sessionId) {
      throw new AppError(409, "SESSION_SUPERSEDED", "\u0985\u09A8\u09CD\u09AF \u09A1\u09BF\u09AD\u09BE\u0987\u09B8\u09C7 \u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u099A\u09BE\u09B2\u09C1 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7");
    }
    if (req.body.answers?.length && req.body.sessionId) {
      try {
        await saveAnswers(cur._id, req.user.id, req.body.sessionId, req.body.answers, now);
      } catch {
      }
      cur = await attempts().findOne({ _id: cur._id }) ?? cur;
    }
    cur = await finalizeAttempt(cur, exam, "manual", now);
  }
  const rank = cur.result && isResultVisible(exam) ? await rankOf(exam._id, cur.result.score) : null;
  ok(res, resultPayload(exam, cur, rank));
});
function availability(exam) {
  return {
    resultVisibility: exam.resultVisibility,
    availableAt: exam.resultVisibility === "after_window" ? exam.endAt ?? null : null
  };
}
var r22 = (n) => Math.round(n * 100) / 100;
attemptsRouter.get("/:id/result", async (req, res) => {
  const { a, exam } = await loadOwn(String(req.params.id), req.user.id);
  const cur = await finalizeIfExpired(a, exam);
  if (cur.status === "in_progress") throw AppError.rule("ATTEMPT_IN_PROGRESS", "\u09AA\u09B0\u09C0\u0995\u09CD\u09B7\u09BE \u098F\u0996\u09A8\u09CB \u099A\u09B2\u099B\u09C7");
  const base2 = { exam: { id: exam._id.toString(), title: exam.title, subjectSlug: exam.subjectSlug }, ...availability(exam) };
  if (!isResultVisible(exam)) {
    return ok(res, { ...base2, pending: true, status: cur.status, submittedAt: cur.submittedAt ?? null });
  }
  const rank = cur.result ? await rankOf(exam._id, cur.result.score) : null;
  const subject = await subjects().findOne({ slug: exam.subjectSlug });
  const names2 = new Map((subject?.chapters ?? []).map((c) => [c.id, c.nameBn]));
  const items = exam.items ?? [];
  const byId = new Map(items.map((i) => [i.questionId.toString(), i]));
  const myPct = cur.result?.percentage ?? 0;
  const best = await attempts().aggregate([
    { $match: { examId: exam._id, status: { $in: ["submitted", "auto_submitted"] } } },
    { $group: { _id: "$studentId", best: { $max: "$result.percentage" } } }
  ]).toArray();
  const n = best.length;
  const bests = best.map((b) => b.best);
  const stats = {
    participants: n,
    average: n ? r22(bests.reduce((s, x) => s + x, 0) / n) : 0,
    highest: n ? Math.max(...bests) : 0,
    percentile: n > 1 ? Math.round(bests.filter((b) => b < myPct).length / (n - 1) * 100) : null
  };
  const others = await attempts().find({ examId: exam._id, status: { $in: ["submitted", "auto_submitted"] } }, { projection: { answers: 1 } }).limit(2e3).toArray();
  const classRate = /* @__PURE__ */ new Map();
  for (const it of items) {
    let c = 0;
    let w = 0;
    for (const o of others) {
      const k = o.answers[it.questionId.toString()]?.key;
      if (!k) continue;
      if (k === it.correctKey) c++;
      else w++;
    }
    classRate.set(it.questionId.toString(), c + w >= 5 ? Math.round(c / (c + w) * 100) : null);
  }
  const mk = () => ({ correct: 0, wrong: 0, skipped: 0 });
  const diff = { easy: mk(), medium: mk(), hard: mk() };
  const topics = /* @__PURE__ */ new Map();
  let timeSum = 0;
  let timeN = 0;
  for (const it of items) {
    const ans = cur.answers[it.questionId.toString()];
    const o = !ans?.key ? "skipped" : ans.key === it.correctKey ? "correct" : "wrong";
    diff[it.difficulty][o]++;
    if (it.topic) {
      const t = topics.get(it.topic) ?? mk();
      t[o]++;
      topics.set(it.topic, t);
    }
    if (typeof ans?.timeMs === "number") {
      timeSum += ans.timeMs;
      timeN++;
    }
  }
  const durationSec = cur.submittedAt ? Math.max(0, Math.round((cur.submittedAt.getTime() - cur.startedAt.getTime()) / 1e3)) : null;
  ok(res, {
    ...base2,
    pending: false,
    submittedAt: cur.submittedAt ?? null,
    startedAt: cur.startedAt,
    durationSec,
    allowedSec: exam.durationMin * 60,
    avgTimePerQuestionMs: timeN ? Math.round(timeSum / timeN) : null,
    attemptNo: cur.attemptNo,
    status: cur.status,
    marksPerQuestion: exam.marksPerQuestion,
    negativeMarking: exam.negativeMarking,
    result: {
      ...cur.result,
      rank,
      byChapter: (cur.result?.byChapter ?? []).map((c) => ({ ...c, nameBn: names2.get(c.chapterId) ?? c.chapterId }))
    },
    stats,
    byDifficulty: diff,
    byTopic: [...topics.entries()].map(([topic, v]) => ({ topic, ...v })),
    review: cur.questionOrder.map((o, idx) => {
      const it = byId.get(o.questionId.toString());
      const opts = new Map(it.options.map((x) => [x.key, x.text]));
      const ans = cur.answers[o.questionId.toString()];
      return {
        questionId: o.questionId.toString(),
        order: idx + 1,
        text: it.text,
        imageUrl: it.imageUrl ?? null,
        options: o.optionOrder.map((k) => ({ key: k, text: opts.get(k) ?? "" })),
        yourKey: ans?.key ?? null,
        correctKey: it.correctKey,
        explanation: exam.showExplanations ? it.explanation ?? null : null,
        difficulty: it.difficulty,
        chapterId: it.chapterId,
        chapterName: names2.get(it.chapterId) ?? it.chapterId,
        topic: it.topic ?? null,
        timeMs: typeof ans?.timeMs === "number" ? ans.timeMs : null,
        classCorrectRate: classRate.get(o.questionId.toString()) ?? null,
        marked: !!ans?.marked
      };
    })
  });
});

// src/modules/teacher-students/teacher-students.routes.ts
import { Router as Router11 } from "express";
import { ObjectId as ObjectId8 } from "mongodb";
import { z as z15 } from "zod";
var teacherStudentsRouter = Router11();
teacherStudentsRouter.use(requireAuth, requireRole("teacher"));
var FINAL2 = ["submitted", "auto_submitted"];
var escapeRegex3 = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
async function scope(teacherId) {
  const [myBatches, myExams] = await Promise.all([
    batches().find({ teacherId, archivedAt: null }).toArray(),
    exams().find({ createdBy: teacherId, status: { $in: ["published", "closed"] } }, { projection: { items: 0 } }).toArray()
  ]);
  const members = myBatches.length ? await batchMembers().find({ batchId: { $in: myBatches.map((b) => b._id) }, status: "active" }).toArray() : [];
  return { myBatches, myExams, members, examIds: myExams.map((e) => e._id) };
}
async function assertMine(sc, studentId) {
  if (sc.members.some((m) => m.studentId === studentId)) return;
  if (sc.examIds.length && await attempts().findOne({ studentId, examId: { $in: sc.examIds } }, { projection: { _id: 1 } })) return;
  throw AppError.notFound("\u09B8\u09CD\u099F\u09C1\u09A1\u09C7\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
}
var listQuery4 = z15.object({
  q: z15.string().trim().max(80).optional(),
  batchId: z15.string().regex(/^[a-f0-9]{24}$/).optional(),
  sort: z15.enum(["name", "avg", "recent", "exams"]).default("recent"),
  page: z15.coerce.number().int().min(1).default(1),
  limit: z15.coerce.number().int().min(1).max(100).default(20)
});
teacherStudentsRouter.get("/", async (req, res) => {
  const q2 = parse(listQuery4, req.query);
  const sc = await scope(req.user.id);
  if (q2.batchId && !sc.myBatches.some((b) => b._id.toString() === q2.batchId)) throw AppError.notFound("\u09AC\u09CD\u09AF\u09BE\u099A \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const batchOf = /* @__PURE__ */ new Map();
  const batchName = new Map(sc.myBatches.map((b) => [b._id.toString(), b.name]));
  const inBatch = /* @__PURE__ */ new Set();
  for (const m of sc.members) {
    const arr = batchOf.get(m.studentId) ?? [];
    arr.push(batchName.get(m.batchId.toString()) ?? "");
    batchOf.set(m.studentId, arr);
    if (!q2.batchId || m.batchId.toString() === q2.batchId) inBatch.add(m.studentId);
  }
  const agg = sc.examIds.length ? await attempts().aggregate([
    { $match: { examId: { $in: sc.examIds }, status: { $in: [...FINAL2] } } },
    { $group: { _id: "$studentId", exams: { $addToSet: "$examId" }, attempts: { $sum: 1 }, avg: { $avg: "$result.percentage" }, last: { $max: "$submittedAt" } } }
  ]).toArray() : [];
  const stat = new Map(agg.map((a) => [a._id, a]));
  const ids = new Set(inBatch);
  if (!q2.batchId) for (const a of agg) ids.add(a._id);
  const filter = { _id: { $in: [...ids].filter((i) => ObjectId8.isValid(i)).map((i) => new ObjectId8(i)) } };
  if (q2.q) {
    const rx = new RegExp(escapeRegex3(q2.q), "i");
    filter.$or = [{ name: rx }, { email: rx }, { institution: rx }];
  }
  const us = await users().find(filter).toArray();
  const rows = us.map((u) => {
    const id = u._id.toString();
    const s = stat.get(id);
    return {
      id,
      name: u.name,
      email: u.email,
      institution: u.institution ?? null,
      classLevel: u.classLevel ?? null,
      group: u.group ?? null,
      status: u.status ?? "active",
      batches: [...new Set(batchOf.get(id) ?? [])],
      examsTaken: s?.exams.length ?? 0,
      attempts: s?.attempts ?? 0,
      averagePercentage: s ? r2(s.avg) : null,
      lastActiveAt: s?.last ?? null
    };
  });
  const cmp = {
    name: (a, b) => a.name.localeCompare(b.name, "bn"),
    avg: (a, b) => (b.averagePercentage ?? -1) - (a.averagePercentage ?? -1),
    exams: (a, b) => b.examsTaken - a.examsTaken,
    recent: (a, b) => (b.lastActiveAt?.getTime() ?? 0) - (a.lastActiveAt?.getTime() ?? 0)
  }[q2.sort];
  rows.sort(cmp);
  const total = rows.length;
  ok(res, rows.slice((q2.page - 1) * q2.limit, q2.page * q2.limit), { page: q2.page, limit: q2.limit, total });
});
teacherStudentsRouter.get("/:id", async (req, res) => {
  const sid = String(req.params.id);
  if (!ObjectId8.isValid(sid)) throw AppError.notFound("\u09B8\u09CD\u099F\u09C1\u09A1\u09C7\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const sc = await scope(req.user.id);
  await assertMine(sc, sid);
  const user = await users().findOne({ _id: new ObjectId8(sid) });
  if (!user) throw AppError.notFound("\u09B8\u09CD\u099F\u09C1\u09A1\u09C7\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  await ensureStudentAnalytics(sid).catch(() => 0);
  const examById = new Map(sc.myExams.map((e) => [e._id.toString(), e]));
  const mine = sc.examIds.length ? await attempts().find({ studentId: sid, examId: { $in: sc.examIds }, status: { $in: [...FINAL2, "in_progress"] } }, { projection: { answers: 0, questionOrder: 0 } }).sort({ startedAt: -1 }).toArray() : [];
  const classAvg = mine.length ? await attempts().aggregate([
    { $match: { examId: { $in: [...new Set(mine.map((a) => a.examId.toString()))].map((i) => new ObjectId8(i)) }, status: { $in: [...FINAL2] } } },
    { $group: { _id: "$examId", avg: { $avg: "$result.percentage" }, n: { $sum: 1 } } }
  ]).toArray() : [];
  const avgByExam = new Map(classAvg.map((c) => [c._id.toString(), c]));
  const records = mine.map((a) => {
    const e = examById.get(a.examId.toString());
    const ca = avgByExam.get(a.examId.toString());
    return {
      attemptId: a._id.toString(),
      examId: a.examId.toString(),
      examTitle: e?.title ?? "\u2014",
      subjectSlug: e?.subjectSlug ?? "",
      attemptNo: a.attemptNo,
      status: a.status,
      startedAt: a.startedAt,
      submittedAt: a.submittedAt ?? null,
      durationSec: a.submittedAt ? Math.max(0, Math.round((a.submittedAt.getTime() - a.startedAt.getTime()) / 1e3)) : null,
      allowedSec: e ? e.durationMin * 60 : null,
      result: a.result ?? null,
      classAverage: ca ? r2(ca.avg) : null,
      participants: ca?.n ?? null,
      tabSwitches: a.flags.filter((f) => f.type === "tab_hidden").length,
      copyAttempts: a.flags.filter((f) => f.type === "copy_attempt").length
    };
  });
  const facts = sc.examIds.length ? await responses().find({ studentId: sid, examId: { $in: sc.examIds } }).sort({ submittedAt: 1 }).limit(2e4).toArray() : [];
  const cells = /* @__PURE__ */ new Map();
  const byCell = group(facts, (f) => `${f.subjectSlug}\0${f.chapterId}\0${f.topic ?? ""}`);
  for (const list of byCell.values()) {
    let core = emptyStat();
    for (const att of group(list, (f) => f.attemptId.toString()).values()) core = foldAttempt(core, att, att[0].submittedAt);
    const f0 = list[0];
    cells.set(`${f0.subjectSlug}/${f0.chapterId}/${f0.topic ?? ""}`, { ...core, subjectSlug: f0.subjectSlug, chapterId: f0.chapterId, topic: f0.topic });
  }
  const nm = await names();
  const all = [...cells.values()];
  const subjectsOut = [...group(all, (c) => c.subjectSlug).entries()].map(([slug, list]) => ({
    subjectSlug: slug,
    nameBn: nm.subject.get(slug) ?? slug,
    ...view(mergeStats(list)),
    chapters: [...group(list, (c) => c.chapterId).entries()].map(([chapterId, cl]) => ({
      chapterId,
      nameBn: nm.chapter.get(`${slug}/${chapterId}`) ?? chapterId,
      ...view(mergeStats(cl)),
      topics: cl.filter((c) => c.topic).map((c) => ({ topic: c.topic, ...view(c) })).sort((a, b) => b.priority - a.priority)
    })).sort((a, b) => a.chapterId.localeCompare(b.chapterId))
  })).sort((a, b) => b.priority - a.priority);
  const weakChapters = subjectsOut.flatMap((s) => s.chapters.map((c) => ({ subjectName: s.nameBn, chapterName: c.nameBn, ...c, topics: void 0 }))).filter((c) => c.level === "weak" || c.level === "developing").sort((a, b) => b.priority - a.priority).slice(0, 6);
  const done = records.filter((r) => r.result);
  const pcts = done.map((r) => r.result.percentage);
  ok(res, {
    student: {
      id: sid,
      name: user.name,
      email: user.email,
      phone: user.phone ?? null,
      institution: user.institution ?? null,
      classLevel: user.classLevel ?? null,
      group: user.group ?? null,
      status: user.status ?? "active",
      joinedAt: user.createdAt,
      batches: sc.members.filter((m) => m.studentId === sid).map((m) => ({ id: m.batchId.toString(), name: sc.myBatches.find((b) => b._id.equals(m.batchId))?.name ?? "", joinedAt: m.joinedAt }))
    },
    summary: {
      examsTaken: new Set(done.map((r) => r.examId)).size,
      attempts: done.length,
      inProgress: records.filter((r) => r.status === "in_progress").length,
      averagePercentage: pcts.length ? r2(pcts.reduce((s, x) => s + x, 0) / pcts.length) : null,
      bestPercentage: pcts.length ? Math.max(...pcts) : null,
      lastPercentage: done[0]?.result?.percentage ?? null,
      overall: view(mergeStats(all))
    },
    trend: [...done].reverse().slice(-20).map((r) => ({ attemptId: r.attemptId, title: r.examTitle, at: r.submittedAt, percentage: r.result.percentage, classAverage: r.classAverage })),
    subjects: subjectsOut,
    weakChapters,
    records
  });
});
teacherStudentsRouter.get("/:id/attempts/:attemptId", async (req, res) => {
  const sid = String(req.params.id);
  const aid = String(req.params.attemptId);
  if (!ObjectId8.isValid(sid) || !ObjectId8.isValid(aid)) throw AppError.notFound();
  const sc = await scope(req.user.id);
  const a = await attempts().findOne({ _id: new ObjectId8(aid), studentId: sid });
  const exam = a ? sc.myExams.find((e) => e._id.equals(a.examId)) : void 0;
  if (!a || !exam) throw AppError.notFound("Attempt \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF");
  const full = await exams().findOne({ _id: exam._id });
  const items = new Map((full?.items ?? []).map((i) => [i.questionId.toString(), i]));
  const subject = await subjects().findOne({ slug: exam.subjectSlug });
  const chName = new Map((subject?.chapters ?? []).map((c) => [c.id, c.nameBn]));
  ok(res, {
    exam: { id: exam._id.toString(), title: exam.title },
    status: a.status,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt ?? null,
    result: a.result ?? null,
    flags: {
      tabHidden: a.flags.filter((f) => f.type === "tab_hidden").length,
      copyAttempts: a.flags.filter((f) => f.type === "copy_attempt").length,
      reconnects: a.flags.filter((f) => f.type === "reconnect").length
    },
    review: a.questionOrder.map((o, idx) => {
      const it = items.get(o.questionId.toString());
      const opts = new Map((it?.options ?? []).map((x) => [x.key, x.text]));
      const ans = a.answers[o.questionId.toString()];
      return {
        questionId: o.questionId.toString(),
        order: idx + 1,
        text: it?.text ?? "",
        options: o.optionOrder.map((k) => ({ key: k, text: opts.get(k) ?? "" })),
        yourKey: ans?.key ?? null,
        correctKey: it?.correctKey ?? null,
        explanation: it?.explanation ?? null,
        difficulty: it?.difficulty ?? "medium",
        chapterName: chName.get(it?.chapterId ?? "") ?? it?.chapterId ?? "",
        topic: it?.topic ?? null,
        timeMs: typeof ans?.timeMs === "number" ? ans.timeMs : null,
        changes: typeof ans?.changes === "number" ? ans.changes : null
      };
    })
  });
});

// src/modules/ai/ai.routes.ts
import Anthropic from "@anthropic-ai/sdk";
import { Router as Router12 } from "express";
import { z as z16 } from "zod";
var aiRouter = Router12();
aiRouter.use(requireAuth, requireRole("teacher"));
var KEYS2 = ["A", "B", "C", "D"];
var paramsSchema = z16.object({
  subjectSlug: z16.string().trim().regex(/^[a-z0-9-]{2,40}$/),
  chapterId: z16.string().trim().regex(/^ch-\d{2,3}$/),
  topic: z16.string().trim().max(120).optional(),
  difficulty: z16.enum(["easy", "medium", "hard"]).default("medium"),
  count: z16.number().int().min(1).max(10).default(5),
  notes: z16.string().trim().max(300).optional()
}).strict();
var outputSchema = z16.object({
  questions: z16.array(
    z16.object({
      text: z16.string().min(10).max(1500),
      options: z16.array(z16.string().min(1).max(300)).length(4),
      correctIndex: z16.number().int().min(0).max(3),
      explanation: z16.string().min(5).max(1200)
    })
  ).min(1)
});
var TOOL = {
  name: "save_questions",
  description: "\u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE MCQ \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u0997\u09C1\u09B2\u09CB \u099C\u09AE\u09BE \u09A6\u09BE\u0993",
  input_schema: {
    type: "object",
    properties: {
      questions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            text: { type: "string", description: "\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 (\u09AC\u09BE\u0982\u09B2\u09BE\u09AF\u09BC; \u09B8\u09C2\u09A4\u09CD\u09B0 \u09B9\u09B2\u09C7 $...$ LaTeX)" },
            options: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 4 },
            correctIndex: { type: "integer", minimum: 0, maximum: 3 },
            explanation: { type: "string", description: "\u09B8\u0982\u0995\u09CD\u09B7\u09BF\u09AA\u09CD\u09A4 \u09AC\u09CD\u09AF\u09BE\u0996\u09CD\u09AF\u09BE" }
          },
          required: ["text", "options", "correctIndex", "explanation"]
        }
      }
    },
    required: ["questions"]
  }
};
var SYSTEM = `\u09A4\u09C1\u09AE\u09BF \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u098F\u0987\u099A\u098F\u09B8\u09B8\u09BF \u09AA\u09BE\u09A0\u09CD\u09AF\u0995\u09CD\u09B0\u09AE\u09C7\u09B0 \u098F\u0995\u099C\u09A8 \u0985\u09AD\u09BF\u099C\u09CD\u099E \u09B6\u09BF\u0995\u09CD\u09B7\u0995\u0964 \u098F\u09A8\u09B8\u09BF\u099F\u09BF\u09AC\u09BF \u09AA\u09BE\u09A0\u09CD\u09AF\u09AC\u0987\u09AF\u09BC\u09C7\u09B0 \u09B8\u0999\u09CD\u0997\u09C7 \u09B8\u09BE\u09AE\u099E\u09CD\u099C\u09B8\u09CD\u09AF \u09B0\u09C7\u0996\u09C7 MCQ \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09CB\u0964
\u09A8\u09BF\u09AF\u09BC\u09AE:
- \u09AA\u09CD\u09B0\u09A4\u09BF\u099F\u09BF \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u09C7 \u09A0\u09BF\u0995 \u09EA\u099F\u09BF \u0985\u09AA\u09B6\u09A8, \u09A0\u09BF\u0995 \u09E7\u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u0989\u09A4\u09CD\u09A4\u09B0\u0964
- \u09AD\u09C1\u09B2 \u0985\u09AA\u09B6\u09A8\u0997\u09C1\u09B2\u09CB (distractor) \u09AF\u09C1\u0995\u09CD\u09A4\u09BF\u09B8\u0999\u09CD\u0997\u09A4 \u0995\u09BF\u09A8\u09CD\u09A4\u09C1 \u09B8\u09CD\u09AA\u09B7\u09CD\u099F\u09AD\u09BE\u09AC\u09C7 \u09AD\u09C1\u09B2 \u09B9\u09AC\u09C7\u0964
- "\u0989\u09AA\u09B0\u09C7\u09B0 \u09B8\u09AC\u0997\u09C1\u09B2\u09CB" / "\u0995\u09CB\u09A8\u09CB\u099F\u09BF\u0987 \u09A8\u09AF\u09BC" \u09A7\u09B0\u09A8\u09C7\u09B0 \u0985\u09AA\u09B6\u09A8 \u098F\u09A1\u09BC\u09BE\u0993\u0964
- \u09AD\u09BE\u09B7\u09BE \u09AC\u09BE\u0982\u09B2\u09BE; \u0997\u09A3\u09BF\u09A4/\u09AA\u09A6\u09BE\u09B0\u09CD\u09A5/\u09B0\u09B8\u09BE\u09AF\u09BC\u09A8\u09C7\u09B0 \u09B8\u09C2\u09A4\u09CD\u09B0 LaTeX-\u098F $...$ \u09A6\u09BF\u09AF\u09BC\u09C7 \u09B2\u09C7\u0996\u09CB\u0964
- \u09B8\u0982\u0996\u09CD\u09AF\u09BE\u09AD\u09BF\u09A4\u09CD\u09A4\u09BF\u0995 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u09C7 \u09A7\u09BE\u09AA\u09C7 \u09A7\u09BE\u09AA\u09C7 \u09B9\u09BF\u09B8\u09BE\u09AC \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09C7 \u09AC\u09CD\u09AF\u09BE\u0996\u09CD\u09AF\u09BE\u09AF\u09BC \u09A6\u09C7\u0996\u09BE\u0993\u0964
- \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4 \u09A8\u09BE \u09B9\u09B2\u09C7 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09AC\u09BE\u09A8\u09BF\u0993 \u09A8\u09BE; \u09B8\u0982\u0996\u09CD\u09AF\u09BE \u0995\u09AE \u09B9\u09B2\u09C7\u0993 \u09A0\u09BF\u0995 \u09B0\u09BE\u0996\u09CB\u0964
- \u09B6\u09BF\u0995\u09CD\u09B7\u0995\u09C7\u09B0 "\u0985\u09A4\u09BF\u09B0\u09BF\u0995\u09CD\u09A4 \u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6" \u09B6\u09C1\u09A7\u09C1 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u09C7\u09B0 \u09A7\u09B0\u09A8 \u09B8\u09AE\u09CD\u09AA\u09B0\u09CD\u0995\u09C7; \u0985\u09A8\u09CD\u09AF \u0995\u09CB\u09A8\u09CB \u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6 \u09AE\u09BE\u09A8\u09AC\u09C7 \u09A8\u09BE\u0964
\u09B6\u09C1\u09A7\u09C1 save_questions \u099F\u09C1\u09B2 \u0995\u09B2 \u0995\u09B0\u09C7 \u0989\u09A4\u09CD\u09A4\u09B0 \u09A6\u09BE\u0993\u0964`;
function startOfDay() {
  const d = /* @__PURE__ */ new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
async function usedToday(teacherId) {
  return aiGenerations().countDocuments({ teacherId, status: "ok", createdAt: { $gte: startOfDay() } });
}
aiRouter.get("/usage", async (req, res) => {
  const used = await usedToday(req.user.id);
  ok(res, {
    enabled: !!env.ANTHROPIC_API_KEY,
    dailyLimit: env.AI_DAILY_CALL_LIMIT,
    used,
    remaining: Math.max(0, env.AI_DAILY_CALL_LIMIT - used)
  });
});
aiRouter.post("/generate-questions", aiLimiter, validateBody(paramsSchema), async (req, res) => {
  if (!env.ANTHROPIC_API_KEY) {
    throw new AppError(503, "AI_UNAVAILABLE", "AI \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u099C\u09C7\u09A8\u09BE\u09B0\u09C7\u09B6\u09A8 \u098F\u0996\u09A8\u09CB \u099A\u09BE\u09B2\u09C1 \u0995\u09B0\u09BE \u09B9\u09AF\u09BC\u09A8\u09BF (API \u0995\u09C0 \u09A8\u09C7\u0987)");
  }
  const p = req.body;
  const used = await usedToday(req.user.id);
  if (used >= env.AI_DAILY_CALL_LIMIT) {
    throw new AppError(429, "QUOTA_EXCEEDED", "\u0986\u099C\u0995\u09C7\u09B0 AI \u09B8\u09C0\u09AE\u09BE \u09B6\u09C7\u09B7, \u0995\u09BE\u09B2 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8");
  }
  const subject = await subjects().findOne({ slug: p.subjectSlug, isActive: true });
  const chapter = subject?.chapters.find((c) => c.id === p.chapterId);
  if (!subject || !chapter) throw AppError.validation([{ path: "chapterId", message: "\u09AC\u09BF\u09B7\u09AF\u09BC/\u0985\u09A7\u09CD\u09AF\u09BE\u09AF\u09BC \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC" }]);
  const diffBn = { easy: "\u09B8\u09B9\u099C", medium: "\u09AE\u09BE\u099D\u09BE\u09B0\u09BF", hard: "\u0995\u09A0\u09BF\u09A8" }[p.difficulty];
  const userMsg = `\u09AC\u09BF\u09B7\u09AF\u09BC: ${subject.nameBn}
\u0985\u09A7\u09CD\u09AF\u09BE\u09AF\u09BC: ${chapter.nameBn}
` + (p.topic ? `\u099F\u09AA\u09BF\u0995: ${p.topic}
` : "") + `\u0995\u09A0\u09BF\u09A8\u09A4\u09BE: ${diffBn}
\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u09C7\u09B0 \u09B8\u0982\u0996\u09CD\u09AF\u09BE: ${p.count}
` + (p.notes ? `
<\u0985\u09A4\u09BF\u09B0\u09BF\u0995\u09CD\u09A4_\u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6>
${p.notes}
</\u0985\u09A4\u09BF\u09B0\u09BF\u0995\u09CD\u09A4_\u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6>` : "");
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 55e3, maxRetries: 1 });
  let parsed;
  let inputTokens = 0;
  let outputTokens = 0;
  try {
    const msg = await client.messages.create({
      model: env.AI_MODEL,
      max_tokens: 4e3,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: "tool", name: TOOL.name },
      messages: [{ role: "user", content: userMsg }]
    });
    inputTokens = msg.usage.input_tokens;
    outputTokens = msg.usage.output_tokens;
    const block = msg.content.find((b) => b.type === "tool_use");
    const r3 = outputSchema.safeParse(block && "input" in block ? block.input : null);
    if (!r3.success) throw new Error("AI-\u09B0 \u0986\u0989\u099F\u09AA\u09C1\u099F \u09AC\u09C8\u09A7 \u09A8\u09AF\u09BC");
    parsed = r3.data;
  } catch (e) {
    logger.error({ err: e }, "AI generation failed");
    await aiGenerations().insertOne({
      teacherId: req.user.id,
      params: p,
      model: env.AI_MODEL,
      inputTokens,
      outputTokens,
      questionIds: [],
      status: "failed",
      error: String(e.message).slice(0, 300),
      createdAt: /* @__PURE__ */ new Date()
    });
    throw new AppError(502, "AI_UNAVAILABLE", "AI \u098F\u0996\u09A8 \u0989\u09A4\u09CD\u09A4\u09B0 \u09A6\u09BF\u09A4\u09C7 \u09AA\u09BE\u09B0\u099B\u09C7 \u09A8\u09BE, \u098F\u0995\u099F\u09C1 \u09AA\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8");
  }
  const now = /* @__PURE__ */ new Date();
  const docs = parsed.questions.slice(0, p.count).map((q2) => {
    const order = shuffle([0, 1, 2, 3]);
    const options = order.map((origIdx, i) => ({ key: KEYS2[i], text: q2.options[origIdx] }));
    const correctKey = KEYS2[order.indexOf(q2.correctIndex)];
    return {
      subjectSlug: p.subjectSlug,
      chapterId: p.chapterId,
      topic: p.topic,
      text: q2.text,
      options,
      correctKey,
      explanation: q2.explanation,
      difficulty: p.difficulty,
      tags: ["ai"],
      visibility: "private",
      verified: false,
      source: "ai",
      reviewStatus: "pending_review",
      // শিক্ষকের অনুমোদন ছাড়া পরীক্ষায় যাবে না
      createdBy: req.user.id,
      usageCount: 0,
      archivedAt: null,
      createdAt: now,
      updatedAt: now
    };
  });
  const r = await questions().insertMany(docs);
  const ids = Object.values(r.insertedIds);
  await aiGenerations().insertOne({
    teacherId: req.user.id,
    params: p,
    model: env.AI_MODEL,
    inputTokens,
    outputTokens,
    questionIds: ids,
    status: "ok",
    createdAt: now
  });
  const saved = await questions().find({ _id: { $in: ids } }).toArray();
  ok(res, {
    questions: saved.map((q2) => toQuestionDto(q2)),
    usage: { dailyLimit: env.AI_DAILY_CALL_LIMIT, remaining: Math.max(0, env.AI_DAILY_CALL_LIMIT - used - 1) }
  });
});

// src/routes.ts
var v1Router = Router13();
v1Router.use(generalLimiter);
v1Router.use("/me/batches", studentBatchesRouter);
v1Router.use("/me/analytics", analyticsRouter);
v1Router.use("/me", historyRouter);
v1Router.use("/me", meRouter);
v1Router.use("/teacher-applications", teacherApplicationsRouter);
v1Router.use("/subjects", subjectsRouter);
v1Router.use("/questions", questionsRouter);
v1Router.use("/batches", batchesRouter);
v1Router.use("/teacher/students", teacherStudentsRouter);
v1Router.use("/exams", examsRouter);
v1Router.use("/student/exams", studentExamsRouter);
v1Router.use("/attempts", attemptsRouter);
v1Router.use("/ai", aiRouter);
v1Router.use("/admin/questions", adminQuestionsRouter);
v1Router.use("/admin", adminRouter);

// src/middleware/error-handler.ts
import { ZodError } from "zod";
var notFoundHandler = (_req, _res, next) => {
  next(AppError.notFound("\u098F\u0987 \u09B0\u09C1\u099F \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF"));
};
var errorHandler = (err, req, res, _next) => {
  const requestId = String(req.id ?? "");
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: "\u0987\u09A8\u09AA\u09C1\u099F \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC", details },
      requestId
    });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
      requestId
    });
    return;
  }
  logger.error({ err, requestId }, "unhandled error");
  res.status(500).json({
    error: {
      code: "INTERNAL",
      message: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09AF\u09BC\u09C7\u099B\u09C7, \u098F\u0995\u099F\u09C1 \u09AA\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8",
      ...isProd ? {} : { details: String(err?.message ?? err) }
    },
    requestId
  });
};

// src/modules/health/health.routes.ts
import { Router as Router14 } from "express";
var healthRouter = Router14();
healthRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", time: (/* @__PURE__ */ new Date()).toISOString() });
});
healthRouter.get("/health/db", async (_req, res) => {
  try {
    await pingDb();
    res.json({ status: "ok", db: "up" });
  } catch (err) {
    logger.error({ err }, "db health check failed");
    res.status(503).json({ status: "error", db: "down" });
  }
});

// src/modules/internal/internal.routes.ts
import { timingSafeEqual } from "node:crypto";
import { Router as Router15 } from "express";
var internalRouter = Router15();
internalRouter.get("/finalize-expired", async (req, res) => {
  const given = Buffer.from((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(env.CRON_SECRET);
  if (given.length !== want.length || !timingSafeEqual(given, want)) throw AppError.unauthenticated();
  ok(res, { finalized: await finalizeAllExpired(200) });
});

// src/app.ts
function createApp() {
  const app2 = express();
  app2.disable("x-powered-by");
  app2.set("trust proxy", 1);
  app2.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = req.headers["x-request-id"] ?? randomUUID2();
        res.setHeader("X-Request-Id", id);
        return id;
      }
    })
  );
  app2.use(helmet());
  app2.use(cors({ origin: [env.WEB_ORIGIN], credentials: true }));
  app2.all("/api/auth/*splat", toNodeHandler(auth));
  app2.use(express.json({ limit: "1mb" }));
  app2.use(healthRouter);
  app2.use("/api/v1", v1Router);
  app2.use("/internal", internalRouter);
  app2.use(notFoundHandler);
  app2.use(errorHandler);
  return app2;
}
var app = createApp();

// src/vercel-entry.ts
var vercel_entry_default = app;
export {
  vercel_entry_default as default
};
