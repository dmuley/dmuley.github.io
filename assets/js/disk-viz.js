(function () {
  'use strict';

  // ---- Disk model -------------------------------------------------------
  var NR = 100, NPHI = 136, NTHETA = 26;
  var R_GRID_MIN = 1, R_OUT = 100;         // au; the grid is built over 1-100 au
  var R_CLIP = 5;                          // cells inside this radius are dropped
  var TH_HALF = 0.6;                       // theta spans pi/2 +/- 0.6
  var TILT = 30 * Math.PI / 180;           // initial polar-axis angle from the screen plane, toward viewer
  var THETA_REFINE = 8;                    // fill resolution along theta (the large-dust layer is thinner than one grid cell)
  var DYNAMIC_RANGE = 6;                   // decades shown below the peak gas density

  var DUST_TO_GAS = 0.01;                  // global dust-to-gas ratio; dust colour scales are referenced to this fraction of the peak gas density
  var INFERNO = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
  var BLUES = [[2, 8, 30], [8, 29, 88], [12, 60, 140], [33, 102, 172], [65, 150, 205], [116, 196, 220], [180, 228, 238], [240, 252, 255]];

  var FIELDS = [
    { id: 'gas',   label: 'Gas',                              h: 0.075, eps: 1,     map: BLUES,   ref: 1 },
    { id: 'small', label: 'Small dust (\u00b5m / sub-\u00b5m)', h: 0.07,  eps: 0.001, map: INFERNO, ref: DUST_TO_GAS },
    { id: 'large', label: 'Large dust (mm / sub-mm)',         h: 0.02,  eps: 0.009, map: INFERNO, ref: DUST_TO_GAS }
  ];

  var logR = [], phis = [], thetas = [];
  for (var i = 0; i < NR; i++) logR.push(Math.log(R_GRID_MIN) + (Math.log(R_OUT) - Math.log(R_GRID_MIN)) * i / (NR - 1));
  for (i = 0; i < NPHI; i++) phis.push(2 * Math.PI * i / NPHI);
  for (i = 0; i < NTHETA; i++) thetas.push(Math.PI / 2 - TH_HALF + 2 * TH_HALF * i / (NTHETA - 1));

  var rGrid = logR.map(Math.exp).filter(function (r) { return r >= R_CLIP; });

  // rho = eps * Sigma / (sqrt(2 pi) H) * exp(-z^2 / 2H^2), Sigma ~ 1/r, H = h r, eps = dust-to-gas ratio (1 for gas).
  // Normalised to the peak gas density (times the global dust-to-gas ratio for the dust colour scales).
  var RHO_REF = 1 / (FIELDS[0].h * rGrid[0] * rGrid[0]);
  function density(field, r, theta) {
    var H = field.h * r, z = r * Math.cos(theta);
    return field.eps / (field.h * r * r) * Math.exp(-0.5 * z * z / (H * H)) / (RHO_REF * field.ref);
  }

  function colour(t, map) {
    t = Math.max(0, Math.min(1, t));
    var x = t * (map.length - 1), k = Math.min(map.length - 2, Math.floor(x)), f = x - k;
    var a = map[k], b = map[k + 1];
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * f) + ',' + Math.round(a[1] + (b[1] - a[1]) * f) + ',' + Math.round(a[2] + (b[2] - a[2]) * f) + ')';
  }
  function norm(field, r, theta) {
    return 1 + Math.log10(Math.max(density(field, r, theta), 1e-300)) / DYNAMIC_RANGE;
  }

  // ---- Pane 1 -----------------------------------------------------------
  function mountDiskPane(el) {
    el.innerHTML =
      '<fieldset class="dv-controls"><legend>Density field</legend></fieldset>' +
      '<div class="dv-stage"><canvas class="dv-canvas" role="img" aria-label="Spherical-polar grid of a protoplanetary disk coloured by density, initially viewed with the polar axis tilted 30 degrees toward the viewer. Drag to rotate to any angle."></canvas>' +
      '<div class="dv-colorbar"><div class="dv-bar"></div><div class="dv-ticks"></div><div class="dv-barlabel"></div></div></div>' +
      '<p class="dv-caption">Spherical grid clipped to 5\u2013100 au (log-spaced radii from a 1\u2013100 au, 100-point grid; 136 azimuths; 26 polar angles over \u03c0/2 \u00b1 0.6), with every cell edge drawn. The near half of the outer wall is cut away to show the interior. Drag to rotate the disk to any viewing angle.</p>';

    var controls = el.querySelector('.dv-controls');
    var reset = document.createElement('button');
    reset.type = 'button'; reset.className = 'dv-reset'; reset.textContent = 'Reset view';
    controls.appendChild(reset);
    var canvas = el.querySelector('canvas');
    var ctx = canvas.getContext('2d');
    var SPIN0 = 0.4;
    var state = { field: FIELDS[0], spin: SPIN0, tilt: TILT };
    var name = 'dv-field-' + Math.random().toString(36).slice(2);

    FIELDS.forEach(function (f, idx) {
      var label = document.createElement('label');
      var input = document.createElement('input');
      input.type = 'radio'; input.name = name; input.value = f.id; input.checked = idx === 0;
      input.addEventListener('change', function () { state.field = f; updateBar(); draw(); });
      label.appendChild(input);
      label.appendChild(document.createTextNode(' ' + f.label + ' (h = ' + f.h + ')'));
      controls.appendChild(label);
    });

    var barLabel = el.querySelector('.dv-barlabel'), bar = el.querySelector('.dv-bar'), ticks = el.querySelector('.dv-ticks');
    function updateBar() {
      var stops = [];
      for (var s = 0; s <= 10; s++) stops.push(colour(1 - s / 10, state.field.map));
      barLabel.innerHTML = state.field.ref === 1 ? 'log\u2081\u2080 \u03c1 / \u03c1<sub>gas,max</sub>' : 'log\u2081\u2080 \u03c1 / (0.01 \u03c1<sub>gas,max</sub>)';
      bar.style.background = 'linear-gradient(' + stops.join(',') + ')';
    }
    updateBar();
    for (var d = 0; d <= DYNAMIC_RANGE; d++) {
      var tick = document.createElement('span');
      tick.textContent = String(-d);
      tick.style.top = (100 * d / DYNAMIC_RANGE) + '%';
      ticks.appendChild(tick);
    }

    var W = 0, H = 0, scale = 1;

    function project(x, y, z) {
      var cT = Math.cos(state.tilt), sT = Math.sin(state.tilt);
      var rx = x * Math.cos(state.spin) - y * Math.sin(state.spin);
      var ry = x * Math.sin(state.spin) + y * Math.cos(state.spin);
      return [W / 2 + rx * scale, H / 2 - (z * cT + ry * sT) * scale, z * sT - ry * cT];
    }
    function sph(r, th, ph) {
      return project(r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), r * Math.cos(th));
    }
    // Path helpers: shapes are accumulated into one path and painted once, which keeps redraws fast (notably in Safari)
    function addPoly(pts) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    }
    function paintPath(fill) {
      ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.lineWidth = 0.5;
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
    }
    function line(pts) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    }

    var fine = [];
    for (var j = 0; j <= (NTHETA - 1) * THETA_REFINE; j++) fine.push(thetas[0] + 2 * TH_HALF * j / ((NTHETA - 1) * THETA_REFINE));
    var rs = rGrid;

    function draw() {
      var rect = canvas.getBoundingClientRect();
      var dpr = window.devicePixelRatio || 1;
      W = rect.width; H = rect.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.beginPath();
      scale = Math.min(W / 230, H / 215);
      var f = state.field, k, i, p;

      var rIn = rs[0], rOut = rs[rs.length - 1], nr = rs.length, mid = Math.PI / 2;
      var dphi = 2 * Math.PI / NPHI;

      function halves(r) {
        var d = [];
        for (var k = 0; k < NPHI; k++) d.push({ k: k, depth: sph(r, mid, phis[k] + dphi / 2)[2] });
        d.sort(function (a, b) { return a.depth - b.depth; });
        return { far: d.slice(0, NPHI / 2).map(function (w) { return w.k; }), near: d.slice(NPHI / 2).map(function (w) { return w.k; }) };
      }
      function wallFill(r, ks) {
        // Bands darker than the colour scale floor all share one colour, so merge consecutive ones (up to one grid cell) into a single band
        var j = 0, n = fine.length - 1;
        while (j < n) {
          var t = norm(f, r, 0.5 * (fine[j] + fine[j + 1])), j1 = j + 1;
          if (t <= 0) while (j1 < n && j1 - j < THETA_REFINE && norm(f, r, 0.5 * (fine[j1] + fine[j1 + 1])) <= 0) j1++;
          ks.forEach(function (k) {
            var p0 = phis[k], p1 = p0 + dphi;
            addPoly([sph(r, fine[j], p0), sph(r, fine[j], p1), sph(r, fine[j1], p1), sph(r, fine[j1], p0)]);
          });
          paintPath(colour(t, f.map));
          j = j1;
        }
      }

      // Back-to-front fills: far outer wall, midplane, then the inner wall's near half (faces the viewer)
      wallFill(rOut, halves(rOut).far);
      for (i = 0; i < nr - 1; i++) {
        for (k = 0; k < NPHI; k++) {
          var q0 = phis[k], q1 = q0 + dphi;
          addPoly([sph(rs[i], mid, q0), sph(rs[i + 1], mid, q0), sph(rs[i + 1], mid, q1), sph(rs[i], mid, q1)]);
        }
        paintPath(colour(norm(f, Math.sqrt(rs[i] * rs[i + 1]), mid), f.map));
      }
      wallFill(rIn, halves(rIn).near);

      // Every cell edge (constant r, theta or phi): thin in the midplane, thicker on the four bounding surfaces
      function ring(r, th) {
        var q = [];
        for (var k = 0; k <= NPHI; k++) q.push(sph(r, th, 2 * Math.PI * k / NPHI));
        line(q);
      }
      function radials(th) {
        for (var k = 0; k < NPHI; k++) line([sph(rIn, th, phis[k]), sph(rOut, th, phis[k])]);
      }
      function surfaceR(th) { for (var i = 0; i < nr; i++) ring(rs[i], th); radials(th); }
      ctx.lineWidth = 0.35;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      surfaceR(mid);
      ctx.stroke();

      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      [rIn, rOut].forEach(function (r) {            // inner and outer walls
        for (var t = 0; t < NTHETA; t++) ring(r, thetas[t]);
        for (var k = 0; k < NPHI; k++) line([sph(r, thetas[0], phis[k]), sph(r, thetas[NTHETA - 1], phis[k])]);
      });
      surfaceR(thetas[0]);                          // upper and lower polar surfaces
      surfaceR(thetas[NTHETA - 1]);
      ctx.stroke();

      ctx.lineWidth = 2.4;                          // domain corners and midplane outline
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      [rIn, rOut].forEach(function (r) {
        ring(r, thetas[0]); ring(r, thetas[NTHETA - 1]); ring(r, mid);
      });
      ctx.stroke();
    }

    // Drag to spin
    var dragX = null, dragY = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', function (e) { dragX = e.clientX; dragY = e.clientY; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (dragX === null) return;
      state.spin += (e.clientX - dragX) * 0.008; dragX = e.clientX;
      state.tilt = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, state.tilt + (e.clientY - dragY) * 0.008)); dragY = e.clientY;
      if (!pending) { pending = true; requestAnimationFrame(function () { pending = false; draw(); }); }
    });
    canvas.addEventListener('pointerup', function () { dragX = null; });
    reset.addEventListener('click', function () { state.spin = SPIN0; state.tilt = TILT; draw(); });
    canvas.addEventListener('pointercancel', function () { dragX = null; });
    var pending = false;

    var onResize = function () { draw(); };
    window.addEventListener('resize', onResize);
    draw();
    return function () { window.removeEventListener('resize', onResize); };
  }

  // ---- Pane framework ---------------------------------------------------
  var PANES = [{ title: 'Disk structure', mount: mountDiskPane }];

  function init(root) {
    var tabs = document.createElement('div');
    tabs.className = 'dv-tabs'; tabs.setAttribute('role', 'tablist');
    var body = document.createElement('div');
    body.className = 'dv-pane'; body.setAttribute('role', 'tabpanel');
    root.appendChild(tabs); root.appendChild(body);
    var cleanup = null;

    function show(i) {
      if (cleanup) cleanup();
      Array.prototype.forEach.call(tabs.children, function (b, j) { b.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
      body.innerHTML = '';
      cleanup = PANES[i].mount(body);
    }
    PANES.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = p.title;
      b.addEventListener('click', function () { show(i); });
      tabs.appendChild(b);
    });
    show(0);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var root = document.getElementById('disk-viz');
    if (root) init(root);
  });
})();
