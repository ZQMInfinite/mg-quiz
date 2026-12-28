import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const History = require('../site/exam-history');
const Practice = require('../site/practice-state');
const Coverage = require('../site/exam-coverage');
const Rules = require('../site/quiz-rules');
const Special = require('../site/special-bank');
const SpecialNotes = require('../site/special-notes');
const Confusing = require('../site/confusing-bank');
const { sanitize, mergeState } = require('../lib/state');
const source = fs.readFileSync(new URL('../site/app.js', import.meta.url), 'utf8');
const dataContext = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), dataContext);
const data = dataContext.window.QB;
const paper = (id, started = 100) => ({ examId: id, exam: true, finished: true, title: '模拟考试',
  queue: [948, 949, 950, 951], ans: { 948: [0], 949: [1], 951: [2] },
  judged: { 948: 1, 949: 0, 951: 0 }, started, updated: started + 1, opened: started,
  finishedAt: started + 1, rightN: 1, wrongN: 2, blank: 1, instant: false, scoring: 'weighted-v1' });
const plain = value => JSON.parse(JSON.stringify(value));

test('a completed paper keeps its own wrong questions, excluding blanks, ungraded answers and duplicates', () => {
  for (const instant of [true, false]) {
    const exam = { ...paper('exam:wrong-source'), instant, queue: [948, 949, 950, 951, 949, 0, 1],
      ans: { 948: [0], 949: [1], 951: [2], 0: [0], 1: [0] },
      judged: { 948: 1, 949: 0, 950: 0, 951: 0, 0: 0 } };
    const before = plain(exam);
    assert.deepEqual(History.wrongIds(exam), [949, 951, 0]);
    assert.deepEqual(exam, before);
    assert.deepEqual(History.wrongIds({ ...exam, finished: false }), []);
    assert.deepEqual(History.wrongIds({ ...exam, exam: false }), []);
    assert.deepEqual(History.wrongIds({ ...exam, ans: {} }), []);
    const legacy = { ...exam }; delete legacy.examId;
    assert.deepEqual(History.wrongIds(legacy), [949, 951, 0]);
  }
  assert.deepEqual(History.wrongIds({ title: '早期成绩', right: 10, total: 80 }), []);
});

test('each paper retry survives switching and cloud merges without changing papers, scores or exam coverage', () => {
  const first = paper('exam:first');
  const second = paper('exam:second', 200);
  const bank1 = Practice.examWrongBank(first.examId), bank2 = Practice.examWrongBank(second.examId);
  const base = sanitize({ examSessions: { [first.examId]: first, [second.examId]: second },
    exams: [{ ts: 101, title: first.title, right: 1, total: 4 }] });
  const retry = { bank: bank1, title: '本场错题', queue: History.wrongIds(first), exam: false,
    i: 1, ans: { 949: [2] }, judged: { 949: 1 }, started: 300, opened: 300, updated: 301 };
  const withFirst = mergeState(base, { sess: retry });
  const next = { ...retry, bank: bank2, started: 400, updated: 401, opened: 400, i: 0, ans: {}, judged: {} };
  const switched = mergeState(withFirst, { sess: next });
  const reloaded = sanitize(plain(switched));
  assert.equal(reloaded.banks[bank1].i, 1);
  assert.deepEqual(reloaded.banks[bank1].ans, { 949: [2] });
  assert.deepEqual(reloaded.banks[bank2].ans, {});
  const stale = mergeState(reloaded, withFirst);
  assert.deepEqual(stale.examSessions, base.examSessions);
  assert.deepEqual(stale.exams, base.exams);
  assert.deepEqual(Coverage.counts(stale.examAttempts), Coverage.counts(base.examAttempts));
  assert.equal(Practice.examWrongId(bank1), first.examId);
  for (const key of ['exam-wrong:', 'exam-wrong:exam:', 'exam-wrong:constructor', 'exam-wrong:exam:bad!']) {
    assert.equal(Practice.examWrongId(key), null);
    assert.equal(Practice.bankOf({ bank: key }), null);
  }
});

function harness(state, storage = new Map()) {
  if (state) storage.set('mg_quiz_v1', JSON.stringify(sanitize(state)));
  const nodes = new Map(), listeners = new Map();
  const node = () => ({ innerHTML: '', textContent: '', checked: false, disabled: false, open: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, focus() {}, remove() {}, querySelectorAll() { return []; }, getAttribute() { return null; } });
  const getNode = selector => { if (!nodes.has(selector)) nodes.set(selector, node()); return nodes.get(selector); };
  const location = { hash: '#/exam', replace(hash) { this.hash = hash; } };
  const context = {
    window: { QB: plain(data), JGPractice: Practice, MGQuizRules: Rules, MGSpecial: Special,
      MGExamHistory: History, MGExamCoverage: Coverage, MGSpecialNotes: SpecialNotes, MGConfusing: Confusing,
      addEventListener() {}, scrollTo() {} },
    document: { querySelector: getNode, querySelectorAll: () => [], addEventListener(type, callback) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(callback);
    } }, location, confirm: () => true,
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}
  };
  vm.runInNewContext(source, context);
  const click = target => listeners.get('click').forEach(callback => callback({ target, preventDefault() {} }));
  return {
    app: context.window.JG, storage, html: selector => getNode(selector).innerHTML,
    action(action, id) { const target = { getAttribute: key => key === 'data-act' ? action : key === 'data-exam-id' || key === 'data-group-id' ? id : null,
      closest: selector => selector === '[data-act]' ? target : null }; click(target); },
    option(index) { const target = { getAttribute: key => key === 'data-opt' ? String(index) : null,
      classList: { contains: () => false }, closest: selector => selector === '.opt' ? target : null }; click(target); },
    state: () => plain(context.window.JG.exportState())
  };
}

test('history and results start a clean paper-specific retry, resume it after reload, and allow another round after completion', () => {
  const first = paper('exam:ui-first');
  const second = paper('exam:ui-second', 200);
  const h = harness({ examSessions: { [first.examId]: first, [second.examId]: second } });
  assert.match(h.html('#view-exam'), /重刷本场错题（2）/);
  h.action('open-exam', first.examId);
  assert.match(h.html('#view-practice'), /data-act="redo-exam-wrong"/);
  const original = h.state();
  h.action('redo-exam-wrong', first.examId);
  let s = h.state();
  assert.deepEqual(s.sess.queue, [949, 951]);
  assert.equal(s.sess.exam, false);
  assert.equal(s.sess.limit, 0);
  assert.deepEqual(s.sess.ans, {});
  assert.deepEqual(s.sess.judged, {});
  const correct = data.f[1].a.charCodeAt(0) - 65;
  h.option(correct); h.action('next'); h.action('exit');
  assert.match(h.html('#view-exam'), /继续刷本场错题（2）/);
  h.action('redo-exam-wrong', second.examId);
  assert.deepEqual(h.state().sess.ans, {});
  const reloaded = harness(null, h.storage);
  reloaded.action('redo-exam-wrong', first.examId);
  s = reloaded.state();
  assert.equal(s.sess.i, 1);
  assert.deepEqual(s.sess.ans, { 949: [correct] });
  const last = data.f[3];
  for (const letter of last.a) reloaded.option(letter.charCodeAt(0) - 65);
  if (last.s === 2) reloaded.action('submit-multi');
  reloaded.action('finish');
  assert.equal(reloaded.state().sess.finished, true);
  reloaded.action('exit'); reloaded.action('redo-exam-wrong', first.examId);
  s = reloaded.state();
  assert.equal(s.sess.i, 0);
  assert.deepEqual(s.sess.ans, {});
  assert.deepEqual(s.examSessions, original.examSessions);
  assert.deepEqual(s.exams, original.exams);
  assert.deepEqual(s.examAttempts, original.examAttempts);
});

test('confusing practice opens only its selected group, hides comparison hints, and resumes its position independently', () => {
  const h = harness({});
  h.action('confusing-start', 'economic-nature');
  assert.equal(h.state().sess.queue.length, 6);
  assert.equal(h.state().sess.bank, 'confusing:v1:economic-nature');
  assert.ok(!h.html('#view-practice').includes('confusing-summary-table'));
  assert.ok(!h.html('#view-practice').includes('q-points'));
  h.option(2); h.action('next'); h.action('exit');
  assert.match(h.html('#view-confusing'), /经济性质辨析/);
  assert.match(h.html('#view-confusing'), /继续本组练习/);
  h.action('confusing-start', 'mao-development');
  assert.equal(h.state().sess.queue.length, 14);
  const reloaded = harness(null, h.storage);
  reloaded.action('confusing-start', 'economic-nature');
  assert.equal(reloaded.state().sess.i, 1);
  assert.equal(Object.keys(reloaded.state().sess.ans).length, 1);
});

test('the screenshot option family has its own comparison page and practice with no answer hints', () => {
  const h = harness({});
  h.action('confusing-start', 'party-building');
  const ids = [91, 117, 176].map(n => data.q.length + data.f.findIndex(q => q.sourceId === 'offline:' + n));
  assert.deepEqual(h.state().sess.queue, ids);
  assert.equal(h.state().sess.bank, 'confusing:v1:party-building');
  assert.match(h.html('#view-practice'), /马克思主义政党自身建设的根本任务和永恒课题/);
  assert.doesNotMatch(h.html('#view-practice'), /confusing-summary-table|q-points|本题在/);
  h.option(0); h.action('next'); h.action('exit');
  assert.match(h.html('#view-confusing'), /党执政后的一项根本建设/);
  assert.match(h.html('#view-confusing'), /执政能力建设。/);
  assert.match(h.html('#view-confusing'), /本题在/);
  const reloaded = harness(null, h.storage);
  reloaded.action('confusing-start', 'party-building');
  assert.equal(reloaded.state().sess.i, 1);
  assert.deepEqual(reloaded.state().sess.ans, { [ids[0]]: [0] });
});
