import { PrismaClient } from '@prisma/client';

// One-off: the REB English and Kiswahili Teacher job got 4 new real-pattern mocks that come first (Mock Exam 1-4), so the
// 10 mocks that were already live become Mock Exam 5-14 and the old free mock (now 5) is locked; the new Mock Exam 1 is
// the free one (created by sync-content). sync-content never renames or re-prices a mock that exists, hence this script.
//
// Usage: tsx prisma/reorder-ekt-mocks-cli.ts [--apply]   (without --apply it only prints what it would change)
const apply = process.argv.includes('--apply');
const SLUG = (n: number) => `english-and-kiswahili-teacher-reb-mock-exam-${n}`;
const TITLE = (n: number) => `English and Kiswahili Teacher (REB) — Mock Exam ${n}`;
const prisma = new PrismaClient();
try {
  let changed = 0;
  for (let old = 1; old <= 10; old++) {
    const mock = await prisma.mockTest.findUnique({
      where: { countryCode_slug: { countryCode: 'RW', slug: SLUG(old) } },
      select: { id: true, title: true, isFree: true, _count: { select: { attempts: true } } },
    });
    if (!mock) { console.log(`mock ${old}: not found`); continue; }
    const title = TITLE(old + 4);
    const wantFree = false;
    if (mock.title === title && mock.isFree === wantFree) { console.log(`mock ${old}: already "${title}"`); continue; }
    console.log(`mock ${old}: "${mock.title}" -> "${title}"${mock.isFree ? '; free -> locked' : ''} (${mock._count.attempts} attempt(s) so far)`);
    if (apply) await prisma.mockTest.update({ where: { id: mock.id }, data: { title, isFree: wantFree } });
    changed++;
  }
  console.log(`\n${apply ? 'Applied' : 'Dry run (add --apply to write)'}: ${changed} mock(s) changed.`);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
