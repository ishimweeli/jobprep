import { useState } from 'react';
import type { JobCatalogResponse } from '../../api/types';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { JobResultCard } from './JobResultCard';
import { RequestExamDialog } from './RequestExamDialog';

/**
 * A search that fits no job. Most of these were jobs we have under another name or spelling, so it first shows the
 * closest job names, then jobs whose exams ask about those words, and only then "Request this exam". People who
 * do not know the exact title can pick their field instead.
 */
export function NoMatch({
  slug,
  q,
  data,
  onClear,
  onBrowse,
}: {
  slug: string;
  q: string;
  data: JobCatalogResponse;
  onClear: () => void;
  onBrowse: (category: string) => void;
}) {
  const [requesting, setRequesting] = useState(false);
  const closest = data.suggestions ?? [];
  const subjects = data.subjectMatches ?? [];
  const fields = data.facets.categories.filter((c) => c.count > 0);

  if (!q) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-4 py-10 text-center">
        <h2 className="m-0 text-lg">No jobs match these filters yet</h2>
        <p className="m-0 text-[15px] text-ink-2">Try removing a filter to see more jobs.</p>
        <Button variant="secondary" size="sm" onClick={onClear}>
          Clear filters
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" data-testid="no-match">
      <div className="flex flex-col gap-1.5 rounded-card border border-border bg-surface p-4 md:p-5">
        <h2 className="m-0 text-lg md:text-xl">No job called &ldquo;{q}&rdquo; yet</h2>
        <p className="m-0 text-[15px] leading-normal text-ink-2">
          {closest.length > 0 || subjects.length > 0
            ? 'Check the jobs below: yours may have a slightly different name.'
            : 'Check the spelling, try fewer words, or pick your field below.'}
        </p>
      </div>

      {closest.length > 0 && (
        <section aria-labelledby="closest-heading" className="flex flex-col gap-2.5">
          <h3 id="closest-heading" className="m-0 text-base">Closest jobs we have</h3>
          {closest.map((j) => (
            <JobResultCard key={j.examId} slug={slug} job={j} />
          ))}
        </section>
      )}

      {subjects.length > 0 && (
        <section aria-labelledby="subject-heading" className="flex flex-col gap-2.5">
          <h3 id="subject-heading" className="m-0 text-base">Exams with questions on &ldquo;{q}&rdquo;</h3>
          {subjects.map((j) => (
            <JobResultCard key={j.examId} slug={slug} job={j} />
          ))}
        </section>
      )}

      <section aria-labelledby="request-heading" className="flex flex-col gap-3 rounded-card border border-dashed border-input-border bg-surface p-4 md:p-5">
        <h3 id="request-heading" className="m-0 text-base">Still not your job?</h3>
        <p className="m-0 text-[15px] leading-normal text-ink-2">Tell us which exam you are preparing for. We email you when it is added.</p>
        <div className="flex flex-wrap gap-2.5">
          {data.canRequestExam && (
            <Button variant="primary" size="md" aria-haspopup="dialog" onClick={() => setRequesting(true)}>
              Request this exam
            </Button>
          )}
          <Button variant="ghost" size="md" onClick={onClear}>
            Clear search
          </Button>
        </div>
        {fields.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <p className="m-0 text-sm font-semibold text-ink-2">Not sure of the job title? Browse by field:</p>
            <div role="group" aria-label="Browse by field" className="flex flex-wrap gap-2">
              {fields.map((c) => (
                <Chip key={c.slug} pressed={false} onClick={() => onBrowse(c.slug)}>
                  {c.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </section>
      <RequestExamDialog open={requesting} onClose={() => setRequesting(false)} slug={slug} initialQuery={q} />
    </div>
  );
}
