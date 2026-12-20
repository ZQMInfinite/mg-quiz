(function () {
  'use strict';

  const root = document.getElementById('view-knowledge');
  const names = window.QB.c.map(chapter => chapter.n);
  const draftPrefix = 'mg_knowledge_draft_v1:';
  let selected = 0;
  let chapters = [];
  let editor = null;
  let conflict = null;
  let busy = false;
  let loading = false;
  let loadedAt = 0;
  let historyId = 0;
  let historyRows = [];
  let historyMore = false;
  let historyVersion = null;
  let historyOpen = false;
  let initialized = false;
  let storageFailed = false;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function date(value) {
    return new Date(value).toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    });
  }

  function formatted(content) {
    // 仅识别标题、列表和粗体，所有用户文字先转义，不执行 HTML。
    return content.split('\n').map(line => {
      const text = esc(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      if (/^#{1,4} /.test(line)) return '<h3>' + text.replace(/^#{1,4} /, '') + '</h3>';
      if (/^[-*] /.test(line)) return '<p class="kb-bullet">• ' + text.slice(2) + '</p>';
      return line.trim() ? '<p>' + text + '</p>' : '<div class="kb-space"></div>';
    }).join('');
  }

  async function request(path, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch('/api/knowledge' + path, {
        ...options, signal: controller.signal, cache: 'no-store'
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('知识库服务正在启动，请稍后重试');
      }
      const data = await response.json();
      if (!response.ok) {
        const error = new Error(data.error || '请求失败，请稍后重试');
        error.latest = data.latest;
        throw error;
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError' || error instanceof TypeError) {
        throw new Error('暂时无法连接知识库，若正在编辑，草稿会继续保留');
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  function message(text, isError = false) {
    const element = root.querySelector('#kbMessage');
    element.textContent = text;
    element.classList.toggle('kb-error', isError);
  }

  function current() { return chapters.find(chapter => chapter.chapter_id === selected); }

  function renderChapters() {
    const query = root.querySelector('#kbSearch').value.trim().toLowerCase();
    const nav = root.querySelector('#kbChapters');
    nav.innerHTML = names.map((name, id) => {
      const chapter = chapters.find(item => item.chapter_id === id);
      if (query && !(name + '\n' + (chapter?.content || '')).toLowerCase().includes(query)) return '';
      return '<button type="button" class="kb-chapter' + (selected === id ? ' on' : '') +
        '" data-kb-chapter="' + id + '" aria-current="' + (selected === id ? 'page' : 'false') + '">' +
        '<span class="kb-chapter-number">' + String(id + 1).padStart(2, '0') + '</span><span>' +
        esc(name) + '</span>' + (read(draftPrefix + id) ? '<span class="kb-draft-dot" title="有本地草稿" aria-label="有本地草稿"></span>' : '') + '</button>';
    }).join('') || '<p class="kb-muted">没有匹配的章节</p>';
    root.querySelector('#kbChapterCount').textContent = query ? '搜索章节和正文' : '全部 ' + names.length + ' 个章节';
  }

  function renderArticle() {
    const article = root.querySelector('#kbArticle');
    const chapter = current();
    historyOpen = false;
    historyId++;
    historyVersion = null;
    if (!chapter) {
      article.innerHTML = '<div class="empty"><b>' + (loading ? '正在读取知识库…' : '暂未读到章节内容') +
        '</b><p>联网后可查看和编辑共享笔记</p><button type="button" class="btn" data-kb="refresh">重新加载</button></div>';
      return;
    }
    article.innerHTML = '<div class="kb-article-head"><div><span class="kb-eyebrow">第 ' + (selected + 1) +
      ' 章</span><h2>' + esc(chapter.title) + '</h2></div><div class="kb-actions">' +
      '<button class="btn ghost" type="button" data-kb="history">历史版本</button>' +
      '<button class="btn primary" type="button" data-kb="edit">编辑本章</button></div></div>' +
      '<p class="kb-meta">版本 ' + chapter.revision + ' · ' + esc(chapter.author_name) + ' · ' +
      esc(date(chapter.updated_at)) + '（北京时间）</p>' +
      (read(draftPrefix + selected) ? '<div class="kb-draft-note">本设备有未发布的草稿。<button type="button" data-kb="edit">继续编辑</button></div>' : '') +
      '<div id="kbBody" class="kb-body">' + formatted(chapter.content) + '</div>' +
      '<div id="kbHistory" class="kb-history" hidden></div>';
  }

  async function load() {
    if (loading) return;
    loading = true;
    if (!chapters.length) renderArticle();
    message('正在获取最新内容…');
    try {
      const data = await request('');
      chapters = data.chapters;
      loadedAt = Date.now();
      renderChapters();
      if (!editor && !historyOpen) renderArticle();
      message(editor ? '正在编辑，保存后所有人都能看到' : '内容已更新 · 未登录也可以编辑');
    } catch (error) {
      message(error.message, true);
      loading = false;
      if (!chapters.length) renderArticle();
    } finally {
      loading = false;
    }
  }

  function persistDraft() {
    if (!editor) return;
    try {
      localStorage.setItem(draftPrefix + editor.chapterId, JSON.stringify(editor));
      storageFailed = false;
    } catch { storageFailed = true; }
  }

  function clearDraft() {
    try { localStorage.removeItem(draftPrefix + selected); } catch {}
  }

  function syncEditorStatus() {
    const element = root.querySelector('#kbDraftStatus');
    element.textContent = editor.content.length + ' / 50000 字符 · ' +
      (storageFailed ? '本设备无法保存草稿，请先复制内容备份' : '草稿保存在本设备，点击保存后公开');
    root.querySelector('[data-kb="save"]').disabled = busy || !editor.content.trim() || editor.content.trim().length > 50_000;
  }

  function beginEdit() {
    const chapter = current();
    if (!chapter) return;
    const draft = read(draftPrefix + selected);
    editor = draft && draft.chapterId === selected && typeof draft.content === 'string' && Number.isInteger(draft.revision)
      ? draft : { chapterId: selected, revision: chapter.revision, content: chapter.content, original: chapter.content };
    historyOpen = false;
    historyId++;
    conflict = null;
    root.querySelector('#kbArticle').innerHTML = '<div class="kb-article-head"><div><span class="kb-eyebrow">共同编辑</span><h2>' +
      esc(chapter.title) + '</h2></div><span class="kb-edit-badge">基于版本 ' + editor.revision + '</span></div>' +
      '<p class="kb-edit-hint" id="kbEditorHelp">用 ## 开头写小标题，用 - 开头写列表，用 **文字** 加粗。保存后会公开给所有人。</p>' +
      '<label class="kb-editor-label" for="kbEditor">章节内容</label>' +
      '<textarea id="kbEditor" class="kb-editor" aria-describedby="kbEditorHelp kbDraftStatus" spellcheck="false"></textarea>' +
      '<p class="kb-muted" id="kbDraftStatus" role="status"></p>' +
      '<div class="kb-conflict" id="kbConflict" hidden></div>' +
      '<div id="kbPreview" class="kb-body kb-preview" hidden></div>' +
      '<div class="kb-editor-actions"><button class="btn ghost" type="button" data-kb="cancel">返回阅读</button>' +
      '<button class="btn ghost" type="button" data-kb="discard">丢弃草稿</button>' +
      '<div class="kb-actions"><button class="btn" type="button" data-kb="preview">预览</button>' +
      '<button class="btn primary" type="button" data-kb="save">保存并公开</button></div></div>';
    root.querySelector('#kbEditor').value = editor.content;
    syncEditorStatus();
    message(draft ? '已恢复本设备草稿，保存时会检查是否有更新的版本' : '正在编辑，保存后所有人都能看到');
    renderChapters();
    root.querySelector('#kbEditor').focus();
  }

  function leaveEdit() {
    if (!editor) return;
    if (editor.content !== editor.original) persistDraft();
    editor = null;
    conflict = null;
  }

  function showConflict(latest) {
    conflict = latest;
    const panel = root.querySelector('#kbConflict');
    panel.hidden = false;
    panel.innerHTML = '<h3>本章有新修改，你的草稿已保留</h3><p>最新版本 ' + latest.revision + '，由 ' +
      esc(latest.author_name) + ' 于 ' + esc(date(latest.updated_at)) + ' 更新。请对照后合并到上方编辑框。</p>' +
      '<details open><summary>查看最新公开内容</summary><div class="kb-body">' + formatted(latest.content) + '</div></details>' +
      '<div class="kb-actions"><button type="button" class="btn" data-kb="use-latest">载入最新内容</button>' +
      '<button type="button" class="btn" data-kb="merge">已合并，继续保存</button></div>';
    panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function save() {
    if (busy || !editor) return;
    if (conflict) {
      message('请先对照下方最新内容，并点击“已合并，继续保存”', true);
      return;
    }
    busy = true;
    persistDraft();
    const text = root.querySelector('#kbEditor');
    text.disabled = true;
    root.querySelector('[data-kb="save"]').textContent = '正在保存…';
    syncEditorStatus();
    message('正在保存共享笔记…');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const account = read('mg_account');
      if (account?.token) headers.Authorization = 'Bearer ' + account.token;
      const data = await request('/' + selected, {
        method: 'PUT', headers, body: JSON.stringify({ content: editor.content, revision: editor.revision })
      });
      chapters = chapters.map(chapter => chapter.chapter_id === selected ? data.chapter : chapter);
      clearDraft();
      editor = null;
      renderChapters();
      renderArticle();
      message('保存成功 · 所有人都可以看到最新内容');
      window.JG.toast('知识库已保存');
    } catch (error) {
      message(error.message, true);
      if (error.latest) showConflict(error.latest);
    } finally {
      busy = false;
      if (editor) {
        text.disabled = false;
        root.querySelector('[data-kb="save"]').textContent = '保存并公开';
        syncEditorStatus();
      }
    }
  }

  function renderHistory() {
    const panel = root.querySelector('#kbHistory');
    panel.hidden = false;
    panel.innerHTML = '<h3>历史版本</h3><p class="kb-muted">点击版本查看内容，可将旧内容载入编辑器并另存为新版本。</p>' +
      '<div class="kb-history-list">' + historyRows.map(row => '<button type="button" class="kb-history-row" data-kb-version="' +
        row.revision + '"><strong>版本 ' + row.revision + '</strong><span>' + esc(row.author_name) +
        '</span><time>' + esc(date(row.updated_at)) + '</time></button>').join('') + '</div>' +
      (historyMore ? '<button type="button" class="btn" data-kb="history-more">更早版本</button>' : '') +
      '<div id="kbVersion"></div>';
  }

  async function loadHistory(more = false) {
    historyOpen = true;
    const id = ++historyId;
    const chapterId = selected;
    message('正在读取历史版本…');
    try {
      const before = more && historyRows.length ? '?before=' + historyRows[historyRows.length - 1].revision : '';
      const data = await request('/' + chapterId + '/history' + before);
      if (id !== historyId || editor || chapterId !== selected) return;
      historyRows = more ? historyRows.concat(data.history) : data.history;
      historyMore = data.hasMore;
      historyVersion = null;
      renderHistory();
      message('历史版本已加载');
    } catch (error) { if (id === historyId) message(error.message, true); }
  }

  async function viewVersion(revision) {
    const id = ++historyId;
    const chapterId = selected;
    try {
      const data = await request('/' + chapterId + '/history/' + revision);
      if (id !== historyId || editor || chapterId !== selected) return;
      historyVersion = data.version;
      const panel = root.querySelector('#kbVersion');
      panel.innerHTML = '<div class="kb-version-head"><h3>版本 ' + revision + '</h3>' +
        '<button class="btn" type="button" data-kb="restore">用此版本编辑</button></div>' +
        '<div class="kb-body">' + formatted(data.version.content) + '</div>';
      panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (error) { if (id === historyId) message(error.message, true); }
  }

  function initialize() {
    const saved = read('mg_knowledge_chapter');
    if (Number.isInteger(saved) && saved >= 0 && saved < names.length) selected = saved;
    root.innerHTML = '<div class="page-head"><div><h1>知识库</h1><p>按章整理知识，一起补充复习笔记</p></div>' +
      '<button class="btn" type="button" data-kb="refresh">刷新</button></div>' +
      '<div class="kb-intro"><span class="kb-public-badge">人人可编辑</span><span>有理解、有补充，都可以写下来。每次保存都会留下历史版本。</span></div>' +
      '<p class="kb-message" id="kbMessage" role="status"></p>' +
      '<div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>' +
      '<input type="search" id="kbSearch" aria-label="搜索知识库" placeholder="搜索章节或知识点"></div>' +
      '<div class="kb-layout"><aside class="kb-directory"><p class="kb-directory-label" id="kbChapterCount">全部 ' + names.length + ' 个章节</p>' +
      '<nav id="kbChapters" aria-label="知识库章节"></nav></aside>' +
      '<article class="card kb-article" id="kbArticle" aria-label="章节笔记"></article></div>';
    root.addEventListener('input', event => {
      if (event.target.id === 'kbSearch') renderChapters();
      if (event.target.id === 'kbEditor' && editor) {
        editor.content = event.target.value;
        persistDraft();
        syncEditorStatus();
        const preview = root.querySelector('#kbPreview');
        if (!preview.hidden) preview.innerHTML = formatted(editor.content);
      }
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || busy) return;
      if (button.dataset.kbChapter !== undefined) {
        leaveEdit();
        selected = Number(button.dataset.kbChapter);
        try { localStorage.setItem('mg_knowledge_chapter', JSON.stringify(selected)); } catch {}
        renderChapters();
        renderArticle();
        message('未登录也可以编辑 · 保存后所有人可见');
        return;
      }
      if (button.dataset.kbVersion) { viewVersion(Number(button.dataset.kbVersion)); return; }
      const action = button.dataset.kb;
      if (action === 'refresh') load();
      if (action === 'edit') beginEdit();
      if (action === 'save') save();
      if (action === 'preview') {
        const preview = root.querySelector('#kbPreview');
        preview.hidden = !preview.hidden;
        preview.innerHTML = formatted(editor.content);
        button.textContent = preview.hidden ? '预览' : '收起预览';
      }
      if (action === 'cancel') {
        leaveEdit(); renderChapters(); renderArticle(); message('已返回阅读，修改过的草稿会保留在本设备');
      }
      if (action === 'discard' && window.confirm('丢弃本设备的本章草稿？公开内容不会改变。')) {
        clearDraft(); editor = null; conflict = null; renderChapters(); renderArticle(); message('本章草稿已丢弃');
      }
      if (action === 'use-latest' && conflict && window.confirm('用最新公开内容替换编辑框？当前草稿将被替换。')) {
        editor.content = editor.original = conflict.content;
        editor.revision = conflict.revision;
        conflict = null;
        persistDraft();
        beginEdit();
        message('已载入最新内容，可以继续编辑');
      }
      if (action === 'merge' && conflict) {
        editor.revision = conflict.revision;
        editor.original = conflict.content;
        conflict = null;
        root.querySelector('#kbConflict').hidden = true;
        root.querySelector('.kb-edit-badge').textContent = '基于版本 ' + editor.revision;
        persistDraft();
        save();
      }
      if (action === 'history') {
        if (historyOpen) { historyOpen = false; historyId++; root.querySelector('#kbHistory').hidden = true; }
        else loadHistory();
      }
      if (action === 'history-more') loadHistory(true);
      if (action === 'restore' && historyVersion) {
        const version = historyVersion;
        if (read(draftPrefix + selected) && !window.confirm('用这个历史版本替换本设备的本章草稿？')) return;
        clearDraft();
        beginEdit();
        editor.content = version.content;
        root.querySelector('#kbEditor').value = editor.content;
        persistDraft(); syncEditorStatus();
        message('已载入历史版本 ' + version.revision + '，点击“保存并公开”后会生成新版本');
      }
    });
    window.addEventListener('beforeunload', event => {
      if (editor && editor.content !== editor.original) {
        persistDraft(); event.preventDefault(); event.returnValue = '';
      }
    });
    window.addEventListener('online', () => {
      if (root.classList.contains('on')) load();
    });
    setInterval(() => {
      if (!document.hidden && root.classList.contains('on') && !editor && !historyOpen) load();
    }, 60_000);
    renderChapters();
    renderArticle();
    initialized = true;
  }

  window.JGKnowledge = {
    show() {
      if (!initialized) initialize();
      if (Date.now() - loadedAt > 30_000) load();
    }
  };
})();
