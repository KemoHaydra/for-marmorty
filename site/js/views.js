// Draws one question of any type. State `st` belongs to the caller:
// { r: response, ok: [blanks she accepted], done: bool, showAr: bool, active: match row }
import { grade, matchBlanks, shuffle, pickCheer } from './logic.js';
import { mascot } from './art.js';

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

export const TYPES = { mcq: 'اختياري', tf: 'صح وغلط', complete: 'أكمل', match: 'توصيل', essay: 'مقالي' };

/** Score 0..1, counting blanks she accepted herself. Essays use ticked points. */
export function scoreOf(q, st) {
  if (!st) return 0;
  if (q.type === 'essay') return grade(q, st.ticks ?? []);
  if (q.type === 'complete') {
    const auto = matchBlanks(q, st.r);
    return auto.filter((ok, i) => ok || st.ok?.[i]).length / q.need;
  }
  return grade(q, st.r);
}

export function isAnswered(q, st) {
  if (!st || st.r === undefined || st.r === null) return false;
  if (q.type === 'complete') return Array.from(st.r).some((x) => x?.trim());
  if (q.type === 'match') return Array.from(st.r).some(Boolean);
  if (q.type === 'essay') return !!st.r.trim();
  return true;
}

const KEEP_ORDER = /\b(all|none|both|neither)\b|^[a-d] ?(&|and|,)/i;
const orders = new Map();
function optionOrder(q) {
  if (!orders.has(q.id)) {
    const idx = q.options.map((_, i) => i);
    orders.set(q.id, q.options.some((o) => KEEP_ORDER.test(o)) ? idx : shuffle(idx));
  }
  return orders.get(q.id);
}
const pools = new Map();
function rightPool(q) {
  if (!pools.has(q.id)) pools.set(q.id, shuffle(q.pairs.map((p) => p[1])));
  return pools.get(q.id);
}

/** `reveal`: show marking. `change(redraw)`: called after any edit of st. */
export function questionView(q, st, { reveal, change }) {
  const body = { mcq, tf, complete, match, essay }[q.type](q, st, reveal, change);
  return h('section', {},
    h('div', { class: 'tags' },
      h('span', {}, q.define ? 'مقالي: تعريف' : TYPES[q.type]),
      h('span', {}, q.bank ? 'من البنك' : 'من المحاضرة'),
      h('span', {}, `صفحة ${q.page}`),
      q.review && h('span', { class: 'warn' }, 'راجعيها')),
    q.passage && h('details', { class: 'passage', open: true }, h('summary', {}, 'القطعة'), h('p', { dir: 'ltr', lang: 'en' }, q.passage)),
    h('p', { class: 'q', dir: 'auto', lang: 'en' }, q.q),
    h('button', { class: 'link', type: 'button', 'aria-expanded': String(!!st.showAr), onclick: () => { st.showAr = !st.showAr; change(true); } },
      st.showAr ? 'اخفي الترجمة' : 'ترجمة السؤال'),
    st.showAr && h('p', { class: 'trans' }, q.qAr),
    h('div', { class: 'answer' }, body),
    reveal && q.review && h('p', { class: 'soft' }, 'السؤال ده صياغته محيرة، أو فيه اختلاف، أو مش في المحاضرة. راجعيه مع الدكتور أو زمايلك.'));
}

/** Drop the shuffled orders so a repeat looks new. */
export function reshuffle(questions) {
  for (const q of questions) { orders.delete(q.id); pools.delete(q.id); }
}

/** One cheer per answer, kept in `st` so redraws don't change it. */
function cheerFor(st, score) {
  const kind = score === 1 ? 'right' : score > 0 ? 'partial' : 'wrong';
  if (st.cheer?.kind !== kind) st.cheer = { kind, text: pickCheer(kind) };
  return st.cheer.text;
}

const verdict = (st, score, ...kids) => h('div', { class: `result ${score === 1 ? 'good-box' : 'bad-box'}`, role: 'status' },
  h('div', { class: 'cheer-line' }, mascot(score === 1 ? 'cheer' : 'oops'),
    h('div', {}, h('strong', {}, score === 1 ? 'إجابة صح' : score > 0 ? 'إجابة ناقصة' : 'إجابة غلط'), h('p', { class: 'say' }, cheerFor(st, score)))), ...kids);
const why = (q) => q.explain && h('p', {}, q.explain);

function choices(q, st, reveal, change, items, cls) {
  return h('div', { class: `opts ${cls}` }, items.map(([value, label], n) => {
    const picked = st.r === value;
    const right = reveal && value === q.answer;
    const wrong = reveal && picked && !right;
    return h('button', {
      type: 'button', dir: 'auto', disabled: reveal, 'aria-pressed': String(picked),
      class: right ? 'good' : wrong ? 'bad' : picked ? 'picked' : null,
      onclick: () => { st.r = value; change(true, true); },
    }, cls !== 'two' && h('span', { class: 'abc', 'aria-hidden': 'true' }, 'ABCDEFGH'[n]), h('span', {}, label), right && h('span', { class: 'mark' }, '✓'), wrong && h('span', { class: 'mark' }, '✗'));
  }));
}

const mcq = (q, st, reveal, change) => [
  choices(q, st, reveal, change, optionOrder(q).map((i) => [i, q.options[i]]), ''),
  reveal && verdict(st, scoreOf(q, st), why(q))];

const tf = (q, st, reveal, change) => [
  choices(q, st, reveal, change, [[true, 'صح'], [false, 'غلط']], 'two'),
  reveal && verdict(st, scoreOf(q, st), !why(q) && scoreOf(q, st) < 1 && h('p', {}, `العبارة ${q.answer ? 'صح' : 'غلط'}.`), why(q))];

function complete(q, st, reveal, change) {
  st.r ??= [];
  const auto = matchBlanks(q, st.r);
  const model = q.answers.map((a) => a.join(' / '));
  return [
    !reveal && !q.ordered && q.answers.length > 1 && h('p', { class: 'soft' }, q.answers.length > q.need ? `اكتبي ${q.need} بأي ترتيب، من ${q.answers.length} إجابات مقبولة.` : 'بأي ترتيب.'),
    Array.from({ length: q.need }, (_, i) => {
      const ok = auto[i] || st.ok?.[i];
      return h('div', { class: 'blank' },
        q.need > 1 && h('label', { for: `b${q.id}${i}` }, String(i + 1)),
        h('input', {
          id: `b${q.id}${i}`, dir: 'auto', type: 'text', value: st.r[i] ?? '', readonly: reveal, class: reveal ? (ok ? 'good-box' : 'bad-box') : null,
          autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', 'aria-label': `الفراغ ${i + 1}`,
          oninput: (e) => { st.r[i] = e.target.value; change(false); },
          onkeydown: (e) => { if (e.key === 'Enter') { const next = e.target.closest('.blank').nextElementSibling?.querySelector('input'); next ? next.focus() : e.target.blur(); } },
        }),
        reveal && !auto[i] && st.r[i]?.trim() && h('button', {
          type: 'button', 'aria-pressed': String(!!ok),
          onclick: () => { st.ok ??= []; st.ok[i] = !st.ok[i]; change(true); },
        }, ok ? 'رجّعيها غلط' : 'احسبها صح'));
    }),
    reveal && verdict(st, scoreOf(q, st),
      h('p', {}, q.answers.length > q.need ? 'الإجابات المقبولة:' : 'الإجابة:'),
      h('ul', { dir: 'ltr' }, model.map((m, i) => h('li', {}, q.ordered ? `${i + 1}. ${m}` : m))), why(q)),
  ];
}

function match(q, st, reveal, change) {
  st.r ??= [];
  const left = [...rightPool(q)];
  st.r.forEach((v) => { const k = left.indexOf(v); if (v && k >= 0) left.splice(k, 1); });
  const firstEmpty = q.pairs.findIndex((_, i) => !st.r[i]);
  if (st.active === undefined || st.r[st.active]) st.active = firstEmpty;
  return [
    !reveal && h('p', { class: 'soft' }, 'اختاري الخانة، وبعدها الإجابة من تحت. دوسي على خانة مليانة علشان تفضيها.'),
    q.pairs.map(([l, right], i) => {
      const ok = st.r[i] === right;
      return h('div', { class: 'pair' },
        h('span', { dir: 'auto' }, l),
        h('button', {
          type: 'button', dir: 'auto', disabled: reveal, 'aria-label': `${l}: ${st.r[i] || 'فاضية'}`,
          class: reveal ? (ok ? 'good filled' : 'bad filled') : st.r[i] ? 'filled' : i === st.active ? 'active' : null,
          onclick: () => { st.r[i] = null; st.active = i; change(true); },
        }, st.r[i] || (reveal ? 'فاضية' : '…')),
        reveal && !ok && h('small', { dir: 'auto' }, `✓ ${right}`));
    }),
    !reveal && left.length > 0 && h('div', { class: 'pool' }, left.map((v) => h('button', {
      type: 'button', dir: 'auto',
      onclick: () => { st.r[st.active] = v; st.active = undefined; change(true); },
    }, v))),
    reveal && verdict(st, scoreOf(q, st), why(q)),
  ];
}

function essay(q, st, reveal, change) {
  st.ticks ??= [];
  return [
    (!reveal || st.r) && h('textarea', {
      dir: 'auto', readonly: reveal, 'aria-label': 'إجابتك', placeholder: 'اكتبي هنا، أو جاوبي في ورقة أو بصوت عالي', oninput: (e) => { st.r = e.target.value; change(false); }, value: st.r ?? '',
    }),
    reveal && h('div', { class: 'result', style: 'border-color:var(--line)' },
      h('strong', {}, `علّمي على النقط اللي قلتيها: ${st.ticks.length} من ${q.points.length}`),
      q.points.map((p, i) => h('label', { class: 'point', dir: /^[\u0600-\u06ff]/.test(p) ? 'rtl' : 'ltr' },
        h('input', {
          type: 'checkbox', checked: st.ticks.includes(i),
          onchange: (e) => { st.ticks = e.target.checked ? [...st.ticks, i] : st.ticks.filter((x) => x !== i); change(true); },
        }), h('span', {}, p))), why(q)),
  ];
}
