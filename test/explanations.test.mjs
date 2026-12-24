import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { loadExplanations, questionKey } = require('../build/explanation-data.cjs');
const raw = JSON.parse(fs.readFileSync(new URL('../题库/毛概题库_汇总.json', import.meta.url), 'utf8'));
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(new URL('../site/explanations.js', import.meta.url), 'utf8'), context);
const data = context.window.QB;
const references = context.window.QB_EXPLANATIONS;

test('all 955 source IDs have substantive generated reference explanations, including written questions', () => {
  const { byId, unique } = loadExplanations(raw);
  assert.equal(unique, 720);
  assert.equal(Object.keys(references).length, 955 + 765);
  assert.deepEqual(Object.keys(references).filter(id => !id.startsWith('offline:')).sort(), raw.map(row => row.id).sort());
  for (const question of [...data.q, ...data.w]) {
    const text = references[question.sourceId];
    assert.equal(typeof text, 'string');
    assert.ok(text.length >= 30, question.sourceId);
    assert.ok(!text.startsWith('@'), 'unresolved alias ' + question.sourceId);
    assert.equal(text, byId.get(question.sourceId), 'generated output is stale ' + question.sourceId);
  }
  for (const question of data.w) {
    assert.match(references[question.sourceId], /参考论述要点/);
    assert.match(references[question.sourceId], /原题.*未/);
    assert.equal(question.answer, '');
  }
});

test('duplicate content shares an explanation and original objective order remains stable', () => {
  const seen = new Map();
  for (const row of raw) {
    const key = questionKey(row);
    if (seen.has(key)) assert.equal(references[row.id], seen.get(key));
    seen.set(key, references[row.id]);
  }
  assert.deepEqual(Array.from(data.q, row => row.sourceId), raw.filter(row => row.type !== '简答题').map(row => row.id));
});

test('ambiguous original answers are explicitly explained and false statements receive corrections', () => {
  const textAt = index => references[raw.find(row => row.global_index === index).id];
  assert.match(textAt(108), /疑|严谨|争议|不宜|问题/);
  assert.match(textAt(405), /同时|同步/);
  assert.match(textAt(819), /物质基础/);
  assert.match(textAt(830), /本质区别/);
  assert.match(textAt(933), /第一要义是发展/);
  assert.match(textAt(935), /加快转变经济发展方式/);
});

test('a newly added question without an explanation and inconsistent duplicate answers fail the build', () => {
  assert.throws(() => loadExplanations([...raw, { ...raw[0], id: 'new', global_index: 956, stem: '新题，尚未编写解析' }]), /Missing explanation 956/);
  assert.throws(() => loadExplanations([...raw, { ...raw[0], id: 'conflict', global_index: 956, answer: raw[0].answer === 'A' ? 'B' : 'A' }]), /Conflicting duplicate answers/);
});
