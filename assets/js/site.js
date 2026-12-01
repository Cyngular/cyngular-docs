(function () {
  var root = document.documentElement;

  // Theme toggle (light is the default)
  var themeBtn = document.querySelector('[data-theme-toggle]');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('cyngular-theme', next); } catch (e) {}
    });
  }

  // Mobile navigation
  var menuBtn = document.querySelector('[data-menu-toggle]');
  var scrim = document.querySelector('[data-scrim]');
  function setNav(open) {
    document.body.classList.toggle('nav-open', open);
    if (menuBtn) menuBtn.setAttribute('aria-expanded', String(open));
  }
  if (menuBtn) menuBtn.addEventListener('click', function () { setNav(!document.body.classList.contains('nav-open')); });
  if (scrim) scrim.addEventListener('click', function () { setNav(false); });

  // Wrap tables for horizontal scrolling and rounded borders
  document.querySelectorAll('.prose table').forEach(function (table) {
    var wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });

  // Copy buttons on code blocks
  document.querySelectorAll('.prose pre').forEach(function (pre) {
    var wrap = document.createElement('div');
    wrap.className = 'code-wrap';
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', function () {
      var text = pre.innerText.replace(/\n$/, '');
      navigator.clipboard.writeText(text).then(function () {
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = 'Copy'; }, 1500);
      });
    });
    wrap.appendChild(btn);
  });
})();

// ---------- Search ----------
(function () {
  var box = document.querySelector('[data-search]');
  if (!box) return;
  var input = box.querySelector('[data-search-input]');
  var panel = box.querySelector('[data-search-results]');
  var kbd = box.querySelector('.search-kbd');
  var index = null;
  var loading = null;
  var active = -1;

  if (kbd && !/Mac|iPhone|iPad/.test(navigator.platform)) kbd.textContent = 'Ctrl K';

  function load() {
    if (index) return Promise.resolve(index);
    if (!loading) {
      loading = fetch(box.getAttribute('data-index'))
        .then(function (r) { return r.json(); })
        .then(function (data) { index = data; return data; })
        .catch(function () { index = []; return index; });
    }
    return loading;
  }

  function esc(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function highlight(text, terms) {
    return esc(text).replace(new RegExp('(' + terms.map(function (t) { return escRe(esc(t)); }).join('|') + ')', 'gi'), '<mark>$1</mark>');
  }

  function snippet(text, terms) {
    var lower = text.toLowerCase();
    var pos = -1;
    for (var i = 0; i < terms.length && pos < 0; i++) pos = lower.indexOf(terms[i]);
    if (pos < 0) return text.slice(0, 140);
    var start = Math.max(0, pos - 50);
    var out = text.slice(start, start + 160);
    return (start > 0 ? '… ' : '') + out + (start + 160 < text.length ? ' …' : '');
  }

  function search(q) {
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return index.map(function (e) {
      var title = e.title.toLowerCase(), heading = e.heading.toLowerCase(), text = e.text.toLowerCase();
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], s = 0;
        if (title.indexOf(t) > -1) s += 10;
        if (heading.indexOf(t) > -1) s += 6;
        if (text.indexOf(t) > -1) s += 1;
        if (!s) return null;
        score += s;
      }
      return { entry: e, score: score };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, 8).map(function (r) {
      return { entry: r.entry, terms: terms };
    });
  }

  function render(results) {
    active = results.length ? 0 : -1;
    if (!input.value.trim()) { panel.hidden = true; panel.innerHTML = ''; return; }
    if (!results.length) {
      panel.innerHTML = '<div class="search-empty">No results for “' + esc(input.value.trim()) + '”</div>';
    } else {
      panel.innerHTML = results.map(function (r, i) {
        var e = r.entry;
        var title = highlight(e.title, r.terms) + (e.heading ? '<span class="sep">›</span>' + highlight(e.heading, r.terms) : '');
        return '<a class="search-result' + (i === 0 ? ' is-active' : '') + '" role="option" href="' + esc(e.url) + '">' +
          '<div class="search-result-title">' + title + '</div>' +
          (e.text ? '<div class="search-result-snippet">' + highlight(snippet(e.text, r.terms), r.terms) + '</div>' : '') +
          '</a>';
      }).join('');
    }
    panel.hidden = false;
  }

  function setActive(i) {
    var items = panel.querySelectorAll('.search-result');
    if (!items.length) return;
    active = (i + items.length) % items.length;
    items.forEach(function (el, n) { el.classList.toggle('is-active', n === active); });
    items[active].scrollIntoView({ block: 'nearest' });
  }

  input.addEventListener('focus', load);
  input.addEventListener('input', function () {
    var q = input.value;
    load().then(function () { if (input.value === q) render(search(q)); });
  });
  input.addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); setActive(active + 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActive(active - 1); }
    else if (ev.key === 'Enter') {
      var items = panel.querySelectorAll('.search-result');
      if (items[active]) { ev.preventDefault(); window.location.href = items[active].getAttribute('href'); }
    } else if (ev.key === 'Escape') {
      input.value = ''; render([]); input.blur();
    }
  });

  document.addEventListener('keydown', function (ev) {
    var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((ev.key === 'k' && (ev.metaKey || ev.ctrlKey)) || (ev.key === '/' && !typing)) {
      ev.preventDefault();
      input.focus();
      input.select();
    }
  });
  document.addEventListener('click', function (ev) {
    if (!box.contains(ev.target)) panel.hidden = true;
  });
  input.addEventListener('focus', function () { if (input.value.trim() && panel.innerHTML) panel.hidden = false; });
})();
