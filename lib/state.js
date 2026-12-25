'use strict';

// 进度数据的清洗与多设备合并
// 客户端结构：{ rec, sess, banks, examSessions, examAttempts, checkin, exams, prefs }
const { bankOf, mergeBanks, latest, resolveActive } = require('../site/practice-state');
const ExamHistory = require('../site/exam-history');
const ExamCoverage = require('../site/exam-coverage');

const MAX_RECORDS = 2000;
const MAX_CHECKIN_DAYS = 400;
const MAX_EXAMS = 40;
const MAX_QUEUE = 2000;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_DATE = 4102444800000;

function int(v, min, max, def) {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  const i = Math.trunc(n);
  if (i < min) return min;
  if (i > max) return max;
  return i;
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function sanitizeRec(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  let n = 0;
  for (const key of Object.keys(raw)) {
    if (!/^\d{1,5}$/.test(key)) continue;
    const r = raw[key];
    if (!r || typeof r !== 'object') continue;
    out[key] = {
      a: int(r.a, 0, 9999, 0),
      r: int(r.r, 0, 9999, 0),
      w: int(r.w, 0, 9999, 0),
      ok: r.ok === 0 ? 0 : r.ok === 1 ? 1 : null,
      ts: int(r.ts, 0, MAX_DATE, 0),
      star: r.star ? 1 : 0,
      starAt: int(r.starAt, 0, MAX_DATE, 0),
      streak: int(r.streak, 0, 999, 0),
      mastered: r.mastered ? 1 : 0,
      masteredAt: int(r.masteredAt, 0, MAX_DATE, 0),
    };
    if (++n >= MAX_RECORDS) break;
  }
  return out;
}

function sanitizeCheckin(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  let n = 0;
  for (const key of Object.keys(raw).sort().reverse()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    out[key] = int(raw[key], 0, 5000, 0);
    if (++n >= MAX_CHECKIN_DAYS) break;
  }
  return out;
}

function sanitizeExams(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e) => e && typeof e === 'object')
    .slice(-MAX_EXAMS)
    .map((e) => ({
      ts: int(e.ts, 0, MAX_DATE, 0),
      right: int(e.right, 0, 9999, 0),
      total: int(e.total, 0, 9999, 0),
      used: int(e.used, 0, 999999, 0),
      title: String(e.title || '').slice(0, 60),
      ...(typeof e.examId === 'string' && /^(exam|legacy):[A-Za-z0-9:_-]{1,90}$/.test(e.examId) ? { examId: e.examId } : {}),
      ...(e.scoring === 'weighted-v1' && Number.isInteger(e.score) && e.score >= 0 && e.score <= 100 && e.maxScore === 100
        ? { scoring: 'weighted-v1', score: e.score, maxScore: 100 } : {}),
    }));
}

function sanitizeSess(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const queue = Array.isArray(raw.queue)
    ? raw.queue.slice(0, MAX_QUEUE).map((v) => int(v, 0, 99999, 0))
    : null;
  if (!queue || !queue.length) return null;
  const ans = {};
  const judged = {};
  for (const k of new Set(queue)) {
    if (Array.isArray(raw.ans?.[k])) {
      ans[k] = raw.ans[k].slice(0, 8).map((v) => int(v, 0, 9, 0));
    }
    if (raw.judged?.[k] === 0 || raw.judged?.[k] === 1) {
      judged[k] = raw.judged[k] === 1 ? 1 : 0;
    }
  }
  return {
    bank: bankOf(raw),
    queue,
    i: int(raw.i, 0, queue.length - 1, 0),
    title: String(raw.title || '练习').slice(0, 60),
    ans,
    judged,
    exam: !!raw.exam,
    ...(raw.exam && ExamHistory.idOf(raw) ? { examId: ExamHistory.idOf(raw) } : {}),
    scoring: raw.exam && raw.scoring === 'weighted-v1' ? 'weighted-v1' : null,
    limit: int(raw.limit, 0, 86400, 0),
    started: int(raw.started, 0, MAX_DATE, 0),
    updated: int(raw.updated, 0, MAX_DATE, 0),
    opened: int(raw.opened, 0, MAX_DATE, 0),
    finished: !!raw.finished,
    finishedAt: int(raw.finishedAt, 0, MAX_DATE, 0),
    instant: raw.exam ? raw.instant === true : raw.instant !== false,
    rightN: int(raw.rightN, 0, 9999, 0),
    wrongN: int(raw.wrongN, 0, 9999, 0),
    blank: int(raw.blank, 0, 9999, 0),
    usedSec: int(raw.usedSec, 0, 999999, 0),
  };
}

function sanitizePrefs(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  return { instant: p.instant !== false, shuffle: !!p.shuffle, examInstant: p.examInstant === true };
}

function sanitizeNotes(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of Object.keys(raw).slice(0, 100)) {
    const note = raw[key];
    if (!/^\d{1,12}$/.test(key) || !note || typeof note.text !== 'string') continue;
    out[key] = { text: note.text.slice(0, 10000), ts: int(note.ts, 0, MAX_DATE, 0) };
  }
  return out;
}

function sanitize(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const sess = sanitizeSess(s.sess);
  const banks = {};
  const saved = s.banks && typeof s.banks === 'object' ? s.banks : {};
  for (const [key, rawSession] of Object.entries(saved)) {
    if (bankOf(rawSession) !== key) continue;
    const session = sanitizeSess(rawSession);
    if (session) banks[key] = session;
  }
  const examSessions = {};
  const papers = ExamHistory.merge(s);
  for (const [key, rawPaper] of Object.entries(papers)) {
    const paper = sanitizeSess(rawPaper);
    if (paper && ExamHistory.idOf(paper) === key) examSessions[key] = paper;
  }
  return {
    rec: sanitizeRec(s.rec),
    notes: sanitizeNotes(s.notes),
    sess: ExamHistory.resolveActive(examSessions, sess),
    banks: mergeBanks({ sess, banks }),
    examSessions,
    examAttempts: ExamCoverage.merge(s),
    checkin: sanitizeCheckin(s.checkin),
    exams: sanitizeExams(s.exams),
    prefs: sanitizePrefs(s.prefs),
  };
}

function mergeRec(a, b) {
  const out = {};
  const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
  for (const k of keys) {
    const x = a && a[k];
    const y = b && b[k];
    if (!x) { out[k] = y; continue; }
    if (!y) { out[k] = x; continue; }
    let pick, other;
    if (num(y.a) !== num(x.a)) {
      pick = num(y.a) > num(x.a) ? y : x;
      other = pick === x ? y : x;
    } else if (num(y.ts) > num(x.ts)) {
      pick = y; other = x;
    } else {
      pick = x; other = y;
    }
    const merged = Object.assign({}, pick);
    for (const field of ['star', 'mastered']) {
      const time = field + 'At';
      const latest = pick[time] >= other[time] ? pick : other;
      merged[time] = latest[time];
      merged[field] = latest[time] ? latest[field] : (pick[field] || other[field]);
    }
    out[k] = merged;
  }
  return sanitizeRec(out);
}

function mergeCheckin(a, b) {
  const out = {};
  const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
  for (const k of keys) out[k] = Math.max(num(a && a[k]), num(b && b[k]));
  return sanitizeCheckin(out);
}

function mergeExams(a, b) {
  const list = (a || []).concat(b || []);
  const seen = new Map();
  for (const e of list) {
    const key = `${e.ts}|${e.title}|${e.total}|${e.right}`;
    if (!seen.has(key) || (e.scoring === 'weighted-v1' && seen.get(key).scoring !== 'weighted-v1')) seen.set(key, e);
  }
  const out = Array.from(seen.values()).sort((p, q) => p.ts - q.ts);
  return out.slice(-MAX_EXAMS);
}

function pickSess(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  if (a.opened || b.opened) {
    const openedA = a.opened || a.updated || a.started;
    const openedB = b.opened || b.updated || b.started;
    if (openedA !== openedB) return openedA > openedB ? a : b;
    return latest(a, b);
  }
  if (a.started === b.started) {
    // 同一场练习以交卷状态为准，其余情况取最新一次修改。
    if (a.finished !== b.finished) return a.finished ? a : b;
    return a.updated > b.updated ? a : b;
  }
  // 未交卷的优先，其次看开始时间更近的
  if (!!a.finished !== !!b.finished) return a.finished ? b : a;
  return num(a.started) >= num(b.started) ? a : b;
}

function mergeState(serverRaw, clientRaw) {
  const server = sanitize(serverRaw);
  const client = sanitize(clientRaw);
  const banks = mergeBanks(server, client);
  const examSessions = ExamHistory.merge(server, client);
  const active = pickSess(server.sess, client.sess);
  return {
    // rec 双端合并
    rec: mergeRec(server.rec, client.rec),
    notes: Object.fromEntries([...new Set([...Object.keys(server.notes), ...Object.keys(client.notes)])].map(key => {
      const a = server.notes[key], b = client.notes[key];
      return [key, !a ? b : !b ? a : b.ts > a.ts ? b : a];
    })),
    // 打卡取每天的最大值
    checkin: mergeCheckin(server.checkin, client.checkin),
    // 模考记录去重合并
    exams: mergeExams(server.exams, client.exams),
    // 偏好以当前设备为准
    prefs: client.prefs,
    // 每个题库独立合并。最近打开的练习只决定首页的快捷入口。
    banks,
    examSessions,
    examAttempts: ExamCoverage.merge(server, client),
    sess: ExamHistory.resolveActive(examSessions, resolveActive(banks, active)),
  };
}

function sizeOf(obj) {
  return Buffer.byteLength(JSON.stringify(obj), 'utf8');
}

module.exports = { sanitize, mergeState, sizeOf, MAX_BYTES };
