// Listening. The same ear is used for a finished song, read in advance, and for a microphone, read as it happens,
// so a look dances the same way to both. This whole function also runs inside a worker.
function LUMI_SOUND() {
  const NB = 48, SIZE = 2048, FPS = 60;
  const tw = [], hann = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / SIZE)), rev = new Uint16Array(SIZE);
  for (let i = 0; i < SIZE; i++) { let r = 0; for (let b = 1, k = SIZE >> 1; b < SIZE; b <<= 1, k >>= 1) if (i & b) r |= k; rev[i] = r; }
  for (let i = 0; i < SIZE / 2; i++) tw.push([Math.cos(-2 * Math.PI * i / SIZE), Math.sin(-2 * Math.PI * i / SIZE)]);
  const re = new Float32Array(SIZE), im = new Float32Array(SIZE);
  function spectrum(x) {
    for (let i = 0; i < SIZE; i++) { re[rev[i]] = x[i] * hann[i]; im[i] = 0; }
    for (let n = 2; n <= SIZE; n <<= 1) for (let s = 0, h = n >> 1, st = SIZE / n; s < SIZE; s += n) for (let k = 0; k < h; k++) {
      const [c, d] = tw[k * st], a = s + k, b = a + h, xr = re[b] * c - im[b] * d, xi = re[b] * d + im[b] * c; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
  // one moment of sound in, what a dancer would notice out
  function ear(rate) {
    const hz = Array.from({ length: NB + 1 }, (_, k) => 35 * Math.pow(14000 / 35, k / NB)), bin = hz.map(f => f * SIZE / rate), top = new Float32Array(NB).fill(0.3), was = new Float32Array(NB), slow = [0, 0, 0], last = [9, 9, 9], env = [0, 0, 0], n = [0, 0, 0], peaks = { bass: 0.2, mid: 0.2, high: 0.2, level: 0.2 }, low = { bass: 0, mid: 0, high: 0, level: 0 }; let all = 0.3;
    const parts = [[0, k => k < 11], [1, k => k > 26 && k < 40], [2, k => k >= 40]], hold = [0.16, 0.14, 0.09], fall = [0.16, 0.14, 0.08];
    const f = { bands: new Float32Array(NB), n, kick: 0, snare: 0, hat: 0, bass: 0, mid: 0, high: 0, level: 0, pitch: 0, onset: 0 };
    f.push = (x, dt) => {
      spectrum(x); const raw = new Float32Array(NB), keep = Math.exp(-dt / 9); let loud = 0;
      for (let k = 0; k < NB; k++) { let a = bin[k], b = Math.max(bin[k + 1], a + 1), s = 0; for (let i = Math.floor(a); i < b; i++) { const w = Math.min(i + 1, b) - Math.max(i, a), m = Math.hypot(re[i], im[i]) * 4 / SIZE; s += w * m * m; } raw[k] = Math.log10(1 + 300 * Math.sqrt(s) * Math.pow(hz[k] / 200, 0.35)); loud += raw[k] / NB; }
      const mx = Math.max(...raw); all = Math.max(mx, all * keep, 0.12); const flux = [0, 0, 0]; let tot = 0, cen = 0;
      for (let k = 0; k < NB; k++) {
        top[k] = Math.max(raw[k], top[k] * keep, 0.35 * all); const v = Math.min(1, Math.max(0, raw[k] / top[k] - 0.12) / 0.88); f.bands[k] = Math.max(v, f.bands[k] * Math.exp(-dt / 0.11)); const d = Math.max(0, raw[k] - was[k]); was[k] = raw[k]; for (const [j, on] of parts) if (on(k)) flux[j] += d / all; tot += raw[k] ** 2; cen += k * raw[k] ** 2;
      }
      f.onset = 0; flux.forEach((v, j) => { v /= [11, 13, 8][j]; last[j] += dt; const hit = v > slow[j] * 1.9 + 0.045 && last[j] > hold[j]; slow[j] += (v - slow[j]) * Math.min(1, dt / 0.45); env[j] = hit ? 1 : env[j] * Math.exp(-dt / fall[j]); if (hit) { last[j] = 0; n[j]++; } f.onset += v * [1.4, 1, 0.5][j]; });
      [f.kick, f.snare, f.hat] = env; const mean = (a, b) => { let s = 0; for (let k = a; k < b; k++) s += raw[k]; return s / (b - a); }, ease = (k, v) => { peaks[k] = Math.max(v, peaks[k] * keep, 0.1); low[k] = v < low[k] ? low[k] + (v - low[k]) * Math.min(1, dt * 4) : low[k] + (v - low[k]) * dt / 6; const g = Math.min(0.75 * low[k], 0.7 * peaks[k]), t = Math.max(0, (v - g) / (peaks[k] - g)); f[k] += (t - f[k]) * Math.min(1, dt / (t > f[k] ? 0.02 : 0.13)); };
      ease('bass', mean(0, 13)); ease('mid', mean(13, 33)); ease('high', mean(33, NB)); ease('level', loud); if (tot > 1e-4) f.pitch += (cen / tot / NB - f.pitch) * Math.min(1, dt / 0.15); return f;
    };
    return f;
  }
  // the gap between beats that explains the most onsets, leaning gently towards 120
  function tempo(O) {
    const m = O.reduce((a, v) => a + v, 0) / O.length, x = O.map(v => v - m), ac = l => { let s = 0; for (let i = l; i < x.length; i++) s += x[i] * x[i - l]; return s / (x.length - l); }; let best = -1, lag = 30; const A = {};
    for (let l = 18; l <= 56; l++) { A[l] = ac(l) + 0.5 * ac(2 * l) + 0.25 * ac(4 * l); const w = A[l] * Math.exp(-0.5 * (Math.log2(FPS * 60 / l / 120) / 0.5) ** 2); if (w > best) { best = w; lag = l; } }
    let b4 = -1e9, fine = lag; for (let d = -10; d <= 10; d++) { const v = ac(4 * lag + d); if (v > b4) { b4 = v; fine = lag + d / 4; } } return fine;   // four beats at once measure the gap four times as finely
  }
  // the best chain of beats through the onsets, after Ellis
  function chain(O, lag) {
    const n = O.length, C = new Float32Array(n), from = new Int32Array(n).fill(-1), sd = Math.sqrt(O.reduce((a, v) => a + v * v, 0) / n) || 1;
    for (let i = 0; i < n; i++) { let b = 0, w = -1; for (let j = Math.max(0, Math.round(i - 2 * lag)); j <= i - lag / 2; j++) { const v = C[j] - 90 * Math.log((i - j) / lag) ** 2; if (v > b) { b = v; w = j; } } C[i] = O[i] / sd + b; from[i] = w; }
    let e = n - 1; for (let i = Math.max(0, Math.round(n - lag)); i < n; i++) if (C[i] > C[e]) e = i; const B = []; for (let i = e; i >= 0; i = from[i]) B.push(i); B.reverse(); while (B.length > 1 && B[0] - lag > 0) B.unshift(Math.round(B[0] - lag)); return B;
  }
  function analyse(x, rate) {
    // quiet recordings are brought up first, so that every song is heard on the same terms
    { let top = 0; for (let i = 0; i + rate <= x.length; i += rate >> 1) { let s = 0; for (let j = i; j < i + rate; j += 4) s += x[j] * x[j]; top = Math.max(top, s * 4 / rate); } const g = top > 1e-9 ? 0.25 / Math.sqrt(top) : 1; if (Math.abs(g - 1) > 0.05) x = x.map(v => v * g); }
    const n = Math.max(2, Math.ceil(x.length / rate * FPS)), e = ear(rate), T = { fps: FPS, n, nb: NB, dur: x.length / rate, bands: new Uint8Array(n * NB), hits: new Uint16Array(n * 3) }, keys = ['kick', 'snare', 'hat', 'bass', 'mid', 'high', 'level', 'pitch'], w = new Float32Array(SIZE); for (const k of keys) T[k] = new Float32Array(n); const O = new Float32Array(n);
    for (let i = 0; i < n; i++) { const c = Math.round(i * rate / FPS) - SIZE / 2 - 256; for (let j = 0; j < SIZE; j++) w[j] = x[c + j] || 0; const f = e.push(w, 1 / FPS); for (const k of keys) T[k][i] = f[k]; for (let k = 0; k < NB; k++) T.bands[i * NB + k] = f.bands[k] * 255; T.hits.set(f.n, i * 3); O[i] = f.onset; }
    const lag = tempo(O), B = chain(O, lag); T.bpm = Math.round(FPS * 60 / lag * 10) / 10; let best = 0, down = 0; for (let o = 0; o < 4; o++) { let s = 0, k = 0; for (let i = o; i < B.length; i += 4) { s += T.bass[Math.min(n - 1, B[i] + 3)] + 0.6 * O[B[i]]; k++; } if (s / k > best) { best = s / k; down = o; } } T.beats = Float32Array.from(B, i => i / FPS); T.down = down;
    // where the music changes: four bars before against four bars after
    const bars = []; for (let i = down; i + 4 < B.length; i += 4) { const v = new Float32Array(14); let c = 0; for (let j = B[i]; j < B[i + 4]; j++, c++) { for (let k = 0; k < NB; k++) v[k >> 2] += T.bands[j * NB + k] / 1020; v[12] += T.level[j] * 2; v[13] += T.kick[j] * 3; } bars.push({ t: B[i] / FPS, v: v.map(q => q / c) }); }
    const avg = (a, b) => { const o = new Float32Array(14); a = Math.max(0, a); b = Math.min(bars.length, b); for (let i = a; i < b; i++) for (let k = 0; k < 14; k++) o[k] += bars[i].v[k] / (b - a); return o; }, nov = bars.map((_, i) => i < 2 || i > bars.length - 2 ? 0 : Math.sqrt(avg(i - 4, i).reduce((s, v, k) => s + (v - avg(i, i + 4)[k]) ** 2, 0))), mean = nov.reduce((a, b) => a + b, 0) / (nov.length || 1), cut = [0];
    for (const i of nov.map((_, i) => i).sort((a, b) => nov[b] - nov[a])) if (nov[i] > mean * 1.25 && cut.every(c => Math.abs(c - i) >= 4)) cut.push(i); cut.sort((a, b) => a - b); T.parts = cut.map((c, i) => { const a = avg(c, cut[i + 1] ?? bars.length); return { t: i ? bars[c].t : 0, power: a[12] / 2 + a[13] / 3 }; });
    return T;
  }
  // a short tune to try things with: everything in it is a sum of sines, saws and noise
  function tune(rate) {
    const bpm = 118, b = 60 / bpm, bars = 36, n = Math.ceil((bars * 4 * b + 2) * rate), L = new Float32Array(n), R = new Float32Array(n), hz = m => 440 * Math.pow(2, (m - 69) / 12); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
    const add = (t, d, fn, g, pan) => { const a = Math.round(t * rate), m = Math.min(n - a, Math.round(d * rate)), l = g * Math.cos((pan + 1) * Math.PI / 4), r = g * Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < m; i++) { const v = fn(i / rate, i); L[a + i] += v * l; R[a + i] += v * r; } };
    const kick = t => { let p = 0; add(t, 0.38, s => { p += 2 * Math.PI * (46 + 130 * Math.exp(-s * 32)) / rate; return Math.sin(p) * Math.exp(-s * 9); }, 0.95, 0); }, clap = t => { let q = 0; add(t, 0.22, s => { const w = rnd(); q += (w - q) * 0.45; return (w - q) * Math.exp(-s * 19) + 0.4 * Math.sin(2 * Math.PI * 190 * s) * Math.exp(-s * 30); }, 0.42, 0.05); }, hat = (t, g) => { let q = 0; add(t, 0.06, s => { const w = rnd(), v = w - q; q = w; return v * Math.exp(-s * 70); }, g, 0.25); };
    const saw = (f, t, d, g, pan, cut) => { let p = 0, y = 0, z = 0, k = 0, j = 0; const w = f / rate; add(t, d, s => { if (!(j++ & 63)) k = Math.min(0.9, cut(s) * 6.28 / rate); p += w; if (p > 1) p--; y += (2 * p - 1 - y) * k; z += (y - z) * k; return z * Math.min(1, s * 200) * Math.min(1, (d - s) * 40); }, g, pan); }, bells = {}, ring = m => bells[m] || (bells[m] = Float32Array.from({ length: Math.round(1.3 * rate) }, (_, i) => { const s = i / rate; return (Math.sin(2 * Math.PI * hz(m) * s) + 0.4 * Math.sin(2 * Math.PI * hz(m) * 2.76 * s) * Math.exp(-s * 7)) * Math.exp(-s * 3.6) * Math.min(1, s * 400); })), bell = (m, t, g, pan) => { const w = ring(m); add(t, 1.3, (s, i) => w[i] || 0, g, pan); };
    const CH = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 69]], LEAD = [76, 0, 72, 74, 76, 0, 79, 0, 77, 76, 0, 72, 71, 0, 74, 0];
    for (let k = 0; k < bars; k++) {
      const t = k * 4 * b, c = CH[k % 4], part = k < 4 ? 0 : k < 12 ? 1 : k < 20 ? 2 : k < 24 ? 3 : k < 34 ? 4 : 5; for (const m of c) for (const e of [-0.06, 0.06]) saw(hz(m + e), t, 4 * b, part === 2 || part === 4 ? 0.05 : 0.07, e * 9, s => 500 + (part === 1 ? 1600 * (k - 4) / 8 : part === 3 ? 300 : 900) + 300 * Math.sin(s));
      if (part !== 5) for (let i = 0; i < 16; i++) if (part || i % 2 === 0) bell(c[(i * 3) % 4] + 12 * (1 + (i % 3 === 2)), t + i * b / 4, part === 3 ? 0.05 : 0.07, Math.sin(i * 2.4) * 0.7);
      if (part === 2 || part === 4) { for (let i = 0; i < 4; i++) kick(t + i * b); clap(t + b); clap(t + 3 * b); } else if (part === 1 && k > 7) kick(t), kick(t + 2 * b); if (part === 1 && k === 11) for (let i = 0; i < 16; i++) { let q = 0; add(t + i * b / 4, 0.1, s => { const w = rnd(); q += (w - q) * 0.5; return (w - q) * Math.exp(-s * 30); }, 0.05 + i * 0.02, 0); }
      if (part === 1 || part === 2 || part === 4) for (let i = 0; i < 8; i++) hat(t + i * b / 2, i % 2 ? 0.16 : 0.07); if (part === 2 || part === 4) for (const i of [0, 3, 6, 8, 11, 14]) saw(hz(c[0] - 24 + (i === 14 ? 7 : 0)), t + i * b / 4, b * 0.6, 0.34, 0, s => 160 + 1100 * Math.exp(-s * 9)); if (part === 4) for (let i = 0; i < 8; i++) { const m = LEAD[(k % 2) * 8 + i]; if (m) saw(hz(m), t + i * b / 2, b * 0.45, 0.1, -0.2, s => 900 + 2500 * Math.exp(-s * 5)); }
    }
    let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(L[i]), Math.abs(R[i])); for (let i = 0; i < n; i++) { L[i] = Math.tanh(1.3 * L[i] / mx) * 0.9; R[i] = Math.tanh(1.3 * R[i] / mx) * 0.9; } return [L, R];
  }
  return { NB, SIZE, FPS, ear, analyse, tempo, tune };
}
if (typeof module !== 'undefined') module.exports = LUMI_SOUND;
