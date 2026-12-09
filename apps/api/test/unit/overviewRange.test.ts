import { describe, expect, it } from 'vitest';
import { bucketIndex, chartBucketStarts, chartUnitFor, resolveRange } from '../../src/routes/admin/overviewRange';

const NOW = new Date('2026-12-08T10:30:00Z');
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date | null) => x?.toISOString().slice(0, 10) ?? null;

describe('resolveRange', () => {
  it('today, 7 days, 30 days and a year all end tomorrow (exclusive) and start on a UTC day', () => {
    expect([iso(resolveRange('today', NOW).from), iso(resolveRange('today', NOW).until)]).toEqual(['2026-12-08', '2026-12-09']);
    expect(iso(resolveRange('7d', NOW).from)).toBe('2026-12-02'); // 7 days including today
    expect(iso(resolveRange('30d', NOW).from)).toBe('2026-11-09'); // 30 days including today
    expect(iso(resolveRange('1y', NOW).from)).toBe('2025-12-09'); // 365 days including today
  });
  it('all time has no start', () => {
    expect(resolveRange('all', NOW).from).toBeNull();
  });
  it('custom covers the "to" day fully, and is cut at today when it is in the future', () => {
    const r = resolveRange('custom', NOW, { from: '2026-10-01', to: '2026-10-31' });
    expect([iso(r.from), iso(r.until)]).toEqual(['2026-10-01', '2026-11-01']);
    expect(iso(resolveRange('custom', NOW, { from: '2026-12-01', to: '2099-01-01' }).until)).toBe('2026-12-09');
    expect(iso(resolveRange('custom', NOW, { from: '2026-12-08', to: '2026-12-08' }).until)).toBe('2026-12-09');
  });
  it('refuses missing, impossible and back-to-front dates', () => {
    for (const c of [{}, { from: '2026-01-01' }, { from: '2026-02-31', to: '2026-03-01' }, { from: '2026-03-02', to: '2026-03-01' }, { from: '01/02/2026', to: '2026-03-01' }]) {
      expect(() => resolveRange('custom', NOW, c), JSON.stringify(c)).toThrow();
    }
  });
});

describe('chart buckets', () => {
  it('a day each up to about two months, a week each up to a year, then a month each', () => {
    expect(chartUnitFor(d('2026-12-08'), d('2026-12-09'))).toBe('day');
    expect(chartUnitFor(d('2026-11-09'), d('2026-12-09'))).toBe('day');
    expect(chartUnitFor(d('2026-10-01'), d('2026-12-09'))).toBe('week'); // 69 days
    expect(chartUnitFor(d('2025-12-09'), d('2026-12-09'))).toBe('week');
    expect(chartUnitFor(d('2024-01-01'), d('2026-12-09'))).toBe('month');
  });
  it('a month is 30 bars, a year 53 weekly bars, five years 60 monthly bars', () => {
    const count = (from: string, until: string) => {
      const f = d(from);
      const u = d(until);
      return chartBucketStarts(f, u, chartUnitFor(f, u)).length;
    };
    expect(count('2026-11-09', '2026-12-09')).toBe(30);
    expect(count('2025-12-09', '2026-12-09')).toBe(53);
    expect(count('2021-12-01', '2026-12-01')).toBe(60);
  });
  it('week bars start on the first day; month bars on the 1st', () => {
    expect(chartBucketStarts(d('2026-10-01'), d('2026-10-16'), 'week').map(iso)).toEqual(['2026-10-01', '2026-10-08', '2026-10-15']);
    expect(chartBucketStarts(d('2026-10-15'), d('2026-12-09'), 'month').map(iso)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
  });
  it('puts a moment in the right bar, and nothing before the first', () => {
    const starts = chartBucketStarts(d('2026-10-01'), d('2026-10-16'), 'week');
    expect(bucketIndex(starts, new Date('2026-10-01T00:00:00Z'))).toBe(0);
    expect(bucketIndex(starts, new Date('2026-10-07T23:59:59Z'))).toBe(0);
    expect(bucketIndex(starts, new Date('2026-10-08T00:00:00Z'))).toBe(1);
    expect(bucketIndex(starts, new Date('2026-10-15T12:00:00Z'))).toBe(2);
    expect(bucketIndex(starts, new Date('2026-09-30T23:59:59Z'))).toBe(-1);
    expect(bucketIndex([], NOW)).toBe(-1);
  });
});
