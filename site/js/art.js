// Original drawings: the mascot and one picture per subject. Fixed strings only, never user text.
const svg = (cls, box, body) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;
  return t.content.firstChild;
};

const FACES = {
  happy: '<circle cx="45" cy="68" r="4.5"/><circle cx="75" cy="68" r="4.5"/><path d="M48 80q12 11 24 0" fill="none" stroke="#3b1020" stroke-width="4" stroke-linecap="round"/>',
  cheer: '<path d="M39 69q6-9 12 0M69 69q6-9 12 0" fill="none" stroke="#3b1020" stroke-width="4" stroke-linecap="round"/><path d="M46 77h28q-3 17-14 17t-14-17z"/>',
  oops: '<circle cx="45" cy="70" r="4.5"/><circle cx="75" cy="70" r="4.5"/><path d="M50 86q10-7 20 0" fill="none" stroke="#3b1020" stroke-width="4" stroke-linecap="round"/>',
};

/** A heart in a nurse cap. mood: happy | cheer | oops */
export const mascot = (mood = 'happy') => svg(`mascot ${mood}`, '0 0 120 120',
  `<path d="M60 112C30 92 10 76 10 56c0-15 11-26 25-26 11 0 20 6 25 15 5-9 14-15 25-15 14 0 25 11 25 26 0 20-20 36-50 56z" fill="#ff7d9c"/>
   <path d="M31 40q29-13 58 0l-5-26q-24-9-48 0z" fill="#fff" stroke="#d9def0" stroke-width="2" stroke-linejoin="round"/>
   <path d="M56 16h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="#17a673"/>
   <g fill="#ffb3c4"><ellipse cx="32" cy="79" rx="7" ry="4.5"/><ellipse cx="88" cy="79" rx="7" ry="4.5"/></g>
   <g fill="#3b1020">${FACES[mood]}</g>`);

const LINE = 'fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
const PICTURES = {
  // a swaddled baby
  maternity: `<path d="M18 30c0-30 28-24 28-2 0 18-9 28-14 30-5-2-14-12-14-28z"/><circle cx="32" cy="22" r="12"/><path d="M27 21h.1M37 21h.1M28 27q4 3 8 0M19 36l23 17M45 36L24 54"/>`,
  // a teddy bear
  pediatric: `<circle cx="16" cy="17" r="8"/><circle cx="48" cy="17" r="8"/><circle cx="32" cy="35" r="21"/><ellipse cx="32" cy="43" rx="9" ry="7"/><path d="M24 30h.1M40 30h.1M29 41h6M32 42v4"/>`,
  // bars and a rising line
  biostat: `<path d="M8 8v48h48M18 56V42M31 56V34M44 56V26M16 28l13-10 9 4 15-13"/>`,
  // a magnifier over a page
  research: `<path d="M44 20V8H10v48h24M18 20h16M18 30h8"/><circle cx="41" cy="39" r="13"/><path d="M50 49l9 9"/>`,
  // an apple
  'health-ed': `<path d="M32 20c-18-10-28 6-22 22 5 14 13 18 22 13 9 5 17 1 22-13 6-16-4-32-22-22zM32 20q-1-9 6-13M38 13q8-8 14-3-6 9-14 3M18 30q-3 5-1 11"/>`,
  // a speech bubble with Aa
  english: `<path d="M8 12h48v34H30L16 57V46H8zM17 38l8-18 8 18M20 32h10M48 29v9M48 32c-9-6-12 8 0 4"/>`,
};

export const picture = (id) => svg('picture', '0 0 64 64', `<g ${LINE}>${PICTURES[id] ?? ''}</g>`);
