import { describe, expect, it } from 'vitest';
import { editDistance, jobDoc, matchJob, normalizeText, queryTokens, wordScore } from '../../src/domain/jobSearch';

// Real job names from the Rwanda catalog (December 2026).
const JOBS = [
  'Accountant', 'Accountant (Public Institution)', 'Economic Development Officer', 'English and Kiswahili Teacher', 'Executive Secretary of Cell',
  'Genocide Memorials and Site Management Officer', 'Human Capital & Social Development Officer', 'ICT Teacher (A0)', 'IT Technician',
  'Kinyarwanda and English Teacher (A0)', 'Kinyarwanda and Kiswahili Teacher (A0)', 'Mathematics and Physics Teacher (A0)', 'Secretary (A2)',
  'Nurses and Midwives Licensing Exam (NCNM)', 'Social and Religious Education Teacher', 'Postgraduate Coordination Officer', 'Social Affairs Officer',
  'Biology and Chemistry Teacher (A0)', 'Procurement Specialist', 'Internal Auditor (Public Institution)',
];

/** The jobs that fully match a search, best first. */
function search(q: string): string[] {
  const t = queryTokens(q);
  return JOBS.map((name) => ({ name, m: matchJob(t, jobDoc(name)) }))
    .filter((x) => x.m.full)
    .sort((a, b) => b.m.score - a.m.score)
    .map((x) => x.name);
}
/** The jobs offered as "closest" when nothing fully matches. */
function closest(q: string): string[] {
  const t = queryTokens(q);
  return JOBS.filter((name) => matchJob(t, jobDoc(name)).close);
}

describe('normalizeText and queryTokens', () => {
  it('reads "&", brackets and accents as plain words', () => {
    expect(normalizeText('Human Capital & Social (A0) — Éducation')).toBe('human capital and social a0 education');
  });
  it('drops words that do not name a job and expands other names', () => {
    expect(queryTokens('Executive secretary exams')).toEqual(['executive', 'secretary']);
    expect(queryTokens('ES of cell')).toEqual(['executive', 'secretary', 'cell']);
    expect(queryTokens('umunyamabanga nshingwabikorwa w\'akagari')).toEqual(['secretary', 'executive', 'cell']);
    expect(queryTokens('any kind of job')).toEqual([]);
  });
});

describe('wordScore', () => {
  it('scores same word, same stem, a start and a typo', () => {
    expect(wordScore('teacher', 'teacher')).toBe(3);
    expect(wordScore('dev', 'development')).toBe(2);
    expect(wordScore('teaching', 'teacher')).toBe(2);
    expect(wordScore('accounting', 'accountant')).toBe(2);
    expect(wordScore('accoutant', 'accountant')).toBe(1);
    expect(wordScore('deveropment', 'development')).toBe(1);
    expect(wordScore('humam', 'human')).toBe(1);
    expect(wordScore('nurse', 'social')).toBe(0);
  });
  it('counts a swap of two letters as one mistake', () => {
    expect(editDistance('excetive', 'executive', 2)).toBe(2);
    expect(editDistance('teh', 'the', 1)).toBe(1);
  });
});

describe('matchJob: the searches people actually typed', () => {
  it.each([
    ['executive secretary of cell', 'Executive Secretary of Cell'],
    ['exectif secretary', 'Executive Secretary of Cell'],
    ['secretary executif of cell', 'Executive Secretary of Cell'],
    ['executivesecretary', 'Executive Secretary of Cell'],
    ['excetive', 'Executive Secretary of Cell'],
    ['econmic deveropment officer', 'Economic Development Officer'],
    ['accoutant', 'Accountant'],
    ['accounting', 'Accountant'],
    ['humam capital', 'Human Capital & Social Development Officer'],
    ['human capital developmenofficer', 'Human Capital & Social Development Officer'],
    ['mathematics only', 'Mathematics and Physics Teacher (A0)'],
    ['maths', 'Mathematics and Physics Teacher (A0)'],
    ['english and kiswahili a0', 'English and Kiswahili Teacher'],
    ['nurse', 'Nurses and Midwives Licensing Exam (NCNM)'],
    ['ncnm', 'Nurses and Midwives Licensing Exam (NCNM)'],
    ['it technician', 'IT Technician'],
  ])('"%s" finds %s', (q, job) => {
    expect(search(q)).toContain(job);
  });

  it('puts the plain name first: "accountant" lists Accountant before Accountant (Public Institution)', () => {
    expect(search('accountant')).toEqual(['Accountant', 'Accountant (Public Institution)']);
  });

  it('every word has to fit for a full match: "secondary accountant" fits nothing', () => {
    expect(search('secondary accountant')).toEqual([]);
  });

  it('a word only in an unrelated job no longer brings it up: HR is not Human Capital', () => {
    expect(search('human resources')).toEqual([]);
    expect(search('hr')).toEqual([]);
    expect(closest('human resources')).toEqual([]);
    expect(closest('hr officer')).toEqual([]);
  });

  it('offers the closest jobs when nothing fits fully', () => {
    expect(closest('accountant in bank')).toEqual(['Accountant', 'Accountant (Public Institution)']);
    expect(closest('teaching either kinyarwanda,kiswahili or engkish')).toEqual(
      expect.arrayContaining(['English and Kiswahili Teacher', 'Kinyarwanda and English Teacher (A0)', 'Kinyarwanda and Kiswahili Teacher (A0)']),
    );
    expect(closest('human capital and economic development')).toEqual(
      expect.arrayContaining(['Human Capital & Social Development Officer', 'Economic Development Officer']),
    );
  });

  it('one generic word in common is not "close": "estate management officer"', () => {
    expect(closest('estate management officer')).toEqual([]);
    expect(closest('warden guide rwanda cultural heritage academy')).toEqual([]);
  });

  it('matches as people type: "acc", "exec sec"', () => {
    expect(search('acc')).toContain('Accountant');
    expect(search('exec sec')).toEqual(['Executive Secretary of Cell']);
  });
});
