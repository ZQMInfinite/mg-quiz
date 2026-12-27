(function () {
  'use strict';

  var Special = typeof module === 'object' && module.exports ? require('./special-bank') : window.MGSpecial;
  var Confusing = typeof module === 'object' && module.exports ? require('./confusing-bank') : window.MGConfusing;
  var chapters = typeof module === 'object' && module.exports ? require('./chapters.json') : window.QB.c.map(function (chapter) { return chapter.n; });
  var titles = {
    '全部题目': 'all',
    '乱序 · 全库': 'shuffle',
    '全部题目 · 离线去重题库': 'all:offline-v1',
    '乱序 · 全库 · 离线去重题库': 'shuffle:offline-v1',
    '判断专项': 'type:0',
    '单选专项': 'type:1',
    '多选专项': 'type:2',
    '错题重做': 'wrong:all',
    '收藏题': 'stars',
    '薄弱章节专项': 'weak',
    '搜题练习': 'search'
  };
  var bankKeys = new Set(Object.values(titles));
  chapters.concat(['结束语 · 理论创新']).forEach(function (chapter) {
    bankKeys.add('chapter:' + chapter);
    bankKeys.add('wrong:' + chapter);
  });

  function examWrongId(bank) {
    return typeof bank === 'string' && /^exam-wrong:(exam|legacy):[A-Za-z0-9:_-]{1,90}$/.test(bank) ? bank.slice(11) : null;
  }
  function examWrongBank(id) {
    var key = 'exam-wrong:' + id;
    return examWrongId(key) ? key : null;
  }

  function bankOf(session) {
    if (!session || session.exam) return null;
    if (bankKeys.has(session.bank) || Special.isBankKey(session.bank) || Confusing.fromBank(session.bank) || examWrongId(session.bank)) return session.bank;
    if (Object.prototype.hasOwnProperty.call(titles, session.title)) return titles[session.title];
    // 旧版本只保存了练习标题，靠它找回还能识别的那一轮。
    var parts = String(session.title || '').split(' · ');
    if (parts.length !== 2 || !chapters.includes(parts[0])) return null;
    if (parts[1] === '全章') return 'chapter:' + parts[0];
    if (parts[1] === '错题重做') return 'wrong:' + parts[0];
    return null;
  }

  function latest(a, b) {
    if (!a || !b) return a || b || null;
    if (a.started !== b.started) return a.started > b.started ? a : b;
    if (a.finished !== b.finished) return a.finished ? a : b;
    if ((a.updated || 0) !== (b.updated || 0)) return a.updated > b.updated ? a : b;
    return (a.opened || 0) > (b.opened || 0) ? a : b;
  }

  function mergeBanks(...states) {
    var banks = {};
    states.forEach(function (state) {
      Object.keys(state.banks || {}).forEach(function (key) {
        var session = state.banks[key];
        if ((bankKeys.has(key) || Special.isBankKey(key) || Confusing.fromBank(key) || examWrongId(key)) && bankOf(session) === key) banks[key] = latest(banks[key], session);
      });
      var key = bankOf(state.sess);
      if (key) banks[key] = latest(banks[key], state.sess);
    });
    return banks;
  }

  function resolveActive(banks, active) {
    var saved = banks[bankOf(active)];
    if (!saved) return active;
    if ((active.opened || 0) <= (saved.opened || 0)) return saved;
    return Object.assign({}, saved, { opened: active.opened });
  }

  var practice = { bankOf: bankOf, latest: latest, mergeBanks: mergeBanks, resolveActive: resolveActive,
    examWrongId: examWrongId, examWrongBank: examWrongBank };
  if (typeof module === 'object' && module.exports) module.exports = practice;
  else window.JGPractice = practice;
})();
