// Christmas page effects: photo tiles that drift in as they scroll into view,
// and snow on a fixed canvas behind the content, with wind gusts, flakes that
// swirl away from the mouse, and drifts that settle on top of the photos.
(function () {
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;

  var gallery = document.querySelector('.xmas-gallery');

  // ---- Quality: start lighter on modest hardware, and step down further if
  // frames keep running long. It never steps back up, so it cannot flicker. ----

  var nav = window.navigator;
  var modest = (nav.deviceMemory && nav.deviceMemory <= 4) ||
    (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) ||
    (nav.connection && nav.connection.saveData);
  // Most of the cost is pushing a full-screen canvas through the browser every
  // frame, whatever is drawn on it, so the lower levels mainly draw fewer
  // frames at a lower resolution (the browser scales the canvas up; soft
  // snow hides it).
  var TIERS = [
    { dpr: 0.5, flakes: 35, drifts: false, glints: false, cursor: false, minFrame: 32 },  // minimal
    { dpr: 0.75, flakes: 60, drifts: true, glints: false, cursor: true, minFrame: 32 },   // reduced
    { dpr: 1.5, flakes: 140, drifts: true, glints: true, cursor: true, minFrame: 0 }      // full
  ];
  var tier = modest ? 1 : 2;
  var quality = TIERS[tier];
  // Lets the stylesheet drop its costlier effects (headline shimmer, hover glow).
  document.documentElement.classList.toggle('xmas-lite', tier < 2);

  // ---- Tiles drift in as they scroll into view ----

  if (gallery && 'IntersectionObserver' in window) {
    gallery.classList.add('reveal-ready');
    var observer = new IntersectionObserver(function (entries) {
      var batch = 0;
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var tile = entry.target;
        tile.style.animationDelay = (batch++ * 90) + 'ms';
        tile.classList.add('is-in');
        tile.addEventListener('animationend', function () {
          tile.classList.add('is-settled');
          tile.style.animationDelay = '';
          measureSoon();
        }, { once: true });
        observer.unobserve(tile);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 });
    Array.prototype.forEach.call(gallery.querySelectorAll('.photo'), function (tile) {
      observer.observe(tile);
    });
  }

  // ---- Snow ----

  var canvas = document.createElement('canvas');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var w = 0, h = 0, dpr = 1, bufW = 0, bufH = 0;
  var colors = { snow: '#ffffff', pile: '#ffffff', shade: '#ffffff', edge: '#ffffff' };
  var flakes = [];
  var glints = [];

  var DOT = 32;          // dot sprite size; its solid core has radius DOT / 4
  var SPRITE = 96;       // crystal sprite size; arms reach SPRITE / 3 from the centre
  var dotSprite = document.createElement('canvas');
  var crystalSprites = [0, 1, 2].map(function () { return document.createElement('canvas'); });

  function cssVar(name, fallback) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  function readColors() {
    colors.snow = cssVar('--snow', '#ffffff');
    colors.pile = cssVar('--snow-pile', '#ffffff');
    colors.shade = cssVar('--snow-shade', colors.pile);
    colors.edge = cssVar('--snow-edge', colors.snow);
    drawSprites();
    surfaces.forEach(function (s) { s.grad = null; });
  }

  // Pre-render every flake shape once, so each frame only stamps images.
  function drawSprites() {
    dotSprite.width = dotSprite.height = DOT;
    var d = dotSprite.getContext('2d');
    d.fillStyle = colors.snow;
    d.shadowColor = colors.snow;
    d.shadowBlur = DOT / 4;
    d.beginPath();
    d.arc(DOT / 2, DOT / 2, DOT / 4, 0, Math.PI * 2);
    d.fill();

    // Three crystal designs: branched, plate with a hexagon heart, and fern-like.
    var branchSets = [
      [[0.42, 0.3], [0.68, 0.22]],
      [[0.62, 0.24]],
      [[0.3, 0.26], [0.52, 0.24], [0.74, 0.17]]
    ];
    crystalSprites.forEach(function (sprite, variant) {
      sprite.width = sprite.height = SPRITE;
      var c = sprite.getContext('2d');
      var arm = SPRITE / 3;
      c.translate(SPRITE / 2, SPRITE / 2);
      c.strokeStyle = colors.snow;
      c.fillStyle = colors.snow;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.lineWidth = 3;
      c.shadowColor = colors.snow;
      c.shadowBlur = 9;
      for (var i = 0; i < 6; i++) {
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -arm);
        branchSets[variant].forEach(function (b) {
          var y = -arm * b[0], len = arm * b[1];
          c.moveTo(0, y);
          c.lineTo(-len * 0.8, y - len * 0.75);
          c.moveTo(0, y);
          c.lineTo(len * 0.8, y - len * 0.75);
        });
        c.stroke();
        c.rotate(Math.PI / 3);
      }
      if (variant === 1) {
        c.beginPath();
        for (var k = 0; k < 6; k++) {
          var a = k * Math.PI / 3, rad = arm * 0.28;
          c[k ? 'lineTo' : 'moveTo'](Math.sin(a) * rad, -Math.cos(a) * rad);
        }
        c.closePath();
        c.stroke();
      } else if (variant === 2) {
        c.beginPath();
        c.arc(0, 0, 3.2, 0, Math.PI * 2);
        c.fill();
      }
    });
  }

  function makeFlake(anywhere) {
    var z = Math.pow(Math.random(), 1.5);          // depth: most flakes are far away
    var crystal = Math.random() < 0.12 + z * 0.18;   // crystals are more common up close
    var r = crystal ? 7 + z * 11 + Math.random() * 2 : 1.4 + z * 3.4 + Math.random() * 0.6;
    return {
      x: Math.random() * w,
      // New flakes start just above the screen, inside the margin that frame() treats as
      // "carried off the top by scrolling", or they would be moved straight to the bottom.
      y: anywhere ? Math.random() * h : -r * (0.5 + Math.random() * 2),
      z: z,
      r: r,
      crystal: crystal,
      variant: (Math.random() * 3) | 0,
      vy: 0.3 + z * 1.05 + Math.random() * 0.25,
      vx: 0,                                          // push from the cursor, decays
      py: 0,
      depth: 0.15 + z * 0.7,                          // how far it moves with the page when scrolling
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.008 + Math.random() * 0.014,
      swayAmp: 0.25 + Math.random() * 0.6,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.02,
      tilt: Math.random() * Math.PI * 2,              // turning edge-on gives a 3D tumble
      tiltSpeed: 0.01 + Math.random() * 0.02,
      twinkle: Math.random() * Math.PI * 2,
      alpha: 0.35 + z * 0.55
    };
  }

  function resize() {
    var widthChanged = window.innerWidth !== bufW;
    w = window.innerWidth;
    h = window.innerHeight;
    // Phone browsers resize the viewport whenever the address bar slides in or
    // out during a scroll. Reallocating the canvas then would wipe the snow, so
    // keep the buffer at the tallest height seen and only rebuild on a real
    // width change (rotation, window resize, a quality step).
    var newH = widthChanged ? h : Math.max(bufH, h);
    if (widthChanged || newH !== bufH) {
      dpr = Math.min(window.devicePixelRatio || 1, quality.dpr);
      bufW = w;
      bufH = newH;
      canvas.width = Math.round(bufW * dpr);
      canvas.height = Math.round(bufH * dpr);
      canvas.style.width = bufW + 'px';
      canvas.style.height = bufH + 'px';
      surfaces.forEach(function (s) { s.grad = null; });
    }
    if (widthChanged) {
      // Scale the count with screen area, up to what this quality level allows.
      var target = Math.round(Math.min(quality.flakes, Math.max(30, (w * h) / 8500)));
      while (flakes.length < target) flakes.push(makeFlake(true));
      flakes.length = target;
    }
    measureSoon();
  }

  function stepDown() {
    tier--;
    quality = TIERS[tier];
    document.documentElement.classList.toggle('xmas-lite', tier < 2);
    if (!quality.glints) glints.length = 0;
    bufW = 0;   // forces resize() to rebuild the canvas at the new resolution and count
    resize();
  }

  // Watch real frame intervals once the page has settled; a median over ~40ms
  // means visibly choppy motion, so drop a level.
  var samples = [];
  var watchFrom = performance.now() + 3000;
  function monitor(t, interval) {
    if (tier === 0 || t < watchFrom || interval > 250) return;
    samples.push(interval);
    if (samples.length < 90) return;
    samples.sort(function (a, b) { return a - b; });
    var median = samples[45];
    samples.length = 0;
    if (median > 25) {
      stepDown();
      watchFrom = t + 2000;
    }
  }

  // ---- Wind: a gentle background breeze plus an occasional gust ----

  var gust = 0, gustTarget = 0, gustEnds = 0, nextGust = performance.now() + 5000 + Math.random() * 5000;
  function windAt(t, dt) {
    if (t > nextGust) {
      gustTarget = (Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random() * 1.6);
      gustEnds = t + 1800 + Math.random() * 1500;
      nextGust = t + 9000 + Math.random() * 9000;
    }
    if (t > gustEnds) gustTarget = 0;
    gust += (gustTarget - gust) * Math.min(1, 0.02 * dt);
    return 0.18 * Math.sin(t * 0.00023) + 0.22 * Math.sin(t * 0.00061 + 1.7) + gust;
  }

  // ---- Cursor: flakes swirl away from the mouse (desktop only) ----

  var pointer = { x: 0, y: 0, vx: 0, vy: 0, active: false };
  if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('mousemove', function (e) {
      if (pointer.active) {
        pointer.vx = e.clientX - pointer.x;
        pointer.vy = e.clientY - pointer.y;
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { pointer.active = false; });
  }

  // ---- Drifts: snow that settles on the photos and along the footer ----

  var COL = 4; // px of surface per height sample
  var surfaces = [];
  (function collectSurfaces() {
    var els = gallery ? Array.prototype.slice.call(gallery.querySelectorAll('.photo')) : [];
    var footer = document.querySelector('footer');
    els.forEach(function (el) { surfaces.push({ el: el, max: 18, ground: false, cols: null }); });
    if (footer) surfaces.push({ el: footer, max: 26, ground: true, cols: null });
    surfaces.forEach(function (s) { s.rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0 }; });
  })();

  // Surface positions are kept in page coordinates and re-measured only when
  // the layout can have changed, rather than read back from the page every
  // frame. A hovered photo is the exception (see liveRect), since it lifts.
  var measureDue = true;
  function measureSoon() { measureDue = true; }
  function measure() {
    var sx = window.pageXOffset || 0, sy = window.pageYOffset || 0;
    for (var i = 0; i < surfaces.length; i++) {
      var s = surfaces[i], r = s.el.getBoundingClientRect();
      s.docLeft = r.left + sx;
      s.docTop = r.top + sy;
      s.width = r.width;
      s.height = r.height;
    }
    measureDue = false;
  }
  window.addEventListener('load', measureSoon);
  setInterval(measureSoon, 2000);   // catches anything else that moves the layout

  if (gallery) {
    surfaces.forEach(function (s) {
      if (s.ground) return;
      s.el.addEventListener('mouseenter', function () { s.live = true; });
      // Keep following until the hover transition back has finished.
      s.el.addEventListener('mouseleave', function () { s.live = false; s.liveUntil = performance.now() + 600; });
    });
  }

  function placeRect(s, t, sx, sy) {
    var r = s.rect;
    if (s.live || (s.liveUntil && t < s.liveUntil)) {
      var b = s.el.getBoundingClientRect();
      r.left = b.left; r.top = b.top; r.width = b.width;
    } else {
      r.left = s.docLeft - sx; r.top = s.docTop - sy; r.width = s.width;
    }
    r.right = r.left + r.width;
    r.bottom = r.top + s.height;
  }

  function surfaceReady(s) {
    if (s.ground || !gallery || !gallery.classList.contains('reveal-ready')) return true;
    return s.el.classList.contains('is-settled');
  }

  // Start every surface with a light, uneven dusting so the page never looks bare.
  function seed(s, width) {
    var n = Math.max(8, Math.ceil(width / COL) + 1);
    var p1 = Math.random() * 6, p2 = Math.random() * 6;
    s.cols = new Float32Array(n);
    s.base = new Float32Array(n);
    s.taper = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1);
      var noise = 0.5 + 0.3 * Math.sin(t * 7 + p1) + 0.2 * Math.sin(t * 17 + p2);
      s.base[i] = s.max * (s.ground ? 0.5 : 0.42) * noise;
      s.cols[i] = s.base[i];
      // Round the ends of each drift so it sits on the photo like real snow.
      s.taper[i] = s.ground ? 1 : Math.pow(Math.sin(Math.PI * t), 0.4);
    }
  }

  function deposit(s, i, amount) {
    var c = s.cols, n = c.length;
    for (var k = -3; k <= 3; k++) {
      var j = i + k;
      if (j >= 0 && j < n) c[j] = Math.min(s.max, c[j] + amount * Math.exp(-(k * k) / 4));
    }
  }

  // Let steep spots slump into their neighbours, and extra snow melt back
  // down towards the starting dusting.
  function settle(s, dt) {
    var c = s.cols, base = s.base, n = c.length;
    for (var i = 1; i < n; i++) {
      var diff = c[i] - c[i - 1];
      if (diff > 1.1 || diff < -1.1) {
        var move = diff * 0.22;
        c[i] -= move;
        c[i - 1] += move;
      }
    }
    var melt = Math.min(1, 0.0012 * dt);
    for (var j = 0; j < n; j++) {
      if (c[j] > base[j]) c[j] += (base[j] - c[j]) * melt;
    }
  }

  // Drawn in the surface's own coordinates, so its shading gradient can be
  // built once and reused every frame.
  function drawDrift(s, r) {
    var c = s.cols, n = c.length, step = r.width / (n - 1);
    ctx.setTransform(dpr, 0, 0, dpr, r.left * dpr, r.top * dpr);
    if (!s.grad) {
      // Bright at the crest, a cooler shade at the base, so the drift has some body.
      s.grad = ctx.createLinearGradient(0, -s.max, 0, 0);
      s.grad.addColorStop(0, colors.pile);
      s.grad.addColorStop(1, colors.shade);
    }
    ctx.beginPath();
    ctx.moveTo(0, 2);
    for (var i = 0; i < n; i++) ctx.lineTo(i * step, -c[i] * s.taper[i]);
    ctx.lineTo(r.width, 2);
    ctx.closePath();
    ctx.globalAlpha = 1;
    ctx.fillStyle = s.grad;
    ctx.fill();
    // A thin outline keeps white drifts readable on the cream light theme.
    ctx.beginPath();
    for (var k = 0; k < n; k++) ctx[k ? 'lineTo' : 'moveTo'](k * step, -c[k] * s.taper[k]);
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawGlint(x, y, size, a) {
    ctx.globalAlpha = a;
    ctx.strokeStyle = colors.snow;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
  }

  // ---- Frame ----

  var last = 0, lastTick = 0;
  var lastScroll = window.pageYOffset || 0;
  var visible = [];
  function frame(t) {
    window.requestAnimationFrame(frame);
    if (lastTick) monitor(t, t - lastTick);
    lastTick = t;
    // The lower levels draw every other frame or so (~30fps).
    if (quality.minFrame && last && t - last < quality.minFrame) return;

    // Normalise to 60fps steps; cap the jump after the tab was in the background.
    var dt = last ? Math.min((t - last) / 16.67, 3) : 1;
    last = t;
    var sx = window.pageXOffset || 0;
    var scroll = window.pageYOffset || 0;
    var dy = scroll - lastScroll;
    lastScroll = scroll;
    var wind = windAt(t, dt);
    var damp = Math.pow(0.93, dt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bufW, bufH);

    visible.length = 0;
    if (quality.drifts) {
      if (measureDue) measure();
      for (var si = 0; si < surfaces.length; si++) {
        var s = surfaces[si];
        if (!surfaceReady(s)) continue;
        placeRect(s, t, sx, scroll);
        var rect = s.rect;
        if (rect.bottom < -20 || rect.top - s.max - 10 > h || rect.width < 1) continue;
        if (!s.cols) seed(s, rect.width);
        s.landed = 0;
        visible.push(s);
      }
    }

    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      var prevY = f.y;

      if (quality.cursor && pointer.active) {
        var dx = f.x - pointer.x, dyp = f.y - pointer.y;
        var d2 = dx * dx + dyp * dyp, R = 130;
        if (d2 < R * R && d2 > 0.01) {
          var dist = Math.sqrt(d2), push = (1 - dist / R) * (1 - dist / R) * 2.2;
          var nx = dx / dist, ny = dyp / dist;
          // Push outward with a sideways twist, plus a little of the mouse's own motion.
          f.vx += (nx - ny * 0.7) * push + pointer.vx * 0.015 * (1 - dist / R);
          f.py += (ny + nx * 0.7) * push * 0.6 + pointer.vy * 0.015 * (1 - dist / R);
        }
      }
      f.vx *= damp;
      f.py *= damp;

      f.sway += f.swaySpeed * dt;
      f.x += (Math.sin(f.sway) * f.swayAmp + wind * (0.35 + f.z * 0.9) + f.vx) * dt;
      f.y += (f.vy + f.py) * dt - dy * f.depth;
      f.angle += (f.spin + wind * 0.004) * dt;
      f.tilt += f.tiltSpeed * dt;
      f.twinkle += 0.05 * dt;

      // Near flakes land on drifts; distant ones fall on past them.
      if (f.z > 0.4 && f.vy + f.py > 0) {
        for (var vi = 0; vi < visible.length; vi++) {
          var sv = visible[vi], rv = sv.rect;
          if (sv.landed > 2 || f.x < rv.left || f.x > rv.right) continue;
          var n = sv.cols.length;
          var col = Math.round((f.x - rv.left) / rv.width * (n - 1));
          var surfaceY = rv.top - sv.cols[col] * sv.taper[col];
          // Compare against where the surface was last frame too, since scrolling moves it.
          if (prevY - (surfaceY + dy) < 0 && f.y - surfaceY >= 0) {
            deposit(sv, col, f.crystal ? 1.4 : 0.4 + f.r * 0.1);
            sv.landed++;
            if (quality.glints && Math.random() < 0.35) glints.push({ s: sv, col: col, life: 0, size: 2 + Math.random() * 2.5 });
            flakes[i] = f = makeFlake(false);
            break;
          }
        }
      }

      var margin = f.r * 3;
      if (f.y < -margin) {
        // Carried off the top by scrolling down: come back in from the bottom.
        f.y = h + margin - ((-margin - f.y) % (h + margin * 2));
      } else if (f.y > h + margin) {
        if (dy < 0) {
          // Carried off the bottom by scrolling up: come back in from the top.
          f.y = -margin + ((f.y - h - margin) % (h + margin * 2));
        } else {
          flakes[i] = f = makeFlake(false);
        }
      }
      if (f.x < -margin) f.x += w + margin * 2;
      else if (f.x > w + margin) f.x -= w + margin * 2;
    }

    // Drifts first, so falling snow passes in front of them.
    for (var di = 0; di < visible.length; di++) {
      var sd = visible[di];
      settle(sd, dt);
      drawDrift(sd, sd.rect);
      // The odd sparkle on the snow.
      if (quality.glints && Math.random() < 0.006 * dt) {
        glints.push({ s: sd, col: (Math.random() * sd.cols.length) | 0, life: 0, size: 1.5 + Math.random() * 2.5 });
      }
    }
    for (var gi = glints.length - 1; gi >= 0; gi--) {
      var g = glints[gi];
      g.life += 0.025 * dt;
      if (g.life >= 1 || visible.indexOf(g.s) < 0) { glints.splice(gi, 1); continue; }
      var gr = g.s.rect, gn = g.s.cols.length;
      drawGlint(gr.left + g.col * gr.width / (gn - 1), gr.top - g.s.cols[g.col] * g.s.taper[g.col] - 1,
        g.size, Math.sin(Math.PI * g.life));
    }

    for (var fi = 0; fi < flakes.length; fi++) {
      var fl = flakes[fi];
      if (fl.crystal) {
        var size = fl.r * 3;
        // Never fully edge-on: a six-fold flake looks the same mirrored, and a
        // zero-width flake shows up as a thin slash.
        var ca = Math.cos(fl.angle), sa = Math.sin(fl.angle), tilt = 0.4 + 0.6 * Math.abs(Math.cos(fl.tilt));
        ctx.globalAlpha = fl.alpha * (0.78 + 0.22 * Math.sin(fl.twinkle));
        ctx.setTransform(ca * tilt * dpr, sa * tilt * dpr, -sa * dpr, ca * dpr, fl.x * dpr, fl.y * dpr);
        ctx.drawImage(crystalSprites[fl.variant], -size / 2, -size / 2, size, size);
      } else {
        ctx.globalAlpha = fl.alpha;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.drawImage(dotSprite, fl.x - fl.r * 2, fl.y - fl.r * 2, fl.r * 4, fl.r * 4);
      }
    }
    ctx.globalAlpha = 1;
    pointer.vx *= 0.8;
    pointer.vy *= 0.8;
  }

  readColors();
  resize();
  window.addEventListener('resize', resize);
  // Follow the light/dark toggle in the menu.
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.requestAnimationFrame(frame);
})();
