import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { bundle, loadAll } from '../tools/build.js';

const read = (p) => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// Browsers block modules and fetch on file://, so the page must work from one classic script.
test('index.html opens without a server', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /type="module"/);
  assert.match(html, /<script defer src="bundle\.js"><\/script>/);
  new vm.Script(read('bundle.js')); // throws on leftover import/export
});

test('bundle.js is up to date (run: node tools/build.js)', () => {
  assert.ok(read('bundle.js') === bundle(loadAll().map((r) => r.subject)));
});
