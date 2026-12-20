'use strict';

const crypto = require('crypto');

const KEYLEN = 64;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, KEYLEN, SCRYPT).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(plain, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = parts[1];
  const expect = Buffer.from(parts[2], 'hex');
  let actual;
  try {
    actual = crypto.scryptSync(String(plain), salt, KEYLEN, SCRYPT);
  } catch (e) {
    return false;
  }
  if (actual.length !== expect.length) return false;
  return crypto.timingSafeEqual(actual, expect);
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

// 用户名规则：2–20 位，中英文、数字、下划线
const USERNAME_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]{2,20}$/;

function normalizeUsername(name) {
  return String(name || '').trim().replace(/\s+/g, '');
}

module.exports = { hashPassword, verifyPassword, newToken, USERNAME_RE, normalizeUsername };
