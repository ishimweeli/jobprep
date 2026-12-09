import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../../admin/auth';
import { formatMoney } from '../../domain/pricing';
import { normalizeQuery } from '../../services/demand';
import type { Ctx } from '../../http/context';
import { bucketIndex, chartBucketStarts, chartUnitFor, PERIODS, resolveRange } from './overviewRange';
import { addDays, countryCodes, inCodes, settingNumber, startOfDayUtc } from './util';

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The admin Overview: KPIs, "needs attention", a chart, most-taken tests, latest payments.
 * `?period=today|7d|30d|1y|all|custom` (custom also takes `from` and `to`, as YYYY-MM-DD) picks the time window;
 * the KPIs, the chart, the most-taken tests and the latest payments all follow it. "Needs attention" is always now.
 */
export function adminOverviewRouter(ctx: Ctx) {
  const router = Router();
  const { prisma } = ctx;

  router.get('/overview', requirePermission('overview:read'), async (req, res) => {
    const q = z.object({
      country: z.string().length(2).optional(),
      period: z.enum(PERIODS).default('30d'),
      from: z.string().optional(),
      to: z.string().optional(),
    }).parse(req.query);
    const codes = countryCodes(req.admin!, q.country);
    const now = ctx.now();
    const range = resolveRange(q.period, now, { from: q.from, to: q.to });
    const stuckMinutes = await settingNumber(prisma, 'payments.stuckAfterMinutes', 10);

    const countries = await prisma.country.findMany();
    const exponent = new Map(countries.map((c) => [c.code, c.currencyExponent]));
    const cc = inCodes(codes);

    // "All time" starts on the day of the first sign-up or payment, so the chart is not mostly empty
    let from = range.from;
    if (!from) {
      const [firstUser, firstPayment] = await Promise.all([
        prisma.user.aggregate({ where: { countryCode: cc }, _min: { createdAt: true } }),
        prisma.payment.aggregate({ where: { countryCode: cc, status: 'SUCCESSFUL' }, _min: { confirmedAt: true } }),
      ]);
      const first = [firstUser._min.createdAt, firstPayment._min.confirmedAt].filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime())[0];
      from = startOfDayUtc(first ?? now);
    }
    const within = { ...(range.from ? { gte: range.from } : {}), lt: range.until };

    const [users, usersInRange, activeGrants, paidInRange, revenue, startedInRange, finishedInRange] = await Promise.all([
      prisma.user.count({ where: { countryCode: cc } }),
      prisma.user.count({ where: { countryCode: cc, createdAt: within } }),
      prisma.accessGrant.findMany({
        where: { countryCode: cc, status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gt: now } }, select: { userId: true },
      }),
      prisma.payment.count({ where: { countryCode: cc, status: 'SUCCESSFUL', confirmedAt: within } }),
      prisma.payment.groupBy({
        by: ['currencyCode'], where: { countryCode: cc, status: 'SUCCESSFUL', confirmedAt: within },
        _sum: { amountMinor: true }, _count: { _all: true },
      }),
      prisma.attempt.count({ where: { countryCode: cc, startedAt: within } }),
      prisma.attempt.count({ where: { countryCode: cc, startedAt: within, status: { not: 'IN_PROGRESS' } } }),
    ]);

    // Pending payments past the "stuck" threshold, oldest first
    const stuck = await prisma.payment.findMany({
      where: { countryCode: cc, status: 'PENDING', createdAt: { lte: new Date(now.getTime() - stuckMinutes * 60_000) } },
      orderBy: { createdAt: 'asc' }, take: 50, select: { id: true, provider: true, createdAt: true },
    });

    // Reported questions
    const openReports = await prisma.questionReport.findMany({
      where: { status: 'OPEN', question: { mockTest: { countryCode: cc } } },
      select: { questionId: true, question: { select: { sortOrder: true, mockTest: { select: { title: true } } } } },
    });
    const byQuestion = new Map<string, { n: number; title: string; sortOrder: number }>();
    for (const r of openReports) {
      const cur = byQuestion.get(r.questionId) ?? { n: 0, title: r.question.mockTest.title, sortOrder: r.question.sortOrder };
      cur.n++;
      byQuestion.set(r.questionId, cur);
    }
    const topReported = [...byQuestion.values()].sort((a, b) => b.n - a.n)[0] ?? null;

    // "Request this exam" demand: same search, any capitalisation, last 30 days
    const requests = await prisma.examRequest.findMany({
      where: { countryCode: cc, status: 'OPEN', createdAt: { gte: addDays(now, -30) } }, select: { query: true },
    });
    const demand = new Map<string, { label: string; n: number }>();
    for (const r of requests) {
      const key = normalizeQuery(r.query);
      const cur = demand.get(key) ?? { label: r.query.trim(), n: 0 };
      cur.n++;
      demand.set(key, cur);
    }
    const topRequests = [...demand.values()].sort((a, b) => b.n - a.n).slice(0, 3);

    // The chart: one bar a day, a week or a month, depending on how long the window is
    const unit = chartUnitFor(from, range.until);
    const starts = chartBucketStarts(from, range.until, unit);
    const [signupRows, paymentRows] = await Promise.all([
      prisma.user.findMany({ where: { countryCode: cc, createdAt: { gte: from, lt: range.until } }, select: { createdAt: true } }),
      prisma.payment.findMany({ where: { countryCode: cc, status: 'SUCCESSFUL', confirmedAt: { gte: from, lt: range.until } }, select: { confirmedAt: true } }),
    ]);
    const bucket = (dates: (Date | null)[]) => {
      const counts = starts.map(() => 0);
      for (const d of dates) {
        if (!d) continue;
        const i = bucketIndex(starts, d);
        if (i >= 0) counts[i]!++;
      }
      return counts;
    };
    const signups = bucket(signupRows.map((r) => r.createdAt));
    const payments = bucket(paymentRows.map((r) => r.confirmedAt));

    // Most-taken tests in the window
    const taken = await prisma.attempt.groupBy({
      by: ['mockTestId'], where: { countryCode: cc, kind: 'FULL', startedAt: within },
      _count: { _all: true }, orderBy: { _count: { mockTestId: 'desc' } }, take: 10,
    });
    const topIds = taken.map((t) => t.mockTestId);
    const finishedGroups = await prisma.attempt.groupBy({
      by: ['mockTestId'], where: { mockTestId: { in: topIds }, kind: 'FULL', startedAt: within, status: { not: 'IN_PROGRESS' } },
      _count: { _all: true }, _avg: { percent: true },
    });
    const tests = await prisma.mockTest.findMany({ where: { id: { in: topIds } }, select: { id: true, title: true, isFree: true } });
    const topMockTests = taken.map((t) => {
      const fin = finishedGroups.find((f) => f.mockTestId === t.mockTestId);
      const test = tests.find((x) => x.id === t.mockTestId)!;
      return {
        mockTestId: t.mockTestId, title: test.title, isFree: test.isFree, attempts: t._count._all,
        avgPercent: fin?._avg.percent == null ? null : Math.round(Number(fin._avg.percent)),
        completionPercent: Math.round(((fin?._count._all ?? 0) / t._count._all) * 100),
      };
    });

    const latest = await prisma.payment.findMany({
      where: { countryCode: cc, createdAt: within }, orderBy: { createdAt: 'desc' }, take: 10,
      include: { user: { select: { id: true, name: true } } },
    });
    const methods = await prisma.paymentMethodConfig.findMany();
    const labelOf = (countryCode: string, provider: string) => methods.find((m) => m.countryCode === countryCode && m.provider === provider)?.label ?? provider;

    res.json({
      asOf: now,
      scope: codes,
      range: { period: range.period, from: day(from), to: day(addDays(range.until, -1)) },
      kpis: {
        registeredUsers: users,
        newUsers: usersInRange,
        fullAccessActive: new Set(activeGrants.map((g) => g.userId)).size,
        payments: paidInRange,
        revenue: revenue.map((r) => ({
          currencyCode: r.currencyCode, amountMinor: r._sum.amountMinor ?? 0, payments: r._count._all,
          label: formatMoney(r._sum.amountMinor ?? 0, r.currencyCode, countries.find((c) => c.currencyCode === r.currencyCode)?.currencyExponent ?? exponent.get('RW') ?? 0),
        })),
        testsStarted: startedInRange,
        testsCompletedPercent: startedInRange === 0 ? null : Math.round((finishedInRange / startedInRange) * 100),
      },
      needsAttention: {
        stuckPayments: { count: stuck.length, thresholdMinutes: stuckMinutes, oldestMinutes: stuck[0] ? Math.floor((now.getTime() - stuck[0].createdAt.getTime()) / 60_000) : null, oldestProvider: stuck[0]?.provider ?? null },
        reportedQuestions: { count: openReports.length, top: topReported && { mockTestTitle: topReported.title, questionNumber: topReported.sortOrder + 1, reports: topReported.n } },
        examRequests: topRequests,
      },
      chart: { unit, starts: starts.map(day), signups, payments },
      topMockTests,
      latestPayments: latest.map((p) => ({
        id: p.id, user: p.user, providerLabel: labelOf(p.countryCode, p.provider), createdAt: p.createdAt, status: p.status,
      })),
    });
  });

  return router;
}
