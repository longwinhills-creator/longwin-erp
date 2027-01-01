// ══════════════════════════════════════════════════
// 瀧飲山丘 ERP｜登入與後端呼叫（所有正式功能共用）
//
// - 後端：主檔試算表綁定的 Apps Script（瀧飲山丘ERP API）
// - 每個人用自己的帳號、密碼登入；權限由後端依「人員」「角色」判斷
// - 部署網址不放在程式碼裡（這個 repo 是公開的）：
//   每台裝置第一次使用時貼上一次，或打開「頁面網址#api=部署網址」，只存在這台裝置
// ══════════════════════════════════════════════════
(function (global) {
  'use strict';
  var KA = 'erpApi', KT = 'erpToken', KU = 'erpUser';
  var APIRE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} }

  var api = get(KA), token = get(KT), user = null;
  try { user = JSON.parse(get(KU) || 'null'); } catch (e) { user = null; }
  (function () {
    var m = /[#&]api=([^&]+)/.exec(location.hash);
    if (!m) return;
    var u = decodeURIComponent(m[1]);
    if (APIRE.test(u)) { api = u; set(KA, u); }
    history.replaceState(null, '', location.pathname + location.search);
  })();

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  // ── 畫面：連線設定、登入、改密碼 ─────────────────
  var css = document.createElement('style');
  css.textContent =
    '#erpAuth{position:fixed;inset:0;z-index:50;background:color-mix(in srgb,var(--paper,#F3EFE5) 94%,transparent);overflow:auto;padding:24px 16px}' +
    '#erpAuth form{max-width:420px;margin:8vh auto 0;background:var(--paper-2,#FBF9F3);border:1px solid var(--rule,#DAD1BE);border-radius:3px;padding:20px}' +
    '#erpAuth h2{margin:0 0 4px;font:600 22px/1.3 var(--f-head,serif);letter-spacing:.06em;color:var(--ink,#1E2420)}' +
    '#erpAuth p{margin:0 0 14px;font-size:14px;color:var(--ink-3,#646B64)}' +
    '#erpAuth label{display:block;font-size:14px;color:var(--ink-2,#4B534D);margin-bottom:12px}' +
    '#erpAuth input{display:block;width:100%;box-sizing:border-box;height:46px;margin-top:4px;padding:0 12px;font:16px var(--f-body,sans-serif);border:1px solid var(--rule-strong,#B6A98F);border-radius:3px;background:var(--paper,#F3EFE5);color:var(--ink,#1E2420)}' +
    '#erpAuth button{width:100%;min-height:46px;font:500 16px var(--f-body,sans-serif);border-radius:3px;border:1px solid var(--grass,#21302A);background:var(--grass,#21302A);color:var(--grass-ink,#EEE7D7);cursor:pointer}' +
    '#erpAuth button[disabled]{opacity:.5}#erpAuth .err{color:var(--bad,#B03A2C);font-weight:500;margin:12px 0 0}#erpAuth .err:empty{display:none}' +
    '#erpAuth .alt{background:transparent;color:var(--ink-2,#4B534D);border-color:var(--rule-strong,#B6A98F);margin-top:8px}' +
    '.erp-who{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:14px;color:var(--ink-2,#4B534D);margin:0 0 4px}' +
    '.erp-who b{color:var(--ink,#1E2420)}.erp-who button{min-height:36px;padding:0 12px;font-size:14px}';
  document.head.appendChild(css);

  var box = null, waiting = [];
  function show(kind, msg) {
    if (!box) { box = document.createElement('div'); box.id = 'erpAuth'; document.body.appendChild(box); }
    box.hidden = false;
    var f;
    if (kind === 'api') {
      box.innerHTML = '<form><h2>連線設定</h2><p>這台裝置第一次使用，請貼上營運系統後端（瀧飲山丘ERP API）的網頁應用程式網址，結尾是 /exec。只存在這台裝置。</p>' +
        '<label>網址<input name="u" inputmode="url" autocomplete="off" value="' + esc(api) + '"></label><button>儲存並連線</button><p class="err" role="alert">' + esc(msg || '') + '</p></form>';
      f = box.querySelector('form');
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var u = f.u.value.trim();
        if (!APIRE.test(u)) { f.querySelector('.err').textContent = '網址格式不對，要是 https://script.google.com/macros/s/…/exec'; return; }
        api = u; set(KA, u); show('login');
      };
    } else if (kind === 'login') {
      box.innerHTML = '<form><h2>登入營運系統</h2><p>用你自己的帳號登入。忘記密碼請找系統管理員重設。</p>' +
        '<label>帳號<input name="a" autocomplete="username" autocapitalize="off" spellcheck="false"></label>' +
        '<label>密碼<input name="p" type="password" autocomplete="current-password"></label><button>登入</button>' +
        '<p class="err" role="alert">' + esc(msg || '') + '</p><button type="button" class="alt">更改連線網址</button></form>';
      f = box.querySelector('form');
      f.querySelector('.alt').onclick = function () { show('api'); };
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var b = f.querySelector('button'); b.disabled = true; f.querySelector('.err').textContent = '';
        raw('login', { 帳號: f.a.value.trim(), 密碼: f.p.value }, '').then(function (d) {
          token = d.token; user = d.user; set(KT, token); set(KU, JSON.stringify(user));
          if (user.需重設密碼) show('reset'); else done();
        }, function (e) { b.disabled = false; f.querySelector('.err').textContent = e.message; });
      };
    } else if (kind === 'reset') {
      box.innerHTML = '<form><h2>請先修改密碼</h2><p>' + esc((user && user.姓名) || '') + '，第一次登入或密碼被重設過，要改成你自己的密碼（至少 8 個字）。</p>' +
        '<label>目前的密碼（臨時密碼）<input name="o" type="password" autocomplete="current-password"></label>' +
        '<label>新密碼<input name="n" type="password" autocomplete="new-password"></label>' +
        '<label>再輸入一次新密碼<input name="n2" type="password" autocomplete="new-password"></label><button>修改並進入</button>' +
        '<p class="err" role="alert">' + esc(msg || '') + '</p><button type="button" class="alt">換別的帳號登入</button></form>';
      f = box.querySelector('form');
      f.querySelector('.alt').onclick = function () { logout(); };
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var er = f.querySelector('.err');
        if (f.n.value.length < 8) { er.textContent = '新密碼至少 8 個字'; return; }
        if (f.n.value !== f.n2.value) { er.textContent = '兩次輸入的新密碼不一樣'; return; }
        var b = f.querySelector('button'); b.disabled = true; er.textContent = '';
        raw('changePassword', { 舊密碼: f.o.value, 新密碼: f.n.value }, token).then(function () {
          user.需重設密碼 = false; set(KU, JSON.stringify(user)); done();
        }, function (e) { b.disabled = false; er.textContent = e.message; });
      };
    }
    var first = box.querySelector('input'); if (first) setTimeout(function () { first.focus(); }, 30);
  }
  function done() {
    if (box) box.hidden = true;
    renderWho();
    var w = waiting; waiting = [];
    w.forEach(function (fn) { fn(user); });
  }

  // ── 呼叫後端 ─────────────────────────────────
  function raw(action, data, tk) {
    return fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, token: tk, data: data || {} }), redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('連不上後端（HTTP ' + r.status + '）'); return r.json(); }, function () { throw new Error('連不上後端，請確認網路或連線網址'); })
      .then(function (res) {
        if (res && res.ok) return res.data;
        var e = new Error((res && res.error) || '後端沒有回應'); e.code = res && res.code; throw e;
      });
  }
  /** 登入後才呼叫；登入過期會自動跳出登入，登入後重送一次 */
  function call(action, data) {
    return ready().then(function () {
      return raw(action, data, token).catch(function (e) {
        if (e.code === 'AUTH' || e.code === 'RESET') {
          if (e.code === 'AUTH') { token = ''; set(KT, ''); }
          return new Promise(function (ok) { waiting.push(ok); show(e.code === 'AUTH' ? 'login' : 'reset', e.code === 'AUTH' ? '登入已過期，請重新登入' : ''); })
            .then(function () { return raw(action, data, token); });
        }
        throw e;
      });
    });
  }
  /** 確認已經登入，回傳目前使用者 */
  function ready() {
    if (api && token && user && !user.需重設密碼) return Promise.resolve(user);
    return new Promise(function (ok) {
      waiting.push(ok);
      if (!api) show('api'); else if (token && user && user.需重設密碼) show('reset'); else show('login');
    });
  }
  function logout() {
    var tk = token;
    token = ''; user = null; set(KT, ''); set(KU, '');
    if (tk && api) raw('logout', {}, tk).catch(function () {});
    location.reload();   // 換人登入：整頁重來，避免留著上一個人的資料與權限
  }
  // ── 顯示目前登入的人（頁面放 <div data-erp-who></div>）──
  function renderWho() {
    var els = document.querySelectorAll('[data-erp-who]');
    for (var i = 0; i < els.length; i++) {
      els[i].classList.add('erp-who');
      els[i].innerHTML = user ? '<span><b>' + esc(user.姓名 || user.帳號) + '</b>　' + esc(user.角色名稱 || '') + '</span><button type="button">登出</button>' : '';
      var b = els[i].querySelector('button'); if (b) b.onclick = logout;
    }
  }
  document.addEventListener('DOMContentLoaded', renderWho);

  global.ERPA = { call: call, ready: ready, logout: logout, user: function () { return user; }, esc: esc };
})(window);
