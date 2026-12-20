import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';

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
  assert.equal(Object.hasOwn(await api('knowledge'), 'ai'), false);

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

  await t.test('public chapter knowledge, attribution, history and concurrent edits', async () => {
    const initial = await api('knowledge');
    assert.equal(initial.chapters.length, 9);
    assert.deepEqual(initial.chapters.map(chapter => chapter.title),
      JSON.parse((await (await fetch(base + '/chapters.json')).text())));
    assert.ok(initial.chapters.every(chapter => chapter.content.length > 100 && chapter.revision === 1));
    const original = initial.chapters[0];
    const write = (content, revision, options = {}) => api('knowledge/0', {
      method: 'PUT', data: { content, revision }, ...options,
    });
    const guest = (await write('## 共同笔记\r\n访客也可以编辑。', 1)).chapter;
    assert.equal(guest.revision, 2);
    assert.equal(guest.content, '## 共同笔记\n访客也可以编辑。');
    assert.equal(guest.author_name, '访客');
    assert.equal((await api('knowledge')).chapters[0].content, guest.content);
    assert.equal((await write(guest.content, 2)).chapter.revision, 2);
    await write('空白', 2, { token: 'invalid-token', status: 401 });
    const signed = (await write('已登录用户补充的内容', 2, { token: second.token })).chapter;
    assert.equal(signed.author_name, username);
    assert.equal(signed.revision, 3);
    const conflict = await write('旧页面的修改不能覆盖最新内容', 2, { status: 409 });
    assert.equal(conflict.latest.content, signed.content);
    assert.equal(conflict.latest.revision, 3);
    const race = await Promise.all(['设备一', '设备二'].map(content => fetch(base + '/api/knowledge/0', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, revision: 3 }),
    })));
    assert.deepEqual(race.map(response => response.status).sort(), [200, 409]);
    const winner = (await (race.find(response => response.status === 200)).json()).chapter;
    const history = await api('knowledge/0/history');
    assert.deepEqual(history.history.map(item => item.revision), [4, 3, 2, 1]);
    assert.equal(history.hasMore, false);
    assert.equal((await api('knowledge/0/history/1')).version.content, original.content);
    assert.equal((await api('knowledge/0/history/4')).version.content, winner.content);
    assert.deepEqual((await api('knowledge/0/history?before=3')).history.map(item => item.revision), [2, 1]);
    await api('knowledge/0/history?before=bad', { status: 400 });
    await api('knowledge/0/history/999', { status: 404 });
    await api('knowledge/0/history/0', { status: 400 });
    await api('knowledge/9/history', { status: 404 });
    await api('knowledge/9', { method: 'PUT', data: { content: 'invalid', revision: 1 }, status: 404 });
    await write('  ', 4, { status: 400 });
    await write('missing revision', undefined, { status: 400 });
    await write('x'.repeat(50_001), 4, { status: 413 });
    const restored = (await write(original.content, 4)).chapter;
    assert.equal(restored.revision, 5);
    assert.equal((await api('knowledge/0/history/4')).version.content, winner.content);
    assert.equal((await api('knowledge')).chapters[1].revision, 1);
  });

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
    const ninth = await api('knowledge/8/history');
    assert.equal(ninth.history[0].revision, 1);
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

  await api('logout', { method: 'POST', token: first.token });
  await api('me', { token: first.token, status: 401 });
  assert.equal((await api('me', { token: second.token })).data.rec[1].a, 4);
});
