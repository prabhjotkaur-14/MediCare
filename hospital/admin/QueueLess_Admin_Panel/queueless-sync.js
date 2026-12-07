/*
 * Admin panel data sync.
 * The section pages keep their original code (they read/write localStorage).
 * This file runs BEFORE each page's own script and:
 *   1. loads the saved rows from the server into localStorage,
 *   2. sends every change the page saves back to the server (MongoDB collection per section).
 */
(function () {
  var KEYS = ['doctors', 'nurses', 'crew', 'shifts', 'patients', 'complaints', 'bills', 'rooms', 'supplies'];
  var SERVER = 'http://localhost:3000';
  var LOGIN = '/admin/admin-login.html';
  var PENDING = 'queueless_pending';
  var nativeSet = Storage.prototype.setItem;
  var lastSynced = {};

  // Page opened by double-click (file://) or another dev server (e.g. Live Server :5500)?
  // Then the API is not here - reopen the same page from the Node server.
  function openFromServer() {
    var p = window.location.pathname.replace(/\\/g, '/');
    var i = p.indexOf('/admin/QueueLess_Admin_Panel/');
    window.location.replace(SERVER + (i >= 0 ? p.slice(i) : '/admin/QueueLess_Admin_Panel/admin-dashboard.html'));
  }
  if (window.location.protocol === 'file:') { openFromServer(); return; }

  function getPending() {
    try { return JSON.parse(localStorage.getItem(PENDING)) || {}; } catch (e) { return {}; }
  }
  function setPending(obj) { nativeSet.call(localStorage, PENDING, JSON.stringify(obj)); }

  function request(method, url, body) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, url, false); // synchronous: data must be ready before the page script runs
    xhr.withCredentials = true;
    if (body) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(body || null);
    return xhr;
  }

  try {
    // 0. Retry saves that failed last time (e.g. server was stopped).
    var pending = getPending();
    Object.keys(pending).forEach(function (key) {
      var r = request('PUT', '/api/store/' + key, JSON.stringify({ value: pending[key] }));
      if (r.status === 200) delete pending[key];
    });
    setPending(pending);

    // 1. Load rows from the server.
    var xhr = request('GET', '/api/store');
    if (xhr.status === 401 || xhr.status === 403) { window.location.replace(LOGIN); return; }
    var type = xhr.getResponseHeader('Content-Type') || '';
    if (xhr.status === 404 || type.indexOf('application/json') === -1) { openFromServer(); return; }
    if (xhr.status === 200) {
      var data = JSON.parse(xhr.responseText).data || {};
      KEYS.forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          var text = JSON.stringify(data[key]);
          nativeSet.call(localStorage, key, text);
          lastSynced[key] = text;
        } else {
          localStorage.removeItem(key); // first visit: page shows its sample rows and saves them
        }
      });
    }
  } catch (e) {
    console.error('Could not load data from the server:', e);
  }

  // 2. Send every save to the server.
  function push(key, text) {
    var value;
    try { value = JSON.parse(text); } catch (e) { return; }
    if (!Array.isArray(value)) return;
    fetch('/api/store/' + encodeURIComponent(key), {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: value }),
      keepalive: text.length < 60000
    }).then(function (res) {
      if (res.status === 401 || res.status === 403) { window.location.replace(LOGIN); return; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      lastSynced[key] = text;
      var p = getPending(); delete p[key]; setPending(p);
    }).catch(function (err) {
      console.error('Saving "' + key + '" failed, will retry on next page load:', err);
      var p = getPending(); p[key] = value; setPending(p);
    });
  }

  Storage.prototype.setItem = function (key, value) {
    nativeSet.call(this, key, value);
    if (this === window.localStorage && KEYS.indexOf(key) !== -1 && lastSynced[key] !== String(value)) {
      push(key, String(value));
    }
  };
})();
