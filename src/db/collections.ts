import type { ObjectId } from 'mongodb';
import { db } from './client.js';
import type { Level, QuestionStatCore, StatCore } from '../lib/analytics.js';

export type OptKey = 'A' | 'B' | 'C' | 'D';
export type Difficulty = 'easy' | 'medium' | 'hard';

/** Better Auth-এর `user` কালেকশন (id হিসেবে `_id` ObjectId) */
export interface UserDoc {
  _id: ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  role?: 'student' | 'teacher' | 'admin';
  status?: 'active' | 'blocked';
  phone?: string | null;
  institution?: string | null;
  group?: string | null;
  classLevel?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TeacherApplicationDoc {
  _id: ObjectId;
  userId: string;
  subjects: string[];
  institution: string;
  experience: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditLogDoc {
  _id: ObjectId;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  meta?: Record<string, unknown>;
  at: Date;
}

export interface SubjectDoc {
  _id: ObjectId;
  slug: string;
  nameBn: string;
  nameEn: string;
  group: 'science' | 'humanities' | 'business' | 'common';
  chapters: { id: string; no: number; nameBn: string; topics: string[] }[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuestionDoc {
  _id: ObjectId;
  subjectSlug: string;
  chapterId: string;
  topic?: string;
  text: string;
  imageUrl?: string;
  options: { key: OptKey; text: string }[];
  correctKey: OptKey;
  explanation?: string;
  difficulty: Difficulty;
  tags: string[];
  /** কোন পরীক্ষায় এসেছিল (ভর্তি/বোর্ড) */
  origin?: { exam: string; year?: string; note?: string };
  visibility: 'private' | 'public';
  verified: boolean;
  source: 'manual' | 'import' | 'ai';
  reviewStatus: 'approved' | 'pending_review';
  createdBy: string;
  usageCount: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BatchDoc {
  _id: ObjectId;
  teacherId: string;
  name: string;
  description?: string;
  joinCode: string;
  joinEnabled: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BatchMemberDoc {
  _id: ObjectId;
  batchId: ObjectId;
  studentId: string;
  status: 'active' | 'removed';
  joinedAt: Date;
}

export interface ExamItem {
  questionId: ObjectId;
  order: number;
  text: string;
  imageUrl?: string;
  options: { key: OptKey; text: string }[];
  correctKey: OptKey;
  explanation?: string;
  chapterId: string;
  difficulty: Difficulty;
  /** অ্যানালিটিক্সের জন্য প্রকাশের মুহূর্তের স্ন্যাপশট (পুরনো পরীক্ষায় নেই) */
  subjectSlug?: string;
  topic?: string | null;
  tags?: string[];
}

export interface ExamDoc {
  _id: ObjectId;
  title: string;
  subjectSlug: string;
  instructions?: string;
  createdBy: string;
  status: 'draft' | 'published' | 'closed';
  startAt?: Date;
  endAt?: Date;
  durationMin: number;
  marksPerQuestion: number;
  negativeMarking: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  maxAttempts: number;
  resultVisibility: 'instant' | 'after_window' | 'manual';
  showExplanations: boolean;
  resultsReleased: boolean;
  access: {
    type: 'public' | 'batch' | 'code';
    batchIds?: ObjectId[];
    codeHash?: string;
    codeHint?: string;
  };
  questionIds: ObjectId[];
  items?: ExamItem[];
  totalMarks?: number;
  questionCount?: number;
  publishedAt?: Date;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AttemptResult {
  score: number;
  totalMarks: number;
  percentage: number;
  correct: number;
  wrong: number;
  skipped: number;
  byChapter: { chapterId: string; correct: number; wrong: number; skipped: number }[];
}

export interface AttemptDoc {
  _id: ObjectId;
  examId: ObjectId;
  studentId: string;
  attemptNo: number;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  startedAt: Date;
  endsAt: Date;
  submittedAt?: Date;
  questionOrder: { questionId: ObjectId; optionOrder: OptKey[] }[];
  answers: Record<
    string,
    { key: OptKey | null; at: Date; marked?: boolean; timeMs?: number; visits?: number; changes?: number }
  >;
  sessionId: string;
  flags: { type: string; at: Date; meta?: unknown }[];
  result?: AttemptResult;
  /** responses ফ্যাক্ট লেখা হয়েছে */
  analyticsFactsAt?: Date | null;
  /** studentStats/questionStats রোলআপ প্রয়োগ হয়েছে */
  analyticsAppliedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** প্রতিটি (attempt × প্রশ্ন) উত্তরের অপরিবর্তনীয় ফ্যাক্ট */
export interface ResponseDoc {
  _id: ObjectId;
  attemptId: ObjectId;
  examId: ObjectId;
  studentId: string;
  attemptNo: number;
  questionId: ObjectId;
  subjectSlug: string;
  chapterId: string;
  topic: string | null;
  difficulty: Difficulty;
  tags: string[];
  selectedKey: OptKey | null;
  correctKey: OptKey;
  outcome: 'correct' | 'wrong' | 'skipped';
  marksAwarded: number;
  timeMs: number | null;
  visits: number | null;
  changes: number | null;
  marked: boolean;
  position: number;
  submittedAt: Date;
  qRatingAtTime: number | null;
  weight: number;
  createdAt: Date;
}

export interface StudentStatDoc extends StatCore {
  _id: ObjectId;
  studentId: string;
  subjectSlug: string;
  chapterId: string;
  topic: string | null;
  mastery: number;
  masteryEwma: number;
  confidence: number;
  level: Level;
  priority: number;
  version: number;
  updatedAt: Date;
}

export interface QuestionStatDoc extends QuestionStatCore {
  _id: ObjectId; // questionId
  subjectSlug: string;
  chapterId: string;
  topic: string | null;
  declaredDifficulty: Difficulty;
  pValue: number | null;
  empiricalDifficulty: Difficulty | null;
  updatedAt: Date;
}

export interface ExamUnlockDoc {
  _id: ObjectId;
  examId: ObjectId;
  studentId: string;
  at: Date;
}

export interface AiGenerationDoc {
  _id: ObjectId;
  teacherId: string;
  params: Record<string, unknown>;
  model: string;
  inputTokens: number;
  outputTokens: number;
  questionIds: ObjectId[];
  status: 'ok' | 'failed';
  error?: string;
  createdAt: Date;
}

export const users = () => db.collection<UserDoc>('user');
export const teacherApplications = () => db.collection<TeacherApplicationDoc>('teacherApplications');
export const auditLogs = () => db.collection<AuditLogDoc>('auditLogs');
export const subjects = () => db.collection<SubjectDoc>('subjects');
export const questions = () => db.collection<QuestionDoc>('questions');
export const batches = () => db.collection<BatchDoc>('batches');
export const batchMembers = () => db.collection<BatchMemberDoc>('batchMembers');
export const exams = () => db.collection<ExamDoc>('exams');
export const attempts = () => db.collection<AttemptDoc>('attempts');
export const responses = () => db.collection<ResponseDoc>('responses');
export const studentStats = () => db.collection<StudentStatDoc>('studentStats');
export const questionStats = () => db.collection<QuestionStatDoc>('questionStats');
export const examUnlocks = () => db.collection<ExamUnlockDoc>('examUnlocks');
export const aiGenerations = () => db.collection<AiGenerationDoc>('aiGenerations');

export async function logAudit(entry: Omit<AuditLogDoc, '_id' | 'at'>): Promise<void> {
  await auditLogs().insertOne({ ...entry, at: new Date() } as AuditLogDoc);
}
