import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import Coverage from '../site/exam-coverage.js';

test('accounts and concurrent progress sync', async (t) => {
  const reserve = createServer().listen(0);
  await once(reserve, 'listening');
  const port = reserve.address().port;
  await new Promise((resolve) => reserve.close(resolve));

  const env = { ...process.env, PORT: String(port), NODE_ENV: 'test' };
  if (!env.TEST_DATABASE_URL) delete env.DATABASE_URL;
  else env.DATABASE_URL = env.TEST_DATABASE_URL;
  const server = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let logs = '';
  server.stderr.on('data', (chunk) => { logs += chunk; });
  t.after(() => { if (server.exitCode === null) server.kill(); });
  const base = 'http://127.0.0.1:' + port;

  async function api(path, { method = 'GET', data, token, status = 200 } = {}) {
    const headers = {};
    if (data) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + '/api/' + path, {
      method, headers, body: data && JSON.stringify(data), signal: AbortSignal.timeout(15_000),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    return response.json();
  }

  let health;
  for (let i = 0; i < 100 && server.exitCode === null; i++) {
    try { health = await api('health'); break; } catch { await pause(150); }
  }
  assert.equal(health?.db, env.TEST_DATABASE_URL ? 'postgres' : 'memory', logs);
  await api('missing', { status: 404 });
  await api('me', { status: 401 });
  await api('knowledge/0/organize', {
    method: 'POST', data: { content: '', instruction: '整理本章' }, status: 404,
  });
  await api('knowledge', { status: 404 });
  await api('knowledge/0/history', { status: 404 });
  await api('knowledge/0', { method: 'PUT', data: { content: 'removed', revision: 1 }, status: 404 });
  assert.equal((await fetch(base + '/knowledge.js')).status, 404);

  const username = 'qa_' + Date.now();
  const password = 'local-regression-qa';
  const credentials = { username, password };
  const post = (path, data, status) => api(path, { method: 'POST', data, status });
  const first = await post('register', {
    ...credentials, data: { rec: { 0: { a: 1, r: 1 } }, checkin: { '2026-12-08': 1 } },
  });
  assert.equal(first.data.rec[0].a, 1);
  assert.ok(first.token);
  await post('register', { ...credentials, username: username.toUpperCase() }, 409);
  await post('login', { ...credentials, password: 'wrong-password' }, 401);
  const second = await post('login', credentials);
  assert.notEqual(first.token, second.token);
  assert.equal(second.data.rec[0].a, 1);

  const put = (token, data) => api('progress', { method: 'PUT', token, data: { data } });
  await t.test('all 948 objective questions and written notes survive synchronization', async () => {
    const queue = Array.from({ length: 948 }, (_, index) => index);
    const full = { queue, title: '全部题目', i: 947, started: 1, opened: 1, updated: 1, ans: { 947: [0] }, judged: { 947: 1 } };
    const data = (await put(first.token, { sess: full, notes: { 887692989: { text: '简答复习思路', ts: 100 } } })).data;
    assert.equal(data.banks.all.queue.length, 948);
    assert.equal(data.sess.i, 947);
    assert.equal(data.notes['887692989'].text, '简答复习思路');
    const newer = (await put(second.token, { notes: { 887692989: { text: '设备二的新笔记', ts: 200 } } })).data;
    assert.equal(newer.notes['887692989'].text, '设备二的新笔记');
    const stale = (await put(first.token, { notes: data.notes })).data;
    assert.equal(stale.notes['887692989'].text, '设备二的新笔记');
    assert.equal(stale.banks.all.queue.length, 948);
  });
  const session = { queue: [1, 2], started: 100, updated: 200, ans: { 1: [0] }, judged: { 1: 0 } };
  const batches = await Promise.all([
    put(first.token, {
      rec: { 1: { a: 3, r: 2, w: 1, star: 1, starAt: 100, mastered: 1, masteredAt: 100 } },
      checkin: { '2026-12-09': 3 }, sess: session,
    }),
    put(second.token, {
      rec: { 2: { a: 1 }, 1: { a: 2, r: 1, w: 1 } },
      checkin: { '2026-12-09': 2, '2026-12-10': 1 },
    }),
  ]);
  assert.equal(batches.length, 2);
  const current = (await api('me', { token: second.token })).data;
  assert.deepEqual(Object.keys(current.rec), ['0', '1', '2']);
  assert.equal(current.rec[1].a, 3);
  assert.deepEqual(current.checkin, { '2026-12-08': 1, '2026-12-09': 3, '2026-12-10': 1 });
  assert.equal(current.sess.judged[1], 0);

  const changed = (await put(first.token, {
    rec: { 1: { a: 4, r: 2, w: 2, star: 0, starAt: 300, mastered: 0, masteredAt: 301 } },
    sess: { ...session, finished: true, updated: 300 },
  })).data;
  assert.equal(changed.rec[1].star, 0);
  assert.equal(changed.rec[1].mastered, 0);
  assert.equal(changed.sess.finished, true);
  const stale = (await put(second.token, current)).data;
  assert.equal(stale.rec[1].star, 0);
  assert.equal(stale.sess.finished, true);

  // 碰到旧版客户端只传当前练习时，也要按题库归档。
  const casting = { ...session, title: '马克思主义中国化时代化的历史进程与理论成果 · 全章', opened: 400, i: 1 };
  const fullBank = { ...session, title: '全部题目', started: 300, opened: 500 };
  await Promise.all([
    put(first.token, { sess: casting }),
    put(second.token, { sess: fullBank }),
  ]);
  let progress = (await api('me', { token: second.token })).data;
  assert.equal(progress.sess.bank, 'all');
  assert.equal(progress.banks['chapter:马克思主义中国化时代化的历史进程与理论成果'].i, 1);
  assert.deepEqual(progress.banks['chapter:马克思主义中国化时代化的历史进程与理论成果'].ans[1], [0]);

  // 先重开旧一轮，再同步另一设备保存的旧快照。
  const completed = { ...casting, opened: 600, updated: 601, finished: true };
  const restarted = { ...casting, started: 700, opened: 700, updated: 700, i: 0, ans: {}, judged: {} };
  await put(first.token, { sess: completed });
  await put(first.token, { sess: restarted });
  progress = (await put(second.token, { sess: completed })).data;
  assert.equal(progress.sess.bank, 'chapter:马克思主义中国化时代化的历史进程与理论成果');
  assert.equal(progress.banks['chapter:马克思主义中国化时代化的历史进程与理论成果'].i, 0);
  assert.equal(progress.banks['chapter:马克思主义中国化时代化的历史进程与理论成果'].finished, false);
  assert.equal(progress.banks.all.opened, 500);

  await t.test('weighted exam scores and shuffled sessions keep their identity through account sync', async () => {
    const shuffleSession = { ...fullBank, title: '乱序 · 全库', started: 800, updated: 800, opened: 800 };
    const exam = { ...session, title: '模拟考试 · 80 题 · 100 分', exam: true, scoring: 'weighted-v1',
      started: 900, opened: 900, updated: 901, finished: true };
    const record = { ts: 901, right: 20, total: 80, title: exam.title, used: 5, scoring: 'weighted-v1', score: 40, maxScore: 100 };
    await put(first.token, { sess: shuffleSession });
    await put(second.token, { sess: exam, exams: [record] });
    const saved = (await api('me', { token: first.token })).data;
    assert.equal(saved.sess.scoring, 'weighted-v1');
    assert.equal(saved.sess.started, 900);
    assert.equal(saved.banks.shuffle.started, 800);
    assert.equal(saved.banks.shuffle.bank, 'shuffle');
    assert.equal(saved.exams[0].score, 40);
    assert.equal(saved.exams[0].maxScore, 100);
  });

  await t.test('all 765 offline questions synchronize without overwriting original chapter sessions', async () => {
    const full = { queue: Array.from({ length: 765 }, (_, i) => 948 + i), title: '全部题目 · 离线去重题库',
      started: 1000, opened: 1000, updated: 1001, i: 764, ans: { 1712: [1] } };
    const saved = (await put(first.token, { sess: full, rec: { 1712: { a: 1, r: 1 } } })).data;
    assert.equal(saved.sess.bank, 'all:offline-v1');
    assert.equal(saved.sess.queue.length, 765);
    assert.equal(saved.sess.i, 764);
    assert.deepEqual(saved.sess.ans[1712], [1]);
    assert.equal(saved.banks['chapter:马克思主义中国化时代化的历史进程与理论成果'].started, 700);
    const other = (await api('me', { token: second.token })).data;
    assert.equal(other.banks['all:offline-v1'].i, 764);
    assert.equal(other.rec[1712].a, 1);
  });

  await t.test('special category and method progress sync independently of the full bank', async () => {
    const core = { bank: 'special:v1:core:all:all', title: '会议与文献 · 全部类别', queue: [948, 955],
      started: 1100, opened: 1100, updated: 1101, i: 1, ans: { 948: [2] } };
    const speech = { bank: 'special:v1:core:speech:identity', title: '会议与文献 · 重要报告、讲话与谈话', queue: [948],
      started: 1200, opened: 1200, updated: 1201, i: 0, ans: { 948: [2] } };
    await put(first.token, { sess: core });
    await put(second.token, { sess: speech });
    const saved = (await api('me', { token: first.token })).data;
    assert.equal(saved.sess.bank, speech.bank);
    assert.equal(saved.banks[core.bank].i, 1);
    assert.deepEqual(saved.banks[core.bank].ans[948], [2]);
    assert.equal(saved.banks[speech.bank].queue.length, 1);
    assert.equal(saved.banks['all:offline-v1'].i, 764);
    assert.equal(saved.banks['chapter:马克思主义中国化时代化的历史进程与理论成果'].started, 700);
  });

  await t.test('exam papers survive leaving for another bank, account reload and stale-device sync', async () => {
    const exam = { examId: 'exam:api-history-first', exam: true, title: '模拟考试 · 80 题 · 100 分',
      queue: [948, 949, 950], i: 1, ans: { 948: [2] }, judged: {}, started: 1300, opened: 1300, updated: 1301,
      limit: 1800, instant: false, scoring: 'weighted-v1' };
    const initial = (await put(first.token, { sess: exam })).data;
    assert.equal(initial.examSessions[exam.examId].i, 1);
    const practice = { ...fullBank, title: '全部题目', started: 1400, opened: 1400, updated: 1401 };
    await put(second.token, { sess: practice });
    const reopened = await post('login', credentials);
    let state = (await api('me', { token: reopened.token })).data;
    assert.equal(state.sess.exam, false);
    assert.deepEqual(state.examSessions[exam.examId].ans, { 948: [2] });
    assert.equal(state.examSessions[exam.examId].started, 1300);
    const submitted = { ...exam, finished: true, finishedAt: 1500, updated: 1500, opened: 1500,
      judged: { 948: 1 }, rightN: 1, wrongN: 0, blank: 2, usedSec: 1 };
    state = (await put(first.token, { sess: submitted })).data;
    assert.equal(state.examSessions[exam.examId].finished, true);
    state = (await put(second.token, { sess: { ...exam, opened: 1600, updated: 1600 } })).data;
    assert.equal(state.examSessions[exam.examId].finished, true);
    assert.equal(state.sess.finished, true);
    assert.deepEqual(state.examSessions[exam.examId].judged, { 948: 1 });
    await api('logout', { method: 'POST', token: reopened.token });
  });

  await t.test('instant and submission exam modes persist independently through cloud sync', async () => {
    for (const instant of [true, false]) {
      const examId = instant ? 'exam:api-instant' : 'exam:api-deferred';
      const start = instant ? 1700 : 1800;
      const exam = { examId, exam: true, title: '模拟考试 · 80 题 · 100 分', queue: [948, 949],
        i: 1, ans: { 948: [0] }, judged: instant ? { 948: 0 } : {}, instant, started: start,
        updated: start + 1, opened: start, limit: 1800, scoring: 'weighted-v1' };
      await put(first.token, { sess: exam, prefs: { examInstant: instant } });
      const practice = { ...fullBank, title: '全部题目', started: start + 10, opened: start + 10, updated: start + 11 };
      await put(second.token, { sess: practice, prefs: { examInstant: !instant } });
      const saved = (await api('me', { token: first.token })).data;
      assert.equal(saved.examSessions[examId].instant, instant);
      assert.deepEqual(saved.examSessions[examId].judged, exam.judged);
      assert.equal(saved.prefs.examInstant, !instant);
    }
  });

  await t.test('lifetime exam coverage syncs concurrent answers without depending on the 40-paper history', async () => {
    const login = { username: 'round_' + Date.now(), password };
    const examSessions = {};
    for (let i = 1; i <= 50; i++) {
      const examId = 'exam:coverage-' + i;
      examSessions[examId] = { examId, exam: true, queue: [948, 949, 950], ans: { 948: [0] },
        judged: {}, started: i * 100, opened: i * 100, updated: i * 100 + 1, instant: i % 2 === 0 };
    }
    const deviceA = await post('register', { ...login, data: { examSessions } });
    const deviceB = await post('login', login);
    assert.equal(Object.keys(deviceA.data.examSessions).length, 40);
    assert.deepEqual(Coverage.counts(deviceA.data.examAttempts), { 948: 50 });
    const shared = { examId: 'exam:coverage-shared', exam: true, queue: [948, 949, 950],
      started: 6000, opened: 6000, updated: 6001, ans: { 948: [1] }, instant: false };
    await Promise.all([
      put(deviceA.token, { sess: shared }),
      put(deviceB.token, { sess: { ...shared, ans: { 949: [0] }, updated: 6002 } }),
    ]);
    let saved = (await api('me', { token: deviceA.token })).data;
    assert.deepEqual(Coverage.counts(saved.examAttempts), { 948: 51, 949: 1 });
    saved = (await put(deviceB.token, { sess: { ...shared, examId: 'exam:coverage-new', started: 7000, opened: 7000, updated: 7001 } })).data;
    saved = (await put(deviceA.token, deviceA.data)).data;
    assert.deepEqual(Coverage.counts(saved.examAttempts), { 948: 52, 949: 1 });
    saved = (await put(deviceB.token, { sess: examSessions['exam:coverage-1'], rec: { 950: { a: 999 } } })).data;
    assert.deepEqual(Coverage.counts(saved.examAttempts), { 948: 52, 949: 1 });
    assert.equal(Object.keys(saved.examSessions).length, 40);
    const otherAccount = (await api('me', { token: second.token })).data;
    assert.equal(otherAccount.examAttempts['exam:coverage-1'], undefined);
    await api('logout', { method: 'POST', token: deviceA.token });
    await api('logout', { method: 'POST', token: deviceB.token });
  });

  await api('logout', { method: 'POST', token: first.token });
  await api('me', { token: first.token, status: 401 });
  assert.equal((await api('me', { token: second.token })).data.rec[1].a, 4);
});
