(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;
  var PROMPT = 'hayk@eminyan:~$';
  var EMAIL = 'ibhayk@gmail.com';
  var CV = document.getElementById('cvLink').href;

  var body = document.getElementById('termBody');
  var out = document.getElementById('termOut');
  var form = document.getElementById('cmdLine');
  var input = document.getElementById('cmdInput');

  /* ---------- output ---------- */
  function print(text, cls) {
    var div = document.createElement('div');
    div.className = 'line ' + (cls || 'out-hi');
    div.textContent = text;
    out.appendChild(div);
    body.scrollTop = body.scrollHeight;
    return div;
  }
  function printCommand(cmd) {
    var div = print('', 'cmd-echo');
    var p = document.createElement('span');
    p.className = 'prompt';
    p.textContent = PROMPT + ' ';
    var c = document.createElement('span');
    c.textContent = cmd;
    div.append(p, c);
    return c;
  }

  /* ---------- the page as a filesystem ---------- */
  var FILES = {
    'about.md': 'about', 'stack': 'stack', 'projects': 'projects',
    'experience.log': 'experience', 'contact.json': 'contact', 'cv.pdf': 'cv'
  };
  function resolveFile(name) {
    name = name.replace(/^\.?\//, '').replace(/\/$/, '');
    if (Object.hasOwn(FILES, name)) return FILES[name];
    return Object.keys(FILES).map(function (f) { return FILES[f]; }).indexOf(name) >= 0 ? name : null;
  }
  function jump(id) {
    document.getElementById(id).scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }
  function readSection(id) {
    var content = document.querySelector('#' + id + ' .content');
    var rows = Array.from(content.querySelectorAll('.log li, .kv dt')).map(function (el) {
      if (el.tagName === 'LI') return '* ' + el.children[0].textContent.padEnd(13) + el.children[1].textContent;
      var dd = el.nextElementSibling;
      return el.textContent.padEnd(11) + (dd.querySelector('a') || dd).textContent;
    });
    return rows.length ? rows.join('\n') : content.innerText.replace(/\n{3,}/g, '\n\n').trim();
  }
  function openUrl(url) { window.open(url, '_blank', 'noopener'); }

  /* ---------- themes ---------- */
  var THEMES = ['phosphor', 'amber', 'ice'];
  function currentTheme() { 
    var name = document.documentElement.dataset.theme;
    return THEMES.indexOf(name) >= 0 ? name : 'phosphor';
  }
  function setTheme(name) {
    document.documentElement.dataset.theme = name;
    try { localStorage.setItem('theme', name); } catch (e) { /* storage blocked */ }
    window.Massis.repaint();
  }

  function clock(zone) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(new Date());
  }

  /* ---------- commands ---------- */
  var COMMANDS = {
    help: { about: 'this list', run: function () {
      var names = Object.keys(COMMANDS).filter(function (n) { return COMMANDS[n].about; });
      print(names.map(function (n) { return n.padEnd(11) + COMMANDS[n].about; }).join('\n'));
      print('Section names (about, stack, cv…) jump there. Tab completes, ↑ recalls.', 'out-dim');
    } },
    ls: { about: 'list files', run: function () {
      print(Object.keys(FILES).map(function (f) { return /\./.test(f) ? f : f + '/'; }).join('   '));
    } },
    cat: { about: 'print a file, e.g. cat about.md', run: function (args) {
      if (!args[0]) return print('usage: cat <file>', 'out-dim');
      var id = resolveFile(args[0]);
      if (!id) return print('cat: ' + args[0] + ': No such file or directory', 'out-err');
      print(readSection(id));
    } },
    neofetch: { about: 'system summary', run: neofetch },
    massis: { about: 'flip | yerevan | reversed | dawn | day | dusk | night', run: function (args) {
      var arg = args[0] || 'flip';
      if (arg === 'flip') arg = window.Massis.flip();
      else if (arg === 'yerevan' || arg === 'reversed') window.Massis.look(arg);
      else if (window.Massis.phases.indexOf(arg) >= 0) {
        window.Massis.phase(arg);
        return print('light set to ' + arg);
      } else return print('massis: unknown option ' + arg, 'out-err');
      print(arg === 'reversed' ? 'Massis left, Sis right: the reversed view' : 'Sis left, Massis right: the view from Yerevan');
    } },
    theme: { about: THEMES.join(' | '), run: function (args) {
      var name = args[0] || THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
      if (THEMES.indexOf(name) < 0) return print('theme: pick one of ' + THEMES.join(', '), 'out-err');
      setTheme(name);
      print('theme set to ' + name);
    } },
    snake: { about: 'play a round', run: snake },
    date: { about: 'time in Porto and Yerevan', run: function () {
      print('Porto    ' + clock('Europe/Lisbon') + '\nYerevan  ' + clock('Asia/Yerevan'));
    } },
    history: { about: 'commands so far', run: function () {
      print(history.map(function (h, i) { return String(i + 1).padStart(3) + '  ' + h; }).join('\n'));
    } },
    clear: { about: 'clean the screen', run: function () { out.textContent = ''; } },
    whoami: { run: function () { print('Hayk Eminyan, Python backend engineer, Porto PT'); } },
    pwd: { run: function () { print('/home/hayk'); } },
    echo: { run: function (args, raw) { print(raw.replace(/^echo\s*/i, '').replace(/^\$status$/i, 'available for contract & full-time backend roles')); } },
    git: { run: function (args) {
      if (args[0] !== 'log') return print('git: try git log', 'out-dim');
      print(readSection('experience'));
    } },
    sudo: { run: function (args) {
      if (args.join(' ').indexOf('hire') !== 0) return print('hayk is not in the sudoers file. Try: sudo hire hayk', 'out-err');
      print('[sudo] permission granted. Opening a mail to ' + EMAIL);
      window.location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Backend role');
    } },
    python: { run: function () { print('>>> import this\nBeautiful is better than ugly.\nExplicit is better than implicit.\nSimple is better than complex.'); } },
    vim: { run: function () { print('Opened vim. Closed it for you, you\'re welcome.'); } },
    rm: { run: function (args) {
      if (!/^-(rf|fr)$/.test(args[0] || '')) return print('rm: missing operand', 'out-err');
      print('Nice try. Even Linus wouldn\'t let you run that.', 'out-err');
      if (!reduceMotion) {
        document.body.classList.add('glitch');
        setTimeout(function () { document.body.classList.remove('glitch'); }, 700);
      }
    } }
  };
  var ALIASES = { masis: 'massis', ararat: 'massis', python3: 'python', nvim: 'vim', '?': 'help' };

  function neofetch() {
    var art = [
      '      /\\            ',
      '     /**\\           ',
      '    /****\\     /\\   ',
      '   /  \\   \\   /  \\  ',
      '  /    \\   \\_/    \\ ',
      ' /      \\          \\'
    ];
    var info = [
      'hayk@eminyan',
      'OS      Python backend engineer',
      'Host    Porto, Portugal',
      'Kernel  Lomonosov MSU, Mechanics & Mathematics',
      'Uptime  shipping since 2019',
      'Shell   FastAPI, Django, PostgreSQL',
      'Theme   ' + currentTheme()
    ];
    var narrow = body.clientWidth < 560;
    if (narrow) return print(art.join('\n') + '\n\n' + info.join('\n'));
    print(info.map(function (line, i) { return (art[i] || '').padEnd(24) + line; }).join('\n'));
  }

  /* ---------- snake ---------- */
  function snake() {
    var w = Math.min(36, Math.floor(body.clientWidth / 10) - 4), h = 10;
    var trail = [[5, 6], [4, 6], [3, 6]], dir = [1, 0], queue = [], food, score = 0, timer;
    var board = print('', 'game');
    print('Arrows, WASD or swipe. Esc quits.', 'out-dim');

    function placeFood() {
      do { food = [Math.floor(Math.random() * w), Math.floor(Math.random() * h)]; } while (hit(food, trail));
    }
    function hit(p, cells) { return cells.some(function (c) { return c[0] === p[0] && c[1] === p[1]; }); }
    function draw() {
      var text = '┌' + '─'.repeat(w) + '┐\n';
      for (var y = 0; y < h; y++) {
        text += '│';
        for (var x = 0; x < w; x++) {
          text += hit([x, y], [trail[0]]) ? '@' : hit([x, y], trail) ? 'o' : hit([x, y], [food]) ? '*' : ' ';
        }
        text += '│\n';
      }
      board.textContent = text + '└' + '─'.repeat(w) + '┘ ' + score;
    }
    function stop() {
      clearInterval(timer);
      document.removeEventListener('keydown', onKey, true);
      body.removeEventListener('touchstart', onStart);
      body.removeEventListener('touchmove', onMove);
      activeGame = null;
      form.hidden = false;
      print('game over, score ' + score);
      if (finePointer) input.focus({ preventScroll: true });
    }
    function turn(d) {
      var last = queue[queue.length - 1] || dir;
      if (d[0] !== -last[0] || d[1] !== -last[1]) queue.push(d);
    }
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
      var key = e.key.toLowerCase();
      if (key === 'escape') stop();
      else if (dirs[key]) turn(dirs[key]);
      else return;
      e.preventDefault();
      e.stopPropagation();
    }
    var sx, sy;
    function onStart(e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
    function onMove(e) {
      e.preventDefault();
      var dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
      onStart(e);
    }
    function tick() {
      dir = queue.shift() || dir;
      var head = [trail[0][0] + dir[0], trail[0][1] + dir[1]];
      var ate = head[0] === food[0] && head[1] === food[1];
      var rest = ate ? trail : trail.slice(0, -1);
      if (head[0] < 0 || head[1] < 0 || head[0] >= w || head[1] >= h || hit(head, rest)) return stop();
      trail = [head].concat(rest);
      if (ate) { score++; placeFood(); }
      draw();
    }
    placeFood();
    draw();
    form.hidden = true;
    body.scrollTop = body.scrollHeight;
    document.addEventListener('keydown', onKey, true);
    body.addEventListener('touchstart', onStart, { passive: true });
    body.addEventListener('touchmove', onMove, { passive: false });
    timer = setInterval(tick, 120);
    activeGame = stop;
  }

  /* ---------- running ---------- */
  var history = [], cursor = 0, activeGame = null;

  function run(raw) {
    raw = raw.trim();
    if (activeGame) activeGame();
    if (!raw) return;
    printCommand(raw);
    history.push(raw);
    cursor = history.length;

    var args = raw.toLowerCase().split(/\s+/), name = args.shift();
    name = Object.hasOwn(ALIASES, name) ? ALIASES[name] : name;
    if (Object.hasOwn(COMMANDS, name)) return COMMANDS[name].run(args, raw);
    var id = resolveFile(name);
    if (id) {
      print('jumping to ' + id, 'out-dim');
      jump(id);
      if (id === 'cv') openUrl(CV);
      return;
    }
    print('command not found: ' + name + ' (try help)', 'out-err');
  }

  function complete() {
    var parts = input.value.split(/\s+/), last = parts.pop().toLowerCase();
    var sub = { massis: ['flip', 'yerevan', 'reversed'].concat(window.Massis.phases), theme: THEMES, cat: Object.keys(FILES), sudo: ['hire hayk'], git: ['log'] };
    var pool = parts.length ? sub[parts[0].toLowerCase()] || [] : Object.keys(COMMANDS).concat(Object.keys(FILES).map(function (f) { return FILES[f]; }));
    var hits = pool.filter(function (c) { return c.indexOf(last) === 0; });
    if (hits.length === 1) input.value = parts.concat(hits[0]).join(' ') + ' ';
    else if (hits.length) print(hits.join('   '), 'out-dim');
    return hits.length > 0;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var value = input.value;
    input.value = '';
    run(value);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      cursor = Math.max(0, Math.min(history.length, cursor + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[cursor] || '';
    } else if (e.key === 'Tab' && !e.shiftKey && input.value.trim()) {
      // an empty prompt or no match lets Tab move focus as usual
      if (complete()) e.preventDefault();
    } else if (e.key === 'Escape') input.blur();
  });
  body.addEventListener('click', function () {
    if (!String(window.getSelection())) input.focus({ preventScroll: true });
  });
  document.querySelectorAll('[data-run]').forEach(function (btn) {
    btn.addEventListener('click', function () { finishBoot(); run(btn.dataset.run); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || document.activeElement === input) return;
    e.preventDefault();
    input.focus();
  });

  /* ---------- boot ---------- */
  var BOOT = [
    ['whoami', 'Hayk Eminyan, Python backend engineer, Porto PT'],
    ['ls ~/currently/', 'building shoplux.casa (async e-commerce, live)\nlearning portuguese  [######..............] A2\nopen-to: remote / hybrid roles, EU-based teams'],
    ['echo $STATUS', 'available for contract & full-time backend roles']
  ];
  var bootTimer = null, booted = false, step = 0, typing = null;

  function finishBoot() {
    if (booted) return;
    booted = true;
    clearTimeout(bootTimer);
    for (; step < BOOT.length; step++) {
      (typing || printCommand('')).textContent = BOOT[step][0];
      typing = null;
      print(BOOT[step][1]);
    }
    form.hidden = false;
    if (finePointer && window.scrollY < 200) input.focus({ preventScroll: true });
  }
  function typeBoot(i) {
    if (step >= BOOT.length) return finishBoot();
    var cmd = BOOT[step][0];
    typing = typing || printCommand('');
    typing.textContent = cmd.slice(0, i);
    if (i < cmd.length) { bootTimer = setTimeout(typeBoot, 28, i + 1); return; }
    print(BOOT[step][1]);
    typing = null;
    step++;
    bootTimer = setTimeout(typeBoot, 200, 0);
  }
  if (reduceMotion) finishBoot(); else bootTimer = setTimeout(typeBoot, 300, 0);

  /* ---------- status bar, copy button ---------- */
  var links = Array.from(document.querySelectorAll('.tmux nav a'));
  var sections = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  function markActive() {
    var line = window.innerHeight * 0.4, active = -1;
    sections.forEach(function (s, i) { if (s.getBoundingClientRect().top <= line) active = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) active = links.length - 1;
    links.forEach(function (a, i) {
      if (i === active) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', markActive, { passive: true });
  markActive();

  function tickClock() {
    document.getElementById('porto').textContent = clock('Europe/Lisbon');
    document.getElementById('yerevan').textContent = clock('Asia/Yerevan');
  }
  tickClock();
  setInterval(tickClock, 5000);

  var copyBtn = document.getElementById('copyEmail');
  copyBtn.addEventListener('click', function () {
    navigator.clipboard.writeText(EMAIL).then(function () {
      copyBtn.textContent = 'copied';
    }, function () {
      copyBtn.textContent = 'copy failed';
    }).then(function () {
      setTimeout(function () { copyBtn.textContent = 'copy'; }, 1500);
    });
  });
})();
