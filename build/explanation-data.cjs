'use strict';

const fs = require('node:fs');
const path = require('node:path');

function normalize(text) {
  return String(text || '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu, '');
}

function questionKey(row) {
  const options = (row.options || []).map(option => normalize(option.replace(/^[A-Z][.．、]\s*/, ''))).sort();
  return JSON.stringify([row.type, normalize(row.stem), options]);
}

function answerKey(row) {
  if (row.type === '简答题' || row.type === '判断题') return normalize(row.answer);
  return JSON.stringify([...row.answer].map(letter => {
    const option = row.options[letter.charCodeAt(0) - 65];
    return normalize(option.replace(/^[A-Z][.．、]\s*/, ''));
  }).sort());
}

function loadExplanations(source, directory = path.join(__dirname, 'explanations')) {
  const authored = new Map();
  for (const file of fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort()) {
    const entries = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    for (const [key, value] of Object.entries(entries)) {
      if (authored.has(key)) throw new Error('Duplicate authored explanation ' + key);
      if (typeof value !== 'string' || !value.trim()) throw new Error('Empty authored explanation ' + key);
      authored.set(key, value);
    }
  }
  function resolve(key, visited = new Set()) {
    if (visited.has(key)) throw new Error('Explanation alias cycle ' + key);
    visited.add(key);
    const value = authored.get(key);
    if (!value) throw new Error('Missing explanation ' + key);
    if (/^@\d+$/.test(value)) return resolve(value.slice(1), visited);
    if (value.length < 30) throw new Error('Explanation too short ' + key);
    return value;
  }
  const groups = new Map();
  const answers = new Map();
  const byId = new Map();
  const used = new Set();
  for (const row of source) {
    const key = questionKey(row);
    const answer = answerKey(row);
    if (answers.has(key) && answers.get(key) !== answer) throw new Error('Conflicting duplicate answers ' + row.id);
    answers.set(key, answer);
    if (!groups.has(key)) {
      const index = String(row.global_index);
      groups.set(key, resolve(index));
      used.add(index);
    }
    byId.set(row.id, groups.get(key));
  }
  for (const key of authored.keys()) {
    if (!used.has(key)) throw new Error('Unused authored explanation ' + key);
  }
  return { byId, unique: groups.size };
}

module.exports = { questionKey, answerKey, loadExplanations };
