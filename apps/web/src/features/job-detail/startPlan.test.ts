import { describe, expect, it } from 'vitest';
import type { JobMockTestCard } from '../../api/types';
import { shortMockTitle, startPlan } from './startPlan';

function mock(n: number, o: { free?: boolean; locked?: boolean; done?: number; best?: number | null } = {}): JobMockTestCard {
  const locked = o.locked ?? false;
  return {
    id: `m${n}`, slug: `accountant-mock-${n}`, title: `Accountant — Mock Exam ${n}`, isFree: !!o.free, accessTag: o.free ? 'FREE' : 'FULL_ACCESS',
    difficulty: 'STANDARD', languages: ['en'], durationMinutes: 120, questionCount: 50, jobDeadlineAt: null, publishedAt: null,
    myAttempts: o.done ? { count: o.done, bestPercent: o.best ?? null } : null,
    access: { state: o.free ? 'FREE' : locked ? 'LOCKED' : 'GRANTED', canStart: !locked, needsFullAccess: locked, accessEndsAt: null, daysLeft: null },
  };
}

describe('startPlan', () => {
  it('nothing done: start the free mock', () => {
    const plan = startPlan([mock(1, { free: true }), mock(2, { locked: true }), mock(3, { locked: true })])!;
    expect(plan).toMatchObject({ kind: 'start', done: 0, total: 3, bestPercent: null, label: 'Start Mock Exam 1 free' });
    expect(plan.next.slug).toBe('accountant-mock-1');
  });

  it('some done: continue with the next one not done, and show the best score', () => {
    const plan = startPlan([mock(1, { free: true, done: 2, best: 64.6 }), mock(2, { done: 1, best: 48 }), mock(3), mock(4)])!;
    expect(plan).toMatchObject({ kind: 'continue', done: 2, total: 4, bestPercent: 65, label: 'Continue with Mock Exam 3' });
  });

  it('free one done, the rest locked: unlock', () => {
    const plan = startPlan([mock(1, { free: true, done: 1, best: 70 }), mock(2, { locked: true }), mock(3, { locked: true })])!;
    expect(plan).toMatchObject({ kind: 'unlock', label: 'Unlock all 3 mock exams', done: 1 });
    expect(plan.next.slug).toBe('accountant-mock-2');
  });

  it('all done: retake the weakest', () => {
    const plan = startPlan([mock(1, { done: 1, best: 80 }), mock(2, { done: 1, best: 52 }), mock(3, { done: 2, best: 71 })])!;
    expect(plan).toMatchObject({ kind: 'retake', done: 3, label: 'Retake Mock Exam 2' });
  });

  it('no mocks: nothing to show', () => {
    expect(startPlan([])).toBeNull();
  });

  it('shortMockTitle keeps the part after the dash', () => {
    expect(shortMockTitle('Accountant — Mock Exam 3')).toBe('Mock Exam 3');
    expect(shortMockTitle('Mock 1')).toBe('Mock 1');
  });
});
