import { Briefcase } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useSession } from '../../features/auth/session';
import { countryPath, useActiveCountrySlug } from '../../features/country/hooks';
import { getRecentJobs } from '../../lib/recentJobs';

/**
 * "Your job: Executive Secretary of Cell" in the desktop top bar: back to the job someone prepares for from any page,
 * in one click. A signed-in person's saved job, or the last job a guest opened on this device. Hidden on every job page:
 * "Change job" is right there, and the page being opened is about to become "your job", so the link would be stale.
 * Hidden on narrow screens too, where the job page and the job list carry it instead.
 */
export function YourJobLink() {
  const slug = useActiveCountrySlug();
  const { user, preferredJob } = useSession();
  const { pathname } = useLocation();
  if (pathname.startsWith(`${countryPath(slug, 'tests', 'jobs')}/`)) return null;
  const job = user ? preferredJob : (getRecentJobs(slug)[0] ?? null);
  if (!job) return null;
  const to = countryPath(slug, 'tests', 'jobs', job.slug);
  return (
    <Link
      to={to}
      title={`Your job: ${job.name}`}
      className="hidden min-h-[40px] max-w-[300px] items-center gap-2 rounded-pill border border-border bg-surface px-3.5 text-sm text-ink no-underline hover:bg-soft hover:text-ink lg:inline-flex dark:border-night-border dark:bg-night-surface dark:text-night-ink"
    >
      <Briefcase size={16} strokeWidth={2.2} aria-hidden="true" className="flex-none text-brand" />
      <span className="flex-none text-ink-2">Your job:</span>
      <span className="truncate font-semibold">{job.name}</span>
    </Link>
  );
}
