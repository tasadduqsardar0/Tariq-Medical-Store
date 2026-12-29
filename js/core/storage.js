/* storage.js - tiny database for Tariq Medical Store.
   Every page uses the global DB object. EVERY DB function returns a Promise, so pages must use
   await, e.g.  var m = await DB.add('medicines', {name: 'Panadol'});
   Today the data lives in this browser (localStorage). Later (Step 18) only THIS file changes
   to talk to a server, so no page needs rewriting. Use Backup regularly.
   Collections are plain names, e.g. 'medicines', 'customers', 'sales'. */
(function (w) {
  var PREFIX = 'tms_';
  var APP = 'tariq-medical-store';
  // type: [prefix, first number]
  var NUMBERS = {
    invoice: ['INV-', 1001], po: ['PO-', 2001], saleReturn: ['RET-', 3001],
    purchaseReturn: ['PRET-', 4001], held: ['HOLD-', 1], rx: ['RX-', 5001], grn: ['GRN-', 6001],
    expense: ['EXP-', 1], register: ['REG-', 101], audit: ['AUD-', 1001], barcode: ['TMS', 100001]
  };
  function key(n) { return PREFIX + n; }
  function read(n, def) {
    try { var v = localStorage.getItem(key(n)); return v === null ? def : JSON.parse(v); } catch (e) { return def; }
  }
  function write(n, v) {
    try { localStorage.setItem(key(n), JSON.stringify(v)); }
    catch (e) { throw new Error('Browser storage is full or blocked. Download a backup and free some space.'); }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function now() { return new Date().toISOString(); }
  function ownKeys() {
    var out = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(PREFIX) === 0) out.push(k); }
    return out;
  }

  // Internal synchronous engine (not used directly by pages)
  var impl = {
    all: function (n) { return read(n, []); },
    get: function (n, id) { return this.all(n).filter(function (r) { return r.id === id; })[0] || null; },
    add: function (n, data) {
      var list = this.all(n);
      var stamp = data.createdAt || now();
      var rec = Object.assign({}, data, { id: uid(), createdAt: stamp, updatedAt: stamp });
      list.push(rec); write(n, list); return rec;
    },
    update: function (n, id, changes) {
      var found = null;
      var list = this.all(n).map(function (r) {
        if (r.id !== id) return r;
        found = Object.assign({}, r, changes, { id: r.id, createdAt: r.createdAt, updatedAt: now() });
        return found;
      });
      if (found) write(n, list);
      return found;
    },
    remove: function (n, id) {
      var list = this.all(n), next = list.filter(function (r) { return r.id !== id; });
      if (next.length === list.length) return false;
      write(n, next); return true;
    },
    // Adds many records with one save (fast for big lists)
    addMany: function (n, items) {
      var list = this.all(n), out = [];
      items.forEach(function (data) {
        var stamp = data.createdAt || now();
        var rec = Object.assign({}, data, { id: uid(), createdAt: stamp, updatedAt: stamp });
        list.push(rec); out.push(rec);
      });
      write(n, list); return out;
    },
    // Changes many records at once: test(record) picks them, patch is an object (or a function returning one)
    updateWhere: function (n, test, patch) {
      var count = 0, list = this.all(n).map(function (r) {
        if (!test(r)) return r;
        count++; return Object.assign({}, r, typeof patch === 'function' ? patch(r) : patch, { id: r.id, createdAt: r.createdAt, updatedAt: now() });
      });
      if (count) write(n, list);
      return count;
    },
    // Removes every record where fn(record) is true; returns how many were removed
    removeWhere: function (n, fn) {
      var list = this.all(n), keep = list.filter(function (r) { return !fn(r); });
      if (keep.length !== list.length) write(n, keep);
      return list.length - keep.length;
    },
    // Starts an automatic number from the beginning again (used when demo data is removed)
    resetNumber: function (type) { var c = read('counters', {}); delete c[type]; write('counters', c); return true; },
    find: function (n, fn) { return this.all(n).filter(fn); },
    search: function (n, text, fields) {
      var t = String(text || '').trim().toLowerCase();
      if (!t) return this.all(n);
      return this.all(n).filter(function (r) {
        return fields.some(function (f) { return String(r[f] == null ? '' : r[f]).toLowerCase().indexOf(t) >= 0; });
      });
    },
    count: function (n) { return this.all(n).length; },

    // Auto numbers: DB.nextNumber('invoice') -> INV-1001, INV-1002 ...
    nextNumber: function (type) {
      var def = NUMBERS[type];
      if (!def) throw new Error('Unknown number type: ' + type);
      var c = read('counters', {}), n = c[type] || def[1];
      c[type] = n + 1; write('counters', c);
      return def[0] + n;
    },

    // Settings (key/value), e.g. DB.setSetting('lowStockLimit', 10)
    getSetting: function (k, def) { var s = read('settings', {}); return Object.prototype.hasOwnProperty.call(s, k) ? s[k] : def; },
    setSetting: function (k, v) { var s = read('settings', {}); s[k] = v; write('settings', s); return v; },

    // Backup and restore
    exportBackup: function () {
      var data = {};
      ownKeys().forEach(function (k) { try { data[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k)); } catch (e) {} });
      return JSON.stringify({ app: APP, version: 1, exportedAt: now(), data: data }, null, 2);
    },
    downloadBackup: function () {
      var text = this.exportBackup();
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = APP + '-backup-' + now().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      return text;
    },
    importBackup: function (text) {
      var obj;
      try { obj = JSON.parse(text); } catch (e) { obj = null; }
      if (!obj || obj.app !== APP || !obj.data || typeof obj.data !== 'object')
        throw new Error('This is not a valid Tariq Medical Store backup file.');
      this.clearAll();
      var names = Object.keys(obj.data);
      names.forEach(function (n) { write(n, obj.data[n]); });
      return names.length;
    },
    clearAll: function () { ownKeys().forEach(function (k) { localStorage.removeItem(k); }); },
    usage: function () {
      var chars = 0;
      ownKeys().forEach(function (k) { chars += k.length + (localStorage.getItem(k) || '').length; });
      var bytes = chars * 2;
      return { bytes: bytes, percent: Math.round(bytes / (5 * 1024 * 1024) * 1000) / 10 };
    }
  };
  // Public API: same functions, but each returns a Promise (errors become rejected promises)
  var DB = {};
  Object.keys(impl).forEach(function (name) {
    DB[name] = function () {
      var args = arguments;
      return new Promise(function (resolve, reject) {
        try { resolve(impl[name].apply(impl, args)); } catch (e) { reject(e); }
      });
    };
  });
  w.DB = DB;
})(window);
