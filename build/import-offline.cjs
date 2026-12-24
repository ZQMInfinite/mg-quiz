'use strict';

const fs = require('node:fs');
const path = require('node:path');

// 仅解析赋值中的 JSON 数据，不运行用户提供的 HTML 或脚本。
function assignedJson(html, name) {
  const match = new RegExp('window\\.' + name + '\\s*=\\s*').exec(html);
  if (!match) throw new Error('Missing JSON assignment: ' + name);
  const start = match.index + match[0].length;
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < html.length; i++) {
    const char = html[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '[' || char === '{') depth++;
    else if (char === ']' || char === '}') {
      if (--depth === 0) return JSON.parse(html.slice(start, i + 1));
    }
  }
  throw new Error('Incomplete JSON assignment: ' + name);
}

if (require.main === module) {
  if (!process.argv[2]) throw new Error('Usage: node build/import-offline.cjs path/to/offline.html');
  const html = fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '');
  const questions = assignedJson(html, 'BANK');
  const topics = assignedJson(html, 'TOPICS');
  const output = path.join(__dirname, '../题库/离线版抽题源.json');
  fs.writeFileSync(output, JSON.stringify({ title: '毛概刷题通-离线版', questions, topics }, null, 2) + '\n');
  console.log(JSON.stringify({ questions: questions.length, topics: topics.length, output }));
}

module.exports = { assignedJson };
