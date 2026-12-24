'use strict';

const path = require('path');
const { isDeepStrictEqual } = require('node:util');
const express = require('express');
const db = require('./lib/db');
const { hashPassword, verifyPassword, newToken, USERNAME_RE, normalizeUsername } = require('./lib/auth');
const { sanitize, mergeState, sizeOf, MAX_BYTES } = require('./lib/state');

const app = express();
const PORT = process.env.PORT || 3220;
const SITE_DIR = path.join(__dirname, 'site');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '4mb' }));

/* ------------------------- 基础限流（防爆破） ------------------------- */
const hits = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of hits) {
    if (record.reset <= now) hits.delete(key);
  }
}, 60_000).unref();

function rateLimit(max, windowMs) {
  return function (req, res, next) {
    const key = (req.ip || 'x') + ':' + req.path;
    const now = Date.now();
    const rec = hits.get(key) || { n: 0, reset: now + windowMs };
    if (now > rec.reset) { rec.n = 0; rec.reset = now + windowMs; }
    rec.n++;
    hits.set(key, rec);
    if (rec.n > max) return res.status(429).json({ ok: false, error: '操作太频繁，稍后再试' });
    next();
  };
}

function fail(res, code, error) {
  return res.status(code).json({ ok: false, error });
}

async function userOf(req) {
  const h = String(req.headers.authorization || '');
  if (!h.startsWith('Bearer ')) return null;
  const token = h.slice(7).trim();
  if (!token) return null;
  const r = await db.query('SELECT user_id FROM mg_quiz.auth_tokens WHERE token = $1', [token]);
  return r.rows.length ? r.rows[0].user_id : null;
}

async function loadProgress(userId) {
  const r = await db.query('SELECT data FROM mg_quiz.progress WHERE user_id = $1', [userId]);
  return r.rows.length ? r.rows[0].data : null;
}

async function mergeProgress(userId, incoming) {
  // 只提交基于当前版本的合并结果，避免并发写入覆盖另一台设备的进度。
  for (let attempt = 0; attempt < 8; attempt++) {
    const { rows: [current] } = await db.query(
      'SELECT data, revision FROM mg_quiz.progress WHERE user_id = $1', [userId]
    );
    const data = current ? mergeState(current.data, incoming) : incoming;
    const json = JSON.stringify(data);
    if (Buffer.byteLength(json, 'utf8') > MAX_BYTES) return { sizeExceeded: true };
    if (current && isDeepStrictEqual(current.data, data)) return { data };
    const result = current
      ? await db.query(
        `UPDATE mg_quiz.progress SET data = $2, revision = revision + 1, updated_at = now()
         WHERE user_id = $1 AND revision = $3 RETURNING user_id`,
        [userId, json, current.revision]
      )
      : await db.query(
        'INSERT INTO mg_quiz.progress (user_id, data) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING user_id',
        [userId, json]
      );
    if (result.rows.length) return { data };
  }
  return {};
}

/* ------------------------------ 接口 ------------------------------ */

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true, db: db.isMemory() ? 'memory' : 'postgres', time: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ ok: false, error: 'database unavailable' });
  }
});

app.post('/api/register', rateLimit(20, 60_000), async (req, res) => {
  try {
    const username = normalizeUsername(req.body && req.body.username);
    const password = String((req.body && req.body.password) || '');

    if (!USERNAME_RE.test(username)) return fail(res, 400, '用户名需 2–20 位，可用中英文、数字、下划线');
    if (password.length < 6) return fail(res, 400, '密码至少 6 位');
    if (password.length > 128) return fail(res, 400, '密码太长');

    const incoming = sanitize(req.body && req.body.data);
    if (sizeOf(incoming) > MAX_BYTES) return fail(res, 413, '数据过大');
    const hash = hashPassword(password);
    const token = newToken();
    await db.transaction(async (client) => {
      const { rows: [{ id: userId }] } = await client.query(
        'INSERT INTO mg_quiz.users (username, username_lower, pass_hash) VALUES ($1, $2, $3) RETURNING id',
        [username, username.toLowerCase(), hash]
      );
      await client.query('INSERT INTO mg_quiz.progress (user_id, data) VALUES ($1, $2)', [userId, JSON.stringify(incoming)]);
      await client.query('INSERT INTO mg_quiz.auth_tokens (token, user_id) VALUES ($1, $2)', [token, userId]);
    });

    res.json({ ok: true, token, username, data: incoming });
  } catch (e) {
    if (e.code === '23505') return fail(res, 409, '这个用户名已经被用了');
    console.error('register failed', e.code || e.name);
    fail(res, 500, '注册失败，稍后再试');
  }
});

app.post('/api/login', rateLimit(30, 60_000), async (req, res) => {
  try {
    const username = normalizeUsername(req.body && req.body.username);
    const password = String((req.body && req.body.password) || '');
    if (!USERNAME_RE.test(username) || !password || password.length > 128) {
      return fail(res, 401, '用户名或密码不对');
    }

    const r = await db.query(
      'SELECT id, username, pass_hash FROM mg_quiz.users WHERE username_lower = $1',
      [username.toLowerCase()]
    );
    if (!r.rows.length || !verifyPassword(password, r.rows[0].pass_hash)) {
      return fail(res, 401, '用户名或密码不对');
    }

    const userId = r.rows[0].id;
    const token = newToken();
    await db.query('INSERT INTO mg_quiz.auth_tokens (token, user_id) VALUES ($1, $2)', [token, userId]);

    const data = await loadProgress(userId);
    res.json({ ok: true, token, username: r.rows[0].username, data });
  } catch (e) {
    console.error('login failed', e.code || e.name);
    fail(res, 500, '登录失败，稍后再试');
  }
});

app.get('/api/me', async (req, res) => {
  try {
    const userId = await userOf(req);
    if (!userId) return fail(res, 401, '登录已失效，请重新登录');
    const r = await db.query('SELECT username FROM mg_quiz.users WHERE id = $1', [userId]);
    if (!r.rows.length) return fail(res, 401, '账号不存在');
    const data = await loadProgress(userId);
    res.json({ ok: true, username: r.rows[0].username, data });
  } catch (e) {
    console.error('me failed', e.code || e.name);
    fail(res, 500, '读取失败');
  }
});

app.post('/api/logout', async (req, res) => {
  try {
    const h = String(req.headers.authorization || '');
    const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    if (token) await db.query('DELETE FROM mg_quiz.auth_tokens WHERE token = $1', [token]);
    res.json({ ok: true });
  } catch (e) {
    fail(res, 500, '退出失败');
  }
});

// 提交进度：服务端把云端与本次上传做合并，回传合并结果
app.put('/api/progress', async (req, res) => {
  try {
    const userId = await userOf(req);
    if (!userId) return fail(res, 401, '登录已失效，请重新登录');

    const incoming = sanitize(req.body && req.body.data);
    const size = sizeOf(incoming);
    if (size > MAX_BYTES) return fail(res, 413, '数据过大');

    const result = await mergeProgress(userId, incoming);
    if (result.sizeExceeded) return fail(res, 413, '数据过大');
    if (!result.data) return fail(res, 503, '进度同步繁忙，稍后再试');
    res.json({ ok: true, data: result.data, savedBytes: size });
  } catch (e) {
    console.error('progress failed', e.code || e.name);
    fail(res, 500, '保存失败');
  }
});

/* --------------------------- 静态站点 --------------------------- */
app.use('/api', (req, res) => fail(res, 404, 'not found'));
app.use(express.static(SITE_DIR, {
  setHeaders: (res) => res.setHeader('X-JG-App', '1'),
}));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') return fail(res, 413, '数据过大');
  if (err.type === 'entity.parse.failed') return fail(res, 400, '请求格式有误');
  console.error('unhandled', err.code || err.name);
  fail(res, 500, 'server error');
});

db.init()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`mg-quiz listening on :${PORT} (db=${db.isMemory() ? 'memory' : 'postgres'})`);
    });
  })
  .catch((e) => {
    if (e.code === 'JG_DATABASE_URL_REQUIRED') console.error(e.message);
    else console.error('database init failed', e.code || e.name);
    process.exit(1);
  });

module.exports = app;
