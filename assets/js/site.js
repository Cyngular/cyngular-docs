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

// ---------- Page enhancements (visual only) ----------
(function () {
  var prose = document.querySelector('.prose');
  if (!prose) return;
  var headings = Array.prototype.slice.call(prose.querySelectorAll('h2[id], h3[id]'));

  // "On this page" table of contents (built from the original heading text)
  var toc = document.querySelector('[data-toc]');
  if (toc && headings.length >= 3) {
    var list = toc.querySelector('.toc-list');
    headings.forEach(function (h) {
      var li = document.createElement('li');
      li.className = 'toc-' + h.tagName.toLowerCase();
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent.trim().replace(/^Step\s+(\d+)\s*[:\-–—]\s*/i, '$1. ');
      li.appendChild(a);
      list.appendChild(li);
    });
    toc.hidden = false;

    var links = list.querySelectorAll('a');
    var ticking = false;
    function spy() {
      ticking = false;
      var current = 0;
      for (var i = 0; i < headings.length; i++) {
        if (headings[i].getBoundingClientRect().top < 140) current = i; else break;
      }
      links.forEach(function (a, i) { a.classList.toggle('is-current', i === current); });
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(spy); }
    }, { passive: true });
    spy();
  }

  // Step badges + "Run on" tags
  var part = null;
  headings.forEach(function (h) {
    if (h.tagName === 'H2') {
      var t = h.textContent;
      part = /^Part \d+/i.test(t) ? (/Domain Controller/i.test(t) ? 'dc' : /Collector/i.test(t) ? 'collector' : null) : null;
      var pm = t.match(/^\s*(Part\s+\d+)\s*[:\-–—]\s*(.+)$/i);
      if (pm) {
        h.classList.add('part');
        h.innerHTML = '';
        var eyebrow = document.createElement('span');
        eyebrow.className = 'part-eyebrow' + (part ? ' part-' + part : '');
        eyebrow.textContent = pm[1];
        var ptitle = document.createElement('span');
        ptitle.className = 'part-title';
        ptitle.textContent = pm[2];
        h.appendChild(eyebrow);
        h.appendChild(ptitle);
      }
      return;
    }
    var m = h.textContent.match(/^\s*Step\s+(\d+)\s*[:\-–—]\s*(.+)$/i);
    if (!m) return;
    h.classList.add('step');
    h.innerHTML = '';
    var num = document.createElement('span');
    num.className = 'step-num';
    num.textContent = m[1];
    var title = document.createElement('span');
    title.textContent = m[2];
    h.appendChild(num);
    h.appendChild(title);
    if (part) {
      var tag = document.createElement('span');
      tag.className = 'run-on run-' + part;
      tag.textContent = 'Run on: ' + (part === 'dc' ? 'Domain Controller' : 'Collector');
      h.appendChild(tag);
    }
  });

  // Group each step heading with its content into a block (stepper layout)
  prose.querySelectorAll('h3.step').forEach(function (h) {
    var block = document.createElement('section');
    block.className = 'step-block';
    h.parentNode.insertBefore(block, h);
    var node = h;
    while (node) {
      var next = node.nextSibling;
      block.appendChild(node);
      node = next;
      if (node && node.nodeType === 1 && /^H[1-3]$/.test(node.tagName)) break;
    }
  });

  // Hover "#" anchor links on headings
  headings.forEach(function (h) {
    var a = document.createElement('a');
    a.className = 'heading-anchor';
    a.href = '#' + h.id;
    a.setAttribute('aria-label', 'Link to this section');
    a.textContent = '#';
    h.appendChild(a);
  });

  // Callouts: Important / Warning vs Note / Tip
  prose.querySelectorAll('blockquote').forEach(function (bq) {
    var s = bq.querySelector('p:first-child > strong:first-child');
    if (!s) return;
    var t = s.textContent.trim().toLowerCase();
    if (/^(important|warning|caution)/.test(t)) bq.classList.add('callout', 'callout-warning');
    else if (/^(note|tip|info)/.test(t)) bq.classList.add('callout', 'callout-note');
  });

  // Inline labels: Purpose / Verification / Expected result / ...
  var labelTypes = [
    [/^(verification|expected result|resolution|end state)/i, 'label-success'],
    [/^(symptom|diagnosis)/i, 'label-warning'],
    [/^(purpose|goal|high-level flow|why)/i, 'label-info']
  ];
  prose.querySelectorAll('p > strong:first-child').forEach(function (s) {
    var p = s.parentNode;
    if (p.closest('blockquote, td, th, li')) return;
    if (p.firstChild !== s) return;
    var t = s.textContent.trim();
    if (!/:$/.test(t) && !/^why .+\?$/i.test(t)) return;
    for (var i = 0; i < labelTypes.length; i++) {
      if (labelTypes[i][0].test(t)) {
        p.classList.add('labeled');
        s.classList.add('label', labelTypes[i][1]);
        s.textContent = t.replace(/:$/, '');
        var body = document.createElement('span');
        body.className = 'labeled-body';
        while (s.nextSibling) body.appendChild(s.nextSibling);
        if (body.firstChild && body.firstChild.nodeType === 3) body.firstChild.textContent = body.firstChild.textContent.replace(/^\s+/, '');
        p.appendChild(body);
        return;
      }
    }
  });

  // Code block language labels
  var langNames = { powershell: 'PowerShell', ps1: 'PowerShell', xml: 'XML', bash: 'Bash', shell: 'Shell', sh: 'Shell', json: 'JSON', yaml: 'YAML', cmd: 'CMD', batch: 'CMD' };
  prose.querySelectorAll('.code-wrap').forEach(function (wrap) {
    var host = wrap.closest('[class*="language-"]');
    if (!host) return;
    var m = host.className.match(/language-([\w-]+)/);
    if (!m || !langNames[m[1]]) return;
    var label = document.createElement('span');
    label.className = 'code-lang';
    label.textContent = langNames[m[1]];
    wrap.classList.add('has-lang');
    wrap.appendChild(label);
  });
})();

// ---------- Polish: collapsible TOC + code scroll fade ----------
(function () {
  // Collapsible TOC (only on long pages)
  var list = document.querySelector('[data-toc] .toc-list');
  if (list && list.querySelectorAll('.toc-h3').length > 8) {
    var items = Array.prototype.slice.call(list.children);
    var parentOf = [];
    var lastH2 = -1;
    items.forEach(function (li, i) {
      if (li.classList.contains('toc-h2')) lastH2 = i;
      parentOf[i] = li.classList.contains('toc-h2') ? i : lastH2;
    });
    function sync() {
      var cur = list.querySelector('a.is-current');
      var curIdx = cur ? items.indexOf(cur.parentNode) : 0;
      var section = parentOf[curIdx];
      items.forEach(function (li, i) {
        li.classList.toggle('is-collapsed', li.classList.contains('toc-h3') && parentOf[i] !== section);
      });
    }
    var pending = false;
    window.addEventListener('scroll', function () {
      if (!pending) { pending = true; requestAnimationFrame(function () { pending = false; sync(); }); }
    }, { passive: true });
    sync();
  }

  // Fade on the right edge of horizontally scrollable code blocks
  var wraps = document.querySelectorAll('.prose .code-wrap');
  function check(wrap) {
    var pre = wrap.querySelector('pre');
    var scrollable = pre.scrollWidth > pre.clientWidth + 1;
    wrap.classList.toggle('is-scrollable', scrollable);
    wrap.classList.toggle('at-end', scrollable && pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 2);
  }
  wraps.forEach(function (wrap) {
    var pre = wrap.querySelector('pre');
    if (!pre) return;
    pre.addEventListener('scroll', function () { check(wrap); }, { passive: true });
    check(wrap);
  });
  window.addEventListener('resize', function () { wraps.forEach(check); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { wraps.forEach(check); });
})();

// ---------- Numbered procedures outside step blocks use the stepper style ----------
(function () {
  document.querySelectorAll('.prose > ol').forEach(function (ol) {
    ol.classList.add('ol-steps');
  });
})();
