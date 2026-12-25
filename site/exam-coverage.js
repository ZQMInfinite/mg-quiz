(function () {
  'use strict';
  var History = typeof module === 'object' && module.exports ? require('./exam-history') : window.MGExamHistory;
  var ID = /^(exam|legacy):[A-Za-z0-9:_-]{1,90}$/;
  var MAX_QUESTION = 99999;
  var MAX_ANSWERS = 2000;

  // Keep one compact, grow-only set of answered question IDs per paper. Unlike
  // review history, this ledger is never trimmed to 40 papers. Union makes
  // retries, answer edits and the same paper on two devices count only once.
  // Sorted IDs use base-36 gaps to keep lifetime coverage small.
  function encode(ids) {
    var previous = -1;
    return Array.from(new Set(ids.filter(function (id) {
      return Number.isInteger(id) && id >= 0 && id <= MAX_QUESTION;
    }))).sort(function (a, b) { return a - b; }).slice(0, MAX_ANSWERS).map(function (id) {
      var gap = (id - previous - 1).toString(36);
      previous = id;
      return gap;
    }).join('.');
  }
  function decode(value) {
    if (typeof value !== 'string' || !value || value.length > MAX_ANSWERS * 5) return [];
    var parts = value.split('.');
    if (parts.length > MAX_ANSWERS) return [];
    var ids = [], previous = -1;
    for (var i = 0; i < parts.length; i++) {
      if (!/^(0|[1-9a-z][0-9a-z]{0,3})$/.test(parts[i])) return [];
      var id = previous + 1 + parseInt(parts[i], 36);
      if (id > MAX_QUESTION) return [];
      ids.push(id);
      previous = id;
    }
    return ids;
  }
  function merge() {
    var papers = {};
    function add(id, ids) {
      if (!ID.test(id) || !ids.length) return;
      papers[id] = encode(decode(papers[id]).concat(ids));
    }
    function collect(paper) {
      var id = History.idOf(paper);
      if (!id) return;
      add(id, paper.queue.slice(0, MAX_ANSWERS).filter(function (qid) {
        var selected = paper.ans && paper.ans[qid];
        return Array.isArray(selected) && selected.length > 0 && selected.length <= 8 &&
          selected.every(function (option) { return Number.isInteger(option) && option >= 0 && option <= 9; });
      }));
    }
    Array.prototype.forEach.call(arguments, function (state) {
      if (!state || typeof state !== 'object') return;
      Object.keys(state.examAttempts || {}).forEach(function (id) { add(id, decode(state.examAttempts[id])); });
      // Backfill all available detailed papers before review-history trimming.
      Object.keys(state.examSessions || {}).forEach(function (id) {
        var paper = state.examSessions[id];
        if (History.idOf(paper) === id) collect(paper);
      });
      collect(state.sess);
    });
    return papers;
  }
  function counts(ledger) {
    var result = {};
    Object.keys(ledger || {}).forEach(function (id) {
      if (!ID.test(id)) return;
      decode(ledger[id]).forEach(function (qid) { result[qid] = (result[qid] || 0) + 1; });
    });
    return result;
  }
  function progress(ids, attempts) {
    if (!ids.length) return { round: 1, done: 0, total: 0, covered: 0 };
    var minimum = Math.min.apply(null, ids.map(function (id) { return attempts[id] || 0; }));
    return { round: minimum + 1, total: ids.length,
      done: ids.filter(function (id) { return (attempts[id] || 0) > minimum; }).length,
      covered: ids.filter(function (id) { return (attempts[id] || 0) > 0; }).length };
  }
  var api = { encode: encode, decode: decode, merge: merge, counts: counts, progress: progress };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.MGExamCoverage = api;
})();
