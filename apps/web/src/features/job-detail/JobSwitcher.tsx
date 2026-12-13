import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button';
import { getRecentJobs } from '../../lib/recentJobs';
import { countryPath } from '../country/hooks';

/**
 * "Change job": with no other recent job it goes straight to the list, as before. With some, it opens a short menu of
 * them, so moving between the two or three jobs someone prepares for is one tap, plus "Find another job".
 */
export function JobSwitcher({ slug, currentSlug, onFindAnother }: { slug: string; currentSlug: string; onFindAnother: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const recents = getRecentJobs(slug, currentSlug);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  // Leaving for another job closes the menu.
  useEffect(() => setOpen(false), [currentSlug]);

  if (recents.length === 0) {
    return (
      <Button variant="neutral" size="sm" onClick={onFindAnother}>
        Change job
      </Button>
    );
  }
  return (
    <div ref={box} className="relative">
      <Button variant="neutral" size="sm" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)}>
        Change job
        <ChevronDown size={16} strokeWidth={2.4} aria-hidden="true" />
      </Button>
      {open && (
        <div id={menuId} className="absolute right-0 top-full z-30 mt-1.5 flex w-[min(320px,calc(100vw-32px))] flex-col rounded-card border border-border bg-surface p-1.5 shadow-modal">
          <p className="m-0 px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Your recent jobs</p>
          <ul className="m-0 list-none p-0">
            {recents.map((j) => (
              <li key={j.slug}>
                <Link
                  to={countryPath(slug, 'tests', 'jobs', j.slug)}
                  className="flex min-h-touch items-center rounded-control px-3 py-2 text-[15px] font-semibold text-ink no-underline hover:bg-soft hover:text-ink"
                >
                  {j.name}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-border pt-1">
            <button
              type="button"
              onClick={onFindAnother}
              className="flex min-h-touch w-full cursor-pointer items-center rounded-control bg-transparent px-3 py-2 text-left text-[15px] font-semibold text-brand hover:bg-soft"
            >
              Find another job
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
