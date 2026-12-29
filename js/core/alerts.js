/* alerts.js - works out stock, expiry and credit alerts. Used by Dashboard and Notifications.
   Needs utils.js and stock.js. Reads: medicines, batches, customers (balance), setting 'nearExpiryDays' (default 30). */
(function (w) {
  var Alerts = {
    DEFAULT_NEAR_DAYS: 30,
    compute: async function () {
      var near = Number(await DB.getSetting('nearExpiryDays', this.DEFAULT_NEAR_DAYS)) || this.DEFAULT_NEAR_DAYS;
      var meds = await DB.all('medicines'), batches = await DB.all('batches'), custs = await DB.all('customers');
      var out = { low: [], near: [], expired: [], credit: [], nearDays: near };
      var an = Stock.analyze(meds, batches, near);
      an.rows.forEach(function (r) {
        var name = r.med ? r.med.name : 'Unknown medicine';
        var info = 'Batch ' + (r.batch.batchNo || '-') + ' | ' + Utils.stockText(r.qty, r.med) + ' left';
        if (r.expired) out.expired.push({ kind: 'expired', title: name, detail: info + ' | expired ' + Math.abs(r.days) + ' day(s) ago', chip: 'Expired', cls: 'expired', sort: r.days });
        else if (r.near) out.near.push({ kind: 'near', title: name, detail: info + ' | expires ' + Utils.expiryText(r.batch.expiry), chip: r.days === 0 ? 'Expires today' : 'Expires in ' + r.days + ' day' + (r.days === 1 ? '' : 's'), cls: 'soon', sort: r.days });
      });
      meds.forEach(function (m) {
        var rec = an.byMed[m.id], f = Stock.flags(m, rec), min = Stock.minPacks(m);
        if (f.low) out.low.push({ kind: 'low', title: m.name, detail: Utils.stockText(rec.sellable, m) + ' in stock | minimum ' + min + ' ' + Utils.plural(m.packLabel || 'Pack', min), chip: f.out ? 'Out of stock' : 'Low stock', cls: 'low', sort: rec.sellable / Stock.unitsPerPack(m) });
      });
      custs.forEach(function (c) {
        var bal = Number(c.balance) || 0;
        if (bal > 0) out.credit.push({ kind: 'credit', title: c.name, detail: 'Owes ' + Utils.rs(bal), chip: 'Credit due', cls: 'soon', sort: -bal });
      });
      ['low', 'near', 'expired', 'credit'].forEach(function (k) { out[k].sort(function (a, b) { return a.sort - b.sort; }); });
      return out;
    }
  };
  w.Alerts = Alerts;
})(window);
