import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { assignedJson } = require('../build/import-offline.cjs');
const { deduplicate, sourceRow } = require('../build/full-bank.cjs');
const { questionKey } = require('../build/explanation-data.cjs');
const { sanitize, mergeState } = require('../lib/state');
const { bankOf } = require('../site/practice-state');
const source = require('../题库/离线版抽题源.json');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(new URL('../site/explanations.js', import.meta.url), 'utf8'), context);
const data = JSON.parse(JSON.stringify(context.window.QB));
const references = context.window.QB_EXPLANATIONS;

test('offline file data is parsed as JSON without running accompanying JavaScript', () => {
  const value = [{ stem: '转义"括号[ ]', a: [1, 2] }];
  assert.deepEqual(assignedJson('window.BANK = ' + JSON.stringify(value) + '; throw new Error("must not execute");', 'BANK'), value);
  assert.throws(() => assignedJson('window.BANK = runCode();', 'BANK'), /Incomplete/);
});

test('offline bank removes exact content duplicates, preserves variants and detects answer conflicts', () => {
  const groups = deduplicate(source.questions);
  assert.equal(source.questions.length, 786);
  assert.equal(groups.length, 768);
  assert.equal(groups.filter(group => group.length > 1).length, 17);
  assert.deepEqual(data.fullSource.types, { single: 325, multi: 217, judge: 223 });
  assert.equal(data.fullSource.removed, 18);
  assert.equal(data.fullSource.written, 3);
  assert.equal(data.f.length, 765);
  assert.equal(new Set(groups.map(group => questionKey(sourceRow(group[0])))).size, 768);
  const first = source.questions[0];
  assert.equal(deduplicate([first, { ...first, id: 9999, options: first.options.slice().reverse() }]).length, 1);
  assert.throws(() => deduplicate([first, { ...first, id: 9999, answer: 'A' }]), /Conflicting offline answers/);
});

test('all imported full-bank question contents, answers, source aliases and explanations match the deduplicated file', () => {
  const groups = deduplicate(source.questions).filter(group => group[0].type !== 'short');
  const topics = new Map(source.topics.map(topic => [topic.id, topic]));
  assert.equal(new Set(data.f.map(q => q.sourceId)).size, 765);
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i], raw = group[0], q = data.f[i];
    assert.equal(q.q, raw.stem);
    assert.deepEqual(q.o, raw.options.map(option => option.text));
    assert.equal(q.a, raw.type === 'judge' ? { 对: 'A', 错: 'B' }[raw.answer] : raw.answer);
    assert.equal(q.sourceId, 'offline:' + raw.id);
    assert.deepEqual(q.sourceIds, group.map(row => row.id));
    assert.equal(q.c, topics.get(raw.topic).chapter);
    assert.ok(data.fc[q.c].n);
    assert.equal(q.pool, 'offline');
    assert.ok(references[q.sourceId]?.length >= 30, q.sourceId);
  }
  assert.equal(data.q.length, 948);
  assert.equal(data.w.length, 7);
  assert.equal(data.c.length, 9);
});

test('new full-bank progress and legacy chapter progress remain independent after sync', () => {
  const fullIds = data.f.map((_, index) => data.q.length + index);
  const chapterTitle = data.c[2].n + ' · 全章';
  const chapter = { queue: [188, 189], title: chapterTitle, started: 10, opened: 10, updated: 11, i: 1, ans: { 188: [0] } };
  const oldFull = { queue: [0, 1], title: '全部题目', started: 20, opened: 20, updated: 21 };
  const full = { queue: fullIds, title: '全部题目 · 离线去重题库', started: 30, opened: 30, updated: 31, i: 764, ans: { 1712: [1] } };
  const clean = sanitize({ sess: full, banks: { [bankOf(chapter)]: chapter, all: oldFull }, rec: { 1712: { a: 1, r: 1 } } });
  const merged = mergeState(clean, { sess: chapter });
  assert.equal(merged.banks['all:offline-v1'].queue.length, 765);
  assert.equal(merged.banks['all:offline-v1'].i, 764);
  assert.deepEqual(merged.banks['all:offline-v1'].ans[1712], [1]);
  assert.equal(merged.banks['chapter:' + data.c[2].n].i, 1);
  assert.deepEqual(merged.banks['chapter:' + data.c[2].n].ans[188], [0]);
  assert.equal(merged.banks.all.queue.length, 2);
  assert.equal(merged.rec[1712].a, 1);
});
