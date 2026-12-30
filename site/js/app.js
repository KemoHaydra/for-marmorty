import { loadProgress, saveProgress, pickExam, remainingMs, dueWrong, resetScores, streakLine, pathLine, resultLine, EXAMS, nextExam, PASS } from './logic.js';
import { h, questionView, reshuffle, scoreOf, isAnswered, TYPES } from './views.js';
import { mascot, picture } from './art.js';

const app = document.getElementById('app');
const P = loadProgress(safeStorage());
let index = [];
const subjects = new Map();
const sessions = new Map(); // practice position and answers, kept while the page is open
let ticker = null;
let saveFailed = false;

function safeStorage() {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem() { throw new Error('blocked'); } }; }
}
const save = () => { saveFailed = !saveProgress(safeStorage(), P); };

async function getJson(path) {
  if (globalThis.DATA?.[path]) return globalThis.DATA[path]; // set by bundle.js; fetch is blocked on file://
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}
async function subject(id) {
  if (!index.some((s) => s.id === id)) return null;
  if (!subjects.has(id)) subjects.set(id, await getJson(`data/${id}.json`));
  return subjects.get(id);
}

/** Arabic counted noun: 1, 2, 3-10, 11+. */
const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);
const nQuestions = (n) => count(n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال');
const paint = (...kids) => app.replaceChildren(...kids.flat(Infinity).filter(Boolean));
const back = (href, label) => h('div', { class: 'top' }, h('a', { class: 'btn link', href }, label));
const go = (hash) => { location.hash = hash; };
const state = (q) => (q.id in P.score ? (P.score[q.id] >= PASS ? 'good' : 'bad') : null);
const cells = (qs) => h('div', { class: 'cells', 'aria-hidden': 'true' }, qs.map((q) => h('i', { class: state(q) })));

function tally(qs) {
  const good = qs.filter((q) => state(q) === 'good').length;
  const bad = qs.filter((q) => state(q) === 'bad').length;
  return { good, bad, text: good + bad === 0 ? nQuestions(qs.length) : `حليتي ${good + bad} من ${qs.length}` };
}

/* ---------- Theme: light unless she picks night ---------- */
const THEME = 'for-marmorty:theme';
const dark = () => document.documentElement.dataset.theme === 'dark';
function setTheme(name) {
  document.documentElement.dataset.theme = name;
  document.querySelector('meta[name=theme-color]').content = name === 'dark' ? '#151a35' : '#2c50cf';
}
setTheme(safeStorage().getItem(THEME) === 'dark' ? 'dark' : 'light');
function themeButton() {
  const label = () => (dark() ? 'الوضع الفاتح' : 'الوضع الليلي');
  return h('button', {
    type: 'button', class: 'theme', 'aria-label': label(), title: label(),
    onclick: (e) => {
      setTheme(dark() ? 'light' : 'dark');
      try { safeStorage().setItem(THEME, document.documentElement.dataset.theme); } catch { /* stays for this visit */ }
      e.currentTarget.textContent = dark() ? '☀' : '☾';
      e.currentTarget.ariaLabel = e.currentTarget.title = label();
    },
  }, dark() ? '☀' : '☾');
}

/* ---------- Home ---------- */
function countdown() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exam = nextExam(today);
  if (!exam) return h('h1', {}, 'كمّلي، كل مادة بتقرّبك');
  const left = Math.round((exam.date - today) / 864e5);
  const what = `امتحان ${index.find((s) => s.id === exam.id)?.nameAr ?? ''}`;
  const title = left === 0 ? `${what} النهارده` : left === 1 ? `${what} بكرة` : `باقي ${count(left, 'يوم', 'يومين', 'أيام', 'يوم')} على ${what}`;
  // One capsule per day until the last exam, coloured by the subject being studied for.
  const last = EXAMS.at(-1).date;
  const days = Array.from({ length: Math.round((last - today) / 864e5) + 1 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const e = nextExam(d);
    return h('span', { 'data-subject': e.id, class: +e.date === +d ? 'on' : null }, String(d.getDate()));
  });
  const date = (d) => d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
  return [h('h1', {}, title), h('div', {},
    h('div', { class: 'days', 'aria-hidden': 'true' }, days),
    h('p', { class: 'ends' }, h('span', {}, `النهارده ${date(today)}`), h('span', {}, `آخر امتحان ${date(last)}`)))];
}

function cover() {
  const [title, strip] = [countdown()].flat();
  return h('header', { class: 'cover' },
    h('div', { class: 'cover-top' }, h('p', { class: 'name', dir: 'ltr' }, 'for-marmorty'), themeButton()),
    h('div', { class: 'hello' }, h('div', {}, h('p', {}, 'يلا يا مرمورتي'), title), mascot('happy')),
    strip);
}

async function home() {
  const all = await Promise.all(index.map((s) => subject(s.id)));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  // Nearest exam first; finished ones go to the end.
  const order = [...EXAMS].sort((a, b) => (a.date < today) - (b.date < today) || a.date - b.date);
  paint(
    cover(),
    P.exam && h('a', { class: 'btn resume', href: '#/exam' }, P.exam.done ? 'شوفي نتيجة آخر امتحان' : 'كمّلي الامتحان المفتوح'),
    h('ul', { class: 'subjects' }, order.map((e) => all.find((s) => s.id === e.id)).filter(Boolean).map((s) => {
      const t = tally(s.questions);
      return h('li', { class: 'subject', 'data-subject': s.id }, h('a', { href: `#/s/${s.id}` },
        picture(s.id), h('h2', {}, s.nameAr), h('p', {}, t.text), bar(s.questions, t)));
    })),
    saveFailed && h('p', { class: 'soft' }, 'المتصفح مانع الحفظ، فتقدمك هيضيع لما تقفلي الصفحة. افتحي الموقع من غير وضع التصفح الخفي.'));
}

const bar = (qs, t) => {
  const pct = (n) => `width:${(n / qs.length) * 100}%`;
  return h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: pct(t.good) }), h('i', { class: 'bad', style: pct(t.bad) }));
};

/* ---------- Subject ---------- */
function examLine(id) {
  const e = EXAMS.find((x) => x.id === id);
  if (!e) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = e.date.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
  return h('p', { class: 'when' }, e.date < today ? 'خلصتي امتحانها 🎉' : `الامتحان ${day} · من ${e.time}`);
}

function subjectPage(s) {
  const wrong = dueWrong(s.questions, P.score).length;
  const flagged = s.questions.filter((q) => P.flag[q.id]).length;
  paint(
    back('#/', 'كل المواد'),
    h('header', { class: 'banner' }, h('div', {}, h('h1', {}, s.nameAr), h('p', { dir: 'ltr', style: 'text-align:right' }, s.nameEn), examLine(s.id)), picture(s.id)),
    h('div', { class: 'actions' },
      h('a', { class: 'btn main', href: `#/s/${s.id}/exam` }, 'امتحان بوقت'),
      h('a', { class: 'btn', href: `#/s/${s.id}/wrong` }, `غلطاتي (${wrong})`),
      h('a', { class: 'btn', href: `#/s/${s.id}/flag` }, `المعلّمة (${flagged})`)),
    h('ul', { class: 'list' }, s.chapters.map((c) => {
      const qs = s.questions.filter((q) => q.chapter === c.id);
      return h('li', {}, h('a', { href: `#/s/${s.id}/c/${c.id}` },
        h('h2', {}, c.titleAr), h('p', { class: 'soft' }, tally(qs).text), bar(qs, tally(qs))));
    })),
    h('p', { class: 'key' }, h('span', {}, h('span', { class: 'cells' }, h('i', { class: 'good' })), 'صح'), h('span', {}, h('span', { class: 'cells' }, h('i', { class: 'bad' })), 'محتاجة مراجعة'), h('span', {}, h('span', { class: 'cells' }, h('i')), 'لسه')));
}

/** Summary lines into blocks, one per "## " heading. */
function sections(lines) {
  const out = [];
  for (const line of lines) {
    if (line.startsWith('## ')) out.push({ title: line.slice(3), lines: [] });
    else (out.at(-1) ?? out[out.push({ title: 'الأساسيات', lines: [] }) - 1]).lines.push(line);
  }
  return out;
}

const filters = new Map();
function chapterPage(s, c) {
  const all = s.questions.filter((q) => q.chapter === c.id);
  const key = `${s.id}/${c.id}`;
  const f = filters.get(key) ?? { type: 'all', bank: false };
  filters.set(key, f);
  const chosen = all.filter((q) => (f.type === 'all' || q.type === f.type) && (!f.bank || q.bank));
  const chip = (label, on, set) => h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { set(); const y = scrollY; chapterPage(s, c); scrollTo(0, y); } }, label);
  const summary = sections(c.summary).map(({ title, lines }, i) => h('details', { class: title.startsWith('⭐') ? 'hot' : null, open: i === 0 || null },
    h('summary', {}, h('h3', {}, title)),
    h('ul', {}, lines.map((line) => h('li', /[\u0621-\u064a]/.test(line) ? {} : { dir: 'ltr', class: 'en' }, line)))));
  paint(
    back(`#/s/${s.id}`, s.nameAr),
    h('h1', {}, c.titleAr), h('p', { class: 'soft', dir: 'ltr', style: 'text-align:right' }, c.title),
    h('h2', {}, 'الشرح'), h('p', { class: 'soft' }, 'دوسي على أي عنوان علشان يفتح. اللي عليه ⭐ ركزي فيه زيادة.'),
    h('section', { class: 'summary', 'aria-label': 'الشرح' }, summary),
    h('h2', {}, 'الأسئلة'),
    h('div', { class: 'chips' },
      chip('الكل', f.type === 'all', () => { f.type = 'all'; }),
      Object.entries(TYPES).filter(([t]) => all.some((q) => q.type === t)).map(([t, label]) => chip(label, f.type === t, () => { f.type = t; })),
      all.some((q) => q.bank) && all.some((q) => !q.bank) && chip('البنك بس', f.bank, () => { f.bank = !f.bank; })),
    chosen.length ? cells(chosen) : h('p', { class: 'empty' }, 'مفيش أسئلة بالاختيار ده. اختاري نوع تاني أو شيلي "البنك بس".'),
    chosen.some((q) => q.id in P.score) && h('div', { class: 'redo' },
      h('button', { type: 'button', onclick: () => {
        if (!confirm(`هتتمسح علامات الصح والغلط لـ ${nQuestions(chosen.length)} وتحليهم كأنها أول مرة. تمام؟`)) return;
        startOver(`${key}/q`, chosen); go(`#/s/${s.id}/c/${c.id}/q`);
      } }, '↻ حلّيهم من الأول'),
      h('p', { class: 'soft' }, 'بيمسح النتيجة القديمة، من غير ما يشيل العلامات ☆.')),
    chosen.length > 0 && dock(h('button', {
      class: 'main', type: 'button',
      onclick: () => { startSession(`${key}/q`, chosen); go(`#/s/${s.id}/c/${c.id}/q`); },
    }, `ابدئي ${nQuestions(chosen.length)}`)));
}
const dock = (...kids) => h('div', { class: 'dock' }, h('div', {}, kids));

/* ---------- Practice ---------- */
function startSession(key, qs) {
  const at = qs.findIndex((q) => !(q.id in P.score));
  sessions.set(key, { qs, at: Math.max(0, at), st: {}, streak: 0 });
}
function startOver(key, qs) {
  resetScores(P.score, qs); reshuffle(qs); save();
  sessions.set(key, { qs, at: 0, st: {}, streak: 0 });
}

function practice(key, exit, exitLabel) {
  const ses = sessions.get(key);
  if (ses.at >= ses.qs.length) {
    const wrong = ses.qs.filter((q) => ses.st[q.id]?.done && scoreOf(q, ses.st[q.id]) < PASS);
    const done = ses.qs.filter((q) => ses.st[q.id]?.done).length;
    paint(back(exit, exitLabel), h('div', { class: 'empty-state' }, mascot(wrong.length ? 'happy' : 'cheer')), h('h1', {}, 'خلصتي المجموعة'),
      done > 0 && h('p', { class: 'say big' }, resultLine(Math.round((ses.qs.reduce((a, q) => a + scoreOf(q, ses.st[q.id]), 0) / done) * 100))),
      h('p', { style: 'margin:.6rem 0 1.2rem' }, done === 0 ? 'محلتيش أسئلة في المرة دي.' : wrong.length ? `حليتي ${nQuestions(done)}، ومحتاجة تراجعي ${nQuestions(wrong.length)}.` : `حليتي ${nQuestions(done)} وكلهم صح.`),
      h('div', { class: 'row' },
        wrong.length > 0 && h('button', { class: 'main', type: 'button', onclick: () => { reshuffle(wrong); sessions.set(key, { qs: wrong, at: 0, st: {}, streak: 0 }); practice(key, exit, exitLabel); scrollTo(0, 0); } }, 'عيدي الغلط'),
        done > 0 && h('button', { type: 'button', onclick: () => { startOver(key, ses.qs); practice(key, exit, exitLabel); scrollTo(0, 0); } }, '↻ حلّيهم من الأول'),
        h('a', { class: 'btn', href: exit }, `ارجعي لـ ${exitLabel}`)));
    return;
  }
  const q = ses.qs[ses.at];
  const st = (ses.st[q.id] ??= {});
  const redraw = () => { const y = scrollY; practice(key, exit, exitLabel); scrollTo(0, y); };
  const record = () => { P.score[q.id] = scoreOf(q, st); save(); };
  const check = () => {
    st.done = true; record();
    ses.streak = scoreOf(q, st) === 1 ? ses.streak + 1 : 0;
    st.streak = streakLine(ses.streak);
    redraw();
  };
  const line = st.streak ?? (st.done ? null : pathLine(ses.at, ses.qs.length));
  const move = (d) => { ses.at += d; practice(key, exit, exitLabel); scrollTo(0, 0); };
  paint(
    h('div', { class: 'top' }, h('a', { class: 'btn link', href: exit }, 'رجوع'), h('span', { class: 'grow soft', style: 'text-align:center' }, `${ses.at + 1} من ${ses.qs.length}`),
      h('button', { type: 'button', class: 'link', 'aria-pressed': String(!!P.flag[q.id]), onclick: () => { if (P.flag[q.id]) delete P.flag[q.id]; else P.flag[q.id] = 1; save(); redraw(); } }, P.flag[q.id] ? '★ معلّمة' : '☆ علّميها')),
    h('div', { class: 'track', 'aria-hidden': 'true' }, h('i', { style: `width:${((ses.at + 1) / ses.qs.length) * 100}%` })),
    line && h('p', { class: 'say pill', role: 'status' }, line),
    questionView(q, st, {
      reveal: !!st.done,
      change: (draw, picked) => {
        if (picked && !st.done) { check(); return; }
        if (st.done) record();
        if (draw) redraw();
      },
    }),
    dock(
      ses.at > 0 && h('button', { type: 'button', onclick: () => move(-1) }, 'السابق'),
      st.done ? h('button', { class: 'main', type: 'button', onclick: () => move(1) }, ses.at + 1 === ses.qs.length ? 'خلّصي' : 'التالي')
        : ['mcq', 'tf'].includes(q.type) ? h('button', { type: 'button', class: 'grow', onclick: () => move(1) }, 'عدّيه')
          : [h('button', { class: 'main', type: 'button', onclick: check }, q.type === 'essay' ? 'شوفي الإجابة' : 'صحّحي'), h('button', { type: 'button', onclick: () => move(1) }, 'عدّيه')]));
}

/* ---------- Exam ---------- */
const setup = { n: 30, chapters: new Map() };
function examSetup(s) {
  const off = setup.chapters.get(s.id) ?? new Set();
  setup.chapters.set(s.id, off);
  const pool = s.questions.filter((q) => !off.has(q.chapter));
  const n = Math.min(setup.n, pool.length);
  const redraw = () => { const y = scrollY; examSetup(s); scrollTo(0, y); };
  const start = () => {
    if (P.exam && !P.exam.done && !confirm('فيه امتحان مفتوح. لو بدأتي واحد جديد، القديم هيتمسح.')) return;
    const qs = pickExam(pool, n);
    P.exam = { subject: s.id, ids: qs.map((q) => q.id), at: 0, minutes: n, endsAt: Date.now() + n * 60000, resp: {}, done: false };
    save(); go('#/exam');
  };
  paint(back(`#/s/${s.id}`, s.nameAr), h('h1', {}, 'امتحان بوقت'),
    h('p', { class: 'soft' }, 'أسئلة عشوائية من كل الأنواع، والإجابات بتظهر بعد التسليم.'),
    h('p', { class: 'field' }, 'عدد الأسئلة'),
    h('div', { class: 'chips' }, [15, 30, 50].map((k) => h('button', { type: 'button', 'aria-pressed': String(setup.n === k), onclick: () => { setup.n = k; redraw(); } }, String(k)))),
    h('p', { class: 'field' }, 'الشباتر'),
    h('div', { class: 'chips' }, s.chapters.map((c) => h('button', { type: 'button', 'aria-pressed': String(!off.has(c.id)), onclick: () => { if (off.has(c.id)) off.delete(c.id); else off.add(c.id); redraw(); } }, c.titleAr))),
    dock(n ? h('button', { class: 'main', type: 'button', onclick: start }, `ابدئي: ${nQuestions(n)} في ${count(n, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')}`) : h('p', {}, 'اختاري شابتر واحد على الأقل.')));
}

function finishExam(qs) {
  const e = P.exam;
  e.done = true;
  for (const q of qs) {
    const st = (e.resp[q.id] ??= {});
    if (q.type !== 'essay' || !isAnswered(q, st)) P.score[q.id] = scoreOf(q, st);
  }
  save(); route();
}

function examPage(s) {
  const e = P.exam;
  const qs = e.ids.map((id) => s.questions.find((q) => q.id === id)).filter(Boolean);
  if (!qs.length) { P.exam = null; save(); go('#/'); return; }
  if (!e.done && remainingMs(e, Date.now()) === 0) { finishExam(qs); return; }
  if (e.done) { examResult(s, qs); return; }
  e.at = Math.min(Math.max(0, e.at | 0), qs.length - 1);
  const q = qs[e.at];
  const st = (e.resp[q.id] ??= {});
  const redraw = () => { const y = scrollY; examPage(s); scrollTo(0, y); };
  const move = (d) => { e.at += d; save(); examPage(s); scrollTo(0, 0); };
  const clock = h('span', { class: 'clock' });
  const tick = () => {
    const ms = remainingMs(e, Date.now());
    if (ms === 0) { clearInterval(ticker); finishExam(qs); return; }
    const sec = Math.ceil(ms / 1000);
    clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    clock.classList.toggle('low', sec <= 60);
  };
  clearInterval(ticker); ticker = setInterval(tick, 1000);
  const empty = qs.filter((x) => !isAnswered(x, e.resp[x.id])).length;
  const submit = () => {
    const left = qs.filter((x) => !isAnswered(x, e.resp[x.id])).length;
    if (confirm(left ? `لسه ${nQuestions(left)} من غير إجابة. تسلّمي؟` : 'تسلّمي الامتحان؟')) finishExam(qs);
  };
  paint(
    h('div', { class: 'top' }, clock, h('span', { class: 'grow soft', style: 'text-align:center' }, `${e.at + 1} من ${qs.length}`), h('button', { type: 'button', class: 'link', onclick: submit }, 'سلّمي')),
    h('div', { class: 'track', 'aria-hidden': 'true' }, h('i', { style: `width:${((qs.length - empty) / qs.length) * 100}%` })),
    pathLine(e.at, qs.length) && h('p', { class: 'say pill' }, pathLine(e.at, qs.length)),
    questionView(q, st, { reveal: false, change: (draw) => { save(); if (draw) redraw(); } }),
    dock(e.at > 0 && h('button', { type: 'button', onclick: () => move(-1) }, 'السابق'),
      e.at + 1 < qs.length ? h('button', { class: 'main', type: 'button', onclick: () => move(1) }, 'التالي') : h('button', { class: 'main', type: 'button', onclick: submit }, 'سلّمي الامتحان')));
  tick();
}

function examResult(s, qs) {
  const e = P.exam;
  const total = qs.reduce((a, q) => a + scoreOf(q, e.resp[q.id]), 0);
  const pct = Math.round((total / qs.length) * 100);
  const waiting = qs.filter((q) => q.type === 'essay' && isAnswered(q, e.resp[q.id]) && !e.resp[q.id].ticks?.length).length;
  const redraw = () => { const y = scrollY; examResult(s, qs); scrollTo(0, y); };
  paint(back(`#/s/${s.id}`, s.nameAr), h('div', { class: 'empty-state' }, mascot(pct >= 85 ? 'cheer' : pct >= 50 ? 'happy' : 'oops')), h('h1', {}, `نتيجتك ${pct}%`),
    h('p', { class: 'say big' }, resultLine(pct)),
    h('p', {}, `${Math.round(total * 10) / 10} من ${qs.length}.${pct < 100 ? ' اللي غلطتي فيه نزل في غلطاتي.' : ''}`),
    waiting > 0 && h('p', { class: 'soft' }, `باقي تصححي المقالي بنفسك (${nQuestions(waiting)})، والنتيجة هتزيد.`),
    h('div', { class: 'row', style: 'margin:1rem 0' }, h('a', { class: 'btn main', href: `#/s/${s.id}/exam` }, 'امتحان جديد'), h('a', { class: 'btn', href: `#/s/${s.id}/wrong` }, 'راجعي غلطاتي'),
      h('button', { type: 'button', onclick: () => {
        reshuffle(qs);
        P.exam = { ...e, at: 0, endsAt: Date.now() + e.minutes * 60000, resp: {}, done: false };
        save(); route(); scrollTo(0, 0);
      } }, '↻ نفس الامتحان من الأول')),
    qs.map((q) => {
      const st = (e.resp[q.id] ??= {});
      return h('div', { class: 'review' }, questionView(q, st, { reveal: true, change: (draw) => { P.score[q.id] = scoreOf(q, st); save(); if (draw) redraw(); } }));
    }));
}

/* ---------- Routes ---------- */
async function route() {
  clearInterval(ticker);
  const [, top, id, part, n, last] = location.hash.split('/');
  const inside = top === 's' ? id : top === 'exam' ? P.exam?.subject : null;
  if (inside) document.body.dataset.subject = inside; else delete document.body.dataset.subject;
  try {
    if (top === 'exam' && P.exam) {
      const s = await subject(P.exam.subject);
      if (s) { examPage(s); return; }
      P.exam = null; save();
    }
    const s = top === 's' ? await subject(id) : null;
    if (!s) { await home(); return; }
    if (part === 'c') {
      const c = s.chapters.find((x) => String(x.id) === n);
      if (c && last === 'q') {
        const key = `${id}/${c.id}/q`;
        if (!sessions.has(key)) startSession(key, s.questions.filter((q) => q.chapter === c.id));
        practice(key, `#/s/${id}/c/${c.id}`, c.titleAr); return;
      }
      if (c) { chapterPage(s, c); return; }
    }
    if (part === 'exam') { examSetup(s); return; }
    if (part === 'wrong' || part === 'flag') {
      const qs = part === 'wrong' ? dueWrong(s.questions, P.score) : s.questions.filter((q) => P.flag[q.id]);
      if (!qs.length) {
        paint(back(`#/s/${id}`, s.nameAr), h('p', { class: 'empty' }, part === 'wrong' ? 'مفيش غلطات متسجلة. أي سؤال تغلطي فيه هيظهر هنا لحد ما تحليه صح.' : 'مفيش أسئلة معلّمة. دوسي ☆ فوق أي سؤال علشان ترجعيله من هنا.'));
        return;
      }
      sessions.set(`${id}/${part}`, { qs, at: 0, st: {} });
      practice(`${id}/${part}`, `#/s/${id}`, s.nameAr); return;
    }
    subjectPage(s);
  } catch (err) {
    console.error(err);
    paint(h('p', { class: 'empty' }, 'الأسئلة متحملتش. اتأكدي من النت وجربي تاني.'), h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'main', type: 'button', onclick: () => (index.length ? route() : boot()) }, 'جربي تاني')));
  }
}

async function boot() {
  try { index = await getJson('data/index.json'); } catch { index = []; }
  if (!index.length) {
    paint(h('p', { class: 'empty' }, 'الأسئلة متحملتش. اتأكدي من النت وجربي تاني.'), h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'main', type: 'button', onclick: boot }, 'جربي تاني')));
    return;
  }
  await route();
}
addEventListener('hashchange', async () => { await route(); scrollTo(0, 0); });
boot();
