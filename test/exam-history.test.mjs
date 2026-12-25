import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const History = require('../site/exam-history');
const Rules = require('../site/quiz-rules');
const { sanitize, mergeState, sizeOf, MAX_BYTES } = require('../lib/state');

function paper(id = 'exam:first', started = 100) {
  return { examId: id, exam: true, title: '模拟考试 · 80 题 · 100 分', queue: [948, 949, 950],
    i: 1, ans: { 948: [2] }, judged: {}, started, updated: started + 1, opened: started,
    instant: false, scoring: 'weighted-v1', limit: 1800, finished: false };
}
const chapter = { bank: 'type:1', title: '单选专项', queue: [1, 2], i: 1, ans: { 1: [0] }, started: 500, opened: 500, updated: 501 };

test('an unfinished exam remains resumable after other practice, reload and two-way sync', () => {
  const exam = paper();
  const first = sanitize({ sess: exam });
  assert.equal(History.idOf(first.sess), exam.examId);
  assert.deepEqual(first.examSessions[exam.examId].ans, { 948: [2] });
  const switched = mergeState(first, { sess: chapter });
  assert.equal(switched.sess.bank, chapter.bank);
  assert.equal(switched.banks[chapter.bank].i, 1);
  const reloaded = sanitize(JSON.parse(JSON.stringify(switched)));
  const restored = reloaded.examSessions[exam.examId];
  assert.equal(restored.started, exam.started, 'resuming must keep the original deadline and shuffle seed');
  assert.equal(restored.i, 1);
  assert.equal(restored.limit, 1800);
  assert.deepEqual(restored.queue, exam.queue);
  assert.deepEqual(restored.ans, exam.ans);
  assert.equal(restored.finished, false);
  const q = { q: 'test', o: ['a', 'b', 'c', 'd'], a: 'C' };
  assert.deepEqual(Rules.optionOrder(q, restored), Rules.optionOrder(q, exam));
  const otherDevice = mergeState(reloaded, { sess: { ...chapter, opened: 600 } });
  assert.deepEqual(otherDevice.examSessions, reloaded.examSessions);
});

test('separate exam rounds and completed reviews survive subsequent exams and stale devices', () => {
  const first = paper();
  const submitted = { ...first, finished: true, finishedAt: 300, updated: 300, rightN: 1, wrongN: 0, blank: 2,
    usedSec: 2, judged: { 948: 1 } };
  const state = sanitize({ sess: submitted });
  const second = paper('exam:second', 400);
  for (const [a, b] of [[state, { sess: second }], [{ sess: second }, state]]) {
    const merged = mergeState(a, b);
    assert.equal(Object.keys(merged.examSessions).length, 2);
    assert.equal(merged.examSessions[first.examId].finished, true);
    assert.deepEqual(merged.examSessions[first.examId].judged, { 948: 1 });
    assert.deepEqual(merged.examSessions[second.examId].ans, second.ans);
    const stale = mergeState(merged, { sess: { ...first, updated: 999, opened: 999 } });
    assert.equal(stale.examSessions[first.examId].finished, true);
    assert.equal(stale.sess.finished, true, 'opening a stale copy must resolve to the submitted paper');
    assert.equal(stale.sess.rightN, 1);
  }
});

test('legacy active exams migrate without losing old score-only records or creating duplicate rows', () => {
  const old = paper(); delete old.examId;
  const score = { ts: 2200, title: old.title, right: 1, total: 3, used: 2 };
  const migrated = sanitize({ sess: old, exams: [score] });
  assert.ok(migrated.examSessions['legacy:100']);
  assert.equal(migrated.exams.length, 1);
  assert.equal(History.coversSummary({ ...old, finished: true, rightN: 1, usedSec: 2 }, score), true);
  assert.equal(History.coversSummary(old, score), false);
  const completed = { ...paper(), finished: true, finishedAt: 300, rightN: 1 };
  assert.equal(History.coversSummary(completed, { ...score, examId: completed.examId }), true);
  assert.equal(History.coversSummary(completed, { ...score, examId: 'exam:different' }), false);
});

test('two devices starting exams in the same millisecond keep separate papers', () => {
  const first = paper('exam:device-a', 1000);
  const second = { ...paper('exam:device-b', 1000), ans: { 949: [0] }, i: 2 };
  const merged = mergeState({ sess: first }, { sess: second });
  assert.equal(Object.keys(merged.examSessions).length, 2);
  assert.deepEqual(merged.examSessions[first.examId].ans, first.ans);
  assert.deepEqual(merged.examSessions[second.examId].ans, second.ans);
});

test('both exam grading modes survive practice switching, history restoration and account preferences', () => {
  for (const instant of [true, false]) {
    const exam = { ...paper(instant ? 'exam:instant' : 'exam:deferred'), instant,
      judged: instant ? { 948: 0 } : {} };
    const clean = sanitize({ sess: exam, prefs: { examInstant: instant, instant: !instant } });
    assert.equal(clean.sess.instant, instant);
    assert.equal(clean.prefs.examInstant, instant);
    const switched = mergeState(clean, { sess: chapter, prefs: { examInstant: !instant } });
    assert.equal(switched.examSessions[exam.examId].instant, instant);
    assert.deepEqual(switched.examSessions[exam.examId].judged, exam.judged);
    assert.equal(switched.prefs.examInstant, !instant, 'a preference change applies to new papers only');
  }
  const legacy = paper(); delete legacy.instant;
  assert.equal(sanitize({ sess: legacy }).sess.instant, false, 'legacy mock exams default to submission grading');
  assert.equal(sanitize({ sess: chapter }).sess.instant, true, 'ordinary practice keeps its existing default');
});

test('history rejects invalid identities and retains at most 40 recent complete papers', () => {
  const examSessions = {};
  for (let i = 1; i <= 50; i++) {
    const s = paper('exam:round-' + i, i * 100);
    examSessions[s.examId] = s;
  }
  examSessions.mismatch = paper('exam:wrong', 99999);
  examSessions['exam:not-exam'] = { ...chapter, examId: 'exam:not-exam' };
  examSessions['__proto__:bad'] = { ...paper(), examId: '__proto__:bad' };
  const clean = sanitize({ examSessions });
  assert.equal(Object.keys(clean.examSessions).length, History.MAX);
  assert.ok(clean.examSessions['exam:round-50']);
  assert.ok(clean.examSessions['exam:round-11']);
  assert.equal(clean.examSessions['exam:round-10'], undefined);
  assert.equal(clean.examSessions.mismatch, undefined);
  assert.equal(clean.examSessions['exam:not-exam'], undefined);
  assert.equal(clean.examSessions['__proto__:bad'], undefined);
  assert.ok(sizeOf(clean) < MAX_BYTES);
});
