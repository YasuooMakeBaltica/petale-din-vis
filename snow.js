// Snowfall for the Christmas page: a fixed canvas behind the content,
// mostly soft dots with a few slowly turning six-armed crystals.
(function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var w = 0, h = 0, dpr = 1, color = '#ffffff';
  var bufW = 0, bufH = 0;
  var flakes = [];
  var crystal = document.createElement('canvas');
  var CRYSTAL_SIZE = 64;

  function readColor() {
    color = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim() || '#ffffff';
    drawCrystal();
  }

  // Pre-render one crystal so each frame only has to stamp and rotate it.
  function drawCrystal() {
    crystal.width = crystal.height = CRYSTAL_SIZE;
    var c = crystal.getContext('2d');
    var mid = CRYSTAL_SIZE / 2, arm = mid - 4;
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.translate(mid, mid);
    for (var i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -arm);
      c.moveTo(0, -arm * 0.55);
      c.lineTo(-arm * 0.25, -arm * 0.78);
      c.moveTo(0, -arm * 0.55);
      c.lineTo(arm * 0.25, -arm * 0.78);
      c.stroke();
      c.rotate(Math.PI / 3);
    }
  }

  function makeFlake(anywhere) {
    var isCrystal = Math.random() < 0.18;
    var r = isCrystal ? 5 + Math.random() * 6 : 1 + Math.random() * 2.4;
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -r * 2,
      r: r,
      crystal: isCrystal,
      // How far the flake moves with the page when scrolling: small distant
      // dots lag behind, large near ones keep up, which reads as depth.
      depth: isCrystal ? 0.55 + Math.random() * 0.25 : 0.2 + (r / 3.4) * 0.35,
      vy: 0.35 + Math.random() * 0.45 + (isCrystal ? 0.1 : r * 0.12),
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.006 + Math.random() * 0.012,
      drift: 0.3 + Math.random() * 0.7,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.012,
      alpha: isCrystal ? 0.55 + Math.random() * 0.35 : 0.4 + Math.random() * 0.5
    };
  }

  function resize() {
    var widthChanged = window.innerWidth !== bufW;
    w = window.innerWidth;
    h = window.innerHeight;
    // Phone browsers resize the viewport whenever the address bar slides in or
    // out during a scroll. Reallocating the canvas then would wipe the snow, so
    // keep the buffer at the tallest height seen and only rebuild on a real
    // width change (rotation, window resize).
    var newH = widthChanged ? h : Math.max(bufH, h);
    if (widthChanged || newH !== bufH) {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      bufW = w;
      bufH = newH;
      canvas.width = Math.round(bufW * dpr);
      canvas.height = Math.round(bufH * dpr);
      canvas.style.width = bufW + 'px';
      canvas.style.height = bufH + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (widthChanged) {
      // Scale the count with screen area so phones are not overloaded.
      var target = Math.round(Math.min(130, Math.max(35, (w * h) / 9000)));
      while (flakes.length < target) flakes.push(makeFlake(true));
      flakes.length = target;
    }
  }

  var last = 0;
  var lastScroll = window.pageYOffset || 0;
  function frame(t) {
    // Normalise to 60fps steps; cap the jump after the tab was in the background.
    var dt = last ? Math.min((t - last) / 16.67, 3) : 1;
    last = t;
    var scroll = window.pageYOffset || 0;
    var dy = scroll - lastScroll;
    lastScroll = scroll;

    ctx.clearRect(0, 0, bufW, bufH);
    ctx.fillStyle = color;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.sway += f.swaySpeed * dt;
      f.y += f.vy * dt - dy * f.depth;
      f.x += Math.sin(f.sway) * f.drift * 0.5 * dt;
      f.angle += f.spin * dt;

      var margin = f.r * 2;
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
      if (f.x < -margin) f.x = w + f.r;
      else if (f.x > w + margin) f.x = -f.r;

      ctx.globalAlpha = f.alpha;
      if (f.crystal) {
        var s = f.r * 2;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.angle);
        ctx.drawImage(crystal, -f.r, -f.r, s, s);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    window.requestAnimationFrame(frame);
  }

  readColor();
  resize();
  window.addEventListener('resize', resize);
  // Follow the light/dark toggle in the menu.
  new MutationObserver(readColor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.requestAnimationFrame(frame);
})();
