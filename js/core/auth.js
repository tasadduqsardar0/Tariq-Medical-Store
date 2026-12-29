/* auth.js - login, roles and password recovery. Needs storage.js (DB) loaded first.
   Passwords are never saved as text, only as salted SHA-256 hashes.
   NOTE: this is browser-only protection for daily use. Real security arrives with the backend (Step 18). */
(function (w) {
  var SESSION_KEY = 'session_tms'; // not "tms_" on purpose, so backups never include the login session
  var HB_KEY = 'heartbeat_tms', ACT_KEY = 'activity_tms', REASON_KEY = 'logout_reason_tms';
  var STALE_MS = 120000; // the system was closed for more than 2 minutes -> login again (even if the browser restores old tabs)
  function utf8(s) { return unescape(encodeURIComponent(s)); }
  // Fallback SHA-256 for browsers without crypto.subtle (plain http sites)
  function sha256js(ascii) {
    var pow = Math.pow, max = pow(2, 32), result = '', i, j, words = [], bits = ascii.length * 8;
    var hash = [], k = [], pc = 0, comp = {};
    function rr(v, n) { return (v >>> n) | (v << (32 - n)); }
    for (var c = 2; pc < 64; c++) {
      if (!comp[c]) {
        for (i = 0; i < 313; i += c) comp[i] = c;
        hash[pc] = (pow(c, .5) * max) | 0; k[pc++] = (pow(c, 1 / 3) * max) | 0;
      }
    }
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) { j = ascii.charCodeAt(i); words[i >> 2] |= j << ((3 - i) % 4) * 8; }
    words[words.length] = (bits / max) | 0; words[words.length] = bits;
    for (j = 0; j < words.length;) {
      var wd = words.slice(j, j += 16), old = hash; hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = wd[i - 15], w2 = wd[i - 2], a = hash[0], e = hash[4];
        var t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ (~e & hash[6])) + k[i] +
          (wd[i] = i < 16 ? wd[i] : (wd[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + wd[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10)) | 0));
        var t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(t1 + t2) | 0].concat(hash); hash[4] = (hash[4] + t1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
    }
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (hash[i] >> (j * 8)) & 255; result += (b < 16 ? 0 : '') + b.toString(16); }
    return result;
  }
  async function sha256(text) {
    if (w.crypto && w.crypto.subtle && w.TextEncoder) {
      var buf = await w.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    return sha256js(utf8(text));
  }
  function rand(n) { var a = new Uint8Array(n); w.crypto.getRandomValues(a); return a; }
  function makeSalt() { return Array.from(rand(16)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  function makeCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = rand(12), out = '';
    for (var i = 0; i < 12; i++) { out += chars[a[i] % chars.length]; if (i % 4 === 3 && i < 11) out += '-'; }
    return out;
  }
  function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function normUser(u) { return String(u || '').trim().toLowerCase(); }
  function pub(u) { return { id: u.id, name: u.name, username: u.username, role: u.role, active: u.active }; }
  function checkPassword(p, p2) {
    if (String(p || '').length < 6) throw new Error('Password must be at least 6 characters.');
    if (p2 !== undefined && p !== p2) throw new Error('The two passwords do not match.');
  }
  function checkUsername(u) {
    if (!/^[a-z0-9_]{3,20}$/.test(u)) throw new Error('Username must be 3 to 20 letters, numbers or underscore.');
  }
  // The login is kept in sessionStorage: it ends when the tab or browser is closed.
  function setSession(u) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ userId: u.id })); sessionStorage.setItem(ACT_KEY, String(Date.now()));
    localStorage.removeItem(SESSION_KEY); localStorage.removeItem(REASON_KEY); localStorage.setItem(HB_KEY, String(Date.now()));
  }
  function hashPw(salt, pw) { return sha256(salt + ':' + pw); }

  var Auth = {
    hasUsers: async function () { return (await DB.count('users')) > 0; },
    // Creates a user. role is 'owner' or 'staff'. Used by setup and later by the Staff page.
    createUser: async function (o) {
      var name = String(o.name || '').trim(), username = normUser(o.username);
      if (!name) throw new Error('Please enter the full name.');
      checkUsername(username); checkPassword(o.password);
      if ((await DB.find('users', function (r) { return r.username === username; })).length)
        throw new Error('This username is already taken.');
      var salt = makeSalt();
      var rec = await DB.add('users', {
        name: name,
        username: username,
        role: o.role === 'owner' ? 'owner' : 'staff',
        salt: salt,
        hash: await hashPw(salt, o.password),
        phone: String(o.phone || '').trim(),
        email: String(o.email || '').trim(),
        salary: Number(o.salary) || 0,
        notes: String(o.notes || '').trim(),
        active: o.active !== false
      });
      return pub(rec);
    },
    // First run only: creates the owner, signs in, and returns a one-time recovery code.
    setupOwner: async function (o) {
      if (await this.hasUsers()) throw new Error('Setup is already done. Please log in.');
      var name = String(o.name || '').trim(), username = normUser(o.username);
      if (!name) throw new Error('Please enter the full name.');
      checkUsername(username); checkPassword(o.password, o.password2);
      var u = await this.createUser({ name: name, username: username, password: o.password, role: 'owner' });
      var code = await this._newRecovery();
      setSession(u);
      return code;
    },
    _newRecovery: async function () {
      var code = makeCode(), salt = makeSalt();
      await DB.setSetting('recovery', { salt: salt, hash: await sha256(salt + ':' + normCode(code)) });
      return code;
    },
    login: async function (username, password) {
      var u = (await DB.find('users', function (r) { return r.username === normUser(username); }))[0];
      var bad = new Error('Wrong username or password.');
      if (!u || !u.active) throw bad;
      if ((await hashPw(u.salt, String(password || ''))) !== u.hash) throw bad;
      setSession(u); return pub(u);
    },
    _before: [],
    // fn(reason) runs just before a logout (the New Sale page uses it to hold the bill)
    beforeLogout: function (fn) { Auth._before.push(fn); },
    // reason: 'idle' (no activity), 'closed' (system was closed) or nothing (logout button)
    logout: async function (reason) {
      var cbs = Auth._before.slice(); Auth._before = [];
      for (var i = 0; i < cbs.length; i++) { try { await cbs[i](reason); } catch (e) { /* the logout must always happen */ } }
      sessionStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(ACT_KEY); localStorage.removeItem(SESSION_KEY);
      if (reason) localStorage.setItem(REASON_KEY, reason); else localStorage.removeItem(REASON_KEY);
    },
    // why the user was logged out (shown once on the login page)
    takeReason: function () { var r = localStorage.getItem(REASON_KEY); localStorage.removeItem(REASON_KEY); return r; },
    // Starts the heartbeat and the idle timer. o: { root, idleMinutes, warnSeconds }
    watch: function (o) {
      if (Auth._watching) return; Auth._watching = true;
      var idleMs = (Number(o.idleMinutes) || 30) * 60000, warnMs = (Number(o.warnSeconds) || 120) * 1000;
      if (warnMs >= idleMs) warnMs = Math.floor(idleMs / 4);
      var last = Number(sessionStorage.getItem(ACT_KEY)) || Date.now(), box = null, wrote = 0;
      function hide() { if (box) { box.remove(); box = null; } }
      function activity() {
        last = Date.now(); hide();
        if (last - wrote > 5000) { wrote = last; try { sessionStorage.setItem(ACT_KEY, String(last)); } catch (e) { /* ignore */ } }
      }
      function show(sec) {
        if (!box) {
          box = document.createElement('div'); box.className = 'idle-warn';
          box.innerHTML = '<b>Are you still there?</b> <span data-t></span> <button type="button" class="btn btn-sm">Stay logged in</button>';
          box.querySelector('button').onclick = activity; document.body.appendChild(box);
        }
        box.querySelector('[data-t]').textContent = 'You will be logged out in ' + sec + ' second' + (sec === 1 ? '' : 's') + ' because there was no activity.';
      }
      async function check() {
        var idle = Date.now() - last;
        if (idle >= idleMs) { await Auth.logout('idle'); location.replace(o.root + 'pages/auth/login.html'); return; }
        if (idle >= idleMs - warnMs) show(Math.ceil((idleMs - idle) / 1000)); else hide();
      }
      ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'].forEach(function (ev) { document.addEventListener(ev, activity, { passive: true, capture: true }); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) { localStorage.setItem(HB_KEY, String(Date.now())); check(); } });
      localStorage.setItem(HB_KEY, String(Date.now()));
      setInterval(function () { localStorage.setItem(HB_KEY, String(Date.now())); }, 15000);
      setInterval(check, 1000); check();
    },
    // Returns the logged-in user (checked against the database) or null
    current: async function () {
      var s; try { s = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) { s = null; }
      if (!s || !s.userId) return null;
      var hb = Number(localStorage.getItem(HB_KEY) || 0);
      if (hb && Date.now() - hb > STALE_MS) { await Auth.logout('closed'); return null; }
      var u = await DB.get('users', s.userId);
      if (!u || !u.active) { sessionStorage.removeItem(SESSION_KEY); return null; }
      return pub(u);
    },
    setPassword: async function (userId, newPassword) {
      checkPassword(newPassword);
      var salt = makeSalt();
      var u = await DB.update('users', userId, { salt: salt, hash: await hashPw(salt, newPassword) });
      if (!u) throw new Error('User not found.');
      return pub(u);
    },
    // Owner forgot password: username + recovery code + new password. Returns a NEW recovery code.
    resetOwnerPassword: async function (username, code, newPassword, newPassword2) {
      var u = (await DB.find('users', function (r) { return r.username === normUser(username) && r.role === 'owner'; }))[0];
      var rec = await DB.getSetting('recovery', null);
      var bad = new Error('Wrong username or recovery code. Only the owner can use this page.');
      if (!u || !rec) throw bad;
      if ((await sha256(rec.salt + ':' + normCode(code))) !== rec.hash) throw bad;
      checkPassword(newPassword, newPassword2);
      await this.setPassword(u.id, newPassword);
      return await this._newRecovery();
    },
    _sha256: sha256, _sha256js: function (s) { return sha256js(utf8(s)); } // used by tests
  };
  w.Auth = Auth;
})(window);
