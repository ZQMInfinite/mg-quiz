(function () {
  'use strict';

  var categories = [
    { id: 'congress', name: '党的全国代表大会', hint: '几大提出、确立了什么' },
    { id: 'plenum', name: '中央委员会全会', hint: '区分几届几中全会' },
    { id: 'conference', name: '其他重要会议', hint: '历史会议、人大会议与座谈会' },
    { id: 'works', name: '经典著作与文章', hint: '篇名、观点与理论发展阶段' },
    { id: 'speech', name: '重要报告、讲话与谈话', hint: '报告内容、讲话出处与作用' },
    { id: 'documents', name: '重要决议与政策文件', hint: '历史决议、政策决定与宪法文件' }
  ];
  var methods = [
    { id: 'identity', name: '名称辨认' }, { id: 'time', name: '时间与人物' },
    { id: 'content', name: '主要内容' }, { id: 'milestone', name: '历史地位与首次提出' },
    { id: 'compare', name: '易混辨析' }
  ];
  var scopes = [{ id: 'core', name: '核心考点' }, { id: 'background', name: '背景引用' }, { id: 'all', name: '全部相关' }];

  function matches(entry, filter) {
    filter = filter || {};
    return (!filter.scope || filter.scope === 'all' || filter.scope === entry.scope) &&
      (!filter.category || filter.category === 'all' || entry.categories.indexOf(filter.category) >= 0) &&
      (!filter.method || filter.method === 'all' || entry.methods.indexOf(filter.method) >= 0);
  }
  function select(entries, filter) {
    var seen = new Set();
    return entries.filter(function (entry) {
      if (seen.has(entry.qid) || !matches(entry, filter)) return false;
      seen.add(entry.qid);
      return true;
    });
  }
  function bankKey(filter) {
    return 'special:v1:' + (filter.scope || 'core') + ':' + (filter.category || 'all') + ':' + (filter.method || 'all');
  }
  function isBankKey(key) {
    if (typeof key !== 'string') return false;
    var parts = key.split(':');
    return parts.length === 5 && parts[0] === 'special' && parts[1] === 'v1' &&
      scopes.some(function (item) { return item.id === parts[2]; }) &&
      (parts[3] === 'all' || categories.some(function (item) { return item.id === parts[3]; })) &&
      (parts[4] === 'all' || methods.some(function (item) { return item.id === parts[4]; }));
  }
  function filterFromBank(key) {
    if (!isBankKey(key)) return null;
    var parts = key.split(':');
    return { scope: parts[2], category: parts[3], method: parts[4] };
  }
  var special = { categories: categories, methods: methods, scopes: scopes, select: select, matches: matches,
    bankKey: bankKey, isBankKey: isBankKey, filterFromBank: filterFromBank };
  if (typeof module === 'object' && module.exports) module.exports = special;
  else window.MGSpecial = special;
})();
