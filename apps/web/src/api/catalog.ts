import { api } from './client';
import type { CatalogResponse, ExamDetail, ExamRequestResponse, JobCatalogResponse, JobDetail, JobSuggestion, Landing, PricingResponse } from './types';

export interface CatalogQuery {
  q?: string;
  category?: string;
  price?: 'free' | 'paid';
  difficulty?: string;
  language?: string;
  subject?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}

const base = (country: string) => `/countries/${country.toLowerCase()}`;

export const catalogKeys = {
  landing: (c: string) => ['catalog', c, 'landing'] as const,
  list: (c: string, q: CatalogQuery) => ['catalog', c, 'list', q] as const,
  detail: (c: string, slug: string) => ['catalog', c, 'detail', slug] as const,
  pricing: (c: string) => ['catalog', c, 'pricing'] as const,
  jobList: (c: string, q: CatalogQuery) => ['catalog', c, 'jobs', q] as const,
  jobDetail: (c: string, jobSlug: string) => ['catalog', c, 'jobs', 'detail', jobSlug] as const,
  jobSuggest: (c: string, q: string) => ['catalog', c, 'job-suggest', q] as const,
};

export const getLanding = (country: string) => api<Landing>(`${base(country)}/landing`);
export const listMockTests = (country: string, query: CatalogQuery) =>
  api<CatalogResponse>(`${base(country)}/mock-tests`, { query: { ...query } });
export const getMockTest = (country: string, slug: string) =>
  api<ExamDetail>(`${base(country)}/mock-tests/${encodeURIComponent(slug)}`);
export const getPricing = (country: string) => api<PricingResponse>(`${base(country)}/pricing`);
export const requestExam = (country: string, input: { query: string; email?: string }) =>
  api<ExamRequestResponse>(`${base(country)}/exam-requests`, { method: 'POST', body: input });
export const listJobs = (country: string, query: CatalogQuery) =>
  api<JobCatalogResponse>(`${base(country)}/jobs`, { query: { ...query } });
/** Jobs to suggest under a search box while someone types. */
export const suggestJobs = (country: string, q: string) =>
  api<{ results: JobSuggestion[] }>(`${base(country)}/job-suggest`, { query: { q } }).then((r) => r.results);
/** A finished search that found no job, for the admin's "Searches with no match". Never shown to the person. */
export const recordSearchMiss = (country: string, input: { query: string; suggested: number }) =>
  api<{ ok: true }>(`${base(country)}/search-misses`, { method: 'POST', body: input });
export const getJob = (country: string, jobSlug: string) =>
  api<JobDetail>(`${base(country)}/jobs/${encodeURIComponent(jobSlug)}`);
