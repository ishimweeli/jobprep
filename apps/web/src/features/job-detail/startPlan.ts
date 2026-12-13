import type { JobMockTestCard } from '../../api/types';

export interface StartPlan {
  /** Mock exams this person finished at least once. */
  done: number;
  total: number;
  /** Best score across them, rounded; null before the first one. */
  bestPercent: number | null;
  /** The mock the button opens. */
  next: JobMockTestCard;
  /** start: nothing done yet; continue: the next one not done; unlock: the rest need Full Access; retake: all done. */
  kind: 'start' | 'continue' | 'unlock' | 'retake';
  label: string;
}

/** "Mock Exam 3" out of "Accountant — Mock Exam 3". */
export function shortMockTitle(title: string): string {
  const i = title.lastIndexOf(' — ');
  return i >= 0 ? title.slice(i + 3) : title;
}

/**
 * What the top of a job page offers: one clear next step and how far this person has come. Small early wins build
 * the self-belief that predicts exam results, so the first step is the free mock and progress is always shown.
 */
export function startPlan(tests: JobMockTestCard[]): StartPlan | null {
  if (tests.length === 0) return null;
  const isDone = (t: JobMockTestCard) => (t.myAttempts?.count ?? 0) > 0;
  const finished = tests.filter(isDone);
  const scores = finished.map((t) => t.myAttempts?.bestPercent).filter((p): p is number => typeof p === 'number');
  const base = { done: finished.length, total: tests.length, bestPercent: scores.length > 0 ? Math.round(Math.max(...scores)) : null };

  const open = tests.find((t) => t.access.canStart && !isDone(t));
  if (open) {
    const name = shortMockTitle(open.title);
    if (finished.length === 0) {
      return { ...base, next: open, kind: 'start', label: open.access.state === 'FREE' ? `Start ${name} free` : `Start ${name}` };
    }
    return { ...base, next: open, kind: 'continue', label: `Continue with ${name}` };
  }
  const locked = tests.find((t) => t.access.needsFullAccess);
  if (locked) return { ...base, next: locked, kind: 'unlock', label: `Unlock all ${tests.length} mock exams` };
  // Everything done: retake the weakest one.
  const weakest = [...finished].sort((a, b) => (a.myAttempts?.bestPercent ?? 0) - (b.myAttempts?.bestPercent ?? 0))[0] ?? tests[0]!;
  return { ...base, next: weakest, kind: 'retake', label: `Retake ${shortMockTitle(weakest.title)}` };
}
