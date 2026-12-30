// Phantascope mixing engine. The same graph is built for listening and for the final render,
// so what is exported is what was heard. No interface code lives here.
function PHANTASCOPE_MIX(SR) {
  'use strict';
  const ROLES = ['Dialogue', 'Music', 'Effects', 'Ambience'], RCOL = { Dialogue: '#ffc48f', Music: '#c3a6ff', Effects: '#ff8d92', Ambience: '#8edfc3' };
  const OFF = -60, amp = dB => dB <= OFF ? 0 : Math.pow(10, dB / 20);
  const TRACK = {
    tone: [
      { k: 'cut', label: 'Low cut', min: 20, max: 500, def: 20, off: 20.5, log: 1, unit: 'Hz', tip: 'Removes rumble below this pitch. All the way left is off' },
      { k: 'low', label: 'Low', min: -18, max: 18, def: 0, unit: 'dB', tip: 'Weight, below about 150 Hz' },
      { k: 'mid', label: 'Mid', min: -18, max: 18, def: 0, unit: 'dB', tip: 'A bell at the pitch set by the next slider' },
      { k: 'midF', label: 'Mid at', min: 150, max: 8000, def: 1200, log: 1, unit: 'Hz' },
      { k: 'high', label: 'High', min: -18, max: 18, def: 0, unit: 'dB', tip: 'Air, above about 7 kHz' }],
    even: [
      { k: 'thr', label: 'Above', min: -50, max: 0, def: 0, unit: 'dB', tip: 'Sound louder than this is held down. At 0 it does nothing' },
      { k: 'ratio', label: 'Ratio', min: 1, max: 12, def: 3, tip: 'How firmly it is held down' },
      { k: 'make', label: 'Make up', min: 0, max: 18, def: 0, unit: 'dB', tip: 'Brings the evened-out sound back up' }],
    place: [
      { k: 'send', label: 'Room', min: OFF, max: 0, def: OFF, off: OFF, unit: 'dB', tip: 'How much of this track goes to the shared room. All the way left is none' },
      { k: 'duck', label: 'Duck', min: 0, max: 24, def: 0, unit: 'dB', tip: 'Drops this track by this much whenever a Dialogue track is speaking' },
      { k: 'pan', label: 'Pan', min: -1, max: 1, def: 0, tip: 'Left to right' }],
    surround: [
      { k: 'back', label: 'Behind', min: 0, max: 1, def: 0, tip: 'From the front speakers to the ones behind the audience' },
      { k: 'centre', label: 'Center', min: 0, max: 1, def: 0, tip: 'How much goes to the speaker behind the screen. Dialogue belongs there' },
      { k: 'sub', label: 'Sub', min: OFF, max: 6, def: OFF, off: OFF, unit: 'dB', tip: 'Sends the lowest notes to the subwoofer channel' }]
  };
  // ---------- effects a track can carry, in any order ----------
  const P = (k, label, min, max, def, o) => Object.assign({ k, label, min, max, def }, o), LOG = { log: 1 }, WET = P('mix', 'Mix', 0, 1, 0.35);
  const FX = {
    echo: { name: 'Echo', tip: 'Repeats that fade and darken', params: [P('time', 'Time', 0.03, 1.5, 0.38, { log: 1, unit: 's' }), P('fb', 'Repeats', 0, 0.85, 0.4), P('tone', 'Tone', 400, 12000, 3000, { log: 1, unit: 'Hz' }), WET] },
    chorus: { name: 'Chorus', tip: 'Slightly drifting copies, for width and shimmer', params: [P('rate', 'Rate', 0.05, 6, 0.6, { log: 1, unit: 'Hz' }), P('depth', 'Depth', 0, 1, 0.5), WET] },
    phaser: { name: 'Phaser', tip: 'Moving notches that sweep through the sound', params: [P('rate', 'Rate', 0.03, 6, 0.25, { log: 1, unit: 'Hz' }), P('depth', 'Depth', 0, 1, 0.7), P('at', 'Around', 200, 4000, 900, { log: 1, unit: 'Hz' }), Object.assign({}, WET, { def: 0.5 })] },
    tremolo: { name: 'Tremolo', tip: 'Loudness that pulses', params: [P('rate', 'Rate', 0.1, 20, 4, { log: 1, unit: 'Hz' }), P('depth', 'Depth', 0, 1, 0.6)] },
    ring: { name: 'Ring mod', tip: 'Multiplies the sound by a sine wave. Voices turn into machines', params: [P('freq', 'Pitch', 5, 3000, 90, { log: 1, unit: 'Hz' }), Object.assign({}, WET, { def: 0.6 })] },
    drive: { name: 'Drive', tip: 'Warmth, then grit', params: [P('amt', 'Amount', 0, 36, 12, { unit: 'dB' }), P('tone', 'Tone', 800, 16000, 7000, { log: 1, unit: 'Hz' }), Object.assign({}, WET, { def: 1 })] },
    filter: { name: 'Filter', tip: 'Keeps only what lies between two pitches', params: [P('lo', 'From', 20, 4000, 200, { log: 1, unit: 'Hz' }), P('hi', 'To', 200, 20000, 3000, { log: 1, unit: 'Hz' }), P('q', 'Edge', 0, 18, 2, { unit: 'dB' })] },
    gate: { name: 'Gate', tip: 'Closes when it is quiet, to hide noise between words', params: [P('thr', 'Below', -70, -10, -42, { unit: 'dB' }), P('depth', 'Drop', 0, 60, 24, { unit: 'dB' })] },
    deess: { name: 'De-ess', tip: 'Softens sharp S sounds', params: [P('thr', 'Above', -60, -10, -34, { unit: 'dB' }), P('freq', 'From', 3000, 10000, 5500, { log: 1, unit: 'Hz' })] },
    widen: { name: 'Widen', tip: 'Spreads or narrows the stereo image', params: [P('width', 'Width', 0, 2.5, 1.5)] },
    formula: { name: 'Formula', tip: 'Your own effect: write what happens to each sample x, between −1 and 1', params: [P('drive', 'Input', -12, 24, 0, { unit: 'dB' }), Object.assign({}, WET, { def: 1 })], text: 'sin(3*x)' }
  };
  const fx = type => { const o = { type, on: true }; for (const s of FX[type].params) o[s.k] = s.def; if (FX[type].text) o.text = FX[type].text; return o; };
  // a small calculator, so that a formula in a shared project can only ever be arithmetic
  function formula(src) {
    const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, tanh: Math.tanh, atan: Math.atan, abs: Math.abs, sign: Math.sign, sqrt: v => Math.sqrt(Math.abs(v)), exp: Math.exp, log: v => Math.log(Math.abs(v) + 1e-9), floor: Math.floor, round: Math.round, min: Math.min, max: Math.max }, T = String(src).toLowerCase().replace(/\s+/g, '').match(/\d*\.?\d+|[a-z]+|[-+*/^(),]|./g) || []; let i = 0;
    const eat = c => T[i] === c && ++i, fail = () => { throw 0; };
    const atom = () => { const t = T[i++]; if (t === '(') { const v = sum(); if (!eat(')')) fail(); return v; } if (t === '-') { const v = pow(); return x => -v(x); } if (/^[\d.]/.test(t || '')) { const n = +t; return () => n; } if (t === 'x') return x => x; if (t === 'pi') return () => Math.PI; if (t === 'e') return () => Math.E; if (Object.hasOwn(FN, t) && eat('(')) { const a = [sum()]; while (eat(',')) a.push(sum()); if (!eat(')')) fail(); return x => FN[t](...a.map(f => f(x))); } return fail(); };
    const pow = () => { const a = atom(); if (eat('^')) { const b = pow(); return x => { const u = a(x), v = b(x); return u < 0 && v % 1 ? -Math.pow(-u, v) : Math.pow(u, v); }; } return a; };
    const mul = () => { let a = pow(); for (;;) { const l = a; if (eat('*')) { const b = pow(); a = x => l(x) * b(x); } else if (eat('/')) { const b = pow(); a = x => l(x) / (b(x) || 1e-9); } else return a; } };
    const sum = () => { let a = mul(); for (;;) { const l = a; if (eat('+')) { const b = mul(); a = x => l(x) + b(x); } else if (eat('-')) { const b = mul(); a = x => l(x) - b(x); } else return a; } };
    try { if (T.length > 200) return null; const f = sum(); return i === T.length ? f : null; } catch (e) { return null; }
  }
  const GAIN = { k: 'gain', label: 'Level', min: OFF, max: 12, def: 0, off: OFF, unit: 'dB' };
  const MIX = [
    { k: 'size', label: 'Rings for', min: 0.3, max: 8, def: 2, log: 1, unit: 's', tip: 'How long the shared room takes to die away' },
    { k: 'damp', label: 'Softness', min: 0, max: 1, def: 0.5, tip: 'Stone at the left, curtains at the right' },
    { k: 'pre', label: 'Distance', min: 0, max: 120, def: 20, unit: 'ms', tip: 'The gap before the room answers. Longer sounds larger' }];
  const WRAP = { k: 'wrap', label: 'Behind', min: 0, max: 1, def: 0.5, tip: 'How much of the room comes from behind' };
  const echoTail = f => f.fb < 0.01 ? f.time : f.time * Math.min(60, 60 / (-20 * Math.log10(f.fb)));
  const track = (name, role) => { const t = { name, role, mute: false, solo: false, gain: 0, ride: [] }; for (const g of Object.values(TRACK)) for (const s of g) t[s.k] = s.def; t.fx = []; if (role === 'Dialogue') t.centre = 1; return t; };
  const mix = () => ({ format: 'stereo', wrap: 0.5, gain: 0, size: 2, damp: 0.5, pre: 20, bus: { Dialogue: 0, Music: 0, Effects: 0, Ambience: 0 } });
  const echoes = tracks => Math.max(0, ...tracks.flatMap(t => (t.fx || []).filter(f => f.on && f.type === 'echo' && f.mix > 0).map(echoTail)));
  const tailOf = (tracks, m) => Math.min(20, Math.max(tracks.some(t => t.send > OFF) ? Math.min(8, m.size) + 0.2 : 0, echoes(tracks)));
  // how long before a cut a render has to start for rooms, echoes, and levels to be exactly where they would have been
  const settle = (tracks, m) => Math.min(25, Math.max(2, tracks.some(t => t.send > OFF) ? m.size * 1.1 + 0.4 : 0, echoes(tracks) * 1.2));

  function impulse(ctx, m) {
    const n = Math.max(64, Math.round((m.size * 1.1 + m.pre / 1000) * SR)), b = ctx.createBuffer(2, n, SR), p0 = Math.round(m.pre / 1000 * SR);
    for (let c = 0; c < 2; c++) {
      const x = b.getChannelData(c); let s = 1234567 + c * 7654321, y = 0, e = 0;
      for (let i = p0; i < n; i++) { s = Math.imul(s, 1664525) + 1013904223 | 0; const t = (i - p0) / SR / m.size, a = 1 - m.damp * Math.min(0.97, 0.45 + 0.6 * t); y += a * (s / 2147483648 - y); x[i] = y * Math.exp(-6.9 * t) * Math.min(1, (i - p0) / 90); e += x[i] * x[i]; }
      const k = 0.7 / Math.sqrt(e + 1e-9); for (let i = 0; i < n; i++) x[i] *= k;
    }
    return b;
  }
  // One mixer for listening and for rendering. With opts.split every role leaves on its own channels, so stems and mix come from a single pass.
  function graph(ctx, opts) {
    opts = opts || {}; const CH = opts.ch || 2, t0 = opts.t0 || 0, G = v => { const g = ctx.createGain(); if (v !== undefined) g.gain.value = v; return g; };
    const wide = v => { const g = G(v); g.channelCount = CH; g.channelCountMode = 'explicit'; g.channelInterpretation = 'discrete'; return g; };
    const mono = () => { const g = G(); g.channelCount = 1; g.channelCountMode = 'explicit'; return g; }, two = v => { const g = G(v); g.channelCount = 2; g.channelCountMode = 'explicit'; return g; };
    const set = (p, v) => { if (opts.live) p.setTargetAtTime(v, ctx.currentTime, 0.012); else p.value = v; };
    const shaper = f => { const w = ctx.createWaveShaper(); if (f) w.curve = f; return w; }, bq = (type, f, q, g) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; if (g != null) b.gain.value = g; return b; };
    const smooth = f => { const a = 1 - Math.exp(-2 * Math.PI * f / SR), k = 1 - a; return ctx.createIIRFilter([a * a, 0, 0], [1, -2 * k, k * k]); };   // two gentle poles in double precision; the browser's own low-pass drifts at a few hertz
    const keep = ctx.createConstantSource(); keep.offset.value = 0; keep.start(); const FOLD = new Float32Array([1, 0, 1]);
    // listens to how loud something is and turns that into a gain change, by way of a curve
    const follow = (src, hz, param) => { const m = mono(), a = shaper(FOLD), e = smooth(hz), c = shaper(); src.connect(m); keep.connect(m); m.connect(a); a.connect(e); e.connect(c); if (param) c.connect(param); return c; };
    const byDb = f => { const c = new Float32Array(4097); for (let i = 0; i < 4097; i++) c[i] = f(20 * Math.log10(Math.max(0, (i - 2048) / 2048) * 1.11 + 1e-9)); return c; };
    const lfo = rate => { const o = ctx.createOscillator(), ph = 2 * Math.PI * ((rate * t0) % 1); o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, Math.sin(ph)]), new Float32Array([0, Math.cos(ph)]), { disableNormalization: true })); o.frequency.value = rate; o.start(); return o; };
    const master = wide(1), out = wide(1), side = G(), bus = {}, strips = []; master.connect(out);
    for (const r of ROLES) { bus[r] = wide(1); if (!opts.split) bus[r].connect(master); }
    let merged = null; if (opts.split) { merged = ctx.createChannelMerger(opts.split.length * CH); opts.split.forEach((r, i) => { const g = wide(1), s = ctx.createChannelSplitter(CH); s.channelInterpretation = 'discrete'; bus[r].master = g; bus[r].connect(g); g.connect(s); for (let c = 0; c < CH; c++) s.connect(merged, c, i * CH + c); }); }
    const speak = smooth(2.2), k0 = follow(side, 14, speak); k0.curve = byDb(d => Math.max(0, Math.min(1, (d + 45) / 10)));   // 0 when nobody speaks, 1 when somebody does

    // stereo into five speakers and a subwoofer: left, right, center, sub, left behind, right behind
    function spread(src) {
      const sp = ctx.createChannelSplitter(2), m = ctx.createChannelMerger(6), g = {}; src.connect(sp);
      const via = (k, a, b) => { g[k] = G(0); sp.connect(g[k], a); g[k].connect(m, 0, b); }; via('L', 0, 0); via('R', 1, 1); via('l', 0, 4); via('r', 1, 5); g.C = G(0); sp.connect(g.C, 0); sp.connect(g.C, 1); g.C.connect(m, 0, 2);
      const lo = bq('lowpass', 110, 0), lo2 = bq('lowpass', 110, 0); g.S = G(0); sp.connect(lo, 0); sp.connect(lo, 1); lo.connect(lo2); lo2.connect(g.S); g.S.connect(m, 0, 3); return { m, g };
    }
    const rooms = {}; let ir = null, irKey = '';
    function roomFor(r) {
      if (rooms[r]) return rooms[r]; const o = rooms[r] = { in: two(1), conv: ctx.createConvolver() }; o.conv.normalize = false; o.in.connect(o.conv); if (ir) o.conv.buffer = ir;
      if (CH === 6) { o.s = spread(o.conv); o.s.m.connect(bus[r]); } else o.conv.connect(bus[r]); return o;
    }

    const wetdry = () => { const i = two(1), o = two(1), d = G(1), w = G(0); i.connect(d); d.connect(o); w.connect(o); return { i, o, w, d, mix: (m, full) => { set(w.gain, m); set(d.gain, full ? 1 - m : 1); } }; };
    // an oversampled shaper answers a moment late, so the untouched sound goes through a straight one to stay in step
    const late = b => { b.i.disconnect(b.d); const a = G(0.125), w = shaper(new Float32Array([-1, 0, 1])), z = G(8); w.oversample = '2x'; b.i.connect(a); a.connect(w); w.connect(z); z.connect(b.d); };
    const BUILD = {
      echo() { const b = wetdry(), d = ctx.createDelay(2), f = G(0), t = bq('lowpass', 3000, -3); b.i.connect(d); d.connect(t); t.connect(b.w); t.connect(f); f.connect(d); return { i: b.i, o: b.o, set(p) { set(d.delayTime, p.time); set(f.gain, p.fb); set(t.frequency, p.tone); b.mix(p.mix); } }; },
      chorus(p0) { const b = wetdry(), sp = ctx.createChannelSplitter(2), m = ctx.createChannelMerger(2), o = lfo(p0.rate), dl = [0, 1].map(c => { const d = ctx.createDelay(0.1), g = G(0); d.delayTime.value = 0.016 + c * 0.005; b.i.connect(sp); sp.connect(d, c); d.connect(m, 0, c); o.connect(g); g.connect(d.delayTime); return g; }); m.connect(b.w); return { i: b.i, o: b.o, set(p) { set(o.frequency, p.rate); dl.forEach((g, c) => set(g.gain, (c ? -1 : 1) * p.depth * 0.006)); b.mix(p.mix); } }; },
      phaser(p0) { const b = wetdry(), o = lfo(p0.rate), A = [0, 1, 2, 3].map(() => bq('allpass', 900, 0.6)), g = G(0); A.reduce((x, y) => (x.connect(y), y), b.i).connect(b.w); o.connect(g); A.forEach(a => g.connect(a.detune)); return { i: b.i, o: b.o, set(p) { set(o.frequency, p.rate); set(g.gain, p.depth * 1800); A.forEach((a, k) => set(a.frequency, p.at * (0.6 + k * 0.4))); b.mix(p.mix, true); } }; },
      tremolo(p0) { const i = two(1), o = lfo(p0.rate), g = G(0); o.connect(g); g.connect(i.gain); return { i, o: i, set(p) { set(o.frequency, p.rate); set(i.gain, 1 - p.depth / 2); set(g.gain, p.depth / 2); } }; },
      ring(p0) { const b = wetdry(), o = lfo(p0.freq), v = two(0); o.connect(v.gain); b.i.connect(v); v.connect(b.w); return { i: b.i, o: b.o, set(p) { set(o.frequency, p.freq); b.mix(p.mix, true); } }; },
      drive() { const b = wetdry(), a = G(1), w = shaper(Float32Array.from({ length: 4097 }, (_, i) => Math.tanh((i - 2048) / 2048 * 4))), pre = G(0.25), t = bq('lowpass', 7000, -3), z = G(1); w.oversample = '2x'; late(b); b.i.connect(a); a.connect(pre); pre.connect(w); w.connect(t); t.connect(z); z.connect(b.w); return { i: b.i, o: b.o, set(p) { set(a.gain, amp(p.amt)); set(z.gain, amp(-p.amt * 0.55)); set(t.frequency, p.tone); b.mix(p.mix, true); } }; },
      filter() { const h1 = bq('highpass', 200, 0), l1 = bq('lowpass', 3000, 0); h1.connect(l1); return { i: h1, o: l1, set(p) { set(h1.frequency, p.lo); set(l1.frequency, p.hi); set(h1.Q, p.q); set(l1.Q, p.q); } }; },
      gate() { const i = two(1), g = two(1); i.connect(g); const c = follow(i, 9, g.gain); let k = ''; return { i, o: g, set(p) { const q = p.thr + '|' + p.depth; if (q !== k) { k = q; c.curve = byDb(d => amp2(-p.depth * Math.max(0, Math.min(1, (p.thr + 3 - d) / 8))) - 1); } } }; },
      deess() { const i = two(1), o = two(1), h = bq('highpass', 5500, 0), g = two(0); i.connect(o); i.connect(h); h.connect(g); g.connect(o); const c = follow(h, 30, g.gain); let k = null; return { i, o, set(p) { set(h.frequency, p.freq); if (p.thr !== k) { k = p.thr; c.curve = byDb(d => amp2(-Math.max(0, d - p.thr) * 0.8) - 1); } } }; },
      widen() { const i = two(1), sp = ctx.createChannelSplitter(2), m = ctx.createChannelMerger(2), a = [0, 1].map(() => G(1)), x = [0, 1].map(() => G(0)); i.connect(sp); for (const c of [0, 1]) { sp.connect(a[c], c); a[c].connect(m, 0, c); sp.connect(x[c], 1 - c); x[c].connect(m, 0, c); } return { i, o: m, set(p) { for (const c of [0, 1]) { set(a[c].gain, (1 + p.width) / 2); set(x[c].gain, (1 - p.width) / 2); } } }; },
      formula() { const b = wetdry(), a = G(1), w = shaper(); w.oversample = '2x'; late(b); b.i.connect(a); a.connect(w); w.connect(b.w); let k = null; return { i: b.i, o: b.o, set(p) { set(a.gain, amp(p.drive)); if (p.text !== k) { k = p.text; const f = formula(k), z = f ? f(0) : 0; w.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = (i - 2048) / 2048, v = f ? f(x) - (isFinite(z) ? z : 0) : x; return isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0; }); } b.mix(p.mix, true); } }; }
    };
    const amp2 = d => Math.pow(10, d / 20);
    function strip() {
      const s = { in: two(1), cut: bq('peaking', 1000), low: bq('lowshelf', 150), mid: bq('peaking', 1200, 0.9), high: bq('highshelf', 7000), comp: G(1), duck: two(1), dk: G(0), pan: ctx.createStereoPanner(), fader: G(1), send: G(0), dry: CH === 6 ? wide(1) : G(1), an: null, role: null, rack: [], rk: '' };
      s.in.connect(s.cut); s.cut.connect(s.low); s.low.connect(s.mid); s.mid.connect(s.high); s.high.connect(s.comp); s.comp.connect(s.duck); s.duck.connect(s.pan); s.pan.connect(s.fader);
      s.curve = follow(s.high, 11, s.comp.gain); s.dk.connect(s.duck.gain); s.fader.connect(s.send);
      if (CH === 6) { s.sur = spread(s.fader); s.sur.m.connect(s.dry); } else s.fader.connect(s.dry);
      if (opts.meters) { s.an = ctx.createAnalyser(); s.an.fftSize = 1024; s.fader.connect(s.an); } return s;
    }
    const evenCurve = t => byDb(dB => { const o = dB - t.thr, k = 3, r = t.thr >= -0.01 ? 0 : o <= -k ? 0 : o >= k ? o : (o + k) * (o + k) / (4 * k); return amp2(t.make - r * (1 - 1 / t.ratio)) - 1; });
    function update(tracks, m) {
      const solo = tracks.some(t => t.solo); while (strips.length < tracks.length) strips.push(strip());
      strips.slice(tracks.length).forEach(s => set(s.fader.gain, 0));
      if (tracks.some(t => t.send > OFF)) { const ik = [m.size, m.damp, m.pre].join(); if (ik !== irKey) { irKey = ik; ir = impulse(ctx, m); for (const o of Object.values(rooms)) o.conv.buffer = ir; } }
      tracks.forEach((t, i) => {
        const s = strips[i], on = !t.mute && (!solo || t.solo), off = t.cut <= 20.5, ty = off ? 'peaking' : 'highpass';
        if (s.cut.type !== ty) s.cut.type = ty; if (!off) set(s.cut.frequency, t.cut);   // a flat bell passes everything untouched
        set(s.low.gain, t.low); set(s.mid.gain, t.mid); set(s.mid.frequency, t.midF); set(s.high.gain, t.high);
        const ck = t.thr + '|' + t.ratio + '|' + t.make; if (ck !== s.ck) { s.ck = ck; s.curve.curve = evenCurve(t); }
        const F = (t.fx || []).filter(f => f.on && BUILD[f.type]), rk = F.map(f => f.type).join(); if (rk !== s.rk) { s.rk = rk; s.comp.disconnect(); for (const e of s.rack) e.o.disconnect(); s.rack = F.map(f => BUILD[f.type](f)); let x = s.comp; for (const e of s.rack) { x.connect(e.i); x = e.o; } x.connect(s.duck); } F.forEach((f, j) => s.rack[j].set(f));
        set(s.dk.gain, t.role === 'Dialogue' ? 0 : amp(-t.duck) - 1); set(s.pan.pan, t.pan); set(s.fader.gain, on ? amp(t.gain) : 0); set(s.send.gain, amp(t.send));
        if (s.sur) { const g = s.sur.g, f = Math.cos(t.back * Math.PI / 2), b = Math.sin(t.back * Math.PI / 2); set(g.L.gain, f * (1 - t.centre)); set(g.R.gain, f * (1 - t.centre)); set(g.C.gain, f * t.centre * Math.SQRT1_2); set(g.l.gain, b); set(g.r.gain, b); set(g.S.gain, amp(t.sub) * 0.5); }
        const wet = t.send > OFF; if (s.role !== t.role || (wet && !s.wet)) { if (s.role) { s.dry.disconnect(); s.send.disconnect(); }
          // dialogue is only listened to, everything else only ducks. Wiring both ways would make a loop, which browsers cut wherever they like
          if ((s.role === 'Dialogue') !== (t.role === 'Dialogue') || !s.role) { if (s.role === 'Dialogue') s.fader.disconnect(side); else if (s.role) speak.disconnect(s.dk); if (t.role === 'Dialogue') s.fader.connect(side); else speak.connect(s.dk); } s.dry.connect(bus[t.role]); if (wet) s.send.connect(roomFor(t.role).in); s.role = t.role; s.wet = wet; }
      });
      for (const o of Object.values(rooms)) if (o.s) { const g = o.s.g; set(g.L.gain, 1 - m.wrap * 0.3); set(g.R.gain, 1 - m.wrap * 0.3); set(g.l.gain, m.wrap); set(g.r.gain, m.wrap); }
      for (const r of ROLES) { set(bus[r].gain, amp(m.bus[r])); if (bus[r].master) set(bus[r].master.gain, amp(m.gain)); } set(master.gain, amp(m.gain));
    }
    const mans = []; if (opts.meters) { const sp = ctx.createChannelSplitter(CH); sp.channelInterpretation = 'discrete'; out.connect(sp); for (let c = 0; c < CH; c++) { const an = ctx.createAnalyser(); an.fftSize = 1024; sp.connect(an, c); mans.push(an); } }
    return { strips, bus, out: merged || out, update, ch: CH, mans };
  }
  // six channels folded to two, the way a television does it
  function fold(ctx, src) { const s = ctx.createChannelSplitter(6), m = ctx.createChannelMerger(2), q = ctx.createGain(); s.channelInterpretation = 'discrete'; src.connect(s); q.gain.value = Math.SQRT1_2; for (const c of [0, 1]) { s.connect(m, c, c); s.connect(q, 2); const g = ctx.createGain(); g.gain.value = Math.SQRT1_2; s.connect(g, 4 + c); g.connect(m, 0, c); q.connect(m, 0, c); } return m; }
  // the same six speakers placed around a listener's head, for headphones
  function headphones(ctx, src) { const s = ctx.createChannelSplitter(6), o = ctx.createGain(), A = [-30, 30, 0, null, -115, 115]; s.channelInterpretation = 'discrete'; src.connect(s); A.forEach((a, c) => { const g = ctx.createGain(); g.gain.value = a === null ? 0.7 : 0.8; s.connect(g, c); if (a === null) return g.connect(o); const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.rolloffFactor = 0; p.positionX.value = Math.sin(a * Math.PI / 180); p.positionZ.value = -Math.cos(a * Math.PI / 180); g.connect(p); p.connect(o); }); return o; }
  const foldChs = x => [0, 1].map(c => { const o = new Float32Array(x[0].length), k = Math.SQRT1_2; for (let i = 0; i < o.length; i++) o[i] = x[c][i] + k * x[2][i] + k * x[4 + c][i]; return o; });

  // ---------- loudness, ITU-R BS.1770: K-weighting, 400 ms blocks, two gates ----------
  function meter(rate, CH) {
    CH = CH || 2; const WT = CH === 6 ? [1, 1, 1, 0, 1.41, 1.41] : [1, 1];
    const mk = (f0, Q, G) => {
      const K = Math.tan(Math.PI * f0 / rate), a0 = 1 + K / Q + K * K, a1 = 2 * (K * K - 1) / a0, a2 = (1 - K / Q + K * K) / a0;
      if (G == null) return [1, -2, 1, a1, a2]; const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416); return [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, a1, a2];
    };
    const F = [mk(1681.974450955533, 0.7071752369554196, 3.999843853973347), mk(38.13547087602444, 0.5003270373238773, null)], st = WT.map(() => F.map(() => [0, 0])), hop = Math.round(rate / 10), hops = []; let acc = 0, cnt = 0, tp = 0; const tail = WT.map(() => new Float32Array(12));
    function push(...X) {
      const n = X[0].length, [B0, B1] = F; const sq = new Float64Array(n);
      for (let c = 0; c < CH; c++) {
        const x = X[c], w = WT[c]; if (w) { const u = st[c][0], v = st[c][1]; let u0 = u[0], u1 = u[1], v0 = v[0], v1 = v[1]; for (let i = 0; i < n; i++) { const a = x[i], y = B0[0] * a + u0; u0 = B0[1] * a - B0[3] * y + u1; u1 = B0[2] * a - B0[4] * y; const z = B1[0] * y + v0; v0 = B1[1] * y - B1[3] * z + v1; v1 = B1[2] * y - B1[4] * z; sq[i] += w * z * z; } u[0] = u0; u[1] = u1; v[0] = v0; v[1] = v1; }
        const j = new Float32Array(n + 12); j.set(tail[c]); j.set(x, 12); tp = Math.max(tp, truePeak(j, tp)); tail[c] = j.slice(n);
      }
      for (let i = 0; i < n; i++) { acc += sq[i]; if (++cnt === hop) { hops.push(acc / hop); acc = 0; cnt = 0; } }
    }
    const lk = e => -0.691 + 10 * Math.log10(e + 1e-15);
    const win = (w) => { const o = []; let s = 0; for (let i = 0; i < hops.length; i++) { s += hops[i]; if (i >= w) s -= hops[i - w]; if (i >= w - 1) o.push(Math.max(0, s / w)); } return o; };
    function read() {
      const mean = a => a.reduce((x, y) => x + y, 0) / a.length, gate = (b, rel) => { let g = b.filter(e => lk(e) > -70); if (!g.length) return []; const r = lk(mean(g)) + rel; return g.filter(e => lk(e) > r); };
      const B = gate(win(4), -10), S = win(30), G = gate(S, -20).map(lk).sort((a, b) => a - b);
      return { lufs: B.length ? lk(mean(B)) : -Infinity, tp: 20 * Math.log10(tp + 1e-9), lra: G.length ? G[Math.min(G.length - 1, Math.floor(G.length * 0.95))] - G[Math.floor(G.length * 0.1)] : 0, max: S.length ? S.reduce((a, b) => Math.max(a, lk(b)), -99) : -Infinity, curve: S.map(lk) };
    }
    return { push, read };
  }
  const OS = [1, 2, 3].map(p => { const w = new Float64Array(12); let s = 0; for (let i = 0; i < 12; i++) { const x = i - 5 - p / 4; w[i] = Math.sin(Math.PI * x) / (Math.PI * x) * (0.5 + 0.5 * Math.cos(Math.PI * x / 6.5)); s += w[i]; } return w.map(v => v / s); });
  function truePeak(x, cur) { let m = cur || 0; for (let i = 0; i < x.length - 11; i++) { const a = Math.abs(x[i + 5]), b = Math.abs(x[i + 6]); if (a > m) m = a; if (a > m * 0.6 || b > m * 0.6) for (const w of OS) { let s = 0; for (let j = 0; j < 12; j++) s += x[i + j] * w[j]; s = Math.abs(s); if (s > m) m = s; } } return m; }

  // ---------- look-ahead limiter; every channel handed to it gets the same gain, so stems still add up ----------
  function limiter(rate, ceil, nch, det) {
    det = det || 2;
    const A = Math.round(rate * 0.005), rel = 1 - Math.exp(-1 / (rate * 0.12)), hist = Array.from({ length: nch }, () => new Float32Array(A + 12)); let g = 1, box = new Float64Array(A).fill(1), sum = A, bi = 0, dq = [], idx = 0, low = 1;
    return function run(chs) {   // the first det channels are the mix. Output is delayed by A + 6 samples; feed A + 6 zeros at the end
      const n = chs[0].length, D = A + 12, X = chs.map((c, k) => { const x = new Float32Array(n + D); x.set(hist[k]); x.set(c, D); hist[k] = x.slice(n); return x; }), out = chs.map(() => new Float32Array(n));
      for (let i = 0; i < n; i++, idx++) {
        const e = i + A; let p = 0; for (let c = 0; c < det; c++) { const v = Math.abs(X[c][e + 6]); if (v > p) p = v; }
        if (p > ceil * 0.6) for (let c = 0; c < det; c++) for (const w of OS) { let s = 0; for (let j = 0; j < 12; j++) s += X[c][e + j] * w[j]; s = Math.abs(s); if (s > p) p = s; }
        const need = p > ceil ? ceil / p : 1; while (dq.length && dq[dq.length - 1][1] >= need) dq.pop(); dq.push([idx, need]); if (dq[0][0] <= idx - A) dq.shift();
        const m = dq[0][1]; g = m < g ? m : g + (m - g) * rel; if (g > m) g = m;
        sum += g - box[bi]; box[bi] = g; bi = (bi + 1) % A; const v = Math.min(1, sum / A); if (v < low) low = v;
        for (let c = 0; c < X.length; c++) out[c][i] = X[c][i + 6] * v;
      }
      run.low = low; return out;
    };
  }
  const limiterDelay = rate => Math.round(rate * 0.005) + 6;

  // ---------- 44.1 to 48 kHz, one long windowed sinc shared by 160 phases. x carries MARGIN extra samples at each end, so pieces can be done in any order ----------
  const MARGIN = 32; let tab = null;
  function resample(x) {
    const U = 160, Dn = 147, T = 48; if (!tab) tab = Array.from({ length: U }, (_, p) => { const w = new Float32Array(T); let s = 0; for (let i = 0; i < T; i++) { const u = i - T / 2 + 1 - p / U, t = u / (T / 2); w[i] = (u ? Math.sin(Math.PI * u * 0.96) / (Math.PI * u) : 0.96) * (Math.abs(t) >= 1 ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * t) + 0.08 * Math.cos(2 * Math.PI * t)); s += w[i]; } return w.map(v => v / s); });
    const n = x.length - 2 * MARGIN, o = new Float32Array(Math.floor(n * U / Dn)); let quiet = true; for (let i = 0; i < x.length; i++) if (x[i] !== 0) { quiet = false; break; } if (quiet) return o;
    for (let k = 0; k < o.length; k++) { const q = k * Dn, i0 = Math.floor(q / U) + MARGIN - T / 2 + 1, w = tab[q % U]; let s = 0; for (let i = 0; i < T; i += 4) s += x[i0 + i] * w[i] + x[i0 + i + 1] * w[i + 1] + x[i0 + i + 2] * w[i + 2] + x[i0 + i + 3] * w[i + 3]; o[k] = s; }
    return o;
  }
  // ---------- WAV, 24-bit. Files past 4 GB use the broadcast RF64 form of the same thing ----------
  function wavHead(frames, rate, ch) {
    const data = frames * ch * 3, big = data > 4294967000, ext = ch > 2, fl = ext ? 40 : 16, b = new ArrayBuffer(12 + (big ? 36 : 0) + 8 + fl + 8), v = new DataView(b); let o = 0;
    const str = s => { for (const c of s) v.setUint8(o++, c.charCodeAt(0)); }, u4 = x => { v.setUint32(o, x, true); o += 4; }, u2 = x => { v.setUint16(o, x, true); o += 2; }, u8 = x => { u4(x % 4294967296); u4(Math.floor(x / 4294967296)); }, riff = b.byteLength - 8 + data + (data & 1);
    str(big ? 'RF64' : 'RIFF'); u4(big ? 0xffffffff : riff); str('WAVE'); if (big) { str('ds64'); u4(28); u8(riff); u8(data); u8(frames); u4(0); }
    str('fmt '); u4(fl); u2(ext ? 0xfffe : 1); u2(ch); u4(rate); u4(rate * ch * 3); u2(ch * 3); u2(24); if (ext) { u2(22); u2(24); u4(0x3f); u4(1); v.setUint16(o, 0, true); v.setUint16(o + 2, 0x10, true); o += 4; for (const x of [0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71]) v.setUint8(o++, x); }
    str('data'); u4(big ? 0xffffffff : data); return b;
  }
  function pcm(X) { const n = X[0].length, C = X.length, b = new Uint8Array(n * C * 3); for (let c = 0; c < C; c++) { const x = X[c]; for (let i = 0, o = c * 3; i < n; i++, o += C * 3) { const s = Math.round(Math.max(-1, Math.min(1, x[i])) * 8388607); b[o] = s; b[o + 1] = s >> 8; b[o + 2] = s >> 16; } } return b; }
  // ---------- the finishing line, which runs away from the page: resample, measure, limit, encode ----------
  function finisher() {
    let c = null;
    return m => {
      if (m.t === 'resample') return { chs: m.chs.map(resample) };
      if (m.t === 'open') { c = { o: m, lim: m.write ? limiter(m.rate, m.ceil, m.ch * (1 + m.stems), m.ch) : null, lf: m.fold ? limiter(m.rate, m.ceil, 2, 2) : null, D: limiterDelay(m.rate), met: meter(m.rate, m.ch) }; c.skip = c.D; return {}; }
      if (m.t === 'push') {
        const { ch, stems, gain } = c.o; let X = m.chs; if (stems) { const mx = Array.from({ length: ch }, (_, k) => { const o = new Float32Array(X[0].length); for (let s = 0; s < stems; s++) { const x = X[s * ch + k]; for (let i = 0; i < o.length; i++) o[i] += x[i]; } return o; }); X = [...mx, ...X]; }
        if (!c.o.write) { c.met.push(...X.slice(0, ch)); return {}; }
        if (gain !== 1) for (const x of X) for (let i = 0; i < x.length; i++) x[i] *= gain; let F = c.lf ? foldChs(X) : null;
        const join = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }, run = (l, x) => { let o = l(x); if (m.last) { const z = l(x.map(() => new Float32Array(c.D))); o = o.map((v, i) => join(v, z[i])); } return c.skip ? o.map(v => v.slice(c.skip)) : o; };
        X = run(c.lim, X); if (F) F = run(c.lf, F); c.skip = 0; c.met.push(...X.slice(0, ch)); const files = []; for (let s = 0; s <= stems; s++) files.push(pcm(X.slice(s * ch, s * ch + ch))); if (F) files.push(pcm(F)); return { files };
      }
      return { report: c.met.read(), low: c.lim ? c.lim.low : 1 };
    };
  }
  function serve() { const f = finisher(); self.onmessage = e => { let o; try { o = f(e.data); } catch (err) { o = { error: String(err && err.message || err) }; } o.id = e.data.id; const tr = [...(o.chs || []), ...(o.files || [])].map(x => x.buffer); self.postMessage(o, tr); }; }
  return { ROLES, RCOL, TRACK, GAIN, MIX, OFF, WRAP, FX, fx, formula, track, mix, graph, fold, headphones, foldChs, meter, limiter, limiterDelay, resample, MARGIN, wavHead, pcm, finisher, serve, tailOf, settle, amp };
}
if (typeof module !== 'undefined') module.exports = PHANTASCOPE_MIX;
