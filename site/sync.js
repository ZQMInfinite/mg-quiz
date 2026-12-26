(function () {
  'use strict';

  if (!/^https?:$/.test(location.protocol)) return;

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  const app = window.JG;
  const panel = document.querySelector('[data-account]');
  const dialog = document.getElementById('accountDialog');
  const form = document.getElementById('accountForm');
  const title = document.getElementById('accountTitle');
  const message = document.getElementById('accountMessage');
  const submit = document.getElementById('accountSubmit');
  const close = document.getElementById('accountClose');
  const userField = form.elements.username;
  const passwordField = form.elements.password;
  const labels = { offline: '本地进度已保留', syncing: '同步中', synced: '已同步' };

  let account = readAccount();
  let status = account ? 'syncing' : 'offline';
  let mode = 'login';
  let timer;
  let request;
  let version = 0;
  let pending = Boolean(account);
  let retryDelay = 5000;
  let signingOut = false;

  function readAccount() {
    try {
      return JSON.parse(localStorage.getItem('mg_account'));
    } catch (error) {
      return null;
    }
  }

  function setAccount(value) {
    account = value;
    try {
      if (value) localStorage.setItem('mg_account', JSON.stringify(value));
      else localStorage.removeItem('mg_account');
    } catch (error) {}
  }

  async function api(path, options = {}) {
    const { method = 'GET', body, token, timeout = 8000 } = options;
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), timeout);
    const headers = { Accept: 'application/json' };
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    try {
      const response = await fetch('/api/' + path, {
        method, headers, body: body ? JSON.stringify(body) : undefined, signal: controller.signal
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('服务暂不可用，请稍后重试');
      }
      const result = await response.json();
      if (!response.ok) {
        const error = new Error(result.error);
        error.status = response.status;
        throw error;
      }
      return result;
    } finally {
      clearTimeout(deadline);
    }
  }

  function renderAccount() {
    const home = '<a class="account-home" href="#/home" data-route="home">毛概</a>';
    if (account) {
      panel.innerHTML = home + '<div class="account-row"><div class="account-name"><strong></strong>' +
        '<span class="account-status" role="status"></span></div>' +
        '<button class="btn ghost" type="button" data-auth="logout">退出</button></div>';
      const name = panel.querySelector('strong');
      name.textContent = name.title = account.username;
      paintStatus();
      panel.querySelector('button').disabled = signingOut;
    } else {
      panel.innerHTML = home + '<div class="account-row">' +
        '<button class="btn primary" type="button" data-auth="login">登录</button>' +
        '<button class="btn" type="button" data-auth="register">注册</button></div>';
    }
    panel.hidden = false;
  }

  function paintStatus() {
    const indicator = panel.querySelector('.account-status');
    if (!indicator) return;
    indicator.textContent = labels[status];
    indicator.dataset.status = status;
  }

  function setStatus(value) {
    if (value === status) return;
    status = value;
    paintStatus();
  }

  function schedule(delay) {
    clearTimeout(timer);
    if (account && !signingOut && navigator.onLine) timer = setTimeout(sync, delay);
  }

  async function sync() {
    if (!account || request || !navigator.onLine) return;
    const current = account;
    const started = version;
    const upload = pending;
    setStatus('syncing');

    request = upload
      ? api('progress', { method: 'PUT', token: current.token, body: { data: app.exportState() } })
      : api('me', { token: current.token });
    try {
      const { data } = await request;
      if (account !== current) return;
      if (started === version) {
        pending = false;
        if (data) {
          if (!upload) data.prefs = app.exportState().prefs;
          app.importState(data);
        }
      }
      retryDelay = 5000;
      setStatus(pending ? 'syncing' : 'synced');
      if (pending) schedule(2000);
    } catch (error) {
      if (account !== current) return;
      if (error.status === 401) {
        setAccount(null);
        renderAccount();
        app.toast('登录已失效，本地进度已保留');
        return;
      }
      setStatus('offline');
      if (pending) {
        schedule(retryDelay);
        retryDelay = Math.min(60_000, retryDelay * 2);
      }
    } finally {
      request = null;
    }
  }

  app.onSave = () => {
    if (!account) return;
    version++;
    pending = true;
    setStatus(navigator.onLine ? 'syncing' : 'offline');
    schedule(2000);
  };

  app.beforeExam = async () => {
    if (!account) return;
    const current = account;
    if (!navigator.onLine) throw new Error('开考前需要同步模考进度，请联网后重试');
    if (signingOut) throw new Error('账号正在退出，请稍后重试');
    clearTimeout(timer);
    if (request) await request.catch(() => {});
    if (account !== current || signingOut) throw new Error('账号已变化，请重新开始考试');
    app.refreshExamProgress();
    const started = version;
    setStatus('syncing');
    const preflight = api('progress', { method: 'PUT', token: current.token, timeout: 20000,
      body: { data: app.exportState() } });
    request = preflight;
    try {
      const { data } = await preflight;
      if (account !== current || signingOut) throw new Error('账号已变化，请重新开始考试');
      app.refreshExamProgress(data);
      pending = started !== version;
      retryDelay = 5000;
      setStatus(pending ? 'syncing' : 'synced');
    } catch (error) {
      if (account === current) {
        setStatus('offline');
        if (error.status === 401) { setAccount(null); renderAccount(); }
      }
      throw new Error(error.status === 401 ? '登录已失效，请重新登录后开考' : '开考前同步失败，请重试；原有试卷和答案已保留');
    } finally {
      if (request === preflight) request = null;
      if (pending) schedule(2000);
    }
  };

  function openDialog(action) {
    mode = action;
    form.reset();
    title.textContent = submit.textContent = mode === 'login' ? '登录' : '注册';
    message.textContent = mode === 'register' ? '用户名 2–20 位，密码至少 6 位。' : '';
    passwordField.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    passwordField.minLength = mode === 'register' ? 6 : 1;
    dialog.showModal();
    userField.focus();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const fields = { username: userField.value, password: passwordField.value };
    submit.disabled = close.disabled = true;
    message.textContent = '正在连接…';
    const waiting = setTimeout(() => {
      message.textContent = '服务正在唤醒，进度仍保存在本机。';
    }, 3500);
    try {
      const result = await api(mode, { method: 'POST', body: fields, timeout: 75_000 });
      app.useAccount(result.username, result.data);
      setAccount({ username: result.username, token: result.token });
      pending = true;
      status = 'syncing';
      renderAccount();
      dialog.close();
      schedule(0);
    } catch (error) {
      message.textContent = error.status ? error.message : '暂时连不上服务，请稍后重试。';
    } finally {
      clearTimeout(waiting);
      passwordField.value = '';
      submit.disabled = close.disabled = false;
    }
  });

  async function signOut() {
    if (!account || signingOut) return;
    signingOut = true;
    renderAccount();
    clearTimeout(timer);
    const current = account;
    if (request) await request.catch(() => {});
    if (account === current && pending && navigator.onLine) await sync();
    if (account === current && navigator.onLine) {
      await api('logout', { method: 'POST', token: current.token }).catch(() => {});
    }
    clearTimeout(timer);
    setAccount(null);
    signingOut = false;
    renderAccount();
    app.toast('已退出，本地进度已保留');
  }

  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (submit.disabled) event.preventDefault();
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-auth]');
    if (!button) return;
    if (button.dataset.auth === 'logout') signOut();
    else openDialog(button.dataset.auth);
  });

  window.addEventListener('online', () => schedule(0));
  window.addEventListener('offline', () => setStatus('offline'));
  function refresh() {
    if (!document.hidden && !document.getElementById('view-practice').classList.contains('on')) {
      schedule(0);
    }
  }
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 60_000);
  renderAccount();
  schedule(0);
})();
