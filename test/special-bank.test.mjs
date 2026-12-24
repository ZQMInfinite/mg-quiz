import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Special = require('../site/special-bank');
const { buildSpecialBank } = require('../build/special-bank.cjs');
const curation = require('../build/special-curation.json');
const { sanitize, mergeState } = require('../lib/state');
const { bankOf } = require('../site/practice-state');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(new URL('../site/explanations.js', import.meta.url), 'utf8'), context);
const data = JSON.parse(JSON.stringify(context.window.QB));
const refs = context.window.QB_EXPLANATIONS;

test('curated special bank only references existing unique questions and preserves all original banks', () => {
  assert.equal(data.q.length, 948);
  assert.equal(data.f.length, 765);
  assert.equal(data.w.length, 7);
  const generated = buildSpecialBank(data.f, data.q.length, curation);
  assert.deepEqual(data.special, generated);
  assert.equal(generated.total, 116);
  assert.equal(generated.core, 99);
  assert.equal(generated.background, 17);
  assert.equal(new Set(generated.entries.map(entry => entry.qid)).size, generated.total);
  for (const entry of generated.entries) {
    assert.equal(data.f[entry.qid - 948].sourceId, entry.sourceId);
    assert.ok(refs[entry.sourceId].length >= 30);
    assert.ok(Special.categories.some(category => entry.categories.includes(category.id)));
    assert.ok(Special.methods.some(method => entry.methods.includes(method.id)));
  }
});

test('classification separates congresses, plenums, works and background references without keyword false positives', () => {
  const bySource = new Map(data.special.entries.map(entry => [entry.sourceId, entry]));
  assert.ok(bySource.get('offline:121').categories.includes('congress'));
  assert.ok(!bySource.get('offline:121').categories.includes('plenum'));
  assert.ok(bySource.get('offline:162').categories.includes('plenum'));
  assert.ok(bySource.get('offline:162').categories.includes('documents'));
  assert.ok(bySource.get('offline:105').categories.includes('works'));
  assert.ok(bySource.get('offline:105').subjects.includes('星星之火'));
  assert.ok(bySource.get('offline:316').methods.includes('compare'));
  assert.equal(bySource.get('offline:455').scope, 'background');
  assert.equal(bySource.get('offline:111').scope, 'background');
  assert.ok(bySource.get('offline:780').methods.includes('time'));
  for (const id of [120, 152, 224, 269, 278, 335, 415, 517, 741, 746]) assert.equal(bySource.has('offline:' + id), false);
});

test('all six categories and five question methods filter consistently with deduplicated totals', () => {
  const entries = data.special.entries;
  for (const scope of ['core', 'background', 'all']) {
    for (const category of ['all', ...Special.categories.map(item => item.id)]) {
      for (const method of ['all', ...Special.methods.map(item => item.id)]) {
        const filter = { scope, category, method };
        const selected = Special.select(entries, filter);
        assert.ok(selected.every(entry => Special.matches(entry, filter)));
        assert.equal(new Set(selected.map(entry => entry.qid)).size, selected.length);
        assert.deepEqual(Special.select(entries.concat(entries), filter), selected);
        assert.equal(bankOf({ bank: Special.bankKey(filter) }), Special.bankKey(filter));
        assert.deepEqual(Special.filterFromBank(Special.bankKey(filter)), filter);
      }
    }
  }
  const categorySum = Special.categories.reduce((sum, item) => sum + Special.select(entries, { scope: 'core', category: item.id }).length, 0);
  assert.ok(categorySum > data.special.core, 'cross-category tags must not inflate the all-questions count');
  for (const category of Special.categories) assert.ok(Special.select(entries, { scope: 'core', category: category.id }).length > 0);
  for (const method of Special.methods) assert.ok(Special.select(entries, { scope: 'core', method: method.id }).length > 0);
});

test('separate filtered progress survives sanitization and concurrent sync without touching full-bank progress', () => {
  const first = data.special.entries[0];
  const coreKey = Special.bankKey({ scope: 'core' });
  const speechKey = Special.bankKey({ scope: 'core', category: 'speech', method: 'identity' });
  const session = (bank, started) => ({ bank, title: '会议与文献专项', queue: [first.qid], started, updated: started + 1, opened: started, i: 0, ans: { [first.qid]: [2] } });
  const core = session(coreKey, 100), speech = session(speechKey, 200);
  const full = session('all:offline-v1', 50);
  const merged = mergeState({ sess: core, banks: { 'all:offline-v1': full } }, { sess: speech });
  assert.equal(merged.banks[coreKey].started, 100);
  assert.equal(merged.banks[speechKey].started, 200);
  assert.deepEqual(merged.banks[coreKey].ans[first.qid], [2]);
  assert.equal(merged.banks['all:offline-v1'].started, 50);
  const stale = mergeState(merged, { sess: core });
  assert.equal(stale.banks[speechKey].started, 200);
  assert.equal(stale.sess.bank, speechKey);
  for (const bank of ['special:v1:core:unknown:all', 'special:v2:core:all:all', 'special:v1:core:all:all:extra', '__proto__']) {
    assert.equal(Special.isBankKey(bank), false);
    assert.equal(Object.hasOwn(sanitize({ banks: { [bank]: session(bank, 1) } }).banks, bank), false);
  }
});

test('invalid or repeated manually curated tags fail the build', () => {
  assert.throws(() => buildSpecialBank(data.f, 948, { rows: [...curation.rows, curation.rows[0]] }), /Duplicate curated question/);
  assert.throws(() => buildSpecialBank(data.f, 948, { rows: [[99999, 'core', 'works', 'identity', 'missing']] }), /Missing curated source/);
  assert.throws(() => buildSpecialBank(data.f, 948, { rows: [[1, 'core', 'unknown', 'identity', 'bad tag']] }), /Invalid curated tags/);
});
