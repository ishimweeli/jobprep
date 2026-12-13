import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { catalogKeys, suggestJobs } from '../../api/catalog';
import type { JobSuggestion } from '../../api/types';
import { cx } from '../../lib/cx';
import { plural } from '../../lib/format';
import { countryPath } from '../country/hooks';

/** The typed text, once it has stopped changing for `ms`. */
function useSettled(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

/**
 * The home page search box with job suggestions under it as people type, so a typo or another name for the job
 * ("exectif secretary") shows the right job before they press search. Arrow keys and Enter pick one; Enter with
 * nothing picked searches as before.
 */
export function JobSuggestBox({
  id,
  slug,
  value,
  onChange,
  placeholder,
  className,
}: {
  id: string;
  slug: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) {
  const navigate = useNavigate();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = useSettled(value.trim(), 200);
  const suggest = useQuery({
    queryKey: catalogKeys.jobSuggest(slug, q.toLowerCase()),
    queryFn: () => suggestJobs(slug, q),
    enabled: q.length >= 2,
    staleTime: 60_000,
  });
  const items: JobSuggestion[] = q.length >= 2 ? (suggest.data ?? []) : [];
  const shown = open && items.length > 0;
  const onlyClosest = items.length > 0 && items.every((i) => i.match === 'closest');

  useEffect(() => setActive(-1), [q]);

  const pick = (s: JobSuggestion) => {
    setOpen(false);
    navigate(countryPath(slug, 'tests', 'jobs', s.slug));
  };

  return (
    <div className={cx('relative', className)}>
      <input
        id={id}
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!shown) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => (a + 1) % items.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
          } else if (e.key === 'Enter' && active >= 0) {
            e.preventDefault();
            pick(items[active]!);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        className="h-12 w-full min-w-0 rounded-control border border-input-border bg-surface px-3.5 text-base text-ink placeholder:text-muted md:h-11 md:px-4"
      />
      {shown && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-card border border-border bg-surface shadow-modal">
          {onlyClosest && <p className="m-0 border-b border-border px-3.5 py-2 text-[13px] font-semibold text-muted">No exact match. Closest jobs we have:</p>}
          <ul id={listId} role="listbox" aria-label="Suggested jobs" className="m-0 max-h-[60vh] list-none overflow-y-auto p-1">
            {items.map((s, i) => (
              <li
                key={s.slug}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // mousedown, not click: the input's blur would close the list first.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
                onMouseEnter={() => setActive(i)}
                className={cx('flex cursor-pointer flex-col gap-0.5 rounded-control px-3 py-2.5', i === active && 'bg-soft')}
              >
                <span className="text-[15px] font-semibold text-ink">{s.name}</span>
                <span className="text-[13px] text-muted">
                  {s.category.name} · {plural(s.mockTestCount, 'mock exam')}
                  {s.freeCount > 0 && <> · {s.freeCount} free</>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
