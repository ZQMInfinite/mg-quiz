'use strict';

const Special = require('../site/special-bank');
const { questionKey } = require('./explanation-data.cjs');

function buildSpecialBank(fullQuestions, offset, curation) {
  const source = new Map(fullQuestions.map((q, i) => [q.sourceIndex, { q, qid: offset + i }]));
  const ids = new Set(), contents = new Set();
  const entries = curation.rows.map(([id, scope, categoryText, methodText, subjects]) => {
    if (ids.has(id)) throw new Error('Duplicate curated question ' + id);
    ids.add(id);
    const item = source.get(id);
    if (!item) throw new Error('Missing curated source ' + id);
    const categories = categoryText.split(' '), methods = methodText.split(' ');
    if (!['core', 'background'].includes(scope) || !subjects?.trim() ||
      categories.some(key => !Special.categories.some(c => c.id === key)) ||
      methods.some(key => !Special.methods.some(m => m.id === key)) ||
      new Set(categories).size !== categories.length || new Set(methods).size !== methods.length) throw new Error('Invalid curated tags ' + id);
    const key = questionKey({ type: item.q.s, stem: item.q.q, options: item.q.o });
    if (contents.has(key)) throw new Error('Duplicate curated content ' + id);
    contents.add(key);
    return { qid: item.qid, sourceId: item.q.sourceId, scope, categories, methods, subjects };
  });
  const core = Special.select(entries, { scope: 'core' }).length;
  return { version: 'v1', entries, total: entries.length, core, background: entries.length - core };
}

module.exports = { buildSpecialBank };
