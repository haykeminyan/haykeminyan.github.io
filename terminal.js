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
  var piped = null; // while a pipeline runs, output collects here instead

  function print(text, cls) {
    if (piped) { piped.push(text); return null; }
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
      if (el.tagName === 'LI') {
        return '* ' + el.querySelector('time').textContent.padEnd(13) + el.querySelector('.what').textContent +
          '\n|   ' + el.querySelector('.detail').textContent;
      }
      var dd = el.nextElementSibling;
      return el.textContent.padEnd(11) + (dd.querySelector('a') || dd).textContent;
    });
    return rows.length ? rows.join('\n') : content.innerText.replace(/\n{3,}/g, '\n\n').trim();
  }
  function openUrl(url) { window.open(url, '_blank', 'noopener'); }

  /* ---------- a very small SQL ---------- */
  function text(root, sel) { return root.querySelector(sel).textContent.trim(); }
  var TABLES = {
    projects: function () {
      return Array.from(document.querySelectorAll('.panel')).map(function (p) {
        return { name: text(p, 'h3'), url: text(p, '.domain'), stack: text(p, '.tags') };
      });
    },
    experience: function () {
      return Array.from(document.querySelectorAll('.log li')).map(function (li) {
        var years = text(li, 'time').split(' – ');
        return { since: Number(years[0]), until: years[1] || years[0], role: text(li, 'strong'), company: text(li, '.org') };
      });
    },
    skills: function () {
      return Array.from(document.querySelectorAll('.tree li')).map(function (li) {
        return { skill: li.textContent, area: text(li.closest('div'), 'h3') };
      });
    }
  };
  var OPS = {
    '=': function (a, b) { return a === b; },
    '!=': function (a, b) { return a !== b; },
    '>': function (a, b) { return a > b; },
    '<': function (a, b) { return a < b; },
    '>=': function (a, b) { return a >= b; },
    '<=': function (a, b) { return a <= b; },
    like: function (a, b) {
      var pattern = b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
      return new RegExp('^' + pattern + '$').test(a);
    }
  };
  function query(sql) {
    var m = /^select\s+(.+?)\s+from\s+(\w+)(?:\s+where\s+(\w+)\s*(>=|<=|!=|=|>|<|\s+i?like\s)\s*('[^']*'|\d+))?(?:\s+order\s+by\s+(\w+)(\s+desc|\s+asc)?)?(?:\s+limit\s+(\d+))?\s*;?$/i.exec(sql);
    if (!m) throw new Error('syntax error. Try: select company, role from experience where since >= 2023');
    var table = m[2].toLowerCase();
    if (!Object.hasOwn(TABLES, table)) throw new Error('relation "' + table + '" does not exist. Tables: ' + Object.keys(TABLES).join(', '));
    var rows = TABLES[table](), all = Object.keys(rows[0]);
    function column(name) {
      name = name.trim().toLowerCase();
      if (all.indexOf(name) < 0) throw new Error('column "' + name + '" does not exist. Columns: ' + all.join(', '));
      return name;
    }
    function value(v) { return /^\d+$/.test(v) ? Number(v) : String(v).toLowerCase(); }
    if (m[3]) {
      var col = column(m[3]), op = OPS[m[4].trim().toLowerCase().replace('ilike', 'like')];
      var want = value(m[5].replace(/^'|'$/g, '')), isLike = op === OPS.like;
      rows = rows.filter(function (r) { return isLike ? op(String(value(r[col])), String(want)) : op(value(r[col]), want); });
    }
    if (m[6]) {
      var by = column(m[6]), sign = /desc/i.test(m[7] || '') ? -1 : 1;
      rows.sort(function (a, b) { return (value(a[by]) > value(b[by]) ? 1 : value(a[by]) < value(b[by]) ? -1 : 0) * sign; });
    }
    if (/^count\(\*\)$/i.test(m[1])) { rows = [{ count: rows.length }]; all = ['count']; }
    else if (m[1] !== '*') all = m[1].split(',').map(column);
    if (m[8]) rows = rows.slice(0, Number(m[8]));
    return formatTable(all, rows);
  }
  function formatTable(cols, rows) {
    var count = '(' + rows.length + (rows.length === 1 ? ' row)' : ' rows)');
    var widths = cols.map(function (c) {
      return Math.max.apply(null, [c.length].concat(rows.map(function (r) { return String(r[c]).length; })));
    });
    var total = widths.reduce(function (a, b) { return a + b + 3; }, 0);
    if (total * 9 > body.clientWidth) {
      // too wide for the window: same as psql's \\x expanded display
      var pad = Math.max.apply(null, cols.map(function (c) { return c.length; }));
      return rows.map(function (r, i) {
        return '-[ RECORD ' + (i + 1) + ' ]-\n' + cols.map(function (c) { return c.padEnd(pad) + ' | ' + r[c]; }).join('\n');
      }).concat(count).join('\n');
    }
    function line(cells) { return cells.map(function (c, i) { return ' ' + String(c).padEnd(widths[i]) + ' '; }).join('|'); }
    return [line(cols), widths.map(function (w) { return '-'.repeat(w + 2); }).join('+')]
      .concat(rows.map(function (r) { return line(cols.map(function (c) { return r[c]; })); }), count).join('\n');
  }

  /* ---------- self tests: these really inspect the page ---------- */
  function pytest() {
    var ids = Object.keys(FILES).map(function (f) { return FILES[f]; });
    var tests = {
      test_sis_is_left_of_massis: function () { return window.Massis.order()[0] === 'Sis'; },
      test_every_file_has_a_section: function () { return ids.every(function (id) { return document.getElementById(id); }); },
      test_links_use_https_or_mailto: function () {
        return Array.from(document.querySelectorAll('main a')).every(function (a) { return /^(https|mailto):/.test(a.href); });
      },
      test_no_sideways_scroll: function () { return document.documentElement.scrollWidth <= window.innerWidth; },
      test_sql_counts_projects: function () { return TABLES.projects().length === document.querySelectorAll('.panel').length; },
      test_input_is_not_html: function () { return !out.querySelector('img, script'); }
    };
    var t0 = performance.now(), names = Object.keys(tests), failed = 0;
    var lines = names.map(function (name) {
      var ok = !!tests[name]();
      if (!ok) failed++;
      return 'test_page.py::' + name + (ok ? ' PASSED' : ' FAILED');
    });
    print('collected ' + names.length + ' items\n' + lines.join('\n'));
    print((failed ? failed + ' failed, ' : '') + (names.length - failed) + ' passed in ' + ((performance.now() - t0) / 1000).toFixed(3) + 's', failed ? 'out-err' : 'prompt');
  }

  /* ---------- matrix rain in Armenian ---------- */
  function matrix() {
    if (reduceMotion) return print('matrix: skipped, your system asks for reduced motion', 'out-dim');
    var cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.className = 'matrix';
    var W = cv.width = window.innerWidth, H = cv.height = window.innerHeight, size = 18;
    var drops = Array.from({ length: Math.ceil(W / size) }, function () { return Math.random() * -H / size; });
    var rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb');
    document.body.appendChild(cv);
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, W, H);
    g.font = size - 2 + 'px "Fira Code", monospace';
    var timer = setInterval(function () {
      g.fillStyle = 'rgba(5,7,10,.09)';
      g.fillRect(0, 0, W, H);
      drops.forEach(function (y, i) {
        // Ա to Ֆ, U+0531 to U+0556
        var letter = String.fromCharCode(0x531 + Math.floor(Math.random() * 38));
        g.fillStyle = Math.random() < 0.08 ? '#fff' : 'rgb(' + rgb + ')';
        g.fillText(letter, i * size, y * size);
        drops[i] = y * size > H && Math.random() > 0.96 ? 0 : y + 1;
      });
    }, 50);
    function stop(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      clearInterval(timer);
      cv.remove();
      document.removeEventListener('keydown', stop, true);
      activeGame = null;
    }
    cv.addEventListener('click', stop);
    document.addEventListener('keydown', stop, true);
    activeGame = stop;
    print('Wake up, Neo. Any key or tap returns.', 'out-dim');
  }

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
      print('Section names (about, stack, cv…) jump there. Tab completes, ↑ recalls, | pipes.', 'out-dim');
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
    select: { about: '* from projects | experience | skills', run: function (args, raw) {
      try { print(query(raw)); } catch (e) { print('ERROR: ' + e.message, 'out-err'); }
    } },
    grep: { about: 'search everything, e.g. grep redis', run: function (args, raw, stdin) {
      if (!args[0]) return print('usage: grep <word>', 'out-dim');
      var word = args.join(' ').replace(/^["']|["']$/g, '');
      var found = [];
      function scan(source, prefix) {
        source.split('\n').forEach(function (line) {
          if (line.toLowerCase().indexOf(word) >= 0) found.push(prefix + line.trim());
        });
      }
      if (stdin !== undefined) scan(stdin, '');
      else Object.keys(FILES).forEach(function (f) { scan(readSection(FILES[f]), f + ': '); });
      print(found.length ? found.join('\n') : 'no matches for ' + word, found.length ? '' : 'out-dim');
    } },
    open: { about: 'open a project, e.g. open shoplux', run: function (args) {
      var name = args.join('');
      var hit = Array.from(document.querySelectorAll('.panel h3 a')).find(function (a) {
        return name && a.textContent.toLowerCase().replace(/\s/g, '').indexOf(name) === 0;
      });
      if (!hit) return print('open: try shoplux, travelculturehub, baregorc or armeniancasa', 'out-err');
      print('opening ' + hit.href);
      openUrl(hit.href);
    } },
    vim: { about: 'vim keys for this page', run: function () { useKeys('vim'); } },
    emacs: { about: 'emacs keys for this page', run: function () { useKeys('emacs'); } },
    pytest: { about: 'test this page', run: pytest },
    matrix: { about: 'Armenian digital rain', run: matrix },
    cowsay: { about: 'takes a pipe: whoami | cowsay', run: function (args, raw, stdin) {
      var words = (stdin !== undefined ? stdin : raw.replace(/^cowsay\s*/i, '') || 'moo').split(/\s+/);
      var max = Math.min(40, Math.floor(body.clientWidth / 9) - 6), lines = [''];
      words.forEach(function (w) {
        var last = lines[lines.length - 1];
        if (last && (last + ' ' + w).length > max) lines.push(w); else lines[lines.length - 1] = last ? last + ' ' + w : w;
      });
      var wide = Math.max.apply(null, lines.map(function (l) { return l.length; }));
      print(' ' + '_'.repeat(wide + 2) + '\n' + lines.map(function (l) { return '| ' + l.padEnd(wide) + ' |'; }).join('\n') +
        '\n ' + '-'.repeat(wide + 2) + '\n   \\   ^__^\n    \\  (oo)\\_______\n       (__)\\       )\\/\\\n           ||----w |\n           ||     ||');
    } },
    wc: { run: function (args, raw, stdin) { print(stdin === undefined ? 'usage: cat about.md | wc' : stdin.split('\n').length + ' lines, ' + stdin.split(/\s+/).length + ' words'); } },
    head: { run: function (args, raw, stdin) { print(stdin === undefined ? 'usage: git log | head' : stdin.split('\n').slice(0, 5).join('\n')); } },
    uptime: { run: function () { print('this tab has been up ' + Math.floor(performance.now() / 60000) + ' min ' + Math.floor(performance.now() / 1000) % 60 + ' s'); } },
    massis: { about: 'flip | yerevan | far | dawn | day | dusk | night', run: function (args) {
      var arg = args[0] || 'flip';
      if (arg === 'flip') arg = window.Massis.flip();
      else if (arg === 'yerevan' || arg === 'far') window.Massis.look(arg);
      else if (window.Massis.phases.indexOf(arg) >= 0) {
        window.Massis.phase(arg);
        return print('light set to ' + arg);
      } else return print('massis: unknown option ' + arg, 'out-err');
      print(arg === 'far' ? 'Massis left, Sis right: the view from the far side' : 'Sis left, Massis right: the view from Yerevan');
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
    whoami: { run: function () { print('Hayk Eminyan, Python backend & AI engineer, Porto PT'); } },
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
    rm: { run: function (args) {
      if (!/^-(rf|fr)$/.test(args[0] || '')) return print('rm: missing operand', 'out-err');
      print('Nice try. Even Linus wouldn\'t let you run that.', 'out-err');
      if (!reduceMotion) {
        document.body.classList.add('glitch');
        setTimeout(function () { document.body.classList.remove('glitch'); }, 700);
      }
    } }
  };
  var ALIASES = { masis: 'massis', ararat: 'massis', python3: 'python', nvim: 'vim', vi: 'vim', nano: 'vim', '?': 'help' };

  function useKeys(name) {
    window.Editor.set(name);
    print(name + ' keys are on. ' + (name === 'vim' ? ':q' : 'C-x C-c') + ' exits, if you can.');
  }

  function neofetch() {
    var art = [
      '             /\\      ',
      '            /**\\     ',
      '    /\\     /****\\    ',
      '   /**\\   /  \\   \\   ',
      '  /    \\_/    \\   \\  ',
      ' /                  \\'
    ];
    var info = [
      'hayk@eminyan',
      'OS      Python backend & AI engineer',
      'Host    Porto, Portugal',
      'Kernel  Lomonosov MSU, Mechanics & Mathematics',
      'Uptime  shipping since 2019',
      'Shell   FastAPI, Django, PostgreSQL, Pydantic AI',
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
    print('Arrows, WASD, hjkl or swipe. Esc quits.', 'out-dim');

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
      if (finePointer && !window.Editor.mode()) input.focus({ preventScroll: true });
    }
    function turn(d) {
      var last = queue[queue.length - 1] || dir;
      if (d[0] !== -last[0] || d[1] !== -last[1]) queue.push(d);
    }
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
        h: [-1, 0], j: [0, 1], k: [0, -1], l: [1, 0] };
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

    var stages = raw.split('|').map(function (s) { return s.trim(); });
    if (stages.length > 1) return runPipe(stages);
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

  var NOT_PIPEABLE = ['snake', 'matrix', 'clear', 'sudo', 'open', 'vim', 'emacs'];
  function runPipe(stages) {
    var stdin, problem;
    stages.some(function (stage) {
      var args = stage.toLowerCase().split(/\s+/), name = args.shift();
      if (!Object.hasOwn(COMMANDS, name)) problem = 'command not found: ' + name;
      else if (NOT_PIPEABLE.indexOf(name) >= 0) problem = name + ': does not work in a pipe';
      if (problem) return true;
      piped = [];
      try { COMMANDS[name].run(args, stage, stdin); } finally { stdin = piped.join('\n'); piped = null; }
      return false;
    });
    print(problem || stdin, problem ? 'out-err' : '');
  }

  function complete() {
    var parts = input.value.split(/\s+/), last = parts.pop().toLowerCase();
    var sub = { massis: ['flip', 'yerevan', 'far'].concat(window.Massis.phases), theme: THEMES, cat: Object.keys(FILES), sudo: ['hire hayk'], git: ['log'], open: ['shoplux', 'travelculturehub', 'baregorc', 'armeniancasa'],
      select: ['* from projects', '* from experience', '* from skills'] };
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
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      COMMANDS.clear.run();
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
    if (window.Editor.mode() === 'vim' || e.target.id === 'miniInput') return; // vim searches with /
    e.preventDefault();
    input.focus();
  });

  /* ---------- boot ---------- */
  var BOOT = [
    ['whoami', 'Hayk Eminyan, Python backend & AI engineer, Porto PT'],
    ['ls ~/currently/', 'building shoplux.casa (adding AI product discovery)\nlearning portuguese  [######..............] A2\nopen-to: remote / hybrid roles, EU-based teams'],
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
    if (finePointer && window.scrollY < 200 && !document.documentElement.dataset.keys) input.focus({ preventScroll: true });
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

  window.Terminal = {
    print: print,
    focus: function () { finishBoot(); input.focus(); },
    run: function (raw) {
      finishBoot();
      var box = body.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight) body.scrollIntoView({ block: 'center', behavior: 'instant' });
      run(raw);
    }
  };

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
