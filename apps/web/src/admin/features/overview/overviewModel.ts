import type { Overview, OverviewPeriod, OverviewWindow } from '../../api/types';
import { formatCount, formatDay, formatDayYear, formatTotals, plural, providerName } from '../../lib/format';

/** The Overview's cards as plain data (AdminOverview.dc, AdminOverviewPhone.dc): copy from the artboards, numbers from the API. */

// ── The time window (the "Show" control): kept in the address, so a link or a refresh keeps it.
export const PERIOD_OPTIONS: { value: OverviewPeriod; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '1 month' },
  { value: '1y', label: '1 year' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom' },
];

const PERIODS = PERIOD_OPTIONS.map((p) => p.value);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const DEFAULT_PERIOD: OverviewPeriod = '30d';

/** `?period=1y`, or `?period=custom&from=2026-10-01&to=2026-10-31`. A custom period without two good dates falls back to the default. */
export function parseWindow(sp: URLSearchParams): OverviewWindow {
  const p = sp.get('period') as OverviewPeriod | null;
  if (!p || !PERIODS.includes(p)) return { period: DEFAULT_PERIOD };
  if (p !== 'custom') return { period: p };
  const from = sp.get('from') ?? '';
  const to = sp.get('to') ?? '';
  return DAY.test(from) && DAY.test(to) && from <= to ? { period: 'custom', from, to } : { period: DEFAULT_PERIOD };
}

/** The query string for a window; the default is left out so the plain /admin address stays clean. */
export function windowSearch(w: OverviewWindow): string {
  if (w.period === DEFAULT_PERIOD) return '';
  const sp = new URLSearchParams({ period: w.period });
  if (w.period === 'custom' && w.from && w.to) {
    sp.set('from', w.from);
    sp.set('to', w.to);
  }
  return `?${sp.toString()}`;
}

const at = (day: string) => `${day}T12:00:00Z`;

/** What the window is called in headings: "last 30 days", "all time", "12 Oct 2026 – 8 Dec 2026". */
export function periodNoun(range: Overview['range']): string {
  switch (range.period) {
    case 'today': return 'today';
    case '7d': return 'last 7 days';
    case '30d': return 'last 30 days';
    case '1y': return 'last year';
    case 'all': return 'all time';
    case 'custom': return range.from === range.to ? formatDayYear(at(range.from)) : `${formatDayYear(at(range.from))} – ${formatDayYear(at(range.to))}`;
  }
}

/** The window as read out loud in a sentence: "today", "all time", "the last 30 days", "12 Oct 2026 – 8 Dec 2026". */
export function periodSpan(range: Overview['range']): string {
  return range.period === 'today' || range.period === 'all' || range.period === 'custom' ? periodNoun(range) : `the ${periodNoun(range)}`;
}

/** The three dates under the chart (first bar, middle bar, last bar): days as "8 Dec", months as "Dec 2026". */
export function chartAxis(chart: Overview['chart']): string[] {
  const n = chart.starts.length;
  if (n === 0) return [];
  const picks = n === 1 ? [0] : n === 2 ? [0, 1] : [0, Math.floor((n - 1) / 2), n - 1];
  return picks.map((i) => barLabel(chart.unit, chart.starts[i]!));
}

/** The name of one bar from its first day (YYYY-MM-DD): "8 Dec", "8 Dec 2026" (a week), "Dec 2026" (a month). */
export function barLabel(unit: Overview['chart']['unit'], day: string): string {
  if (unit === 'month') return new Date(at(day)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  return unit === 'week' ? formatDayYear(at(day)) : formatDay(at(day));
}

/** "+9 today", "+57 in the last 30 days", "since the start": the line under a number that is counted inside the window. */
function within(range: Overview['range']): string {
  switch (range.period) {
    case 'today': return 'today';
    case 'all': return 'since the start';
    case 'custom': return range.from === range.to ? `on ${formatDayYear(at(range.from))}` : 'in these dates';
    default: return `in the ${periodNoun(range)}`;
  }
}

export interface Kpi { label: string; value: string; delta: string; good: boolean; /** Where the card goes, when it can */ to?: string }

export function buildKpis(o: Overview, phone: boolean): Kpi[] {
  const k = o.kpis;
  const r = o.range;
  const payments = k.revenue.reduce((n, x) => n + x.payments, 0);
  const noun = periodNoun(r);
  return [
    {
      label: 'Registered users', value: formatCount(k.registeredUsers),
      delta: r.period === 'all' ? 'all of them' : `+${formatCount(k.newUsers)} ${within(r)}`, good: true, to: '/admin/users',
    },
    { label: phone ? 'Full Access active' : 'Full Access active now', value: formatCount(k.fullAccessActive), delta: `${formatCount(k.payments)} new ${within(r)}`, good: true, to: '/admin/users?filter=active' },
    { label: `Revenue · ${noun}`, value: formatTotals(k.revenue), delta: plural(payments, 'payment'), good: false, to: '/admin/payments?status=paid' },
    {
      label: `${phone ? 'Tests taken' : 'Mock tests taken'} · ${noun}`,
      value: formatCount(k.testsStarted),
      delta: k.testsCompletedPercent === null ? '' : `${k.testsCompletedPercent}% completed`,
      good: false,
    },
  ];
}

export interface Alert { key: string; title: string; meta: string; action: string; to: string; dot: string }

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/**
 * "Needs attention": stuck payments, reported questions, the top exam request. The artboard's "support requests"
 * row has no data source in the API, so it is not here.
 */
export function buildAlerts(o: Overview, phone: boolean): Alert[] {
  const a = o.needsAttention;
  const out: Alert[] = [];
  const stuck = a.stuckPayments;
  if (stuck.count > 0) {
    const where = stuck.oldestProvider ? `${providerName(stuck.oldestProvider)} · ` : '';
    out.push({
      key: 'stuck',
      title: phone
        ? `${stuck.count} ${stuck.count === 1 ? 'payment' : 'payments'} pending over ${stuck.thresholdMinutes} min`
        : `${stuck.count} ${stuck.count === 1 ? 'payment' : 'payments'} pending over ${stuck.thresholdMinutes} minutes`,
      meta: stuck.oldestMinutes === null ? '' : phone ? `Oldest ${stuck.oldestMinutes} min ago` : `${where}oldest ${stuck.oldestMinutes} min ago`,
      action: 'Review',
      to: '/admin/payments?stuck=true',
      dot: '#8A5300',
    });
  }
  const rep = a.reportedQuestions;
  if (rep.count > 0) {
    out.push({
      key: 'reports',
      title: phone ? `${rep.count} ${rep.count === 1 ? 'question' : 'questions'} reported` : `${rep.count} ${rep.count === 1 ? 'question' : 'questions'} reported by candidates`,
      meta: rep.top ? `${rep.top.mockTestTitle} · Q${rep.top.questionNumber} reported ${times(rep.top.reports)}` : '',
      action: 'Open',
      to: '/admin/exams/reports',
      dot: '#8A5300',
    });
  }
  const top = a.examRequests[0];
  if (top) {
    out.push({
      key: 'requests',
      title: phone ? `“${top.label}” requested ${top.n}×` : `“${top.label}” requested ${top.n} ${top.n === 1 ? 'time' : 'times'}`,
      meta: phone ? 'No mock test yet' : 'No mock test exists for this search yet',
      action: 'Plan exam',
      to: `/admin/exams/requests?q=${encodeURIComponent(top.label)}`,
      dot: '#164A7A',
    });
  }
  return out;
}

export const optionLabel = (name: string, status: string) => (status === 'LIVE' ? name : `${name} (${status.toLowerCase()})`);
