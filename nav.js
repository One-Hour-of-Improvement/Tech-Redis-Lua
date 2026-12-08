(function () {
  'use strict';
  var mount = document.getElementById('site-nav');
  if (!mount) return;
  var path = (window.location.pathname || '').replace(/\\/g, '/');
  var currentFile = path.split('/').pop() || 'index.html';

  var LABS = [
    { file: 'lua-in-redis-guide.html', badge: 'LAB 1', title: 'Lua & Embedded VM Inside Redis', desc: 'Single-thread atomicity, EVAL vs. EVALSHA & safe rules' },
    { file: 'lua-production-patterns.html', badge: 'LAB 2', title: '3 Production Lua Patterns (Interactive)', desc: 'GCRA Rate Limit, Flash-Sale Stock DECR & Safe Lock Unlock' }
  ];

  var anyLabActive = LABS.some(function (l) { return l.file === currentFile; });
  function renderItems(list) {
    return list.map(function (item) {
      var active = item.file === currentFile;
      return '<a class="site-dd-item' + (active ? ' active' : '') + '" href="' + item.file + '">' +
        '<span class="site-dd-item-title"><span class="site-dd-badge">' + item.badge + '</span> ' + item.title + '</span>' +
        '<span class="site-dd-item-desc">' + item.desc + '</span></a>';
    }).join('');
  }

  mount.className = 'site-nav no-print';
  mount.innerHTML =
    '<div class="site-nav-inner">' +
      '<a class="site-brand" href="index.html"><span class="site-brand-dot"></span><span>Redis &amp; Lua</span><span class="site-brand-sub">&middot; Atomic Scripting</span></a>' +
      '<nav class="site-nav-menus" aria-label="Primary navigation">' +
        '<a class="site-nav-link' + (currentFile === 'index.html' ? ' active' : '') + '" href="index.html">Hub</a>' +
        '<div class="site-dd" data-dd="labs">' +
          '<button type="button" class="site-dd-trigger' + (anyLabActive ? ' active' : '') + '" aria-expanded="false" aria-haspopup="true">Field Guides &amp; Labs <span class="site-dd-caret">&#9662;</span></button>' +
          '<div class="site-dd-menu" role="menu">' + renderItems(LABS) + '</div>' +
        '</div>' +
      '</nav>' +
      '<div class="site-nav-actions">' +
        '<button type="button" class="site-action-btn" id="siteThemeBtn">Theme: Light</button>' +
        '<button type="button" class="site-action-btn primary" id="sitePrintBtn">Print / PDF</button>' +
      '</div>' +
    '</div>';

  var dropdowns = mount.querySelectorAll('.site-dd');
  function closeAll() { dropdowns.forEach(function (dd) { dd.classList.remove('open'); dd.querySelector('.site-dd-trigger').setAttribute('aria-expanded', 'false'); }); }
  dropdowns.forEach(function (dd) {
    var btn = dd.querySelector('.site-dd-trigger');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var wasOpen = dd.classList.contains('open');
      closeAll();
      if (!wasOpen) { dd.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); }
    });
  });
  document.addEventListener('click', function (e) { if (!mount.contains(e.target)) closeAll(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });
  document.getElementById('sitePrintBtn').addEventListener('click', function () { window.print(); });

  var root = document.documentElement, themeBtn = document.getElementById('siteThemeBtn'), KEY = 'redis-lua-theme';
  function apply(t) {
    var m = (t === 'dark') ? 'dark' : 'light';
    root.setAttribute('data-theme', m);
    try { localStorage.setItem(KEY, m); } catch (e) {}
    themeBtn.textContent = m === 'dark' ? 'Theme: Dark' : 'Theme: Light';
  }
  var init = 'light';
  try { var s = localStorage.getItem(KEY); if (s === 'dark' || s === 'light') init = s; } catch (e) {}
  apply(init);
  themeBtn.addEventListener('click', function () { apply(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });
})();
