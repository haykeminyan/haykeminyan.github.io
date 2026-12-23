/* Vim and Emacs keys for the whole page. A visitor picks one in the terminal's
   title bar (or types vim / emacs); the choice is remembered. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasKeyboard = window.matchMedia('(hover: hover)').matches; // best guess: touch screens skip the key list
  var term = document.getElementById('cmdInput');
  var line = document.getElementById('modeline');
  var stateEl = document.getElementById('modeState');
  var fileEl = document.getElementById('modeFile');
  var posEl = document.getElementById('modePos');
  var openBtn = document.getElementById('modeCmd');
  var form = document.getElementById('minibuffer');
  var label = document.getElementById('miniLabel');
  var mini = document.getElementById('miniInput');
  var keysEl = document.getElementById('modeKeys');
  var hint = document.getElementById('keyHint');
  var buttons = Array.from(document.querySelectorAll('[data-keys-mode]'));
  var sections = Array.from(document.querySelectorAll('main section'));

  var MODES = {
    vim: {
      hint: 'i to type, Esc to leave',
      command: ':', search: '/',
      keys: [['j k', 'down, up'], ['d u', 'half a page'], ['gg G', 'top, bottom'], ['} {', 'next, previous section'],
        ['/ n N', 'search, next, previous'], ['?', 'show or hide this list'], ['i Esc', 'terminal, back to normal'], [':', 'run a command, e.g. :snake'], [':q', 'yes, you can exit']]
    },
    emacs: {
      hint: '/ to type, C-g to leave',
      command: 'M-x ', search: 'I-search: ',
      keys: [['n p', 'down, up (also C-n C-p)'], ['C-v M-v', 'page down, up'], ['M-< M->', 'top, bottom'], ['M-} M-{', 'next, previous section'],
        ['C-s C-r', 'search, previous match'], ['?', 'show or hide this list'], ['/ C-g', 'terminal, quit'], ['M-x', 'run a command, e.g. M-x snake'], ['C-x C-c', 'exit']]
    }
  };

  function mode() { return Object.hasOwn(MODES, root.dataset.keys || '') ? root.dataset.keys : null; }

  /* ---------- switching ---------- */
  function setMode(name, showKeys) {
    if (name) root.dataset.keys = name; else delete root.dataset.keys;
    try {
      if (name) localStorage.setItem('keys', name); else localStorage.removeItem('keys');
    } catch (e) { /* storage blocked */ }
    pending = '';
    closeMini();
    clearSearch();
    term.blur();
    apply(showKeys);
  }
  function apply(showKeys) {
    var name = mode(), m = MODES[name];
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.keysMode === name)); });
    line.hidden = !m;
    keysEl.hidden = !(m && showKeys && hasKeyboard);
    hint.textContent = m ? m.hint : 'press / to focus';
    if (!m) return;
    openBtn.textContent = m.command.trim();
    keysEl.textContent = '';
    m.keys.forEach(function (k) {
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k[0];
      dd.textContent = k[1];
      keysEl.append(dt, dd);
    });
    status();
  }
  function status() {
    var name = mode();
    if (!name) return;
    var typing = document.activeElement === term;
    var max = root.scrollHeight - window.innerHeight, y = window.scrollY;
    var where = y < 4 ? 'Top' : y > max - 4 ? 'Bot' : Math.round(y / max * 100) + '%';
    var current = 'index.html';
    sections.forEach(function (s) { if (s.getBoundingClientRect().top < window.innerHeight * 0.4) current = s.id; });
    stateEl.textContent = name === 'vim' ? (typing ? '-- INSERT --' : '-- NORMAL --') : '-UUU:%%--F1';
    fileEl.textContent = name === 'vim' ? current + ' [RO]' : current + '  (' + (typing ? 'Shell' : 'View') + ')';
    posEl.textContent = where;
  }
  function message(text) { fileEl.textContent = text; }

  /* ---------- moving ---------- */
  function scrollBy(px, smooth) {
    window.scrollBy({ top: px, behavior: smooth && !reduceMotion ? 'smooth' : 'instant' });
  }
  function scrollToY(y) { window.scrollTo({ top: y, behavior: reduceMotion ? 'instant' : 'smooth' }); }
  function jump(y) { window.scrollTo({ top: y, behavior: 'instant' }); }
  function section(step) {
    var tops = sections.map(function (s) { return s.getBoundingClientRect().top - 16; });
    var next = step > 0
      ? tops.find(function (t) { return t > 8; })
      : tops.filter(function (t) { return t < -8; }).pop();
    if (next !== undefined) scrollToY(window.scrollY + next);
    else if (step < 0) scrollToY(0);
  }

  /* ---------- search ---------- */
  var matches = [], at = -1;
  function clearSearch() {
    matches = [];
    at = -1;
    if (window.CSS && CSS.highlights) CSS.highlights.delete('search');
    window.getSelection().removeAllRanges();
  }
  function search(text) {
    clearSearch();
    if (!text) return;
    var needle = text.toLowerCase(), node, i;
    var walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
    while ((node = walker.nextNode())) {
      var hay = node.data.toLowerCase();
      for (i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) {
        var range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + needle.length);
        matches.push(range);
      }
    }
    if (!matches.length) return message((mode() === 'vim' ? 'E486: Pattern not found: ' : 'Failing I-search: ') + text);
    if (window.CSS && CSS.highlights) CSS.highlights.set('search', new Highlight(...matches));
    step(1);
  }
  function step(dir) {
    if (!matches.length) return;
    at = (at + dir + matches.length) % matches.length;
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(matches[at]);
    var box = matches[at].getBoundingClientRect();
    window.scrollBy({ top: box.top - window.innerHeight * 0.35, behavior: 'instant' });
    status();
    message('match ' + (at + 1) + ' of ' + matches.length);
    messageUntil = performance.now() + 200; // the scroll above must not wipe it
  }

  /* ---------- command line / minibuffer ---------- */
  var miniKind = null, messageUntil = 0;
  function openMini(kind) {
    miniKind = kind;
    label.textContent = MODES[mode()][kind];
    mini.value = '';
    form.hidden = false;
    line.classList.add('busy');
    mini.focus({ preventScroll: true });
  }
  function closeMini() {
    miniKind = null;
    form.hidden = true;
    line.classList.remove('busy');
    mini.blur();
  }
  function command(text) {
    var words = text.trim().split(/\s+/), first = words[0], rest = words.slice(1).join(' ');
    if (!first) return;
    if (mode() === 'vim') {
      if (/^(q|qa|wq|x)!?$/.test(first)) return quit();
      if (/^w!?$/.test(first)) return message("E45: 'readonly' option is set");
      if (/^noh(lsearch)?$/.test(first)) { clearSearch(); return status(); }
      if (/^(h|help)$/.test(first)) { keysEl.hidden = false; return; }
      if (first === 'e' || first === 'edit') return rest && window.Terminal.run(rest);
      if (/^colo(rscheme)?$/.test(first)) return window.Terminal.run('theme ' + rest);
      if (first[0] === '!') return window.Terminal.run(text.trim().slice(1));
    } else {
      if (first === 'save-buffers-kill-terminal') return quit();
      if (first === 'butterfly') return message('Amazing physics going on...');
      if (first === 'describe-bindings') { keysEl.hidden = false; return; }
      if (first === 'load-theme') return window.Terminal.run('theme ' + rest);
    }
    window.Terminal.run(text);
  }
  function quit() {
    var name = mode();
    setMode(null);
    window.Terminal.print(name === 'vim' ? 'You exited vim. Some people never manage that.' : 'Emacs closed. Your operating system is now just a browser.', 'out-dim');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var kind = miniKind, text = mini.value;
    closeMini();
    if (kind === 'search') search(text); else command(text);
  });
  mini.addEventListener('keydown', function (e) {
    var cancel = e.key === 'Escape' || (e.ctrlKey && (e.key === 'g' || e.key === 'c')) || (e.key === 'Backspace' && !mini.value);
    if (cancel) { e.preventDefault(); closeMini(); status(); }
    else if (e.ctrlKey && e.key === 's' && miniKind === 'search') { e.preventDefault(); form.requestSubmit(); }
  });
  openBtn.addEventListener('click', function () { openMini('command'); });

  /* ---------- keys ---------- */
  var pending = '';

  function vimKey(e) {
    if (e.metaKey || e.altKey) return false;
    if (e.ctrlKey) {
      if (e.key === 'd') scrollBy(window.innerHeight / 2, true);
      else if (e.key === 'u') scrollBy(-window.innerHeight / 2, true);
      else return false;
      return true;
    }
    var chord = pending + e.key;
    pending = '';
    if (chord === 'gg') jump(0);
    else if (chord === 'ZZ') quit();
    else if (e.key === 'g' || e.key === 'Z') pending = e.key;
    else if (e.key === 'j') scrollBy(60);
    else if (e.key === 'k') scrollBy(-60);
    else if (e.key === 'd') scrollBy(window.innerHeight / 2, true);
    else if (e.key === 'u') scrollBy(-window.innerHeight / 2, true);
    else if (e.key === 'G') jump(root.scrollHeight);
    else if (e.key === '}') section(1);
    else if (e.key === '{') section(-1);
    else if (e.key === '/') openMini('search');
    else if (e.key === ':') openMini('command');
    else if (e.key === 'n') step(1);
    else if (e.key === 'N') step(-1);
    else if (e.key === 'i' || e.key === 'a') window.Terminal.focus();
    else if (e.key === '?') keysEl.hidden = !keysEl.hidden;
    else if (e.key === 'Escape') { keysEl.hidden = true; clearSearch(); status(); }
    else return false;
    return true;
  }

  function emacsKey(e) {
    if (e.metaKey) return false;
    if (e.altKey) {
      // e.code, because Option on a Mac turns these letters into symbols
      if (e.code === 'KeyX') openMini('command');
      else if (e.code === 'KeyV') scrollBy(-window.innerHeight * 0.85, true);
      else if (e.shiftKey && e.code === 'Comma' || e.key === '<') jump(0);
      else if (e.shiftKey && e.code === 'Period' || e.key === '>') jump(root.scrollHeight);
      else if (e.shiftKey && e.code === 'BracketRight' || e.key === '}') section(1);
      else if (e.shiftKey && e.code === 'BracketLeft' || e.key === '{') section(-1);
      else return false;
      return true;
    }
    if (e.ctrlKey) {
      if (e.key === 'x') { pending = 'C-x'; return false; } // cutting still works
      var chord = pending;
      if (e.key !== 'Control') pending = '';
      if (e.key === 'c' && chord === 'C-x') quit();
      else if (e.key === 'n') scrollBy(60);
      else if (e.key === 'p') scrollBy(-60);
      else if (e.key === 'v') scrollBy(window.innerHeight * 0.85, true);
      else if (e.key === 's') { if (matches.length) step(1); else openMini('search'); }
      else if (e.key === 'r' && matches.length) step(-1);
      else if (e.key === 'h') keysEl.hidden = !keysEl.hidden;
      else if (e.key === 'g') { keysEl.hidden = true; clearSearch(); message('Quit'); }
      else return false;
      return true;
    }
    if (e.key === 'n') scrollBy(60);
    else if (e.key === 'p') scrollBy(-60);
    else if (e.key === '?') keysEl.hidden = !keysEl.hidden;
    else if (e.key === 'Escape') { keysEl.hidden = true; clearSearch(); status(); }
    else return false;
    return true;
  }

  // readline-style editing in the terminal prompt; Macs do most of this already
  var killed = '';
  function emacsPrompt(e) {
    if (e.altKey && e.code === 'KeyX') { openMini('command'); return true; }
    if (!e.ctrlKey || e.metaKey || e.altKey) return false;
    var pos = term.selectionStart, value = term.value;
    if (e.key === 'g') term.blur();
    else if (e.key === 'a') term.setSelectionRange(0, 0);
    else if (e.key === 'e') term.setSelectionRange(value.length, value.length);
    else if (e.key === 'k') { killed = value.slice(pos); term.value = value.slice(0, pos); }
    else if (e.key === 'y') term.setRangeText(killed, pos, term.selectionEnd, 'end');
    else if (e.key === 'p' || e.key === 'n') {
      term.dispatchEvent(new KeyboardEvent('keydown', { key: e.key === 'p' ? 'ArrowUp' : 'ArrowDown', bubbles: true }));
    } else return false;
    return true;
  }

  document.addEventListener('keydown', function (e) {
    var name = mode();
    if (!name || e.defaultPrevented || e.isComposing || e.target === mini) return;
    var handled = e.target === term ? name === 'emacs' && emacsPrompt(e) : name === 'vim' ? vimKey(e) : emacsKey(e);
    if (handled) e.preventDefault();
  });

  buttons.forEach(function (b) {
    b.addEventListener('click', function () { setMode(mode() === b.dataset.keysMode ? null : b.dataset.keysMode, true); });
  });
  document.addEventListener('pointerdown', function () { keysEl.hidden = true; });
  window.addEventListener('scroll', function () { if (performance.now() > messageUntil) status(); }, { passive: true });
  term.addEventListener('focus', status);
  term.addEventListener('blur', status);

  window.Editor = { set: function (name) { setMode(name, true); }, mode: mode };
  apply(false);
})();
