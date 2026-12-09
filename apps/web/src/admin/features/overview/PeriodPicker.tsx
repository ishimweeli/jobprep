import { useState } from 'react';
import type { OverviewPeriod, OverviewWindow } from '../../api/types';
import { FilterChips, INPUT } from '../../components/ui';
import { cx } from '../../lib/cx';
import { PERIOD_OPTIONS } from './overviewModel';

/**
 * "Show": Today, 7 days, 1 month, 1 year, All time, or two dates of the admin's own.
 * Picking "Custom" opens the two date boxes; nothing is asked of the server until both dates make sense.
 */
export function PeriodPicker({ value, today, phone, onChange }: {
  value: OverviewWindow;
  /** The last day that can be chosen (YYYY-MM-DD): nothing happens in the future. */
  today: string;
  phone: boolean;
  onChange: (w: OverviewWindow) => void;
}) {
  const [picking, setPicking] = useState(value.period === 'custom');
  const [from, setFrom] = useState(value.from ?? '');
  const [to, setTo] = useState(value.to ?? '');
  const backwards = !!from && !!to && from > to;

  const pick = (v: string) => {    if (v === 'custom') {
      setPicking(true);
      if (from && to && !backwards) onChange({ period: 'custom', from, to });
      return;
    }
    setPicking(false);
    onChange({ period: v as OverviewPeriod });
  };

  const edit = (next: { from?: string; to?: string }) => {
    const f = next.from ?? from;
    const t = next.to ?? to;
    if (next.from !== undefined) setFrom(next.from);
    if (next.to !== undefined) setTo(next.to);
    if (f && t && f <= t) onChange({ period: 'custom', from: f, to: t });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <FilterChips label="Show" items={PERIOD_OPTIONS} value={picking ? 'custom' : value.period} onPick={pick} scroll={phone} />
      {picking && (
        <div className={cx('flex flex-wrap items-end gap-3', phone && 'gap-2')}>
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted">
            From
            <input type="date" value={from} max={to || today} onChange={(e) => edit({ from: e.target.value })} className={cx(INPUT, 'w-[170px] font-normal')} />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted">
            To
            <input type="date" value={to} min={from || undefined} max={today} onChange={(e) => edit({ to: e.target.value })} className={cx(INPUT, 'w-[170px] font-normal')} />
          </label>
          {backwards && <p role="alert" className="m-0 pb-2.5 text-sm text-[#B3261E]">“From” must be on or before “To”.</p>}
          {!backwards && (!from || !to) && <p className="m-0 pb-2.5 text-sm text-muted">Choose both dates.</p>}
        </div>
      )}
    </div>
  );
}
