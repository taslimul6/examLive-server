import { Router } from 'express';
import { generalLimiter } from './middleware/rate-limit.js';
import { meRouter } from './modules/users/me.routes.js';
import { historyRouter } from './modules/users/history.routes.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { teacherApplicationsRouter } from './modules/teacher-applications/teacher-applications.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { subjectsRouter } from './modules/subjects/subjects.routes.js';
import { adminQuestionsRouter, questionsRouter } from './modules/questions/questions.routes.js';
import { batchesRouter, studentBatchesRouter } from './modules/batches/batches.routes.js';
import { examsRouter } from './modules/exams/exams.routes.js';
import { attemptsRouter, studentExamsRouter } from './modules/attempts/student.routes.js';
import { teacherStudentsRouter } from './modules/teacher-students/teacher-students.routes.js';
import { aiRouter } from './modules/ai/ai.routes.js';

export const v1Router = Router();

v1Router.use(generalLimiter);

v1Router.use('/me/batches', studentBatchesRouter);
v1Router.use('/me/analytics', analyticsRouter);
v1Router.use('/me', historyRouter);
v1Router.use('/me', meRouter);
v1Router.use('/teacher-applications', teacherApplicationsRouter);
v1Router.use('/subjects', subjectsRouter);
v1Router.use('/questions', questionsRouter);
v1Router.use('/batches', batchesRouter);
v1Router.use('/teacher/students', teacherStudentsRouter);
v1Router.use('/exams', examsRouter);
v1Router.use('/student/exams', studentExamsRouter);
v1Router.use('/attempts', attemptsRouter);
v1Router.use('/ai', aiRouter);
v1Router.use('/admin/questions', adminQuestionsRouter);
v1Router.use('/admin', adminRouter);
