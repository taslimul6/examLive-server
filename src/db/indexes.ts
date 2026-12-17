import {
  attempts,
  auditLogs,
  batchMembers,
  batches,
  examUnlocks,
  exams,
  aiGenerations,
  questions,
  responses,
  studentStats,
  subjects,
  teacherApplications,
  users,
} from './collections.js';

/** সব কালেকশনের ইনডেক্স তৈরি/হালনাগাদ (আইডেমপোটেন্ট) */
export async function syncIndexes(): Promise<void> {
  await users().createIndex({ role: 1, status: 1, createdAt: -1 });

  await teacherApplications().createIndex({ status: 1, createdAt: -1 });
  await teacherApplications().createIndex({ userId: 1, createdAt: -1 });
  await teacherApplications().createIndex(
    { userId: 1 },
    { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_per_user' },
  );

  await auditLogs().createIndex({ at: -1 });
  await auditLogs().createIndex({ actorId: 1, at: -1 });

  await subjects().createIndex({ slug: 1 }, { unique: true });

  await questions().createIndex({ createdBy: 1, archivedAt: 1, subjectSlug: 1, chapterId: 1 });
  await questions().createIndex({
    visibility: 1,
    verified: 1,
    reviewStatus: 1,
    subjectSlug: 1,
    chapterId: 1,
    difficulty: 1,
  });

  await batches().createIndex({ joinCode: 1 }, { unique: true });
  await batches().createIndex({ teacherId: 1, archivedAt: 1 });
  await batchMembers().createIndex({ batchId: 1, studentId: 1 }, { unique: true });
  await batchMembers().createIndex({ studentId: 1, status: 1 });

  await exams().createIndex({ createdBy: 1, status: 1, createdAt: -1 });
  await exams().createIndex({ status: 1, startAt: 1, endAt: 1 });
  await exams().createIndex({ 'access.batchIds': 1 });

  // ডুপ্লিকেট Attempt ঠেকানোর মূল ঢাল
  await attempts().createIndex({ examId: 1, studentId: 1, attemptNo: 1 }, { unique: true });
  await attempts().createIndex({ studentId: 1, submittedAt: -1 });
  await attempts().createIndex({ status: 1, endsAt: 1 });
  await attempts().createIndex({ examId: 1, 'result.score': -1 });

  // অ্যানালিটিক্স (docs/12-STUDENT-ANALYTICS.md)
  await responses().createIndex({ attemptId: 1, questionId: 1 }, { unique: true });
  await responses().createIndex({ studentId: 1, submittedAt: -1 });
  await responses().createIndex({ studentId: 1, subjectSlug: 1, chapterId: 1, topic: 1 });
  await responses().createIndex({ questionId: 1 });
  await responses().createIndex({ examId: 1, studentId: 1 });
  await studentStats().createIndex({ studentId: 1, subjectSlug: 1, chapterId: 1, topic: 1 }, { unique: true });
  await studentStats().createIndex({ studentId: 1, level: 1, priority: -1 });
  await studentStats().createIndex({ subjectSlug: 1, chapterId: 1, topic: 1, mastery: 1 });
  await attempts().createIndex({ studentId: 1, status: 1, analyticsAppliedAt: 1 });

  await examUnlocks().createIndex({ examId: 1, studentId: 1 }, { unique: true });
  await aiGenerations().createIndex({ teacherId: 1, createdAt: -1 });
}
