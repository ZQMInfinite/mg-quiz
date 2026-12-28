import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Confusing = require('../site/confusing-bank');
const Practice = require('../site/practice-state');
const Coverage = require('../site/exam-coverage');
const { sanitize, mergeState } = require('../lib/state');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
const data = JSON.parse(JSON.stringify(context.window.QB));
const questions = data.q.concat(data.f);
const bySource = new Map(questions.map(q => [String(q.sourceId), q]));

test('every confusing group references existing unique questions and verifies each comparison against its source answer', () => {
  const before = JSON.stringify(questions);
  const ids = new Set();
  assert.equal(Confusing.groups.length, 21);
  for (const group of Confusing.groups) {
    assert.ok(!ids.has(group.id)); ids.add(group.id);
    const resolved = Confusing.resolveGroup(group.id, questions);
    assert.equal(resolved.qids.length, group.questions.length);
    assert.equal(resolved.points.length, group.points.length);
    assert.equal(new Set(group.questions).size, group.questions.length);
    assert.equal(new Set(resolved.qids).size, group.questions.length);
    assert.ok(group.questions.length >= 2);
    for (const point of group.points) {
      assert.ok(point.label && point.text.length >= 5 && point.sources.length);
      for (const [source, answer] of point.sources) {
        assert.ok(group.questions.includes(source), group.id + ' evidence must appear in its question group');
        assert.equal(bySource.get('offline:' + source)?.a, answer);
      }
    }
    assert.ok(resolved.qids.every(id => id >= data.q.length && id < questions.length));
  }
  assert.equal(JSON.stringify(questions), before);
  assert.equal(data.q.length, 948); assert.equal(data.f.length, 765); assert.equal(data.w.length, 7);
});

test('different stems with the same or overlapping options are compared by the answer content, including both screenshot questions', () => {
  const pairs = [
    ['party-building', 117, 91], ['development-meanings', 69, 177],
    ['development-meanings', 69, 125], ['development-theme-line', 29, 197],
    ['development-foundation', 233, 292], ['three-step-strategy', 35, 156],
    ['congress-landmarks', 24, 251], ['theory-landmarks', 82, 111],
    ['revolutionary-meetings', 63, 72], ['early-writings', 58, 105],
    ['early-writings', 265, 315], ['soul-roles', 7, 23]
  ];
  const normalize = value => value.replace(/[\s，。、“”‘’：:；;（）()《》,.!?！？·]/g, '');
  for (const [id, first, second] of pairs) {
    const group = Confusing.groupById(id);
    assert.ok(group.questions.includes(first) && group.questions.includes(second), id);
    const a = bySource.get('offline:' + first), b = bySource.get('offline:' + second);
    assert.notEqual(a.q, b.q);
    const options = new Set(a.o.map(normalize));
    assert.ok(b.o.map(normalize).filter(option => options.has(option)).length >= 3, id);
  }
  const party = Confusing.resolveGroup('party-building', questions);
  const answers = party.qids.slice(0, 2).map(id => { const q = questions[id]; return q.o[q.a.charCodeAt(0) - 65]; });
  assert.deepEqual(answers, ['先进性', '执政能力建设']);
  assert.equal(party.points.find(p => p.label === '党执政后的一项根本建设').text, '执政能力建设。');
  assert.match(party.points.find(p => /永恒课题/.test(p.label)).text, /^先进性。/);
  assert.match(party.points.find(p => /主线/.test(p.label)).text, /执政能力建设、先进性和纯洁性/);
});

test('the requested option family, development-stage variants and two economic transition directions stay separate and complete', () => {
  const nature = Confusing.resolveGroup('economic-nature', questions);
  assert.equal(nature.qids.length, 6);
  assert.deepEqual(nature.points.map(point => point.text), [
    '具有社会主义萌芽性质。', '具有半社会主义性质。', '具有社会主义性质。',
    '具有社会主义萌芽性质。', '具有半社会主义性质。', '具有社会主义性质。'
  ]);
  const stages = Confusing.groupById('mao-development');
  for (const id of [34, 97, 196, 245, 254, 255, 282, 307, 316, 333, 381]) assert.ok(stages.questions.includes(id));
  assert.match(stages.points.find(p => p.label === '趋于成熟的时期').text, /土地革命战争后期和抗日战争时期/);
  const economy = Confusing.groupById('new-democratic-economy');
  assert.equal(economy.points.find(p => p.label === '向社会主义集体经济过渡').text, '合作社经济。');
  assert.equal(economy.points.find(p => p.label === '向社会主义国营经济过渡').text, '国家资本主义经济。');
  assert.ok(economy.questions.includes(654));
  assert.match(economy.points.find(p => p.label === '主要三种经济成分').text, /社会主义经济、个体经济和资本主义经济/);
});

test('each confusing group keeps independent resumable cloud progress without replacing chapters, full-bank sessions or exam coverage', () => {
  const groupA = Confusing.groups[0], groupB = Confusing.groups[1];
  const bankA = Confusing.bankKey(groupA.id), bankB = Confusing.bankKey(groupB.id);
  const a = { bank: bankA, title: groupA.title, queue: Confusing.resolveGroup(groupA.id, questions).qids,
    i: 2, ans: {}, judged: {}, started: 100, updated: 101, opened: 100, exam: false };
  const b = { ...a, bank: bankB, title: groupB.title, queue: Confusing.resolveGroup(groupB.id, questions).qids, i: 1, started: 200, updated: 201, opened: 200 };
  const chapter = { ...a, bank: 'type:1', title: '单选专项', queue: [1, 2], i: 1, started: 50, updated: 51, opened: 50 };
  const full = { ...chapter, bank: 'all:offline-v1', title: '全库练习', queue: [948, 949], started: 60 };
  const base = sanitize({ sess: chapter, banks: { [full.bank]: full }, examAttempts: { 'exam:old': Coverage.encode([948]) } });
  const merged = mergeState(mergeState(base, { sess: a }), { sess: b });
  const clean = sanitize(JSON.parse(JSON.stringify(merged)));
  assert.equal(clean.banks[bankA].i, 2); assert.equal(clean.banks[bankB].i, 1);
  assert.equal(clean.banks[chapter.bank].i, 1); assert.deepEqual(clean.banks[full.bank].queue, [948, 949]);
  assert.deepEqual(clean.examAttempts, base.examAttempts);
  for (const group of Confusing.groups) assert.equal(Practice.bankOf({ bank: Confusing.bankKey(group.id) }), Confusing.bankKey(group.id));
  for (const invalid of ['confusing:v2:economic-nature', 'confusing:v1:unknown', 'confusing:v1:economic-nature:all']) {
    assert.equal(Confusing.fromBank(invalid), null); assert.equal(Practice.bankOf({ bank: invalid }), null);
  }
});

test('comparison text is omitted when a supporting source is missing or its answer changes', () => {
  const removed = questions.filter(q => q.sourceId !== 'offline:298');
  assert.ok(!Confusing.resolveGroup('new-democratic-economy', removed).points.some(p => p.label === '向社会主义集体经济过渡'));
  const changed = questions.map(q => q.sourceId === 'offline:194' ? { ...q, a: 'C' } : q);
  assert.ok(!Confusing.resolveGroup('economic-nature', changed).points.some(p => p.label === '初级农业生产合作社'));
});
