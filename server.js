'use strict';

const path = require('path');
const { isDeepStrictEqual } = require('node:util');
const express = require('express');
const db = require('./lib/db');
const { hashPassword, verifyPassword, newToken, USERNAME_RE, normalizeUsername } = require('./lib/auth');
const { sanitize, mergeState, sizeOf, MAX_BYTES } = require('./lib/state');
const knowledgeChapters = require('./lib/knowledge-seed.json');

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
// 所有人（包括未登录访客）可以编辑，版本号用于防止并发覆盖。
app.get('/api/knowledge', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM mg_quiz.knowledge_chapters ORDER BY chapter_id');
    res.json({ ok: true, chapters: rows });
  } catch (e) {
    console.error('knowledge list failed', e.code || e.name);
    fail(res, 503, '知识库暂时无法连接，请稍后重试');
  }
});

app.use('/api/knowledge/:chapter', (req, res, next) => {
  if (!/^\d+$/.test(req.params.chapter) || !knowledgeChapters.some(chapter => chapter.id === Number(req.params.chapter))) return fail(res, 404, '章节不存在');
  req.knowledgeId = Number(req.params.chapter);
  next();
});

app.get('/api/knowledge/:chapter/history', async (req, res) => {
  const before = req.query.before === undefined ? 2147483647 : Number(req.query.before);
  if (!Number.isInteger(before) || before < 1 || before > 2147483647) {
    return fail(res, 400, '历史版本参数有误');
  }
  try {
    const { rows } = await db.query(
      `SELECT revision, author_name, updated_at FROM mg_quiz.knowledge_revisions
       WHERE chapter_id = $1 AND revision < $2 ORDER BY revision DESC LIMIT 21`,
      [req.knowledgeId, before]
    );
    res.json({ ok: true, history: rows.slice(0, 20), hasMore: rows.length > 20 });
  } catch (e) {
    console.error('knowledge history failed', e.code || e.name);
    fail(res, 503, '历史记录读取失败，请稍后重试');
  }
});

app.get('/api/knowledge/:chapter/history/:revision', async (req, res) => {
  const revision = Number(req.params.revision);
  if (!Number.isInteger(revision) || revision < 1 || revision > 2147483647) {
    return fail(res, 400, '版本号有误');
  }
  try {
    const { rows } = await db.query(
      'SELECT * FROM mg_quiz.knowledge_revisions WHERE chapter_id = $1 AND revision = $2',
      [req.knowledgeId, revision]
    );
    if (!rows.length) return fail(res, 404, '版本不存在');
    res.json({ ok: true, version: rows[0] });
  } catch (e) {
    console.error('knowledge version failed', e.code || e.name);
    fail(res, 503, '历史版本读取失败，请稍后重试');
  }
});

app.put('/api/knowledge/:chapter', rateLimit(20, 60_000), async (req, res) => {
  const body = req.body || {};
  if (typeof body.content !== 'string' || !body.content.trim()) {
    return fail(res, 400, '请填写知识库内容');
  }
  const content = body.content.replace(/\r\n?/g, '\n').trim();
  if (content.length > 50_000) return fail(res, 413, '每章最多保存 50000 个字符');
  if (!Number.isInteger(body.revision) || body.revision < 1 || body.revision >= 2147483647) {
    return fail(res, 400, '版本号有误，请重新加载章节');
  }
  try {
    let author = '访客';
    if (req.headers.authorization) {
      const userId = await userOf(req);
      if (!userId) return fail(res, 401, '登录已失效，请重新登录或退出后作为访客保存');
      const { rows } = await db.query('SELECT username FROM mg_quiz.users WHERE id = $1', [userId]);
      if (!rows.length) return fail(res, 401, '账号不存在');
      author = rows[0].username;
    }
    const chapter = await db.transaction(async client => {
      const { rows: [current] } = await client.query(
        'SELECT * FROM mg_quiz.knowledge_chapters WHERE chapter_id = $1', [req.knowledgeId]
      );
      if (current.revision !== body.revision) return null;
      if (current.content === content) return current;
      const { rows: [updated] } = await client.query(
        `UPDATE mg_quiz.knowledge_chapters SET content = $2, revision = revision + 1,
         author_name = $3, updated_at = now()
         WHERE chapter_id = $1 AND revision = $4 RETURNING *`,
        [req.knowledgeId, content, author, body.revision]
      );
      if (!updated) return null;
      await client.query(
        `INSERT INTO mg_quiz.knowledge_revisions (chapter_id, revision, content, author_name, updated_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [updated.chapter_id, updated.revision, content, author, updated.updated_at]
      );
      return updated;
    });
    if (!chapter) {
      const { rows: [latest] } = await db.query(
        'SELECT * FROM mg_quiz.knowledge_chapters WHERE chapter_id = $1', [req.knowledgeId]
      );
      return res.status(409).json({ ok: false, error: '这章刚被其他人修改，请对照最新内容后保存', latest });
    }
    res.json({ ok: true, chapter });
  } catch (e) {
    console.error('knowledge save failed', e.code || e.name);
    fail(res, 503, '保存失败，草稿已保留，请稍后重试');
  }
});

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
