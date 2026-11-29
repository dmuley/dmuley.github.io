(function () {
  'use strict';

  // ---- Disk model -------------------------------------------------------
  var NR = 100, NPHI = 136, NTHETA = 26;
  var R_GRID_MIN = 1, R_OUT = 100;         // au; the grid is built over 1-100 au
  var R_CLIP = 5;                          // cells inside this radius are dropped
  var TH_HALF = 0.6;                       // theta spans pi/2 +/- 0.6
  var TILT = 30 * Math.PI / 180;           // initial polar-axis angle from the screen plane, toward viewer
  var DYNAMIC_RANGE = 6;                   // decades shown below the peak gas density
  var GAP_RADIUS = 25, GAP_WIDTH = 5, GAP_DEPTH = 0.001, GAP_TIME = 100;
  var DEFAULT_WARP_ANGLE = 0.1;
  var SIM_END = 1000, SIM_RATE = 62.5, SIM_STEP = 2; // orbits, orbits per second, orbits per density update
  var PROFILE_SAMPLES_PER_AU = 40;

  var NPIX = 200;                          // image-plane pixels per side (1 au each)
  var MAX_PHOTONS = 1000000;
  var STRETCH = 0.4;                       // brightness stretch: colour position = (flux / peak)^STRETCH
  var ARCSEC_PER_AU = 1 / 100;             // assumed distance of 100 pc
  var ARCSEC_PER_PIX = 2 * R_OUT / NPIX * ARCSEC_PER_AU;
  var FWHM_TO_SIGMA = 1 / Math.sqrt(8 * Math.LN2);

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

  // rho = eps * Sigma / (sqrt(2 pi) H) * exp(-z^2 / 2H^2), Sigma ~ 1/R, H = h R, with cylindrical radius R.
  // Normalised to the peak gas density (times the global dust-to-gas ratio for the dust colour scales).
  var RHO_REF = 1 / (FIELDS[0].h * rGrid[0] * rGrid[0]);
  function surfaceFactor(radius, time, field) {
    var growth = Math.tanh(time / (2 * GAP_TIME));
    var d = (radius - GAP_RADIUS) / GAP_WIDTH;
    var gap = 1 - growth * (1 - GAP_DEPTH) * Math.exp(-0.5 * d * d * d * d);
    if (field.id === 'small') return gap * Math.exp(-time / 500 * Math.max(0, (radius - 30) / (R_OUT - 30)));
    if (field.id !== 'large') return gap;
    var progress = growth / Math.tanh(SIM_END / (2 * GAP_TIME));
    var dustGap = 1 - progress * (1 - GAP_DEPTH) * Math.exp(-0.5 * d * d * d * d);
    var ring = (radius - GAP_RADIUS - GAP_WIDTH) / 1.75;
    var enhancement = 2.85 * progress * Math.exp(-0.5 * ring * ring * ring * ring);
    var drift = Math.exp(-4 * progress * (1 - Math.exp(-Math.max(0, radius - 35) / 10)));
    return (gap * dustGap + enhancement) * drift;
  }
  function makeSurfaceProfile(field, time) {
    var profile = new Float64Array((R_OUT + 10) * PROFILE_SAMPLES_PER_AU + 1);
    for (var n = 0; n < profile.length; n++) profile[n] = Math.log(surfaceFactor(n / PROFILE_SAMPLES_PER_AU, time, field));
    return profile;
  }
  function surfaceLogAt(profile, radius) {
    var pos = Math.min(radius * PROFILE_SAMPLES_PER_AU, profile.length - 1);
    var index = Math.min(Math.floor(pos), profile.length - 2);
    return profile[index] + (profile[index + 1] - profile[index]) * (pos - index);
  }
  // The inner disk tilts about the x-axis; the outer disk stays fixed, with a smooth transition across the gap.
  function makeWarp(time, amplitude) {
    var angle = amplitude * Math.tanh(time / (2 * GAP_TIME));
    return { angle: angle, sin: Math.sin(angle), cos: Math.cos(angle), gradient: 1.5 * angle / (2 * GAP_WIDTH) };
  }
  function warpAngle(radius, warp) {
    var u = Math.max(0, Math.min(1, (radius - (GAP_RADIUS - GAP_WIDTH)) / (2 * GAP_WIDTH)));
    return warp.angle * (1 - u * u * (3 - 2 * u));
  }
  function diskHeight(y, z, radius, warp) {
    if (radius >= GAP_RADIUS + GAP_WIDTH) return z;
    if (radius <= GAP_RADIUS - GAP_WIDTH) return z * warp.cos - y * warp.sin;
    var angle = warpAngle(radius, warp);
    return z * Math.cos(angle) - y * Math.sin(angle);
  }
  function colour(t, map) {
    t = Math.max(0, Math.min(1, t));
    var x = t * (map.length - 1), k = Math.min(map.length - 2, Math.floor(x)), f = x - k;
    var a = map[k], b = map[k + 1];
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * f) + ',' + Math.round(a[1] + (b[1] - a[1]) * f) + ',' + Math.round(a[2] + (b[2] - a[2]) * f) + ')';
  }
  // ---- Disk panes -------------------------------------------------------
  function mountDiskPane(el, state, radiative) {
    el.innerHTML =
      '<fieldset class="dv-controls"><legend>' + (radiative ? 'Observation type' : 'Density field') + '</legend></fieldset>' +
      '<div class="dv-stage"><canvas class="dv-canvas" role="img" aria-label="' +
      (radiative ? 'Protoplanetary disk density and central star.' : 'Spherical-polar grid of a protoplanetary disk coloured by density.') +
      ' Drag to rotate."></canvas>' +
      '<div class="dv-colorbar"><div class="dv-bar"></div><div class="dv-ticks"></div><div class="dv-barlabel"></div></div></div>' +
      '<p class="dv-caption">' + (radiative
        ? 'This illustrative radiative-transfer model uses the frozen simulation snapshot at ' + state.snapshotTime.toLocaleString() + ' orbits; it is not a full radiative-transfer calculation. The opaque 200\u00d7200 image plane hides the disk, so it is revealed only by collected photons, using an illustrative opacity and brightness stretch. For molecular lines and near-infrared, stellar photons scatter off disk points, travel toward the viewer, and add exp(\u2212(\u03c4<sub>star</sub> + \u03c4<sub>obs</sub>)) to the pixel they hit. Millimeter/submillimeter photons originate in the disk and carry only exp(\u2212\u03c4<sub>obs</sub>). The disk orientation is locked while photons accumulate; rotating or restarting discards collected images. Finished images feed the Mock observations tab.'
        : 'This illustrative analytical model is not a hydrodynamical simulation. A gap opens around 25 au on a 100-orbit timescale, while the inner disk gradually tilts relative to the outer disk toward the selected final misalignment. Small grains gradually deplete beyond 30 au to suggest radial drift. Large grains form a deeper gap and an enhanced ring near 30 au, while the outer disk is more strongly depleted. These prescribed changes do not enforce mass conservation. Density is shown as a translucent projection through the volume on a fixed grid. Drag to rotate. Pause or rewind to pass the current disk to Radiative transfer; playing again or changing the snapshot clears collected images.') + '</p>';

    var controls = el.querySelector('.dv-controls');
    var reset = document.createElement('button');
    reset.type = 'button'; reset.className = 'dv-reset'; reset.textContent = 'Reset view';
    controls.appendChild(reset);
    var canvas = el.querySelector('canvas');
    var ctx = canvas.getContext('2d');
    var fieldIndex = radiative ? 'radiativeField' : 'simulationField';
    var labels = ['Molecular lines', 'Near-infrared', 'Millimeter/submillimeter continuum'];
    var name = 'dv-field-' + Math.random().toString(36).slice(2);

    FIELDS.forEach(function (f, idx) {
      var label = document.createElement('label');
      var input = document.createElement('input');
      input.type = 'radio'; input.name = name; input.value = f.id; input.checked = state[fieldIndex] === f;
      input.addEventListener('change', function () {
        state[fieldIndex] = f;
        if (radiative) useField(f);
        updateBar(); draw();
      });
      label.appendChild(input);
      label.appendChild(document.createTextNode(' ' + (radiative ? labels[idx] : f.label + ' (h = ' + f.h + ')')));
      controls.appendChild(label);
    });

    var photonControls = null, statusEl = null, countInput = null;
    var barLabel = el.querySelector('.dv-barlabel'), bar = el.querySelector('.dv-bar'), ticks = el.querySelector('.dv-ticks');
    function updateBar() {
      var stops = [], field = state[fieldIndex], photonMode = radiative;
      for (var s = 0; s <= 10; s++) stops.push(colour(1 - s / 10, field.map));
      if (photonMode) barLabel.textContent = 'Collected photon flux / maximum (stretched)';
      else barLabel.innerHTML = field.ref === 1 ? 'log\u2081\u2080 \u03c1 / \u03c1<sub>gas,max</sub>' : 'log\u2081\u2080 \u03c1 / (0.01 \u03c1<sub>gas,max</sub>)';
      bar.style.background = 'linear-gradient(' + stops.join(',') + ')';
      ticks.innerHTML = '';
      var n = photonMode ? 5 : DYNAMIC_RANGE;
      for (var d = 0; d <= n; d++) {
        var tick = document.createElement('span');
        tick.textContent = photonMode ? Math.pow(1 - d / n, 1 / STRETCH).toFixed(2) : String(-d);
        tick.style.top = (100 * d / n) + '%';
        ticks.appendChild(tick);
      }
      if (photonControls) photonControls.hidden = !photonMode;
    }

    if (radiative) {
      photonControls = document.createElement('div');
      photonControls.className = 'dv-photons';
      photonControls.innerHTML = '<label>Photons to emit <input type="number" class="dv-count" min="100" max="' + MAX_PHOTONS + '" step="1000" value="10000"> (max 1,000,000)</label>' +
        '<button type="button" class="dv-restart">Restart</button><span class="dv-status" role="status"></span>';
      controls.appendChild(photonControls);
      countInput = photonControls.querySelector('.dv-count');
      countInput.value = state.total;
      statusEl = photonControls.querySelector('.dv-status');
      countInput.addEventListener('change', function () {
        totalPhotons = state.total = Math.max(100, Math.min(MAX_PHOTONS, Math.round(Number(countInput.value)) || 10000));
        countInput.value = totalPhotons;
        restartPhotons();
      });
      photonControls.querySelector('.dv-restart').addEventListener('click', restartPhotons);
    }
    var simControls, simButton, simTime, simSlider, stopSimulation, simRunning = false, simRaf = null, simLast = null, simDrawn = null, simSampleDrawn = null;
    function simulationSample() { return Math.floor(state.simulationTime / SIM_STEP) * SIM_STEP; }
    if (!radiative) {
      simControls = document.createElement('div');
      simControls.className = 'dv-photons';
      simControls.innerHTML = '<button type="button" class="dv-sim-start" aria-label="Play simulation" title="Play simulation"><span aria-hidden="true">\u25b6</span></button>' +
        '<button type="button" class="dv-sim-reset" aria-label="Rewind simulation" title="Rewind simulation"><span aria-hidden="true">\u25c0\u25c0</span></button>' +
        '<label>Time (orbits) <input type="range" class="dv-sim-time" min="0" max="' + SIM_END + '" step="' + SIM_STEP + '"></label>' +
        '<output class="dv-status dv-sim-status"></output>' +
        '<label>Misalignment (radians) <input type="range" class="dv-warp-angle" min="0" max="0.4" step="0.01" value="' + state.warpAngle + '"></label>' +
        '<output class="dv-warp-value">' + state.warpAngle.toFixed(2) + ' rad</output>';
      controls.appendChild(simControls);
      simButton = simControls.querySelector('.dv-sim-start');
      simSlider = simControls.querySelector('.dv-sim-time');
      simTime = simControls.querySelector('.dv-sim-status');
      function updateSimulationControls() {
        simSlider.value = simulationSample();
        simTime.textContent = simulationSample().toLocaleString() + ' / ' + SIM_END.toLocaleString() + ' orbits';
        var action = simRunning ? 'Pause simulation' : 'Play simulation';
        simButton.setAttribute('aria-label', action);
        simButton.title = action;
        simButton.firstChild.textContent = simRunning ? '\u275a\u275a' : '\u25b6';
      }
      stopSimulation = function () {
        simRunning = false; simLast = null; simDrawn = null;
        if (simRaf !== null) cancelAnimationFrame(simRaf);
        simRaf = null;
        updateSimulationControls();
      };
      function captureSnapshot() {
        state.simulationTime = simulationSample();
        if (state.snapshotTime !== state.simulationTime || state.snapshotWarpAngle !== state.warpAngle) state.mc = {};
        state.snapshotTime = state.simulationTime;
        state.snapshotWarpAngle = state.warpAngle;
        if (state.refresh) state.refresh();
        updateSimulationControls();
      }
      function simulationFrame(now) {
        if (!simRunning) return;
        if (document.hidden) simLast = null;
        else {
          if (simLast !== null) state.simulationTime = Math.min(SIM_END, state.simulationTime + Math.min(0.25, (now - simLast) / 1000) * SIM_RATE);
          simLast = now;
          if ((simDrawn === null || now - simDrawn >= 100 || state.simulationTime >= SIM_END) && simSampleDrawn !== simulationSample()) {
            simDrawn = now; simSampleDrawn = simulationSample();
            updateSimulationControls(); draw();
          }
          if (state.simulationTime >= SIM_END) { stopSimulation(); captureSnapshot(); return; }
        }
        simRaf = requestAnimationFrame(simulationFrame);
      }
      simButton.addEventListener('click', function () {
        if (simRunning) { stopSimulation(); captureSnapshot(); draw(); return; }
        if (state.simulationTime >= SIM_END) state.simulationTime = 0;
        state.snapshotTime = null; state.mc = {};
        if (state.refresh) state.refresh();
        simRunning = true; simLast = null; simDrawn = null; simSampleDrawn = null;
        updateSimulationControls();
        simRaf = requestAnimationFrame(simulationFrame);
      });
      simControls.querySelector('.dv-sim-reset').addEventListener('click', function () {
        stopSimulation(); state.simulationTime = 0; captureSnapshot(); draw();
      });
      simSlider.addEventListener('input', function () {
        var time = Number(simSlider.value), capture = simRunning || state.snapshotTime !== null;
        stopSimulation(); state.simulationTime = time;
        if (capture) captureSnapshot();
        else updateSimulationControls();
        draw();
      });
      var warpInput = simControls.querySelector('.dv-warp-angle'), warpValue = simControls.querySelector('.dv-warp-value');
      warpInput.addEventListener('input', function () {
        state.warpAngle = Number(warpInput.value);
        warpValue.textContent = state.warpAngle.toFixed(2) + ' rad';
        if (state.snapshotTime !== null) captureSnapshot();
        draw();
      });
      updateSimulationControls();
    }
    updateBar();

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
    function line(pts) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    }

    var rs = rGrid;
    var volumeCanvas = document.createElement('canvas');
    var volumeCtx = volumeCanvas.getContext('2d');
    var surfaceLogs, cachedField = null, cachedTime = -1;

    function drawVolume(field, rIn, rOut) {
      var sampleTime = simulationSample();
      if (cachedField !== field || cachedTime !== sampleTime) {
        surfaceLogs = makeSurfaceProfile(field, sampleTime);
        cachedField = field; cachedTime = sampleTime;
      }
      var width = Math.max(1, Math.min(400, Math.round(W)));
      var height = Math.max(1, Math.round(width * H / W));
      volumeCanvas.width = width;
      volumeCanvas.height = height;
      var image = volumeCtx.createImageData(width, height), pixels = image.data;
      var cT = Math.cos(state.tilt), sT = Math.sin(state.tilt);
      var cS = Math.cos(state.spin), sS = Math.sin(state.spin), warp = makeWarp(sampleTime, state.warpAngle);
      var pixelScale = W / (width * scale), halfTheta = Math.sin(TH_HALF);
      var logFactor = Math.log(field.eps / (field.h * RHO_REF * field.ref));
      var invRange = 1 / (DYNAMIC_RANGE * Math.LN10), invH2 = 0.5 / (field.h * field.h);

      // Largest |z|/r with visible density (at the inner edge); everything outside this wedge is skipped
      var A = logFactor - Math.log(rIn * rIn * Math.cos(TH_HALF) * Math.cos(TH_HALF)) + Math.log(field.id === 'large' ? 5 : 1) + DYNAMIC_RANGE * Math.LN10;
      var wedge = Math.min(halfTheta, 1.001 * field.h * Math.sqrt(2 * Math.max(A, 0)));
      var broadWedge = wedge + Math.abs(warp.sin);
      var absSin = Math.max(Math.abs(sT) + Math.abs(warp.sin) + (GAP_RADIUS + GAP_WIDTH) * warp.gradient, 0.05);
      var rate = Math.abs(sT) + broadWedge;

      // Front-to-back compositing with adaptive steps: the broadened wedge encloses the tilted layer,
      // while inside the layer each step moves at most a quarter of the local scale height vertically.
      for (var y = 0; y < height; y++) {
        var up = (height / 2 - y - 0.5) * pixelScale;
        for (var x = 0; x < width; x++) {
          var right = (x + 0.5 - width / 2) * pixelScale;
          var remaining = rOut * rOut - right * right - up * up;
          if (remaining <= 0 || wedge <= 0) continue;
          var extent = Math.sqrt(remaining), path = 2 * extent;
          var red = 0, green = 0, blue = 0, opacity = 0, travelled = 0;
          while (travelled < path && opacity < 0.995) {
            var depth = extent - travelled;
            var z = up * cT + depth * sT;
            var r2 = right * right + up * up + depth * depth, r = Math.sqrt(r2);
            var gap = Math.abs(z) - broadWedge * r;
            if (gap > 0) { travelled += Math.max(0.02, 0.9 * gap / rate); continue; }
            if (r2 < rIn * rIn) { travelled += 0.5; continue; }
            var step = Math.min(0.25 * field.h * r / absSin, 0.1 * r);
            depth -= 0.5 * step;
            z = up * cT + depth * sT;
            r2 = right * right + up * up + depth * depth; r = Math.sqrt(r2);
            travelled += step;
            var ry = up * sT - depth * cT;
            var diskY = -right * sS + ry * cS;
            z = diskHeight(diskY, z, r, warp);
            if (r2 < rIn * rIn || z * z > r2 * halfTheta * halfTheta) continue;
            var cylindrical2 = r2 - z * z, cylindrical = Math.sqrt(cylindrical2);
            var surfaceLog = surfaceLogAt(surfaceLogs, cylindrical);
            var t = 1 + (logFactor - Math.log(cylindrical2) - z * z * invH2 / cylindrical2 + surfaceLog) * invRange;
            if (t <= 0) continue;
            t = Math.min(t, 1);
            var alpha = 1 - Math.exp(-t * t * step * 0.3 / (field.h * r));
            var weight = (1 - opacity) * alpha;
            var pos = t * (field.map.length - 1);
            var index = Math.min(field.map.length - 2, Math.floor(pos)), blend = pos - index;
            var a = field.map[index], b = field.map[index + 1];
            red += weight * (a[0] + (b[0] - a[0]) * blend);
            green += weight * (a[1] + (b[1] - a[1]) * blend);
            blue += weight * (a[2] + (b[2] - a[2]) * blend);
            opacity += weight;
          }
          if (opacity > 0) {
            var offset = 4 * (y * width + x);
            pixels[offset] = red / opacity;
            pixels[offset + 1] = green / opacity;
            pixels[offset + 2] = blue / opacity;
            pixels[offset + 3] = 255 * opacity;
          }
        }
      }
      volumeCtx.putImageData(image, 0, 0);
      ctx.drawImage(volumeCanvas, 0, 0, W, H);
    }

    // ---- Photon imaging (radiative pane): stellar scattering for gas and small dust, thermal emission for large dust ----
    var TAU0 = 0.6;                              // illustrative radial midplane optical depth scale at the inner edge
    var PHOTON_SPEED = 200, GLIDE = 0.35, MAX_VISIBLE = 400;
    var imageCanvas = document.createElement('canvas');
    imageCanvas.width = imageCanvas.height = NPIX;
    var photons = [], photonField = null, lastTime = null, spawnDebt = 0, raf = null;
    var totalPhotons = state.total, shownEmitted = -1, cur = null;
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var sinWedge = Math.sin(TH_HALF), rInner = rGrid[0], rOuter = rGrid[rGrid.length - 1];
    var rtProfiles = {}, rtWarp = radiative ? makeWarp(state.snapshotTime, state.snapshotWarpAngle) : null;
    if (radiative) FIELDS.forEach(function (field) { rtProfiles[field.id] = makeSurfaceProfile(field, state.snapshotTime); });

    function imaging() { return radiative; }
    function thermal(field) { return field.id === 'large'; }
    // Each observation type keeps its own accumulated image in state.mc, so finished images survive tab and field switches.
    function newRecord() { return { image: new Float32Array(NPIX * NPIX), emitted: 0, complete: false }; }
    function flushPhotons() {
      photons.forEach(deposit);
      photons = [];
      if (cur && cur.emitted >= totalPhotons) cur.complete = true;
      if (state.refresh) state.refresh();
    }
    function useField(f) {
      flushPhotons();
      photonField = f; spawnDebt = 0; lastTime = null; shownEmitted = -1;
      cur = state.mc[f.id] || (state.mc[f.id] = newRecord());
    }
    function restartPhotons() {
      photons = []; state.mc = {};
      cur = null;
      useField(state[fieldIndex]);
    }
    if (radiative) useField(state[fieldIndex]);

    // Illustrative opacity, normalised per field at the inner midplane, follows the frozen density.
    function opacityAt(x, y, z, field) {
      var r2 = x * x + y * y + z * z;
      z = diskHeight(y, z, Math.sqrt(r2), rtWarp);
      if (r2 < rInner * rInner || r2 > rOuter * rOuter || z * z > r2 * sinWedge * sinWedge) return 0;
      var cylindrical2 = r2 - z * z, cylindrical = Math.sqrt(cylindrical2);
      return TAU0 * rInner * rInner / cylindrical2 * Math.exp(-z * z / (2 * field.h * field.h * cylindrical2) + surfaceLogAt(rtProfiles[field.id], cylindrical));
    }
    function viewDirection() {
      var cT = Math.cos(state.tilt), sT = Math.sin(state.tilt);
      return [-cT * Math.sin(state.spin), -cT * Math.cos(state.spin), sT];
    }
    function tauToObserver(p, field) {
      var d = viewDirection(), s = 0, tau = 0;
      var absS = Math.max(Math.abs(d[2]) + Math.abs(rtWarp.sin) + (GAP_RADIUS + GAP_WIDTH) * rtWarp.gradient, 0.05);
      var dot = p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
      var end = -dot + Math.sqrt(Math.max(0, dot * dot + rOuter * rOuter - p[0] * p[0] - p[1] * p[1] - p[2] * p[2]));
      while (s < end) {
        var x = p[0] + d[0] * s, y = p[1] + d[1] * s, z = p[2] + d[2] * s, r = Math.sqrt(x * x + y * y + z * z);
        var ds = Math.min(end - s, Math.max(0.05, Math.min(0.25 * field.h * r / absS, 0.1 * r, GAP_WIDTH / 4)));
        var mid = s + 0.5 * ds;
        tau += opacityAt(p[0] + d[0] * mid, p[1] + d[1] * mid, p[2] + d[2] * mid, field) * ds;
        s = ds >= end - s ? end : s + ds;
      }
      return tau;
    }
    function tauFromStar(p, r, field) {
      var s = rInner, tau = 0;
      while (s < r) {
        var ds = Math.min(r - s, GAP_WIDTH / 4, 0.1 * s);
        if (rtWarp.gradient > 0 && s < GAP_RADIUS + GAP_WIDTH && s + ds > GAP_RADIUS - GAP_WIDTH) {
          ds = Math.min(ds, 0.25 * field.h / rtWarp.gradient);
        }
        var u = (s + 0.5 * ds) / r;
        tau += opacityAt(p[0] * u, p[1] * u, p[2] * u, field) * ds;
        s = ds >= r - s ? r : s + ds;
      }
      return tau;
    }
    // Image-plane coordinates (au) of a disk point: screen-right and screen-up.
    function planeCoords(p) {
      var cT = Math.cos(state.tilt), sT = Math.sin(state.tilt), cS = Math.cos(state.spin), sS = Math.sin(state.spin);
      return [p[0] * cS - p[1] * sS, p[2] * cT + (p[0] * sS + p[1] * cS) * sT];
    }
    function deposit(ph) {
      var c = planeCoords(ph.p);
      var ix = Math.floor((c[0] + R_OUT) / (2 * R_OUT) * NPIX), iy = Math.floor((R_OUT - c[1]) / (2 * R_OUT) * NPIX);
      if (ix >= 0 && ix < NPIX && iy >= 0 && iy < NPIX) cur.image[iy * NPIX + ix] += ph.value;
    }
    function scatterPhoton(field) {
      var logIn = Math.log(rInner), logOut = Math.log(rOuter), invRange = 1 / (DYNAMIC_RANGE * Math.LN10);
      var logFactor = Math.log(field.eps / (field.h * RHO_REF * field.ref));
      for (var tries = 0; tries < 60; tries++) {
        var r = Math.exp(logIn + Math.random() * (logOut - logIn));
        var cosTh = (2 * Math.random() - 1) * sinWedge, ph = 2 * Math.PI * Math.random();
        var sinTh = Math.sqrt(1 - cosTh * cosTh), cylindrical = r * sinTh;
        var t = 1 + (logFactor - 2 * Math.log(cylindrical) - cosTh * cosTh / (2 * field.h * field.h * sinTh * sinTh) + surfaceLogAt(rtProfiles[field.id], cylindrical)) * invRange;
        if (t <= 0 || Math.random() > t) continue;
        var angle = warpAngle(r, rtWarp), c = Math.cos(angle), s = Math.sin(angle);
        var localY = r * sinTh * Math.sin(ph), localZ = r * cosTh;
        var photon = { p: [r * sinTh * Math.cos(ph), localY * c - localZ * s, localY * s + localZ * c], r: r, born: 0, scattered: 0, stage: 0 };
        if (thermal(field)) { photon.thermal = true; photon.value = Math.exp(-tauToObserver(photon.p, field)); return photon; }
        photon.value = Math.exp(-(tauFromStar(photon.p, r, field) + tauToObserver(photon.p, field)));
        return photon;
      }
      return null;
    }
    function dot(x, y, radius, alpha, rgb) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(' + rgb + ',' + alpha.toFixed(3) + ')';
      ctx.fill();
    }
    function drawStar(center) {
      var radius = 1.75 * scale;
      var glow = ctx.createRadialGradient(center[0] - radius * 0.3, center[1] - radius * 0.3, 0, center[0], center[1], radius);
      glow.addColorStop(0, '#fff'); glow.addColorStop(0.55, '#fff2bd'); glow.addColorStop(1, '#e99b40');
      ctx.beginPath();
      ctx.arc(center[0], center[1], radius, 0, 2 * Math.PI);
      ctx.fillStyle = glow;
      ctx.fill();
    }
    // The opaque image plane hides the disk; only collected photons reveal it.
    function drawImagePlane(center) {
      var field = state[fieldIndex], peak = 0, i;
      var image = cur.image;
      for (i = 0; i < image.length; i++) if (image[i] > peak) peak = image[i];
      var data = imageCanvas.getContext('2d').createImageData(NPIX, NPIX);
      for (i = 0; i < image.length; i++) {
        var m = field.map, pos = (peak > 0 ? Math.pow(image[i] / peak, STRETCH) : 0) * (m.length - 1), k = Math.min(m.length - 2, Math.floor(pos)), f = pos - k;
        data.data[4 * i] = m[k][0] + (m[k + 1][0] - m[k][0]) * f;
        data.data[4 * i + 1] = m[k][1] + (m[k + 1][1] - m[k][1]) * f;
        data.data[4 * i + 2] = m[k][2] + (m[k + 1][2] - m[k][2]) * f;
        data.data[4 * i + 3] = 255;
      }
      imageCanvas.getContext('2d').putImageData(data, 0, 0);
      var half = R_OUT * scale, left = center[0] - half, top = center[1] - half;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(imageCanvas, left, top, 2 * half, 2 * half);
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.strokeRect(left, top, 2 * half, 2 * half);
    }
    function drawPhotons(now, center) {
      for (var i = photons.length - 1; i >= 0; i--) {
        var ph = photons[i], c = planeCoords(ph.p), sx = center[0] + c[0] * scale, sy = center[1] - c[1] * scale;
        if (ph.stage === 0 && !ph.thermal) {
          var u = (now - ph.born) / 1000 * PHOTON_SPEED / ph.r;
          if (u < 1) { dot(center[0] + (sx - center[0]) * u, center[1] + (sy - center[1]) * u, 1.8, 0.95, '255,226,150'); continue; }
          ph.stage = 1; ph.scattered = now;
        }
        var g = (now - ph.scattered) / 1000 / GLIDE;
        if (g < 1) dot(sx, sy, 1.6 + 1.4 * g, 0.3 + 0.7 * ph.value, '255,255,255');
        else { deposit(ph); photons.splice(i, 1); }
      }
    }
    function renderImaging(now) {
      var center = [W / 2, H / 2];
      drawImagePlane(center);
      drawStar(center);
      drawPhotons(now, center);
      if (!cur.complete && cur.emitted >= totalPhotons && photons.length === 0) {
        cur.complete = true;
        if (state.refresh) state.refresh();
      }
      if (statusEl && shownEmitted !== cur.emitted) {
        shownEmitted = cur.emitted;
        statusEl.textContent = cur.emitted + ' / ' + totalPhotons + ' photons emitted';
        if (state.refresh) state.refresh();
      }
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (!imaging() || document.hidden || W <= 0 || dragX !== null) { lastTime = null; return; }
      var field = state[fieldIndex];
      if (field !== photonField) useField(field);
      if (lastTime !== null && cur.emitted < totalPhotons) {
        var rate = Math.max(200, Math.min(6000, totalPhotons / 10));
        spawnDebt = Math.min(rate * 0.1, spawnDebt + Math.min(0.1, (now - lastTime) / 1000) * rate);
        var deadline = performance.now() + 8;
        for (; spawnDebt >= 1 && cur.emitted < totalPhotons; spawnDebt--) {
          var photon = scatterPhoton(field);
          cur.emitted++;
          if (photon) {
            if (reducedMotion || photons.length >= MAX_VISIBLE) deposit(photon);
            else { photon.born = now; if (photon.thermal) { photon.stage = 1; photon.scattered = now; } photons.push(photon); }
          }
          if (performance.now() >= deadline) { spawnDebt--; break; }
        }
      }
      lastTime = now;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.clearRect(0, 0, W, H);
      renderImaging(now);
    }
    var pixelRatio = 1;
    if (radiative) raf = requestAnimationFrame(frame);

    function draw() {
      var rect = canvas.getBoundingClientRect();
      var dpr = pixelRatio = window.devicePixelRatio || 1;
      W = rect.width; H = rect.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.beginPath();
      scale = Math.min(W / 230, H / 215);
      var rIn = rs[0], rOut = rs[rs.length - 1], nr = rs.length, mid = Math.PI / 2;
      if (W <= 0 || H <= 0) return;
      if (imaging()) { renderImaging(performance.now()); return; }
      drawVolume(state[fieldIndex], rIn, rOut);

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
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      surfaceR(mid);
      ctx.stroke();

      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.beginPath();
      [rIn, rOut].forEach(function (r) {            // inner and outer walls
        for (var t = 0; t < NTHETA; t++) ring(r, thetas[t]);
        for (var k = 0; k < NPHI; k++) {
          var meridian = [];
          for (var t = 0; t < NTHETA; t++) meridian.push(sph(r, thetas[t], phis[k]));
          line(meridian);
        }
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

    // Drag to spin; the view is locked while an observation is accumulating
    function locked() { return imaging() && (cur.emitted < totalPhotons || photons.length > 0); }
    var dragX = null, dragY = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', function (e) { if (locked()) return; dragX = e.clientX; dragY = e.clientY; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (dragX === null) return;
      if (e.clientX === dragX && e.clientY === dragY) return;
      state.spin += (e.clientX - dragX) * 0.008; dragX = e.clientX;
      state.tilt = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, state.tilt + (e.clientY - dragY) * 0.008)); dragY = e.clientY;
      if (imaging()) restartPhotons();
      else { state.mc = {}; if (state.refresh) state.refresh(); }
      if (pending === null) pending = requestAnimationFrame(function () { pending = null; draw(); });
    });
    canvas.addEventListener('pointerup', function () { dragX = null; });
    reset.addEventListener('click', function () {
      if (locked()) return;
      var changed = state.spin !== 0.4 || state.tilt !== TILT;
      state.spin = 0.4; state.tilt = TILT;
      if (imaging()) restartPhotons();
      else if (changed) { state.mc = {}; if (state.refresh) state.refresh(); }
      draw();
    });
    canvas.addEventListener('pointercancel', function () { dragX = null; });
    var pending = null;

    var onResize = function () { draw(); };
    window.addEventListener('resize', onResize);
    draw();
    return function () {
      window.removeEventListener('resize', onResize);
      if (!radiative) stopSimulation();
      if (radiative) flushPhotons();
      if (pending !== null) cancelAnimationFrame(pending);
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }

  // ---- Mock observations pane -------------------------------------------
  function isComplete(state, f) { var r = state.mc[f.id]; return !!r && r.complete; }
  function anyComplete(state) { return FIELDS.some(function (f) { return isComplete(state, f); }); }

  // Separable Gaussian convolution with a unit-sum kernel; zero beyond the image edge.
  function convolve(src, sigma) {
    if (sigma < 0.3) return src;
    var n = NPIX, rad = Math.min(n, Math.ceil(4 * sigma)), k = new Float32Array(2 * rad + 1), norm = 0, i, x, y, j;
    for (i = -rad; i <= rad; i++) { k[i + rad] = Math.exp(-i * i / (2 * sigma * sigma)); norm += k[i + rad]; }
    for (i = 0; i < k.length; i++) k[i] /= norm;
    var tmp = new Float32Array(n * n), out = new Float32Array(n * n);
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var a = 0;
      for (j = Math.max(-rad, -x); j <= Math.min(rad, n - 1 - x); j++) a += src[y * n + x + j] * k[j + rad];
      tmp[y * n + x] = a;
    }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var b = 0;
      for (j = Math.max(-rad, -y); j <= Math.min(rad, n - 1 - y); j++) b += tmp[(y + j) * n + x] * k[j + rad];
      out[y * n + x] = b;
    }
    return out;
  }

  function mountMockPane(el, state) {
    el.innerHTML =
      '<fieldset class="dv-controls"><legend>Observation type</legend></fieldset>' +
      '<div class="dv-stage"><canvas class="dv-canvas" role="img" aria-label="Mock observation: the Monte Carlo image convolved with a Gaussian beam."></canvas>' +
      '<div class="dv-colorbar"><div class="dv-bar"></div><div class="dv-ticks"></div><div class="dv-barlabel">Convolved flux / maximum (stretched)</div></div></div>' +
      '<p class="dv-caption">Each mock observation convolves the finished Monte Carlo image from the Radiative transfer tab with a circular Gaussian beam. The 200 au image plane is 2 arcsec across at an assumed distance of 100 pc, so each pixel is 0.01 arcsec; the beam standard deviation is \u03c3 = FWHM / \u221a(8 ln 2). The white circle marks the beam FWHM. Observation types whose Monte Carlo image is not yet complete are disabled.</p>';
    var controls = el.querySelector('.dv-controls'), canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');
    var labels = ['Molecular lines', 'Near-infrared', 'Millimeter/submillimeter continuum'];
    var name = 'dv-mock-' + Math.random().toString(36).slice(2);
    if (!state.mockField || !isComplete(state, state.mockField)) state.mockField = FIELDS.filter(function (f) { return isComplete(state, f); })[0];
    FIELDS.forEach(function (f, idx) {
      var label = document.createElement('label'), input = document.createElement('input');
      input.type = 'radio'; input.name = name; input.checked = state.mockField === f; input.disabled = !isComplete(state, f);
      input.addEventListener('change', function () { state.mockField = f; updateBar(); draw(); });
      label.appendChild(input);
      label.appendChild(document.createTextNode(' ' + labels[idx] + (input.disabled ? ' (run in Radiative transfer first)' : '')));
      controls.appendChild(label);
    });
    var beamBox = document.createElement('div');
    beamBox.className = 'dv-photons';
    beamBox.innerHTML = '<label>Beam FWHM (arcsec) <input type="range" class="dv-beam" min="0" max="0.5" step="0.01" value="' + state.beam + '"></label><output class="dv-beam-value">' + state.beam.toFixed(2) + ' arcsec</output><span class="dv-status"></span>';
    controls.appendChild(beamBox);
    var beamInput = beamBox.querySelector('input'), beamValue = beamBox.querySelector('.dv-beam-value'), info = beamBox.querySelector('.dv-status');
    var bar = el.querySelector('.dv-bar'), ticks = el.querySelector('.dv-ticks');
    function updateBar() {
      var stops = [], map = state.mockField.map, s;
      for (s = 0; s <= 10; s++) stops.push(colour(1 - s / 10, map));
      bar.style.background = 'linear-gradient(' + stops.join(',') + ')';
      ticks.innerHTML = '';
      for (var d = 0; d <= 5; d++) {
        var tick = document.createElement('span');
        tick.textContent = Math.pow(1 - d / 5, 1 / STRETCH).toFixed(2);
        tick.style.top = (100 * d / 5) + '%';
        ticks.appendChild(tick);
      }
    }
    var imageCanvas = document.createElement('canvas');
    imageCanvas.width = imageCanvas.height = NPIX;
    var cache = { field: null, fwhm: null, data: null };
    function draw() {
      var rect = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = rect.width, H = rect.height;
      if (W <= 0 || H <= 0) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var field = state.mockField, fwhm = state.beam, sigma = fwhm * FWHM_TO_SIGMA / ARCSEC_PER_PIX;
      if (cache.field !== field || cache.fwhm !== fwhm || cache.rec !== state.mc[field.id]) {
        cache = { field: field, fwhm: fwhm, rec: state.mc[field.id], data: convolve(state.mc[field.id].image, sigma) };
      }
      var data = cache.data, peak = 0, i, m = field.map;
      for (i = 0; i < data.length; i++) if (data[i] > peak) peak = data[i];
      var px = imageCanvas.getContext('2d').createImageData(NPIX, NPIX);
      for (i = 0; i < data.length; i++) {
        var pos = (peak > 0 ? Math.pow(data[i] / peak, STRETCH) : 0) * (m.length - 1), k = Math.min(m.length - 2, Math.floor(pos)), f = pos - k;
        px.data[4 * i] = m[k][0] + (m[k + 1][0] - m[k][0]) * f;
        px.data[4 * i + 1] = m[k][1] + (m[k + 1][1] - m[k][1]) * f;
        px.data[4 * i + 2] = m[k][2] + (m[k + 1][2] - m[k][2]) * f;
        px.data[4 * i + 3] = 255;
      }
      imageCanvas.getContext('2d').putImageData(px, 0, 0);
      var scale = Math.min(W / 230, H / 215), half = R_OUT * scale, left = W / 2 - half, top = H / 2 - half;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(imageCanvas, left, top, 2 * half, 2 * half);
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.strokeRect(left, top, 2 * half, 2 * half);
      var br = 0.5 * fwhm / ARCSEC_PER_PIX * (2 * half / NPIX), bx = left + 10 + br, by = top + 2 * half - 10 - br;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill(); ctx.stroke();
      info.textContent = '\u03c3 = ' + (fwhm * FWHM_TO_SIGMA).toFixed(3) + '\u2033 (' + sigma.toFixed(1) + ' px); pixel = ' + ARCSEC_PER_PIX + '\u2033; field of view ' + (NPIX * ARCSEC_PER_PIX).toFixed(0) + '\u2033';
    }
    var pending = null;
    beamInput.addEventListener('input', function () {
      state.beam = Number(beamInput.value);
      beamValue.textContent = state.beam.toFixed(2) + ' arcsec';
      if (pending === null) pending = requestAnimationFrame(function () { pending = null; draw(); });
    });
    var onResize = function () { draw(); };
    window.addEventListener('resize', onResize);
    updateBar(); draw();
    return function () {
      window.removeEventListener('resize', onResize);
      if (pending !== null) cancelAnimationFrame(pending);
    };
  }

  // ---- Pane framework ---------------------------------------------------
  var PANES = [
    { title: 'Simulations', radiative: false },
    { title: 'Radiative transfer', radiative: true },
    { title: 'Mock observations', mock: true }
  ];

  function init(root) {
    var tabs = document.createElement('div');
    tabs.className = 'dv-tabs'; tabs.setAttribute('role', 'tablist');
    var body = document.createElement('div');
    body.className = 'dv-pane'; body.setAttribute('role', 'tabpanel');
    var id = 'dv-' + Math.random().toString(36).slice(2);
    body.id = id + '-panel';
    root.appendChild(tabs); root.appendChild(body);
    var cleanup = null, buttons = [];
    var state = { spin: 0.4, tilt: TILT, warpAngle: DEFAULT_WARP_ANGLE, simulationField: FIELDS[0], simulationTime: 0, snapshotTime: null, snapshotWarpAngle: null, radiativeField: FIELDS[0], mc: {}, total: 10000, beam: 0.1, mockField: null, refresh: null };

    function tabLocked(i) { return (PANES[i].radiative && state.snapshotTime === null) || (PANES[i].mock && !anyComplete(state)); }
    function refreshTabs() {
      buttons.forEach(function (b, j) {
        var locked = tabLocked(j);
        b.setAttribute('aria-disabled', locked ? 'true' : 'false');
        b.title = !locked ? '' : (PANES[j].radiative ? 'Pause or rewind the simulation first' : 'Finish a Monte Carlo observation in the Radiative transfer tab first');
      });
    }
    state.refresh = refreshTabs;
    function show(i) {
      if (tabLocked(i)) return;
      if (cleanup) cleanup();
      buttons.forEach(function (b, j) {
        b.setAttribute('aria-selected', j === i ? 'true' : 'false');
        b.tabIndex = j === i ? 0 : -1;
      });
      body.setAttribute('aria-labelledby', buttons[i].id);
      body.innerHTML = '';
      cleanup = PANES[i].mock ? mountMockPane(body, state) : mountDiskPane(body, state, PANES[i].radiative);
      refreshTabs();
    }
    PANES.forEach(function (p, i) {
      if (i > 0) {
        var arrow = document.createElement('span');
        arrow.className = 'dv-tab-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '\u2192';
        tabs.appendChild(arrow);
      }
      var b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = p.title;
      b.id = id + '-tab-' + i;
      b.setAttribute('aria-controls', body.id);
      b.addEventListener('click', function () { show(i); });
      b.addEventListener('keydown', function (e) {
        var next;
        if (e.key === 'ArrowRight') next = (i + 1) % PANES.length;
        else if (e.key === 'ArrowLeft') next = (i + PANES.length - 1) % PANES.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = PANES.length - 1;
        else return;
        e.preventDefault();
        var direction = e.key === 'ArrowLeft' || e.key === 'End' ? -1 : 1;
        while (tabLocked(next)) next = (next + direction + PANES.length) % PANES.length;
        show(next);
        buttons[next].focus();
      });
      buttons.push(b);
      tabs.appendChild(b);
    });
    show(0);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var root = document.getElementById('disk-viz');
    if (root) init(root);
  });
})();
