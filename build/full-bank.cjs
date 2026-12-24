'use strict';

const { questionKey, answerKey } = require('./explanation-data.cjs');
const TYPES = { single: '单选题', multi: '多选题', judge: '判断题', short: '简答题' };
const CHAPTERS = ['马克思主义中国化时代化的历史进程与理论成果', '毛泽东思想及其历史地位', '新民主主义革命理论',
  '社会主义改造理论', '社会主义建设道路初步探索的理论成果', '中国特色社会主义理论体系的形成发展',
  '邓小平理论', '“三个代表”重要思想', '科学发展观', '结束语 · 理论创新'];

function sourceRow(question) {
  if (!TYPES[question.type]) throw new Error('Unsupported offline question type ' + question.id);
  return { type: TYPES[question.type], stem: question.stem, answer: question.answer,
    options: question.type === 'judge' ? ['A. 对', 'B. 错'] : question.options.slice().sort((a, b) => a.key.localeCompare(b.key)).map(option => option.key + '. ' + option.text) };
}

function deduplicate(questions) {
  const ids = new Set(), groups = new Map();
  for (const question of questions) {
    if (!Number.isInteger(question.id) || ids.has(question.id)) throw new Error('Invalid offline ID ' + question.id);
    ids.add(question.id);
    if (!question.stem?.trim()) throw new Error('Empty offline question ' + question.id);
    const row = sourceRow(question), key = questionKey(row);
    if (!groups.has(key)) groups.set(key, []);
    const group = groups.get(key);
    if (group.length && answerKey(sourceRow(group[0])) !== answerKey(row)) throw new Error('Conflicting offline answers ' + question.id);
    group.push(question);
  }
  return [...groups.values()];
}

function buildFullBank(input, originalSource, references, extra) {
  const groups = deduplicate(input.questions);
  const originals = new Map(originalSource.map(row => [questionKey(row), row]));
  const topics = new Map(input.topics.map(topic => [topic.id, topic]));
  const counts = CHAPTERS.map(() => [0, 0, 0]);
  const questions = [], used = new Set(), explanations = {};
  for (const group of groups) {
    const row = group[0];
    if (row.type === 'short') continue;
    const converted = sourceRow(row), original = originals.get(questionKey(converted));
    if (original && answerKey(original) !== answerKey(converted)) throw new Error('Changed source answer ' + row.id);
    const topic = topics.get(row.topic);
    if (!topic || !CHAPTERS[topic.chapter]) throw new Error('Invalid offline topic ' + row.id);
    const s = { judge: 0, single: 1, multi: 2 }[row.type];
    const options = row.options.map((option, index) => {
      if (option.key !== String.fromCharCode(65 + index) || !option.text?.trim()) throw new Error('Invalid offline option ' + row.id);
      return option.text;
    });
    const answer = s === 0 ? { 对: 'A', 错: 'B' }[row.answer] : row.answer;
    if (!answer || !/^[A-D]+$/.test(answer) || new Set(answer).size !== answer.length ||
      (s !== 2 && answer.length !== 1) || [...answer].some(letter => letter.charCodeAt(0) - 65 >= options.length)) throw new Error('Invalid offline answer ' + row.id);
    const sourceId = 'offline:' + row.id;
    const question = { c: topic.chapter, s, n: ++counts[topic.chapter][s], q: row.stem, o: options, a: answer,
      sourceId, sourceIndex: row.id, sourceIds: group.map(item => item.id), points: [topic.title], pool: 'offline' };
    if (row.originalExplanation?.trim()) question.x = row.originalExplanation.trim();
    const explanation = original ? references[original.id] : extra[row.id];
    if (!original) used.add(String(row.id));
    if (typeof explanation !== 'string' || explanation.length < 30) throw new Error('Missing offline explanation ' + row.id);
    explanations[sourceId] = explanation;
    questions.push(question);
  }
  for (const key of Object.keys(extra)) if (!used.has(key)) throw new Error('Unused offline explanation ' + key);
  const chapters = CHAPTERS.map((name, i) => ({ n: name, t: counts[i].reduce((a, b) => a + b, 0), counts: counts[i] }));
  const summary = { title: input.title, version: 'offline-v1', input: input.questions.length, unique: groups.length,
    removed: input.questions.length - groups.length, objective: questions.length, written: groups.filter(group => group[0].type === 'short').length,
    types: { single: questions.filter(q => q.s === 1).length, multi: questions.filter(q => q.s === 2).length, judge: questions.filter(q => q.s === 0).length } };
  const duplicates = groups.filter(group => group.length > 1).map(group => ({ ids: group.map(row => row.id), type: group[0].type, stem: group[0].stem }));
  return { questions, chapters, explanations, summary, duplicates };
}

module.exports = { sourceRow, deduplicate, buildFullBank };
