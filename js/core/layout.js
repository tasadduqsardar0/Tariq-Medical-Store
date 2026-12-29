/* Builds sidebar + top bar around <main id="page-content"> on every page, after checking the login.
   Pages only need: <body data-root="../" data-page="dashboard" data-title="Dashboard">
   and these scripts at the end: storage.js, auth.js, layout.js (in this order); utils.js and alerts.js when the page needs them. */
(async function () {
  var STORE = {
    name: await DB.getSetting('storeName', 'Tariq Medical Store') || 'Tariq Medical Store',
    address: await DB.getSetting('storeAddress', 'Main Bazaar, Hujra Shah Muqeem') || ''
  };
  var B = document.body, ROOT = B.dataset.root || '', PAGE = B.dataset.page || '';
  // Pages that are already built. Add an id here when a new page is finished.
  var READY = ['dashboard', 'notifications', 'medicines', 'categories', 'batches', 'stock-adjustment', 'low-stock', 'expiry', 'substitutes', 'stock-audit', 'barcode-labels', 'pos', 'held-bills', 'sales-history', 'sales-return', 'suppliers', 'purchase-orders', 'goods-received', 'purchase-return', 'customers', 'prescriptions', 'controlled-drugs', 'cash-register', 'expenses', 'profit-loss', 'reports', 'staff', 'settings', 'demo-data'];
  var O = ['owner'], OS = ['owner', 'staff'];
  var MENU = [
    { id: 'dashboard', label: 'Dashboard', path: 'dashboard.html', roles: OS },
    { id: 'notifications', label: 'Notifications', path: 'notifications.html', roles: OS },
    { label: 'Billing', roles: OS, items: [
      ['pos', 'New Sale', 'billing/pos.html'], ['held-bills', 'Held Bills', 'billing/held-bills.html'],
      ['sales-history', 'Sales History', 'billing/sales-history.html'], ['sales-return', 'Sales Return', 'billing/sales-return.html']] },
    { label: 'Inventory', roles: OS, items: [
      ['medicines', 'Medicines', 'inventory/medicines.html'], ['categories', 'Categories', 'inventory/categories.html'],
      ['batches', 'Batches', 'inventory/batches.html'], ['stock-adjustment', 'Stock Adjustment', 'inventory/stock-adjustment.html'],
      ['low-stock', 'Low Stock', 'inventory/low-stock.html'], ['expiry', 'Expiry', 'inventory/expiry.html'],
      ['substitutes', 'Substitutes', 'inventory/substitutes.html'], ['stock-audit', 'Stock Audit', 'inventory/stock-audit.html'],
      ['barcode-labels', 'Barcode Labels', 'inventory/barcode-labels.html']] },
    { label: 'Purchasing', roles: O, items: [
      ['suppliers', 'Suppliers', 'purchasing/suppliers.html'], ['purchase-orders', 'Purchase Orders', 'purchasing/purchase-orders.html'],
      ['goods-received', 'Goods Received', 'purchasing/goods-received.html'], ['purchase-return', 'Purchase Return', 'purchasing/purchase-return.html']] },
    { id: 'customers', label: 'Customers', path: 'customers/customers.html', roles: OS },
    { label: 'Prescriptions', roles: OS, items: [
      ['prescriptions', 'Prescriptions', 'prescriptions/prescriptions.html'], ['controlled-drugs', 'Controlled Drugs', 'prescriptions/controlled-drugs.html']] },
    { label: 'Finance', roles: O, items: [
      ['cash-register', 'Cash Register', 'finance/cash-register.html'], ['expenses', 'Expenses', 'finance/expenses.html'],
      ['profit-loss', 'Profit and Loss', 'finance/profit-loss.html']] },
    { id: 'reports', label: 'Reports', path: 'reports.html', roles: O },
    { id: 'staff', label: 'Staff', path: 'admin/staff.html', roles: O },
    { id: 'settings', label: 'Settings', path: 'admin/settings.html', roles: O },
    { id: 'demo-data', label: 'Demo Data', path: 'admin/demo-data.html', roles: O, demo: true }
  ];
  function loadScript(src) {
    return new Promise(function (ok, bad) { var t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = function () { bad(new Error('Could not load ' + src)); }; document.head.appendChild(t); });
  }

  // 1. Login check
  var user = await Auth.current();
  if (!user) { location.replace(ROOT + 'pages/auth/login.html'); return; }
  var ROLE = user.role;

  // 1b. Settings from js/core/config.js (demo mode and auto logout)
  var DEMO = false;
  try { await loadScript(ROOT + 'js/core/config.js'); DEMO = !!(window.APP_CONFIG && window.APP_CONFIG.DEMO_MODE); } catch (e) { DEMO = false; }
  var CFG = window.APP_CONFIG || {};
  Auth.watch({ root: ROOT, idleMinutes: CFG.IDLE_LOGOUT_MINUTES, warnSeconds: CFG.IDLE_WARNING_SECONDS });
  if (DEMO && !(await DB.getSetting('demoSeeded', false))) {
    try { await loadScript(ROOT + 'js/core/demo.js'); await Demo.seed(); location.reload(); return; }
    catch (e) { console.error('Demo data could not be loaded:', e); await DB.setSetting('demoSeeded', 'error'); }
  }

  // 2. Role check for this page (pages not in the menu are open to any logged-in user)
  var need = null;
  MENU.forEach(function (m) {
    if (m.id === PAGE) need = m.roles;
    (m.items || []).forEach(function (i) { if (i[0] === PAGE) need = m.roles; });
  });
  if (need && need.indexOf(ROLE) < 0) {
    sessionStorage.setItem('tms_denied', '1');
    location.replace(ROOT + 'pages/dashboard.html');
    return;
  }

  function link(id, label, path) {
    if (READY.indexOf(id) < 0) return '<a class="soon" title="Coming soon">' + label + '<em>soon</em></a>';
    return '<a href="' + ROOT + 'pages/' + path + '"' + (id === PAGE ? ' class="active"' : '') + '>' + label + '</a>';
  }
  var menu = MENU.filter(function (m) { return m.roles.indexOf(ROLE) >= 0 && (!m.demo || DEMO); }).map(function (m) {
    if (!m.items) return link(m.id, m.label, m.path);
    var open = m.items.some(function (i) { return i[0] === PAGE; }) ? ' open' : '';
    return '<details' + open + '><summary>' + m.label + '</summary>' +
      m.items.map(function (i) { return link(i[0], i[1], i[2]); }).join('') + '</details>';
  }).join('');

  var content = document.getElementById('page-content');
  var shell = document.createElement('div');
  shell.className = 'app';
  shell.innerHTML =
    '<div class="overlay"></div>' +
    '<aside class="sidebar"><div class="brand"><div class="logo">+</div><div><b class="sname"></b><small class="saddr"></small></div></div>' +
    '<nav class="menu">' + menu + '</nav></aside>' +
    '<div class="main-wrap"><header class="topbar"><button class="menu-btn" aria-label="Menu">&#9776;</button>' +
    '<div class="store"><b>' + (B.dataset.title || '') + '</b><small class="tstore"></small></div>' +
    '<div class="user"><div class="avatar"></div><div class="who"><b class="uname"></b><small class="urole"></small></div>' +
    '<button class="btn btn-outline logout">Logout</button></div></header></div>';
  document.body.prepend(shell);
  shell.querySelector('.sname').textContent = STORE.name;
  shell.querySelector('.saddr').textContent = STORE.address;
  shell.querySelector('.tstore').textContent = STORE.address ? (STORE.name + ' | ' + STORE.address) : STORE.name;
  shell.querySelector('.avatar').textContent = (user.name || '?').charAt(0).toUpperCase();
  shell.querySelector('.uname').textContent = user.name;
  shell.querySelector('.urole').textContent = ROLE === 'owner' ? 'Owner' : 'Staff';
  content.classList.add('content');
  shell.querySelector('.main-wrap').appendChild(content);

  // Message shown after a staff member tried to open an owner-only page
  if (sessionStorage.getItem('tms_denied')) {
    sessionStorage.removeItem('tms_denied');
    var note = document.createElement('div');
    note.className = 'notice';
    note.textContent = 'You do not have access to that page.';
    content.prepend(note);
  }
  // Owner-only blocks (e.g. profit) are removed for staff
  if (ROLE !== 'owner') document.querySelectorAll('[data-owner-only]').forEach(function (e) { e.remove(); });

  shell.querySelector('.logout').onclick = async function () { await Auth.logout(); location.replace(ROOT + 'pages/auth/login.html'); };
  // Mobile menu
  var sb = shell.querySelector('.sidebar'), ov = shell.querySelector('.overlay');
  function toggle(open) { sb.classList.toggle('open', open); ov.classList.toggle('show', open); }
  shell.querySelector('.menu-btn').onclick = function () { toggle(!sb.classList.contains('open')); };
  ov.onclick = function () { toggle(false); };
})();
