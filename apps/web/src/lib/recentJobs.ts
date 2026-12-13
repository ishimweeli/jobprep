import { readStorage, writeStorage } from './storage';

export const RECENT_JOBS_KEY = 'jobprep.recentJobs';
const MAX = 5;

export interface RecentJob {
  slug: string;
  name: string;
}

function readAll(): RecentJob[] {
  try {
    const v = JSON.parse(readStorage(RECENT_JOBS_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is RecentJob => !!x && typeof x.slug === 'string' && typeof x.name === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * The jobs this device opened lately, newest first, so "Change job" is one tap between the few jobs someone is
 * preparing for. Kept on the device for guests and signed-in people alike; a job slug starts with its country code
 * (`rw-accountant`), so another country's jobs never show.
 */
export function getRecentJobs(countryCode: string, exceptSlug?: string): RecentJob[] {
  const prefix = `${countryCode.toLowerCase()}-`;
  return readAll().filter((j) => j.slug.startsWith(prefix) && j.slug !== exceptSlug);
}

/** Call when a job page opens: it moves to the front, the list keeps the last five. */
export function rememberRecentJob(job: RecentJob): void {
  const rest = readAll().filter((j) => j.slug !== job.slug);
  writeStorage(RECENT_JOBS_KEY, JSON.stringify([{ slug: job.slug, name: job.name }, ...rest].slice(0, MAX)));
}
