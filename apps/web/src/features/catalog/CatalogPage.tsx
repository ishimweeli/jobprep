import { ArrowLeft, Search, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { recordSearchMiss } from '../../api/catalog';
import type { CatalogFacets, JobCatalogResponse } from '../../api/types';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { Dialog } from '../../components/Dialog';
import { QueryError, Loader } from '../../components/states';
import { useSession } from '../auth/session';
import {
  activeSheetFilterCount,
  applyFilterChange,
  EMPTY_FILTERS,
  filtersToSearchParams,
  parseFilters,
  type CatalogFilters,
} from '../../lib/catalogFilters';
import { cx } from '../../lib/cx';
import { plural } from '../../lib/format';
import { hasPushedThisSession } from '../../lib/navigationHistory';
import { getRecentJobs } from '../../lib/recentJobs';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { countryPath, useActiveCountrySlug } from '../country/hooks';
import { FilterPanel, SORT_OPTIONS } from './FilterPanel';
import { JobResultCard } from './JobResultCard';
import { useJobCatalog } from './jobQueries';
import { NoMatch } from './NoMatch';
import { Pagination } from './Pagination';
import { PsychometricCard } from '../job-detail/PsychometricCard';
import { usePreferredJobSlug } from './usePreferredJob';

/** Exam discovery, job-first: one card per job, each linking to its own page with every mock test under it. */
export function CatalogPage() {
  const slug = useActiveCountrySlug();
  const { user, isLoading: sessionLoading } = useSession();
  const { slug: preferredSlug, isLoading: preferredLoading } = usePreferredJobSlug();
  const navigationType = useNavigationType();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(params), [params]);
  const [qInput, setQInput] = useState(filters.q);
  const [sheet, setSheet] = useState(false);
  const catalog = useJobCatalog(slug, filters);
  const data = catalog.data;

  const update = useCallback(
    (patch: Partial<CatalogFilters>, opts: { replace?: boolean } = {}) => {
      setParams(filtersToSearchParams(applyFilterChange(filters, patch)), { replace: opts.replace });
    },
    [filters, setParams],
  );

  // URL -> input (e.g. a popular-search link while already on this page).
  useEffect(() => {
    setQInput(filters.q);
  }, [filters.q]);

  // input -> URL, debounced, replacing history so back does not step through every keystroke.
  useEffect(() => {
    if (qInput.trim() === filters.q.trim()) return;
    const id = setTimeout(() => update({ q: qInput }, { replace: true }), 350);
    return () => clearTimeout(id);
  }, [qInput, filters.q, update]);

  // New page -> back to the top of the results.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
  }, [filters.page]);

  // A page past the end (an old link, or fewer jobs than when it was shared) -> the last page that has jobs.
  useEffect(() => {
    if (data && !catalog.isFetching && data.results.length === 0 && data.total > 0) {
      update({ page: Math.ceil(data.total / data.pageSize) }, { replace: true });
    }
  }, [data, catalog.isFetching, update]);

  // A search that found no job, sent once the person has stopped typing for 2 s (so half-typed words are not
  // counted): the admin's "Searches with no match". Each search once per visit.
  const logged = useRef(new Set<string>());
  useEffect(() => {
    const q = filters.q.trim();
    if (!data || catalog.isFetching || catalog.isPlaceholderData || !data.canRequestExam || q.length < 2 || qInput.trim() !== q) return;
    const key = q.toLowerCase();
    if (logged.current.has(key)) return;
    const id = setTimeout(() => {
      logged.current.add(key);
      recordSearchMiss(slug, { query: q, suggested: data.suggestions?.length ?? 0 }).catch(() => {});
    }, 2000);
    return () => clearTimeout(id);
  }, [data, catalog.isFetching, catalog.isPlaceholderData, filters.q, qInput, slug]);

  const commitSearch = () => update({ q: qInput }, { replace: true });
  const clearAll = () => {
    setQInput('');
    setParams(filtersToSearchParams(EMPTY_FILTERS));
  };
  const sheetCount = activeSheetFilterCount(filters);
  const catName = data?.facets.categories.find((c) => c.slug === filters.category)?.name;
  useDocumentTitle(
    catName ? `${catName} mock tests` : 'MIFOTRA mock tests and past-paper practice',
    `Browse timed mock tests for ${catName ?? 'Rwanda public-service'} job exams. Pick your MIFOTRA position, practise real exam formats and review every answer.`,
  );

  // A saved job (server-side for a signed-in user, localStorage for a guest) opens straight to its page;
  // "Change job" there is what brings someone back here. See `usePreferredJob.ts`. Browser Back out of that
  // job page is also a POP landing here, so it's excluded too — otherwise Back would just bounce right back.
  const isBackNavigation = navigationType === 'POP' && hasPushedThisSession();
  if (user && (sessionLoading || preferredLoading)) return <Loader label="Loading…" />;
  // A category opened on purpose (e.g. "Licensing exams" in the nav) or a search typed on purpose (the home page search)
  // shows that, not the saved job: otherwise a search would bounce straight back to the old job.
  if (preferredSlug && !isBackNavigation && !filters.category && !filters.q.trim()) return <Navigate to={countryPath(slug, 'tests', 'jobs', preferredSlug)} replace />;

  return (
    <div>
      {/* Phone header: back, title, search + Filters, category chips */}
      {/* Sticks just below the top bar: the 56px phone app bar when signed in, the 48px dark mode / language bar for guests. */}
      <header className={`sticky ${user ? 'top-14' : 'top-12'} z-20 flex flex-col gap-2.5 border-b border-border bg-surface px-4 pb-3 pt-2 md:hidden`}>
        {!user && (
          <div className="flex items-center gap-1">
            <Link to={countryPath(slug)} aria-label="Back to home" className="-ml-3 inline-flex h-11 w-11 items-center justify-center text-ink no-underline hover:text-ink">
              <ArrowLeft size={22} aria-hidden="true" />
            </Link>
            <h1 className="m-0 text-[19px] font-bold">Find your mock test</h1>
          </div>
        )}
        <div role="search" className="flex gap-2">
          <SearchBox id="catalog-q-phone" value={qInput} onChange={setQInput} onSubmit={commitSearch} placeholder="Job title or subject" label="Search job title or subject" compact />
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-haspopup="dialog"
            className="inline-flex h-12 flex-none items-center gap-1.5 rounded-control border border-input-border bg-surface px-3.5 text-[15px] font-semibold text-ink"
          >
            <SlidersHorizontal size={18} strokeWidth={2.2} aria-hidden="true" />
            Filters{sheetCount > 0 ? ` (${sheetCount})` : ''}
          </button>
        </div>
        <CategoryChips filters={filters} facets={data?.facets} onPick={(c) => update({ category: c })} compact />
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-[1200px] flex-col gap-3 px-4 pb-6 pt-3.5 md:px-6 md:pb-10">
        {/* Desktop heading, search and chips: kept short so the jobs start high on the screen */}
        <div className="hidden items-center gap-4 md:flex">
          <h1 className="m-0 flex-none text-xl font-bold tracking-[-0.01em] text-heading dark:text-night-heading">Find your mock test</h1>
          <div role="search" className="flex min-w-0 flex-1">
            <SearchBox
              id="catalog-q"
              value={qInput}
              onChange={setQInput}
              onSubmit={commitSearch}
              placeholder="Search job title, subject or exam — e.g. Accountant"
              label="Search by job title, subject or exam"
              icon
            />
          </div>
          <label className="flex flex-none items-center gap-2 text-sm text-ink-2">
            Sort
            <select
              value={filters.sort}
              onChange={(e) => update({ sort: e.target.value as CatalogFilters['sort'] })}
              className="h-10 rounded-control border border-input-border bg-surface px-2 text-sm text-ink"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="hidden min-w-0 flex-1 md:block">
            <CategoryChips filters={filters} facets={data?.facets} onPick={(c) => update({ category: c })} dense />
          </div>
          <p aria-live="polite" className="m-0 text-sm font-semibold text-ink-2 md:max-w-[30%] md:flex-none md:text-right md:text-[13px]" data-testid="result-count">
            {data ? (
              <>
                <strong className="text-ink md:font-semibold">{plural(data.total, 'job')}</strong>
                <span className="hidden md:inline"> {scopeText(filters, catName)}</span>
              </>
            ) : (
              <span>{catalog.isError ? '' : 'Loading…'}</span>
            )}
          </p>
        </div>

        {!filters.q.trim() && !filters.category && <RecentJobs slug={slug} />}

        {data?.psychometricPrep && <PsychometricCard slug={slug} prep={data.psychometricPrep} compact />}

        <div className="flex flex-col gap-6 md:flex-row md:flex-wrap md:items-start md:gap-4">
          <aside aria-label="Filters" className="hidden min-w-0 max-w-full flex-[1_1_220px] rounded-card border border-border bg-surface p-4 md:block dark:border-night-border dark:bg-night-surface">
            <FilterPanel filters={filters} facets={data?.facets} onChange={(p) => update(p)} variant="aside" idPrefix="f" />
          </aside>

          <section aria-labelledby="results-heading" className="flex min-w-0 flex-col gap-3.5 md:flex-[999_1_480px] md:gap-3">
            <h2 id="results-heading" className="sr-only">
              Search results
            </h2>
            <Results
              slug={slug}
              filters={filters}
              data={data}
              isError={catalog.isError}
              error={catalog.error}
              isFetching={catalog.isFetching}
              onRetry={() => void catalog.refetch()}
              onClear={clearAll}
              onBrowse={(category) => {
                setQInput('');
                update({ q: '', category });
              }}
              onPage={(page) => update({ page })}
            />

          </section>
        </div>
      </main>

      <Dialog
        open={sheet}
        onClose={() => setSheet(false)}
        title="Filters"
        variant="sheet"
        headerAction={
          <button
            type="button"
            onClick={() => setParams(filtersToSearchParams({ ...EMPTY_FILTERS, q: filters.q, category: filters.category }))}
            className="min-h-[44px] bg-transparent px-2 text-[15px] font-semibold text-brand"
          >
            Reset
          </button>
        }
      >
        <div className="flex flex-col gap-4">
          <FilterPanel filters={filters} facets={data?.facets} onChange={(p) => update(p, { replace: true })} variant="sheet" idPrefix="sheet" />
          <Button variant="primary" size="lg" block onClick={() => setSheet(false)} data-testid="show-results">
            Show {data?.total ?? 0} results
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function scopeText(f: CatalogFilters, categoryName: string | undefined): string {
  const parts: string[] = [];
  if (f.q.trim()) parts.push(`for “${f.q.trim()}”`);
  if (f.category) parts.push(`in ${categoryName ?? f.category}`);
  else if (!f.q.trim()) parts.push('in all categories');
  return parts.join(' ');
}

function SearchBox({
  id,
  value,
  onChange,
  onSubmit,
  placeholder,
  label,
  icon,
  compact,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  placeholder: string;
  label: string;
  icon?: boolean;
  compact?: boolean;
}) {
  return (
    <form
      className="relative min-w-0 flex-1 md:flex-[1_1_420px]"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {icon && <Search size={16} strokeWidth={2.2} className="pointer-events-none absolute left-3 top-3 text-muted" aria-hidden="true" />}
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        className={cx(
          'w-full rounded-control border border-input-border bg-surface text-ink placeholder:text-muted',
          compact ? 'h-12 px-3.5 text-base' : 'h-10 pl-9 pr-3 text-sm',
        )}
      />
    </form>
  );
}

function CategoryChips({
  filters,
  facets,
  onPick,
  compact,
  dense,
}: {
  filters: CatalogFilters;
  facets: CatalogFacets | undefined;
  onPick: (slug: string) => void;
  compact?: boolean;
  dense?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Job category"
      className={cx(compact ? 'scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5' : dense ? 'flex flex-wrap gap-1.5' : 'flex flex-wrap gap-2')}
    >
      <Chip compact={compact} dense={dense} pressed={!filters.category} onClick={() => onPick('')}>
        All
      </Chip>
      {facets
        ? facets.categories
            // No jobs yet: no chip. It appears by itself once the category has a published mock. A category opened by
            // link keeps its chip, so the visitor can see what is selected.
            .filter((c) => c.count > 0 || c.slug === filters.category)
            .map((c) => (
              <Chip key={c.slug} compact={compact} dense={dense} pressed={filters.category === c.slug} onClick={() => onPick(c.slug)}>
                {c.name}
              </Chip>
            ))
        : null}
    </div>
  );
}

function Results({
  slug,
  filters,
  data,
  isError,
  error,
  isFetching,
  onRetry,
  onClear,
  onBrowse,
  onPage,
}: {
  slug: string;
  filters: CatalogFilters;
  data: JobCatalogResponse | undefined;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  onRetry: () => void;
  onClear: () => void;
  onBrowse: (category: string) => void;
  onPage: (page: number) => void;
}) {
  if (!data) {
    return isError ? (
      <QueryError error={error} what="the jobs" onRetry={onRetry} retrying={isFetching} />
    ) : (
      <Loader label="Loading jobs…" />
    );
  }
  if (data.empty) return <NoMatch slug={slug} q={filters.q.trim()} data={data} onClear={onClear} onBrowse={onBrowse} />;
  return (
    <>
      {isError && <QueryError error={error} what="the jobs" onRetry={onRetry} retrying={isFetching} />}
      <div className={cx('flex flex-col gap-2.5', isFetching && 'opacity-60')} aria-busy={isFetching}>
        {data.results.map((j) => (
          <JobResultCard key={j.examId} slug={slug} job={j} />
        ))}
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} itemLabel="job" onPage={onPage} />
    </>
  );
}

/** "Your recent jobs": back to a job opened lately in one tap, above the full list. Nothing when there are none. */
function RecentJobs({ slug }: { slug: string }) {
  const recents = getRecentJobs(slug);
  if (recents.length === 0) return null;
  return (
    <nav aria-label="Your recent jobs" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold text-ink-2">Your recent jobs:</span>
      {recents.map((j) => (
        <Link
          key={j.slug}
          to={countryPath(slug, 'tests', 'jobs', j.slug)}
          className="inline-flex min-h-[40px] items-center rounded-pill border border-border-strong bg-surface px-3.5 text-sm font-semibold text-ink no-underline hover:bg-soft hover:text-ink"
        >
          {j.name}
        </Link>
      ))}
    </nav>
  );
}
