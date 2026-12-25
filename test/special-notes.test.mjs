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
const questions = Object.fromEntries(context.window.QB.f.map(q => [Number(q.sourceId.slice(8)), q]));
const get = id => Notes.entries.find(entry => entry.id === id);

test('every option fact is backed by a named correct option, including normalized aliases and multiple choice', () => {
  assert.equal(Notes.scope, 'correct-option-facts');
  assert.equal(Notes.entries.length, 34);
  assert.equal(new Set(Notes.entries.map(entry => entry.id)).size, 34);
  const sources = new Set();
  let facts = 0;
  for (const entry of Notes.entries) {
    assert.ok(entry.title && entry.optionNames.length && entry.points.length);
    assert.ok(entry.categories.every(id => Special.categories.some(category => category.id === id)));
    assert.equal(new Set(entry.points.map(point => point.text)).size, entry.points.length);
    for (const point of entry.points) {
      assert.ok(Notes.supports(entry, point, questions), entry.title + ': ' + point.text);
      assert.ok(point.text);
      for (const [id, letter] of point.sources) {
        assert.match(letter, /^[A-H]$/);
        assert.ok(questions[id].a.includes(letter));
        assert.ok(entry.optionNames.includes(questions[id].o[letter.charCodeAt(0) - 65]));
        sources.add(id);
      }
      facts++;
    }
  }
  assert.equal(facts, 46);
  assert.equal(sources.size, 46);
  assert.equal(Notes.select({}, questions).length, 34);
  assert.equal(get('congress-8').optionNames[0], '八大');
  assert.equal(get('works-spark').optionNames.length, 2);
  assert.ok(get('works-red-power').points[0].sources.some(([id, letter]) => id === 333 && letter === 'A'));
  assert.ok(get('works-hunan').points[0].sources.some(([id, letter]) => id === 389 && letter === 'D'));
});

test('the first three entries match the requested congress facts and exclude content only mentioned in stems', () => {
  assert.deepEqual(Notes.entries.slice(0, 3).map(entry => entry.title), ['党的七大', '党的八大', '党的十三大']);
  assert.equal(get('congress-7').points[0].text, '正式把毛泽东思想写入党章，并确立为党必须长期坚持的指导思想');
  assert.equal(get('congress-13').points[0].text, '系统阐述了社会主义初级阶段的科学内涵');
  const eight = get('congress-8');
  assert.equal(eight.points.length, 1);
  assert.match(eight.points[0].text, /集中讨论了执政党的建设问题/);
  assert.match(eight.points[0].text, /坚持民主集中制和集体领导制度/);
  assert.doesNotMatch(eight.points[0].text, /主要矛盾|技术革命|既反保守/);
  assert.doesNotMatch(get('congress-13').points.map(point => point.text).join(''), /三步走|国家调节市场/);
  for (const title of ['党的六大', '党的十二大', '十一届三中全会', '《新民主主义论》', '《论持久战》', '《共产党宣言》', '《告台湾同胞书》']) {
    assert.ok(!Notes.entries.some(entry => entry.title === title), title + ' must not receive facts inferred from a stem or distractor');
  }
});

test('negative questions keep their negation and repeats merge without importing other stem-topic facts', () => {
  const spark = get('works-spark');
  assert.ok(spark.points.some(point => point.text.includes('不属于多方面展开而趋于成熟阶段')));
  assert.ok(get('works-book-worship').points.some(point => point.text.includes('不属于成熟阶段')));
  assert.match(get('works-contradiction').points[0].text, /^不属于毛泽东思想初步形成时期/);
  assert.equal(get('congress-16').points.length, 1, 'two equivalent questions should yield a single fact');
  assert.equal(get('congress-16').points[0].sources.length, 2);
  const ten = get('works-ten-relations').points.map(point => point.text).join('');
  assert.doesNotMatch(ten, /前五条|重工业|农业|轻工业|经济关系/);
  assert.equal(get('works-internal-contradictions').points.length, 1);
  assert.match(get('works-internal-contradictions').points[0].text, /有别于苏联的中国工业化道路/);
});

test('guiding-ideology summaries retain every theory named in their source questions', () => {
  const theories = ['马克思列宁主义', '毛泽东思想', '邓小平理论', '三个代表', '科学发展观', '习近平新时代中国特色社会主义思想'];
  for (const entry of Notes.entries) {
    for (const point of entry.points.filter(point => point.text.includes('指导思想'))) {
      for (const [id] of point.sources) {
        const source = questions[id].q;
        for (const theory of theories.filter(theory => source.includes(theory))) {
          assert.ok(point.text.includes(theory), entry.title + ' omitted ' + theory + ' from question ' + id);
        }
      }
    }
  }
  assert.match(get('congress-18').points[0].text, /科学发展观同.+一道，被确立为党必须长期坚持的指导思想/);
});

test('fact search combines categories, names and actual fact text without returning original question lists', () => {
  const before = JSON.stringify({entries:Notes.entries, questions});
  const result = Notes.select({ category:'congress', keyword:'十三大 初级阶段' }, questions);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'congress-13');
  assert.equal(result[0].questions, undefined);
  const book = Notes.select({keyword:'没有调查'}, questions);
  assert.equal(book.length, 1);
  assert.equal(book[0].id, 'works-book-worship');
  assert.equal(book[0].points.length, 1);
  for (const category of Special.categories) {
    const selected = Notes.select({category:category.id}, questions);
    assert.ok(selected.length > 0);
    assert.ok(selected.every(entry => entry.categories.includes(category.id)));
  }
  assert.deepEqual(Notes.select({keyword:'不存在的内容xyz'}, questions), []);
  result[0].points[0].text = 'edited';
  result[0].points[0].sources[0][0] = -1;
  result[0].categories.push('invalid');
  assert.equal(JSON.stringify({entries:Notes.entries, questions}), before);
});

test('facts disappear if their option evidence is absent or no longer the correct answer', () => {
  assert.deepEqual(Notes.select({}), []);
  const subset = Notes.select({}, {75:questions[75]});
  assert.deepEqual(subset.map(entry => entry.id), ['congress-7']);
  const invalid = {75:{...questions[75], a:'A'}};
  assert.deepEqual(Notes.select({}, invalid), []);
  const nameOnlyInStem = {75:{...questions[75], q:'党的七大', o:['其他选项','其他选项','其他选项','其他选项']}};
  assert.deepEqual(Notes.select({}, nameOnlyInStem), []);
});
