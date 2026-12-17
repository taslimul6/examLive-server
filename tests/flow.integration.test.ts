/**
 * পূর্ণ ফ্লো ইন্টিগ্রেশন টেস্ট — আসল MongoDB (`examlive_test` ডেটাবেস) লাগে।
 * চালানো: RUN_INTEGRATION=1 npm test
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';

const run = process.env.RUN_INTEGRATION === '1';
const d = run ? describe : describe.skip;

d('পূর্ণ ফ্লো: অথ → প্রশ্ন → পরীক্ষা → উত্তর → ফলাফল', () => {
  let app: import('express').Express;
  let dbMod: typeof import('../src/db/client.js');
  let setRole: typeof import('../src/modules/users/users.service.js').setRole;
  let users: typeof import('../src/db/collections.js').users;

  const ORIGIN = 'http://localhost:3200';
  const tag = randomUUID().slice(0, 8);
  const email = (n: string) => `${n}-${tag}@test.examlive.dev`;
  const PASS = 'Passw0rd!test';
  const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

  const agent = () => request.agent(app);
  const as = <T extends request.Test>(t: T) => t.set('Origin', ORIGIN).set('X-Forwarded-For', ip());

  async function signUp(a: ReturnType<typeof agent>, n: string, extra: object = {}) {
    const r = await as(a.post('/api/auth/sign-up/email')).send({ name: `টেস্ট ${n}`, email: email(n), password: PASS, ...extra });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.user.id as string;
  }

  beforeAll(async () => {
    dbMod = await import('../src/db/client.js');
    ({ app } = await import('../src/app.js'));
    ({ setRole } = await import('../src/modules/users/users.service.js'));
    ({ users } = await import('../src/db/collections.js'));
    const { syncIndexes } = await import('../src/db/indexes.js');
    const { seedSubjects } = await import('../src/modules/subjects/subjects.service.js');
    await syncIndexes();
    await seedSubjects();
    A = agent(); T = agent(); S1 = agent(); S2 = agent();
  });

  afterAll(async () => {
    await dbMod.closeClient();
  });

  let A: ReturnType<typeof agent>, T: ReturnType<typeof agent>, S1: ReturnType<typeof agent>, S2: ReturnType<typeof agent>;
  let examId = '';
  let attemptId = '';
  let sessionId = '';
  let qIds: string[] = [];

  it('সাইন-আপে role পাঠালেও student থাকে (রোল এস্কালেশন বন্ধ)', async () => {
    const a = agent();
    await as(a.post('/api/auth/sign-up/email')).send({ name: 'হ্যাকার', email: email('hack'), password: PASS, role: 'admin', status: 'active' });
    const me = await as(a.get('/api/v1/me'));
    expect(me.status).toBe(200);
    expect(me.body.data.role).toBe('student');
  });

  it('অথ ছাড়া ৪০১', async () => {
    const r = await request(app).get('/api/v1/me');
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('ভুল ইনপুটে সাইন-আপ প্রত্যাখ্যাত', async () => {
    const r = await as(agent().post('/api/auth/sign-up/email')).send({ name: 'ক', email: 'x', password: '123' });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it('শিক্ষক আবেদন → Admin অনুমোদন → শিক্ষক রোল', async () => {
    const adminId = await signUp(A, 'admin');
    await setRole(adminId, 'admin');
    await signUp(T, 'teacher', { institution: 'ঢাকা কলেজ', group: 'science', classLevel: 'xii' });
    await signUp(S1, 'stu1');
    await signUp(S2, 'stu2');

    // শিক্ষকের প্রশ্ন তৈরি এখনো নিষিদ্ধ
    expect((await as(T.get('/api/v1/questions'))).status).toBe(403);

    const ap = await as(T.post('/api/v1/teacher-applications')).send({ subjects: ['physics-1st'], institution: 'ঢাকা কলেজ', experience: 'পাঁচ বছর কোচিং করিয়েছি' });
    expect(ap.status).toBe(201);
    // ডুপ্লিকেট pending আবেদন
    expect((await as(T.post('/api/v1/teacher-applications')).send({ subjects: ['physics-1st'], institution: 'ঢাকা কলেজ', experience: 'পাঁচ বছর কোচিং করিয়েছি' })).status).toBe(409);

    // student Admin রুটে ঢুকতে পারে না
    expect((await as(S1.get('/api/v1/admin/teacher-applications'))).status).toBe(403);

    const list = await as(A.get('/api/v1/admin/teacher-applications?status=pending'));
    expect(list.status).toBe(200);
    const mine = list.body.data.find((x: { applicant: { email: string } }) => x.applicant.email === email('teacher'));
    expect(mine).toBeTruthy();
    expect((await as(A.post(`/api/v1/admin/teacher-applications/${mine.id}/approve`))).status).toBe(200);
    // দ্বিতীয়বার অনুমোদন নয়
    expect((await as(A.post(`/api/v1/admin/teacher-applications/${mine.id}/approve`))).status).toBe(422);

    const me = await as(T.get('/api/v1/me'));
    expect(me.body.data.role).toBe('teacher');
  });

  it('শিক্ষক ৫টি প্রশ্ন তৈরি করে; অবৈধ প্রশ্ন প্রত্যাখ্যাত', async () => {
    const subj = await as(T.get('/api/v1/subjects'));
    expect(subj.body.data.find((s: { slug: string }) => s.slug === 'physics-1st').chapters.length).toBeGreaterThan(5);

    const bad = await as(T.post('/api/v1/questions')).send({
      subjectSlug: 'physics-1st', chapterId: 'ch-02', text: 'ভুল প্রশ্ন নমুনা',
      options: [{ key: 'A', text: 'ক' }, { key: 'A', text: 'খ' }, { key: 'C', text: 'গ' }, { key: 'D', text: 'ঘ' }],
      correctKey: 'A',
    });
    expect(bad.status).toBe(400);

    for (let i = 0; i < 5; i++) {
      const r = await as(T.post('/api/v1/questions')).send({
        subjectSlug: 'physics-1st', chapterId: i < 3 ? 'ch-02' : 'ch-03', text: `প্রশ্ন নম্বর ${i + 1}: সঠিক উত্তর কোনটি?`,
        options: [{ key: 'A', text: 'প' }, { key: 'B', text: 'ফ' }, { key: 'C', text: 'ব' }, { key: 'D', text: 'ভ' }],
        correctKey: 'B', explanation: 'ব্যাখ্যা', difficulty: i % 2 ? 'easy' : 'medium',
      });
      expect(r.status).toBe(201);
      qIds.push(r.body.data.id);
    }
    // অন্য শিক্ষার্থী প্রশ্ন বাংকে ঢুকতে পারে না
    expect((await as(S1.get('/api/v1/questions'))).status).toBe(403);
  });

  it('পরীক্ষা তৈরি → অটো-সিলেকশন → প্রশ্ন সেট → প্রকাশ', async () => {
    const start = new Date(Date.now() - 60_000).toISOString();
    const end = new Date(Date.now() + 3600_000).toISOString();
    const ex = await as(T.post('/api/v1/exams')).send({
      title: 'মডেল টেস্ট ০১', subjectSlug: 'physics-1st', durationMin: 30, startAt: start, endAt: end,
      negativeMarking: 0.25, resultVisibility: 'instant', access: { type: 'public' },
    });
    expect(ex.status, JSON.stringify(ex.body)).toBe(201);
    examId = ex.body.data.id;

    // প্রশ্ন ছাড়া প্রকাশ নয়
    expect((await as(T.post(`/api/v1/exams/${examId}/publish`))).status).toBe(422);

    const auto = await as(T.post('/api/v1/exams/auto-select')).send({
      subjectSlug: 'physics-1st', chapters: [{ chapterId: 'ch-02', count: 3 }, { chapterId: 'ch-03', count: 5 }],
    });
    expect(auto.status).toBe(200);
    expect(auto.body.data.questionIds.length).toBe(5); // ch-03-এ ২টি আছে, ৫টি চাওয়া → ঘাটতি
    expect(auto.body.data.shortfall[0]).toMatchObject({ chapterId: 'ch-03', requested: 5, found: 2 });

    expect((await as(T.put(`/api/v1/exams/${examId}/questions`)).send({ questionIds: qIds })).status).toBe(200);
    const pub = await as(T.post(`/api/v1/exams/${examId}/publish`));
    expect(pub.status, JSON.stringify(pub.body)).toBe(200);

    // প্রকাশের পর প্রশ্ন বদলানো যায় না
    expect((await as(T.put(`/api/v1/exams/${examId}/questions`)).send({ questionIds: qIds.slice(0, 2) })).status).toBe(422);
  });

  it('শিক্ষার্থী পরীক্ষা দেখে ও শুরু করে — correctKey ফাঁস হয় না', async () => {
    const list = await as(S1.get('/api/v1/student/exams?tab=live'));
    expect(list.body.data.some((e: { id: string }) => e.id === examId)).toBe(true);

    const st = await as(S1.post(`/api/v1/student/exams/${examId}/start`));
    expect(st.status, JSON.stringify(st.body)).toBe(200);
    const body = JSON.stringify(st.body);
    expect(body).not.toContain('correctKey');
    expect(body).not.toContain('explanation');
    expect(st.body.data.questions).toHaveLength(5);
    expect(new Date(st.body.data.endsAt).getTime()).toBeGreaterThan(Date.now());
    attemptId = st.body.data.attemptId;
    sessionId = st.body.data.sessionId;

    // শিক্ষক এই রুটে ঢুকতে পারে না
    expect((await as(T.post(`/api/v1/student/exams/${examId}/start`))).status).toBe(403);
  });

  it('উত্তর সেভ; অন্যের Attempt-এ লেখা নিষিদ্ধ; ভুল সেশন প্রত্যাখ্যাত', async () => {
    const answers = qIds.map((id, i) => ({ questionId: id, key: i < 3 ? 'B' : i === 3 ? 'A' : null }));
    const r = await as(S1.patch(`/api/v1/attempts/${attemptId}/answers`)).send({ sessionId, answers });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.saved).toBe(5);

    expect((await as(S2.patch(`/api/v1/attempts/${attemptId}/answers`)).send({ sessionId, answers })).status).toBe(404);
    const wrong = await as(S1.patch(`/api/v1/attempts/${attemptId}/answers`)).send({ sessionId: 'x', answers });
    expect(wrong.status).toBe(409);
    expect(wrong.body.error.code).toBe('SESSION_SUPERSEDED');
  });

  it('পুনরায় শুরু = একই Attempt পুনরুদ্ধার, উত্তর অক্ষত, নতুন সেশন', async () => {
    const st = await as(S1.post(`/api/v1/student/exams/${examId}/start`));
    expect(st.body.data.attemptId).toBe(attemptId);
    expect(st.body.data.resumed).toBe(true);
    expect(Object.keys(st.body.data.answers).length).toBe(5);
    expect(st.body.data.sessionId).not.toBe(sessionId);
    // পুরনো সেশন এখন অবৈধ
    const old = await as(S1.patch(`/api/v1/attempts/${attemptId}/answers`)).send({ sessionId, answers: [{ questionId: qIds[0], key: 'A' }] });
    expect(old.status).toBe(409);
    sessionId = st.body.data.sessionId;
  });

  it('জমা: স্কোর = ৩ সঠিক − ১ ভুল × ০.২৫ = ২.৭৫; ডবল সাবমিট একই', async () => {
    const r = await as(S1.post(`/api/v1/attempts/${attemptId}/submit`)).send({ sessionId });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.result).toMatchObject({ score: 2.75, totalMarks: 5, correct: 3, wrong: 1, skipped: 1, rank: 1 });

    const again = await as(S1.post(`/api/v1/attempts/${attemptId}/submit`)).send({});
    expect(again.status).toBe(200);
    expect(again.body.data.result.score).toBe(2.75);

    // জমার পর উত্তর বদলানো যায় না
    const late = await as(S1.patch(`/api/v1/attempts/${attemptId}/answers`)).send({ sessionId, answers: [{ questionId: qIds[0], key: 'A' }] });
    expect(late.status).toBe(409);
    // maxAttempts=1 → আবার শুরু নয়
    const re = await as(S1.post(`/api/v1/student/exams/${examId}/start`));
    expect(re.status).toBe(422);
    expect(re.body.error.code).toBe('ATTEMPT_LIMIT_REACHED');
  });

  it('ফলাফল রিভিউ ও প্রোফাইল ইতিহাস/পরিসংখ্যান', async () => {
    const res = await as(S1.get(`/api/v1/attempts/${attemptId}/result`));
    expect(res.status).toBe(200);
    expect(res.body.data.review).toHaveLength(5);
    expect(res.body.data.review[0]).toHaveProperty('correctKey');

    // অন্যের ফলাফল নয়
    expect((await as(S2.get(`/api/v1/attempts/${attemptId}/result`))).status).toBe(404);

    const hist = await as(S1.get('/api/v1/me/attempts'));
    expect(hist.body.data[0]).toMatchObject({ resultAvailable: true });
    expect(hist.body.data[0].result.score).toBe(2.75);

    const stats = await as(S1.get('/api/v1/me/stats'));
    expect(stats.body.data.totalExams).toBe(1);
  });

  it('দ্বিতীয় শিক্ষার্থী, শিক্ষকের মার্কশিট, CSV, অ্যানালিটিক্স', async () => {
    const st = await as(S2.post(`/api/v1/student/exams/${examId}/start`));
    const aid = st.body.data.attemptId;
    await as(S2.patch(`/api/v1/attempts/${aid}/answers`)).send({ sessionId: st.body.data.sessionId, answers: qIds.map((id) => ({ questionId: id, key: 'B' })) });
    const sub = await as(S2.post(`/api/v1/attempts/${aid}/submit`)).send({});
    expect(sub.body.data.result).toMatchObject({ score: 5, rank: 1 });

    const rows = await as(T.get(`/api/v1/exams/${examId}/results`));
    expect(rows.body.data.map((r: { rank: number }) => r.rank)).toEqual([1, 2]);

    const csv = await as(T.get(`/api/v1/exams/${examId}/results.csv`));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text.charCodeAt(0)).toBe(0xfeff);

    const an = await as(T.get(`/api/v1/exams/${examId}/analytics`));
    expect(an.body.data.participants).toBe(2);
    expect(an.body.data.perQuestion).toHaveLength(5);

    // অন্য শিক্ষক/শিক্ষার্থী মার্কশিট দেখতে পারে না
    expect((await as(S1.get(`/api/v1/exams/${examId}/results`))).status).toBe(403);
  });

  it('ব্লক করলে সেশন বাতিল ও অ্যাক্সেস বন্ধ; Admin নিজেকে ব্লক করতে পারে না', async () => {
    const u = await users().findOne({ email: email('stu2') });
    const id = u!._id.toString();
    expect((await as(A.patch(`/api/v1/admin/users/${id}/status`)).send({ status: 'blocked' })).status).toBe(200);
    expect((await as(S2.get('/api/v1/me'))).status).toBe(401);
    const adm = await users().findOne({ email: email('admin') });
    expect((await as(A.patch(`/api/v1/admin/users/${adm!._id}/status`)).send({ status: 'blocked' })).status).toBe(422);
  });

  it('শিডিউলার এন্ডপয়েন্ট সিক্রেট ছাড়া ৪০১', async () => {
    expect((await request(app).get('/internal/finalize-expired')).status).toBe(401);
    const ok = await request(app).get('/internal/finalize-expired').set('Authorization', 'Bearer test-cron-secret');
    expect(ok.status).toBe(200);
  });
});
