// Phantascope DSP core. One self-contained function so it can run on the main
// thread or be stringified into a Web Worker (works from file://).
function PHANTASCOPE_DSP() {
  'use strict';
  const SR = 44100, TAU = Math.PI * 2, PHI = (1 + Math.sqrt(5)) / 2;
  const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173, 179, 181, 191, 193, 197, 199, 211, 223, 227, 229];
  const SCALES = {
    phrygian: [0, 1, 3, 5, 7, 8, 10], pentatonic: [0, 3, 5, 7, 10], 'whole tone': [0, 2, 4, 6, 8, 10],
    octatonic: [0, 1, 3, 4, 6, 7, 9, 10], fifths: [0, 7], tritone: [0, 6], octaves: [0],
    chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  };
  const MATERIALS = {
    bar: [1, 2.756, 5.404, 8.933, 13.344, 18.64, 24.81],
    membrane: [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 3.652, 4.06, 4.154],
    bell: [0.5, 1, 1.2, 1.5, 2, 2.5, 2.67, 3, 4, 5.33, 6.7],
    plate: [1, 2.5, 4, 5, 6.5, 8.5, 9, 10, 12.5, 13, 14.5, 17],
    golden: [1, 1.618, 2.618, 4.236, 6.854, 11.09, 17.94, 29.03]
  };

  function rng(seed) {
    let a = seed | 0;
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // ---------- FFT ----------
  const plans = {};
  function plan(n) {
    if (plans[n]) return plans[n];
    const bits = Math.round(Math.log2(n)), rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(TAU * i / n); sin[i] = Math.sin(TAU * i / n); }
    return plans[n] = { rev, cos, sin };
  }
  function fft(re, im, inv) {
    const n = re.length, { rev, cos, sin } = plan(n);
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = cos[k], wi = inv ? sin[k] : -sin[k], a = i + j, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
    }
    if (inv) { const s = 1 / n; for (let i = 0; i < n; i++) { re[i] *= s; im[i] *= s; } }
  }
  function hann(N) { const w = new Float64Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(TAU * i / N); return w; }

  // ---------- automation: a parameter can be a curve read at the current time ----------
  let NOW = 0, DUR = 1, FILM = 0, note = () => { };
  function mapU(s, u) { return s.log ? s.min * Math.pow(s.max / s.min, u) : s.min + (s.max - s.min) * u; }
  function curve(pts, x) {
    const n = pts.length;
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 1; while (pts[i][0] < x) i++;
    const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) || 1e-9);
  }
  function live(vals, auto, specs) {
    if (!auto) return vals;
    const o = Object.assign({}, vals);
    for (const s of specs) {
      const pts = auto[s.k]; if (!pts || !pts.length) continue;
      let lt = -1, lv = 0;
      Object.defineProperty(o, s.k, { get() { if (NOW !== lt) { lt = NOW; lv = mapU(s, curve(pts, NOW / DUR)); } return lv; } });
    }
    return o;
  }

  // ---------- oscillator bank: each voice has f(t), a(t), pan ----------
  function bank(n, voices, L, R) {
    const B = 64;
    for (const v of voices) {
      const ang = (v.pan + 1) * Math.PI / 4, gl = Math.cos(ang), gr = Math.sin(ang);
      NOW = 0; let ph = v.ph || 0, f0 = v.f(0), a0 = v.a(0);
      for (let i = 0; i < n; i += B) {
        NOW = (i + B) / SR;
        const f1 = v.f(NOW), a1 = v.a(NOW), m = Math.min(B, n - i);
        if (a0 > 1e-6 || a1 > 1e-6) {
          for (let j = 0; j < m; j++) {
            const u = j / B;
            ph += (f0 + (f1 - f0) * u) * TAU / SR;
            const s = Math.sin(ph) * (a0 + (a1 - a0) * u);
            L[i + j] += s * gl; R[i + j] += s * gr;
          }
        } else ph += (f0 + f1) * 0.5 * m * TAU / SR;
        f0 = f1; a0 = a1;
      }
    }
  }
  // running total of a rate that may change over time, one entry per 64-sample block
  function integrate(n, perSecond) {
    const B = 64, nb = Math.ceil(n / B) + 2, acc = new Float64Array(nb); let a = 0;
    for (let b = 0; b < nb; b++) { NOW = b * B / SR; acc[b] = a; a += perSecond() * B / SR; }
    return t => acc[Math.round(t * SR / B)];
  }

  // ---------- engines ----------
  function swarm(p, n, r, L, R) {
    const N = Math.round(p.voices), vs = [];
    for (let i = 0; i < N; i++) {
      const u = r() * 2 - 1, base = p.law === 'cluster' ? 0 : p.law === 'harmonic' ? i + 1 : p.law === 'golden' ? 1 + i * (PHI - 1) : PRIMES[i] / 2;
      const ratio = () => base ? base * Math.pow(2, p.spread * 0.08 * u) : Math.pow(2, p.spread * u);
      const dr = 0.03 + r() * 0.25, dp = r() * TAU, mr = 0.02 + r() * 0.3, mp = r() * TAU, pan = (r() * 2 - 1) * p.width, ph = r() * TAU;
      if (p.freq * ratio() > 16000) continue;
      vs.push({
        f: t => Math.min(20000, p.freq * ratio() * (1 + p.drift * 0.04 * Math.sin(TAU * dr * t + dp))),
        a: t => Math.pow(ratio(), -p.tilt) * (1 - p.motion * (0.5 + 0.5 * Math.sin(TAU * mr * t + mp))), pan, ph
      });
    }
    bank(n, vs, L, R);
  }

  function endless(p, n, r, L, R) {
    const K = Math.round(p.octaves), D = Math.round(p.density), tot = K * D, vs = [];
    const travel = integrate(n, () => p.speed / 60 * D);
    for (let i = 0; i < tot; i++) for (let d = 0; d < 2; d++) {
      const pos = t => { let x = (i + travel(t)) % tot; if (x < 0) x += tot; return x; };
      vs.push({
        f: t => p.base * Math.pow(2, pos(t) / D) * (d ? 1 + p.detune * 0.012 : 1),
        a: t => Math.pow(0.5 - 0.5 * Math.cos(TAU * Math.pow(pos(t) / tot, 1 - 0.65 * p.dark)), p.focus),
        pan: (d ? 1 : -1) * p.width * 0.7, ph: r() * TAU
      });
    }
    bank(n, vs, L, R);
  }

  function attractor(p, n, r, L, R) {
    const V = Math.round(p.voices), B = 32, lor = p.system === 'lorenz', ts = lor ? 3 : 20;
    let rho, c, sub, dt;
    const tune = () => { rho = 15 + 45 * p.chaos; c = 2 + 8 * p.chaos; const dtB = p.speed * ts * B / SR; sub = Math.max(1, Math.ceil(dtB / 0.01)); dt = dtB / sub; };
    const d = [0, 0, 0];
    const deriv = (x, y, z) => {
      if (lor) { d[0] = 10 * (y - x); d[1] = x * (rho - z) - y; d[2] = x * y - 8 / 3 * z; }
      else { d[0] = -y - z; d[1] = x + 0.2 * y; d[2] = 0.2 + z * (x - c); }
    };
    for (let v = 0; v < V; v++) {
      NOW = 0; tune();
      let x = 1 + v * p.butterfly, y = 1, z = lor ? 20 : 0.1;
      const norm = () => lor ? [x / 20, y / 25, (z - 25) / 25] : [x / 12, y / 12, Math.min(z / 20, 1) * 2 - 1];
      const tgt = () => {
        const [xn, yn, zn] = norm(), ang = (Math.max(-1, Math.min(1, yn * p.width)) + 1) * Math.PI / 4;
        return [Math.min(20000, p.base * Math.pow(2, p.range * xn)), p.bite * (0.5 + 0.5 * zn) * 2.5, Math.cos(ang), Math.sin(ang)];
      };
      for (let i = 0; i < 300; i++) step();
      function step() {
        deriv(x, y, z); const k1x = d[0], k1y = d[1], k1z = d[2];
        deriv(x + k1x * dt / 2, y + k1y * dt / 2, z + k1z * dt / 2); const k2x = d[0], k2y = d[1], k2z = d[2];
        deriv(x + k2x * dt / 2, y + k2y * dt / 2, z + k2z * dt / 2); const k3x = d[0], k3y = d[1], k3z = d[2];
        deriv(x + k3x * dt, y + k3y * dt, z + k3z * dt);
        x += dt / 6 * (k1x + 2 * k2x + 2 * k3x + d[0]); y += dt / 6 * (k1y + 2 * k2y + 2 * k3y + d[1]); z += dt / 6 * (k1z + 2 * k2z + 2 * k3z + d[2]);
        if (!isFinite(x + y + z)) { x = 1; y = 1; z = 1; }
      }
      let a = tgt(), ph = r() * TAU, prev = 0;
      for (let i = 0; i < n; i += B) {
        NOW = (i + B) / SR; tune();
        for (let s = 0; s < sub; s++) step();
        const b = tgt(), m = Math.min(B, n - i);
        for (let j = 0; j < m; j++) {
          const u = j / B;
          ph += (a[0] + (b[0] - a[0]) * u) * TAU / SR;
          const s = Math.sin(ph + (a[1] + (b[1] - a[1]) * u) * prev);
          prev = 0.5 * (prev + s);
          L[i + j] += s * (a[2] + (b[2] - a[2]) * u); R[i + j] += s * (a[3] + (b[3] - a[3]) * u);
        }
        a = b;
      }
    }
  }

  function resonator(p, n, r, L, R) {
    const ex = new Float32Array(n);
    // strikes: thinned Poisson process so the density can change over time
    for (let t = r() * SR / 8; t < n; t += -Math.log(1 - r()) * SR / 8) {
      NOW = t / SR;
      const amp = 0.3 + 0.7 * r(), len = ((0.001 + 0.004 * r()) * SR) | 0, t0 = t | 0, keep = r() < p.strikes / 8;
      for (let j = 0; j < len && t0 + j < n; j++) { const v = (r() * 2 - 1) * amp * (1 - j / len); if (keep) ex[t0 + j] += v; }
    }
    const r1 = 0.05 + r() * 0.2, r2 = 0.13 + r() * 0.4, p1 = r() * TAU, p2 = r() * TAU;
    for (let i = 0, bw = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; bw = p.bow; }
      if (bw <= 0) continue;
      const t = i / SR; let e = 0.45 + 0.35 * Math.sin(TAU * r1 * t + p1) + 0.2 * Math.sin(TAU * r2 * t + p2);
      if (e < 0) e = 0;
      ex[i] += (r() * 2 - 1) * bw * 0.02 * e * e;
    }
    MATERIALS[p.material].forEach((ratio, m) => {
      const wu = r() * 2 - 1, ang = ((r() * 2 - 1) * p.width + 1) * Math.PI / 4, gl = Math.cos(ang), gr = Math.sin(ang);
      let y1 = 0, y2 = 0, c = 0, rr2 = 0, g = 0;
      for (let i = 0; i < n; i++) {
        if ((i & 63) === 0) {
          NOW = i / SR;
          const f = p.freq * ratio * Math.pow(2, p.warp * 0.3 * wu), t60 = p.decay / Math.pow(ratio, p.damp), rr = Math.pow(10, -3 / (t60 * SR)), w = TAU * Math.min(f, SR * 0.45) / SR;
          c = 2 * rr * Math.cos(w); rr2 = rr * rr; g = f > SR * 0.45 ? 0 : Math.sin(w) / (1 + m * 0.25);
        }
        const y = c * y1 - rr2 * y2 + ex[i] * g; y2 = y1; y1 = y;
        L[i] += y * gl; R[i] += y * gr;
      }
    });
  }

  function logistic(p, n, r, L, R) {
    const tp = r() * TAU;
    for (let ch = 0; ch < 2; ch++) {
      const out = ch ? R : L;
      let x = 0.3 + 0.1 * r(), prev = x, acc = 0, hp = 0, last = 0, rate = 0, r0 = 0, r1 = 0, trem = 0, sm = 0;
      for (let i = 0; i < n; i++) {
        if ((i & 63) === 0) { NOW = i / SR; rate = Math.min(20000, p.rate * (ch ? 1 + p.split * 0.015 : 1)); r0 = p.r0; r1 = p.r1; trem = p.tremor; sm = p.smooth; }
        let rr = r0 + (r1 - r0) * i / n + trem * 0.2 * Math.sin(TAU * 0.13 * i / SR + tp);
        rr = rr > 4 ? 4 : rr < 0 ? 0 : rr;
        acc += rate / SR;
        if (acc >= 1) { acc -= 1; prev = x; x = rr * x * (1 - x); if (x <= 0 || x >= 1) x = 0.5; }
        const m = acc < sm ? prev + (x - prev) * (0.5 - 0.5 * Math.cos(Math.PI * acc / sm)) : x;
        hp = m - last + 0.997 * hp; last = m; out[i] += hp;
      }
    }
  }

  function automaton(p, n, r, L, R) {
    const C = Math.round(p.cells), rule = Math.round(p.rule), stepAt = integrate(n, () => p.rate), steps = Math.ceil(stepAt(n / SR + 64 / SR)) + 2;
    NOW = 0;
    let row = new Uint8Array(C);
    if (p.init === 'single') row[C >> 1] = 1; else for (let i = 0; i < C; i++) row[i] = r() < 0.5 ? 1 : 0;
    const grid = [];
    for (let s = 0; s < steps; s++) {
      grid.push(row); const nx = new Uint8Array(C);
      for (let i = 0; i < C; i++) nx[i] = (rule >> (row[(i + C - 1) % C] << 2 | row[i] << 1 | row[(i + 1) % C])) & 1;
      row = nx;
    }
    const vs = [], sc = SCALES[p.scale];
    for (let i = 0; i < C; i++) {
      const mult = sc ? Math.pow(2, (sc[i % sc.length] + 12 * Math.floor(i / sc.length)) / 12) : i + 1;
      if (p.freq * mult > 14000) continue;
      vs.push({
        f: () => Math.min(20000, p.freq * mult), ph: r() * TAU, pan: ((i * PHI) % 1 * 2 - 1) * p.width,
        a: t => {
          const s = stepAt(t), i0 = Math.floor(s), g = Math.min(1, Math.max(p.glide, 0.05 * p.rate)); let u = (s - i0 - (1 - g)) / g; u = u < 0 ? 0 : u;
          u = u * u * (3 - 2 * u);
          return Math.pow(mult, -p.tilt) * (grid[i0][i] + (grid[i0 + 1][i] - grid[i0][i]) * u);
        }
      });
    }
    bank(n, vs, L, R);
  }

  function stretch(p, n, r, L, R) {
    const src = assets.samples[p.sample]; if (!src) return;
    const N = 1 << Math.max(9, Math.min(16, Math.round(Math.log2(p.window * SR)))), H = N / 2, hop = N / 4;
    const win = hann(N), re = new Float64Array(N), im = new Float64Array(N), pr = Math.pow(2, p.pitch / 12);
    const len = src[0].length;
    for (let ch = 0; ch < 2; ch++) {
      const s = src[ch] || src[0], out = ch ? R : L;
      let center = p.start * len;
      for (let o = -N + hop; o < n; o += hop) {
        NOW = Math.max(0, (o + H) / SR);
        for (let j = 0; j < N; j++) {
          let sp = (center + (j - H) * pr) % len; if (sp < 0) sp += len;
          const i0 = sp | 0, fr = sp - i0, i1 = i0 + 1 < len ? i0 + 1 : 0;
          re[j] = (s[i0] + (s[i1] - s[i0]) * fr) * win[j]; im[j] = 0;
        }
        center += hop / p.stretch * pr;
        fft(re, im, false);
        re[0] = im[0] = re[H] = im[H] = 0;
        for (let k = 1; k < H; k++) {
          const mag = Math.hypot(re[k], im[k]), ph = r() * TAU;
          re[k] = mag * Math.cos(ph); im[k] = mag * Math.sin(ph); re[N - k] = re[k]; im[N - k] = -im[k];
        }
        fft(re, im, true);
        for (let j = Math.max(0, -o); j < N && o + j < n; j++) out[o + j] += re[j] * win[j];
      }
    }
  }

  // a clip played like tape, forward or backwards; speed changes pitch as well
  function tape(p, n, L, R, dir) {
    const src = assets.samples[p.sample]; if (!src) return;
    const len = src[0].length, a = src[0], b = src[1] || src[0], fade = Math.min(400, len / 4), once = p.ends === 'play once', film = p.sync === 'film time' ? FILM * SR * p.speed : 0;
    let pos = dir > 0 ? p.start * len + film : len - 1 - p.start * len - film, sp = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; sp = p.speed; }
      if (once && (pos < 0 || pos >= len)) break;
      let q = pos % len; if (q < 0) q += len;
      const i0 = q | 0, fr = q - i0, i1 = i0 + 1 < len ? i0 + 1 : 0, e = Math.min(1, q / fade, (len - 1 - q) / fade);
      L[i] += (a[i0] + (a[i1] - a[i0]) * fr) * e; R[i] += (b[i0] + (b[i1] - b[i0]) * fr) * e;
      pos += sp * dir;
    }
  }
  function reverse(p, n, r, L, R) { tape(p, n, L, R, -1); }
  function clip(p, n, r, L, R) { tape(p, n, L, R, 1); }

  // the orbit of z -> z*z + c, looped as a stereo waveform: x to the left ear, y to the right
  function orbit(p, n, r, L, R) {
    const K = Math.round(p.depth), tx = new Float32Array(K + 1), ty = new Float32Array(K + 1);
    let ph = 0, lpL = 0, lpR = 0, f = 0, a = 1, w = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) {
        NOW = i / SR; f = Math.min(p.freq, SR / K * 0.5 + 2000); a = 1 - p.dark * 0.97; w = p.width;
        const cx = p.cx, cy = p.cy; let zx = 0, zy = 0, mx = 0, my = 0;
        for (let k = 0; k < K; k++) {
          const x2 = zx * zx - zy * zy + cx; zy = 2 * zx * zy + cy; zx = x2;
          if (zx * zx + zy * zy > 4) { zx = 0; zy = 0; }   // escaped: start the orbit again
          tx[k] = zx; ty[k] = zy; mx += zx; my += zy;
        }
        mx /= K; my /= K; for (let k = 0; k < K; k++) { tx[k] -= mx; ty[k] -= my; } tx[K] = tx[0]; ty[K] = ty[0];
      }
      ph += f / SR; if (ph >= 1) ph -= 1;
      const q = ph * K, k0 = q | 0, fr = q - k0;
      lpL += a * (tx[k0] + (tx[k0 + 1] - tx[k0]) * fr - lpL); lpR += a * (ty[k0] + (ty[k0 + 1] - ty[k0]) * fr - lpR);
      const m = (lpL + lpR) * 0.5, s = (lpL - lpR) * 0.5 * w; L[i] += m + s; R[i] += m - s;
    }
  }

  // two pendulums per axis, as in a harmonograph drawing machine: x to the left ear, y to the right
  function harmono(p, n, r, L, R) {
    let px = 0, py = 0, f = 0, rx = 1, ry = 1, det = 0, phs = 0, sec = 0, r2 = 1, fr = 0, w = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; f = p.freq; rx = p.rx; ry = p.ry; det = p.detune; phs = p.phase * TAU; sec = p.second; r2 = p.r2; fr = p.friction; w = p.width; }
      px += TAU * f * rx / SR; py += TAU * (f * ry + det) / SR;
      const e = fr > 0 ? Math.exp(-((i / SR) % 4) * fr * 1.5) : 1;
      const x = (Math.sin(px) + sec * Math.sin(px * r2)) * e, y = (Math.sin(py + phs) + sec * Math.sin(py * r2 + phs * 0.5)) * e;
      const m = (x + y) * 0.5, s = (x - y) * 0.5 * w; L[i] += m + s; R[i] += m - s;
    }
  }

  // wind: noise between white and brown, through two resonances that wander
  function wind(p, n, r, L, R) {
    const ph = [0, 1, 2, 3, 4, 5].map(() => r() * TAU), off = [0, 1, 2, 3, 4, 5].map(() => r() * TAU);
    for (let ch = 0; ch < 2; ch++) {
      const out = ch ? R : L; let br = 0, lo1 = 0, bd1 = 0, lo2 = 0, bd2 = 0, f1 = 0.05, f2 = 0.1, q = 0.5, amp = 1, dark = 0.5, raw = 0.2;
      for (let i = 0; i < n; i++) {
        if ((i & 63) === 0) {
          NOW = i / SR; const t = NOW * p.speed, w = ch * p.width, a = k => Math.sin(t * [0.61, 1.13, 0.37, 0.83, 0.29, 0.47][k] * TAU / 4 + ph[k] + w * off[k]);
          const pitch = p.pitch, howl = p.howl; dark = p.dark; q = 0.02 + (1 - howl) * (1 - howl) * 1.2; raw = (1 - howl) * 0.35;
          f1 = 2 * Math.sin(Math.PI * Math.min(7000, pitch * Math.pow(2, 0.7 * (a(0) + a(1)))) / SR);
          f2 = 2 * Math.sin(Math.PI * Math.min(7000, pitch * 2.63 * Math.pow(2, 0.5 * (a(2) + a(3)))) / SR);
          amp = (1 - p.gust * (0.5 + 0.25 * (a(4) + a(5)))) * Math.sqrt(q) * 0.5;
        }
        const wn = r() * 2 - 1; br += (wn - br) * 0.03; const x = wn * (1 - dark) + br * dark * 6;
        lo1 += f1 * bd1; bd1 += f1 * (x - lo1 - q * bd1); lo2 += f2 * bd2; bd2 += f2 * (x - lo2 - q * bd2);
        out[i] += (bd1 + bd2 * 0.6 + x * raw) * amp;
      }
    }
  }

  // bells by frequency modulation: one sine bending the pitch of another
  function bell(p, n, r, L, R) {
    const vs = [], steps = [1, 1.5, 2, 0.75, 1.25, 2.5, 0.5, 1.78]; let rate = 0.5, ring = 3, ratio = 1.4, index = 5, freq = 220, spread = 0.5, w = 0.8, wait = 0, deep = -1, up = 330;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; rate = p.strikes; ring = p.ring; ratio = p.ratio; index = p.index; if (deep < 0) deep = index; freq = p.freq; spread = p.spread; w = p.width; up = Math.max(1, (p.soft || 0.0075) * SR); }
      deep += (index - deep) * 0.002;
      if (--wait <= 0) {
        wait = Math.max(200, -Math.log(1 - r() * 0.999) / rate * SR);
        if (vs.length < 24) { const a = (r() * 2 - 1) * w, f = freq * (r() < spread ? steps[(r() * steps.length) | 0] : 1); vs.push({ t: 0, f, pc: 0, pm: 0, a: 0.35 + 0.65 * r(), gl: Math.cos((a + 1) * Math.PI / 4), gr: Math.sin((a + 1) * Math.PI / 4) }); }
      }
      for (let j = vs.length - 1; j >= 0; j--) {
        const v = vs[j], age = v.t / SR, end = ring * 1.6 * SR, open = v.t < up ? 0.5 - 0.5 * Math.cos(Math.PI * v.t / up) : 1, e = Math.exp(-age * 4.6 / ring) * open * Math.min(1, (end - v.t) / 2000);
        v.pc += TAU * v.f / SR; v.pm += TAU * v.f * ratio / SR;
        const s = Math.sin(v.pc + deep * open * Math.exp(-age * 3 / ring) * Math.sin(v.pm)) * e * v.a * 0.4;
        L[i] += s * v.gl; R[i] += s * v.gr; if (++v.t >= end) vs.splice(j, 1);
      }
    }
  }

  // Euclidean rhythm: a number of hits spread as evenly as possible over a number of steps
  function pulse(p, n, r, L, R) {
    const N = Math.round(p.steps), K = Math.min(N, Math.round(p.hits)), rot = Math.round(p.rot), vs = [];
    let acc = 0.999, step = -1, rate = 4, pitch = 80, ring = 0.2, tone = 0.7, w = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; rate = p.rate; pitch = p.pitch; ring = p.ring; tone = p.tone; w = p.width; }
      acc += rate / SR;
      if (acc >= 1) { acc -= 1; step++; const s = (((step + rot) % N) + N) % N; if ((s * K) % N < K) { const a = (r() * 2 - 1) * w; vs.push({ t: 0, ph: 0, acc: s === 0 ? 1 : 0.7, gl: Math.cos((a + 1) * Math.PI / 4) * 1.41, gr: Math.sin((a + 1) * Math.PI / 4) * 1.41 }); } }
      for (let j = vs.length - 1; j >= 0; j--) {
        const v = vs[j], age = v.t / SR; v.ph += TAU * pitch * (1 + 2 * Math.exp(-age * 60)) / SR;
        const s = v.acc * 0.6 * (tone * Math.sin(v.ph) * Math.exp(-age / ring) + (1 - tone) * (r() * 2 - 1) * Math.exp(-age * 30 / (ring * 4 + 0.05)));
        L[i] += s * v.gl; R[i] += s * v.gr; if (++v.t > ring * 8 * SR) vs.splice(j, 1);
      }
    }
  }

  // a Poisson process: clicks that arrive at random, with no memory of the last one
  function crackle(p, n, r, L, R) {
    let yl = 0, yr = 0, rate = 20, dec = 0.9, heavy = 0.5, w = 1, hum = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; rate = p.rate / SR; dec = Math.exp(-1 / (p.size * SR)); heavy = 1 + p.heavy * 9; w = p.width; hum = p.hiss * 0.05; }
      if (r() < rate) { const a = Math.pow(r(), heavy) * (r() < 0.5 ? -1.6 : 1.6), pan = (r() * 2 - 1) * w; yl += a * Math.cos((pan + 1) * Math.PI / 4); yr += a * Math.sin((pan + 1) * Math.PI / 4); }
      yl *= dec; yr *= dec; L[i] += yl + (r() * 2 - 1) * hum; R[i] += yr + (r() * 2 - 1) * hum;
    }
  }

  // mouths without words: noise and a low voice pushed through drifting vowel shapes
  function whisper(p, n, r, L, R) {
    const V = [[730, 1090, 2440], [270, 2290, 3010], [300, 870, 2240], [530, 1840, 2480], [570, 840, 2410], [440, 1020, 2240]], G = [1, 0.6, 0.35];
    const nv = Math.round(p.crowd), norm = 0.3 / Math.sqrt(nv);
    for (let v = 0; v < nv; v++) {
      const pan = nv > 1 ? v / (nv - 1) * 2 - 1 : 0, det = 0.85 + 0.3 * r(), wob = r() * TAU, cur = V[(r() * 6) | 0].slice(), lo = [0, 0, 0], bd = [0, 0, 0];
      let tgt = cur, sylT = r(), sylLen = 0.3, loud = 0, ph = r(), rate = 4, voice = 0, size = 1, pitch = 100, gaps = 0.3, gl = 0.7, gr = 0.7;
      for (let i = 0; i < n; i++) {
        if ((i & 63) === 0) { NOW = i / SR; rate = p.rate; voice = p.voice; size = p.size * det; pitch = p.pitch * det; gaps = p.gaps; const a = (pan * p.width + 1) * Math.PI / 4; gl = Math.cos(a) * norm; gr = Math.sin(a) * norm; }
        sylT += 1 / (SR * sylLen);
        if (sylT >= 1) { sylT = 0; sylLen = (0.5 + r()) / rate; tgt = V[(r() * 6) | 0]; loud = r() < gaps ? 0 : 0.4 + 0.6 * r(); }
        const e = loud * Math.sin(Math.PI * sylT);
        ph += pitch * (1 + 0.03 * Math.sin(wob + i / SR * 5)) / SR; if (ph >= 1) ph -= 1;
        const x = ((r() * 2 - 1) * (1 - voice * 0.8) + (1 - 2 * ph) * voice * 1.5) * e;
        let out = 0;
        for (let k = 0; k < 3; k++) {
          cur[k] += (tgt[k] - cur[k]) * 0.0006;
          const f = 2 * Math.sin(Math.PI * Math.min(6000, cur[k] * size) / SR);
          lo[k] += f * bd[k]; bd[k] += f * (x - lo[k] - 0.09 * bd[k]); out += bd[k] * G[k];
        }
        L[i] += out * gl; R[i] += out * gr;
      }
    }
  }

  // a heart: two low thumps per beat, which can falter
  function heart(p, n, r, L, R) {
    let bp = 0.98, stretch = 1, bpm = 60, pitch = 50, body = 0.12, un = 0, click = 0; const th = [];
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; bpm = p.bpm; pitch = p.pitch; body = p.body; un = p.unease; click = p.click; }
      bp += bpm / 60 / SR * stretch;
      if (bp >= 1) {
        bp -= 1; stretch = 1 + un * (r() - 0.5) * 0.9;
        if (r() >= un * 0.25) th.push({ t: 0, a: 1, k: 1, ph: 0 }, { t: -Math.round(Math.min(0.32, 18 / bpm) * SR), a: 0.7, k: 1.25, ph: 0 });
      }
      let s = 0;
      for (let j = th.length - 1; j >= 0; j--) {
        const h = th[j];
        if (h.t >= 0) {
          const age = h.t / SR; h.ph += TAU * pitch * h.k * (1 + 1.6 * Math.exp(-age * 45)) / SR;
          s += h.a * (Math.sin(h.ph) * Math.exp(-age / body) + click * 0.3 * (r() * 2 - 1) * Math.exp(-age * 400));
          if (age > body * 8) th.splice(j, 1);
        }
        h.t++;
      }
      L[i] += s; R[i] += s;
    }
  }

  const WIDTH = { k: 'width', label: 'Width', min: 0, max: 1, def: 0.8, tip: 'Stereo spread' };
  const ENGINES = {
    swarm: {
      name: 'Swarm', desc: 'Detuned partials beating against each other', color: '#f5d98a', fn: swarm, params: [
        { k: 'freq', label: 'Pitch', min: 20, max: 2000, def: 55, log: 1, unit: 'Hz' },
        { k: 'voices', label: 'Voices', min: 2, max: 48, def: 14, step: 1 },
        { k: 'law', label: 'Spacing', opts: ['cluster', 'harmonic', 'golden', 'primes'], def: 'cluster', tip: 'How the partials are spaced: random cluster, harmonic series, golden-ratio steps, or prime numbers' },
        { k: 'spread', label: 'Spread', min: 0, max: 1, def: 0.12 },
        { k: 'tilt', label: 'Darkness', min: 0, max: 2, def: 0.7 },
        { k: 'drift', label: 'Drift', min: 0, max: 1, def: 0.4, tip: 'Slow pitch wander per voice' },
        { k: 'motion', label: 'Motion', min: 0, max: 1, def: 0.6, tip: 'Voices swell in and out' }, WIDTH]
    },
    endless: {
      name: 'Endless', desc: 'Shepard–Risset glide that falls or rises forever', color: '#f08f5a', fn: endless, params: [
        { k: 'base', label: 'Floor', min: 16, max: 110, def: 27.5, log: 1, unit: 'Hz' },
        { k: 'speed', label: 'Speed', min: -12, max: 12, def: -3, unit: 'oct/min', tip: 'Negative falls, positive rises' },
        { k: 'octaves', label: 'Octaves', min: 4, max: 10, def: 8, step: 1 },
        { k: 'density', label: 'Density', min: 1, max: 4, def: 1, step: 1, tip: 'Voices per octave' },
        { k: 'focus', label: 'Focus', min: 0.5, max: 4, def: 1.5 },
        { k: 'dark', label: 'Darkness', min: 0, max: 1, def: 0.5 },
        { k: 'detune', label: 'Roughness', min: 0, max: 1, def: 0.4 }, WIDTH]
    },
    attractor: {
      name: 'Attractor', desc: 'Voices riding a chaotic orbit, drifting apart from unison', color: '#7fd1c7', fn: attractor, params: [
        { k: 'system', label: 'System', opts: ['lorenz', 'rossler'], def: 'lorenz' },
        { k: 'speed', label: 'Orbit speed', min: 0.02, max: 20, def: 0.6, log: 1 },
        { k: 'base', label: 'Pitch', min: 20, max: 2000, def: 110, log: 1, unit: 'Hz' },
        { k: 'range', label: 'Range', min: 0, max: 4, def: 1.5, unit: 'oct' },
        { k: 'voices', label: 'Voices', min: 1, max: 6, def: 3, step: 1 },
        { k: 'butterfly', label: 'Butterfly', min: 1e-6, max: 1, def: 1e-3, log: 1, tip: 'How far apart the voices start. Tiny values stay in unison longer before chaos pulls them apart' },
        { k: 'chaos', label: 'Chaos', min: 0, max: 1, def: 0.3 },
        { k: 'bite', label: 'Bite', min: 0, max: 1, def: 0.25, tip: 'Feedback distortion driven by the orbit' }, WIDTH]
    },
    resonator: {
      name: 'Resonator', desc: 'Struck and bowed metal, skin, and glass', color: '#c9b98a', fn: resonator, params: [
        { k: 'freq', label: 'Pitch', min: 30, max: 2000, def: 82, log: 1, unit: 'Hz' },
        { k: 'material', label: 'Body', opts: Object.keys(MATERIALS), def: 'bar' },
        { k: 'decay', label: 'Ring', min: 0.2, max: 20, def: 4, log: 1, unit: 's' },
        { k: 'damp', label: 'Damping', min: 0, max: 1.5, def: 0.5 },
        { k: 'strikes', label: 'Strikes', min: 0, max: 8, def: 0.6, unit: '/s' },
        { k: 'bow', label: 'Bow', min: 0, max: 1, def: 0.5, tip: 'Continuous scraping pressure' },
        { k: 'warp', label: 'Warp', min: 0, max: 1, def: 0.1, tip: 'Bends the overtones out of true' }, WIDTH]
    },
    logistic: {
      name: 'Bifurcation', desc: 'Logistic map swept from pure tone into noise', color: '#e88aa8', fn: logistic, params: [
        { k: 'rate', label: 'Rate', min: 20, max: 12000, def: 220, log: 1, unit: 'Hz' },
        { k: 'r0', label: 'r at start', min: 2.9, max: 4, def: 3.2, tip: 'Below 3 is silence, 3–3.57 is tone and subharmonics, above is chaos' },
        { k: 'r1', label: 'r at end', min: 2.9, max: 4, def: 3.9 },
        { k: 'tremor', label: 'Tremor', min: 0, max: 1, def: 0.2 },
        { k: 'smooth', label: 'Smooth', min: 0, max: 1, def: 0.5 },
        { k: 'split', label: 'Split', min: 0, max: 1, def: 0.3, tip: 'Detunes left from right' }]
    },
    automaton: {
      name: 'Automaton', desc: 'A cellular automaton switching partials on and off', color: '#9db4e0', fn: automaton, params: [
        { k: 'rule', label: 'Rule', min: 0, max: 255, def: 30, step: 1, tip: 'Wolfram rule number. Try 30, 90, 110, 150' },
        { k: 'cells', label: 'Cells', min: 8, max: 64, def: 32, step: 1 },
        { k: 'rate', label: 'Step rate', min: 0.25, max: 30, def: 4, log: 1, unit: '/s' },
        { k: 'freq', label: 'Pitch', min: 20, max: 1000, def: 55, log: 1, unit: 'Hz' },
        { k: 'scale', label: 'Tuning', opts: ['harmonic'].concat(Object.keys(SCALES)), def: 'phrygian' },
        { k: 'init', label: 'First row', opts: ['single', 'random'], def: 'single' },
        { k: 'glide', label: 'Glide', min: 0.02, max: 1, def: 0.5 },
        { k: 'tilt', label: 'Darkness', min: 0, max: 2, def: 0.8 }, WIDTH]
    },
    harmono: {
      name: 'Harmonograph', desc: 'Swinging pendulums that draw a figure. You hear its two axes, one in each ear', color: '#f2b872', fn: harmono, viz: 'figure', params: [
        { k: 'freq', label: 'Pitch', min: 20, max: 2000, def: 110, log: 1, unit: 'Hz' },
        { k: 'rx', label: 'Across', min: 0.5, max: 8, def: 2, tip: 'How fast the figure swings side to side. Whole numbers give closed figures and clean intervals' },
        { k: 'ry', label: 'Up and down', min: 0.5, max: 8, def: 3 },
        { k: 'detune', label: 'Turning', min: 0, max: 8, def: 0.3, unit: 'Hz', tip: 'Makes the figure slowly rotate, which you hear as beating' },
        { k: 'phase', label: 'Phase', min: 0, max: 1, def: 0.25 },
        { k: 'second', label: 'Second swing', min: 0, max: 1, def: 0.3, tip: 'A smaller, faster pendulum on top of each one' },
        { k: 'r2', label: 'Its speed', min: 1, max: 12, def: 5 },
        { k: 'friction', label: 'Friction', min: 0, max: 1, def: 0, tip: 'The swing dies away and is pushed again every four seconds' }, WIDTH]
    },
    orbit: {
      name: 'Orbit', desc: 'A point on the Mandelbrot map. Its orbit becomes the waveform', color: '#6fc3e8', fn: orbit, viz: 'orbit', params: [
        { k: 'cx', label: 'Across', min: -2, max: 0.6, def: -0.745 },
        { k: 'cy', label: 'Up and down', min: -1.2, max: 1.2, def: 0.186 },
        { k: 'freq', label: 'Pitch', min: 20, max: 2000, def: 55, log: 1, unit: 'Hz' },
        { k: 'depth', label: 'Orbit length', min: 8, max: 512, def: 96, step: 1, tip: 'How many steps of the orbit make up one cycle of the wave' },
        { k: 'dark', label: 'Darkness', min: 0, max: 1, def: 0.5 }, WIDTH]
    },
    wind: {
      name: 'Wind', desc: 'Noise through wandering resonances: draughts, gales, something howling outside', color: '#9fb4c7', fn: wind, params: [
        { k: 'pitch', label: 'Pitch', min: 80, max: 3000, def: 420, log: 1, unit: 'Hz' },
        { k: 'howl', label: 'Howl', min: 0, max: 1, def: 0.75, tip: 'From plain rushing air to a narrow whistling moan' },
        { k: 'speed', label: 'Restlessness', min: 0.05, max: 6, def: 0.6, log: 1 },
        { k: 'gust', label: 'Gusts', min: 0, max: 1, def: 0.6 },
        { k: 'dark', label: 'Darkness', min: 0, max: 1, def: 0.5 }, WIDTH]
    },
    bell: {
      name: 'Bell', desc: 'One sine bending the pitch of another makes metal: bells, gongs, struck pipes', color: '#e3c887', fn: bell, params: [
        { k: 'freq', label: 'Pitch', min: 30, max: 2000, def: 196, log: 1, unit: 'Hz' },
        { k: 'ratio', label: 'Ratio', min: 0.25, max: 8, def: 1.41, tip: 'Speed of the bending sine against the heard one. Whole numbers are tuneful, anything else is metal' },
        { k: 'index', label: 'Depth', min: 0, max: 14, def: 5, tip: 'How far the pitch is bent. More depth, more overtones' },
        { k: 'ring', label: 'Ring', min: 0.1, max: 20, def: 5, log: 1, unit: 's' },
        { k: 'soft', label: 'Softness', min: 0.001, max: 0.4, def: 0.0075, log: 1, unit: 's', tip: 'How gently each strike begins. High values bow the bell instead of hitting it' },
        { k: 'strikes', label: 'Strikes', min: 0.02, max: 12, def: 0.4, log: 1, unit: '/s' },
        { k: 'spread', label: 'Other notes', min: 0, max: 1, def: 0.5, tip: 'How often a strike lands on a different note' }, WIDTH]
    },
    pulse: {
      name: 'Pulse', desc: 'Hits spread as evenly as they can be around a circle of steps', color: '#dd8f6a', fn: pulse, viz: 'pulse', params: [
        { k: 'steps', label: 'Steps', min: 2, max: 32, def: 8, step: 1 },
        { k: 'hits', label: 'Hits', min: 1, max: 32, def: 3, step: 1 },
        { k: 'rot', label: 'Turn', min: 0, max: 31, def: 0, step: 1 },
        { k: 'rate', label: 'Speed', min: 0.3, max: 30, def: 4, log: 1, unit: '/s', tip: 'Steps a second' },
        { k: 'pitch', label: 'Pitch', min: 25, max: 2000, def: 70, log: 1, unit: 'Hz' },
        { k: 'ring', label: 'Ring', min: 0.01, max: 2, def: 0.18, log: 1, unit: 's' },
        { k: 'tone', label: 'Tone', min: 0, max: 1, def: 0.8, tip: 'From a noise tick to a pitched thud' }, WIDTH]
    },
    crackle: {
      name: 'Crackle', desc: 'Clicks arriving at random: a fire, a record, a counter near something it should not be near', color: '#b9a48a', fn: crackle, params: [
        { k: 'rate', label: 'Rate', min: 0.2, max: 600, def: 18, log: 1, unit: '/s' },
        { k: 'size', label: 'Size', min: 0.00005, max: 0.01, def: 0.0004, log: 1, unit: 's' },
        { k: 'heavy', label: 'Rare loud ones', min: 0, max: 1, def: 0.5 },
        { k: 'hiss', label: 'Hiss', min: 0, max: 1, def: 0.1 }, WIDTH]
    },
    whisper: {
      name: 'Whisper', desc: 'Mouths without words: breath and murmur shaped into drifting vowels', color: '#c9b6e4', fn: whisper, params: [
        { k: 'crowd', label: 'Voices', min: 1, max: 8, def: 3, step: 1 },
        { k: 'rate', label: 'Speed', min: 0.3, max: 12, def: 3.5, log: 1, unit: '/s', tip: 'Syllables a second' },
        { k: 'voice', label: 'Murmur', min: 0, max: 1, def: 0.15, tip: 'From pure breath to a low voiced mutter' },
        { k: 'pitch', label: 'Pitch', min: 40, max: 400, def: 95, log: 1, unit: 'Hz' },
        { k: 'size', label: 'Throat', min: 0.5, max: 1.6, def: 1, tip: 'Small is childlike, large is something bigger than a person' },
        { k: 'gaps', label: 'Silences', min: 0, max: 0.9, def: 0.3 }, WIDTH]
    },
    heart: {
      name: 'Heartbeat', desc: 'Two low thumps a beat. It can race, slow, and falter', color: '#e06c75', fn: heart, params: [
        { k: 'bpm', label: 'Rate', min: 25, max: 200, def: 58, log: 1, unit: 'bpm' },
        { k: 'pitch', label: 'Pitch', min: 25, max: 120, def: 48, log: 1, unit: 'Hz' },
        { k: 'body', label: 'Body', min: 0.03, max: 0.4, def: 0.11, log: 1, unit: 's' },
        { k: 'unease', label: 'Unease', min: 0, max: 1, def: 0.15, tip: 'Uneven timing and skipped beats' },
        { k: 'click', label: 'Valve', min: 0, max: 1, def: 0.2 }]
    },
    clip: {
      name: 'Clip', desc: 'Your own recording, played as it is: a voice, a door, anything', color: '#7fc8b0', fn: clip, sample: true, params: [
        { k: 'speed', label: 'Speed', min: 0.1, max: 4, def: 1, log: 1, unit: '×', tip: 'Slower is also lower, as on tape' },
        { k: 'start', label: 'Start', min: 0, max: 1, def: 0, tip: 'How far into the clip to begin' },
        { k: 'ends', label: 'At the end', opts: ['loop', 'play once'], def: 'play once' },
        { k: 'sync', label: 'Follows', opts: ['this packet', 'film time'], def: 'this packet', tip: 'Film time: the clip carries on from where an earlier sound left off, using its own start time' }]
    },
    reverse: {
      name: 'Reverse', desc: 'Your own clip played backwards, like tape run the wrong way', color: '#8fd08a', fn: reverse, sample: true, params: [
        { k: 'speed', label: 'Speed', min: 0.1, max: 4, def: 1, log: 1, unit: '×', tip: 'Slower is also lower, as on tape' },
        { k: 'start', label: 'Start', min: 0, max: 1, def: 0, tip: 'How far back from the end of the clip to begin' },
        { k: 'ends', label: 'At the end', opts: ['loop', 'play once'], def: 'loop' },
        { k: 'sync', label: 'Follows', opts: ['this packet', 'film time'], def: 'this packet', tip: 'Film time: the clip carries on from where an earlier sound left off, using its own start time' }]
    },
    stretch: {
      name: 'Stretch', desc: 'Your own recording, smeared into a slow drone', color: '#c3a5e8', fn: stretch, sample: true, params: [
        { k: 'stretch', label: 'Stretch', min: 1, max: 400, def: 30, log: 1, unit: '×' },
        { k: 'window', label: 'Grain', min: 0.05, max: 1.5, def: 0.35, log: 1, unit: 's' },
        { k: 'pitch', label: 'Pitch', min: -36, max: 24, def: -12, step: 1, unit: 'st' },
        { k: 'start', label: 'Start', min: 0, max: 1, def: 0 }]
    }
  };

  const SIGIL = [
    { k: 'glow', label: 'Glow', min: 0, max: 1.5, def: 0.55, tip: 'The image adds its own sound' },
    { k: 'chime', label: 'Chime', min: 0, max: 1, def: 0, tip: 'Strikes the picture like small metal bars instead of letting it hum. Uses the tuning below' },
    { k: 'carve', label: 'Carve', min: 0, max: 1, def: 0.3, tip: 'The image cuts its shape out of the layers underneath' },
    { k: 'jitter', label: 'Breath', min: 0, max: 1, def: 0.35, tip: 'Left: steady ringing tones. Right: whispering noise' },
    { k: 'harm', label: 'Tuned', min: 0, max: 1, def: 0.6, tip: 'Keeps only frequencies that fall on the tuning below, so the image sings a chord' },
    { k: 'wet', label: 'Chime echo', min: 0, max: 1, def: 0.25, tip: 'How much of the room the chimes get. The rest of a picture stays dry, so that it stays sharp' },
    { k: 'scale', label: 'Tuning', opts: ['harmonic'].concat(Object.keys(SCALES)), def: 'phrygian' },
    { k: 'root', label: 'Root', min: 20, max: 440, def: 55, log: 1, unit: 'Hz' },
    { k: 'tilt', label: 'Brightness', min: -12, max: 6, def: -4, unit: 'dB/oct' },
    { k: 'smear', label: 'Smear', min: 0, max: 1, def: 0.35, tip: 'Lets the image ring on after itself' },
    { k: 'contrast', label: 'Contrast', min: 0.3, max: 4, def: 1.4, log: 1 },
    { k: 'floor', label: 'Black point', min: 0, max: 0.9, def: 0.08 },
    { k: 'map', label: 'Pitch axis', opts: ['log', 'linear'], def: 'log' },
    { k: 'width', label: 'Width', min: 0, max: 1, def: 0.7 }
  ];
  const PAINT = [
    { k: 'level', label: 'Level', min: 0, max: 2, def: 1 },
    { k: 'throat', label: 'Throat', min: 0, max: 1, def: 0, tip: 'Each stroke is sung with a stack of overtones, like a voice or an animal, instead of a plain tone' },
    { k: 'growl', label: 'Growl', min: 0, max: 1, def: 0.4, tip: 'Roughness and breath in the throat, strongest on low strokes' },
    { k: 'wet', label: 'Throat echo', min: 0, max: 1, def: 0.35, tip: 'How much of the room the sung strokes get' },
    { k: 'jitter', label: 'Breath', min: 0, max: 1, def: 0.25, tip: 'Left: steady ringing tones. Right: whispering noise' },
    { k: 'harm', label: 'Tuned', min: 0, max: 1, def: 0, tip: 'Snaps what you paint onto the tuning below' },
    { k: 'scale', label: 'Tuning', opts: ['harmonic'].concat(Object.keys(SCALES)), def: 'phrygian' },
    { k: 'root', label: 'Root', min: 20, max: 440, def: 55, log: 1, unit: 'Hz' },
    { k: 'tilt', label: 'Brightness', min: -12, max: 6, def: -3, unit: 'dB/oct' },
    { k: 'smear', label: 'Smear', min: 0, max: 1, def: 0.2, tip: 'Strokes ring on after themselves' },
    { k: 'width', label: 'Width', min: 0, max: 1, def: 0.7 }
  ];
  const SPACE = [
    { k: 'mix', label: 'Amount', min: 0, max: 1, def: 0.35 },
    { k: 'decay', label: 'Decay', min: 0.3, max: 30, def: 7, log: 1, unit: 's' },
    { k: 'size', label: 'Size', min: 0.4, max: 2.5, def: 1.3 },
    { k: 'damp', label: 'Damping', min: 0, max: 1, def: 0.5 }
  ];
  const MASTER = [
    { k: 'level', label: 'Loudness', opts: ['match peak', 'keep fixed'], def: 'match peak', tip: 'Match peak makes each sound as loud as it can be. Keep fixed uses the same gain every time, so sounds join without a jump' },
    { k: 'drive', label: 'Drive', min: 0, max: 1, def: 0 },
    { k: 'width', label: 'Width', min: 0, max: 2, def: 1 },
    { k: 'fin', label: 'Fade in', min: 0, max: 8, def: 0.05, unit: 's' },
    { k: 'fout', label: 'Fade out', min: 0, max: 8, def: 1.5, unit: 's' }
  ];

  const COMMON = [
    { k: 'gain', label: 'Level', min: -40, max: 6, def: -6, unit: 'dB' },
    { k: 'fin', label: 'Fade in', min: 0, max: 0.9, def: 0, tip: 'As a share of the whole length' },
    { k: 'fout', label: 'Fade out', min: 0, max: 0.9, def: 0 }
  ];
  const WEAR = [
    { k: 'wow', label: 'Wow', min: 0, max: 1, def: 0, tip: 'Slow drifting of pitch, like a warped record' },
    { k: 'flutter', label: 'Flutter', min: 0, max: 1, def: 0, tip: 'Fast shaking of pitch, like a worn tape machine' },
    { k: 'age', label: 'Age', min: 0, max: 1, def: 0, tip: 'Loses the top and the bottom of the sound' },
    { k: 'drop', label: 'Dropouts', min: 0, max: 1, def: 0, tip: 'Moments where the sound sags away' },
    { k: 'hiss', label: 'Hiss', min: 0, max: 1, def: 0 }
  ];
  // which sliders can be drawn as a curve over time
  const mark = (list, fixed) => list.forEach(s => { s.auto = !s.opts && !s.step && !fixed.includes(s.k); });
  for (const t in ENGINES) mark(ENGINES[t].params, ['width', 'butterfly', 'window', 'start']);
  mark(SIGIL, ['wet', 'harm', 'root', 'tilt', 'start', 'len', 'fLow', 'fHigh', 'width']); mark(PAINT, ['wet', 'harm', 'root', 'tilt', 'width']);
  mark(WEAR, []); mark(SPACE, ['size']); mark(MASTER, ['fin', 'fout']); mark(COMMON, ['fin', 'fout']);

  // ---------- image stage ----------
  function comb(f, root, scale, binHz) {
    const halfBin = 12 * Math.log2((f + binHz / 2) / f); let d;
    const sc = SCALES[scale];
    if (!sc) { const nn = Math.max(1, Math.round(f / root)); d = Math.abs(12 * Math.log2(f / (nn * root))); }
    else {
      const st = 12 * Math.log2(f / root), pc = ((st % 12) + 12) % 12; d = 12;
      for (const deg of sc) { let x = Math.abs(pc - deg); x = Math.min(x, 12 - x); if (x < d) d = x; }
    }
    d = Math.max(0, d - halfBin); return Math.exp(-(d / 0.2) * (d / 0.2));
  }

  function sigil(s, L, R, imgs, seed, absAmp) {
    const n = L.length, N = 4096, H = N / 2, hop = N / 4, r = rng(seed), win = hann(N), binHz = SR / N, dur = n / SR;
    const wt = new Float32Array(H);
    for (let k = 1; k < H; k++) { const f = k * binHz; let w = Math.pow(f / 1000, s.tilt / 6.02); if (s.harm > 0) w *= 1 - s.harm + s.harm * comb(f, s.root, s.scale, binHz); wt[k] = w; }
    let K0 = H, K1 = 0, anyCut = false;
    const prep = imgs.map(q => {
      const fHi = Math.min(q.fHigh, SR / 2 - binHz), fLo = Math.max(binHz, Math.min(q.fLow, fHi * 0.9));
      const k0 = Math.max(1, Math.ceil(fLo / binHz)), k1 = Math.min(H - 1, Math.floor(fHi / binHz)), rows = new Float32Array(H); let sum = 0;
      for (let k = k0; k <= k1; k++) { const f = k * binHz, v = s.map === 'log' ? Math.log(f / fLo) / Math.log(fHi / fLo) : (f - fLo) / (fHi - fLo); rows[k] = (1 - v) * (q.img.h - 1); sum += wt[k] * wt[k]; }
      if (k0 < K0) K0 = k0; if (k1 > K1) K1 = k1; if (q.img.cut) anyCut = true;
      return Object.assign({}, q, { k0, k1, rows, nrm: absAmp ? 0.06 : 0.5 / Math.sqrt(sum || 1) });
    });
    if (K1 < K0) return [L, R];
    const AK = N * 0.375;
    let A, decay, j2, carve, floor, contrast;
    const read = () => { A = s.glow * s.glow * AK * (1 - 0.87 * (s.chime || 0)) * (1 - (s.throat || 0)); const sm = s.smear; decay = sm > 0 ? Math.pow(10, -3 * hop / (SR * sm * sm * 6)) : 0; j2 = s.jitter * s.jitter; carve = s.carve; floor = s.floor; contrast = s.contrast; };
    NOW = 0; read();
    const doCarve = carve > 0 || anyCut || !!s.carveCurve;
    const S = new Float32Array(H), M = new Float32Array(H), C = new Float32Array(H), E = new Float32Array(H), G = new Float32Array(H);
    const ph0 = new Float32Array(H), offR = new Float32Array(H), drift = [new Float32Array(H), new Float32Array(H)];
    for (let k = 0; k < H; k++) { ph0[k] = r() * TAU; offR[k] = r() * TAU * s.width; }
    const outs = doCarve ? [new Float32Array(n), new Float32Array(n)] : [L, R], ins = [L, R];
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let m = 0, o = -N + hop; o < n; o += hop, m++) {
      NOW = Math.min(dur, Math.max(0, (o + H) / SR)); read();
      const tc = (o + H) / SR;
      for (let k = K0; k <= K1; k++) { M[k] = 0; C[k] = 0; E[k] = 0; }
      for (const q of prep) {
        const u = (tc - q.start) / q.len; if (u < 0 || u > 1) continue;
        const D = q.img.data, CD = q.img.cut, iw = q.img.w, ih = q.img.h, rows = q.rows;
        const x = (q.flip ? 1 - u : u) * (iw - 1), x0 = x | 0, x1 = Math.min(x0 + 1, iw - 1), fx = x - x0, edge = q.whole ? 1 : Math.min(1, u / 0.03, (1 - u) / 0.03);
        for (let k = q.k0; k <= q.k1; k++) {
          const y = rows[k], y0 = y | 0, y1 = Math.min(y0 + 1, ih - 1), fy = y - y0, a0 = y0 * iw + x0, a1 = y0 * iw + x1, b0 = y1 * iw + x0, b1 = y1 * iw + x1;
          const a = D[a0] + (D[a1] - D[a0]) * fx, b = D[b0] + (D[b1] - D[b0]) * fx;
          let v = a + (b - a) * fy; if (q.invert) v = 1 - v;
          v = (v - floor) / (1 - floor); v = v > 0 ? Math.pow(v, contrast) : 0;
          if (v > M[k]) M[k] = v; G[k] = q.nrm; if (edge > E[k]) E[k] = edge;
          if (CD) { const c = CD[a0] + (CD[a1] - CD[a0]) * fx, e = CD[b0] + (CD[b1] - CD[b0]) * fx, cv = c + (e - c) * fy; if (cv > C[k]) C[k] = cv; }
        }
      }
      for (let k = K0; k <= K1; k++) S[k] = Math.max(M[k], S[k] * decay);
      const rot = (m % 4) * Math.PI / 2;
      for (let ch = 0; ch < 2; ch++) {
        const out = outs[ch], dr = drift[ch];
        if (doCarve) {
          const x = ins[ch];
          for (let j = 0; j < N; j++) { const i = o + j; re[j] = i >= 0 && i < n ? x[i] * win[j] : 0; im[j] = 0; }
          fft(re, im, false);
          for (let k = K0; k <= K1; k++) { const g = (1 - C[k]) * (1 - carve * E[k] * (1 - S[k])); if (g !== 1) { re[k] *= g; im[k] *= g; re[N - k] *= g; im[N - k] *= g; } }
        } else { re.fill(0); im.fill(0); }
        if (A > 0) for (let k = K0; k <= K1; k++) {
          const a = A * wt[k] * S[k] * G[k];
          if (j2 > 0) dr[k] += (r() - 0.5) * TAU * j2 * (ch ? 0.5 + 0.5 * s.width : 1);
          if (a < 1e-9) continue;
          const ph = ph0[k] + rot * k + (ch ? offR[k] + dr[k] + drift[0][k] * (1 - s.width) : dr[k]);
          const cr = a * Math.cos(ph), ci = a * Math.sin(ph);
          re[k] += cr; im[k] += ci; re[N - k] += cr; im[N - k] -= ci;
        }
        fft(re, im, true);
        for (let j = Math.max(0, -o); j < N && o + j < n; j++) out[o + j] += re[j] * win[j] / 1.5;
      }
    }
    return outs;
  }

  // the picture as struck metal: every note of the scale has its own small bar, struck again and again while the picture is bright there
  function chimes(s, L, R, imgs, seed) {
    const n = L.length, r = rng(seed + 77), sc = SCALES[s.scale];
    for (const q of imgs) {
      const fs = [], D = q.img.data, iw = q.img.w, ih = q.img.h, fHi = Math.min(q.fHigh, 12000);
      if (sc) { for (let o = Math.floor(Math.log2(q.fLow / s.root)) - 1; o < 11; o++) for (const d of sc) { const f = s.root * Math.pow(2, o + d / 12); if (f >= q.fLow && f <= fHi) fs.push(f); } } else for (let k = Math.ceil(q.fLow / s.root); k * s.root <= fHi && fs.length < 60; k++) fs.push(k * s.root);
      const g0 = 0.5 / Math.sqrt(Math.max(4, fs.length));
      for (const f of fs) {
        const strum = 0.34 * r(), v = s.map === 'log' ? Math.log(f / q.fLow) / Math.log(q.fHigh / q.fLow) : (f - q.fLow) / (q.fHigh - q.fLow), y = Math.round((1 - v) * (ih - 1)) * iw, pan = (r() * 2 - 1) * s.width, gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4), tau = 0.75 * Math.pow(1000 / f, 0.35), hits = [];
        let was = 0, next = 0;
        for (let t = 0; t < q.len; t += 0.015) {
          const u = t / q.len; let b = D[y + Math.round((q.flip ? 1 - u : u) * (iw - 1))]; if (q.invert) b = 1 - b; b = Math.max(0, (b - s.floor) / (1 - s.floor));
          if (b > 0.3 && (was <= 0.3 || t >= next)) { hits.push([t + (was <= 0.3 ? strum : r() * 0.05), b * (0.55 + 0.45 * r())]); next = t + 0.3 + 1.1 * r() * r() + 0.15; } else if (b <= 0.3 && was > 0.3) hits.push([t, 0]);
          was = b;
        }
        hits.push([q.len, 0]);
        for (let h = 0; h < hits.length; h++) {
          const [t, a] = hits[h]; if (!a) continue; const s0 = Math.round((q.start + t) * SR), off = hits.slice(h).find(z => !z[1])[0] - t; if (off < 0.02) continue; const len = Math.min(n - s0, Math.round((off + 0.25) * SR), Math.round(tau * 7 * SR)); if (s0 < 0) continue;
          NOW = q.start + t; const g = g0 * a * s.glow * s.glow * s.chime * Math.pow(f / 1000, s.tilt / 12), w = TAU * f / SR, dec = Math.exp(-1 / (tau * SR)), hi = f * 2.756 < Math.min(16000, q.fHigh * 1.05), dec2 = Math.exp(-1 / (tau * 0.16 * SR)); let e = g, e2 = hi ? g * 0.35 : 0, damp = 1;
          for (let i = 0; i < len; i++) { if (i > off * SR) damp *= 0.9995; const at = i < 90 ? i / 90 : 1, o = (Math.sin(w * i) * e + (e2 > 1e-6 ? Math.sin(w * 2.756 * i) * e2 : 0)) * at * damp * Math.min(1, (len - i) / 200); L[s0 + i] += o * gl; R[s0 + i] += o * gr; e *= dec; e2 *= dec2; }
        }
      }
    }
  }
  // painted strokes sung by a throat: each stroke is followed as one moving note, and given a stack of overtones, a wavering breath, and a growl
  function throat(s, L, R, pt, dur) {
    const n = L.length, W = pt.w, HH = pt.h, D = pt.add, r = rng(31), tracks = [], live = []; let best;
    for (let x = 0; x < W; x++) {
      const found = [];
      for (let y = 0; y < HH; y++) {
        if (D[y * W + x] < 0.06) continue; let a = 0, m = 0, c = 0; for (; y < HH && D[y * W + x] >= 0.06; y++) { const v = D[y * W + x]; a = Math.max(a, v); m += v * v * y; c += v * v; } found.push([m / c, a]);
      }
      for (const t of live) t.hit = false;
      for (const [y, a] of found) { best = null; for (const t of live) if (!t.hit && Math.abs(t.y - y) < 14 && (!best || Math.abs(t.y - y) < Math.abs(best.y - y))) best = t; if (!best) { best = { x0: x, f: [], a: [], miss: 0 }; live.push(best); tracks.push(best); } while (best.x0 + best.f.length < x) { best.f.push(best.f[best.f.length - 1]); best.a.push(best.a[best.a.length - 1]); } best.hit = true; best.miss = 0; best.y = y; best.f.push(20 * Math.pow(1000, 1 - (y + 0.5) / HH)); best.a.push(a); }
      for (let i = live.length - 1; i >= 0; i--) if (!live[i].hit && ++live[i].miss > 3) live.splice(i, 1);
    }
    const col = n / W, K = 26;
    for (const t of tracks) {
      const m = t.f.length; if (m < 3) continue; for (let p = 0; p < 2; p++) { const f = t.f.slice(); for (let i = 1; i < m - 1; i++) t.f[i] = (f[i - 1] + 2 * f[i] + f[i + 1]) / 4; }
      const s0 = Math.round(t.x0 * col), len = Math.min(n - s0, Math.round((m - 1) * col)), ph = new Float64Array(K + 1), am = new Float64Array(K + 1), to = new Float64Array(K + 1), pan = Math.sin(t.x0 * 12.9) * 0.6 * s.width, gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4), res = 380 + r() * 260;
      let w1 = 0, w2 = 0, rough = 0, br = 0, air = 0, fl = 0; const wob = new Float64Array(K + 1).fill(1); let  lo = 0, bd = 0, amp = 0, gw = 0, f0 = t.f[0], P = 0;
      for (let i = 0; i < len; i++) {
        if (!(i & 63)) {
          NOW = (s0 + i) / SR; const c = i / col, j = c | 0, u = c - j, a = t.a[j] + (t.a[Math.min(m - 1, j + 1)] - t.a[j]) * u; f0 = t.f[j] * Math.pow(t.f[Math.min(m - 1, j + 1)] / t.f[j], u);
          w1 = w1 * 0.985 + (r() - 0.5) * 0.004; w2 = w2 * 0.9 + (r() - 0.5) * 0.2; fl = fl * 0.7 + (r() - 0.5) * 0.011; f0 *= 1 + w1 + fl; amp = a * s.level * s.level * (1 + w2); gw = s.growl * Math.min(1, Math.pow(330 / f0, 2)); const steep = 1.05 + 1.05 * Math.max(0, Math.log2(f0 / 190)) - 0.5 * a;
          for (let k = 1; k <= K; k++) {
            const f = f0 * k, z = Math.log2(f / (res + f0 * 0.5)), body = 1 / (1 + z * z * 0.7) + 0.35 / (1 + Math.pow(Math.log2(f / 1700) * 2.2, 2));
            wob[k] += (r() - 0.5) * 0.22 - (wob[k] - 1) * 0.045; to[k] = f > 7000 ? 0 : Math.max(0.05, wob[k]) / (1 + Math.pow(f / 3200, 3)) * (k === 1 ? 0.6 : 1) * Math.pow(k, -Math.max(0.5, steep)) * body;
          }
        }
        P += TAU * f0 / SR; rough = gw * (0.55 * Math.sin(P / 2) + 0.4 * Math.sin(P / 3 + 1)); let o = 0;
        for (let k = 1; k <= K; k++) { am[k] += (to[k] - am[k]) * 0.004; if (am[k] < 1e-5) continue; o += Math.sin(P * k + k * k * 0.7) * am[k]; }
        // breath: noise around the note, louder with the growl
        br = r() * 2 - 1; const fc = 2 * Math.sin(Math.PI * Math.min(5000, f0 * 2.2) / SR); lo += fc * bd; bd += fc * (br - lo - 0.5 * bd);
        const e = Math.min(1, i / 1300, (len - i) / 1300), v = (o * (1 + rough) + bd * (0.1 + 0.3 * gw)) * amp * e * 0.32 * s.throat; L[s0 + i] += v * gl; R[s0 + i] += v * gr;
      }
    }
  }

  // ---------- reverb (8-line feedback delay network) ----------
  function space(sp, L, R) {
    NOW = 0;
    const n = L.length, lens = [1423, 1619, 1877, 2099, 2371, 2687, 2953, 3251].map(b => Math.round(b * sp.size));
    const bufs = lens.map(l => new Float64Array(l)), idx = new Int32Array(8), st = new Float64Array(8), o = new Float64Array(8), g = new Float64Array(8);
    let dc = 0, mix = 0, dry = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; const dec = sp.decay; for (let j = 0; j < 8; j++) g[j] = Math.pow(10, -3 * lens[j] / (SR * dec)); dc = sp.damp * 0.7; mix = sp.mix; dry = 1 - mix * 0.6; }
      let sum = 0;
      for (let j = 0; j < 8; j++) { o[j] = bufs[j][idx[j]]; sum += o[j]; }
      sum *= 0.25;
      const l = L[i], r = R[i];
      for (let j = 0; j < 8; j++) {
        st[j] = (o[j] - sum) * (1 - dc) + st[j] * dc;
        bufs[j][idx[j]] = (j & 1 ? r : l) * 0.5 + st[j] * g[j];
        if (++idx[j] >= lens[j]) idx[j] = 0;
      }
      L[i] = l * dry + (o[0] + o[2] + o[4] + o[6]) * mix * 0.4;
      R[i] = r * dry + (o[1] + o[3] + o[5] + o[7]) * mix * 0.4;
    }
  }

  // returns the gains it used, so stems can be given exactly the same treatment
  function master(ms, L, R, force) {
    const n = L.length; let hl = 0, hr = 0, ll = 0, lr = 0, pk = 0, w = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; w = ms.width; }
      const m = (L[i] + R[i]) * 0.5, s = (L[i] - R[i]) * 0.5 * w; let l = m + s, r = m - s;
      hl = l - ll + 0.9975 * hl; ll = l; hr = r - lr + 0.9975 * hr; lr = r;
      L[i] = hl; R[i] = hr; const a = Math.max(Math.abs(hl), Math.abs(hr)); if (a > pk) pk = a;
    }
    if (pk < 1e-9 && !force) return { pre: 1, post: 1, peak: 0 };
    NOW = 0; const fi = ms.fin * SR, fo = ms.fout * SR, fixed = ms.level === 'keep fixed', pre = force ? force.pre : fixed ? 1 : 1 / pk;
    let pk2 = 0, dv = 0, d = 1, td = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; dv = ms.drive; d = 1 + dv * 9; td = Math.tanh(d); }
      let e = 1; if (i < fi) e = i / fi; if (i >= n - fo) e *= (n - i) / fo;
      if (dv > 0) { L[i] = Math.tanh(L[i] * pre * d) / td * e; R[i] = Math.tanh(R[i] * pre * d) / td * e; }
      else { L[i] = L[i] * pre * e; R[i] = R[i] * pre * e; }
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > pk2) pk2 = a;
    }
    const post = force ? force.post : fixed ? 0.7 : 0.89 / (pk2 || 1); for (let i = 0; i < n; i++) { L[i] *= post; R[i] *= post; }
    return { pre, post, peak: pk2 * post };
  }

  function spectro(L, R, from, to) {
    const n0 = L.length, a0 = from || 0, n = (to || n0) - a0, N = 4096, H = N / 2, W = Math.min(1400, Math.max(64, Math.floor(n / 256)));
    const out = new Uint8Array(W * H), win = hann(N), re = new Float64Array(N), im = new Float64Array(N);
    for (let x = 0; x < W; x++) {
      const c = a0 + Math.floor((x + 0.5) / W * n) - H;
      for (let j = 0; j < N; j++) { const i = c + j; re[j] = i >= 0 && i < n0 ? (L[i] + R[i]) * 0.5 * win[j] : 0; im[j] = 0; }
      fft(re, im, false);
      for (let k = 0; k < H; k++) {
        const db = 20 * Math.log10(Math.hypot(re[k], im[k]) / (N / 4) + 1e-9), v = (db + 100) / 100 * 255;
        out[x * H + k] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
    return { spec: out, specW: W, specH: H };
  }

  // ---------- render ----------
  const assets = { samples: {}, images: {}, inst: {}, paint: null }, cache = new Map();
  function setAsset(m) { if (m.kind === 'paint') assets.paint = m; else if (m.kind === 'inst') assets.inst[m.key] = { map: m.map, chans: m.chans }; else if (m.kind === 'image') assets.images[m.key] = { w: m.w, h: m.h, data: m.data }; else assets.samples[m.key] = m.chans; }

  function layerAudio(l, n) {
    const key = JSON.stringify([l.type, l.seed, l.p, Object.assign({}, l.auto, { gain: 0 }), n]), c = cache.get(l.id);
    if (c && c.key === key) return c;
    const L = new Float32Array(n), R = new Float32Array(n);
    note(ENGINES[l.type].name + ' layer'); NOW = 0; ENGINES[l.type].fn(live(l.p, l.auto, ENGINES[l.type].params), n, rng(l.seed), L, R);
    let pk = 0; for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > pk) pk = a; }
    if (pk > 0) { const g = 0.5 / pk; for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; } }
    const o = { key, L, R }; cache.set(l.id, o); return o;
  }

  // tape wear: the sound is read back through a delay whose length wobbles, then dulled, dropped, and hissed on
  function wear(w, L, R) {
    const n = L.length, r = rng(99), D = 420, p1 = r() * TAU, p2 = r() * TAU, p3 = r() * TAU;
    let wow = 0, fl = 0, a = 1, hp = 0, dropP = 0, hiss = 0, dg = 1, dt = 1, dleft = 0;
    for (const [x, ch] of [[L, 0], [R, 1]]) {
      const src = x.slice(); let lp = 0, low = 0;
      for (let i = 0; i < n; i++) {
        if ((i & 63) === 0) { NOW = i / SR; wow = w.wow * w.wow * 300; fl = w.flutter * w.flutter * 14; a = 1 - w.age * 0.93; hp = w.age * 0.02; }
        const t = i / SR, d = D + wow * (Math.sin(TAU * 0.37 * t + p1) * 0.7 + Math.sin(TAU * 0.11 * t + p2) * 0.3) + fl * Math.sin(TAU * 7.3 * t + p3 + Math.sin(TAU * 0.9 * t)), q = i - d, k = Math.floor(q), f = q - k;
        const v = k >= 0 && k + 1 < n ? src[k] + (src[k + 1] - src[k]) * f : 0;
        lp += a * (v - lp); low += hp * (lp - low); x[i] = lp - low;
      }
    }
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { NOW = i / SR; dropP = w.drop * w.drop * 2.5 / SR; hiss = w.hiss * w.hiss * 0.05; }
      if (dleft > 0) dleft--; else { dt = 1; if (r() < dropP) { dt = 0.05 + r() * 0.5; dleft = (0.03 + r() * 0.25) * SR; } }
      dg += (dt - dg) * 0.003; L[i] = L[i] * dg + (r() * 2 - 1) * hiss; R[i] = R[i] * dg + (r() * 2 - 1) * hiss;
    }
  }

  // the spectrum shaper: every frame is transformed, its bins scaled by the drawn curve and
  // moved by a fixed number of Hz, then transformed back and overlap-added
  function shape(sh, L, R) {
    const n = L.length, N = 4096, H = N / 2, hop = N / 4, win = hann(N), binHz = SR / N, d = Math.round((sh.shift || 0) / binHz);
    const G = new Float32Array(H + 1), re = new Float64Array(N), im = new Float64Array(N), tr = new Float64Array(H + 1), ti = new Float64Array(H + 1);
    for (let k = 0; k <= H; k++) {
      const u = Math.max(0, Math.log(Math.max(20, k * binHz) / 20) / Math.log(1000)); let db = 0;
      for (const p of sh.pts || []) { const o = (u - p[0]) * 9.966 / (p[2] || 0.5); db += p[1] * Math.exp(-0.5 * o * o); }
      G[k] = Math.pow(10, Math.max(-90, Math.min(30, db)) / 20);
    }
    for (const x of [L, R]) {
      const out = new Float32Array(n);
      for (let pos = -N + hop, m = 0; pos < n; pos += hop, m++) {
        for (let j = 0; j < N; j++) { const i = pos + j; re[j] = i >= 0 && i < n ? x[i] * win[j] : 0; im[j] = 0; }
        fft(re, im, false);
        // moving a bin by d changes how far its phase should turn each hop: a quarter turn per bin per frame
        const q = (((d * m) % 4) + 4) % 4;
        for (let k = 0; k <= H; k++) {
          const s = k - d; let a = 0, b = 0;
          if (s >= 1 && s < H) { a = re[s]; b = im[s]; if (q === 1) { const t = a; a = -b; b = t; } else if (q === 2) { a = -a; b = -b; } else if (q === 3) { const t = a; a = b; b = -t; } }
          tr[k] = a * G[k]; ti[k] = b * G[k];
        }
        re[0] = 0; im[0] = 0; re[H] = 0; im[H] = 0;
        for (let k = 1; k < H; k++) { re[k] = tr[k]; im[k] = ti[k]; re[N - k] = tr[k]; im[N - k] = -ti[k]; }
        fft(re, im, true);
        for (let j = 0; j < N; j++) { const i = pos + j; if (i >= 0 && i < n) out[i] += re[j] * win[j] / 1.5; }
      }
      x.set(out);
    }
  }

  function render(patch, stems) {
    const t0 = Date.now(), n = Math.round(patch.dur * SR);
    DUR = patch.dur; FILM = patch.filmStart || 0;
    let L = new Float32Array(n), R = new Float32Array(n);
    const solo = patch.layers.some(l => l.solo), ids = new Set(patch.layers.map(l => l.id));
    for (const k of cache.keys()) if (!ids.has(k)) cache.delete(k);
    for (const l of patch.layers) {
      if (l.mute || (solo && !l.solo)) continue;
      const a = layerAudio(l, n), lv = live(l, l.auto, COMMON), fi = l.fin * n, fo = l.fout * n;
      for (let i = 0, g = 0; i < n; i++) {
        if ((i & 63) === 0) { NOW = i / SR; g = Math.pow(10, lv.gain / 20); }
        let e = g; if (i < fi) e *= i / fi; if (i >= n - fo) e *= (n - i) / fo;
        L[i] += a.L[i] * e; R[i] += a.R[i] * e;
      }
    }
    const sp = patch.space, sg = patch.sigil, pt = assets.paint, pp = patch.paint;
    if (sp.mix > 0 || (sp.auto && sp.auto.mix)) { note('Room'); space(live(sp, sp.auto, SPACE), L, R); }
    const imgs = sg.on ? (patch.images || []).filter(q => assets.images[q.key]).map(q => Object.assign({}, q, { img: assets.images[q.key] })) : [];
    // the picture and paint stages; with glow off they only carve, which gives the bed stem
    // struck pictures and sung strokes can have their own share of the room, which the rest of a picture does not get, to stay sharp
    const echoed = (wet, make, L, R) => { const a = new Float32Array(n), b = new Float32Array(n); make(a, b); if (wet > 0) space(Object.assign({}, live(sp, sp.auto, SPACE), { mix: wet }), a, b); for (let i = 0; i < n; i++) { L[i] += a[i]; R[i] += b[i]; } };
    const post = (L, R, glow) => {
      if (imgs.length) {
        const props = { carveCurve: { value: !!(sg.auto && sg.auto.carve) } }; if (!glow) props.glow = { value: 0 };
        [L, R] = sigil(Object.create(live(sg, sg.auto, SIGIL), props), L, R, imgs, sg.seed || 1, false);
        if (glow && (sg.chime > 0 || (sg.auto && sg.auto.chime))) echoed(sg.wet, (a, b) => chimes(live(sg, sg.auto, SIGIL), a, b, imgs, sg.seed || 1), L, R);
      }
      if (pp && pp.on && pt && ((pt.hasAdd && glow) || pt.hasCut)) {
        const pa = pp.auto || {}, sk = k => PAINT.find(x => x.k === k), on = glow && pt.hasAdd;
        const fixed = Object.assign({}, pp, { glow: on ? pp.level : 0, carve: 0, map: 'log', floor: 0, contrast: 1 });
        const s = live(fixed, { glow: on ? pa.level : null, jitter: pa.jitter, smear: pa.smear }, [Object.assign({}, sk('level'), { k: 'glow' }), sk('jitter'), sk('smear')]);
        [L, R] = sigil(s, L, R, [{ img: { w: pt.w, h: pt.h, data: pt.add, cut: pt.hasCut ? pt.cut : null }, start: 0, len: patch.dur, fLow: 20, fHigh: 20000, whole: true }], 13, true);
        if (on && pp.throat > 0) echoed(pp.wet, (a, b) => throat(live(pp, pa, PAINT), a, b, pt, patch.dur), L, R);
      }
      return [L, R];
    };
    const sh = patch.shape, shaping = sh && sh.on && ((sh.pts && sh.pts.length) || Math.abs(sh.shift || 0) >= SR / 8192);
    const ms = live(patch.master, patch.master.auto, MASTER);
    if (stems) {
      note('Pictures'); const [fl, fr] = post(L.slice(), R.slice(), true);
      note('Bed'); const [bl, br] = post(L, R, false);
      if (shaping) { note('Shaping the spectrum'); shape(sh, fl, fr); shape(sh, bl, br); }
      const clean = Object.create(ms, { drive: { value: 0 } }), g = master(clean, fl, fr); master(clean, bl, br, g);
      for (let i = 0; i < n; i++) { fl[i] -= bl[i]; fr[i] -= br[i]; }
      return { stems: true, bedL: bl, bedR: br, picL: fl, picR: fr, peak: g.peak, ms: Date.now() - t0 };
    }
    if (imgs.length || pt) note('Pictures');
    [L, R] = post(L, R, true);
    if (shaping) { note('Shaping the spectrum'); shape(sh, L, R); }
    note('Finishing'); const g = master(ms, L, R);
    const wr = patch.wear; if (wr && (WEAR.some(s => wr[s.k] > 0) || wr.auto)) { note('Tape wear'); wear(live(wr, wr.auto, WEAR), L, R); }
    return Object.assign({ L, R, peak: g.peak, ms: Date.now() - t0 }, spectro(L, R));
  }

  // ---------- score: notes played by small instruments ----------
  const midi = p => 440 * Math.pow(2, (p - 69) / 12);
  // The recorded instruments are single notes from two free libraries (instruments/CREDITS.md). Each is a list of
  // [pitch, cents out of tune, start, length, loop start, loop end], in samples, along one audio file.
  const INST = {
    'Grand piano': 'A Steinway grand, recorded note by note', Strings: 'Recorded violin and cello sections. Notes that touch are joined in one bow',
    'Double bass': 'Recorded, plucked with a finger', Harp: 'A recorded concert harp', Glass: 'Recorded wine glasses, rubbed at the rim', 'Low brass': 'Recorded tuba, trombone, and horn',
    Choir: 'Made from mathematics: open vowels, no words', Theremin: 'Made from mathematics: one voice that slides between notes', 'Synth bass': 'Made from mathematics: round and mostly felt', 'Drum kit': 'Recorded drums, one to a row'
  };
  const RECORDED = { 'Grand piano': 'piano', Strings: 'strings', 'Double bass': 'bass', Harp: 'harp', Glass: 'glass', 'Low brass': 'brass', 'Drum kit': 'drums' };
  const RENAMED = { 'Felt piano': 'Grand piano', 'Plucked string': 'Harp', 'Deep bass': 'Synth bass' };   // names used by earlier versions
  const DRUMS = { 36: 'Kick', 38: 'Snare', 40: 'Clap', 42: 'Closed hat', 43: 'Low tom', 46: 'Open hat', 48: 'High tom', 49: 'Cymbal' };
  const SCORE = [
    { k: 'tone', label: 'Tone', min: 0, max: 1, def: 0.5, tip: 'Dark to bright' }, { k: 'attack', label: 'Attack', min: 0, max: 1, def: 0.3, tip: 'How slowly each note begins' },
    { k: 'release', label: 'Release', min: 0.02, max: 3, def: 0.5, log: 1, unit: 's', tip: 'How long a note takes to die away once it is let go' },
    { k: 'loose', label: 'Looseness', min: 0, max: 1, def: 0.15, tip: 'Small human errors in timing and loudness' }, { k: 'width', label: 'Width', min: 0, max: 1, def: 0.5, tip: 'Low notes to the left, high notes to the right' }
  ];
  const TAIL = 3;
  const lpc = fc => 1 - Math.exp(-TAU * Math.min(fc, SR * 0.45) / SR);
  // one recorded note, read at the speed that gives the wanted pitch
  function playNote(bk, v, L, R) {
    const n = L.length, [m0, ct, at, len, la, lb] = v.z, [X, Y] = [bk.chans[0], bk.chans[1] || bk.chans[0]], base = Math.pow(2, ((v.p - m0) * (v.z[13] ?? 1) - ct / 100) / 12), font = v.z.length > 6 ? v.z : null, XF = font ? 0 : Math.min(5000, la), dAt = font ? (font[9] + font[10]) * SR : 0, dK = font ? 100 / (Math.max(0.01, font[11]) * SR) : 0;
    const a1 = lpc(v.bright), rel = v.rel * SR, end = Math.round(v.held * SR), total = Math.min(n - v.s0, end + Math.round(rel));
    let pos = v.from * SR, y0 = 0, y1 = 0, y2 = 0, y3 = 0, k = Math.pow(2, v.bend / 12), dk = Math.pow(k, -1 / 64);
    const rd = (S, q) => { const i = q | 0, t = q - i, a = S[at + i - 1] || 0, b = S[at + i] || 0, c = S[at + i + 1] || 0, d = S[at + i + 2] || 0; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    const glide = Math.max(1, v.glide * SR), fin = Math.max(1, v.fade * SR);
    for (let i = 0; i < total; i++) {
      if (!lb && pos >= len - 4) break;
      if (lb) while (pos >= lb) pos -= lb - la;
      let l = rd(X, pos), r = rd(Y, pos);
      // near the end of the loop the note leans over into the part just before the loop began
      if (lb && pos > lb - XF) { const u = (pos - lb + XF) / XF, q = pos - (lb - la), g = Math.sqrt(1 - u), h = Math.sqrt(u); l = l * g + rd(X, q) * h; r = r * g + rd(Y, q) * h; }
      y0 += a1 * (l - y0); y1 += a1 * (y0 - y1); y2 += a1 * (r - y2); y3 += a1 * (y2 - y3);
      let e = i < fin ? 0.5 - 0.5 * Math.cos(Math.PI * i / fin) : 1; if (v.join) e = Math.sin(Math.PI / 2 * e);
      if (i > end) { const u = (i - end) / rel; e *= v.join2 ? Math.cos(Math.PI / 2 * u) : Math.exp(-4 * u) * Math.min(1, (1 - u) * 8); }
      if (font && i > dAt && font[12]) { const d = Math.min(font[12], (i - dAt) * dK); if (d > 90) break; e *= Math.pow(10, -d / 20); }   // a SoundFont says how fast its notes die away
      L[v.s0 + i] += y1 * e * v.gl; R[v.s0 + i] += y3 * e * v.gr;
      if (v.bend && i < glide) { const u = i / glide; k = Math.pow(2, v.bend * (1 - u) * (1 - u) / 12); } else k = 1;
      pos += base * k;
    }
  }
  // Notes that touch or overlap are one phrase: the old note hands over to the new one instead of stopping first.
  function phrase(V) {
    const open = [];
    for (const v of V) {
      let best = null, bd = 99;
      for (const o of open) { const gap = v.t0 - (o.t0 + o.held), d = Math.abs(v.p - o.p); if (!o.next && o.t0 < v.t0 - 0.06 && gap < 0.14 && gap > -0.45 * Math.max(o.held, 0.2) - 0.02 && d <= 12 && d < bd) { best = o; bd = d; } }
      if (best) { best.next = v; v.prev = best; best.held = Math.max(0.03, v.t0 - best.t0); }
      open.push(v); if (open.length > 24) open.shift();
    }
  }
  function score(sc) {
    const I = RENAMED[sc.inst] || sc.inst, beat = 60 / sc.bpm, dur = sc.bars * sc.beats * beat, n = Math.round((dur + TAIL) * SR), L = new Float32Array(n), R = new Float32Array(n), r = rng(sc.seed || 1), P = Math.PI, sus = ['Strings', 'Choir', 'Low brass', 'Theremin', 'Glass'].includes(I);
    const bk = assets.inst[sc.bank || RECORDED[I]]; if ((sc.bank || RECORDED[I]) && !bk) throw new Error(I + ' has not been loaded');
    const V = [...sc.notes].sort((a, b) => a.t - b.t).map(q => {
      const lag = (r() - 0.5) * 0.05 * sc.loose, vel = Math.max(0.05, Math.min(1, q.v * (1 + (r() - 0.5) * 0.5 * sc.loose))), t0 = Math.max(0, q.t * beat + lag), pan = Math.max(-1, Math.min(1, (q.p - 60) / 30)) * sc.width * (bk ? 0.5 : 1);
      return { p: q.p, vel, t0, held: Math.max(0.03, q.d * beat), gl: Math.cos((pan + 1) * P / 4) * 1.414, gr: Math.sin((pan + 1) * P / 4) * 1.414 };
    });
    if (sus) phrase(V);
    for (const v of V) {
      v.s0 = Math.round(v.t0 * SR); if (v.s0 >= n) continue;
      const swell = Math.min(0.02 + sc.attack * sc.attack * 1.6, v.held * 0.5);
      if (bk) {
        if (I === 'Drum kit') v.z = bk.map.find(z => z[0] === v.p); else if (sc.bank) v.z = bk.map.find(z => v.p >= z[6] && v.p <= z[7]); if (!v.z && I !== 'Drum kit') for (const z of bk.map) if (!v.z || Math.abs(z[0] - v.p) < Math.abs(v.z[0] - v.p)) v.z = z;
        if (!v.z) continue;
        const g = I === 'Drum kit' ? 0.75 * v.vel : 1.9 * Math.pow(v.vel, 1.25) * (I === 'Glass' ? 2 : 1); v.gl *= g; v.gr *= g; v.bend = 0; v.glide = 0; v.from = 0; v.fade = 0.001;
        v.bright = 900 * Math.pow(2, sc.tone * 4.2 + v.vel * 2.6);
        if (sus) {
          // short notes start further into the recording, where the sound is already up
          v.from = v.held < 0.5 || v.prev ? 0.25 : 0; v.fade = v.prev ? Math.min(0.11, v.held * 0.4) : I === 'Glass' ? Math.max(0.03, swell) : swell; v.join = !!v.prev; v.join2 = !!v.next; v.rel = v.next ? Math.min(0.13, v.next.held * 0.5) : Math.max(0.08, sc.release);
          if (v.prev && I !== 'Glass') { v.bend = Math.max(-1.2, Math.min(1.2, (v.prev.p - v.p) * 0.5)); v.glide = 0.075; }
        } else { if (sc.bank) { v.gl *= v.z[8]; v.gr *= v.z[8]; } v.rel = I === 'Drum kit' ? 9 : Math.max(0.06, sc.release); v.fade = 0.001 + (I === 'Drum kit' ? 0 : sc.attack * sc.attack * 0.06) + (sc.bank ? Math.min(v.held * 0.5, v.z[9]) : 0); if (I === 'Drum kit') v.held = 9; }
        playNote(bk, v, L, R);
      } else if (I === 'Choir') choir(v, sc, swell, r, L, R); else if (I === 'Theremin') theremin(v, sc, swell, L, R); else synthBass(v, sc, L, R);
    }
    const bal = { Choir: 1.6, Theremin: 1.2, 'Synth bass': 1.7 }[I] || 1; let top = 0, xl = 0, yl = 0, xr = 0, yr = 0;
    for (let i = 0; i < n; i++) {
      const e = Math.min(1, (n - i) / 4000) * bal; let l = L[i] * e, q = R[i] * e;
      if (!bk) { yl = l - xl + 0.9985 * yl; xl = l; l = yl; yr = q - xr + 0.9985 * yr; xr = q; q = yr; }   // nothing below hearing, which would thump
      L[i] = l; R[i] = q; top = Math.max(top, Math.abs(l), Math.abs(q));
    }
    // a part that is too loud is turned down as a whole. Squashing only its peaks would crackle
    if (top > 0.85) { const g = 0.85 / top; for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; } }
    return { L, R, dur };
  }
  const hold = (v, swell, rel) => { const hs = v.held * SR, as = (v.prev ? 0.1 : swell) * SR, rs = (v.next ? 0.13 : rel) * SR, len = Math.round(hs + rs); return { len, env: i => (i < as ? Math.sin(Math.PI / 2 * i / as) : 1) * (i > hs ? Math.cos(Math.PI / 2 * Math.min(1, (i - hs) / rs)) : 1) }; };
  // ten singers: buzzing vocal folds and a little breath, through the resonances of an open mouth
  function choir(v, sc, swell, r, L, R) {
    const n = L.length, N = 10, { len, env } = hold(v, Math.max(0.12, swell), Math.max(0.2, sc.release)), f = midi(v.p), hi = Math.max(0, Math.min(1, (v.p - 52) / 24)), t = sc.tone, mix = (a, b, u) => a + (b - a) * u;
    const S = Array.from({ length: N }, (_, i) => ({ ph: r(), det: Math.pow(2, ((r() - 0.5) * 26) / 1200), vr: 4.7 + r() * 1.3, vp: r() * TAU, vd: 0.004 + r() * 0.005, w: 0, late: r() * 0.05, pan: ((i + 0.5) / N * 2 - 1) * sc.width, br: 0 }));
    const form = [[mix(340, 780, t), 70, 1], [mix(780, 1240, t), 90, 0.7], [mix(2500, 2850, hi), 130, 0.32], [3300, 180, 0.24], [4200, 260, 0.12]].map(([ff, bw, g], k) => { const R0 = Math.exp(-Math.PI * bw * 1.7 / SR), F = k ? ff : Math.max(ff, f * 1.02); return { b1: 2 * R0 * Math.cos(TAU * F / SR), b2: -R0 * R0, g: g * (1 - R0 * R0) * Math.sin(TAU * F / SR) * 0.9, l1: 0, l2: 0, r1: 0, r2: 0 }; });
    // the mouth favors some notes far more than others; a real choir evens that out, and so does this
    let pw = 0; for (let k = 1; k < 24 && k * f < 6000; k++) { const w = TAU * k * f / SR; let x = 0, y = 0; for (const F of form) { const a = 1 - F.b1 * Math.cos(w) - F.b2 * Math.cos(2 * w), b = F.b1 * Math.sin(w) + F.b2 * Math.sin(2 * w), d = a * a + b * b; x += F.g * a / d; y -= F.g * b / d; } pw += (x * x + y * y) * Math.pow(k, -1.6) * Math.pow(Math.sin(w / 2) * 12, 2); }
    // measured note by note: without this the low voices nearly vanish beside the high ones
    const LV = [-24, -23, -22, -20, -19, -17, -16, -16, -13, -12, -10, -9, -6, -5, -4, -5, -7, -7], lx = Math.max(0, Math.min(16.999, (v.p - 33) / 3)), lb = LV[lx | 0] + (LV[(lx | 0) + 1] - LV[lx | 0]) * (lx % 1);
    const even = 0.75 / Math.sqrt(pw + 1e-6) * Math.pow(10, (-17 - lb) / 20);
    const from = v.prev ? Math.max(-3, Math.min(3, v.prev.p - v.p)) : -0.4, ga = lpc(1400 + 2600 * v.vel); let xl = 0, xr = 0, hl = 0, hr = 0;
    for (let i = 0; i < len && v.s0 + i < n; i++) {
      const T = i / SR, sl = Math.pow(2, from * Math.exp(-T / 0.05) / 12); let l = 0, q = 0;
      for (const s of S) {
        if (!(i & 255)) s.w += (r() - 0.5) * 0.0012 - s.w * 0.05;
        const f1 = f * s.det * sl * (1 + s.w + s.vd * Math.min(1, T * 1.5) * Math.sin(TAU * s.vr * T + s.vp)); s.ph += f1 / SR; if (s.ph >= 1) s.ph -= 1;
        // folds open slowly and snap shut
        const u = s.ph / 0.7, w = (s.ph < 0.7 ? 12 * u * u * (1 - u) * (1 - u) * (0.6 + 0.8 * u) * 1.9 - 0.532 : -0.532) + (r() - 0.5) * 0.16 * (1.2 - v.vel);
        l += w * (0.5 - s.pan * 0.4); q += w * (0.5 + s.pan * 0.4);
      }
      xl += ga * (l - xl); xr += ga * (q - xr); const dl = xl - hl, dr = xr - hr; hl = xl; hr = xr; let ol = 0, or = 0;
      for (const F of form) { const a = dl * 6 + F.b1 * F.l1 + F.b2 * F.l2; F.l2 = F.l1; F.l1 = a; ol += a * F.g; const b = dr * 6 + F.b1 * F.r1 + F.b2 * F.r2; F.r2 = F.r1; F.r1 = b; or += b * F.g; }
      const e = env(i) * v.vel * even; L[v.s0 + i] += ol * e * v.gl; R[v.s0 + i] += or * e * v.gr;
    }
  }
  function theremin(v, sc, swell, L, R) {
    const n = L.length, { len, env } = hold(v, Math.max(0.05, swell), sc.release), f = midi(v.p), from = v.prev ? midi(v.prev.p) : f * 0.97, gs = SR * (0.06 + 0.25 * sc.attack), y = [0, 0]; let ph = v.prev ? v.prev.ph || 0 : 0, off = 0; for (let k = 0; k < 256; k++) off += Math.tanh(1.4 * Math.sin(TAU * k / 256) + 0.55 * sc.tone) / 256; const a1 = lpc(700 + 5000 * sc.tone * v.vel + f);
    for (let i = 0; i < len && v.s0 + i < n; i++) {
      if (i === Math.round(v.held * SR)) v.ph = ph; const k = Math.min(1, i / gs), T = i / SR, vb = Math.min(1, T * 2), ff = from * Math.pow(f / from, k * k * (3 - 2 * k)) * (1 + 0.011 * vb * Math.sin(TAU * 5.4 * T)); ph += TAU * ff / SR;
      // the tube bends the wave more on one side than the other
      const x = Math.sin(ph), w = Math.tanh(1.4 * x + 0.55 * sc.tone) - off; y[0] += a1 * (w - y[0]); y[1] += a1 * (y[0] - y[1]); const o = y[1] * 0.27 * v.vel * env(i) * (1 + 0.12 * vb * Math.sin(TAU * 5.4 * T + 1)); L[v.s0 + i] += o * v.gl; R[v.s0 + i] += o * v.gr;
    }
  }
  function synthBass(v, sc, L, R) {
    const n = L.length, f = midi(v.p), hs = v.held * SR, rs = Math.max(0.03, Math.min(1, sc.release)) * SR, len = hs + rs; let ph = 0, y = 0, z = 0;
    for (let i = 0; i < len && v.s0 + i < n; i++) {
      const T = i / SR, a = lpc(90 + f * 1.5 + 1400 * sc.tone * v.vel * Math.exp(-T * 3)); ph = (ph + f / SR) % 1; const w = 2 * ph - 1; y += a * (w - y); z += a * (y - z);
      const o = (Math.sin(TAU * ph + Math.PI) * 0.4 + z * 0.5) * v.vel * Math.min(1, i / (0.006 * SR)) * (0.65 + 0.35 * Math.exp(-T * 2)) * (i > hs ? Math.exp(-4 * (i - hs) / rs) * Math.min(1, (len - i) / 300) : 1); L[v.s0 + i] += o * v.gl * 0.7; R[v.s0 + i] += o * v.gr * 0.7;
    }
  }

  // ---------- bench: repairs and treatments for one recorded clip ----------
  function biq(type, f, q, dB) {
    const w = TAU * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q); let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
    if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'notch') { b0 = b2 = 1; b1 = -2 * c; }
    else { const A = Math.pow(10, dB / 40); b0 = 1 + al * A; b2 = 1 - al * A; b1 = -2 * c; a0 = 1 + al / A; a2 = 1 - al / A; }
    return x => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } };
  }
  const chain = (chs, ...fs) => { for (const c of chs) for (const f of fs) f(c); };
  function stft(x, N, H, fn) {   // fn(re, im, frame) edits one frame in place; overlap-add puts it back
    const w = hann(N), n = x.length, out = new Float64Array(n + N), re = new Float64Array(N), im = new Float64Array(N), k = H / N / 0.375; let f = 0;
    for (let p = -N + H; p < n; p += H, f++) { for (let j = 0; j < N; j++) { const i = p + j; re[j] = i >= 0 && i < n ? x[i] * w[j] : 0; im[j] = 0; } fft(re, im); fn(re, im, f); fft(re, im, true); for (let j = 0; j < N; j++) { const i = p + j; if (i >= 0) out[i] += re[j] * w[j] * k; } }
    for (let i = 0; i < n; i++) x[i] = out[i];
  }
  // A log-spectral Wiener filter (Ephraim and Malah), with a running guess at whether each patch of the spectrum holds
  // any wanted sound. Where it does not, everything is turned down by the same amount, so no loose specks of noise are left.
  function denoise(chs, amt) {
    const N = 2048, H = 256, B = N / 2 + 1, w = hann(N), re = new Float64Array(N), im = new Float64Array(N);
    const E1 = v => v > 8 ? 0 : v < 1 ? -Math.log(v) - 0.57721566 + v * (0.99999193 + v * (-0.24991055 + v * (0.05519968 + v * (-0.00976004 + v * 0.00107857)))) : Math.exp(-v) / v * (v * (v * (v * (v + 8.5733287401) + 18.059016973) + 8.6347608925) + 0.2677737343) / (v * (v * (v * (v + 9.5733223454) + 25.6329561486) + 21.0996530827) + 3.9584969228);
    for (const x of chs) {
      // the quietest tenth of the frames that are not digital silence stand for the noise
      const fr = [], st = Math.max(H, Math.floor(x.length / 1500));
      for (let p = 0; p + N <= x.length; p += st) { let e = 0; for (let j = 0; j < N; j++) e += x[p + j] * x[p + j]; if (e > 1e-9) fr.push([e, p]); }
      if (!fr.length) continue; fr.sort((a, b) => a[0] - b[0]); const q = fr.slice(0, Math.max(4, Math.floor(fr.length / 10))), raw = new Float64Array(B), noise = new Float64Array(B);
      for (const [, p] of q) { for (let j = 0; j < N; j++) { re[j] = x[p + j] * w[j]; im[j] = 0; } fft(re, im); for (let k = 0; k < B; k++) raw[k] += (re[k] * re[k] + im[k] * im[k]) / q.length; }
      for (let k = 0; k < B; k++) { let s = 0, c = 0; for (let j = Math.max(0, k - 3); j <= Math.min(B - 1, k + 3); j++) { s += raw[j]; c++; } noise[k] = Math.max(raw[k] * 0.6 + s / c * 0.4, 1e-12) * (1 + 0.2 * amt); }
      const floor = Math.pow(10, -(8 + 33 * amt) / 20), prev = new Float64Array(B), zeta = new Float64Array(B), g = new Float64Array(B), cum = new Float64Array(B + 1), avg = (k, r) => { const a = Math.max(0, k - r), b = Math.min(B, k + r + 1); return (cum[b] - cum[a]) / (b - a); };
      stft(x, N, H, (re, im) => {
        let all = 0;
        for (let k = 0; k < B; k++) {
          const gam = Math.min(1e4, (re[k] * re[k] + im[k] * im[k]) / noise[k]), xi = Math.max(0.003, 0.97 * prev[k] + 0.03 * Math.max(0, gam - 1)), v = xi / (1 + xi) * gam;
          g[k] = Math.min(1, xi / (1 + xi) * Math.exp(0.5 * E1(Math.max(1e-6, v)))); prev[k] = g[k] * g[k] * gam; zeta[k] = 0.4 * zeta[k] + 0.6 * xi; cum[k + 1] = cum[k] + zeta[k]; if (k > 4 && k < 370) all += zeta[k] / 365;
        }
        const pr = z => Math.max(0, Math.min(1, Math.log(z / 0.04) / Math.log(8))), here = pr(all * 2);
        for (let k = 0; k < B; k++) { const p = pr(avg(k, 1)) * pr(avg(k, 12)) * (0.15 + 0.85 * here); const t = Math.pow(Math.max(g[k], 1e-4), p) * Math.pow(floor, 1 - p), y = Math.max(floor, t); re[k] *= y; im[k] *= y; if (k && k < N / 2) { re[N - k] *= y; im[N - k] *= y; } }
      });
    }
  }
  function pvoc(chs, f) {   // time-stretch by f, keeping pitch; both channels turn by the same angle so the stereo picture holds
    const N = 4096, H = 1024, n = chs[0].length, m = Math.max(N, Math.round(n * f)), w = hann(N), Bn = N / 2 + 1, out = chs.map(() => new Float32Array(m + N)), last = new Float64Array(Bn), syn = new Float64Array(Bn), ph = new Float64Array(Bn), mag = new Float64Array(Bn), rot = new Float64Array(Bn);
    const Z = chs.map(() => [new Float64Array(N), new Float64Array(N)]), pr = new Float64Array(N), pi = new Float64Array(N), at = (x, i) => i >= 0 && i < n ? x[i] : 0;
    const frame = (p, re, im, c) => { for (let j = 0; j < N; j++) { re[j] = (c < 0 ? chs.reduce((s, x) => s + at(x, p + j), 0) / chs.length : at(chs[c], p + j)) * w[j]; im[j] = 0; } fft(re, im); };
    for (let k = 0, o = 0; o < m; k++, o += H) {
      const p = Math.round((o - 0) / f) - N / 2;
      frame(p, pr, pi, -1); for (let b = 0; b < Bn; b++) { mag[b] = pr[b] * pr[b] + pi[b] * pi[b]; ph[b] = Math.atan2(pi[b], pr[b]); }
      if (!k) for (let b = 0; b < Bn; b++) syn[b] = ph[b];
      else { frame(p - H, pr, pi, -1); for (let b = 0; b < Bn; b++) { const om = TAU * b * H / N; let d = ph[b] - Math.atan2(pi[b], pr[b]) - om; d -= TAU * Math.round(d / TAU); syn[b] = last[b] + om + d; } }
      // bins around each peak keep the peak's turn, which keeps attacks and voices together
      let pk = 0; const peaks = []; for (let b = 2; b < Bn - 2; b++) if (mag[b] > mag[b - 1] && mag[b] > mag[b - 2] && mag[b] >= mag[b + 1] && mag[b] >= mag[b + 2]) peaks.push(b);
      if (peaks.length) for (let b = 0; b < Bn; b++) { while (pk < peaks.length - 1 && Math.abs(peaks[pk + 1] - b) < Math.abs(peaks[pk] - b)) pk++; const q = peaks[pk]; rot[b] = syn[q] - ph[q]; } else for (let b = 0; b < Bn; b++) rot[b] = syn[b] - ph[b];
      for (let b = 0; b < Bn; b++) last[b] = ph[b] + rot[b];
      chs.forEach((x, c) => {
        const [re, im] = Z[c]; frame(p, re, im, c);
        for (let b = 0; b < Bn; b++) { const cs = Math.cos(rot[b]), sn = Math.sin(rot[b]), a = re[b] * cs - im[b] * sn, d = re[b] * sn + im[b] * cs; re[b] = a; im[b] = b && b < N / 2 ? d : 0; if (b && b < N / 2) { re[N - b] = a; im[N - b] = -d; } }
        fft(re, im, true); const y = out[c]; for (let j = 0; j < N; j++) { const i = o - N / 2 + j; if (i >= 0 && i < m) y[i] += re[j] * w[j] / 1.5; }
      });
    }
    return out.map(y => y.slice(0, m));
  }
  const warp = (x, ratio) => { const m = Math.floor(x.length / ratio), y = new Float32Array(m), g = i => x[i < 0 ? 0 : i >= x.length ? x.length - 1 : i]; for (let i = 0; i < m; i++) { const p = i * ratio, k = Math.floor(p), t = p - k, a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2); y[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); } return y; };
  function bench(op, v, chs) {
    note(op);
    if (op === 'reverse') chs.forEach(c => c.reverse());
    else if (op === 'normalise') { let p = 1e-9; for (const c of chs) for (let i = 0; i < c.length; i++) p = Math.max(p, Math.abs(c[i])); const g = 0.891 / p; for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= g; }
    else if (op === 'noise') denoise(chs, v);
    else if (op === 'hum') {
      // the filters need a moment to lock on, so they first hear one second of whole hum cycles from the start of the clip
      const lead = Math.min(Math.round(SR), Math.floor(chs[0].length / (SR / v)) * SR / v | 0), ex = chs.map(c => { const o = new Float32Array(lead + c.length); o.set(c.subarray(0, lead)); o.set(c, lead); return o; });
      for (let k = 1; k <= 8; k++) chain(ex, biq('notch', v * k, 25)); chs = ex.map(c => c.slice(lead));
    }
    else if (op === 'stretch') chs = pvoc(chs, v);
    else if (op === 'pitch') { const s = Math.pow(2, v / 12); chs = pvoc(chs, s).map(c => warp(c, s)); }
    else if (op === 'speed') { if (v > 1) chain(chs, biq('lp', 20000 / v, 0.707)); chs = chs.map(c => warp(c, v)); }
    else if (op === 'phone') { chain(chs, biq('hp', 380, 0.8), biq('hp', 380, 0.8), biq('lp', 3200, 0.8), biq('lp', 3200, 0.8), biq('bell', 1700, 1.2, 6)); for (const c of chs) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * 3) * 0.5; }
    else if (op === 'wall') chain(chs, biq('lp', 420, 0.6), biq('lp', 700, 0.7), biq('bell', 140, 1.2, 5));
    else if (op === 'radio') { chain(chs, biq('hp', 180, 0.8), biq('lp', 4500, 0.9), biq('bell', 900, 1, 5)); for (const c of chs) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * 2 + 0.15) * 0.6 - 0.089; }
    return chs;
  }

  function job(m) {
    if (m.job === 'score') return score(m.score);
    const c = bench(m.op, m.v, m.chans); return { L: c[0], R: c[1] || null };
  }
  function serve() {
    note = t => self.postMessage({ progress: t });
    self.onmessage = e => {
      const m = e.data;
      if (m.type === 'asset') return setAsset(m);
      if (m.type === 'job') { let o; try { o = job(m); } catch (err) { o = { error: String(err && err.stack || err) }; } o.job = m.id; return self.postMessage(o, [o.L, o.R].filter(Boolean).map(v => v.buffer)); }
      try { const o = render(m.patch, m.stems); o.id = m.id; self.postMessage(o, Object.values(o).filter(v => v && v.buffer).map(v => v.buffer)); }
      catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err) }); }
    };
  }

  return { spectro, SR, ENGINES, SIGIL, PAINT, COMMON, mapU, SPACE, MASTER, WEAR, render, setAsset, serve, job, INST, RECORDED, RENAMED, DRUMS, SCORE, SCALES };
}
if (typeof module !== 'undefined') module.exports = PHANTASCOPE_DSP;
