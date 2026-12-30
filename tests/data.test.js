import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, loadAll } from '../tools/build.js';
import { grade } from '../site/js/logic.js';

const wrap = (line) => parse(`@ x | س | X | x.pdf\n# 1 | A | أ\n~ ملخص\n${line}`).errors.length;

test('parser rejects broken questions', () => {
  assert.equal(wrap('M 1 | q | س | *a | b'), 0);
  assert.ok(wrap('M 1 | q | س | a | b'));
  assert.ok(wrap('M 1 | q | س | *a | *b'));
  assert.ok(wrap('T 1 | q | س | X'));
  assert.ok(wrap('C 1 n3 | q | س | a | b'));
  assert.ok(wrap('M x | q | س | *a | b'));
  assert.ok(wrap('T 1 | q | س | T\nT 1 | q | س | T'));
});

test('the o flag makes blanks ordered', () => {
  const { subject } = parse('@ x | س | X | x.pdf\n# 1 | A | أ\n~ ملخص\nC 1 n2 o | In order: | س | First | Second');
  assert.equal(grade(subject.questions[0], ['Second', 'First']), 0);
});

const pages = { maternity: 158, pediatric: 103, biostat: 37, research: 23, 'health-ed': 33, english: 132 };

for (const { subject, errors } of loadAll()) {
  test(`${subject.id}: content is valid and every model answer grades as full marks`, () => {
    assert.deepEqual(errors, []);
    for (const q of subject.questions) {
      assert.ok(q.page >= 1 && q.page <= pages[subject.id], q.q);
      const model = {
        mcq: () => q.answer,
        tf: () => q.answer,
        complete: () => q.answers.slice(0, q.need).map((a) => a[0]),
        match: () => q.pairs.map((p) => p[1]),
        essay: () => q.points.map((_, i) => i),
      }[q.type]();
      assert.equal(grade(q, model), 1, q.q);
    }
  });
}

test('a question can carry a reading passage', () => {
  const { subject, errors } = parse('@ x | س | X | x.pdf\n# 1 | A | أ\n~ ملخص\nP k | The sun rises.\nT 1 pk | q | س | T');
  assert.deepEqual(errors, []);
  assert.equal(subject.questions[0].passage, 'The sun rises.');
  assert.ok(wrap('T 1 pz | q | س | T'));
});
