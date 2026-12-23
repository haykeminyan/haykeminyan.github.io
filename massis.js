/* Massis and Sis as an orbitable ASCII heightfield.
   Coordinates are km, x = east, y = north, origin between the two summits.
   Seen from Yerevan, Sis is on the left and Massis on the right. The page
   opens on that view; 'far' puts the camera on the opposite side. */
(function () {
  'use strict';

  var canvas = document.getElementById('massis');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var titleEl = document.getElementById('title');
  var bearingEl = document.getElementById('bearing');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var PEAKS = [
    { name: 'Massis', label: '5,137 m', x: -4, y: 2.1, h: 4.25, r: 7.2, pow: 1.2 },
    { name: 'Sis', label: '3,896 m', x: 6.4, y: -3.4, h: 2.75, r: 4.1, pow: 1.25 }
  ];
  var FROM_YEREVAN = Math.atan2(-0.886, -0.464); // camera heading, radians
  var FROM_FAR = FROM_YEREVAN + Math.PI;

  /* ---------- terrain ---------- */
  var N = 240, EXT = 27, CELL = (2 * EXT) / (N - 1);
  var H = new Float32Array(N * N), GX = new Float32Array(N * N), GY = new Float32Array(N * N);

  function hash(x, y) {
    var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function noise(x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm(x, y) {
    return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17;
  }
  function heightAt(x, y) {
    var h = 0;
    PEAKS.forEach(function (p) {
      var dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy);
      var cone = p.h * Math.exp(-Math.pow(r / p.r, p.pow));
      // gullies run downhill and fade out at the summit and on the plain
      var ang = Math.atan2(dy, dx);
      var gully = Math.sin(ang * 9 + fbm(x * 0.35, y * 0.35) * 7);
      cone += gully * 0.13 * cone * Math.min(1, r / 3);
      h = Math.max(h, cone) + Math.min(h, cone) * 0.35;
    });
    return h + (fbm(x * 0.45 + 40, y * 0.45 + 40) - 0.5) * 0.42;
  }
  (function buildTerrain() {
    var i, j;
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) H[j * N + i] = heightAt(i * CELL - EXT, j * CELL - EXT);
    for (j = 1; j < N - 1; j++) for (i = 1; i < N - 1; i++) {
      GX[j * N + i] = (H[j * N + i + 1] - H[j * N + i - 1]) / (2 * CELL);
      GY[j * N + i] = (H[(j + 1) * N + i] - H[(j - 1) * N + i]) / (2 * CELL);
    }
  })();

  /* ---------- palette and glyph atlas ---------- */
  var RAMP = '.,:;~+*x%#@', STAR = '.+*';
  var GLYPHS = RAMP + STAR;
  var ROCK = 6, SNOW = 4, COLORS = ROCK + SNOW + 2;
  var PHASES = {
    dawn: { snow: [255, 183, 128], rock: 0.8, stars: 0.35, light: [0.8, 0.5, 0.45] },
    day: { snow: [240, 255, 248], rock: 1, stars: 0, light: [-0.45, 0.55, 0.8] },
    dusk: { snow: [255, 158, 104], rock: 0.75, stars: 0.6, light: [-0.85, 0.45, 0.4] },
    night: { snow: [190, 226, 222], rock: 0.6, stars: 1, light: [-0.6, 0.6, 0.55] }
  };
  var atlas = document.createElement('canvas');
  var cw = 7, ch = 12, dpr = 1, cols = 0, rows = 0, W = 0, HT = 0;
  var phaseOverride = null;

  function yerevanPhase() {
    var hour = (new Date().getUTCHours() + 4) % 24;
    if (hour >= 6 && hour < 9) return 'dawn';
    if (hour >= 9 && hour < 17) return 'day';
    if (hour >= 17 && hour < 20) return 'dusk';
    return 'night';
  }
  function phaseName() { return phaseOverride || yerevanPhase(); }
  function mix(a, b, t) {
    return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(',') + ')';
  }
  function buildAtlas() {
    var phase = PHASES[phaseName()];
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').split(',').map(Number);
    var bg = [5, 7, 10], colors = [], i;
    for (i = 0; i < ROCK; i++) colors.push(mix(bg, accent, (0.2 + 0.62 * i / (ROCK - 1)) * phase.rock));
    for (i = 0; i < SNOW; i++) colors.push(mix(bg, phase.snow, 0.5 + 0.5 * i / (SNOW - 1)));
    colors.push(mix(bg, accent, 0.4), mix(bg, [235, 255, 245], 0.8));
    atlas.width = Math.ceil(cw * dpr) * GLYPHS.length;
    atlas.height = Math.ceil(ch * dpr) * COLORS;
    var a = atlas.getContext('2d');
    a.font = '500 ' + (ch - 1) * dpr + 'px "Fira Code", monospace';
    a.textAlign = 'center';
    a.textBaseline = 'middle';
    colors.forEach(function (color, y) {
      a.fillStyle = color;
      for (var x = 0; x < GLYPHS.length; x++) {
        a.fillText(GLYPHS[x], (x + 0.5) * Math.ceil(cw * dpr), (y + 0.5) * Math.ceil(ch * dpr));
      }
    });
    lastPhase = phaseName();
  }
  function put(glyph, color, c, r) {
    var gw = Math.ceil(cw * dpr), gh = Math.ceil(ch * dpr);
    ctx.drawImage(atlas, glyph * gw, color * gh, gw, gh, c * gw, r * gh, gw, gh);
  }

  /* ---------- render ---------- */
  var angle = reduceMotion ? FROM_YEREVAN : FROM_FAR;
  var lastPhase = '';
  var titleBox = { right: 0, bottom: 0 }; // stars stay out from behind the name

  function resize() {
    var box = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = box.width; HT = box.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(HT * dpr);
    cw = W < 600 ? 5 : 7;
    ch = W < 600 ? 9 : 12;
    cols = Math.ceil(canvas.width / Math.ceil(cw * dpr));
    rows = Math.ceil(canvas.height / Math.ceil(ch * dpr));
    if (titleEl) {
      var t = titleEl.getBoundingClientRect();
      titleBox = { right: t.right - box.left, bottom: t.bottom - box.top };
    }
    buildAtlas();
    render(performance.now());
  }

  function render(now) {
    if (!cols) return;
    var phase = PHASES[phaseName()];
    var fx = Math.cos(angle), fy = Math.sin(angle), rx = fy, ry = -fx;
    var kmCol = Math.max(30, Math.min(52, W / 25)) / cols;
    var peakRows = rows * 0.52;
    var vs = peakRows / PEAKS[0].h, tilt = rows * 0.0045, base = rows * 0.96;
    var l = phase.light;
    var Lx = rx * l[0] - fx * l[1], Ly = ry * l[0] - fy * l[1], Lz = l[2];
    var c, r, s;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (c = 0; c < cols; c++) {
      var u = (c - cols / 2) * kmCol, top = rows;
      for (s = -EXT; s < EXT && top > 0; s += 0.3) {
        var gi = Math.round((u * rx + s * fx + EXT) / CELL), gj = Math.round((u * ry + s * fy + EXT) / CELL);
        if (gi < 1 || gj < 1 || gi >= N - 1 || gj >= N - 1) continue;
        var k = gj * N + gi, h = H[k];
        var y = Math.floor(base - h * vs - (s + EXT) * tilt);
        if (y >= top) continue;
        var gx = GX[k] * 1.7, gy = GY[k] * 1.7;
        var lum = (-gx * Lx - gy * Ly + Lz) / Math.sqrt(1 + gx * gx + gy * gy);
        lum = Math.max(0, Math.min(1, lum * 0.95));
        var snowy = h > 2.35 + (hash(gi >> 1, gj >> 1) - 0.5) * 0.7;
        var glyph = Math.min(RAMP.length - 1, Math.floor((snowy ? 0.3 + lum * 0.7 : lum * 0.85) * RAMP.length));
        var color = snowy
          ? ROCK + Math.min(SNOW - 1, Math.floor(lum * SNOW))
          : Math.min(ROCK - 1, Math.floor((lum * 0.75 + h * 0.09) * ROCK));
        for (r = Math.max(0, y); r < top; r++) put(glyph, color, c, r);
        top = Math.max(0, y);
      }
      if (phase.stars) {
        for (r = 0; r < top - 1; r++) {
          var seed = hash(c * 1.7 + 3, r * 2.3 + 9);
          if (seed > 0.012 * phase.stars) continue;
          if (r * ch < titleBox.bottom && c * cw < titleBox.right) continue;
          var tw = reduceMotion ? 1 : Math.sin(now / 900 + seed * 9000);
          put(RAMP.length + (seed < 0.0015 ? 2 : seed < 0.004 ? 1 : 0), tw > 0.2 ? COLORS - 1 : COLORS - 2, c, r);
        }
      }
    }

    // summit labels, dropping Sis when the peaks line up
    ctx.textAlign = 'center';
    ctx.font = 500 + ' ' + 12 * dpr + 'px "Fira Code", monospace';
    var css = getComputedStyle(document.documentElement);
    var gw = Math.ceil(cw * dpr), gh = Math.ceil(ch * dpr);
    var pos = PEAKS.map(function (p) {
      var depth = p.x * fx + p.y * fy;
      return {
        x: ((p.x * rx + p.y * ry) / kmCol + cols / 2) * gw,
        y: (base - p.h * vs - (depth + EXT) * tilt) * gh - 22 * dpr
      };
    });
    PEAKS.forEach(function (p, i) {
      if (i === 1 && Math.abs(pos[0].x - pos[1].x) < 125 * dpr) return;
      var half = ctx.measureText(p.name + ' ' + p.label).width / 2 + 4 * dpr;
      ctx.clearRect(pos[i].x - half, pos[i].y - 13 * dpr, half * 2, 18 * dpr);
      ctx.fillStyle = css.getPropertyValue('--fg-hi');
      ctx.fillText(p.name + ' ' + p.label, pos[i].x, pos[i].y);
    });

    if (bearingEl) {
      var deg = Math.round((90 - angle * 180 / Math.PI) % 360 + 360) % 360;
      bearingEl.textContent = 'bearing ' + ('00' + deg).slice(-3) + '°';
    }
  }

  /* ---------- motion ---------- */
  var tween = null, visible = true, lastDraw = 0, side = 'yerevan';

  function orbitTo(target, ms) {
    // always take the short way round from wherever a drag left the camera
    var delta = Math.atan2(Math.sin(target - angle), Math.cos(target - angle));
    if (reduceMotion) { angle += delta; render(performance.now()); return; }
    tween = { from: angle, delta: delta, start: performance.now(), ms: ms || 1800 };
  }
  function frame(now) {
    if (visible && !document.hidden) {
      if (tween) {
        var t = Math.max(0, Math.min(1, (now - tween.start) / tween.ms));
        var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        angle = tween.from + tween.delta * e;
        if (t === 1) tween = null;
        render(now);
        lastDraw = now;
      } else if (now - lastDraw > 180) {
        if (phaseName() !== lastPhase) buildAtlas();
        render(now);
        lastDraw = now;
      }
    }
    requestAnimationFrame(frame);
  }

  var dragX = null;
  canvas.addEventListener('pointerdown', function (e) {
    dragX = e.clientX; tween = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (dragX === null) return;
    angle += (e.clientX - dragX) * 0.008;
    dragX = e.clientX;
    render(performance.now());
  });
  ['pointerup', 'pointercancel'].forEach(function (type) {
    canvas.addEventListener(type, function () { dragX = null; });
  });

  window.Massis = {
    phases: Object.keys(PHASES),
    flip: function () {
      window.Massis.look(side === 'yerevan' ? 'far' : 'yerevan');
      return side;
    },
    look: function (to) {
      side = to;
      orbitTo(to === 'far' ? FROM_FAR : FROM_YEREVAN);
    },
    order: function () { // summit names from left to right, in the view being shown or heading to
      var heading = side === 'far' ? FROM_FAR : FROM_YEREVAN;
      return PEAKS.slice().sort(function (p, q) {
        return (p.x - q.x) * Math.sin(heading) - (p.y - q.y) * Math.cos(heading);
      }).map(function (p) { return p.name; });
    },
    phase: function (name) {
      phaseOverride = name;
      buildAtlas(); render(performance.now());
      return phaseName();
    },
    repaint: function () { buildAtlas(); render(performance.now()); }
  };

  var flipBtn = document.getElementById('flip');
  if (flipBtn) flipBtn.addEventListener('click', window.Massis.flip);

  new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }).observe(canvas);
  window.addEventListener('resize', resize);
  resize();
  if (document.fonts) document.fonts.ready.then(resize);
  if (!reduceMotion) {
    orbitTo(FROM_YEREVAN, 2600);
    requestAnimationFrame(frame);
  }
})();
