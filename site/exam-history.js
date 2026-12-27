(function () {
  'use strict';
  var MAX = 40;
  function idOf(session) {
    if (!session || !session.exam || !Array.isArray(session.queue) || !session.queue.length) return null;
    if (typeof session.examId === 'string' && /^(exam|legacy):[A-Za-z0-9:_-]{1,90}$/.test(session.examId)) return session.examId;
    return Number.isFinite(session.started) && session.started > 0 ? 'legacy:' + session.started : null;
  }
  function latest(a, b) {
    if (!a || !b) return a || b || null;
    // A stale device must never turn a submitted paper back into an unfinished one.
    if (!!a.finished !== !!b.finished) return a.finished ? a : b;
    if ((a.updated || 0) !== (b.updated || 0)) return (a.updated || 0) > (b.updated || 0) ? a : b;
    return (a.opened || 0) >= (b.opened || 0) ? a : b;
  }
  function merge() {
    var papers = {};
    Array.prototype.forEach.call(arguments, function (state) {
      if (!state) return;
      Object.keys(state.examSessions || {}).forEach(function (key) {
        var paper = state.examSessions[key];
        if (idOf(paper) === key) papers[key] = latest(papers[key], paper);
      });
      var id = idOf(state.sess);
      if (id) papers[id] = latest(papers[id], state.sess);
    });
    var ids = Object.keys(papers).sort(function (a, b) {
      return papers[b].started - papers[a].started || a.localeCompare(b);
    }).slice(0, MAX);
    var result = {};
    ids.forEach(function (id) { result[id] = papers[id]; });
    return result;
  }
  function resolveActive(papers, active) {
    var saved = papers[idOf(active)];
    if (!saved) return active;
    if ((active.opened || 0) > (saved.opened || 0)) return Object.assign({}, saved, { opened: active.opened });
    return saved;
  }
  function coversSummary(paper, summary) {
    if (!paper.finished) return false;
    if (summary.examId) return idOf(paper) === summary.examId;
    // Legacy scores stored only the submission time, title, count and duration.
    var submitted = paper.finishedAt || paper.started + (paper.usedSec || 0) * 1000;
    return summary.title === paper.title && summary.total === paper.queue.length &&
      summary.right === paper.rightN && Math.abs(summary.ts - submitted) < 2000;
  }
  function wrongIds(paper) {
    if (!idOf(paper) || !paper.finished) return [];
    return Array.from(new Set(paper.queue.filter(function (id) {
      return paper.ans && Array.isArray(paper.ans[id]) && paper.ans[id].length > 0 &&
        paper.judged && paper.judged[id] === 0;
    })));
  }
  var api = { MAX: MAX, idOf: idOf, merge: merge, latest: latest, resolveActive: resolveActive,
    coversSummary: coversSummary, wrongIds: wrongIds };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.MGExamHistory = api;
})();
