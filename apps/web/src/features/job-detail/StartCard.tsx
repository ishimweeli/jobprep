import { Link } from 'react-router-dom';
import type { JobMockTestCard } from '../../api/types';
import { buttonClasses } from '../../components/Button';
import { plural } from '../../lib/format';
import { countryPath } from '../country/hooks';
import { startPlan } from './startPlan';

/**
 * The top of a job page: the one next step ("Start Mock Exam 1 free", "Continue with Mock Exam 3") and, once
 * someone has started, "2 of 10 done · best 65%". It goes straight to the start screen, one tap fewer.
 */
export function StartCard({ slug, tests }: { slug: string; tests: JobMockTestCard[] }) {
  const plan = startPlan(tests);
  if (!plan) return null;
  const first = plan.next;
  const to = plan.kind === 'unlock' ? countryPath(slug, 'tests', first.slug) : countryPath(slug, 'tests', first.slug, 'start');
  const started = plan.done > 0;
  const pct = Math.round((plan.done / plan.total) * 100);

  return (
    <section aria-label="Your next step" className="flex flex-col gap-3 rounded-card border-2 border-brand bg-brand-softer p-4 md:flex-row md:items-center md:justify-between md:gap-6 md:p-5">
      <div className="flex min-w-0 flex-col gap-2">
        {started ? (
          <>
            <p className="m-0 text-base font-semibold text-ink md:text-[17px]">
              {plan.done} of {plural(plan.total, 'mock exam')} done{plan.bestPercent !== null && <> · best score {plan.bestPercent}%</>}
            </p>
            <div
              role="progressbar"
              aria-label="Mock exams done"
              aria-valuemin={0}
              aria-valuemax={plan.total}
              aria-valuenow={plan.done}
              className="h-2 w-full max-w-[360px] overflow-hidden rounded-pill bg-surface"
            >
              <div className="h-full rounded-pill bg-brand" style={{ width: `${pct}%` }} />
            </div>
            <p className="m-0 text-sm text-ink-2">
              {plan.kind === 'retake' ? 'You have done them all. Retake your weakest one to lift your score.' : 'Keep going: each mock shows which topics to practise next.'}
            </p>
          </>
        ) : (
          <>
            <p className="m-0 text-base font-semibold text-ink md:text-[17px]">Not sure where to begin? Start here.</p>
            <p className="m-0 text-sm leading-normal text-ink-2 md:text-[15px]">
              {plural(first.questionCount, 'question')}, {first.durationMinutes} minutes. Your score is only for you, and every answer is explained at the end.
            </p>
          </>
        )}
      </div>
      <Link to={to} className={buttonClasses({ variant: 'primary', size: 'lg', className: 'flex-none' })}>
        {plan.label}
      </Link>
    </section>
  );
}
