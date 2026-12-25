import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Notes = require('../site/special-notes');
const Special = require('../site/special-bank');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
const special = context.window.QB.special.entries;

test('study notes cover all 116 special questions and only reference existing curated questions', () => {
  const questionIds = new Set(special.map(entry => Number(entry.sourceId.slice(8))));
  const covered = new Set();
  assert.equal(new Set(Notes.entries.map(note => note.id)).size, Notes.entries.length);
  for (const note of Notes.entries) {
    assert.ok(note.title && note.time && note.key && note.confusion, note.id);
    assert.ok(note.points.length >= 2, note.id);
    assert.ok(note.categories.length > 0, note.id);
    assert.ok(note.categories.every(id => Special.categories.some(category => category.id === id)), note.id);
    assert.ok(note.questions.length > 0, note.id);
    assert.equal(new Set(note.questions).size, note.questions.length, note.id);
    for (const id of note.questions) { assert.ok(questionIds.has(id), note.id + ': ' + id); covered.add(id); }
  }
  assert.equal(covered.size, 116);
  assert.deepEqual([...covered].sort((a, b) => a - b), [...questionIds].sort((a, b) => a - b));
  assert.equal(Notes.comparisons.length, 9);
  assert.equal(new Set(Notes.comparisons.map(item => item.id)).size, 9);
  assert.equal(Notes.scope, 'question-bank-only');
  assert.equal(Notes.entries.length, 52);
});

test('study note search combines category, document names, dates and substantive points', () => {
  const star = Notes.select({ category: 'works', keyword: '星星之火 1930' });
  assert.ok(star.some(note => note.id === 'works-spark'));
  assert.equal(Notes.select({ category: 'congress', keyword: '没有调查' }).length, 0);
  assert.ok(Notes.select({ keyword: '第一次公开 人民民主专政' }).some(note => note.id === 'works-revolution-through'));
  for (const category of Special.categories) {
    const selected = Notes.select({ category: category.id });
    assert.ok(selected.length > 0, category.id);
    assert.ok(selected.every(note => note.categories.includes(category.id)), category.id);
  }
  assert.equal(Notes.select({ keyword: '不存在的复习关键词xyz' }).length, 0);
});

test('high-confusion milestones distinguish years, first statements, official status and sources', () => {
  const get = id => Notes.entries.find(note => note.id === id);
  assert.match(get('works-ten-relations').time, /1956/);
  assert.match(get('works-contradictions').time, /1957/);
  assert.match(get('works-revolution-through').key, /第一次公开/);
  assert.equal(get('works-peoples-dictatorship'), undefined, 'an option title must not grow into an untested independent chapter');
  assert.match(get('congress-17').key, /写入党章/);
  assert.match(get('congress-18').key, /指导思想/);
  assert.match(get('plenum-14-3').points.join(''), /关于建立社会主义市场经济体制/);
  assert.match(get('plenum-16-3').points.join(''), /关于完善社会主义市场经济体制/);
  assert.match(get('document-2018').time, /十三届全国人大一次会议/);
  assert.match(get('works-ten-relations').confusion, /出处不够准确/);
});

test('study summaries omit untested expansions and keep the actual question distinctions', () => {
  const text = JSON.stringify(Notes.entries) + JSON.stringify(Notes.comparisons);
  assert.doesNotMatch(text, /1848年|1949年|1940年|1937年|2001年|2035年|1930年5月|6月公开发表/);
  assert.doesNotMatch(text, /汉族和少数民族；党和非党/);
  assert.ok(Notes.entries.find(note => note.id === 'works-revolution-through').questions.includes(47));
  assert.match(Notes.entries.find(note => note.id === 'works-new-democracy').points.join(''), /判断错误/);
});
