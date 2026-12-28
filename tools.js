// The helper that runs the bundled open source tools. It lives in its own worker, one per tool, started the first time it is needed.
// build.py puts the tool's own code, and any data it needs as DATA, in front of this file.
function PHANTASCOPE_TOOL(kind, DATA) {
  const TAU = Math.PI * 2, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  // change the sample rate with a windowed sinc, which keeps everything below the lower half-rate and nothing above it
  function resample(x, from, to) {
    if (from === to) return x; const g = (a, b) => b ? g(b, a % b) : a, d = g(from, to), up = to / d, down = from / d, cut = Math.min(1, to / from) * 0.94, half = Math.ceil(24 / cut), n = Math.round(x.length * to / from), y = new Float32Array(n), bank = [];
    for (let p = 0; p < up; p++) { const h = new Float32Array(half * 2), f = p / up; let s = 0; for (let j = 0; j < half * 2; j++) { const t = j - half + 1 - f, w = Math.abs(t) < half ? 0.42 + 0.5 * Math.cos(Math.PI * t / half) + 0.08 * Math.cos(TAU * t / half) : 0; h[j] = (t ? Math.sin(Math.PI * t * cut) / (Math.PI * t) : cut) * w; s += h[j]; } for (let j = 0; j < h.length; j++) h[j] /= s; bank.push(h); }
    for (let i = 0; i < n; i++) { const q = i * down, k = Math.floor(q / up), h = bank[q % up]; let s = 0; for (let j = 0, m = k - half + 1; j < h.length; j++, m++) if (m >= 0 && m < x.length) s += x[m] * h[j]; y[i] = s; }
    return y;
  }
  const RUN = {
    // RNNoise: a small network that knows what a voice is, and turns down whatever is not one
    async voice(m, say) {
      const M = await createRNNWasmModuleSync().ready, F = 480, buf = M._malloc(F * 4), D = F * 2;   // the output is two frames behind the input
      const out = m.chans.map((c, k) => {
        const x = resample(c, m.rate, 48000), y = new Float32Array(x.length), st = M._rnnoise_create(0);
        for (let i = 0; i < x.length + D; i += F) {
          const h = M.HEAPF32.subarray(buf >> 2, (buf >> 2) + F); for (let j = 0; j < F; j++) h[j] = (x[i + j] || 0) * 32768;
          M._rnnoise_process_frame(st, buf, buf); const o = M.HEAPF32.subarray(buf >> 2, (buf >> 2) + F); for (let j = 0; j < F; j++) { const q = i + j - D; if (q >= 0 && q < y.length) y[q] = o[j] / 32768; }
          if (i % (F * 400) === 0) say((k + i / x.length) / m.chans.length);
        }
        M._rnnoise_destroy(st); const z = resample(y, 48000, m.rate), r = new Float32Array(c.length); for (let i = 0; i < r.length; i++) r[i] = (z[i] || 0) * m.amount + c[i] * (1 - m.amount); return r;
      });
      return { chans: out };
    },
    // Signalsmith Stretch: time and pitch, separately
    async stretch(m, say) {
      const M = await STRETCH_RAW(), C = m.chans.length, n = m.chans[0].length, len = Math.round(n * m.time), rate = 1 / m.time, B = 4096; M._main(); M._presetDefault(C, m.rate);
      const il = M._inputLatency(), ol = M._outputLatency(), size = Math.max(il, Math.ceil(B * Math.max(1, rate)) + 8), p = M._setBuffers(C, size); M._reset(); M._setTransposeSemitones(m.semis || 0, 8000 / m.rate); M._setFormantSemitones(0, !!m.voice); M._setFormantBase(0);
      const mem = () => (M.exports ? M.exports.memory.buffer : M.HEAP8.buffer), feed = (at, k) => m.chans.forEach((x, c) => { const b = new Float32Array(mem(), p + size * 4 * c, k); for (let i = 0; i < k; i++) b[i] = x[at + i] || 0; });
      feed(0, il); M._seek(il, rate); const out = m.chans.map(() => new Float32Array(len)); let fed = 0;
      for (let o = 0; o < len + ol; o += B) { const k = Math.min(B, len + ol - o), to = Math.round((o + k) * rate), a = to - fed; feed(il + fed, a); fed = to; M._process(a, k); out.forEach((y, c) => { const b = new Float32Array(mem(), p + size * 4 * (C + c), k); for (let i = Math.max(0, ol - o); i < k; i++) y[o + i - ol] = b[i]; }); if (!((o / B) % 16)) say(o / len); }
      return { chans: out };
    },
    // Basic Pitch: which notes are sounding, and when each one starts
    async notes(m, say) {
      const { tf, GraphModel, setWasmPaths, outputToNotesPoly, noteFramesToTime } = BP;
      if (!RUN.net) { const u = URL.createObjectURL(new Blob([bytes(DATA.wasm)], { type: 'application/wasm' })); setWasmPaths({ 'tfjs-backend-wasm.wasm': u, 'tfjs-backend-wasm-simd.wasm': u, 'tfjs-backend-wasm-threaded-simd.wasm': u }); tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false); await tf.setBackend('wasm'); await tf.ready(); const j = JSON.parse(DATA.model); const g = new GraphModel({ load: async () => ({ modelTopology: j.modelTopology, weightSpecs: j.weightsManifest[0].weights, weightData: bytes(DATA.weights).buffer, format: j.format, signature: j.signature }) }); await g.load(); RUN.net = g; }
      const mono = m.chans.length > 1 ? m.chans[0].map((v, i) => (v + m.chans[1][i]) / 2) : m.chans[0], x = resample(mono, m.rate, 22050), W = 43844, O = 15, H = W - 7680, all = Math.floor(x.length * 86 / 22050), F = [], S = []; let pk = 1e-6; for (const v of x) pk = Math.max(pk, Math.abs(v)); const g = pk > 0.001 ? 0.7 / pk : 1;
      for (let i = 0; F.length < all; i++) {
        const w = new Float32Array(W); for (let j = 0; j < W; j++) w[j] = (x[i * H - 3840 + j] || 0) * g; const t = tf.tensor(w, [1, W, 1]), r = RUN.net.execute(t, ['Identity_1', 'Identity_2']), [f, s] = await Promise.all(r.map(q => q.data())), rows = r[0].shape[1]; tf.dispose([t, ...r]);
        for (let a = O; a < rows - O && F.length < all; a++) { F.push(Array.from(f.subarray(a * 88, a * 88 + 88))); S.push(Array.from(s.subarray(a * 88, a * 88 + 88))); } say(F.length / all);
      }
      if (!F.length) return { notes: [] }; const N = noteFramesToTime(outputToNotesPoly(F, S, m.onset || 0.5, m.frame || 0.3, m.min || 7, true, null, null, true)).map(n => ({ t: n.startTimeSeconds, d: n.durationSeconds, p: n.pitchMidi, v: n.amplitude })).sort((a, b) => a.t - b.t || a.p - b.p);
      // a bright string is often heard twice: once as itself, and once more, faintly, as one of its own harmonics
      return { notes: N.filter(n => !N.some(o => [12, 19, 24, 28, 31, 34, 36].includes(n.p - o.p) && n.v < o.v * 0.62 && n.t > o.t - 0.06 && n.t < o.t + o.d)) };
    },
    // soundfont2: which instruments a SoundFont holds, and the recordings behind one of them
    async font(m) {
      if (m.file) { const S = SoundFont2.SoundFont2 || SoundFont2; RUN.sf = new S(new Uint8Array(m.file)); return { list: RUN.sf.presets.map((p, i) => ({ i, name: p.header.name.replace(/\0.*/, '').trim() || 'No name', bank: p.header.bank, program: p.header.preset })).filter(p => p.bank !== 128).sort((a, b) => a.bank - b.bank || a.program - b.program) }; }
      const P = RUN.sf.presets[m.pick], Z = [], span = (z, g) => (g && g[44] && g[44].range) || { lo: 0, hi: 127 }, LIMIT = 30e6;
      for (const pz of P.zones) for (const z of pz.instrument.zones) {
        const pg = Object.assign({}, P.globalZone && P.globalZone.generators, pz.generators), ig = Object.assign({}, pz.instrument.globalZone && pz.instrument.globalZone.generators, z.generators), A = (pz.keyRange || { lo: 0, hi: 127 }), B = z.keyRange || (pz.instrument.globalZone && pz.instrument.globalZone.keyRange) || { lo: 0, hi: 127 }, lo = Math.max(A.lo, B.lo), hi = Math.min(A.hi, B.hi); if (lo > hi || !z.sample) continue;
        const va = span(pz, pg), vb = span(z, ig), v = (k, d) => (ig[k] ? ig[k].value : d) + (pg[k] ? pg[k].value : 0), own = (k, d) => ig[k] ? ig[k].value : d, sec = (k, d) => Math.pow(2, Math.min(5000, Math.max(-12000, v(k, d))) / 1200), h = z.sample.header, root = own(58, -1) >= 0 ? own(58, -1) : h.originalPitch > 127 ? 60 : h.originalPitch;
        const loop = [1, 3].includes(own(54, 0) & 3), la = h.startLoop + own(2, 0) + 32768 * own(45, 0), lb = h.endLoop + own(3, 0) + 32768 * own(50, 0), tune = v(51, 0) * 100 + v(52, 0) + h.pitchCorrection + 1200 * Math.log2(h.sampleRate / m.rate);
        Z.push({ lo, hi, loud: Math.max(va.lo, vb.lo) <= 96 && Math.min(va.hi, vb.hi) >= 96, pan: v(17, 0), s: z.sample, off: own(0, 0) + 32768 * own(4, 0), root, ct: -tune, la, lb: loop && lb - la > 8 && la >= 0 && lb <= z.sample.data.length ? lb : 0, gain: Math.pow(10, -Math.max(0, v(48, 0)) * 0.4 / 200), att: sec(34, -12000), hold: sec(35, -12000), dec: sec(36, -12000), sus: Math.max(0, Math.min(1000, v(37, 0))) / 10, scale: Math.max(0, Math.min(1200, v(56, 100))) / 100 });
      }
      // one recording for each key: the one meant for a firmly played note, and its other half when it was recorded in stereo
      const keep = []; for (const z of [...Z.filter(z => z.loud), ...Z.filter(z => !z.loud)]) { const q = keep.find(o => o.lo <= z.hi && z.lo <= o.hi); if (!q) keep.push(z); else if (!q.other && q.lo === z.lo && q.hi === z.hi && q.root === z.root && q.pan * z.pan < 0 && Math.abs(q.pan - z.pan) > 500 && q.s.data.length === z.s.data.length) q.other = z; }
      if (!keep.length) throw new Error('that instrument has no recordings in it'); const at = new Map(), wide = keep.some(z => z.other); let n = 0; for (const z of keep) { const k = z.s.header.start + '/' + (z.other ? z.other.s.header.start : ''); if (!at.has(k)) { at.set(k, [n, z]); n += z.s.data.length + 8; } z.at = at.get(k)[0]; } if (n > LIMIT) throw new Error('that instrument is too big: ' + Math.round(n / 5e5) + ' MB');
      const chans = [new Float32Array(n)]; if (wide) chans.push(new Float32Array(n)); let top = 1e-6; for (const [o, z] of at.values()) { const pair = z.other ? (z.pan < 0 ? [z.s, z.other.s] : [z.other.s, z.s]) : [z.s, z.s]; chans.forEach((c, k) => { const d = pair[k].data; for (let i = 0; i < d.length; i++) c[o + i] = d[i] / 32768; }); }
      for (const z of keep) { let p = 0; const d = z.s.data; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); top = Math.max(top, p / 32768 * z.gain); }
      return { chans, map: keep.sort((a, b) => a.root - b.root).map(z => [z.root, +z.ct.toFixed(2), z.at + z.off, z.s.data.length - z.off, z.lb ? z.la - z.off : 0, z.lb ? z.lb - z.off : 0, z.lo, z.hi, +(z.gain * 0.5 / top).toFixed(5), +z.att.toFixed(4), +z.hold.toFixed(4), +z.dec.toFixed(4), +z.sus.toFixed(1), z.scale]) };
    },
    // libFLAC: every sample comes back exactly as it went in, in about half the room
    async flac(m) {
      if (m.start) { if (!Flac.isReady()) await new Promise(r => Flac.on('ready', r)); const out = [], e = Flac.create_libflac_encoder(m.rate, m.n, 24, 5, m.total || 0, false, 0); if (!e || Flac.init_encoder_stream(e, b => { out.push(b.slice()); }, () => { })) throw new Error('FLAC could not start'); RUN.enc = { e, out, n: m.n }; return {}; }
      const E = RUN.enc; if (m.b) { m.pcm = new Int32Array(m.b.length / 3); for (let i = 0, o = 0; i < m.pcm.length; i++, o += 3) m.pcm[i] = (m.b[o] | m.b[o + 1] << 8 | m.b[o + 2] << 16) << 8 >> 8; } if (m.pcm) { if (!Flac.FLAC__stream_encoder_process_interleaved(E.e, m.pcm, m.pcm.length / E.n)) throw new Error('FLAC stopped'); return { parts: E.out.splice(0) }; }
      Flac.FLAC__stream_encoder_finish(E.e); Flac.FLAC__stream_encoder_delete(E.e); return { parts: E.out.splice(0) };
    },
  };
  let line = Promise.resolve();
  self.onmessage = e => { const m = e.data; line = line.then(async () => { try { const r = await RUN[kind](m, at => self.postMessage({ id: m.id, at })); self.postMessage({ id: m.id, done: r }, (r.chans || []).map(c => c.buffer)); } catch (x) { self.postMessage({ id: m.id, error: String(x && x.message || x) }); } }); };
}
