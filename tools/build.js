// Turns content/*.txt into site/data/*.json. Format is described in content/README.md.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const ORDER = ['maternity', 'pediatric', 'biostat', 'research', 'health-ed', 'english'];
const split = (s, by) => s.split(by).map((x) => x.trim());

export function parse(text) {
  const subject = { chapters: [], questions: [] };
  const errors = [];
  const passages = {};
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const fail = (why) => errors.push(`line ${i + 1}: ${why}: ${line.slice(0, 80)}`);
    if (!line) return;
    if (line[0] === '@') {
      const [id, nameAr, nameEn, file] = split(line.slice(1), '|');
      Object.assign(subject, { id, nameAr, nameEn, file });
      return;
    }
    if (line[0] === '#') {
      const [id, title, titleAr] = split(line.slice(1), '|');
      subject.chapters.push({ id: Number(id), title, titleAr, summary: [] });
      return;
    }
    const chapter = subject.chapters.at(-1);
    if (!chapter) return fail('content before a chapter');
    if (line[0] === '~') { chapter.summary.push(line.slice(1).trim()); return; }

    if (line.startsWith('P ')) {
      const [key, passage] = split(line.slice(2), '|');
      passages[key] = passage;
      return;
    }
    const [body, explain] = split(line, ' >> ');
    const [head, qText, qAr, ...rest] = split(body, ' | ');
    const m = head.match(/^([MTCXED]) (\d+)(.*)$/);
    if (!m) return fail('unknown line');
    const [, kind, page, flags] = m;
    const type = { M: 'mcq', T: 'tf', C: 'complete', X: 'match', E: 'essay', D: 'essay' }[kind];
    const q = { type, chapter: chapter.id, q: qText, qAr, page: Number(page) };
    if (/\bb/.test(flags)) q.bank = true;
    if (flags.includes('!')) q.review = true;
    if (explain) q.explain = explain;
    const key = flags.match(/\bp(\w+)/)?.[1];
    if (key && !(q.passage = passages[key])) fail('unknown passage');

    if (kind === 'M') {
      q.options = rest.map((o) => o.replace(/^\*/, ''));
      const right = rest.flatMap((o, k) => (o[0] === '*' ? [k] : []));
      if (right.length !== 1) fail(`needs one correct option, has ${right.length}`);
      if (new Set(q.options).size !== q.options.length || q.options.length < 2) fail('bad options');
      [q.answer] = right;
    } else if (kind === 'T') {
      if (!/^[TF]$/.test(rest[0]) || rest.length !== 1) fail('needs T or F');
      q.answer = rest[0] === 'T';
    } else if (kind === 'C') {
      q.answers = rest.map((a) => split(a, ' / '));
      q.need = Number(flags.match(/n(\d)/)?.[1] ?? 1);
      if (!rest.length || q.need > rest.length) fail('fewer answers than blanks');
      const blanks = (qText.match(/…/g) ?? []).length;
      if (/\bo\b/.test(flags)) q.ordered = true;
      if (blanks >= 2 && blanks === q.need && !/a … and a …/.test(qText)) q.ordered = true;
      if (blanks === 0 && q.need === 1) fail('no blank');
      if (subject.id === 'english' && chapter.id !== 1 && chapter.id !== 7) q.strict = true;
    } else if (kind === 'X') {
      q.pairs = rest.map((p) => { const k = p.indexOf(' = '); return [p.slice(0, k).trim(), p.slice(k + 3).trim()]; });
      if (q.pairs.length < 3 || rest.some((p) => !p.includes(' = '))) fail('bad pairs');
      if (new Set(q.pairs.map((p) => p[0])).size !== q.pairs.length) fail('repeated left side');
    } else {
      q.points = rest;
      if (!rest.length) fail('no points');
      if (kind === 'D') q.define = true;
    }
    if (!qText || !qAr) fail('missing question or translation');
    q.id = `${subject.id}-${createHash('sha1').update(kind + chapter.id + qText + rest.join('|')).digest('hex').slice(0, 8)}`;
    subject.questions.push(q);
  });

  const seen = new Set();
  for (const q of subject.questions) {
    if (seen.has(q.id)) errors.push(`duplicate question: ${q.q}`);
    seen.add(q.id);
  }
  for (const c of subject.chapters) {
    if (!c.summary.length) errors.push(`chapter ${c.id} has no summary`);
    if (!subject.questions.some((q) => q.chapter === c.id)) errors.push(`chapter ${c.id} has no questions`);
  }
  return { subject, errors };
}

export function loadAll() {
  const dir = new URL('content/', ROOT);
  return readdirSync(dir).filter((f) => f.endsWith('.txt'))
    .map((f) => parse(readFileSync(new URL(f, dir), 'utf8')))
    .sort((a, b) => ORDER.indexOf(a.subject.id) - ORDER.indexOf(b.subject.id));
}

const indexOf = (subjects) => subjects.map((s) => ({ id: s.id, nameAr: s.nameAr, nameEn: s.nameEn, count: s.questions.length }));

/** One classic script with the code and the data, so index.html also opens by double click (file:// blocks modules and fetch). */
export function bundle(subjects) {
  const data = { 'data/index.json': indexOf(subjects) };
  for (const s of subjects) data[`data/${s.id}.json`] = s;
  const modules = ['logic', 'art', 'views', 'app'].map((name) => {
    const names = [];
    const code = readFileSync(new URL(`site/js/${name}.js`, ROOT), 'utf8').replace(/\r\n/g, '\n')
      .replace(/^import (\{.*\}) from '\.\/(\w+)\.js';$/gm, 'const $1 = $2Module;')
      .replace(/^export ((?:async )?function|const) (\w+)/gm, (_, kind, id) => { names.push(id); return `${kind} ${id}`; });
    return `const ${name}Module = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();\n`;
  });
  return `// Generated by tools/build.js. Edit site/js and content instead.\n(() => {\n'use strict';\nglobalThis.DATA = ${JSON.stringify(data)};\n${modules.join('')}})();\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = loadAll();
  const errors = all.flatMap((r) => r.errors.map((e) => `${r.subject.id} ${e}`));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  mkdirSync(new URL('site/data/', ROOT), { recursive: true });
  const subjects = all.map((r) => r.subject);
  for (const s of subjects) {
    writeFileSync(new URL(`site/data/${s.id}.json`, ROOT), JSON.stringify(s));
    const n = (t) => s.questions.filter((q) => q.type === t).length;
    console.log(s.id.padEnd(11), 'total', s.questions.length, 'mcq', n('mcq'), 'tf', n('tf'), 'complete', n('complete'), 'match', n('match'), 'essay', n('essay'), 'bank', s.questions.filter((q) => q.bank).length);
  }
  const index = indexOf(subjects);
  writeFileSync(new URL('site/bundle.js', ROOT), bundle(subjects));
  writeFileSync(new URL('site/data/index.json', ROOT), JSON.stringify(index));
  console.log('total', index.reduce((a, s) => a + s.count, 0), 'in', fileURLToPath(new URL('site/data/', ROOT)));
}
