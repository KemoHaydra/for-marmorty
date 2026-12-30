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

/** "As if for the first time": drop the saved marks of these questions. */
export function resetScores(score, questions) {
  for (const q of questions) delete score[q.id];
}

/* ---------- Exam timetable ---------- */
export const EXAMS = [
  { id: 'pediatric', date: new Date(2027, 0, 9), time: '10 لـ 1' },
  { id: 'biostat', date: new Date(2027, 0, 11), time: '10 لـ 12' },
  { id: 'health-ed', date: new Date(2027, 0, 13), time: '10 لـ 12' },
  { id: 'maternity', date: new Date(2027, 0, 16), time: '10 لـ 1' },
  { id: 'research', date: new Date(2027, 0, 18), time: '10 لـ 12' },
  { id: 'english', date: new Date(2027, 0, 20), time: '10 لـ 12' },
];
/** The first exam that is today or later, or undefined when all are done. `today` is at midnight. */
export const nextExam = (today) => EXAMS.find((e) => e.date >= today);

/* ---------- Encouragement ---------- */
export const CHEERS = {
  right: ['برافو يا مرمورة! 👏', 'شطورة، كملي كده 💙', 'الله عليكي! دي إجابة دكتورة', 'أيوه بقى! الامتياز بيقرّب ✨', 'عاش يا قمر، ولا غلطة', 'إنتي جامدة والله 🔥', 'تمام التمام يا مس تمريض 👩‍⚕️', 'دماغك نار النهارده', 'كل إجابة صح = خطوة ناحية الامتياز', 'إنتي فخر والله 🌷'],
  wrong: ['ولا يهمك، الغلط هنا أحسن من الغلط في الامتحان 💙', 'معلش يا مرمورة، دلوقتي عمرك ما هتنسيها', 'غلطة النهارده = درجة بكرة', 'خدي نفس وكملي، إنتي قدها 🌷', 'عادي جدًا، ده معنى المذاكرة', 'بصي على الصح وافتكريه، المرة الجاية بتاعتك ✨', 'ولا تزعلي، هتلاقيها في غلطاتي ونرجعلها سوا'],
  partial: ['قربتي أوي! ناقص حاجة صغيرة 🤏', 'حلو جدًا، كمّلي الباقي المرة الجاية', 'نص الطريق خلاص، برافو 💙', 'إجابة كويسة، زوّدي نقطة كمان وتبقى كاملة'],
};
export const pickCheer = (kind, rand = Math.random) => CHEERS[kind][Math.floor(rand() * CHEERS[kind].length)];

const STREAKS = { 3: '3 صح ورا بعض! 🔥', 5: '5 صح ورا بعض، إيه الحلاوة دي! 🌟', 10: '10 ورا بعض!! إنتي بتكتسحي 🏆' };
export const streakLine = (n) => STREAKS[n] ?? (n > 10 && n % 5 === 0 ? `${n} صح ورا بعض! مفيش حد يوقفك 🚀` : null);

/** A line to show on question number `at` (from 0) out of `n`, or null. */
export function pathLine(at, n) {
  if (at === 0) return 'بسم الله، ركزي واقري السؤال على مهلك. إنتي قدها 💙';
  if (at === n - 1) return 'آخر سؤال يا مرمورة! خلّصيها على خير 🏁';
  if (at === Math.floor(n / 2)) return 'نص الطريق خلاص! اشربي شوية مية وكملي 💧';
  if (at % 5 === 0) return ['ماشية زي الفل، كملي 🌷', 'برافو على صبرك، قربتي ✨', 'متستعجليش، إنتي ماشية صح 💪'][(at / 5) % 3];
  return null;
}

export function resultLine(pct) {
  if (pct >= 95) return 'إيه العظمة دي! إنتي جاهزة تمتحني الدكتور نفسه 👑';
  if (pct >= 85) return 'ده مستوى امتياز يا مرمورتي! إنتي فخر 🌟';
  if (pct >= 70) return 'جيد جدًا! شوية مراجعة على الغلط والامتياز بتاعك 💪';
  if (pct >= 50) return 'بداية حلوة. راجعي غلطاتك وجربي تاني، هتفرقي كتير 🌷';
  return 'ولا يهمك خالص، ده امتحان تدريب. اقري الشرح وجربي تاني وكلنا ثقة فيكي 💙';
}
