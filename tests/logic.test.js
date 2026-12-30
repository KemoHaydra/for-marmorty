import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, matchBlanks, loadProgress, saveProgress, pickExam, remainingMs, shuffle, dueWrong, resetScores, streakLine, resultLine, EXAMS, nextExam } from '../site/js/logic.js';

const store = (v) => ({ v, getItem() { return this.v ?? null; }, setItem(_, x) { this.v = x; } });

test('mcq and tf', () => {
  assert.equal(grade({ type: 'mcq', answer: 2 }, 2), 1);
  assert.equal(grade({ type: 'mcq', answer: 2 }, 0), 0);
  assert.equal(grade({ type: 'tf', answer: false }, false), 1);
  assert.equal(grade({ type: 'tf', answer: false }, null), 0);
});

test('complete ignores case, spaces, punctuation and articles', () => {
  const q = { type: 'complete', need: 1, answers: [['Placenta']] };
  assert.equal(grade(q, ['  the PLACENTA. ']), 1);
  assert.equal(grade(q, ['']), 0);
});

test('complete list accepts any order, any valid item, no double counting', () => {
  const q = { type: 'complete', need: 2, answers: [['Tonic'], ['Clonic'], ['Coma']] };
  assert.equal(grade(q, ['coma', 'tonic']), 1);
  assert.equal(grade(q, ['coma', 'coma']), 0.5);
  assert.deepEqual(matchBlanks(q, ['coma', 'xx']), [true, false]);
});

test('complete tolerates a small typo in long words only', () => {
  const q = { type: 'complete', need: 1, answers: [['Choriocarcinoma']] };
  assert.equal(grade(q, ['choriocarcenoma']), 1);
  assert.equal(grade({ type: 'complete', need: 1, answers: [['LH']] }, ['FH']), 0);
  assert.equal(grade({ type: 'complete', need: 1, answers: [['24']] }, ['12']), 0);
});

test('ordered blanks must be in order', () => {
  const q = { type: 'complete', need: 2, ordered: true, answers: [['12'], ['24']] };
  assert.equal(grade(q, ['24', '12']), 0);
  assert.equal(grade(q, ['12', '24']), 1);
});

test('similar opposite answers and grammar forms stay strict', () => {
  assert.equal(grade({ type: 'complete', need: 1, answers: [['Oligohydramnios']] }, ['Polyhydramnios']), 0);
  assert.equal(grade({ type: 'complete', need: 1, strict: true, answers: [['discovered']] }, ['discover']), 0);
});

test('match gives partial credit', () => {
  const q = { type: 'match', pairs: [['a', '1'], ['b', '2'], ['c', '3'], ['d', '4']] };
  assert.equal(grade(q, ['1', '2', '4', '3']), 0.5);
  assert.equal(grade({ type: 'match', pairs: [['a', 'x'], ['b', 'x']] }, ['x', 'x']), 1);
});

test('essay is self marked by points', () => {
  assert.equal(grade({ type: 'essay', points: ['a', 'b', 'c', 'd'] }, [0, 1]), 0.5);
});

test('progress survives empty and corrupt storage', () => {
  for (const v of [undefined, '{bad', 'null', '[]', '{"score":5}']) {
    const p = loadProgress(store(v));
    assert.deepEqual([p.score, p.flag, p.exam], [{}, {}, null]);
  }
  const s = store();
  saveProgress(s, { score: { x: 1 }, flag: { y: 1 }, exam: null });
  assert.equal(loadProgress(s).score.x, 1);
  assert.doesNotThrow(() => saveProgress({ setItem() { throw new Error('full'); } }, {}));
});

test('dueWrong ignores questions that no longer exist', () => {
  assert.deepEqual(dueWrong([{ id: 'a' }, { id: 'b' }], { a: 0.4, gone: 0, b: 1 }).map(q => q.id), ['a']);
});

test('pickExam has no duplicates and mixes types', () => {
  const qs = ['mcq', 'tf', 'complete', 'match', 'essay'].flatMap(t => Array.from({ length: 10 }, (_, i) => ({ id: t + i, type: t })));
  const e = pickExam(qs, 20);
  assert.equal(new Set(e.map(q => q.id)).size, 20);
  assert.equal(new Set(e.map(q => q.type)).size, 5);
  assert.equal(pickExam(qs.slice(0, 3), 20).length, 3);
});

test('remainingMs never negative', () => {
  assert.equal(remainingMs({ endsAt: 100 }, 500), 0);
  assert.equal(remainingMs({ endsAt: 900 }, 500), 400);
});

test('shuffle keeps items', () => {
  assert.deepEqual(shuffle([1, 2, 3]).sort(), [1, 2, 3]);
});

test('starting over forgets only the chosen questions', () => {
  const score = { a: 1, b: 0, c: 1 };
  resetScores(score, [{ id: 'a' }, { id: 'b' }, { id: 'x' }]);
  assert.deepEqual(score, { c: 1 });
});

test('a streak is celebrated every few right answers, not on every one', () => {
  assert.equal(streakLine(1), null);
  assert.equal(streakLine(4), null);
  assert.match(streakLine(3), /3/);
  assert.match(streakLine(10), /10/);
});

test('every exam result gets an encouraging line', () => {
  for (const pct of [0, 49, 50, 70, 85, 100]) assert.ok(resultLine(pct));
});

test('next exam moves through the timetable', () => {
  assert.equal(nextExam(new Date(2026, 11, 30)).id, 'pediatric');
  assert.equal(nextExam(new Date(2027, 0, 9)).id, 'pediatric');
  assert.equal(nextExam(new Date(2027, 0, 10)).id, 'biostat');
  assert.equal(nextExam(new Date(2027, 0, 21)), undefined);
  assert.equal(EXAMS.length, 6);
});
