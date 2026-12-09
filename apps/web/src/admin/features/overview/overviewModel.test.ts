import { describe, expect, it } from 'vitest';
import type { Overview } from '../../api/types';
import { barLabel, buildAlerts, buildKpis, chartAxis, parseWindow, periodNoun, periodSpan, windowSearch } from './overviewModel';

const o: Overview = {
  asOf: '2026-11-01T19:30:00Z',
  scope: null,
  range: { period: '30d', from: '2026-10-03', to: '2026-11-01' },
  kpis: {
    registeredUsers: 4218, newUsers: 131, fullAccessActive: 612, payments: 39,
    revenue: [{ currencyCode: 'RWF', amountMinor: 78000, payments: 39, label: 'RWF 78,000' }],
    testsStarted: 1386, testsCompletedPercent: 82,
  },
  needsAttention: {
    stuckPayments: { count: 3, thresholdMinutes: 10, oldestMinutes: 24, oldestProvider: 'MTN_MOMO' },
    reportedQuestions: { count: 4, top: { mockTestTitle: 'Secondary Mathematics Mock 1', questionNumber: 31, reports: 2 } },
    examRequests: [{ label: 'Veterinary officer', n: 7 }],
  },
  chart: { unit: 'day', starts: [], signups: [], payments: [] }, topMockTests: [], latestPayments: [],
};
const withRange = (range: Overview['range']): Overview => ({ ...o, range });

describe('Overview KPIs', () => {
  it('desktop copy and numbers follow the chosen period (last 30 days by default)', () => {
    expect(buildKpis(o, false)).toEqual([
      { label: 'Registered users', value: '4,218', delta: '+131 in the last 30 days', good: true, to: '/admin/users' },
      { label: 'Full Access active now', value: '612', delta: '39 new in the last 30 days', good: true, to: '/admin/users?filter=active' },
      { label: 'Revenue · last 30 days', value: 'RWF 78,000', delta: '39 payments', good: false, to: '/admin/payments?status=paid' },
      { label: 'Mock tests taken · last 30 days', value: '1,386', delta: '82% completed', good: false },
    ]);
  });
  it('phone copy is shorter', () => {
    const k = buildKpis(o, true);
    expect(k[1]!.label).toBe('Full Access active');
    expect(k[2]!.delta).toBe('39 payments');
    expect(k[3]!.label).toBe('Tests taken · last 30 days');
  });
  it('today reads like the old Overview', () => {
    const k = buildKpis(withRange({ period: 'today', from: '2026-11-01', to: '2026-11-01' }), false);
    expect(k.map((x) => [x.label, x.delta])).toEqual([
      ['Registered users', '+131 today'], ['Full Access active now', '39 new today'], ['Revenue · today', '39 payments'], ['Mock tests taken · today', '82% completed'],
    ]);
  });
  it('all time: every user, no "+N" line, and the revenue of all time', () => {
    const k = buildKpis(withRange({ period: 'all', from: '2026-05-02', to: '2026-11-01' }), false);
    expect(k[0]).toMatchObject({ value: '4,218', delta: 'all of them' });
    expect(k[1]!.delta).toBe('39 new since the start');
    expect(k[2]!.label).toBe('Revenue · all time');
  });
  it('no tests started has no completion line', () => {
    expect(buildKpis({ ...o, kpis: { ...o.kpis, testsStarted: 0, testsCompletedPercent: null } }, false)[3]!.delta).toBe('');
  });
});

describe('the time window', () => {
  const sp = (s: string) => new URLSearchParams(s);
  it('reads the period from the address, and falls back to the last 30 days', () => {
    expect(parseWindow(sp(''))).toEqual({ period: '30d' });
    for (const p of ['today', '7d', '30d', '1y', 'all']) expect(parseWindow(sp(`period=${p}`))).toEqual({ period: p });
    expect(parseWindow(sp('period=forever'))).toEqual({ period: '30d' });
  });
  it('a custom window needs two real dates in order', () => {
    expect(parseWindow(sp('period=custom&from=2026-10-01&to=2026-10-31'))).toEqual({ period: 'custom', from: '2026-10-01', to: '2026-10-31' });
    for (const bad of ['period=custom', 'period=custom&from=2026-10-01', 'period=custom&from=2026-10-31&to=2026-10-01', 'period=custom&from=x&to=y']) {
      expect(parseWindow(sp(bad)), bad).toEqual({ period: '30d' });
    }
  });
  it('the address leaves the default out and keeps the rest', () => {
    expect(windowSearch({ period: '30d' })).toBe('');
    expect(windowSearch({ period: 'all' })).toBe('?period=all');
    expect(windowSearch({ period: 'custom', from: '2026-10-01', to: '2026-10-31' })).toBe('?period=custom&from=2026-10-01&to=2026-10-31');
    const w = { period: 'custom' as const, from: '2026-10-01', to: '2026-10-31' };
    expect(parseWindow(sp(windowSearch(w)))).toEqual(w);
  });
  it('names the window for headings and for the chart summary', () => {
    expect(periodNoun({ period: '1y', from: '2025-11-02', to: '2026-11-01' })).toBe('last year');
    expect(periodSpan({ period: '1y', from: '2025-11-02', to: '2026-11-01' })).toBe('the last year');
    expect(periodSpan({ period: 'all', from: '2026-05-02', to: '2026-11-01' })).toBe('all time');
    expect(periodNoun({ period: 'custom', from: '2026-10-01', to: '2026-10-31' })).toBe('1 Oct 2026 – 31 Oct 2026');
    expect(periodNoun({ period: 'custom', from: '2026-10-01', to: '2026-10-01' })).toBe('1 Oct 2026');
  });
});

describe('chart labels', () => {
  it('a day, a week (with the year) and a month', () => {
    expect(barLabel('day', '2026-10-05')).toBe('5 Oct');
    expect(barLabel('week', '2026-10-05')).toBe('5 Oct 2026');
    expect(barLabel('month', '2026-10-01')).toBe('Oct 2026');
  });
  it('three dates under the chart: first, middle, last (fewer when there are fewer bars)', () => {
    const chart = (n: number): Overview['chart'] => ({ unit: 'day', starts: Array.from({ length: n }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`), signups: [], payments: [] });
    expect(chartAxis(chart(0))).toEqual([]);
    expect(chartAxis(chart(1))).toEqual(['1 Oct']);
    expect(chartAxis(chart(2))).toEqual(['1 Oct', '2 Oct']);
    expect(chartAxis(chart(30))).toEqual(['1 Oct', '15 Oct', '30 Oct']);
  });
});

describe('Needs attention', () => {
  it('stuck payments link to Payments filtered stuck, with the real threshold', () => {
    const [a] = buildAlerts(o, false);
    expect(a).toMatchObject({ title: '3 payments pending over 10 minutes', meta: 'MTN MoMo · oldest 24 min ago', action: 'Review', to: '/admin/payments?stuck=true' });
  });
  it('reported questions go to the reports queue', () => {
    expect(buildAlerts(o, false)[1]).toMatchObject({ title: '4 questions reported by candidates', meta: 'Secondary Mathematics Mock 1 · Q31 reported twice', to: '/admin/exams/reports' });
  });
  it('the top exam request is shown; the "support requests" row has no data and is not there', () => {
    const list = buildAlerts(o, false);
    expect(list).toHaveLength(3);
    expect(list[2]).toMatchObject({ title: '“Veterinary officer” requested 7 times', action: 'Plan exam', to: '/admin/exams/requests?q=Veterinary%20officer' });
    expect(list.map((x) => x.title).join(' ')).not.toMatch(/support/i);
  });
  it('rows with nothing to report are left out', () => {
    expect(buildAlerts({ ...o, needsAttention: { stuckPayments: { count: 0, thresholdMinutes: 10, oldestMinutes: null, oldestProvider: null }, reportedQuestions: { count: 0, top: null }, examRequests: [] } }, false)).toEqual([]);
  });
  it('phone wording', () => {
    expect(buildAlerts(o, true).map((a) => a.title)).toEqual(['3 payments pending over 10 min', '4 questions reported', '“Veterinary officer” requested 7×']);
  });
});
