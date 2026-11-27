/* Handwritten digit reader. Runs the network from data/digits-model.js in the browser.
   A photo or drawing is turned into the 28 x 28 format the network was trained on:
   grey scale, ink made bright on a dark background, cropped to the digit,
   scaled into a 20 x 20 box and centred by its centre of mass (the MNIST convention). */
(function () {
  var D = window.DIGITS;
  if (!D) return;
  function $(id) { return document.getElementById(id); }

  /* ---------- model ---------- */
  function f32(b64) {
    var s = atob(b64), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Float32Array(u.buffer);
  }
  var layers = D.layers.map(function (l) {
    return { nin: l.in, nout: l.out, W: f32(l.W), b: f32(l.b), scale: l.scale ? f32(l.scale) : null, shift: l.shift ? f32(l.shift) : null };
  });
  function predict(x) {
    var a = x;
    for (var k = 0; k < layers.length; k++) {
      var L = layers[k], o = new Float32Array(L.nout), i, j;
      for (j = 0; j < L.nout; j++) o[j] = L.b[j];
      for (i = 0; i < L.nin; i++) {
        var v = a[i];
        if (v === 0) continue;
        var row = i * L.nout;
        for (j = 0; j < L.nout; j++) o[j] += v * L.W[row + j];
      }
      if (L.scale) for (j = 0; j < L.nout; j++) o[j] = Math.max(o[j], 0) * L.scale[j] + L.shift[j];
      a = o;
    }
    var m = Math.max.apply(null, a), sum = 0, p = [];
    for (j = 0; j < 10; j++) { p[j] = Math.exp(a[j] - m); sum += p[j]; }
    return p.map(function (q) { return q / sum; });
  }

  /* ---------- image to 28 x 28 ---------- */
  function otsu(g) {
    var hist = new Array(256).fill(0), n = g.length, i, sum = 0;
    for (i = 0; i < n; i++) { hist[g[i]]++; sum += g[i]; }
    var sumB = 0, wB = 0, best = 0, thr = 127;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue;
      var wF = n - wB; if (!wF) break;
      sumB += i * hist[i];
      var mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; thr = i; }
    }
    return thr;
  }

  function prepare(source, sw, sh) {
    var S = 240, scale = Math.min(1, S / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * scale)), h = Math.max(8, Math.round(sh * scale));
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.drawImage(source, 0, 0, w, h);
    var px = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h), i, j;
    for (i = 0; i < w * h; i++) g[i] = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);

    /* is the paper light or dark? look at the border */
    var edge = 0, cnt = 0;
    for (i = 0; i < w; i++) { edge += g[i] + g[(h - 1) * w + i]; cnt += 2; }
    for (j = 0; j < h; j++) { edge += g[j * w] + g[j * w + w - 1]; cnt += 2; }
    if (edge / cnt > 127) for (i = 0; i < w * h; i++) g[i] = 255 - g[i];

    /* remove shadows and uneven lighting: estimate the paper without the ink
       (a wide minimum then maximum filter) and subtract it */
    var R = Math.max(6, Math.round(Math.max(w, h) / 14));
    function slide(src, len, stride, count, pickMin) {
      var out = new Uint8Array(src.length);
      for (var line = 0; line < count; line++) {
        var base = line * (stride === 1 ? w : 1);
        for (var k = 0; k < len; k++) {
          var lo = Math.max(0, k - R), hi = Math.min(len - 1, k + R), best = pickMin ? 255 : 0;
          for (var t = lo; t <= hi; t++) { var val = src[base + t * stride]; if (pickMin ? val < best : val > best) best = val; }
          out[base + k * stride] = best;
        }
      }
      return out;
    }
    var bgEst = slide(slide(g, w, 1, h, true), h, w, w, true);
    bgEst = slide(slide(bgEst, w, 1, h, false), h, w, w, false);
    for (i = 0; i < w * h; i++) g[i] = Math.max(0, g[i] - bgEst[i]);

    var thr = otsu(g), max = 0;
    for (i = 0; i < w * h; i++) if (g[i] > max) max = g[i];
    if (max - thr < 12) return null;

    /* connected blobs of ink; keep the big ones, drop specks */
    var lab = new Int32Array(w * h), sizes = [0], stack = [], n = 0;
    for (i = 0; i < w * h; i++) {
      if (g[i] <= thr || lab[i]) continue;
      n++; sizes[n] = 0; stack.push(i); lab[i] = n;
      while (stack.length) {
        var p = stack.pop(), py = (p / w) | 0, pxx = p - py * w;
        sizes[n]++;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var yy = py + dy, xx = pxx + dx;
          if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue;
          var q = yy * w + xx;
          if (g[q] > thr && !lab[q]) { lab[q] = n; stack.push(q); }
        }
      }
    }
    if (!n) return null;
    var big = Math.max.apply(null, sizes), x0 = w, y0 = h, x1 = -1, y1 = -1;
    var ink = new Float32Array(w * h);
    for (i = 0; i < w * h; i++) {
      if (!lab[i] || sizes[lab[i]] < big * 0.08) continue;
      ink[i] = Math.min(1, (g[i] - thr) / Math.max(1, (max - thr) * 0.6));
      var yy2 = (i / w) | 0, xx2 = i - yy2 * w;
      if (xx2 < x0) x0 = xx2; if (xx2 > x1) x1 = xx2; if (yy2 < y0) y0 = yy2; if (yy2 > y1) y1 = yy2;
    }
    if (x1 < x0) return null;

    /* crop, then area-average down into a 20 x 20 box */
    var bw = x1 - x0 + 1, bh = y1 - y0 + 1, f = 20 / Math.max(bw, bh), tw = Math.max(1, Math.round(bw * f)), th = Math.max(1, Math.round(bh * f));
    var small = new Float32Array(tw * th);
    for (j = 0; j < th; j++) for (i = 0; i < tw; i++) {
      var sx0 = x0 + Math.floor(i / tw * bw), sx1 = Math.max(sx0 + 1, x0 + Math.floor((i + 1) / tw * bw));
      var sy0 = y0 + Math.floor(j / th * bh), sy1 = Math.max(sy0 + 1, y0 + Math.floor((j + 1) / th * bh)), s = 0, c2 = 0;
      for (var b = sy0; b < sy1; b++) for (var a = sx0; a < sx1; a++) { s += ink[b * w + a]; c2++; }
      small[j * tw + i] = s / c2;
    }
    /* thin pen strokes fade when shrunk: thicken until the ink share looks like MNIST */
    function share(arr) { var t = 0; for (var k = 0; k < arr.length; k++) t += arr[k]; return t / 784; }
    function norm(arr) { var m2 = 0, k; for (k = 0; k < arr.length; k++) if (arr[k] > m2) m2 = arr[k]; if (m2 > 0) for (k = 0; k < arr.length; k++) arr[k] = Math.min(1, arr[k] / m2); }
    norm(small);
    for (var pass = 0; pass < 2 && share(small) < 0.075; pass++) {
      var d2 = new Float32Array(tw * th);
      for (j = 0; j < th; j++) for (i = 0; i < tw; i++) {
        var best = small[j * tw + i];
        if (i > 0) best = Math.max(best, small[j * tw + i - 1] * 0.85);
        if (i < tw - 1) best = Math.max(best, small[j * tw + i + 1] * 0.85);
        if (j > 0) best = Math.max(best, small[(j - 1) * tw + i] * 0.85);
        if (j < th - 1) best = Math.max(best, small[(j + 1) * tw + i] * 0.85);
        d2[j * tw + i] = best;
      }
      small = d2;
    }
    /* place in 28 x 28 so the centre of mass sits in the middle */
    var mass = 0, cx = 0, cy = 0;
    for (j = 0; j < th; j++) for (i = 0; i < tw; i++) { var v = small[j * tw + i]; mass += v; cx += v * i; cy += v * j; }
    if (!mass) return null;
    var ox = Math.round(13.5 - cx / mass), oy = Math.round(13.5 - cy / mass);
    ox = Math.max(0, Math.min(28 - tw, ox)); oy = Math.max(0, Math.min(28 - th, oy));
    var out = new Float32Array(784);
    for (j = 0; j < th; j++) for (i = 0; i < tw; i++) out[(j + oy) * 28 + i + ox] = small[j * tw + i];
    return out;
  }

  /* ---------- output ---------- */
  var seen = $('seen').getContext('2d');
  function showSeen(x) {
    var im = seen.createImageData(28, 28);
    for (var i = 0; i < 784; i++) { var v = Math.round((x ? x[i] : 0) * 255); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    seen.putImageData(im, 0, 0);
  }
  var bars = $('bars');
  bars.innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (dgt) {
    return '<div class="bar-row" id="bar-' + dgt + '"><span class="bar-digit">' + dgt + '</span><span class="bar-track"><span class="bar-fill"></span></span><span class="bar-pct">0%</span></div>';
  }).join('');
  function showResult(x, note) {
    showSeen(x);
    if (!x) {
      $('answer').textContent = '?';
      $('answer-note').textContent = note || 'No digit found. Try a photo with one dark digit on plain light paper.';
      for (var k = 0; k < 10; k++) { var r0 = $('bar-' + k); r0.classList.remove('is-top'); r0.querySelector('.bar-fill').style.width = '0%'; r0.querySelector('.bar-pct').textContent = '0%'; }
      return;
    }
    var p = predict(x), top = p.indexOf(Math.max.apply(null, p));
    $('answer').textContent = top;
    var conf = p[top] * 100;
    $('answer-note').textContent = (note ? note + ' ' : '') + 'The model is ' + (conf > 99.9 ? 'more than 99.9' : conf.toFixed(1)) + '% sure.' + (conf < 70 ? ' That is a low score, so treat this as a guess.' : '');
    p.forEach(function (q, dgt) {
      var r = $('bar-' + dgt);
      r.classList.toggle('is-top', dgt === top);
      r.querySelector('.bar-fill').style.width = (q * 100).toFixed(1) + '%';
      r.querySelector('.bar-pct').textContent = (q * 100 < 0.1 && q > 0 ? '<0.1' : (q * 100).toFixed(1)) + '%';
    });
  }

  /* ---------- upload ---------- */
  var file = $('photo'), drop = $('drop'), preview = $('preview');
  function readFile(f) {
    if (!f) return;
    if (!/^image\//.test(f.type)) { $('upload-error').textContent = 'That file is not an image. Choose a JPG or PNG photo.'; return; }
    $('upload-error').textContent = '';
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function () {
      preview.src = url; preview.hidden = false;
      showResult(prepare(img, img.naturalWidth, img.naturalHeight), 'From your photo.');
    };
    img.onerror = function () { $('upload-error').textContent = 'This image could not be opened. Try a JPG or PNG.'; };
    img.src = url;
  }
  file.addEventListener('change', function () { readFile(file.files[0]); });
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-over'); }); });
  drop.addEventListener('drop', function (e) { readFile(e.dataTransfer.files[0]); });

  /* ---------- draw ---------- */
  var pad = $('pad'), pc = pad.getContext('2d'), drawing = false, last = null;
  function clearPad() { pc.fillStyle = '#fff'; pc.fillRect(0, 0, pad.width, pad.height); }
  function pos(e) { var r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; }
  clearPad();
  pc.lineCap = 'round'; pc.lineJoin = 'round'; pc.lineWidth = 20; pc.strokeStyle = '#111';
  pad.addEventListener('pointerdown', function (e) { drawing = true; last = pos(e); pad.setPointerCapture(e.pointerId); pc.beginPath(); pc.arc(last[0], last[1], 10, 0, 7); pc.fillStyle = '#111'; pc.fill(); e.preventDefault(); });
  pad.addEventListener('pointermove', function (e) { if (!drawing) return; var p = pos(e); pc.beginPath(); pc.moveTo(last[0], last[1]); pc.lineTo(p[0], p[1]); pc.stroke(); last = p; e.preventDefault(); });
  function endStroke() { if (!drawing) return; drawing = false; showResult(prepare(pad, pad.width, pad.height), 'From your drawing.'); }
  pad.addEventListener('pointerup', endStroke);
  pad.addEventListener('pointercancel', endStroke);
  $('pad-clear').addEventListener('click', function () { clearPad(); showResult(null, 'Draw a digit, upload a photo, or pick a sample.'); });

  /* ---------- samples from the MNIST test set ---------- */
  var samples = $('samples');
  D.samples.forEach(function (s) {
    var raw = atob(s.pixels), x = new Float32Array(784), cv = document.createElement('canvas');
    cv.width = cv.height = 28;
    var cx2 = cv.getContext('2d'), im = cx2.createImageData(28, 28);
    for (var i = 0; i < 784; i++) { var v = raw.charCodeAt(i); x[i] = v / 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255 - v; im.data[i * 4 + 3] = 255; }
    cx2.putImageData(im, 0, 0);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'sample'; b.setAttribute('aria-label', 'Test the model on a sample ' + s.label);
    b.appendChild(cv);
    b.addEventListener('click', function () { showResult(x, 'A ' + s.label + ' from the MNIST test set.'); });
    samples.appendChild(b);
  });

  window.__digits = { predict: predict, prepare: prepare };
  showResult(null, 'Draw a digit, upload a photo, or pick a sample.');
})();
