import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { ConsoleEmailProvider } from '../../src/services/email';
import { ADMINS, adminAgent, resetAndSeed, signedInAgent, testConfig, testPrisma } from '../helpers';

const prisma = testPrisma();
const mail = new ConsoleEmailProvider(() => {});
const app = createApp({ prisma, config: testConfig(), email: mail });

// These tests are about the real job-specific catalogue (MIFOTRA postings with closing dates), so they seed all of it;
// catalog.test.ts uses the small fixed catalogue so its counts stay put.
// The full production catalogue (with the licensing mocks) takes over a minute to seed.
beforeAll(() => resetAndSeed(prisma, { full: true }), 300_000);
afterAll(() => prisma.$disconnect());

describe('jobs: grouped catalog', () => {
  const jobs = async (qs = '') => (await request(app).get(`/api/countries/RW/jobs${qs}`)).body;
  const job = async (jobSlug: string) => request(app).get(`/api/countries/RW/jobs/${jobSlug}`);

  it('groups the catalog into one card per job, aggregating its mock tests', async () => {
    const body = await jobs('?pageSize=50');
    const bio = body.results.find((j: { jobSlug: string }) => j.jobSlug === 'rw-biostatistician');
    // 5 full mocks of 50 questions at 120 min + 1 psychometric mock at 90 min: non-uniform, so a range instead of one value.
    expect(bio).toMatchObject({
      jobName: 'Biostatistician', mockTestCount: 6, freeCount: 1,
      durationMinutes: null, durationRange: { min: 90, max: 120 },
    });
    expect(bio.jobDeadlineAt).not.toBeNull();
  });

  it('total counts distinct jobs, not mock tests, and every mock test is accounted for exactly once', async () => {
    const flat = await request(app).get('/api/countries/RW/mock-tests?pageSize=50');
    const grouped = await jobs('?pageSize=50');
    // More than 50 jobs now: read every page.
    for (let page = 2; page <= grouped.totalPages; page++) grouped.results.push(...(await jobs(`?pageSize=50&page=${page}`)).results);
    const distinctExams = await prisma.mockTest.groupBy({ by: ['examId'], where: { countryCode: 'RW', status: 'PUBLISHED' } });
    expect(grouped.total).toBe(distinctExams.length);
    expect(grouped.total).toBeLessThan(flat.body.total);
    const mockTestsAccounted = grouped.results.reduce((n: number, j: { mockTestCount: number }) => n + j.mockTestCount, 0);
    expect(mockTestsAccounted).toBe(flat.body.total);
  });

  it('facets match the flat catalog (they describe mock tests, not jobs)', async () => {
    const flat = await request(app).get('/api/countries/RW/mock-tests');
    const grouped = await jobs();
    expect(grouped.facets).toEqual(flat.body.facets);
  });

  it('sort=deadline only returns jobs with a deadline, soonest first', async () => {
    const body = await jobs('?sort=deadline&pageSize=50');
    expect(body.total).toBeGreaterThan(0);
    for (const j of body.results) expect(j.jobDeadlineAt).not.toBeNull();
    const dates = body.results.map((j: { jobDeadlineAt: string }) => new Date(j.jobDeadlineAt).getTime());
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
  });

  it('paginates independently of the flat catalog', async () => {
    const p1 = await jobs('?pageSize=2&page=1&sort=title');
    expect(p1.results).toHaveLength(2);
    expect(p1.hasMore).toBe(true);
  });

  it('a job page lists every published mock test under it with its own access state', async () => {
    const res = await job('rw-cpd-coordination-officer');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      exam: { slug: 'rw-cpd-coordination-officer', name: 'CPD Coordination Officer' },
      freeCount: 0, totalMockTests: 5,
    });
    expect(res.body.mockTests).toHaveLength(5);
    for (const m of res.body.mockTests) {
      expect(m.access).toMatchObject({ state: 'LOCKED', canStart: false, needsFullAccess: true });
    }
  });

  it('a job page lists the free mock first, then mocks in number order (Mock Exam 2 before Mock Exam 10)', async () => {
    const res = await job('rw-english-and-kiswahili-teacher');
    expect(res.status).toBe(200);
    const mocks: { title: string; isFree: boolean }[] = res.body.mockTests;
    const nums = mocks.map((m) => Number(/(\d+)$/.exec(m.title)![1]));
    expect(nums).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(mocks.map((m) => m.isFree)).toEqual([true, ...Array(13).fill(false)]);
  });

  it('a signed-in user’s grant unlocks every mock test under the job, not just one', async () => {
    const { agent, userId } = await signedInAgent(app, mail, 'jobs.one@example.com');
    const plan = await prisma.planConfig.findFirstOrThrow({ where: { countryCode: 'RW', code: 'FULL_ACCESS' } });
    await prisma.accessGrant.create({
      data: { userId, countryCode: 'RW', planId: plan.id, startsAt: new Date(Date.now() - 86_400_000), endsAt: new Date(Date.now() + 10 * 86_400_000), source: 'MANUAL', reason: 'test' },
    });
    const res = await agent.get('/api/countries/RW/jobs/rw-cpd-coordination-officer');
    for (const m of res.body.mockTests) expect(m.access).toMatchObject({ state: 'GRANTED', canStart: true });
  });

  it('404s for an unknown job slug, and for a job with no mock tests in this country', async () => {
    expect((await job('does-not-exist')).body.error).toBe('job_not_found');
    // ke-accountant exists, but has no RW mock tests.
    expect((await job('ke-accountant')).body.error).toBe('job_not_found');
  });
});

describe('jobs: search by job name, forgiving the way people type', () => {
  const jobs = async (q: string) => (await request(app).get(`/api/countries/RW/jobs?pageSize=50&q=${encodeURIComponent(q)}`)).body;
  const names = (body: { results: { jobName: string }[] }) => body.results.map((j) => j.jobName);

  it('finds a job through typos, word order, run-together words and other names', async () => {
    for (const q of ['exectif secretary', 'secretary executif of cell', 'executivesecretary', 'ES of cell', 'umunyamabanga nshingwabikorwa w akagari']) {
      expect(names(await jobs(q)), q).toContain('Executive Secretary of Cell');
    }
    expect(names(await jobs('econmic deveropment officer'))).toContain('Economic Development Officer');
    expect(names(await jobs('humam capital'))).toContain('Human Capital & Social Development Officer');
  });

  it('puts the best-fitting name first: "accoutant" lists Accountant before the longer Accountant names', async () => {
    expect(names(await jobs('accoutant'))[0]).toBe('Accountant');
  });

  it('a word that only appears inside some other job no longer brings it up: "human resources" is no job', async () => {
    const body = await jobs('human resources');
    expect(body).toMatchObject({ total: 0, empty: true, canRequestExam: true });
    expect(names({ results: body.suggestions })).not.toContain('Human Capital & Social Development Officer');
  });

  it('when nothing fits fully, offers the closest names and still lets people request the exam', async () => {
    const body = await jobs('accountant in bank');
    expect(body).toMatchObject({ total: 0, canRequestExam: true });
    expect(body.suggestions[0].jobName).toBe('Accountant');
  });

  it('filters still apply on top of a search', async () => {
    const body = await jobs('teacher');
    const free = (await request(app).get('/api/countries/RW/jobs?pageSize=50&q=teacher&price=free')).body;
    expect(body.total).toBeGreaterThan(0);
    expect(free.total).toBeLessThanOrEqual(body.total);
    // "Teaching Profession & CBC Pedagogy" counts: teaching and teacher share a stem.
    expect(names(body).every((n: string) => /teach/i.test(n))).toBe(true);
  });

  it('suggests jobs as people type, full matches first', async () => {
    const body = (await request(app).get('/api/countries/RW/job-suggest?q=exec%20sec')).body;
    expect(body.results[0]).toMatchObject({ name: 'Executive Secretary of Cell', match: 'match', slug: expect.any(String) });
    expect(body.results[0].mockTestCount).toBeGreaterThan(0);
    expect((await request(app).get('/api/countries/RW/job-suggest?q=exams')).body.results).toEqual([]);
  });

  it('records a search that found nothing, and the admin sees it grouped, most searched first', async () => {
    const miss = (query: string, suggested = 0) => request(app).post('/api/countries/RW/search-misses').send({ query, suggested });
    expect((await miss('Warden guide')).status).toBe(201);
    await miss('warden  GUIDE');
    await miss('Land surveyor', 2);
    // Only filler words: nothing to learn from it, not stored.
    await miss('exams');
    expect(await prisma.searchMiss.count({ where: { normalizedQuery: 'exams' } })).toBe(0);
    expect((await miss('x')).status).toBe(400);

    const admin = await adminAgent(app, mail, ADMINS.SYSTEM);
    const list = (await admin.get('/api/admin/demand/search-misses')).body;
    expect(list.results[0]).toMatchObject({ query: expect.stringMatching(/warden/i), countryCode: 'RW', count: 2, suggested: 0 });
    expect(list.results.find((r: { query: string }) => r.query === 'Land surveyor')).toMatchObject({ count: 1, suggested: 2 });
    expect((await admin.get('/api/admin/demand/search-misses?q=SURVEY')).body.results.map((r: { query: string }) => r.query)).toEqual(['Land surveyor']);
  });
});
