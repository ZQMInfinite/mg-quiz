'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = JSON.parse(fs.readFileSync(path.join(root, '题库/毛概题库_汇总.json'), 'utf8').replace(/^\uFEFF/, ''));
const { loadExplanations } = require('./explanation-data.cjs');
const explanations = loadExplanations(source);
const names = [...new Set(source.map(row => row.chapter))];
const types = { 判断题: 0, 单选题: 1, 多选题: 2 };
const labels = ['判断', '单选', '多选'];
const counts = names.map(() => [0, 0, 0]);
const q = [];
const written = [];
const reference = {};
const ids = new Set();
for (const row of source) {
  if (ids.has(row.id)) throw new Error('Duplicate source ID ' + row.id);
  ids.add(row.id);
  reference[row.id] = explanations.byId.get(row.id);
  const c = names.indexOf(row.chapter);
  if (!row.stem?.trim()) throw new Error('Empty question ' + row.id);
  if (row.type === '简答题') {
    written.push({ c, q: row.stem, sourceId: row.id, sourceIndex: row.index, answer: row.answer || '', analysis: row.analysis || '', points: row.knowledge_points || [] });
    continue;
  }
  const s = types[row.type];
  if (s === undefined) throw new Error('Unsupported question type ' + row.type);
  const options = row.options.map(option => option.replace(/^[A-Z][.．、]\s*/, ''));
  const answer = s === 0 ? ({ 对: 'A', 错: 'B' })[row.answer] : row.answer;
  if (!answer || !/^[A-D]+$/.test(answer) || new Set(answer).size !== answer.length ||
    (s !== 2 && answer.length !== 1) || [...answer].some(letter => letter.charCodeAt(0) - 65 >= options.length)) {
    throw new Error('Invalid answer ' + row.id);
  }
  const question = { c, s, n: ++counts[c][s], q: row.stem, o: s === 0 ? ['正确', '错误'] : options, a: answer,
    sourceId: row.id, sourceIndex: row.index, points: row.knowledge_points || [] };
  if (row.analysis?.trim()) question.x = row.analysis.trim();
  q.push(question);
}
const c = names.map((name, i) => ({ n: name, t: counts[i].reduce((a, b) => a + b, 0),
  s: counts[i].flatMap((n, s) => n ? [{ k: labels[s], n }] : []), w: written.filter(row => row.c === i).length }));
fs.writeFileSync(path.join(root, 'site/data.js'), 'window.QB=' + JSON.stringify({ c, q, w: written, totalSource: source.length }) + ';\n');
fs.writeFileSync(path.join(root, 'site/explanations.js'), 'window.QB_EXPLANATIONS=' + JSON.stringify(reference) + ';\n');
fs.writeFileSync(path.join(root, 'site/chapters.json'), JSON.stringify(names, null, 2) + '\n');
const seeds = names.map((title, id) => {
  const chapter = source.filter(row => row.chapter === title);
  const points = [...new Set(chapter.flatMap(row => row.knowledge_points || []))];
  const analysis = chapter.filter(row => row.analysis?.trim());
  return { id, title, content: '## 本章复习范围\n' + points.map(point => '- ' + point).join('\n') +
    (analysis.length ? '\n\n## 题库已有解析摘录\n' + analysis.map(row => '### 原题第 ' + row.index + ' 题\n' + row.stem + '\n' + row.analysis).join('\n\n') : '') +
    '\n\n## 共同补充\n可在本章补充概念解释、易混淆点和复习笔记。上方复习范围来自原题库知识点标签。' };
});
fs.writeFileSync(path.join(root, 'lib/knowledge-seed.json'), JSON.stringify(seeds, null, 2) + '\n');
console.log(JSON.stringify({ chapters: c.length, objective: q.length, written: written.length, originalAnalysis: q.filter(row => row.x).length,
  referenceExplanations: Object.keys(reference).length, uniqueExplanations: explanations.unique,
  types: labels.map((name, s) => ({ name, count: q.filter(row => row.s === s).length })) }));
