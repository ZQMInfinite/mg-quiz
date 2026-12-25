import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Coverage = require('../site/exam-coverage');
const Rules = require('../site/quiz-rules');
const { sanitize, mergeState, sizeOf, MAX_BYTES } = require('../lib/state');
const paper = (examId, ans = {}, started = 100) => ({ examId, exam: true, queue: [948, 949, 950],
  ans, judged: {}, started, updated: started + 1, opened: started, instant: false });
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
const questions = context.window.QB.q.concat(context.window.QB.f);
const fullIds = context.window.QB.f.map((_, i) => context.window.QB.q.length + i);
const pools = (chapters = context.window.QB.fc.map((_, i) => i)) => [0, 1, 2].map(type =>
  chapters.map(chapter => fullIds.filter(id => questions[id].s === type && questions[id].c === chapter)));

test('coverage records actual exam answers once per paper, independently of grading, practice and scores', () => {
  for (const instant of [false, true]) {
    const exam = { ...paper('exam:first', { 948: [0], 949: [] }), instant, judged: instant ? { 948: 0 } : {} };
    let state = sanitize({ sess: exam, rec: { 950: { a: 500 } }, exams: [{ ts: 99, right: 80, total: 80 }] });
    assert.deepEqual(Coverage.counts(state.examAttempts), { 948: 1 });
    const edited = { ...exam, ans: { 948: [2], 950: [0] }, updated: 200 };
    state = mergeState(state, { sess: edited });
    assert.deepEqual(Coverage.counts(state.examAttempts), { 948: 1, 950: 1 });
    const cleared = { ...edited, ans: { 948: [] }, updated: 300 };
    state = mergeState(state, { sess: cleared });
    assert.deepEqual(Coverage.counts(state.examAttempts), { 948: 1, 950: 1 }, 'edits cannot erase a prior attempt');
    const practice = { ...exam, exam: false, title: '全部题目', ans: { 949: [0] } };
    state = mergeState(state, { sess: practice });
    assert.deepEqual(Coverage.counts(state.examAttempts), { 948: 1, 950: 1 });
  }
});

test('coverage merge is idempotent and unions concurrent papers and answers from multiple devices', () => {
  const a = sanitize({ sess: paper('exam:shared', { 948: [0] }) });
  const b = sanitize({ sess: paper('exam:shared', { 949: [1] }) });
  const c = sanitize({ sess: paper('exam:other', { 948: [2] }, 200) });
  const expected = { 948: 2, 949: 1 };
  for (const states of [[a, b, c], [c, b, a], [b, a, c]]) {
    const ledger = Coverage.merge(...states);
    assert.deepEqual(Coverage.counts(ledger), expected);
    assert.deepEqual(Coverage.counts(Coverage.merge({ examAttempts: ledger }, ...states)), expected);
  }
  const merged = mergeState(mergeState(a, b), c);
  const retry = mergeState(merged, a);
  assert.deepEqual(Coverage.counts(retry.examAttempts), expected);
});

test('legacy detailed papers backfill before history trimming and lifetime coverage survives stale snapshots', () => {
  const examSessions = {};
  for (let i = 1; i <= 55; i++) {
    const s = paper('exam:history-' + i, { 948: [i % 3] }, i * 100);
    examSessions[s.examId] = s;
  }
  const clean = sanitize({ examSessions });
  assert.equal(Object.keys(clean.examSessions).length, 40);
  assert.equal(Object.keys(clean.examAttempts).length, 55);
  assert.deepEqual(Coverage.counts(clean.examAttempts), { 948: 55 });
  const original = paper('exam:history-1', { 948: [2] }, 100);
  const stale = mergeState(clean, { sess: original });
  assert.deepEqual(Coverage.counts(stale.examAttempts), { 948: 55 });
  const newer = mergeState(stale, { sess: paper('exam:new-paper', { 948: [0], 949: [1] }, 6000) });
  const roundTrip = sanitize(JSON.parse(JSON.stringify(newer)));
  assert.deepEqual(Coverage.counts(roundTrip.examAttempts), { 948: 56, 949: 1 });
  assert.ok(sizeOf(roundTrip) < MAX_BYTES);
  const legacy = paper('exam:ignored', { 950: [0] }); delete legacy.examId;
  assert.deepEqual(Coverage.counts(sanitize({ sess: legacy }).examAttempts), { 950: 1 });
});

test('compact coverage validates stored data and preserves question zero and highest supported IDs', () => {
  const ids = [99999, 948, 0, 949, 948];
  const encoded = Coverage.encode(ids);
  assert.deepEqual(Coverage.decode(encoded), [0, 948, 949, 99999]);
  for (const value of ['', null, 1, {}, '00', '-1', 'A', '0..1', 'zzzz', Array(2002).fill('0').join('.')]) {
    assert.deepEqual(Coverage.decode(value), []);
  }
  const dirty = sanitize({ examAttempts: { 'exam:valid': Coverage.encode([0, 948]), constructor: '0', 'exam:bad': 'zzzz' },
    examSessions: { mismatch: paper('exam:mismatch', { 949: [0] }) },
    sess: paper('exam:invalid-answers', { 948: ['A'], 949: [-1], 950: [] }) });
  assert.deepEqual(Coverage.counts(dirty.examAttempts), { 0: 1, 948: 1 });
  assert.equal(Object.keys(dirty.examAttempts).length, 1);
});

test('each question type advances rounds independently and selected chapters use their own remaining coverage', () => {
  assert.deepEqual(Coverage.progress([1, 2, 3], {}), { round: 1, done: 0, total: 3, covered: 0 });
  assert.deepEqual(Coverage.progress([1, 2, 3], { 1: 1, 2: 2 }), { round: 1, done: 2, total: 3, covered: 2 });
  assert.deepEqual(Coverage.progress([1, 2], { 1: 1, 2: 2 }), { round: 2, done: 1, total: 2, covered: 2 });
  assert.deepEqual(Coverage.progress([1, 2], { 1: 2, 2: 2 }), { round: 3, done: 0, total: 2, covered: 2 });
  assert.deepEqual(Coverage.progress([], {}), { round: 1, done: 0, total: 0, covered: 0 });
  const counts = {};
  fullIds.filter(id => questions[id].s === 0).forEach(id => { counts[id] = 1; });
  const all = pools();
  assert.equal(Coverage.progress(all[0].flat(), counts).round, 2);
  assert.equal(Coverage.progress(all[1].flat(), counts).round, 1);
  assert.equal(Coverage.progress(all[2].flat(), counts).round, 1);
});

test('exams exhaust least-answered tiers before repeats and keep fixed structure across many rounds', () => {
  const counts = {};
  const groups = pools();
  let seed = 12345;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let exam = 0; exam < 40; exam++) {
    const before = JSON.stringify(counts);
    const queue = Rules.drawExam(groups, random, counts);
    assert.equal(JSON.stringify(counts), before);
    assert.equal(new Set(queue).size, 80);
    assert.ok(queue.slice(0, 30).every(id => questions[id].s === 1));
    assert.ok(queue.slice(30, 50).every(id => questions[id].s === 2));
    assert.ok(queue.slice(50).every(id => questions[id].s === 0));
    for (const type of [0, 1, 2]) {
      const selected = queue.filter(id => questions[id].s === type);
      const remaining = groups[type].flat().filter(id => !queue.includes(id));
      assert.ok(Math.max(...selected.map(id => counts[id] || 0)) <= Math.min(...remaining.map(id => counts[id] || 0)),
        'never draw a higher-count question while a lower-count question is unselected');
    }
    // Unanswered questions on the first few papers remain in the lowest tier.
    queue.forEach((id, i) => { if (exam >= 3 || i % 7 !== 0) counts[id] = (counts[id] || 0) + 1; });
    if (exam === 12) assert.equal(Object.keys(counts).length, 765);
  }
  assert.ok(Coverage.progress(groups[0].flat(), counts).round > Coverage.progress(groups[2].flat(), counts).round);
});

test('round boundaries backfill only missing slots and unseen questions take precedence over chapter quotas', () => {
  const groups = pools([2, 3]);
  const counts = {};
  const unseen = [];
  for (const type of [0, 1, 2]) {
    groups[type].flat().forEach(id => { counts[id] = 1; });
    const last = groups[type][1].slice(-5);
    last.forEach(id => { delete counts[id]; unseen.push(id); });
  }
  const first = Rules.drawExam(groups, () => 0, counts);
  const second = Rules.drawExam(groups, () => 0.999, counts);
  assert.ok(unseen.every(id => first.includes(id) && second.includes(id)));
  assert.ok(first.every(id => [2, 3].includes(questions[id].c)));
  assert.notDeepEqual(first, second, 'equal-count questions must still be random');
  assert.equal(first.filter(id => !counts[id]).length, unseen.length);
  assert.equal(first.length, 80);
});
