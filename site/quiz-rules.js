(function () {
  'use strict';

  // 题型编号沿用题库：判断 0、单选 1、多选 2。
  var EXAM_COUNTS = [30, 30, 20];
  var EXAM_POINTS = [1, 1, 2];

  function shuffle(items, random) {
    var out = items.slice();
    random = random || Math.random;
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var value = out[i]; out[i] = out[j]; out[j] = value;
    }
    return out;
  }

  function optionOrder(question, session) {
    var order = question.o.map(function (_, index) { return index; });
    if (question.s === 0) return order;
    if (!session || !(session.exam || session.bank === 'shuffle' || session.bank === 'shuffle:offline-v1' || session.title === '乱序 · 全库')) return order;
    // 用会话开始时间和题目身份生成稳定的展示顺序；原始选项和已存答案始终不改。
    var key = String(session.started) + '|' + question.sourceId;
    var seed = 2166136261;
    for (var i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619) >>> 0;
    return shuffle(order, function () {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
  }

  function answerText(question, selected, session) {
    if (!selected || !selected.length) return '—';
    if (question.s === 0) return question.o[selected[0]];
    var order = optionOrder(question, session);
    return selected.map(function (original) { return order.indexOf(original); }).sort(function (a, b) { return a - b; })
      .map(function (index) { return String.fromCharCode(65 + index); }).join('');
  }

  function isRight(question, selected) {
    if (!selected || !selected.length || new Set(selected).size !== selected.length) return false;
    return selected.map(function (index) { return String.fromCharCode(65 + index); }).sort().join('') === question.a.split('').sort().join('');
  }

  function examError(limits) {
    var labels = ['判断', '单选', '多选'];
    for (var i = 0; i < EXAM_COUNTS.length; i++) {
      if (limits[i] < EXAM_COUNTS[i]) return labels[i] + '题需要 ' + EXAM_COUNTS[i] + ' 道，当前仅 ' + limits[i] + ' 道，请增加考试范围';
    }
    return '';
  }

  function drawGroups(groups, count, random) {
    var total = groups.reduce(function (sum, ids) { return sum + ids.length; }, 0);
    var quotas = groups.map(function (ids) {
      var fraction = count * ids.length / total;
      return { ids: ids, slots: Math.floor(fraction), remainder: fraction - Math.floor(fraction) };
    });
    var assigned = quotas.reduce(function (sum, quota) { return sum + quota.slots; }, 0);
    quotas = shuffle(quotas, random).sort(function (a, b) { return b.remainder - a.remainder; });
    for (var i = 0; i < count - assigned; i++) quotas[i].slots++;
    return quotas.reduce(function (picked, quota) { return picked.concat(shuffle(quota.ids, random).slice(0, quota.slots)); }, []);
  }

  function drawExam(pools, random, attempts) {
    var limits = pools.map(function (groups) { return groups.reduce(function (sum, ids) { return sum + ids.length; }, 0); });
    var error = examError(limits);
    if (error) throw new Error(error);
    var picked = [[], [], []];
    attempts = attempts || {};
    pools.forEach(function (groups, type) {
      var levels = {};
      groups.forEach(function (ids, chapter) {
        ids.forEach(function (id) {
          var count = attempts[id] || 0;
          if (!levels[count]) levels[count] = groups.map(function () { return []; });
          levels[count][chapter].push(id);
        });
      });
      Object.keys(levels).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (level) {
        var left = EXAM_COUNTS[type] - picked[type].length;
        if (!left) return;
        var tier = levels[level];
        var total = tier.reduce(function (sum, ids) { return sum + ids.length; }, 0);
        // Novelty takes precedence over chapter quotas. Within an equal-count
        // tier, retain the existing chapter distribution and random sampling.
        picked[type] = picked[type].concat(drawGroups(tier, Math.min(left, total), random));
      });
    });
    return [1, 2, 0].reduce(function (queue, type) { return queue.concat(shuffle(picked[type], random)); }, []);
  }

  function result(session, questions) {
    if (session.exam && session.scoring === 'weighted-v1') {
      var score = 0, maximum = 0;
      session.queue.forEach(function (id) {
        var points = EXAM_POINTS[questions[id].s];
        maximum += points;
        if (session.judged[id] === 1) score += points;
      });
      return { score: score, maxScore: maximum };
    }
    return { score: session.queue.length ? Math.round((session.rightN || 0) / session.queue.length * 100) : 0, maxScore: 100 };
  }

  function reviewItems(session, filter) {
    return session.queue.map(function (id, index) {
      var selected = session.ans[id] || [];
      var status = !selected.length ? 'blank' : session.judged[id] === 1 ? 'correct' : 'wrong';
      return { qid: id, index: index, status: status };
    }).filter(function (item) { return !filter || filter === 'all' || item.status === filter; });
  }

  var rules = { EXAM_COUNTS: EXAM_COUNTS, EXAM_POINTS: EXAM_POINTS, optionOrder: optionOrder, answerText: answerText,
    isRight: isRight, examError: examError, drawExam: drawExam, result: result, reviewItems: reviewItems };
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else window.MGQuizRules = rules;
})();
