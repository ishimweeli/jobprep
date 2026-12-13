/**
 * Job search that forgives the way people really type (from the "Request this exam" log: "exectif secretary",
 * "econmic deveropment officer", "accoutant", "executivesecretary", "humam capital"):
 *  - small spelling mistakes, word order, words run together, "teaching" for "teacher";
 *  - other names for a job (ES, EDO, French and Kinyarwanda words), in ALIASES below;
 *  - it matches the job's own name, so a word buried in a description no longer brings up an unrelated job.
 * Pure functions: the catalog route loads the jobs, these decide which match and in what order.
 */

/** Words that say nothing about which job: dropped from the search. */
const STOP = new Set([
  'a', 'an', 'the', 'of', 'and', 'or', 'for', 'in', 'at', 'to', 'on', 'with', 'by', 'from', 'me', 'my', 'show', 'all', 'any', 'kind',
  'either', 'only', 'exam', 'exams', 'test', 'tests', 'mock', 'mocks', 'job', 'jobs', 'position', 'positions', 'post', 'posts',
  'practice', 'practise', 'preparation', 'prep', 'past', 'paper', 'papers', 'question', 'questions', 'rwanda', 'mifotra', 'interview',
  'na', 'ya', 'wa', 'cya', 'by', 'mu', 'ku', 'de', 'du', 'des', 'la', 'le', 'les', 'et', 'pour',
]);

/**
 * Other names people use, each turned into the words of the job's real name. Kept short and certain: a wrong alias
 * sends people to the wrong job. HR is not Human Capital (that job is social affairs), so "hr" only finds HR jobs.
 */
const ALIASES: Record<string, string[]> = {
  es: ['executive', 'secretary'],
  exectif: ['executive'], executif: ['executive'], exective: ['executive'], excecutive: ['executive'], executve: ['executive'],
  secretaire: ['secretary'], secretariat: ['secretary'],
  edo: ['economic', 'development', 'officer'],
  hcsdo: ['human', 'capital', 'social', 'development', 'officer'], hcdo: ['human', 'capital', 'development', 'officer'],
  hr: ['human', 'resource'], hrm: ['human', 'resource'], resources: ['resource'],
  comptable: ['accountant'], comptabilite: ['accounting'], enseignant: ['teacher'], professeur: ['teacher'], infirmier: ['nurse'], infirmiere: ['nurse'],
  // Kinyarwanda
  umunyamabanga: ['secretary'], nshingwabikorwa: ['executive'], akagari: ['cell'], umurenge: ['sector'], akarere: ['district'],
  mwarimu: ['teacher'], umwarimu: ['teacher'], abarimu: ['teacher'], umucungamari: ['accountant'], umuforomo: ['nurse'], umubyaza: ['midwife'],
  ikinyarwanda: ['kinyarwanda'], icyongereza: ['english'], igiswahili: ['kiswahili'], igifaransa: ['french'], imibare: ['mathematics'],
  // English short forms
  maths: ['mathematics'], math: ['mathematics'], swahili: ['kiswahili'], kiswahiri: ['kiswahili'], bio: ['biology'], chem: ['chemistry'],
  dos: ['director', 'studies'], ht: ['head', 'teacher'], headteacher: ['head', 'teacher'],
};

/** Words that name a kind of post rather than the job itself: they count towards a full match, never alone for "closest". */
const GENERIC = new Set([
  'officer', 'teacher', 'specialist', 'manager', 'assistant', 'director', 'head', 'senior', 'junior', 'chief', 'deputy', 'principal',
  'professional', 'analyst', 'coordinator', 'expert', 'agent', 'clerk', 'staff', 'level', 'grade', 'unit', 'general',
  'a0', 'a1', 'a2', 'a3', 'b1', 'b2', 's1', 's2', 's3', 's4', 's5', 's6', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6',
]);

const GRADE = /^(a|s|p|b)\d$/;

/** Lower case, accents off, "&" read as "and", everything that is not a letter or digit becomes a space. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The words of a search that can identify a job: stop words dropped, other names expanded, at most 8. */
export function queryTokens(q: string): string[] {
  const out: string[] = [];
  for (const w of normalizeText(q).split(' ')) {
    if (w.length < 2 || STOP.has(w)) continue;
    out.push(...(ALIASES[w] ?? [w]));
  }
  return [...new Set(out)].slice(0, 8);
}

/** Edit distance where swapping two neighbouring letters counts once; gives up early once it passes `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length]!;
}

/** How well one search word fits one word of a job name: 3 the same, 2 same stem or a start, 1 a small typo, 0 not at all. */
export function wordScore(q: string, w: string): number {
  if (q === w) return 3;
  // Still typing ("dev" for development) or a short form of the word.
  if (q.length >= 3 && w.startsWith(q)) return 2;
  if (q.length < 4 || w.length < 4) return 0;
  // Same stem: teaching / teacher, accounting / accountant.
  let p = 0;
  while (p < q.length && p < w.length && q[p] === w[p]) p++;
  if (p >= 5 && p >= Math.min(q.length, w.length) * 0.6) return 2;
  // A typo: one mistake in a short word, two in a long one.
  const max = Math.min(q.length, w.length) >= 8 ? 2 : 1;
  if (editDistance(q, w, max) <= max) return 1;
  // Still typing, with a typo in what is typed so far ("acoun" for accountant).
  if (q.length >= 5 && w.length > q.length && editDistance(q, w.slice(0, q.length), 1) <= 1) return 1;
  return 0;
}

export interface JobDoc {
  words: string[];
  joined: string;
  /** The name carries a grade ("A0", "S1-S3"): a grade in the search must then match it. */
  graded: boolean;
  /** The last word of the name ("Accountant", "Teacher"): what the post is. */
  head: string;
}

/** What one job name is searched by. Brackets and "&" become plain words: "(NCNM)" is found as "ncnm". */
export function jobDoc(name: string): JobDoc {
  const words = normalizeText(name).split(' ').filter(Boolean);
  // The post is the last word outside brackets and grades: "Accountant (Public Institution)" is an Accountant.
  const outside = normalizeText(name.replace(/\([^)]*\)/g, ' ')).split(' ').filter((w) => w && !GRADE.test(w));
  return { words, joined: words.join(''), graded: words.some((w) => GRADE.test(w)), head: outside[outside.length - 1] ?? '' };
}

function tokenScore(t: string, doc: JobDoc): { score: number; word: string | null } {
  let best = 0;
  let word: string | null = null;
  for (const w of doc.words) {
    const s = wordScore(t, w);
    if (s > best) {
      best = s;
      word = w;
    }
  }
  if (best > 0) return { score: best, word };
  // Words run together: "executivesecretary", "lowerprimary".
  if (t.length >= 6 && doc.joined.includes(t)) return { score: 2, word: null };
  if (t.length >= 7) {
    for (let i = 3; i <= t.length - 3; i++) {
      const a = doc.words.some((w) => wordScore(t.slice(0, i), w) >= 2);
      if (a && doc.words.some((w) => wordScore(t.slice(i), w) >= 2)) return { score: 1, word: null };
    }
  }
  return { score: 0, word: null };
}

export interface JobMatch {
  /** Every search word fits the name. */
  full: boolean;
  /** Close enough to offer as "the closest jobs we have" when nothing fits fully. */
  close: boolean;
  /** Higher is better: how many words fit and how well. */
  score: number;
}

/** How a job name fits the search words from `queryTokens`. */
export function matchJob(tokens: string[], doc: JobDoc): JobMatch {
  if (tokens.length === 0) return { full: true, close: false, score: 0 };
  let matched = 0;
  let quality = 0;
  let specific = 0;
  let headHit = false;
  let needed = tokens.length;
  for (const t of tokens) {
    // "english and kiswahili a0" still finds "English and Kiswahili Teacher": a grade only counts when the job has one.
    if (GRADE.test(t) && !doc.graded) {
      needed--;
      continue;
    }
    const { score, word } = tokenScore(t, doc);
    if (score === 0) continue;
    matched++;
    quality += score;
    if (!GENERIC.has(t) && !(word && GENERIC.has(word))) specific++;
    if (word && word === doc.head) headHit = true;
  }
  const full = matched === needed && needed > 0;
  // Two specific words in common ("human capital and economic development"), or the post itself when it names the
  // job ("accountant in bank" -> Accountant). One shared word like "human" or "management" is not enough.
  const close = !full && (specific >= 2 || (specific >= 1 && headHit && !GENERIC.has(doc.head)));
  // Fewer extra words in the name rank first: "Accountant" before "Accountant (Public Institution)".
  return { full, close, score: quality * 10 + matched * 5 - Math.min(doc.words.length, 9) * 0.1 };
}
