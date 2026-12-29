// Pure study logic: grading, progress storage, exam picking. No DOM here.
const KEY = 'for-marmorty:v1';
export const PASS = 0.7; // below this, a question goes to "غلطاتي"

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'to', 'in', 'is', 'are', 'for', 'with', 'by', 'at', 'on']);

const tidy = (s) => String(s ?? '').toLowerCase()
  .replace(/[’‘'`]/g, '')
  .replace(/(\d)[.,](\d)/g, '$1·$2')
  .replace(/[^a-z0-9·\u0600-\u06ff]+/g, ' ')
  .trim();

const words = (s) => {
  const all = tidy(s).split(' ').filter(Boolean);
  const kept = all.filter((w) => !STOP.has(w));
  return kept.length ? kept : all;
};

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

const singular = (w) => (w.length > 3 ? w.replace(/s$/, '') : w);

// One typo is forgiven in words of 7+ letters; more would confuse hyper/hypo.
const sameWord = (a, b) => singular(a) === singular(b)
  || (Math.min(a.length, b.length) >= 7 && !/\d/.test(a + b) && distance(a, b) <= 1);

function accepts(alternatives, text, strict) {
  if (!tidy(text)) return false;
  if (strict) return alternatives.some((alt) => tidy(alt) === tidy(text));
  const given = words(text);
  return alternatives.some((alt) => words(alt).every((w) => given.some((g) => sameWord(w, g))));
}

/** Which typed blanks are right. Each model answer can be used once. */
export function matchBlanks(q, response) {
  const used = new Set();
  return Array.from({ length: q.need }, (_, i) => {
    const text = response?.[i];
    if (q.ordered) return accepts(q.answers[i], text, q.strict);
    const hit = q.answers.findIndex((alt, k) => !used.has(k) && accepts(alt, text, q.strict));
    if (hit < 0) return false;
    used.add(hit);
    return true;
  });
}

/** Grade from 0 to 1. Essay responses are the indexes of the points she ticked. */
export function grade(q, response) {
  if (response === null || response === undefined) return 0;
  switch (q.type) {
    case 'mcq':
    case 'tf':
      return response === q.answer ? 1 : 0;
    case 'complete':
      return matchBlanks(q, response).filter(Boolean).length / q.need;
    case 'match':
      return q.pairs.filter(([, right], i) => response[i] === right).length / q.pairs.length;
    case 'essay':
      return new Set(response).size / q.points.length;
    default:
      return 0;
  }
}

const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export function loadProgress(storage) {
  let raw = {};
  try { raw = plain(JSON.parse(storage.getItem(KEY))); } catch { /* start fresh */ }
  const exam = plain(raw.exam);
  return {
    score: plain(raw.score),
    flag: plain(raw.flag),
    exam: Array.isArray(exam.ids) && Number.isFinite(exam.endsAt) ? { ...exam, resp: plain(exam.resp) } : null,
  };
}

export function saveProgress(storage, progress) {
  try { storage.setItem(KEY, JSON.stringify(progress)); return true; } catch { return false; }
}

export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const dueWrong = (questions, score) => questions.filter((q) => q.id in score && score[q.id] < PASS);

const MIX = { mcq: 0.4, tf: 0.25, complete: 0.15, match: 0.05, essay: 0.15 };

/** Random exam with every question type, ordered by type like the paper exam. */
export function pickExam(questions, n, rand = Math.random) {
  const pool = shuffle(questions, rand);
  const chosen = new Set();
  for (const [type, share] of Object.entries(MIX)) {
    pool.filter((q) => q.type === type).slice(0, Math.max(1, Math.round(n * share))).forEach((q) => chosen.size < n && chosen.add(q));
  }
  for (const q of pool) if (chosen.size < n) chosen.add(q);
  const order = Object.keys(MIX);
  return [...chosen].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}

export const remainingMs = (exam, now) => Math.max(0, exam.endsAt - now);
