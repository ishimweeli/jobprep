import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { catalogKeys, getJob } from '../../api/catalog';
import { Badge } from '../../components/Badge';
import { QueryError, Loader } from '../../components/states';
import { jobDatesLine, jobDeadlineLabel, plural } from '../../lib/format';
import { rememberRecentJob } from '../../lib/recentJobs';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useClearPreferredJob, useSetPreferredJob } from '../catalog/usePreferredJob';
import { countryPath, useActiveCountrySlug } from '../country/hooks';
import { AlsoIncluded } from './AlsoIncluded';
import { ExamSourceNote } from './ExamSourceNote';
import { JobMockTestRow } from './JobMockTestRow';
import { JobSwitcher } from './JobSwitcher';
import { PsychometricCard } from './PsychometricCard';
import { StartCard } from './StartCard';
import { InterviewCta } from '../interview/InterviewCta';
import { LICENSING_CATEGORY } from '../../components/layout/navItems';

/**
 * One job's page (`/:country/tests/jobs/:jobSlug`): every mock test under it. Landing here is what *picks* this
 * job as the "preferred" one (see `usePreferredJob.ts`), so there is no plain "back to Mock tests" link — a bare
 * one would just get redirected straight back here. "Change job" clears the preference and leaves.
 */
export function JobDetailPage() {
  const slug = useActiveCountrySlug();
  const navigate = useNavigate();
  const { jobSlug = '' } = useParams();
  const q = useQuery({ queryKey: catalogKeys.jobDetail(slug, jobSlug), queryFn: () => getJob(slug, jobSlug), staleTime: 30_000 });
  const job = q.data;
  useDocumentTitle(
    job ? `${job.exam.name} exam preparation` : null,
    job ? `Prepare for the ${job.exam.name}${job.category.slug === LICENSING_CATEGORY ? '' : ' recruitment exam'} (${job.category.name}). ${job.totalMockTests} timed mock tests${job.freeCount > 0 ? `, ${job.freeCount} free` : ''}, with an explanation for every answer.` : null,
  );

  const setPreferred = useSetPreferredJob();
  useEffect(() => {
    // The psychometric section is extra practice, not the job someone is applying for: visiting it keeps their job.
    if (job && !job.isPsychometricPrep) {
      setPreferred({ examId: job.exam.id, slug: job.exam.slug });
      rememberRecentJob({ slug: job.exam.slug, name: job.exam.name });
    }
    // Only re-run when the loaded job itself changes, not on every render of a stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.exam.id]);

  const clearPreferred = useClearPreferredJob();
  const changeJob = async () => {
    await clearPreferred();
    navigate(countryPath(slug, 'tests'), { replace: true });
  };

  if (q.isError) {
    return (
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1200px] px-4 py-8 md:px-6">
        <QueryError error={q.error} what="this job" onRetry={() => void q.refetch()} retrying={q.isFetching} />
      </main>
    );
  }

  if (!job) {
    return (
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-6 md:py-7">
        <Loader label="Loading job…" />
      </main>
    );
  }

  const deadlineLabel = jobDeadlineLabel(job.jobDeadlineAt);
  const dates = jobDatesLine(job.jobPostedAt, job.jobDeadlineAt);
  const someLocked = job.mockTests.some((t) => t.access.state === 'LOCKED');
  const licensing = job.category.slug === LICENSING_CATEGORY;

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-border bg-surface p-2 md:hidden">
        <span className="pl-2 text-[17px] font-semibold">{job.category.name}</span>
        <JobSwitcher slug={slug} currentSlug={job.exam.slug} onFindAnother={() => void changeJob()} />
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-4 px-4 pb-6 pt-[18px] md:gap-[22px] md:px-6 md:pb-16 md:pt-7">
        <nav aria-label="Breadcrumb" className="hidden items-center justify-between gap-3 text-sm text-muted md:flex dark:text-night-muted">
          <span>
            <Link to={countryPath(slug)} className="text-muted underline hover:text-ink dark:text-night-muted">
              Home
            </Link>{' '}
            › {job.category.name} › {job.exam.name}
          </span>
          <JobSwitcher slug={slug} currentSlug={job.exam.slug} onFindAnother={() => void changeJob()} />
        </nav>

        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">{job.category.name}</Badge>
            {deadlineLabel && <Badge tone={deadlineLabel.closed ? 'neutral' : 'brand'}>{deadlineLabel.text}</Badge>}
          </div>
          <h1 className="m-0 text-[22px] font-bold leading-[1.2] tracking-[-0.02em] text-heading md:text-2xl dark:text-night-heading">{job.exam.name}</h1>
          {dates && <p className="m-0 text-sm font-semibold text-ink-2 dark:text-night-muted">MIFOTRA posting: {dates}</p>}
          <p className="m-0 max-w-[44em] text-base leading-[1.55] text-ink-2 md:text-[17px]">
            {licensing
              ? <>Prepare for your licensing exam with {plural(job.totalMockTests, 'practice test')} in the exam&rsquo;s format.</>
              : <>Prepare for your recruitment exam with {plural(job.totalMockTests, 'practice test')} for this position.</>}
          </p>
        </div>

        <StartCard slug={slug} tests={job.mockTests} />

        <div className="flex flex-col gap-3 md:gap-3.5">
          {job.mockTests.map((t) => (
            <JobMockTestRow key={t.id} slug={slug} test={t} />
          ))}
        </div>

        {!job.isPsychometricPrep && !licensing && <InterviewCta slug={slug} jobSlug={job.exam.slug} jobName={job.exam.name} />}
        {job.psychometricPrep && !licensing && <PsychometricCard slug={slug} prep={job.psychometricPrep} />}
        <ExamSourceNote jobName={job.exam.name} psychometric={job.isPsychometricPrep} licensing={licensing} countrySlug={slug} />
        {someLocked && <AlsoIncluded slug={slug} currentJobSlug={job.exam.slug} title="Full Access also opens" />}
      </main>
    </div>
  );
}
