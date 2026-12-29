/* utils.js - small helpers shared by all pages (money, dates, safe text). */
(function (w) {
  var U = {
    // Makes text safe to put inside HTML (always use this for names typed by users)
    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    rs: function (n) { return 'Rs ' + (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); },
    // Local date as YYYY-MM-DD
    dateKey: function (d) {
      d = d instanceof Date ? d : new Date(d);
      var m = d.getMonth() + 1, day = d.getDate();
      return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
    },
    today: function () { return this.dateKey(new Date()); },
    // Expiry text 'YYYY-MM-DD' or 'YYYY-MM' (means the last day of that month) -> local Date, or null
    parseExpiry: function (s) {
      var p = String(s || '').split('-').map(Number);
      if (!p[0] || !p[1]) return null;
      return p[2] ? new Date(p[0], p[1] - 1, p[2]) : new Date(p[0], p[1], 0);
    },
    // Days from today until the expiry date (negative = already expired), or null if no date
    daysUntil: function (s) {
      var d = this.parseExpiry(s); if (!d) return null;
      var t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate());
      return Math.round((d - t) / 86400000);
    },
    timeText: function (iso) { return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); },
    dateText: function (iso) { return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); },
    plural: function (word, n) {
      if (Number(n) === 1) return word;
      return /(s|x|ch|sh)$/i.test(word) ? word + 'es' : word + 's';
    },
    // Shows stock saved in smallest units as packs + loose, e.g. 34 -> "3 Strips + 4 Tablets"
    stockText: function (qty, med) {
      qty = Math.max(0, Math.floor(Number(qty) || 0));
      var upp = Math.max(1, Math.floor(Number(med && med.unitsPerPack) || 1));
      var pack = (med && med.packLabel) || 'Pack', loose = (med && med.looseLabel) || 'Unit';
      if (upp === 1) return qty + ' ' + this.plural(pack, qty);
      var p = Math.floor(qty / upp), l = qty % upp, parts = [];
      if (p) parts.push(p + ' ' + this.plural(pack, p));
      if (l) parts.push(l + ' ' + this.plural(loose, l));
      return parts.length ? parts.join(' + ') : '0 ' + this.plural(pack, 0);
    },
    expiryText: function (s) {
      var d = this.parseExpiry(s);
      return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : String(s || '-');
    },
    sum: function (list, field) { return list.reduce(function (t, r) { return t + (Number(r[field]) || 0); }, 0); }
  };
  w.Utils = U;
})(window);
