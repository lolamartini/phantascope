// Turns looks into light: colour schemes, the stack of layers, changes between looks, the flash limit, and the wire formats of LED controllers.
const LUMI = (() => {
  const { min, max, abs, floor, round, sin, cos, atan2, hypot, PI, pow, exp } = Math, cl = v => v < 0 ? 0 : v > 1 ? 1 : v, fr = v => v - floor(v), PAT = Object.fromEntries(LUMI_PATTERNS.map(p => [p.id, p])), clone = o => JSON.parse(JSON.stringify(o));
  // ---------- colour ----------
  const SCHEMES = {
    Shallows: ['#1b3a8c', '#5b7bf0', '#5fd0c0', '#fff1cf'], Dusk: ['#3b1d78', '#8a5cf0', '#ff7a5e', '#ffe9c2'], Ember: ['#3a0500', '#d62b06', '#ff9a1f', '#fff3c4'], Lagoon: ['#003a5c', '#00a3a8', '#7be495', '#fdf6b0'], Orchid: ['#4a0a5e', '#d6338a', '#ffb03a'], Aurora: ['#0b2a6b', '#12c98a', '#a6ff6b', '#b45cff'], Sherbet: ['#ff5f7e', '#ffb35c', '#fff07a', '#7be0c3', '#7aa8ff'], Neon: ['#ff1f8f', '#7a2bff', '#00d5ff'], Forest: ['#0c3b1e', '#3f9b2f', '#d6d43a', '#ff8a2a'], Ice: ['#0a1a5c', '#2f7bff', '#9fe8ff', '#ffffff'], Rainbow: ['#ff2020', '#ffb000', '#3ddc3d', '#00b8ff', '#7a3cff', '#ff2fa0'], Candy: ['#ff4fa3', '#ffd1ec', '#6fd3ff', '#ff4fa3'], Copper: ['#2b0d05', '#a8431a', '#ff9e5e', '#ffe2c8'], Blood: ['#1a0004', '#8f0010', '#ff2a1a', '#ffb08a'], Toxic: ['#10240a', '#4fae00', '#d4ff2a'], Deep: ['#050a3a', '#3a1cbf', '#c23cff', '#ff9ad5'], Candle: ['#ff8a2a', '#ffc070'], White: ['#8fa8ff', '#ffffff', '#ffd9a0']
  };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), toLin = v => pow(v / 255, 2.2), toS = v => 255 * pow(cl(v), 1 / 2.2);
  const lab = c => { const [r, g, b] = c.map(toLin), l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b); return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; }, unlab = ([L, a, b]) => { const l = (L + 0.3963 * a + 0.2158 * b) ** 3, m = (L - 0.1056 * a - 0.0639 * b) ** 3, s = (L - 0.0895 * a - 1.2915 * b) ** 3; return [4.0767 * l - 3.3077 * m + 0.231 * s, -1.2685 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s].map(toS); };
  const stopsOf = l => typeof l[0] === 'string' ? l.map((c, i) => [l.length > 1 ? i / (l.length - 1) : 0, c]) : l, luts = new Map();
  function lut(stops) { const key = JSON.stringify(stops); if (luts.has(key)) return luts.get(key); if (luts.size > 80) luts.clear(); const S = stopsOf(stops).slice().sort((a, b) => a[0] - b[0]).map(([p, c]) => [p, lab(hex(c))]), o = new Float32Array(256 * 3); for (let i = 0; i < 256; i++) { const u = i / 255; let k = 0; while (k < S.length - 2 && u > S[k + 1][0]) k++; const a = S[k], b = S[k + 1] || a, t = b[0] > a[0] ? cl((u - a[0]) / (b[0] - a[0])) : 0; o.set(unlab(a[1].map((v, j) => v + (b[1][j] - v) * t)), i * 3); } luts.set(key, o); return o; }
  // ---------- layers ----------
  const SOURCES = { kick: 'Thumps', snare: 'Claps', hat: 'Ticks', bass: 'Bass', mid: 'Middle', high: 'Treble', level: 'Loudness', pulse: 'The beat', bar: 'Rising each bar', pitch: 'How bright it sounds', slow: 'Slow drift' };
  const BLENDS = ['Add', 'Lighten', 'Cover', 'Mask'], MIRRORS = ['None', 'Left and right', 'Top and bottom', 'Four ways', 'Kaleidoscope', 'Snowflake'];
  const SHARED = [{ k: 'op', label: 'Brightness', min: 0, max: 1.5, def: 1, step: 0.01 }, { k: 'trail', label: 'Trails', min: 0, max: 0.98, def: 0, step: 0.01 }, { k: 'shift', label: 'Colour shift', min: 0, max: 1, def: 0, step: 0.01 }, { k: 'drift', label: 'Colour drift', min: -1, max: 1, def: 0, step: 0.01 }, { k: 'blend', label: 'Mix with below', opts: BLENDS, def: 'Add' }, { k: 'mirror', label: 'Mirror', opts: MIRRORS, def: 'None' }];
  const FX = [{ k: 'bright', label: 'Brightness', min: 0, max: 1.5, def: 1, step: 0.01 }, { k: 'sat', label: 'Colour strength', min: 0, max: 2, def: 1, step: 0.01 }, { k: 'contrast', label: 'Contrast', min: 0.5, max: 2.5, def: 1, step: 0.01 }, { k: 'flash', label: 'White flash', min: 0, max: 1, def: 0, step: 0.01 }, { k: 'on', label: 'Flash with', opts: ['Thumps', 'Claps', 'The beat'], def: 'Claps' }];
  let uid = Date.now() % 1e9; const id = () => 'x' + (uid++).toString(36);
  const specs = type => [...PAT[type].params, ...SHARED];
  const layer = (type, p = {}, mod) => { const d = {}; for (const s of specs(type)) d[s.k] = s.def ?? (s.opts ? s.opts[0] : null); return { id: id(), type, on: true, pal: null, p: Object.assign(d, p), mod: clone(mod || PAT[type].dance || {}) }; };
  const look = (name, pal, layers, fx) => ({ id: id(), name, pal, layers, fx: Object.assign(Object.fromEntries(FX.map(s => [s.k, s.def])), fx) });
  const starters = () => [
    look('Reef', 'Shallows', [layer('plasma', { op: 0.3, cut: 0.6, shift: 0.1 }), layer('bars', { from: 'Middle', tint: 'Position', count: 16 })]),
    look('Dusk bloom', 'Dusk', [layer('rose', { n: 6, trail: 0.7, drift: 0.08 }), layer('ripples', { op: 0.6 })]),
    look('Campfire', 'Ember', [layer('fire'), layer('confetti', { op: 0.7, amount: 0.05 }, { amount: { src: 'hat', amt: 0.4 } })]),
    look('Warehouse', 'Neon', [layer('tunnel', { arms: 8 }), layer('wipe', { op: 0.5, way: 'Diagonal' })], { flash: 0.25, contrast: 1.3 }),
    look('Sand plate', 'Copper', [layer('chladni', { trail: 0.75 })]),
    look('Jellyfish', 'Deep', [layer('pulse', { ring: 0.8, soft: 0.6 }), layer('seeds', { op: 0.8, count: 90, trail: 0.5 })]),
    look('Snow globe', 'Ice', [layer('stars', { speed: 0.4 }), layer('burst', { rays: 12, mirror: 'Snowflake', op: 0.8 })]),
    look('Northern sky', 'Aurora', [layer('aurora'), layer('confetti', { op: 0.6, dotsize: 0.4 })]),
    look('Roller disco', 'Sherbet', [layer('floor', { tiles: 4 }), layer('chase', { op: 0.7, count: 4 })]),
    look('Storm', 'Ice', [layer('rain', { op: 0.6, tail: 3 }), layer('bolt')]),
    look('Festival', 'Rainbow', [layer('works'), layer('wash', { op: 0.35, bright: 0.2, way: 'Up' })]),
    look('Rose window', 'Orchid', [layer('glass', { mirror: 'Kaleidoscope', count: 8 }), layer('spiral', { blend: 'Mask', op: 1, fat: 0.7 })]),
    look('Pen and light', 'Candy', [layer('liss', { trail: 0.8, drift: 0.1 })]),
    look('Colony', 'Toxic', [layer('life')]),
    look('Lava', 'Blood', [layer('lava'), layer('scope', { op: 0.5, pal: null, thick: 0.6 })]),
    look('Woven water', 'Lagoon', [layer('maker', { shape: 'Weave', cross: 'Clouds', count: 2, count2: 1.5, join: 'Only where both', place: 'Bottom to top' })]),
    look('Petal engine', 'Neon', [layer('maker', { shape: 'Petals', cross: 'Rings', count: 5, count2: 2.5, join: 'Where they differ', turn: 0.25, sharp: 0.5 })]),
    look('Interference', 'Deep', [layer('own')]),
    look('Candlelight', 'Candle', [layer('pulse', { size: 0.9, soft: 1 }, { size: { src: 'level', amt: 0.3 } })], { bright: 0.8 })
  ];
  // ---------- the lights ----------
  const FIX = { shape: 'Grid', w: 16, h: 16, n: 60 };
  function geometry(F) {
    const ring = F.shape === 'Ring', line = F.shape === 'Strip', W = ring || line ? F.n : F.w, H = ring || line ? 1 : F.h, N = W * H, X = new Float32Array(N), Y = new Float32Array(N), m = min(W, H), ax = ring ? 1 : line ? 3 : W / m, ay = ring || line ? 1 : H / m;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (ring) { const a = x / W * 2 * PI; X[i] = sin(a) * 0.9; Y[i] = -cos(a) * 0.9; } else { X[i] = ((x + 0.5) / W * 2 - 1) * ax; Y[i] = H > 1 ? ((y + 0.5) / H * 2 - 1) * ay : 0; }
    const G = { W, H, N, X, Y, ax, ay, ring, line, maps: {} };
    // which light to copy, so that a pattern folds over on itself
    G.fold = kind => G.maps[kind] || (G.maps[kind] = Int32Array.from({ length: N }, (_, i) => { let x = i % W, y = floor(i / W); if (kind === 'Left and right' || kind === 'Four ways') x = min(x, W - 1 - x); if (kind === 'Top and bottom' || kind === 'Four ways') y = min(y, H - 1 - y); if (kind === 'Kaleidoscope' || kind === 'Snowflake') { if (H < 2) { const k = floor(W / (kind === 'Snowflake' ? 6 : 4)) || 1, q = x % (2 * k); x = q < k ? q : 2 * k - 1 - q; } else { const u = X[i], v = Y[i], s = kind === 'Snowflake' ? PI / 6 : PI / 4, r = hypot(u, v); let a = ((atan2(v, u) % (2 * s)) + 2 * s) % (2 * s); if (a > s) a = 2 * s - a; x = min(W - 1, max(0, floor((cos(a) * r / ax + 1) / 2 * W))); y = min(H - 1, max(0, floor((sin(a) * r / ay + 1) / 2 * H))); } } return min(H - 1, y) * W + min(W - 1, x); }));
    return G;
  }
  // one player of one look: it remembers trails, sparks and so on, so every place that shows a look has its own
  function player(G) {
    const N = G.N, mem = new Map(), pos = new Float32Array(N), br = new Float32Array(N), raw = new Float32Array(N * 3); let hasRaw = false, clock = 0;
    const scale = max(1, pow(min(G.W, max(G.H, 1)) / 16, 0.7)), toX = u => (u / G.ax + 1) / 2 * G.W - 0.5, toY = v => (v / G.ay + 1) / 2 * G.H - 0.5;
    const c = { W: G.W, H: G.H, N, X: G.X, Y: G.Y, ax: G.ax, ay: G.ay, put(i, p, b) { if (b > br[i]) { br[i] = b; pos[i] = p; raw[i * 3] = -1; } }, rgb(i, r, g, b, a) { if (a > br[i]) { br[i] = a; raw[i * 3] = r; raw[i * 3 + 1] = g; raw[i * 3 + 2] = b; hasRaw = true; } },
      dot(x, y, r, p, b) { if (G.H === 1) { const at = G.ring ? fr(atan2(x, -y) / 2 / PI + 1) * G.W : toX(x), R = max(0.7, r * scale); for (let i = floor(at - R); i <= at + R; i++) { const k = G.ring ? (i + G.W) % G.W : i; if (k >= 0 && k < G.W) c.put(k, p, b * cl(1.2 - abs(i - at) / R)); } return; } const px = toX(x), py = toY(y), R = max(0.55, r * scale * 0.75), e = R + 0.6; for (let j = max(0, Math.ceil(py - e)); j <= py + e && j < G.H; j++) for (let i = max(0, Math.ceil(px - e)); i <= px + e && i < G.W; i++) { const v = cl(R + 0.6 - hypot(i - px, j - py)); if (v > 0) c.put(j * G.W + i, p, b * v); } } };
    function moved(L, f) { const S = specs(L.type), o = {}, live = L.live || (Object.defineProperty(L, 'live', { value: {}, writable: true, enumerable: false }), L.live); for (const s of S) { let v = L.p[s.k] ?? s.def; const m = L.mod[s.k]; if (m && s.max != null) { v = min(s.max, max(s.min, v + m.amt * (s.max - s.min) * (m.src === 'slow' ? 0.5 + 0.5 * sin(clock * 0.5) : f[m.src] || 0))); live[s.k] = v; } o[s.k] = v; } return o; }
    function draw(look, f, dt, pals, out) {
      out.fill(0); clock += dt; const base = pals(look.pal); for (const k of mem.keys()) if (!look.layers.some(l => l.id === k)) mem.delete(k); let first = true;
      for (const L of look.layers) {
        if (!L.on) continue; let M = mem.get(L.id); if (!M || M.type !== L.type) mem.set(L.id, M = { type: L.type, S: {}, T: 0, hue: 0, old: new Float32Array(N * 3), seed: [...L.id].reduce((a, q) => a * 31 + q.charCodeAt(0) | 0, 7) >>> 0 }); const p = moved(L, f), sp = p.speed == null ? 1 : p.speed;
        M.T += dt * sp; M.hue += dt * p.drift * 0.5; pos.fill(0); br.fill(0); raw.fill(-1); hasRaw = false; Object.assign(c, { T: M.T, dT: dt * sp, dt, f, p, S: M.S, rnd: () => { M.seed = (M.seed + 0x6D2B79F5) >>> 0; let t = M.seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; } });
        PAT[L.type].draw(c); const lu = L.pal ? pals(L.pal) : base, map = p.mirror === 'None' ? null : G.fold(p.mirror), keep = p.trail ? pow(p.trail, dt * 30) : 0, old = M.old, hue = p.shift + M.hue;
        for (let i = 0; i < N; i++) {
          const q = map ? map[i] : i, b = min(1.2, br[q]); let r = 0, g = 0, l = 0; if (b > 0) { if (hasRaw && raw[q * 3] >= 0) { r = raw[q * 3] * b; g = raw[q * 3 + 1] * b; l = raw[q * 3 + 2] * b; } else { let u = pos[q] + hue; u = u >= 0 && u <= 1 ? u : 1 - abs(((u % 2) + 2) % 2 - 1); const k = round(u * 255) * 3; r = lu[k] * b; g = lu[k + 1] * b; l = lu[k + 2] * b; } }
          const o = i * 3; if (keep) { r = old[o] = max(r, old[o] * keep); g = old[o + 1] = max(g, old[o + 1] * keep); l = old[o + 2] = max(l, old[o + 2] * keep); } r *= p.op; g *= p.op; l *= p.op;
          if (p.blend === 'Add' || first && p.blend !== 'Mask') { out[o] += r; out[o + 1] += g; out[o + 2] += l; } else if (p.blend === 'Lighten') { out[o] = max(out[o], r); out[o + 1] = max(out[o + 1], g); out[o + 2] = max(out[o + 2], l); } else if (p.blend === 'Cover') { const a = cl(max(r, g, l) / 90); out[o] = out[o] * (1 - a) + r; out[o + 1] = out[o + 1] * (1 - a) + g; out[o + 2] = out[o + 2] * (1 - a) + l; } else { const a = cl(max(r, g, l) / 200); out[o] *= a; out[o + 1] *= a; out[o + 2] *= a; }
        } first = false;
      }
      const X = look.fx, fl = X.flash * (X.on === 'Thumps' ? f.kick : X.on === 'Claps' ? f.snare : f.pulse) * 255; for (let o = 0; o < N * 3; o += 3) { let r = out[o], g = out[o + 1], b = out[o + 2]; if (X.sat !== 1) { const y = 0.3 * r + 0.59 * g + 0.11 * b; r = y + (r - y) * X.sat; g = y + (g - y) * X.sat; b = y + (b - y) * X.sat; } const m = max(r, g, b); let k = X.bright; if (X.contrast !== 1 && m > 0) k *= pow(min(1, m / 255), X.contrast - 1); if (m * k > 255) k = 255 / m; out[o] = max(0, min(255, r * k + fl)); out[o + 1] = max(0, min(255, g * k + fl)); out[o + 2] = max(0, min(255, b * k + fl)); }
      return out;
    }
    return { draw, clear() { mem.clear(); } };
  }
  const CHANGES = ['Cut', 'Fade', 'Wipe', 'Dissolve', 'From the middle', 'Blinds'];
  function blend(G, A, B, u, kind, out) { const { W, H, N } = G; for (let i = 0; i < N; i++) { const x = (i % W + 0.5) / W, y = (floor(i / W) + 0.5) / H; let k = u; if (kind === 'Cut') k = 1; else if (kind === 'Wipe') k = cl((u * 1.2 - x) * 5); else if (kind === 'Dissolve') k = fr(sin(i * 91.7) * 4375.5) < u ? 1 : 0; else if (kind === 'From the middle') k = cl((u * 1.25 - hypot(G.X[i] / G.ax, G.Y[i] / G.ay) / 1.42) * 5); else if (kind === 'Blinds') k = fr((H > W ? y : x) * 4) < u ? 1 : 0; for (let j = i * 3; j < i * 3 + 3; j++) out[j] = A[j] + (B[j] - A[j]) * k; } return out; }
  // Too many flashes a second can trigger seizures. Once the whole panel has jumped in brightness three times within a second, it is held down until that second has passed.
  function guard() { let low = 0, high = 0, up = false, L = [], t = 0; return (out, dt) => { t += dt; let s = 0; for (let i = 0; i < out.length; i += 3) s += 0.2126 * toLin(out[i]) + 0.7152 * toLin(out[i + 1]) + 0.0722 * toLin(out[i + 2]); s /= out.length / 3; L = L.filter(q => t - q < 1); let k = 1; if (!up) { low = min(low, s); if (s > low + 0.1) { if (L.length >= 3) { k = pow((low + 0.095) / s, 1 / 2.2); s = low + 0.095; } else { up = true; high = s; L.push(t); } } } else { high = max(high, s); if (s < high - 0.1) { up = false; low = s; } } if (k < 1) for (let i = 0; i < out.length; i++) out[i] *= k; return k < 1; }; }
  // WS2812-style LEDs draw about 20 mA for each colour at full, and about 1 mA when dark
  const amps = (rgb, gamma) => { let s = 0; for (const v of rgb) s += gamma ? pow(v / 255, gamma) : v / 255; return s * 0.02 + rgb.length / 3 * 0.001; };
  function bytes(rgb, o) { const g = o.gamma ? 2.2 : 0, a = amps(rgb, g), idle = rgb.length / 3 * 0.001, k = o.limit && a > o.limit ? max(0, (o.limit - idle) / (a - idle)) : 1, b = new Uint8Array(rgb.length); for (let i = 0; i < b.length; i++) b[i] = Math.floor((g ? pow(rgb[i] / 255, g) : rgb[i] / 255) * 255 * k * (o.dim ?? 1) + 0.5); return b; }
  function wire(b, G, o) { if (!o.zigzag && (!o.corner || o.corner === 'Top left') && !o.columns) return b; const { W, H } = G, r = new Uint8Array(b.length), A = o.columns ? W : H, B = o.columns ? H : W, fx = /right/.test(o.corner || ''), fy = /Bottom/.test(o.corner || ''); let n = 0; for (let a = 0; a < A; a++) for (let q = 0; q < B; q++) { const s = o.zigzag && a % 2 ? B - 1 - q : q; let x = o.columns ? a : s, y = o.columns ? s : a; if (fx) x = W - 1 - x; if (fy) y = H - 1 - y; const i = (y * W + x) * 3; r[n++] = b[i]; r[n++] = b[i + 1]; r[n++] = b[i + 2]; } return r; }
  // the two ways WLED takes live frames from a browser: Adalight down a USB cable, DDP inside a WebSocket
  const adalight = b => { const n = b.length / 3 - 1, o = new Uint8Array(b.length + 6); o.set([65, 100, 97, n >> 8, n & 255, (n >> 8) ^ (n & 255) ^ 0x55]); o.set(b, 6); return o; };
  const ddp = (b, seq) => { const o = [], M = 1320; for (let a = 0; a < b.length; a += M) { const d = b.subarray(a, a + M), p = new Uint8Array(11 + d.length), v = new DataView(p.buffer); p[0] = 2; p[1] = 0x40 | (a + M >= b.length ? 1 : 0); p[2] = seq; p[3] = 0x0B; p[4] = 1; v.setUint32(5, a); v.setUint16(9, d.length); p.set(d, 11); o.push(p); } return o; };
  return { PAT, SCHEMES, SOURCES, BLENDS, MIRRORS, SHARED, FX, CHANGES, FIX, hex, lab, stopsOf, lut, specs, layer, look, starters, geometry, player, blend, guard, amps, bytes, wire, adalight, ddp, id, clone, cl };
})();
if (typeof module !== 'undefined') module.exports = LUMI;
