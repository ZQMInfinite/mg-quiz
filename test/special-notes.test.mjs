import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Topics = require('../site/special-notes');
const Special = require('../site/special-bank');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
const data = context.window.QB;
const questions = data.q.concat(data.f);
const questionById = Object.fromEntries(data.special.entries.map(entry => [Number(entry.sourceId.slice(8)), questions[entry.qid]]));

test('related topics only contain labels and original question references, covering all 116 curated questions', () => {
  const covered = new Set();
  assert.equal(Topics.scope, 'related-questions-only');
  assert.equal(Topics.entries.length, 52);
  assert.equal(Topics.comparisons, undefined);
  assert.equal(new Set(Topics.entries.map(topic => topic.id)).size, 52);
  for (const topic of Topics.entries) {
    assert.deepEqual(Object.keys(topic).sort(), ['categories', 'id', 'questions', 'title']);
    assert.ok(topic.title);
    assert.ok(topic.categories.length > 0);
    assert.ok(topic.categories.every(id => Special.categories.some(category => category.id === id)));
    assert.ok(topic.questions.length > 0);
    assert.equal(new Set(topic.questions).size, topic.questions.length);
    for (const id of topic.questions) { assert.ok(questionById[id], topic.id + ': ' + id); covered.add(id); }
  }
  assert.equal(covered.size, 116);
  assert.deepEqual([...covered].sort((a, b) => a - b), Object.keys(questionById).map(Number).sort((a, b) => a - b));
  assert.equal(Topics.select({}, questionById).length, 52);
});

test('topic search uses original question stems and options and narrows each group to the matching questions', () => {
  const byTitle = Topics.select({ keyword: '党的七大' }, questionById).find(topic => topic.id === 'congress-7');
  assert.deepEqual(byTitle.questions, [75, 99, 143]);
  const byPerson = Topics.select({ keyword: '刘少奇' }, questionById).find(topic => topic.id === 'congress-7');
  assert.deepEqual(byPerson.questions, [143], 'do not show unrelated questions merely because they share a group');
  const byOption = Topics.select({ keyword: '动员无产阶级' }, questionById);
  assert.ok(byOption.some(topic => topic.id === 'congress-6' && topic.questions.includes(90)));
  const combined = Topics.select({ category: 'congress', keyword: '七大 刘少奇' }, questionById);
  assert.deepEqual(combined.find(topic => topic.id === 'congress-7').questions, [143]);
  assert.equal(Topics.select({ keyword: '不存在的复习关键词xyz' }, questionById).length, 0);
  assert.equal(Topics.select({ keyword: '不能盲目制造革命高潮' }, questionById).length, 0, 'removed summary prose must not match invisible text');
});

test('topic category and keyword filters combine without changing stored groups or original questions', () => {
  const before = JSON.stringify({ groups: Topics.entries, questionById });
  for (const category of Special.categories) {
    const selected = Topics.select({ category: category.id }, questionById);
    assert.ok(selected.length > 0);
    assert.ok(selected.every(topic => topic.categories.includes(category.id)));
    const again = Topics.select({ category: category.id, keyword: '中国' }, questionById);
    assert.ok(again.every(topic => topic.categories.includes(category.id)));
  }
  assert.equal(JSON.stringify({ groups: Topics.entries, questionById }), before);
  const selected = Topics.select({}, questionById);
  selected[0].questions.push(-1); selected[0].categories.push('invalid');
  assert.equal(JSON.stringify({ groups: Topics.entries, questionById }), before);
});

test('missing question data is omitted rather than replaced by generated study text', () => {
  assert.deepEqual(Topics.select({}), []);
  const result = Topics.select({ category: 'congress' }, { 90: questionById[90] });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'congress-6');
  assert.deepEqual(result[0].questions, [90]);
  assert.equal(Topics.select({ category: 'invalid' }, questionById).length, 0);
});
