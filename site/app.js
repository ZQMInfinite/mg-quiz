(function () {
  'use strict';

  var D = window.QB;
  var Practice = window.JGPractice;
  var Rules = window.MGQuizRules;
  var Special = window.MGSpecial;
  var ExamHistory = window.MGExamHistory;
  var ExamCoverage = window.MGExamCoverage;
  var SpecialNotes = window.MGSpecialNotes;
  var Confusing = window.MGConfusing;
  var confusingGroup = Confusing.groups[0].id;
  var specialFilter = { scope: 'core', category: 'all', method: 'all' };
  var specialView = 'practice';
  var specialNotesFilter = { category: 'all', keyword: '' };
  var SPECIAL_ENTRIES = D.special.entries;
  var SPECIAL_BY_ID = {};
  SPECIAL_ENTRIES.forEach(function (entry) { SPECIAL_BY_ID[entry.qid] = entry; });
  var CHAPTER_TOTAL = D.q.length;
  var FULL_IDS = D.f.map(function (_, index) { return CHAPTER_TOTAL + index; });
  var FULL_SET = new Set(FULL_IDS);
  var FULL_ALL_BANK = 'all:' + D.fullSource.version;
  var FULL_SHUFFLE_BANK = 'shuffle:' + D.fullSource.version;
  var WRONG_CHAPTERS = D.c.concat(D.fc.slice(D.c.length));
  D.q = D.q.concat(D.f);
  var CONFUSING_GROUPS = Confusing.groups.map(function (group) { return Confusing.resolveGroup(group.id, D.q); });
  var LS = 'mg_quiz_v1';
  // 判断题在题库里没有选项数组，统一补成两项，前端各处逻辑即可共用
  D.q.forEach(function (q) {
    if (q.s === 0 && !q.o) q.o = ['正确', '错误'];
  });
  var SPECIAL_QUESTION_CONTENT = {};
  FULL_IDS.forEach(function (id) { SPECIAL_QUESTION_CONTENT[Number(D.q[id].sourceId.slice(8))] = D.q[id]; });
  var TOTAL = FULL_IDS.length;
  var SEC_NAME = ['判断', '单选', '多选'];
  var SEC_CLASS = ['judge', 'single', 'multi'];

  /* ---------------- 工具 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function letter(i) { return String.fromCharCode(65 + i); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return pad(m) + ':' + pad(s);
  }
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 1900);
  }

  /* ---------------- 存储 ---------------- */
  function defaultStore() {
    return { rec: {}, notes: {}, sess: null, banks: {}, examSessions: {}, examAttempts: {}, checkin: {}, exams: [], prefs: { instant: true, shuffle: false, examInstant: false } };
  }
  function validSession(session) {
    return session && Array.isArray(session.queue) && session.queue.length &&
      session.queue.every(function (id) { return Number.isInteger(id) && !!D.q[id]; });
  }
  function restoreSessions(state, local) {
    state.examAttempts = ExamCoverage.merge(state, local);
    var saved = local ? Practice.mergeBanks(local, state) : Practice.mergeBanks(state);
    state.banks = {};
    Object.keys(saved).forEach(function (key) {
      if (validSession(saved[key])) state.banks[key] = saved[key];
    });
    var papers = local ? ExamHistory.merge(local, state) : ExamHistory.merge(state);
    state.examSessions = {};
    Object.keys(papers).forEach(function (id) {
      if (validSession(papers[id])) state.examSessions[id] = papers[id];
    });
    var active = state.sess;
    if (local && currentRoute === 'practice' && local.sess) {
      // 同步可以补充别的题库，但当前正在查看的练习留在本页。
      if (!active || active.started !== local.sess.started || active.title !== local.sess.title ||
        ((active.exam || local.sess.exam) && ExamHistory.idOf(active) !== ExamHistory.idOf(local.sess))) {
        active = local.sess;
      }
    }
    state.sess = ExamHistory.resolveActive(state.examSessions,
      Practice.resolveActive(state.banks, validSession(active) ? active : null));
    // 旧版全库进度保留归档，新全库使用独立记录；章节会话继续原样恢复。
    if (['all', 'shuffle'].indexOf(Practice.bankOf(state.sess)) >= 0) state.sess = null;
  }
  function activeProfile() {
    try {
      return localStorage.getItem('mg_profile') || '';
    } catch (e) { return ''; }
  }
  function storageKey(profile) { return profile ? LS + ':' + profile : LS; }
  function readState(profile) {
    try {
      var o = JSON.parse(localStorage.getItem(storageKey(profile)));
      if (!o || typeof o !== 'object') return null;
      var base = defaultStore();
      for (var k in base) if (o[k] == null) o[k] = base[k];
      restoreSessions(o);
      return o;
    } catch (e) { return null; }
  }
  var profile = activeProfile();
  var S = readState(profile) || defaultStore();
  specialFilter = Special.filterFromBank(S.sess && S.sess.bank) || specialFilter;
  var savedConfusing = Confusing.fromBank(S.sess && S.sess.bank);
  if (savedConfusing) confusingGroup = savedConfusing.id;
  var savedSession = JSON.stringify(S.sess);
  function persist() {
    try { localStorage.setItem(storageKey(profile), JSON.stringify(S)); } catch (e) {}
  }
  function save() {
    var session = JSON.stringify(S.sess);
    if (S.sess && session !== savedSession) {
      S.sess.updated = Math.max(Date.now(), (S.sess.updated || 0) + 1);
      session = JSON.stringify(S.sess);
    }
    savedSession = session;
    var bank = Practice.bankOf(S.sess);
    if (bank) S.banks[bank] = S.sess;
    S.examAttempts = ExamCoverage.merge(S);
    S.examSessions = ExamHistory.merge(S);
    persist();
    if (window.JG.onSave) window.JG.onSave();
  }
  function rec(id) {
    if (!S.rec[id]) S.rec[id] = { a: 0, r: 0, w: 0, ok: null, ts: 0, star: 0, streak: 0 };
    return S.rec[id];
  }
  function checkin() {
    var k = todayKey();
    S.checkin[k] = (S.checkin[k] || 0) + 1;
  }

  /* ---------------- 判题 ---------------- */
  function hasJudged(s, qid) {
    return Object.prototype.hasOwnProperty.call(s.judged, qid);
  }
  function isRight(q, sel) {
    return Rules.isRight(q, sel);
  }
  function ansText(q, session) {
    return Rules.answerText(q, q.a.split('').map(function (value) { return value.charCodeAt(0) - 65; }), session);
  }
  function mineText(q, sel, session) {
    return Rules.answerText(q, sel, session);
  }

  function explanationOf(q) {
    return (window.QB_EXPLANATIONS && window.QB_EXPLANATIONS[q.sourceId]) || q.x || q.analysis || '';
  }

  function questionFigures(q, lazy) {
    return (q.f || []).map(function (id) {
      return '<div class="q-fig"><img src="images/fig' + pad(id) + '.jpg" alt="图 ' +
        id + '"' + (lazy ? ' loading="lazy"' : '') + ' data-act="zoom"></div>';
    }).join('');
  }

  /* ---------------- 路由 ---------------- */
  var currentRoute = 'home';
  var timerId = null;

  function parseHash() {
    var h = (location.hash || '#/home').replace(/^#\/?/, '');
    if (h.indexOf('confusing/') === 0) {
      var group = Confusing.groupById(h.slice(10));
      if (group) confusingGroup = group.id;
      return 'confusing';
    }
    if (h.indexOf('practice') === 0) return 'practice';
    if (['home', 'wrong', 'exam', 'stats', 'search', 'written', 'special', 'confusing'].indexOf(h) >= 0) return h;
    return 'home';
  }

  // 跳转：不依赖 hashchange，立即渲染，避免内嵌预览等环境下「点了没反应」
  var skipHashRoute = false;
  function go(hash, replace) {
    if (location.hash === hash) { skipHashRoute = false; route(); return; }
    skipHashRoute = true;
    // 无论 hash 是否真的变化，都在下一轮清掉标记，避免漏掉后续的原生 hash 导航
    setTimeout(function () { skipHashRoute = false; }, 0);
    try {
      if (replace) location.replace(hash); else location.hash = hash;
    } catch (e) { skipHashRoute = false; }
    route();
  }

  function route(keepScroll) {
    var r = parseHash();
    if (r === 'practice' && !S.sess) r = 'home';
    currentRoute = r;
    $$('.view', $('#main')).forEach(function (v) { v.classList.remove('on'); });
    $('#view-' + r).classList.add('on');
    $$('[data-route]').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-route') === (r === 'confusing' && a.closest('.tabbar') ? 'special' : r));
    });
    clearInterval(timerId); timerId = null;
    if (r === 'home') renderHome();
    else if (r === 'practice') renderPractice();
    else if (r === 'wrong') renderWrong();
    else if (r === 'exam') renderExamSetup();
    else if (r === 'stats') renderStats();
    else if (r === 'search') renderSearch();
    else if (r === 'written') renderWritten();
    else if (r === 'special') renderSpecial();
    else if (r === 'confusing') renderConfusing();
    if (!keepScroll) window.scrollTo(0, 0);
  }

  /* ---------------- 首页 ---------------- */
  function progressStats() {
    var done = 0, attempts = 0, corrects = 0, wrongCount = 0, stars = 0;
    for (var id in S.rec) {
      var r = S.rec[id];
      if (r.a > 0 && FULL_SET.has(Number(id))) done++;
      attempts += r.a; corrects += r.r;
      if (r.w > 0 && !r.mastered) wrongCount++;
      if (r.star) stars++;
    }
    var streak = 0;
    var d = new Date();
    for (var i = 0; i < 400; i++) {
      var k = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      if (S.checkin[k]) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else if (i === 0) {
        d.setDate(d.getDate() - 1);
      } else break;
    }
    return {
      done: done, attempts: attempts, corrects: corrects,
      acc: attempts ? Math.round(corrects / attempts * 100) : 0,
      wrong: wrongCount, stars: stars, streak: streak
    };
  }

  function chapterStats(ci) {
    var done = 0, attempts = 0, corrects = 0;
    for (var i = 0; i < CHAPTER_TOTAL; i++) {
      if (D.q[i].c !== ci) continue;
      var r = S.rec[i];
      if (!r || !r.a) continue;
      done++; attempts += r.a; corrects += r.r;
    }
    var t = D.c[ci].t;
    return { done: done, total: t, acc: attempts ? Math.round(corrects / attempts * 100) : 0 };
  }

  function renderHome() {
    var st = progressStats();
    var h = '';
    h += '<div class="page-head"><div><h1>毛概刷题</h1><p>毛泽东思想和中国特色社会主义理论体系概论</p></div></div>';

    var sess = S.sess;
    var alive = sess && !sess.finished;
    var heroBtn, heroSub, heroTitle;
    if (alive) {
      heroBtn = '<button class="hero-btn" data-act="resume"><svg viewBox="0 0 24 24"><path d="M7 4l12 8-12 8z"/></svg>继续上次练习</button>';
      heroTitle = '接着上次的进度';
      heroSub = '上次练到第 ' + (sess.i + 1) + ' / ' + sess.queue.length + ' 题 · ' + esc(sess.title);
    } else if (sess) {
      heroBtn = '<button class="hero-btn" data-act="resume"><svg viewBox="0 0 24 24"><path d="M7 4l12 8-12 8z"/></svg>' + (sess.exam ? '再考一次' : '再刷一遍') + '</button>';
      heroTitle = '上一轮已经交卷了';
      heroSub = esc(sess.title) + ' · 答对 ' + (sess.rightN || 0) + ' / ' + sess.queue.length + ' 题，' + (sess.exam ? '再考一次将重新抽题' : '点右侧重做这组题');
    } else {
      heroBtn = '<button class="hero-btn" data-act="start-all"><svg viewBox="0 0 24 24"><path d="M7 4l12 8-12 8z"/></svg>开始刷题</button>';
      heroTitle = '从第一题开始，逐题稳步练习';
      heroSub = '离线题库去重后 ' + TOTAL + ' 道客观题 · 章节练习保留原 ' + D.totalSource + ' 题';
    }
    h += '<div class="hero"><div class="hero-txt"><h2>' + heroTitle + '</h2><p>' + heroSub + '</p></div>' + heroBtn + '</div>';
    h += '<a class="written-entry card" href="#/written"><div><b>简答与笔记练习</b><span>另有 ' + D.w.length + ' 题，附参考论述要点，可记录复习笔记</span></div><span>进入练习 →</span></a>';

    h += '<div class="stat-grid">';
    h += statCard(st.done + '<em>/' + TOTAL + '</em>', '全库已做题数');
    h += statCard(st.acc + '<em>%</em>', '累计正确率');
    h += statCard(st.wrong + '', '待复习错题');
    h += statCard(st.streak + '<em>天</em>', '连续打卡');
    h += '</div>';
    h += '<a class="special-entry card" href="#/special"><div><span class="special-eyebrow">专题题库</span><b>重要会议与文献专项</b><p>6 类内容 · 5 种考法 · ' + D.special.core + ' 道核心考点，另有 ' + D.special.background + ' 道背景引用</p></div><span>进入专项 →</span></a>';
    h += '<a class="special-entry card" href="#/confusing"><div><span class="special-eyebrow">易混辨析</span><b>易混题专项</b><p>' + CONFUSING_GROUPS.length + ' 组易混考点 · 经济性质、思想发展阶段、经济成分等，附对照总结</p></div><span>进入专项 →</span></a>';

    h += '<div class="section-title"><h3>全库练习</h3><span>离线题库去重 · ' + TOTAL + ' 道客观题</span></div><div class="chips bank-entries">';
    h += bankButton('start-all', '', '刷全库', FULL_ALL_BANK, TOTAL);
    h += bankButton('shuffle-all', '', '乱序刷全库', FULL_SHUFFLE_BANK, TOTAL);
    h += '</div><div class="section-title"><h3>按题型刷</h3>' +
      '<button class="switch-inline' + (S.prefs.shuffle ? ' on' : '') + '" data-act="toggle-shuffle" title="只对新开始的练习生效">乱序出题<span class="sw"></span></button></div>';
    h += '<div class="chips" style="margin-bottom:26px">';
    [0, 1, 2].forEach(function (sec) {
      var n = D.q.slice(0, CHAPTER_TOTAL).filter(function (q) { return q.s === sec; }).length;
      h += bankButton('sec', ' data-sec="' + sec + '"', SEC_NAME[sec] + '题', 'type:' + sec, n);
    });
    h += '</div>';

    h += '<div class="section-title"><h3>按章节练</h3><span>原题库 ' + D.totalSource + ' 题</span></div><div class="chap-list">';
    D.c.forEach(function (c, ci) {
      var cs = chapterStats(ci);
      var pct = cs.total ? Math.round(cs.done / cs.total * 100) : 0;
      h += '<div class="chap" data-act="chap" data-ci="' + ci + '">' +
        '<div class="chap-idx">' + (ci + 1) + '</div>' +
        '<div class="chap-body"><strong>' + esc(c.n) + '</strong><small>' +
        c.s.map(function (s) { return s.k + ' ' + s.n; }).join(' · ') + ' ｜ 正确率 ' + (cs.done ? cs.acc + '%' : '—') + '</small>' +
        (cs.done ? '<small class="bank-answered">已做 ' + cs.done + ' / ' + cs.total + ' 题</small>' : '') +
        bankPosition('chapter:' + c.n) + '</div>' +
        '<div class="chap-prog"><div class="track"><i style="width:' + pct + '%"></i></div><small>' + cs.done + '/' + cs.total + '</small></div>' +
        '</div>';
    });
    h += '</div>';
    $('#view-home').innerHTML = h;
  }
  function bankPosition(key, count) {
    var session = S.banks[key];
    if (session) {
      var label = session.finished ? '已交卷' : '续做第 ' + (session.i + 1) + ' / ' + session.queue.length + ' 题';
      return '<small class="bank-position">' + label + '</small>';
    }
    return count ? '<small class="bank-count">' + count + ' 题</small>' : '';
  }
  function bankButton(action, attrs, title, key, count) {
    return '<button class="chip" type="button" data-act="' + action + '"' + attrs + '>' +
      title + ' ' + bankPosition(key, count) + '</button>';
  }
  function statCard(v, label) {
    return '<div class="stat"><b>' + v + '</b><span>' + label + '</span></div>';
  }

  /* ---------------- 会话 ---------------- */
  function openSession(session) {
    S.examAttempts = ExamCoverage.merge(S);
    S.examSessions = ExamHistory.merge(S);
    var opened = Math.max(Date.now(), ((S.sess && S.sess.opened) || 0) + 1);
    S.sess = Object.assign({}, session, { opened: opened });
    savedSession = JSON.stringify(S.sess);
    save();
  }

  function newSession(opts) {
    var queue = opts.queue.slice();
    var bank = Practice.bankOf(opts);
    var prior = S.banks[bank];
    var started = Math.max(Date.now(), prior ? prior.started + 1 : 0);
    var sess = {
      bank: bank, queue: queue, i: 0, title: opts.title || '练习',
      ans: {}, judged: {}, exam: !!opts.exam,
      limit: opts.limit || 0, started: started, updated: started,
      finished: false, instant: opts.instant !== false,
      scoring: opts.exam ? opts.scoring || null : null
    };
    if (sess.exam) sess.examId = 'exam:' + (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() :
      started + ':' + Math.random().toString(36).slice(2, 12));
    openSession(sess);
  }

  function allIds() { return FULL_IDS.slice(); }
  function chapterName(q) { return (q.pool === 'offline' ? D.fc : D.c)[q.c].n; }
  function idsOf(pred) {
    var a = [];
    for (var i = 0; i < D.q.length; i++) if (pred(D.q[i], i)) a.push(i);
    return a;
  }
  function startPractice(ids, title, bank) {
    var key = Practice.bankOf({ title: title, bank: bank });
    var saved = S.banks[key];
    var fixedBank = key === FULL_ALL_BANK || key === FULL_SHUFFLE_BANK || Special.isBankKey(key) || /^(chapter|type):/.test(key || '');
    var sameSearch = (key !== 'search' && !Special.isBankKey(key) && !Confusing.fromBank(key) && !Practice.examWrongId(key)) || (saved && saved.queue.length === ids.length &&
      ids.every(function (id) { return saved.queue.includes(id); }));
    if (saved && sameSearch && (!saved.finished || fixedBank)) {
      openSession(saved);
      go('#/practice');
      return;
    }
    if (!ids.length) { toast('这里还没有题目'); return; }
    var queue = ids;
    if (key === FULL_SHUFFLE_BANK || S.prefs.shuffle) queue = shuffle(ids.slice());
    newSession({ queue: queue, title: title, bank: key, instant: S.prefs.instant });
    go('#/practice');
  }

  function isExamWrongSession(session) {
    return !!(session && Practice.examWrongId(session.bank));
  }
  function examDateText(started) {
    var date = new Date(started);
    return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }
  function examWrongButton(paper) {
    var ids = ExamHistory.wrongIds(paper);
    if (!ids.length) return '';
    var id = ExamHistory.idOf(paper);
    var saved = S.banks[Practice.examWrongBank(id)];
    var continuing = saved && !saved.finished && saved.queue.length === ids.length && ids.every(function (qid) { return saved.queue.includes(qid); });
    return '<button class="btn" data-act="redo-exam-wrong" data-exam-id="' + esc(id) + '">' +
      (continuing ? '继续刷本场错题' : '重刷本场错题') + '（' + ids.length + '）</button>';
  }
  function startExamWrong(id) {
    S.examSessions = ExamHistory.merge(S);
    var paper = S.examSessions[id];
    if (!validSession(paper) || !paper.finished) { toast('请先完成并提交这场模考'); return; }
    var ids = ExamHistory.wrongIds(paper);
    if (!ids.length) { toast('这场模考没有已作答的错题'); return; }
    startPractice(ids, '模考错题 · ' + examDateText(paper.started), Practice.examWrongBank(id));
  }

  /* ---------------- 练习页 ---------------- */
  function timerText() {
    var s = S.sess;
    if (!s || !s.limit) return '';
    var left = s.limit - Math.floor((Date.now() - s.started) / 1000);
    return fmtTime(left);
  }

  function renderPractice() {
    var s = S.sess;
    if (!s) { go('#/home', true); return; }
    if (s.finished) { renderResult(); return; }
    var qid = s.queue[s.i];
    var q = D.q[qid];
    var sel = s.ans[qid] || [];
    var judged = hasJudged(s, qid);
    var instant = s.instant;
    var last = s.i === s.queue.length - 1;

    var h = '';
    h += '<div class="practice-top"><button class="back-btn" data-act="exit" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>';
    h += '<div class="practice-meta"><div class="row1"><b>' + esc(s.title) + '</b>' +
      '<span class="tag ' + SEC_CLASS[q.s] + '">' + SEC_NAME[q.s] + '</span>' +
      (s.exam ? '<span class="tag">模考 · ' + (s.i + 1) + '/' + s.queue.length + '</span>' : '') +
      (s.exam ? '<span class="tag">' + (s.instant ? '即时判题' : '交卷后判题') + '</span>' : '') +
      '</div><div class="trackline"><i style="width:' + Math.round((s.i + 1) / s.queue.length * 100) + '%"></i></div></div>';
    if (s.limit) h += '<div class="score-pill" id="clock">' + timerText() + '</div>';
    else h += '<div class="score-pill">' + (s.i + 1) + '/' + s.queue.length + '</div>';
    h += '</div>';

    h += '<div class="card q-card">';
    h += '<p class="q-stem">' + stemHtml(q, qid) + '</p>';
    h += questionFigures(q, false);
    h += '<div class="opts" data-qid="' + qid + '">';
    Rules.optionOrder(q, s).forEach(function (oi, displayIndex) {
      var cls = 'opt';
      if (judged) {
        cls += ' locked';
        if (q.a.indexOf(letter(oi)) >= 0) cls += ' right';
        else if (sel.indexOf(oi) >= 0) cls += ' wrong';
        else cls += ' dim';
      } else if (sel.indexOf(oi) >= 0) {
        cls += ' on';
      }
      h += '<button class="' + cls + '" data-opt="' + oi + '"><span class="key">' + letter(displayIndex) + '</span><span>' + esc(q.o[oi]) + '</span></button>';
    });
    h += '</div>';

    if (judged) {
      var ok = s.judged[qid] === 1;
      h += '<div class="feedback ' + (ok ? 'ok' : 'no') + '"><span class="dot"></span><div>' +
        (ok ? '<b>回答正确</b>　' : '<b>回答错误</b>　你的答案：' + esc(mineText(q, sel, s)) + '，') +
        '正确答案：<b>' + ansText(q, s) + '</b>' + (q.s === 2 ? '（多选题，需全部选对）' : '') +
        '</div></div>';
      var explanation = explanationOf(q);
      if (explanation) h += '<div class="qfix"><b>参考解析</b><p>' + esc(explanation) + '</p></div>';
      else h += '<p class="q-source-note">解析暂未加载，请联网刷新。以上答案按导入题库展示。</p>';
    } else {
      h += '<p class="q-hint">' + (instant ? (q.s === 2 ? '多选题：选择所有正确项后点「' + (s.exam ? '提交本题' : '提交') + '」' : '选择后立即判题') : '交卷时统一判分，可以先跳题再回来改') + '</p>';
    }
    h += '</div>';

    h += '<div class="practice-bar">';
    h += '<button class="icon-btn" data-act="prev" ' + (s.i === 0 ? 'disabled' : '') + ' aria-label="上一题"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>';
    h += '<button class="btn ghost" data-act="sheet">答题卡</button>';
    var r = S.rec[qid];
    h += '<button class="icon-btn ' + (r && r.star ? 'on' : '') + '" data-act="star" aria-label="收藏"><svg viewBox="0 0 24 24"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.8l5.9-.9z"/></svg></button>';
    h += '<div class="bar-spacer"></div>';

    if (instant && q.s === 2 && !judged) {
      h += '<button class="btn primary" data-act="submit-multi" ' + (sel.length ? '' : 'disabled') + '>' + (s.exam ? '提交本题' : '提交') + '</button>';
    }
    if (last) {
      h += '<button class="btn primary" data-act="finish">' + (s.exam || !instant ? '交卷' : '完成练习') + '</button>';
    } else {
      h += '<button class="btn primary" data-act="next">下一题</button>';
    }
    h += '</div>';

    $('#view-practice').innerHTML = h;
    if (s.limit) startClock();
  }

  function stemHtml(q, qid) {
    var t = esc(q.q);
    t = t.replace(/_{2,}/g, '<u class="blank"></u>');
    t = t.replace(/图\s*(\d+)/g, '<span style="color:var(--brand)">图 $1</span>');
    return t;
  }

  function startClock() {
    clearInterval(timerId);
    timerId = setInterval(function () {
      var el = $('#clock');
      if (!el) { clearInterval(timerId); return; }
      var s = S.sess;
      if (!s || s.finished) { clearInterval(timerId); return; }
      var left = s.limit - Math.floor((Date.now() - s.started) / 1000);
      if (left <= 0) {
        el.textContent = '00:00';
        clearInterval(timerId);
        finishSession(true);
        return;
      }
      el.textContent = fmtTime(left);
      if (left <= 60) el.style.color = 'var(--bad)';
    }, 500);
  }

  /* ---------------- 作答 ---------------- */
  function pickOption(oi) {
    var s = S.sess;
    var qid = s.queue[s.i];
    var q = D.q[qid];
    if (hasJudged(s, qid)) return;
    var sel = s.ans[qid] || [];

    if (q.s === 2) {
      var p = sel.indexOf(oi);
      if (p >= 0) sel.splice(p, 1); else sel.push(oi);
      s.ans[qid] = sel;
      save();
      syncOpts(qid, sel);
      var btn = $('[data-act="submit-multi"]');
      if (btn) btn.disabled = !sel.length;
      return;
    }

    sel = [oi];
    s.ans[qid] = sel;
    if (s.instant) {
      commit(qid);
    } else {
      save();
      syncOpts(qid, sel);
    }
  }

  function syncOpts(qid, sel) {
    var box = $('.opts');
    if (!box) return;
    $$('.opt', box).forEach(function (el) {
      el.classList.toggle('on', sel.indexOf(+el.getAttribute('data-opt')) >= 0);
    });
  }

  // 记录一次作答结果：答错进错题本，连续答对 2 次才算出库
  function markResult(qid, ok) {
    var r = rec(qid);
    r.a++; r.ts = Date.now(); r.ok = ok ? 1 : 0;
    r.masteredAt = Math.max(r.ts, (r.masteredAt || 0) + 1);
    if (ok) {
      r.r++;
      r.streak = (r.streak || 0) + 1;
      if (r.w > 0 && r.streak >= 2) r.mastered = 1;
    } else {
      r.w++;
      r.streak = 0;
      r.mastered = 0;
    }
  }

  function commit(qid) {
    var s = S.sess;
    if (!s || s.finished || hasJudged(s, qid)) return;
    var q = D.q[qid];
    var sel = s.ans[qid];
    if (!sel || !sel.length) { toast('先选一个答案'); return; }
    var ok = isRight(q, sel);
    s.judged[qid] = ok ? 1 : 0;
    markResult(qid, ok);
    checkin();
    save();
    renderPractice();
  }

  function gotoQ(i) {
    var s = S.sess;
    if (i < 0 || i >= s.queue.length) return;
    s.i = i;
    save();
    renderPractice();
  }

  /* ---------------- 答题卡 ---------------- */
  function openSheet() {
    var s = S.sess;
    var h = '<div class="sheet-head"><h3>答题卡</h3><button class="btn ghost" data-act="close-sheet">关闭</button></div>';
    h += '<div class="sheet-legend"><span><i style="background:#eef0ff"></i>已作答</span><span><i style="background:#e8f7ef"></i>正确</span><span><i style="background:#fdeceb"></i>错误</span></div>';
    h += '<div class="sheet-grid">';
    s.queue.forEach(function (qid, i) {
      var cls = 'sheet-cell';
      var j = s.judged[qid];
      if (j === 1) cls += ' ok';
      else if (j === 0) cls += ' no';
      else if (s.ans[qid] && s.ans[qid].length) cls += ' done';
      if (i === s.i) cls += ' cur';
      h += '<button class="' + cls + '" data-jump="' + i + '">' + (i + 1) + '</button>';
    });
    h += '</div>';
    var wrap = document.createElement('div');
    wrap.className = 'sheet-wrap on';
    wrap.id = 'sheetWrap';
    wrap.innerHTML = '<div class="sheet">' + h + '</div>';
    document.body.appendChild(wrap);
  }
  function closeSheet() {
    var w = $('#sheetWrap');
    if (w) w.remove();
  }

  /* ---------------- 交卷 / 结果 ---------------- */
  function finishSession(auto) {
    var s = S.sess;
    if (!s || s.finished) return;
    var right = 0, wrong = 0, blank = 0;
    s.queue.forEach(function (qid) {
      var q = D.q[qid];
      var sel = s.ans[qid] || [];
      if (!sel.length) { blank++; return; }
      if (!(qid in s.judged)) {
        var ok = isRight(q, sel);
        s.judged[qid] = ok ? 1 : 0;
        markResult(qid, ok);
        checkin();
      }
      if (s.judged[qid] === 1) right++; else wrong++;
    });
    s.finished = true;
    s.finishedAt = Date.now();
    s.usedSec = Math.max(0, Math.floor((s.finishedAt - s.started) / 1000));
    if (s.exam && s.limit) s.usedSec = Math.min(s.usedSec, s.limit);
    s.blank = blank;
    s.rightN = right;
    s.wrongN = wrong;
    if (s.exam) {
      var result = Rules.result(s, D.q);
      S.exams.push({ ts: s.finishedAt, examId: ExamHistory.idOf(s), right: right, total: s.queue.length, used: s.usedSec, title: s.title,
        scoring: s.scoring, score: result.score, maxScore: result.maxScore });
      if (S.exams.length > 40) S.exams.shift();
    }
    save();
    clearInterval(timerId);
    if (auto) toast('时间到，已自动交卷');
    renderResult();
  }

  var reviewFilter = 'all';
  var reviewPaper = '';
  function renderResult() {
    var s = S.sess;
    var identity = ExamHistory.idOf(s) || s.started + '|' + s.title;
    if (identity !== reviewPaper) { reviewPaper = identity; reviewFilter = 'all'; }
    if (!s.exam) reviewFilter = 'all';
    var total = s.queue.length;
    var right = s.rightN || 0;
    var result = Rules.result(s, D.q);
    var score = result.score;
    var h = '';
    h += '<div class="practice-top"><button class="back-btn" data-act="exit" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><div class="practice-meta"><div class="row1"><b>' + esc(s.title) + '</b></div></div></div>';

    h += '<div class="result-hero"><div class="result-score" style="color:' + (score >= 85 ? 'var(--ok)' : score >= 60 ? 'var(--ink)' : 'var(--bad)') + '">' + score + '<small>' + (s.exam ? '分' : '%') + '</small></div>';
    h += '<div class="result-sub">' + esc(s.title) + ' · 用时 ' + fmtTime(s.usedSec || 0) + '</div>';
    if (s.exam && s.scoring === 'weighted-v1') h += '<p class="q-source-note">满分 ' + result.maxScore + ' 分 · 单选、判断每题 1 分，多选每题 2 分，全部选对得分</p>';
    h += '<div class="result-grid"><div><b>' + right + '</b><span>答对</span></div><div><b>' + (s.wrongN || 0) + '</b><span>答错</span></div><div><b>' + (s.blank || 0) + '</b><span>未作答</span></div></div>';
    h += '<div class="btn-row" style="justify-content:center;margin-top:20px"><button class="btn primary" data-act="again">' + (s.exam ? '再考一次' : '重做这套') + '</button>' +
      (s.exam ? examWrongButton(s) : '') + '<button class="btn" data-act="go-wrong">去错题本</button><button class="btn ghost" data-act="exit">' +
      (s.exam || isExamWrongSession(s) ? '返回模考' : Confusing.fromBank(s.bank) ? '返回易混专项' : isSpecialSession(s) ? '返回专项' : '回首页') + '</button></div></div>';

    var review = Rules.reviewItems(s, reviewFilter);
    h += '<div class="section-title" style="margin-top:26px"><h3>逐题回顾</h3><span>' + review.length + ' / ' + total + ' 题</span></div>';
    if (s.exam) {
      h += '<div class="chips review-filters" role="group" aria-label="复盘题目筛选">';
      [{ id: 'all', label: '全部题目' }, { id: 'wrong', label: '只看错题' }, { id: 'blank', label: '只看未答' }].forEach(function (filter) {
        var count = Rules.reviewItems(s, filter.id).length;
        h += '<button class="chip' + (reviewFilter === filter.id ? ' on' : '') + '" data-act="review-filter" data-value="' + filter.id +
          '" aria-pressed="' + (reviewFilter === filter.id) + '">' + filter.label + ' <small>' + count + '</small></button>';
      });
      h += '</div><p class="review-filter-hint">错题仅指已作答但答错的题；未作答题单独筛选。上方成绩始终按整份试卷计算。</p>';
    }
    if (!review.length) h += '<div class="empty"><b>' + (reviewFilter === 'wrong' ? '本场没有已作答的错题' : '本场没有未作答题') + '</b><p>可以切换其他筛选查看。</p></div>';
    h += '<div class="review-list">';
    review.forEach(function (item) {
      var qid = item.qid, i = item.index;
      var q = D.q[qid];
      var sel = s.ans[qid] || [];
      var ok = s.judged[qid] === 1;
      var explanation = explanationOf(q);
      h += '<div class="review"><div class="review-head"><b>第 ' + (i + 1) + ' 题 · ' + SEC_NAME[q.s] + '</b>' +
        (sel.length ? (ok ? '<span class="badge-ok">正确</span>' : '<span class="badge-no">错误</span>') : '<span class="badge-no" style="background:#f2f4f8;color:var(--ink3)">未答</span>') +
        '</div><div class="stem">' + stemHtml(q, qid) + '</div>';
      h += '<div class="review-options">' + Rules.optionOrder(q, s).map(function (oi, index) {
        return '<p' + (q.a.indexOf(letter(oi)) >= 0 ? ' class="review-correct"' : '') + '>' + letter(index) + '. ' + esc(q.o[oi]) + '</p>';
      }).join('') + '</div>';
      h += '<div class="ans"><span>正确答案 <b>' + ansText(q, s) + '</b></span>' +
        (sel.length ? '<span>你的答案 <s>' + esc(mineText(q, sel, s)) + '</s></span>' : '') +
        '</div>';
      if (explanation) {
        h += '<details class="qfix"><summary>查看参考解析</summary><p>' + esc(explanation) + '</p>' +
          questionFigures(q, true) + '</details>';
      }
      h += '</div>';
    });
    h += '</div>';
    $('#view-practice').innerHTML = h;
  }

  /* ---------------- 错题本 ---------------- */
  var wrongChapter = -1;

  function wrongIds(chapter) {
    var out = [];
    for (var id in S.rec) {
      var r = S.rec[id];
      if (!D.q[id] || !r || !r.w || r.mastered) continue;
      if (chapter >= 0 && D.q[id].c !== chapter) continue;
      out.push(+id);
    }
    out.sort(function (a, b) {
      var ra = S.rec[a], rb = S.rec[b];
      if ((ra.ok === 0) !== (rb.ok === 0)) return ra.ok === 0 ? -1 : 1;
      return (rb.ts || 0) - (ra.ts || 0);
    });
    return out;
  }

  function renderWrong() {
    var all = wrongIds();
    var counts = WRONG_CHAPTERS.map(function () { return 0; });
    all.forEach(function (id) { counts[D.q[id].c]++; });
    var ids = wrongChapter < 0 ? all : all.filter(function (id) { return D.q[id].c === wrongChapter; });
    var mastered = 0;
    for (var id in S.rec) {
      if (D.q[id] && S.rec[id] && S.rec[id].mastered && (wrongChapter < 0 || D.q[id].c === wrongChapter)) mastered++;
    }
    var redoLabel = wrongChapter < 0 ? '全部重做' : '重做本章错题';
    var h = '<div class="page-head"><div><h1>错题本</h1><p>答对 2 次自动出库，也可手动移出</p></div>' +
      (ids.length ? '<button class="btn primary" data-act="redo-wrong">' + redoLabel + '</button>' : '') + '</div>';

    h += '<div class="chips wrong-filters" role="group" aria-label="按章节筛选错题">';
    [-1].concat(WRONG_CHAPTERS.map(function (_, ci) { return ci; })).forEach(function (ci) {
      var active = ci === wrongChapter;
      var name = ci < 0 ? '全部章节' : WRONG_CHAPTERS[ci].n;
      var count = ci < 0 ? all.length : counts[ci];
      h += '<button class="chip' + (active ? ' on' : '') + '" aria-pressed="' + active +
        '" data-act="filter-wrong" data-ci="' + ci + '">' + esc(name) + ' ' + count + '</button>';
    });
    h += '</div><div class="section-title"><h3>待复习 ' + ids.length + ' 题</h3><span>已掌握 ' + mastered + ' 题</span></div>';

    if (!ids.length) {
      h += wrongChapter < 0
        ? '<div class="empty"><b>还没有错题</b><p>做错的题会自动收进这里，考前重点看</p><button class="btn" data-act="go-home">去刷题</button></div>'
        : '<div class="empty"><b>本章没有待复习错题</b><button class="btn" data-act="filter-wrong" data-ci="-1">查看全部章节</button></div>';
      $('#view-wrong').innerHTML = h;
      return;
    }
    h += '<div class="wrong-list" style="display:grid;gap:10px">';
    ids.forEach(function (qid) {
      var q = D.q[qid];
      var r = S.rec[qid];
      h += '<div class="wrong-item" data-act="open-q" data-qid="' + qid + '">' +
        '<div class="wl">' + stemHtml(q, qid) + '</div>' +
        '<div class="wm"><span class="tag ' + SEC_CLASS[q.s] + '">' + SEC_NAME[q.s] + '</span>' +
        '<span>' + esc(chapterName(q)) + (q.pool === 'offline' ? ' · 全库题库' : ' · 原章节题库') + '</span>' +
        '<span class="err">错 ' + r.w + ' 次</span><span class="okc">对 ' + r.r + ' 次</span>' +
        '<span class="need">' + ((2 - Math.min(2, r.streak || 0)) > 0 ? '再答对 ' + (2 - Math.min(2, r.streak || 0)) + ' 次出库' : '已达标') + '</span>' +
        '<span style="margin-left:auto">正确答案 ' + ansText(q) + '</span>' +
        '<button class="mini" data-act="master-q" data-qid="' + qid + '">移出</button></div></div>';
    });
    h += '</div>';
    $('#view-wrong').innerHTML = h;
  }

  /* ---------------- 模考 ---------------- */
  var examCfg = {
    chs: D.fc.map(function (_, ci) { return ci; }),
    minutes: 30
  };
  var examStarting = false;

  function refreshExamProgress(cloud) {
    // Another tab may have saved answers since this page was opened. Keep the
    // current paper intact and merge only the exam ledger and saved papers.
    var local = readState(profile);
    S.examAttempts = ExamCoverage.merge(S, local, cloud);
    S.examSessions = ExamHistory.merge(S, local, cloud);
  }

  function examPools() {
    var pools = SEC_NAME.map(function () {
      return examCfg.chs.map(function () { return []; });
    });
    FULL_IDS.forEach(function (id) {
      var q = D.q[id];
      var chapterIndex = examCfg.chs.indexOf(q.c);
      if (chapterIndex >= 0) pools[q.s][chapterIndex].push(id);
    });
    return pools;
  }

  function questionLimit(groups) {
    return groups.reduce(function (sum, ids) { return sum + ids.length; }, 0);
  }

  function updateExamSummary() {
    var limits = examPools().map(questionLimit);
    var error = examCfg.chs.length ? Rules.examError(limits) : '至少选择一个章节';
    $('#examSummary').innerHTML = error || ('本次试卷共 <b>80 题 · 100 分</b> · 限时 <b>' + examCfg.minutes + ' 分钟</b><br>先单选、再多选、最后判断；单选和多选选项乱序，判断题固定 A 正确、B 错误。多选全部选对得 2 分，少选、多选、错选均不得分。');
    $('#examSummary').classList.toggle('invalid', Boolean(error));
    $('#startExam').disabled = Boolean(error) || examStarting;
    $('#startExam').textContent = examStarting ? '正在同步进度…' : '开始考试';
  }

  var examHistoryExpanded = false;
  function renderExamCoverage(pools) {
    var attempts = ExamCoverage.counts(S.examAttempts);
    var h = '<section class="exam-coverage" aria-labelledby="examCoverageTitle"><div class="section-title"><h2 id="examCoverageTitle">模考轮次进度</h2><span>当前所选范围</span></div>';
    h += '<p class="exam-history-hint">优先抽未做过的题，各题型分别轮换；本轮剩余不足时，从下一轮补足，同次数内随机。</p><div class="exam-coverage-grid">';
    [1, 2, 0].forEach(function (type) {
      var ids = [].concat.apply([], pools[type]);
      var p = ExamCoverage.progress(ids, attempts);
      h += '<div class="exam-coverage-item" data-exam-type="' + type + '"><b>' + SEC_NAME[type] + '</b><span>第 ' + p.round + ' 轮</span>' +
        '<strong>' + p.done + ' / ' + p.total + '</strong><small>本轮已做</small>' +
        '<progress value="' + p.done + '" max="' + (p.total || 1) + '" aria-label="' + SEC_NAME[type] + '第 ' + p.round + ' 轮进度"></progress>' +
        '<small>覆盖 ' + p.covered + ' 题</small></div>';
    });
    return h + '</div><p class="exam-history-hint exam-coverage-help">实际选过答案才计入，答对、答错都算；同一场修改答案只计一次，抽到未答不计入。轮次独立于章节练习、刷全库和最近 40 场历史，登录后随账号同步。已有详细模考记录会计入，仅有分数的旧记录无法还原题目。</p></section>';
  }

  function renderExamHistory() {
    var papers = Object.keys(S.examSessions).map(function (id) { return { id: id, session: S.examSessions[id] }; });
    var rows = papers.map(function (entry) {
      return { ts: entry.session.started, id: entry.id, session: entry.session };
    });
    S.exams.forEach(function (summary) {
      if (!papers.some(function (entry) { return ExamHistory.coversSummary(entry.session, summary); })) {
        rows.push({ ts: summary.ts, summary: summary });
      }
    });
    rows.sort(function (a, b) { return b.ts - a.ts; });
    rows = rows.slice(0, ExamHistory.MAX);
    var h = '<section class="exam-history" aria-labelledby="examHistoryTitle"><div class="section-title"><h2 id="examHistoryTitle">模考历史</h2><span>' + rows.length + ' 场</span></div>';
    h += '<p class="exam-history-hint">自动保存最近 40 场试卷，可继续考试、查看复盘或单独重刷每场错题。错题重刷进度分别保存。离开页面不会暂停考试计时。</p>';
    if (!rows.length) return h + '<div class="card exam-history-empty">还没有模考记录，开始考试后会自动保存。</div></section>';
    h += '<div class="card exam-history-list">';
    (examHistoryExpanded ? rows : rows.slice(0, 6)).forEach(function (row) {
      var s = row.session;
      var e = row.summary;
      var dateText = examDateText(row.ts);
      var finished = !s || s.finished;
      var expired = s && !s.finished && s.limit && Date.now() >= s.started + s.limit * 1000;
      var status = !s ? '早期成绩' : s.finished ? '已交卷' : expired ? '已到时' : '未完成';
      h += '<article class="exam-history-row"><div class="exam-history-info"><div class="exam-history-top"><b>' + esc(s ? s.title : e.title) + '</b>' +
        '<span class="exam-history-status ' + (finished ? 'done' : '') + '">' + status + '</span></div><time>' + dateText +
        (s ? ' · ' + (s.instant ? '即时判题' : '交卷后判题') : '') + '</time>';
      if (finished) {
        var result = s ? Rules.result(s, D.q) : { score: e.scoring === 'weighted-v1' ? e.score : Math.round(e.right / Math.max(1, e.total) * 100) };
        h += '<p><strong>' + result.score + ' 分</strong> · 答对 ' + (s ? s.rightN || 0 : e.right) + '/' + (s ? s.queue.length : e.total) + ' 题 · 用时 ' + fmtTime(s ? s.usedSec || 0 : e.used || 0) + '</p>';
      } else {
        var answered = s.queue.filter(function (id) { return (s.ans[id] || []).length; }).length;
        h += '<p>已答 ' + answered + '/' + s.queue.length + ' 题 · 续做第 ' + (s.i + 1) + ' 题' + (s.limit ? ' · 限时 ' + Math.round(s.limit / 60) + ' 分钟' : '') + '</p>';
      }
      h += '</div>';
      if (s) h += '<div class="exam-history-actions"><button class="btn ' + (finished ? '' : 'primary') + '" data-act="open-exam" data-exam-id="' + esc(row.id) + '">' +
        (finished ? '查看试卷' : expired ? '查看并交卷' : '继续考试') + '</button>' + examWrongButton(s) + '</div>';
      else h += '<span class="exam-history-legacy">仅保留成绩</span>';
      h += '</article>';
    });
    h += '</div>';
    if (rows.length > 6) h += '<button class="btn ghost exam-history-more" data-act="toggle-exam-history">' +
      (examHistoryExpanded ? '收起历史' : '展开全部 ' + rows.length + ' 场记录') + '</button>';
    return h + '</section>';
  }

  function renderExamSetup() {
    var pools = examPools();
    var limits = pools.map(questionLimit);
    var pool = limits.reduce(function (sum, count) { return sum + count; }, 0);
    var h = '<div class="page-head"><div><h1>模拟考试</h1><p>从离线去重题库抽题 · 单选 → 多选 → 判断</p></div></div>';
    h += '<div class="card setup-card">';

    h += '<div class="field"><label>考试范围<span class="sub">可多选，当前题库 ' + pool + ' 题</span></label><div class="chips" id="chChips">';
    D.fc.forEach(function (c, ci) {
      h += '<button class="chip ' + (examCfg.chs.indexOf(ci) >= 0 ? 'on' : '') + '" data-act="toggle-ch" data-ci="' + ci + '">' + esc(c.n) + ' <span style="color:var(--ink3)">' + c.t + '</span></button>';
    });
    h += '</div></div>';

    h += renderExamCoverage(pools);
    h += '<div class="field"><label>固定试卷结构<span class="sub">共 80 题，满分 100 分</span></label><div class="exam-structure">';
    [1, 2, 0].forEach(function (type) {
      h += '<div><b>' + SEC_NAME[type] + '题 ' + Rules.EXAM_COUNTS[type] + ' 道</b><span>每题 ' + Rules.EXAM_POINTS[type] + ' 分 · 共 ' + Rules.EXAM_COUNTS[type] * Rules.EXAM_POINTS[type] + ' 分</span><small>当前范围可用 ' + limits[type] + ' 题</small></div>';
    });
    h += '</div></div>';

    h += '<div class="field"><label>判题方式</label><div class="chips" role="group" aria-label="模考判题方式">';
    [{ instant: false, label: '交卷后出答案' }, { instant: true, label: '每题做完立即出答案' }].forEach(function (mode) {
      var selected = (S.prefs.examInstant === true) === mode.instant;
      h += '<button class="chip' + (selected ? ' on' : '') + '" data-act="exam-mode" data-value="' + (mode.instant ? 'instant' : 'deferred') +
        '" aria-pressed="' + selected + '">' + mode.label + '</button>';
    });
    h += '</div><p class="special-help">即时模式：单选、判断选择后判题，多选点击“提交本题”后判题；交卷模式：交卷前可修改答案。两种模式均隐藏题目下方知识点提示。</p></div>';
    h += '<div class="field"><label>时长</label><div class="chips">';
    [15, 30, 45, 60].forEach(function (n) {
      h += '<button class="chip ' + (examCfg.minutes === n ? 'on' : '') + '" data-act="set-min" data-n="' + n + '">' + n + ' 分钟</button>';
    });
    h += '</div></div>';

    h += '<div class="exam-summary" id="examSummary" aria-live="polite"></div>';
    h += '<div class="btn-row" style="margin-top:20px"><button class="btn primary" id="startExam" data-act="start-exam">开始考试</button></div>';
    h += '</div>';
    h += renderExamHistory();

    $('#view-exam').innerHTML = h;
    updateExamSummary();
  }

  async function startExam(instant) {
    if (examStarting) return;
    var pools = examPools();
    var error = examCfg.chs.length ? Rules.examError(pools.map(questionLimit)) : '至少选择一个章节';
    if (error) { toast(error); return; }
    var startRoute = currentRoute;
    examStarting = true;
    if ($('#startExam')) updateExamSummary();
    try {
      refreshExamProgress();
      if (window.JG.beforeExam) await window.JG.beforeExam();
      if (currentRoute !== startRoute) return;
      refreshExamProgress();
      pools = examPools();
      error = examCfg.chs.length ? Rules.examError(pools.map(questionLimit)) : '至少选择一个章节';
      if (error) { toast(error); return; }
      var picked = Rules.drawExam(pools, Math.random, ExamCoverage.counts(S.examAttempts));
      newSession({
        queue: picked, exam: true, instant: typeof instant === 'boolean' ? instant : S.prefs.examInstant === true, scoring: 'weighted-v1',
        limit: examCfg.minutes * 60,
        title: '模拟考试 · 80 题 · 100 分'
      });
      go('#/practice');
    } catch (err) {
      toast(err.message || '开考前同步失败，请稍后重试');
    } finally {
      examStarting = false;
      if ($('#startExam')) updateExamSummary();
    }
  }

  /* ---------------- 统计 ---------------- */
  function renderStats() {
    var st = progressStats();
    var h = '<div class="page-head"><div><h1>统计</h1><p>看清哪一章在拖后腿</p></div></div>';

    h += '<div class="stat-grid" style="grid-template-columns:repeat(3,1fr)">';
    h += statCard(st.done + '<em>/' + TOTAL + '</em>', '全库已做题数');
    h += statCard(st.acc + '<em>%</em>', '累计正确率');
    h += statCard(st.wrong + '', '待复习错题');
    h += '</div>';

    // 分章正确率
    var rows = D.c.map(function (c, ci) {
      var cs = chapterStats(ci);
      return { name: c.n, ci: ci, done: cs.done, total: cs.total, acc: cs.acc };
    });
    var active = rows.filter(function (r) { return r.done >= 3 && r.acc < 85; });
    active.sort(function (a, b) { return a.acc - b.acc; });
    var weak = active.slice(0, 3).map(function (r) { return r.ci; });

    h += '<div class="card stat-panel"><div class="section-title" style="margin-bottom:16px"><h3>各章正确率</h3><span>已做 3 题以上才计入薄弱判断</span></div><div class="bars">';
    rows.forEach(function (r) {
      var pct = r.done ? r.acc : 0;
      var color = pct >= 85 ? 'var(--ok)' : pct >= 60 ? 'var(--brand)' : 'var(--bad)';
      if (!r.done) color = '#d7dae2';
      h += '<div class="bar-row ' + (weak.indexOf(r.ci) >= 0 ? 'weak' : '') + '">' +
        '<span class="lbl">' + esc(r.name) + '</span>' +
        '<span class="trk"><i style="width:' + pct + '%;background:' + color + '"></i></span>' +
        '<span class="val">' + (r.done ? pct + '%' : '未做') + ' · ' + r.done + '/' + r.total + '</span></div>';
    });
    h += '</div>';
    if (weak.length) {
      h += '<div class="exam-summary" style="margin-top:18px">薄弱环节：<b>' +
        weak.map(function (ci) { return D.c[ci].n; }).join('、') + '</b>　建议优先刷这几章</div>';
      h += '<div class="btn-row" style="margin-top:14px"><button class="btn primary" data-act="drill-weak">专项刷薄弱章节</button></div>';
    } else if (st.done >= 10) {
      h += '<div class="exam-summary" style="margin-top:18px">已做章节正确率都在 85% 以上，保持这个势头</div>';
    }
    h += '</div>';

    // 打卡
    h += '<div class="card stat-panel"><div class="section-title" style="margin-bottom:14px"><h3>最近 28 天</h3><span>连续打卡 ' + st.streak + ' 天</span></div><div class="cal">';
    var d = new Date();
    var cells = [];
    for (var i = 27; i >= 0; i--) {
      var dd = new Date(d.getTime() - i * 86400000);
      var k = dd.getFullYear() + '-' + pad(dd.getMonth() + 1) + '-' + pad(dd.getDate());
      cells.push({ k: k, on: !!S.checkin[k], today: i === 0 });
    }
    cells.forEach(function (c) {
      h += '<i class="' + (c.on ? 'on' : '') + ' ' + (c.today ? 'today' : '') + '" title="' + c.k + '"></i>';
    });
    h += '</div></div>';

    // 收藏
    var stars = [];
    for (var id in S.rec) if (S.rec[id].star) stars.push(+id);
    h += '<div class="card stat-panel" style="display:flex;align-items:center;gap:12px"><div style="flex:1"><b style="font-size:15px">我的收藏</b><p style="margin:4px 0 0;font-size:12.5px;color:var(--ink3)">' + stars.length + ' 道题被标了星</p></div>' +
      (stars.length ? '<button class="btn" data-act="drill-star">刷收藏题</button>' : '') + '</div>';

    $('#statsContent').innerHTML = h;
  }

  /* ---------------- 简答与笔记 ---------------- */
  function renderWritten() {
    if (document.activeElement && document.activeElement.hasAttribute('data-written-note')) return;
    var h = '<div class="page-head"><div><h1>简答与笔记练习</h1><p>保留题库原分类，共 ' + D.w.length + ' 题</p></div><a class="btn" href="#/home">返回练习</a></div>';
    h += '<div class="written-notice">这 7 题在原题库中标为简答题，未附标准答案。下方另补参考解析与论述要点，可结合教材写复习笔记，不计入客观题正确率和模考。笔记自动保存在本机，登录后同步。</div>';
    D.w.forEach(function (question, index) {
      var note = S.notes && S.notes[question.sourceId];
      h += '<article class="card written-card"><p class="written-chapter">' + esc(D.c[question.c].n) + ' · 原题第 ' + question.sourceIndex + ' 题</p>' +
        '<h2>' + (index + 1) + '. ' + esc(question.q) + '</h2>' +
        '<details class="qfix"><summary>参考解析与论述要点</summary><p>' + esc(explanationOf(question)) + '</p></details>' +
        '<label for="written-' + question.sourceId + '">我的思路与笔记</label><textarea id="written-' + question.sourceId + '" data-written-note="' + question.sourceId + '" maxlength="10000" placeholder="写下概念、论述思路或需要查证的内容">' + esc(note ? note.text : '') + '</textarea>' +
        '<small class="written-save" role="status">' + (note ? '已保存' : '输入后自动保存') + '</small></article>';
    });
    $('#view-written').innerHTML = h;
  }

  /* ---------------- 搜索 ---------------- */
  var searchKW = '';

  function renderSearch() {
    var h = '<div class="page-head"><div><h1>搜题</h1><p>按关键词找题干或选项</p></div></div>';
    h += '<div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>' +
      '<input id="kw" type="search" placeholder="试试「新民主主义」「社会主义改造」「科学发展观」" value="' + esc(searchKW) + '"></div>';
    h += '<div id="hits"></div>';
    $('#view-search').innerHTML = h;
    if (searchKW) runSearch();
    else $('#hits').innerHTML = '<div class="empty"><b>输入关键词开始找题</b><p>支持题干与选项全文匹配，多个词用空格隔开</p></div>';
    var inp = $('#kw');
    inp.focus();
  }

  function runSearch() {
    var box = $('#hits');
    if (!box) return;
    var kws = searchKW.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!kws.length) { box.innerHTML = '<div class="empty"><b>输入关键词开始找题</b></div>'; return; }
    var hits = [];
    D.q.forEach(function (q, i) {
      var hay = (q.q + ' ' + (q.o || []).join(' ')).toLowerCase();
      if (kws.every(function (k) { return hay.indexOf(k) >= 0; })) hits.push(i);
    });
    if (!hits.length) {
      box.innerHTML = '<div class="empty"><b>没有匹配的题目</b><p>换个词试试，或只输入关键词的一部分</p></div>';
      return;
    }
    var h = '<div class="section-title"><h3>找到 ' + hits.length + ' 题</h3>' +
      '<button class="btn ghost" data-act="drill-search" style="font-size:12.5px">用这些题练习</button></div><div style="display:grid;gap:10px">';
    hits.slice(0, 60).forEach(function (qid) {
      var q = D.q[qid];
      h += '<div class="search-hit" data-act="open-q" data-qid="' + qid + '"><div class="sl">' + mark(q.q, kws) + '</div>';
      if (q.o && q.o.length) {
        h += '<ol class="search-hit-options" aria-label="题目选项">';
        q.o.forEach(function (option, index) {
          var matched = kws.some(function (keyword) { return option.toLowerCase().indexOf(keyword) >= 0; });
          h += '<li' + (matched ? ' class="search-option-match"' : '') + '><b>' + letter(index) + '.</b><span>' + mark(option, kws) + '</span></li>';
        });
        h += '</ol>';
      }
      h += '<div class="sm">' + esc(chapterName(q)) + ' · ' + SEC_NAME[q.s] + ' · 第 ' + q.n + ' 题 · ' + (q.pool === 'offline' ? '全库题库' : '原章节题库') + (q.f ? ' · 含图' : '') + '</div></div>';
    });
    h += '</div>';
    box.innerHTML = h;
  }
  function mark(text, kws) {
    var t = esc(text);
    kws.forEach(function (k) {
      var re = new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      t = t.replace(re, function (m) { return '<mark>' + m + '</mark>'; });
    });
    return t.replace(/_{2,}/g, '<u class="blank"></u>');
  }

  /* ---------------- 会议与文献专项 ---------------- */
  function specialLabel(items, id, fallback) {
    var found = items.find(function (item) { return item.id === id; });
    return found ? found.name : fallback;
  }
  function isSpecialSession(session) {
    return session && (Special.isBankKey(session.bank) || session.title === '会议与文献 · 单题');
  }
  function specialTags(entry) {
    return '<div class="special-tags"><span class="special-scope">' + (entry.scope === 'core' ? '核心考点' : '背景引用') + '</span>' +
      entry.categories.map(function (key) { return '<span>' + esc(specialLabel(Special.categories, key, key)) + '</span>'; }).join('') +
      entry.methods.map(function (key) { return '<small>' + esc(specialLabel(Special.methods, key, key)) + '</small>'; }).join('') + '</div>';
  }
  function specialFilterButton(field, value, label, count, active, extraClass) {
    return '<button type="button" class="' + (extraClass || 'chip') + (active ? ' on' : '') + '" data-act="special-filter" data-field="' + field +
      '" data-value="' + value + '" aria-pressed="' + active + '">' + esc(label) + ' <small>' + count + '</small></button>';
  }
  function renderSpecialNotesResults() {
    var notes = SpecialNotes.select(specialNotesFilter, SPECIAL_QUESTION_CONTENT);
    var facts = notes.reduce(function (sum, note) { return sum + note.points.length; }, 0);
    var h = '<div class="section-title special-notes-result-head"><h2>选项考点</h2><span>' + notes.length + ' 项 · ' + facts + ' 条</span></div>';
    if (!notes.length) return h + '<div class="empty"><b>没有匹配的考点</b><p>换个关键词，或切换到全部分类。</p></div>';
    h += '<ol class="card special-fact-list">';
    notes.forEach(function (note) {
      h += '<li data-note-id="' + note.id + '"><p><b>' + esc(note.title) + '：</b>';
      if (note.points.length === 1) {
        h += esc(note.points[0].text) + '。</p>';
      } else {
        h += '</p><div class="special-fact-points">';
        note.points.forEach(function (point, index) {
          var number = index < 20 ? String.fromCharCode(0x2460 + index) : '(' + (index + 1) + ')';
          h += '<p data-fact-source="' + point.sources[0][0] + '"><span class="special-fact-number">' + number + '</span><span>' + esc(point.text) + '。</span></p>';
        });
        h += '</div>';
      }
      h += '</li>';
    });
    return h + '</ol>';
  }
  function renderSpecialNotes() {
    var h = '<div class="special-notice">以名称为正确选项的考点为主，补充会议易混判断题的正确结论。同一名称按不同题目分条编号，搜索命中后显示该名称的全部考点。</div>';
    h += '<section class="card special-notes-filters"><div class="chips" role="group" aria-label="选项考点分类">';
    [{ id: 'all', name: '全部分类' }].concat(Special.categories).forEach(function (category) {
      var active = specialNotesFilter.category === category.id;
      var count = SpecialNotes.select({ category: category.id }, SPECIAL_QUESTION_CONTENT).length;
      h += '<button class="chip' + (active ? ' on' : '') + '" data-act="notes-category" data-value="' + category.id + '" aria-pressed="' + active + '">' + esc(category.name) + ' <small>' + count + ' 项</small></button>';
    });
    h += '</div><label class="special-notes-search" for="notesKeyword">搜索名称或考点</label><input id="notesKeyword" class="special-notes-input" type="search" value="' + esc(specialNotesFilter.keyword) + '" placeholder="试试：七大、初级阶段、星星之火"></section>';
    return h + '<div id="specialNotesResults">' + renderSpecialNotesResults() + '</div>';
  }
  function renderSpecial() {
    var entries = Special.select(SPECIAL_ENTRIES, specialFilter);
    var key = Special.bankKey(specialFilter);
    var saved = S.banks[key];
    var same = saved && saved.queue.length === entries.length && entries.every(function (entry) { return saved.queue.indexOf(entry.qid) >= 0; });
    var done = entries.filter(function (entry) { return S.rec[entry.qid] && S.rec[entry.qid].a; }).length;
    var h = '<div class="page-head"><div><h1>重要会议与文献专项</h1><p>' + D.special.core + ' 道核心考点 · ' + D.special.background + ' 道背景引用 · 全部 ' + D.special.total + ' 题已去重</p></div></div>';
    h += '<div class="special-view-switch" role="group" aria-label="专项内容"><button class="btn' + (specialView === 'practice' ? ' primary' : '') + '" data-act="special-view" data-value="practice" aria-pressed="' + (specialView === 'practice') + '">专项刷题</button>' +
      '<button class="btn' + (specialView === 'notes' ? ' primary' : '') + '" data-act="special-view" data-value="notes" aria-pressed="' + (specialView === 'notes') + '">选项考点 <small>' + SpecialNotes.entries.length + ' 项</small></button></div>';
    h += '<p><a class="btn" href="#/confusing">易混题专项</a></p>';
    if (specialView === 'notes') { $('#view-special').innerHTML = h + renderSpecialNotes(); return; }
    h += '<div class="special-notice">先练“哪次会议、哪篇著作”及其主要内容，再用背景引用题巩固理论。同一道题可以属于多类，刷全部时只出现一次。</div>';
    h += '<section class="card special-panel"><div class="field"><label>题目范围</label><div class="chips" role="group" aria-label="题目范围">';
    Special.scopes.forEach(function (scope) {
      var count = Special.select(SPECIAL_ENTRIES, { scope: scope.id, category: specialFilter.category, method: specialFilter.method }).length;
      h += specialFilterButton('scope', scope.id, scope.name, count, scope.id === specialFilter.scope);
    });
    h += '</div><p class="special-help">核心考点直接考会议、文献及其内容；背景引用题主要考相关理论。</p></div>';
    h += '<div class="field"><label>内容分类</label><div class="chips special-all-category">' +
      specialFilterButton('category', 'all', '全部类别', Special.select(SPECIAL_ENTRIES, { scope: specialFilter.scope, method: specialFilter.method }).length, specialFilter.category === 'all') + '</div>';
    h += '<div class="special-category-grid" role="group" aria-label="内容分类">';
    Special.categories.forEach(function (category, index) {
      var count = Special.select(SPECIAL_ENTRIES, { scope: specialFilter.scope, category: category.id, method: specialFilter.method }).length;
      h += '<button type="button" class="special-category' + (specialFilter.category === category.id ? ' on' : '') + '" data-act="special-filter" data-field="category" data-value="' + category.id +
        '" aria-pressed="' + (specialFilter.category === category.id) + '"><span class="special-category-number">0' + (index + 1) + '</span><b>' + esc(category.name) + '</b><small>' + esc(category.hint) + '</small><span class="special-category-count">' + count + ' 题</span></button>';
    });
    h += '</div></div><div class="field"><label>考法筛选</label><div class="chips" role="group" aria-label="考法筛选">' +
      specialFilterButton('method', 'all', '全部考法', Special.select(SPECIAL_ENTRIES, { scope: specialFilter.scope, category: specialFilter.category }).length, specialFilter.method === 'all');
    Special.methods.forEach(function (method) {
      var count = Special.select(SPECIAL_ENTRIES, { scope: specialFilter.scope, category: specialFilter.category, method: method.id }).length;
      h += specialFilterButton('method', method.id, method.name, count, method.id === specialFilter.method);
    });
    h += '</div></div><div class="special-start"><div><b>本次筛选 ' + entries.length + ' 题</b><p>已练 ' + done + ' / ' + entries.length + ' 题' + (same && !saved.finished ? ' · 续做第 ' + (saved.i + 1) + ' 题' : '') + '</p></div>' +
      '<button class="btn primary" data-act="special-start"' + (entries.length ? '' : ' disabled') + '>' + (same ? (saved.finished ? '再刷一轮' : '继续练习') : '开始练习') + '</button></div></section>';
    if (entries.length) {
      h += '<details class="special-preview"><summary>查看本次题目（' + entries.length + ' 题）</summary><div class="special-question-list">';
      entries.forEach(function (entry, index) {
        var q = D.q[entry.qid];
        h += '<article class="card special-question"><div class="special-question-head"><b>' + (index + 1) + ' · ' + SEC_NAME[q.s] + '</b><button class="btn ghost" data-act="special-open" data-qid="' + entry.qid + '">练习此题</button></div><p>' + esc(q.q) + '</p>' + specialTags(entry) + '</article>';
      });
      h += '</div></details>';
    } else h += '<div class="empty"><b>当前组合没有题目</b><p>可以切换类别、考法或题目范围。</p></div>';
    $('#view-special').innerHTML = h;
  }
  function renderConfusing() {
    var group = CONFUSING_GROUPS.find(function (item) { return item.id === confusingGroup; }) || CONFUSING_GROUPS[0];
    confusingGroup = group.id;
    var saved = S.banks[Confusing.bankKey(group.id)];
    var same = saved && saved.queue.length === group.qids.length && group.qids.every(function (id) { return saved.queue.includes(id); });
    var answered = same ? group.qids.filter(function (id) { return (saved.ans[id] || []).length; }).length : 0;
    var h = '<div class="page-head"><div><h1>易混题专项</h1><p>相近选项一起记，相似问法放在一起练</p></div><a class="btn ghost" href="#/special">会议与文献专项</a></div>';
    h += '<section class="card confusing-selector"><label for="confusingGroup">选择题组</label><select id="confusingGroup">';
    CONFUSING_GROUPS.forEach(function (item, index) {
      h += '<option value="' + item.id + '"' + (item.id === group.id ? ' selected' : '') + '>' +
        (index + 1) + '. ' + esc(item.title) + '（' + item.qids.length + ' 题）</option>';
    });
    h += '</select><p>共 ' + CONFUSING_GROUPS.length + ' 组，每组分别保存练习进度。原题、答案和解析沿用现有题库。</p></section>';
    h += '<section class="card confusing-content"><div class="confusing-group-head"><h2>' + esc(group.title) + '</h2><p>' + esc(group.description) + '</p></div>';
    h += '<div class="confusing-actions"><div><b>本组 ' + group.qids.length + ' 题</b><p>已答 ' + answered + ' / ' + group.qids.length + ' 题' +
      (same ? saved.finished ? ' · 上一轮已完成' : ' · 续做第 ' + (saved.i + 1) + ' 题' : '') + '</p></div>' +
      '<button class="btn primary" data-act="confusing-start" data-group-id="' + group.id + '">' +
      (same ? saved.finished ? '再刷一轮' : '继续本组练习' : '开始本组练习') + '</button></div>';
    h += '<h3>易混对照</h3><table class="confusing-summary-table"><thead><tr><th scope="col">考点</th><th scope="col">对应内容</th></tr></thead><tbody>';
    group.points.forEach(function (point) {
      h += '<tr><th scope="row">' + esc(point.label) + '</th><td>' + esc(point.text) + '</td></tr>';
    });
    h += '</tbody></table></section><details class="confusing-preview"><summary>查看本组题目（' + group.qids.length + ' 题）</summary><ol class="card confusing-question-list">';
    group.qids.forEach(function (id) {
      var question = D.q[id];
      h += '<li><span>' + SEC_NAME[question.s] + '</span><p>' + esc(question.q) + '</p></li>';
    });
    h += '</ol></details>';
    $('#view-confusing').innerHTML = h;
  }
  function startConfusing(id) {
    var group = CONFUSING_GROUPS.find(function (item) { return item.id === id; });
    if (!group) return;
    confusingGroup = id;
    startPractice(group.qids.slice(), '易混专项 · ' + group.title, Confusing.bankKey(id));
  }
  function startSpecial() {
    var entries = Special.select(SPECIAL_ENTRIES, specialFilter);
    if (!entries.length) return;
    var ids = entries.map(function (entry) { return entry.qid; });
    var key = Special.bankKey(specialFilter);
    var title = '会议与文献 · ' + specialLabel(Special.categories, specialFilter.category, '全部类别') + ' · ' +
      specialLabel(Special.methods, specialFilter.method, '全部考法') + ' · ' + specialLabel(Special.scopes, specialFilter.scope, '核心考点');
    if (S.banks[key] && S.banks[key].finished) {
      newSession({ queue: S.prefs.shuffle ? shuffle(ids) : ids, bank: key, title: title, instant: S.prefs.instant });
      go('#/practice');
    } else startPractice(ids, title, key);
  }

  /* ---------------- 事件 ---------------- */
  var actions = {
    'exit': function () {
      closeSheet();
      var special = isSpecialSession(S.sess);
      if (special) specialFilter = Special.filterFromBank(S.sess.bank) || specialFilter;
      var confusing = Confusing.fromBank(S.sess && S.sess.bank);
      if (confusing) confusingGroup = confusing.id;
      go(S.sess && (S.sess.exam || isExamWrongSession(S.sess)) ? '#/exam' : confusing ? '#/confusing' : special ? '#/special' : '#/home');
    },
    'prev': function () { gotoQ(S.sess.i - 1); },
    'next': function () { gotoQ(S.sess.i + 1); },
    'sheet': openSheet,
    'close-sheet': closeSheet,
    'star': function () {
      var s = S.sess, qid = s.queue[s.i];
      var r = rec(qid);
      r.star = r.star ? 0 : 1;
      r.starAt = Math.max(Date.now(), (r.starAt || 0) + 1);
      save();
      renderPractice();
      toast(r.star ? '已加入收藏' : '已取消收藏');
    },
    'submit-multi': function () {
      var s = S.sess;
      commit(s.queue[s.i]);
    },
    'finish': function () {
      var s = S.sess;
      var un = s.queue.filter(function (qid) {
        return !(s.ans[qid] || []).length || (s.instant && !hasJudged(s, qid));
      }).length;
      if (un && !confirm('还有 ' + un + ' 题没作答，确定交卷？')) return;
      finishSession(false);
    },
    'again': function () {
      var s = S.sess;
      if (s.exam) { startExam(s.instant === true); return; }
      var ids = s.queue.slice();
      var title = s.title;
      newSession({ queue: ids, title: title, bank: s.bank, exam: s.exam, instant: s.instant, limit: s.limit });
      renderPractice();
    },
    'go-wrong': function () { go('#/wrong'); },
    'go-home': function () { go('#/home'); },
    'zoom': function (el) {
      var img = el.querySelector('img') || el;
      var lb = $('#lightbox');
      lb.querySelector('img').src = img.src;
      lb.classList.add('on');
    },
    'resume': function () {
      var s = S.sess;
      if (!s) { actions['start-all'](); return; }
      if (s.finished) {
        if (s.exam) { startExam(s.instant === true); return; }
        // 上次已交卷，重新开一轮同样的题，而不是停在成绩页
        newSession({ queue: s.queue.slice(), title: s.title, bank: s.bank, exam: s.exam, instant: s.exam ? false : S.prefs.instant, limit: s.limit });
      }
      go('#/practice');
    },
    'toggle-shuffle': function () {
      S.prefs.shuffle = !S.prefs.shuffle;
      save();
      renderHome();
      toast(S.prefs.shuffle ? '已开启乱序出题' : '已关闭乱序出题');
    },
    'start-all': function () {
      startPractice(FULL_IDS.filter(function (id) { return !(S.rec[id] && S.rec[id].a); }).concat(
        FULL_IDS.filter(function (id) { return !!(S.rec[id] && S.rec[id].a); })
      ), '全部题目 · 离线去重题库');
    },
    'shuffle-all': function () { startPractice(allIds(), '乱序 · 全库 · 离线去重题库'); },
    'sec': function (el) {
      var sec = +el.getAttribute('data-sec');
      startPractice(idsOf(function (q, id) { return id < CHAPTER_TOTAL && q.s === sec; }), SEC_NAME[sec] + '专项');
    },
    'chap': function (el) {
      var ci = +el.getAttribute('data-ci');
      startPractice(idsOf(function (q, id) { return id < CHAPTER_TOTAL && q.c === ci; }), D.c[ci].n + ' · 全章');
    },
    'open-q': function (el) {
      var qid = +el.getAttribute('data-qid');
      var q = D.q[qid];
      startPractice([qid], chapterName(q) + ' · 单题');
    },
    'redo-wrong': function () {
      var title = wrongChapter < 0 ? '错题重做' : WRONG_CHAPTERS[wrongChapter].n + ' · 错题重做';
      startPractice(wrongIds(wrongChapter), title);
    },
    'filter-wrong': function (el) {
      wrongChapter = +el.getAttribute('data-ci');
      renderWrong();
      $('.wrong-filters [aria-pressed="true"]').focus();
    },
    'master-q': function (el) {
      var qid = +el.getAttribute('data-qid');
      var r = rec(qid);
      r.mastered = 1;
      r.masteredAt = Math.max(Date.now(), (r.masteredAt || 0) + 1);
      save();
      renderWrong();
      paintBadge();
      toast('已移出错题本');
    },
    'drill-weak': function () {
      var rows = D.c.map(function (c, ci) {
        var cs = chapterStats(ci);
        return { ci: ci, acc: cs.acc, done: cs.done };
      }).filter(function (r) { return r.done >= 3; });
      rows = rows.filter(function (r) { return r.acc < 85; });
      rows.sort(function (a, b) { return a.acc - b.acc; });
      if (!rows.length) { toast('暂时没有明显薄弱的章节'); return; }
      var set = rows.slice(0, 3).map(function (r) { return r.ci; });
      startPractice(idsOf(function (q, id) { return id < CHAPTER_TOTAL && set.indexOf(q.c) >= 0; }), '薄弱章节专项');
    },
    'drill-star': function () {
      var ids = [];
      for (var id in S.rec) if (S.rec[id].star) ids.push(+id);
      startPractice(ids, '收藏题');
    },
    'drill-search': function () {
      var kws = searchKW.trim().toLowerCase().split(/\s+/).filter(Boolean);
      var ids = idsOf(function (q) {
        var hay = (q.q + ' ' + (q.o || []).join(' ')).toLowerCase();
        return kws.every(function (k) { return hay.indexOf(k) >= 0; });
      });
      startPractice(ids, '搜题练习');
    },
    'special-filter': function (el) {
      var field = el.getAttribute('data-field'), value = el.getAttribute('data-value');
      if (['scope', 'category', 'method'].indexOf(field) < 0) return;
      var next = Object.assign({}, specialFilter);
      next[field] = value;
      if (!Special.isBankKey(Special.bankKey(next))) return;
      specialFilter = next;
      renderSpecial();
    },
    'special-start': startSpecial,
    'special-view': function (el) {
      var view = el.getAttribute('data-value');
      if (view !== 'practice' && view !== 'notes') return;
      specialView = view;
      renderSpecial();
    },
    'notes-category': function (el) {
      var category = el.getAttribute('data-value');
      if (category !== 'all' && !Special.categories.some(function (item) { return item.id === category; })) return;
      specialNotesFilter.category = category;
      renderSpecial();
    },
    'special-open': function (el) {
      var id = Number(el.getAttribute('data-qid'));
      if (!SPECIAL_BY_ID[id]) return;
      newSession({ queue: [id], title: '会议与文献 · 单题', instant: S.prefs.instant });
      go('#/practice');
    },
    'toggle-ch': function (el) {
      var ci = +el.getAttribute('data-ci');
      var p = examCfg.chs.indexOf(ci);
      if (p >= 0) examCfg.chs.splice(p, 1); else examCfg.chs.push(ci);
      renderExamSetup();
    },
    'set-min': function (el) { examCfg.minutes = +el.getAttribute('data-n'); renderExamSetup(); },
    'exam-mode': function (el) {
      var value = el.getAttribute('data-value');
      if (value !== 'instant' && value !== 'deferred') return;
      S.prefs.examInstant = value === 'instant';
      save();
      renderExamSetup();
    },
    'review-filter': function (el) {
      var filter = el.getAttribute('data-value');
      if (!S.sess || !S.sess.exam || !S.sess.finished || ['all', 'wrong', 'blank'].indexOf(filter) < 0) return;
      reviewFilter = filter;
      renderResult();
    },
    'toggle-exam-history': function () { examHistoryExpanded = !examHistoryExpanded; renderExamSetup(); },
    'redo-exam-wrong': function (el) { startExamWrong(el.getAttribute('data-exam-id')); },
    'confusing-start': function (el) { startConfusing(el.getAttribute('data-group-id')); },
    'open-exam': function (el) {
      var paper = S.examSessions[el.getAttribute('data-exam-id')];
      if (!validSession(paper)) { toast('这份试卷暂时无法打开'); return; }
      openSession(paper);
      go('#/practice');
      if (!S.sess.finished && S.sess.limit && Date.now() >= S.sess.started + S.sess.limit * 1000) finishSession(true);
    },
    'start-exam': startExam
  };

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (el) {
      var act = el.getAttribute('data-act');
      if (act === 'zoom') { actions.zoom(el); return; }
      if (actions[act]) { ev.preventDefault(); actions[act](el, ev); return; }
    }
    var opt = ev.target.closest ? ev.target.closest('.opt') : null;
    if (opt && opt.getAttribute('data-opt') !== null && !opt.classList.contains('locked')) {
      pickOption(+opt.getAttribute('data-opt'));
      return;
    }
    var jump = ev.target.closest ? ev.target.closest('[data-jump]') : null;
    if (jump) {
      closeSheet();
      gotoQ(+jump.getAttribute('data-jump'));
    }
  });

  // 答题卡遮罩点击关闭
  document.addEventListener('click', function (ev) {
    if (ev.target.id === 'sheetWrap') closeSheet();
    if (ev.target.id === 'lightbox') ev.target.classList.remove('on');
  });

  document.addEventListener('input', function (ev) {
    if (ev.target.id === 'notesKeyword') {
      specialNotesFilter.keyword = ev.target.value;
      $('#specialNotesResults').innerHTML = renderSpecialNotesResults();
      return;
    }
    if (ev.target.hasAttribute('data-written-note')) {
      var key = ev.target.getAttribute('data-written-note');
      if (!S.notes) S.notes = {};
      S.notes[key] = { text: ev.target.value, ts: Math.max(Date.now(), ((S.notes[key] || {}).ts || 0) + 1) };
      save();
      ev.target.nextElementSibling.textContent = '已保存到本机，登录后自动同步';
    } else if (ev.target.id === 'kw') {
      searchKW = ev.target.value;
      runSearch();
    }
  });

  document.addEventListener('change', function (ev) {
    if (ev.target.id !== 'confusingGroup' || !Confusing.groupById(ev.target.value)) return;
    confusingGroup = ev.target.value;
    go('#/confusing/' + confusingGroup);
    $('#confusingGroup').focus();
  });

  // 即时判题开关
  var modeSwitch = $('#modeSwitch');
  modeSwitch.checked = S.prefs.instant !== false;
  modeSwitch.addEventListener('change', function () {
    S.prefs.instant = modeSwitch.checked;
    save();
    toast(modeSwitch.checked ? '已开启即时判题' : '已切换为交卷统一判分（下一次练习生效）');
  });

  // 键盘
  document.addEventListener('keydown', function (ev) {
    if ($('#accountDialog').open) return;
    var tag = (ev.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (currentRoute !== 'practice' || !S.sess || S.sess.finished) return;
    var s = S.sess;
    var q = D.q[s.queue[s.i]];

    if (/^[1-6]$/.test(ev.key)) {
      var idx = +ev.key - 1;
      if (idx < q.o.length && !hasJudged(s, s.queue[s.i])) { ev.preventDefault(); pickOption(Rules.optionOrder(q, s)[idx]); }
      return;
    }
    if (ev.key === 'Enter') {
      ev.preventDefault();
      if (q.s === 2 && !hasJudged(s, s.queue[s.i]) && s.instant) { if ((s.ans[s.queue[s.i]] || []).length) commit(s.queue[s.i]); }
      else if (s.i < s.queue.length - 1) gotoQ(s.i + 1);
      return;
    }
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); gotoQ(s.i - 1); }
    if (ev.key === 'ArrowRight') { ev.preventDefault(); gotoQ(s.i + 1); }
    if (ev.key.toLowerCase() === 'f') { actions.star(); }
    if (ev.key.toLowerCase() === 'a') { openSheet(); }
  });

  // 导航徽标
  function paintBadge() {
    var el = $('#navWrong');
    var n = wrongIds().length;
    el.textContent = n > 99 ? '99+' : n;
    el.classList.toggle('has', n > 0);
  }

  window.addEventListener('hashchange', function () {
    if (skipHashRoute) { skipHashRoute = false; paintBadge(); return; }
    route();
    paintBadge();
  });

  function updateFromSync() {
    savedSession = JSON.stringify(S.sess);
    persist();
    modeSwitch.checked = S.prefs.instant !== false;
    route(true);
    paintBadge();
  }

  window.JG = {
    onSave: null,
    beforeExam: null,
    refreshExamProgress: refreshExamProgress,
    exportState: function () { return S; },
    importState: function (data) {
      if (!data || JSON.stringify(data) === JSON.stringify(S)) return;
      restoreSessions(data, S);
      S = data;
      updateFromSync();
    },
    useAccount: function (username, cloud) {
      var next = username.toLowerCase();
      if (next === profile) return;
      var state = readState(next);
      if (!state && !profile) {
        var hasGuestProgress = S.sess || Object.keys(S.banks).length || Object.keys(S.examSessions).length || Object.keys(S.examAttempts).length || Object.keys(S.rec).length || Object.keys(S.notes || {}).length || S.exams.length
          || Object.keys(S.checkin).length || S.prefs.instant === false || S.prefs.shuffle || S.prefs.examInstant;
        if (hasGuestProgress) state = S;
      }
      profile = next;
      try { localStorage.setItem('mg_profile', profile); } catch (e) {}
      S = state || defaultStore();
      if (!state && cloud) window.JG.importState(cloud);
      updateFromSync();
    },
    toast: toast
  };

  // 启动
  route();
  paintBadge();
  setInterval(paintBadge, 5000);

})();
