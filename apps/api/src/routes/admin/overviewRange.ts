import { badRequest } from '../../http/errors';
import { addDays, startOfDayUtc } from './util';

/**
 * The time window the admin Overview covers. The admin picks one of these; every number and the chart follow it.
 * Days are UTC days, like the rest of the Overview. `until` is exclusive (the start of the day after the last one shown).
 */
export const PERIODS = ['today', '7d', '30d', '1y', 'all', 'custom'] as const;
export type Period = (typeof PERIODS)[number];
export type ChartUnit = 'day' | 'week' | 'month';

export interface OverviewRange {
  period: Period;
  /** null = from the very beginning (the "All time" period), before the earliest record is known */
  from: Date | null;
  until: Date;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function parseDay(value: string | undefined, name: string): Date {
  if (!value || !DAY.test(value)) throw badRequest('invalid_date_range', { field: name });
  const d = new Date(`${value}T00:00:00Z`);
  // new Date('2026-02-31') rolls over; refuse it instead of silently showing March
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw badRequest('invalid_date_range', { field: name });
  return d;
}

export function resolveRange(period: Period, now: Date, custom: { from?: string; to?: string } = {}): OverviewRange {
  const today = startOfDayUtc(now);
  const tomorrow = addDays(today, 1);
  switch (period) {
    case 'today': return { period, from: today, until: tomorrow };
    case '7d': return { period, from: addDays(today, -6), until: tomorrow };
    case '30d': return { period, from: addDays(today, -29), until: tomorrow };
    case '1y': return { period, from: addDays(today, -364), until: tomorrow };
    case 'all': return { period, from: null, until: tomorrow };
    case 'custom': {
      const from = parseDay(custom.from, 'from');
      const to = parseDay(custom.to, 'to');
      if (to < from) throw badRequest('invalid_date_range', { field: 'to' });
      // Nothing exists in the future: a "to" date after today just means "until now"
      return { period, from, until: new Date(Math.min(addDays(to, 1).getTime(), tomorrow.getTime())) };
    }
  }
}

/** Many days: one bar a day. Up to about a year: one bar a week. Longer: one bar a month. Never more than about 60 bars. */
export function chartUnitFor(from: Date, until: Date): ChartUnit {
  const days = Math.round((until.getTime() - from.getTime()) / 86_400_000);
  if (days <= 62) return 'day';
  if (days <= 366) return 'week';
  return 'month';
}

const startOfMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const addMonths = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));

/** The first day of every bar, in order. A week starts on the range's first day; a month on the 1st. */
export function chartBucketStarts(from: Date, until: Date, unit: ChartUnit): Date[] {
  const out: Date[] = [];
  if (unit === 'month') {
    for (let d = startOfMonth(from); d < until; d = addMonths(d, 1)) out.push(d);
    return out;
  }
  const step = unit === 'week' ? 7 : 1;
  for (let d = from; d < until; d = addDays(d, step)) out.push(d);
  return out;
}

/** Which bar a moment falls in (-1 if none). `starts` is ascending. */
export function bucketIndex(starts: Date[], at: Date): number {
  const t = at.getTime();
  if (starts.length === 0 || t < starts[0]!.getTime()) return -1;
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]!.getTime() <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
