import { beforeEach, describe, expect, it } from 'vitest';
import { getRecentJobs, RECENT_JOBS_KEY, rememberRecentJob } from './recentJobs';

describe('recent jobs', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the last five, newest first, without repeats', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) rememberRecentJob({ slug: `rw-job-${n}`, name: `Job ${n}` });
    rememberRecentJob({ slug: 'rw-job-4', name: 'Job 4' });
    expect(getRecentJobs('rw').map((j) => j.slug)).toEqual(['rw-job-4', 'rw-job-6', 'rw-job-5', 'rw-job-3', 'rw-job-2']);
  });

  it('leaves out the current job and other countries', () => {
    rememberRecentJob({ slug: 'ke-accountant', name: 'Accountant' });
    rememberRecentJob({ slug: 'rw-accountant', name: 'Accountant' });
    rememberRecentJob({ slug: 'rw-executive-secretary', name: 'Executive Secretary of Cell' });
    expect(getRecentJobs('RW', 'rw-executive-secretary')).toEqual([{ slug: 'rw-accountant', name: 'Accountant' }]);
  });

  it('survives broken storage', () => {
    localStorage.setItem(RECENT_JOBS_KEY, '{not json');
    expect(getRecentJobs('rw')).toEqual([]);
    rememberRecentJob({ slug: 'rw-accountant', name: 'Accountant' });
    expect(getRecentJobs('rw')).toHaveLength(1);
  });
});
