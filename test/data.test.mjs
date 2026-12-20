import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

test('every imported source question, option and answer is preserved', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../题库/毛概题库_汇总.json', import.meta.url), 'utf8'));
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), context);
  const data = JSON.parse(JSON.stringify(context.window.QB));
  assert.equal(raw.length, 955);
  assert.equal(data.q.length, 948);
  assert.equal(data.w.length, 7);
  assert.equal(data.c.length, 9);
  const lookup = new Map([...data.q, ...data.w].map(question => [question.sourceId, question]));
  assert.equal(lookup.size, raw.length);
  for (const source of raw) {
    const question = lookup.get(source.id);
    assert.equal(question.q, source.stem);
    assert.equal(data.c[question.c].n, source.chapter);
    assert.equal(question.sourceIndex, source.index);
    if (source.type === '简答题') {
      assert.equal(question.answer, '');
      continue;
    }
    assert.equal(question.a, source.type === '判断题' ? { 对: 'A', 错: 'B' }[source.answer] : source.answer);
    if (source.type !== '判断题') assert.deepEqual(question.o, source.options.map(option => option.replace(/^[A-Z][.．、]\s*/, '')));
    assert.equal(question.x || '', source.analysis.trim());
  }
  assert.equal(data.q.filter(question => question.x).length, 13);
  assert.equal(data.c.reduce((sum, chapter) => sum + chapter.t, 0), 948);
});
