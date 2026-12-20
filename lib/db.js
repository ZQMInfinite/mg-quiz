'use strict';

const { Pool } = require('pg');
const chapters = require('./knowledge-seed.json');

let pool = null;
let ready = false;
let usingMemory = false;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS mg_quiz.users (
  id        SERIAL PRIMARY KEY,
  username  TEXT UNIQUE NOT NULL,
  username_lower TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mg_quiz.auth_tokens (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mg_quiz.progress (
  user_id    INTEGER PRIMARY KEY,
  data       JSONB NOT NULL,
  revision   INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE mg_quiz.progress ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS mg_quiz.knowledge_chapters (
  chapter_id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  author_name TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mg_quiz.knowledge_revisions (
  chapter_id INTEGER NOT NULL REFERENCES mg_quiz.knowledge_chapters(chapter_id),
  revision INTEGER NOT NULL,
  content TEXT NOT NULL,
  author_name TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (chapter_id, revision)
);
`;

function makePool() {
  const url = process.env.DATABASE_URL;

  if (url) {
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
    const hasSslMode = /[?&]sslmode=/.test(url);
    pool = new Pool({
      connectionString: url,
      max: 3,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal || hasSslMode ? undefined : true,
    });
    pool.on('error', () => console.error('database idle connection failed'));
    return pool;
  }

  if (process.env.NODE_ENV === 'production') {
    const error = new Error('DATABASE_URL is required in production');
    error.code = 'JG_DATABASE_URL_REQUIRED';
    throw error;
  }

  // 没有配置数据库时退化为内存库，方便本地开发与自动化测试
  const { newDb } = require('pg-mem');
  const mem = newDb({ autoCreateForeignKeyIndices: true });
  const adapter = mem.adapters.createPg();
  pool = new adapter.Pool();
  usingMemory = true;
  return pool;
}

async function init() {
  if (ready) return pool;
  const p = makePool();
  await p.query('CREATE SCHEMA IF NOT EXISTS mg_quiz');
  await p.query(SCHEMA);
  const values = [];
  const rows = chapters.map((chapter, i) => {
    values.push(chapter.id, chapter.title, chapter.content);
    const n = i * 3;
    return `($${n + 1}, $${n + 2}, $${n + 3}, '初始整理')`;
  });
  await p.query(`INSERT INTO mg_quiz.knowledge_chapters (chapter_id, title, content, author_name)
    VALUES ${rows.join(', ')} ON CONFLICT (chapter_id) DO NOTHING`, values);
  await p.query(`INSERT INTO mg_quiz.knowledge_revisions (chapter_id, revision, content, author_name, updated_at)
    SELECT chapter_id, revision, content, author_name, updated_at FROM mg_quiz.knowledge_chapters
    ON CONFLICT (chapter_id, revision) DO NOTHING`);
  ready = true;
  return p;
}

async function query(text, params) {
  const p = await init();
  return p.query(text, params);
}

async function transaction(run) {
  const p = await init();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function isMemory() {
  return usingMemory;
}

module.exports = { query, init, isMemory, transaction };
