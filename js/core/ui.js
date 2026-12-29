/* ui.js - popups (modal), confirm box and small messages (toast). Works everywhere, no browser alert/confirm. */
(function (w) {
  var UI = {}, cur = null;
  function onKey(e) { if (e.key === 'Escape') UI.close(); }
  UI.close = function () {
    if (!cur) return;
    var c = cur; cur = null; c.el.remove(); document.removeEventListener('keydown', onKey);
    if (c.o.onClose) c.o.onClose();
  };
  UI.toast = function (msg, bad) {
    var t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3200);
  };
  // o: { title, html, submitText, danger, extra:[{text,cls,onClick}], onSubmit(form), onOpen(form), onClose() }
  UI.modal = function (o) {
    UI.close();
    var back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = '<div class="modal card" role="dialog" aria-modal="true"><div class="modal-head"><h2></h2><button type="button" class="x" aria-label="Close">&times;</button></div><form class="modal-body" novalidate></form></div>';
    back.querySelector('h2').textContent = o.title || '';
    var form = back.querySelector('form');
    form.innerHTML = (o.html || '') + '<div class="error" data-err></div><div class="modal-foot"></div>';
    var foot = form.querySelector('.modal-foot');
    function btn(text, cls, type) { var b = document.createElement('button'); b.type = type || 'button'; b.className = 'btn ' + (cls || ''); b.textContent = text; foot.appendChild(b); return b; }
    (o.extra || []).forEach(function (x) { btn(x.text, x.cls || 'btn-outline').onclick = function () { UI.close(); if (x.onClick) x.onClick(); }; });
    btn(o.submitText ? 'Cancel' : 'Close', 'btn-outline').onclick = UI.close;
    if (o.submitText) btn(o.submitText, o.danger ? 'btn-danger' : '', 'submit');
    form.onsubmit = async function (e) {
      e.preventDefault(); if (!o.onSubmit) return;
      var err = form.querySelector('[data-err]'); err.textContent = '';
      try { if ((await o.onSubmit(form)) !== false) UI.close(); } catch (x) { err.textContent = x.message; }
    };
    back.querySelector('.x').onclick = UI.close;
    if (!o.submitText) back.addEventListener('mousedown', function (e) { if (e.target === back) UI.close(); });
    document.body.appendChild(back); document.addEventListener('keydown', onKey);
    cur = { el: back, o: o };
    if (o.onOpen) o.onOpen(form);
    var first = form.querySelector('input:not([type=hidden]):not([type=checkbox]),select');
    if (first && o.submitText) first.focus();
    return form;
  };
  UI.confirm = function (message, okText) {
    return new Promise(function (resolve) {
      UI.modal({ title: 'Please confirm', html: '<p data-msg></p>', submitText: okText || 'Delete', danger: true,
        onOpen: function (f) { f.querySelector('[data-msg]').textContent = message; },
        onSubmit: async function () { resolve(true); }, onClose: function () { resolve(false); } });
    });
  };
  // Reads all named fields of a form (checkbox -> true/false, text is trimmed)
  UI.formData = function (form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (e) {
      if (!e.name) return;
      o[e.name] = e.type === 'checkbox' ? e.checked : String(e.value).trim();
    });
    return o;
  };
  w.UI = UI;
})(window);
