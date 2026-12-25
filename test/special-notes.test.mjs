import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Notes = require('../site/special-notes');
const Special = require('../site/special-bank');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(new URL('../site/explanations.js', import.meta.url), 'utf8'), context);
const questions = Object.fromEntries(context.window.QB.f.map(q => [Number(q.sourceId.slice(8)), q]));
const get = id => Notes.entries.find(entry => entry.id === id);

test('all named correct options have separate source facts and only the three requested judgment corrections are added', () => {
  assert.equal(Notes.scope, 'correct-option-facts');
  assert.equal(Notes.entries.length, 35);
  assert.equal(new Set(Notes.entries.map(entry => entry.id)).size, 35);
  const sources = new Set(), namedPairs = new Set(), judgmentIds = [];
  let facts = 0;
  for (const entry of Notes.entries) {
    assert.ok(entry.title && entry.optionNames.length && entry.points.length);
    assert.ok(entry.categories.every(id => Special.categories.some(category => category.id === id)));
    const ownSources = new Set();
    for (const point of entry.points) {
      assert.ok(Notes.supports(entry, point, questions), entry.title + ': ' + point.text);
      assert.ok(point.text);
      assert.equal(point.sources.length, 1, 'each numbered fact must retain its own source question');
      const [id, letter] = point.sources[0];
      assert.match(letter, /^[A-H]$/);
      assert.ok(questions[id].a.includes(letter));
      assert.ok(!ownSources.has(id), entry.id + ' repeats the same question');
      ownSources.add(id);
      if (point.kind === 'judgment-correction') {
        assert.equal(questions[id].s, 0); assert.equal(letter, 'B');
        judgmentIds.push(id);
      } else {
        assert.ok(entry.optionNames.includes(questions[id].o[letter.charCodeAt(0) - 65]));
        namedPairs.add(id + ':' + letter);
      }
      sources.add(id); facts++;
    }
  }
  const expectedPairs = new Set();
  for (const [id, q] of Object.entries(questions)) {
    if (q.s === 0) continue;
    for (const letter of q.a) {
      const option = q.o[letter.charCodeAt(0) - 65];
      if (/《|[一二三四五六七八九十]+大|全会|会议|座谈会|谈话|八七|遵义|决议|讲话|报告/.test(option)) expectedPairs.add(id + ':' + letter);
    }
  }
  assert.equal(expectedPairs.size, 50);
  assert.deepEqual([...namedPairs].sort(), [...expectedPairs].sort(), 'no eligible option question may be omitted');
  assert.deepEqual(judgmentIds.sort((a,b)=>a-b), [624,690,710]);
  assert.equal(facts, 53); assert.equal(sources.size, 49);
  assert.equal(Notes.select({}, questions).length, 35);
});

test('the requested congress examples retain their full facts without importing other stem-only material', () => {
  assert.deepEqual(Notes.entries.slice(0,2).map(entry=>entry.title), ['党的七大','党的八大']);
  assert.equal(get('congress-7').points[0].text, '正式把毛泽东思想写入党章，并确立为党必须长期坚持的指导思想');
  assert.equal(get('congress-13').points[0].text, '系统阐述了社会主义初级阶段的科学内涵');
  assert.match(get('congress-8').points[0].text, /集中讨论了执政党的建设问题/);
  assert.match(get('congress-8').points[0].text, /坚持民主集中制和集体领导制度/);
  assert.doesNotMatch(get('congress-8').points[0].text, /主要矛盾|技术革命|既反保守/);
  assert.doesNotMatch(get('congress-13').points.map(point=>point.text).join(''), /三步走|国家调节市场/);
  for (const title of ['党的六大','十一届三中全会','《新民主主义论》','《论持久战》','《共产党宣言》','《告台湾同胞书》']) {
    assert.ok(!Notes.entries.some(entry=>entry.title===title), title + ' is only a stem topic or distractor');
  }
  assert.ok(get('congress-15').points.some(point=>point.sources[0][0]===247 && point.text.includes('确立了党在社会主义初级阶段的基本纲领')));
  assert.ok(get('congress-17').points.some(point=>point.sources[0][0]===251 && point.text.includes('把“和谐”与“富强、民主、文明”一起写入了基本路线')));
});

test('different questions remain separate and negative stage questions keep their negation', () => {
  const spark = get('works-spark');
  assert.match(spark.points.find(point=>point.sources[0][0]===307).text, /不属于.*趋于成熟/);
  assert.match(spark.points.find(point=>point.sources[0][0]===333).text, /初步形成/);
  assert.match(get('works-book-worship').points.find(point=>point.sources[0][0]===231).text, /^不属于毛泽东思想成熟阶段/);
  assert.match(get('works-contradiction').points[0].text, /^不属于毛泽东思想初步形成时期/);
  assert.deepEqual(get('congress-16').points.map(point=>point.sources[0][0]), [8,175]);
  assert.deepEqual(get('conference-zunyi').points.map(point=>point.sources[0][0]), [63,273]);
  assert.doesNotMatch(get('works-ten-relations').points.map(point=>point.text).join(''), /前五条|重工业|农业|轻工业|经济关系/);
});

test('guiding-ideology summaries retain every theory named in their source questions', () => {
  const theories = ['马克思列宁主义','毛泽东思想','邓小平理论','三个代表','科学发展观','习近平新时代中国特色社会主义思想'];
  for (const entry of Notes.entries) for (const point of entry.points.filter(point=>point.text.includes('指导思想'))) {
    for (const [id] of point.sources) for (const theory of theories.filter(theory=>questions[id].q.includes(theory))) {
      assert.ok(point.text.includes(theory), entry.title + ' omitted ' + theory);
    }
  }
  assert.match(get('congress-18').points[0].text, /科学发展观同.+一道，被确立为党必须长期坚持的指导思想/);
});

test('search retains every fact under a matched name so the basic programme and harmony facts remain visible', () => {
  const before = JSON.stringify({entries:Notes.entries, questions});
  const fifteen = Notes.select({category:'congress',keyword:'十五大 邓小平'}, questions);
  assert.equal(fifteen.length,1); assert.equal(fifteen[0].points.length,3);
  assert.ok(fifteen[0].points.some(point=>point.sources[0][0]===247));
  const seventeen = Notes.select({keyword:'科学发展观'}, questions).find(entry=>entry.id==='congress-17');
  assert.equal(seventeen.points.length,2);
  assert.ok(seventeen.points.some(point=>point.sources[0][0]===251));
  const book = Notes.select({keyword:'没有调查'}, questions);
  assert.equal(book.length,1); assert.equal(book[0].points.length,get('works-book-worship').points.length);
  for (const category of Special.categories) {
    const selected=Notes.select({category:category.id},questions);
    assert.ok(selected.length); assert.ok(selected.every(entry=>entry.categories.includes(category.id)));
  }
  assert.deepEqual(Notes.select({keyword:'不存在的内容xyz'},questions),[]);
  fifteen[0].points[0].text='edited';fifteen[0].points[0].sources[0][0]=-1;fifteen[0].categories.push('invalid');
  assert.equal(JSON.stringify({entries:Notes.entries,questions}),before);
});

test('the three requested false attributions use the correct congress and retain the original false wording', () => {
  for (const [entryId, sourceId, wrong] of [['congress-19',624,'党的十八大'],['congress-13',690,'党的十二大'],['congress-12',710,'党的十一届三中全会']]) {
    const entry=get(entryId);const point=entry.points.find(point=>point.sources[0][0]===sourceId);
    assert.equal(point.kind,'judgment-correction');
    assert.ok(point.text.includes(wrong)); assert.ok(point.text.includes('应判错误'));
    assert.ok(point.text.includes('正确会议是'+entry.title));
    const explanation=context.window.QB_EXPLANATIONS['offline:'+sourceId];
    assert.ok(explanation.includes(entry.title.replace(/^党的/,'')));
  }
});

test('facts disappear if their evidence is absent or no longer the correct answer', () => {
  assert.deepEqual(Notes.select({}),[]);
  assert.deepEqual(Notes.select({}, {75:questions[75]}).map(entry=>entry.id), ['congress-7']);
  assert.deepEqual(Notes.select({}, {75:{...questions[75],a:'A'}}),[]);
  const nameOnlyInStem={75:{...questions[75],q:'党的七大',o:['其他选项','其他选项','其他选项','其他选项']}};
  assert.deepEqual(Notes.select({},nameOnlyInStem),[]);
  assert.equal(Notes.select({}, {624:{...questions[624],a:'A'}}).length,0);
});
