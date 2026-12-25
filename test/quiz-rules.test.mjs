import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Rules = require('../site/quiz-rules');
const { sanitize, mergeState } = require('../lib/state');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
const original = JSON.parse(JSON.stringify(context.window.QB));
const fullIds = original.f.map((_, index) => original.q.length + index);
const data = { ...original, q: original.q.concat(original.f) };

function pools(chapters = data.fc.map((_, i) => i)) {
  return [0, 1, 2].map(type => chapters.map(chapter => fullIds.filter(id => data.q[id].s === type && data.q[id].c === chapter)));
}

test('exam always draws 30 single, 20 multiple, 30 judgment questions from selected chapters', () => {
  for (const chapters of [undefined, [2, 3], [0, 1], [3, 5, 8]]) {
    const groups = pools(chapters);
    const original = JSON.stringify(groups);
    for (const random of [() => 0, () => 0.999, Math.random]) {
      const queue = Rules.drawExam(groups, random);
      assert.equal(queue.length, 80);
      assert.equal(new Set(queue).size, 80);
      assert.ok(queue.every(id => fullIds.includes(id)), 'exam must only use the offline bank');
      assert.ok(queue.slice(0, 30).every(id => data.q[id].s === 1));
      assert.ok(queue.slice(30, 50).every(id => data.q[id].s === 2));
      assert.ok(queue.slice(50).every(id => data.q[id].s === 0));
      assert.deepEqual([0, 1, 2].map(type => queue.filter(id => data.q[id].s === type).length), [30, 30, 20]);
      if (chapters) assert.ok(queue.every(id => chapters.includes(data.q[id].c)));
    }
    assert.equal(JSON.stringify(groups), original);
  }
  assert.throws(() => Rules.drawExam(pools([0])), /判断题需要 30 道/);
  assert.match(Rules.examError([30, 29, 20]), /单选/);
  assert.match(Rules.examError([30, 30, 19]), /多选/);
});

test('shuffled option orders are permutations, stable through sync, and differ across rounds', () => {
  for (const mode of [{ exam: true }, { bank: 'shuffle' }, { title: '乱序 · 全库' }, { bank: 'shuffle:offline-v1' }]) {
    const session = { ...mode, queue: data.q.map((_, id) => id), started: 1800000000123 };
    const synced = sanitize({ sess: session }).sess;
    let changed = 0, nextRoundChanged = 0;
    for (const q of data.q) {
      const order = Rules.optionOrder(q, session);
      const original = q.o.map((_, i) => i);
      assert.deepEqual(order.slice().sort(), original);
      assert.deepEqual(order, Rules.optionOrder(q, JSON.parse(JSON.stringify(session))));
      assert.deepEqual(order, Rules.optionOrder(q, synced));
      if (q.s === 0) {
        assert.deepEqual(q.o, ['正确', '错误']);
        assert.deepEqual(order, [0, 1], 'judgment options must always be A correct, B incorrect');
      }
      if (order.join() !== original.join()) changed++;
      if (order.join() !== Rules.optionOrder(q, { ...session, started: session.started + 1 }).join()) nextRoundChanged++;
    }
    assert.ok(changed > 600);
    assert.ok(nextRoundChanged > 600);
  }
  for (const q of data.q) assert.deepEqual(Rules.optionOrder(q, { bank: 'all', started: 1 }), q.o.map((_, i) => i));
});

test('wrong-only review separates unanswered questions and preserves original positions and whole-paper score', () => {
  const s = { exam: true, finished: true, scoring: 'weighted-v1', queue: [948, 949, 950, 951],
    ans: { 948: [0], 949: [1], 951: [2] }, judged: { 948: 1, 949: 0, 951: 0 }, rightN: 1 };
  const before = JSON.stringify(s);
  const score = Rules.result(s, data.q);
  assert.deepEqual(Rules.reviewItems(s, 'wrong'), [
    { qid: 949, index: 1, status: 'wrong' }, { qid: 951, index: 3, status: 'wrong' }
  ]);
  assert.deepEqual(Rules.reviewItems(s, 'blank'), [{ qid: 950, index: 2, status: 'blank' }]);
  assert.equal(Rules.reviewItems(s, 'all').length, 4);
  assert.deepEqual(Rules.result(s, data.q), score);
  assert.equal(JSON.stringify(s), before);
  assert.equal(Rules.reviewItems({ ...s, ans: { 948: [0] }, judged: { 948: 1 } }, 'wrong').length, 0);
});

test('display letters and grading follow selected content after shuffling, including judgment and multiple choice', () => {
  for (const q of data.q) {
    const session = { exam: true, started: 1800000000123 };
    const order = Rules.optionOrder(q, session);
    const correct = [...q.a].map(letter => letter.charCodeAt(0) - 65);
    assert.equal(Rules.isRight(q, correct), true);
    if (q.s === 0) assert.equal(Rules.answerText(q, correct, session), q.o[correct[0]]);
    else {
      const displayed = Rules.answerText(q, correct, session);
      assert.deepEqual([...displayed].map(letter => order[letter.charCodeAt(0) - 65]).sort(), correct.slice().sort());
      for (let i = 0; i < order.length; i++) {
        assert.equal(Rules.answerText(q, [order[i]], session), String.fromCharCode(65 + i));
        assert.equal(Rules.isRight(q, [order[i]]), q.a === String.fromCharCode(65 + order[i]));
      }
    }
    assert.equal(Rules.isRight(q, []), false);
    if (correct.length > 1) assert.equal(Rules.isRight(q, correct.slice(1)), false);
    assert.equal(Rules.isRight(q, [...correct, correct[0]]), false);
    if (correct.length < q.o.length) assert.equal(Rules.isRight(q, [...correct, q.o.findIndex((_, i) => !correct.includes(i))]), false);
  }
});

test('exam weights, completed results, and recent scores survive sanitizing and stale device sync', () => {
  const queue = Rules.drawExam(pools());
  const session = { queue, started: 1800000000123, opened: 1800000000123, updated: 1800000000124,
    exam: true, scoring: 'weighted-v1', finished: true, judged: {}, title: '模拟考试 · 80 题 · 100 分', rightN: 20 };
  queue.filter(id => data.q[id].s === 2).forEach(id => { session.judged[id] = 1; });
  assert.deepEqual(Rules.result(session, data.q), { score: 40, maxScore: 100 });
  const entry = { ts: 1800000000124, title: session.title, right: 20, total: 80, scoring: 'weighted-v1', score: 40, maxScore: 100 };
  const clean = sanitize({ sess: session, exams: [entry] });
  assert.deepEqual(Rules.result(clean.sess, data.q), { score: 40, maxScore: 100 });
  const legacyEntry = { ...entry };
  delete legacyEntry.scoring; delete legacyEntry.score; delete legacyEntry.maxScore;
  for (const [a, b] of [[clean, { exams: [legacyEntry] }], [{ exams: [legacyEntry] }, clean]]) {
    const merged = mergeState(a, b);
    assert.equal(merged.exams.length, 1);
    assert.equal(merged.exams[0].score, 40);
    assert.equal(merged.exams[0].scoring, 'weighted-v1');
  }
  queue.forEach(id => { session.judged[id] = 1; });
  assert.deepEqual(Rules.result(session, data.q), { score: 100, maxScore: 100 });
  session.judged = {};
  assert.deepEqual(Rules.result(session, data.q), { score: 0, maxScore: 100 });
  assert.deepEqual(Rules.result({ ...session, scoring: null }, data.q), { score: 25, maxScore: 100 });
});
