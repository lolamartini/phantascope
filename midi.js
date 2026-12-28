// Reading and writing standard MIDI files. Times are in beats, loudness runs from 0 to 1.
const PHANTASCOPE_MIDI = {
  // which of our instruments stands in for each of the 128 standard ones, and the other way round
  stand(g) { return g < 8 ? 'Grand piano' : g < 16 ? 'Harp' : g < 24 ? 'Strings' : g < 32 ? 'Harp' : g < 38 ? 'Double bass' : g < 40 ? 'Synth bass' : g === 46 ? 'Harp' : g < 52 ? 'Strings' : g < 55 ? 'Choir' : g < 56 ? 'Strings' : g < 64 ? 'Low brass' : g < 80 ? 'Strings' : g < 88 ? 'Theremin' : g === 92 ? 'Glass' : g < 96 ? 'Choir' : 'Grand piano'; },
  PROGRAM: { 'Grand piano': 0, Strings: 48, 'Double bass': 32, Harp: 46, Glass: 92, 'Low brass': 57, Choir: 52, Theremin: 80, 'Synth bass': 38 },
  read(buf) {
    const d = new DataView(buf), N = d.byteLength; let o = 0; const tag = () => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
    if (N < 14 || tag() !== 'MThd') throw Error('That is not a MIDI file.');
    const div = d.getInt16(12); if (div <= 0) throw Error('That MIDI file counts in film frames, not beats, and cannot be opened.'); o = 8 + d.getUint32(4);
    const vlq = () => { let v = 0, b; do { b = d.getUint8(o++); v = v << 7 | b & 127; } while (b & 128); return v; }, parts = []; let bpm = 0, sig = null, key = null, tempos = 0;
    for (let trk = 0; o + 8 <= N; trk++) {
      const id = tag(), end = Math.min(N, o + 8 + d.getUint32(o + 4)); o += 8; if (id !== 'MTrk') { o = end; trk--; continue; }
      let t = 0, run = 0, name = ''; const ch = new Map(), prog = new Array(16).fill(0), held = new Map(), ped = new Array(16).fill(false), wait = new Map();
      const chan = c => { if (!ch.has(c)) ch.set(c, { program: prog[c], drum: c === 9, notes: [] }); return ch.get(c); }, off = k => { const L = held.get(k), n = L && L.shift(); if (n) n.d = Math.max(0.03, t / div - n.t); };
      try {
        while (o < end) {
          t += vlq(); let st = d.getUint8(o); if (st & 128) o++; else st = run; if (st < 240) run = st; const c = st & 15, k = st & 240;
          if (st === 255) {
            const m = d.getUint8(o++), n = vlq(), text = () => new TextDecoder().decode(new Uint8Array(buf, o, n)).replace(/[\0-\x1f]/g, '').trim();
            if (m === 3 && !name) name = text(); else if (m === 0x51 && n === 3) { tempos++; if (!bpm) bpm = 6e7 / (d.getUint8(o) << 16 | d.getUint16(o + 1)); } else if (m === 0x58 && !sig) sig = [d.getUint8(o), 1 << d.getUint8(o + 1)]; else if (m === 0x59 && !key) key = [d.getInt8(o), d.getUint8(o + 1)];
            o += n; if (m === 0x2f) break;
          } else if (st === 240 || st === 247) { const n = vlq(); o += n; } else if (k === 144 || k === 128) {
            const p = d.getUint8(o++), v = d.getUint8(o++), id = c * 128 + p;
            if (k === 144 && v) { if (wait.has(id)) { off(id); wait.delete(id); } const n = { t: t / div, d: 0.25, p, v: v / 127 }; chan(c).notes.push(n); if (!held.has(id)) held.set(id, []); held.get(id).push(n); } else if (ped[c] && c !== 9) wait.set(id, 1); else off(id);
          } else if (k === 176) { const a = d.getUint8(o++), v = d.getUint8(o++); if (a === 64) { ped[c] = v >= 64; if (!ped[c]) for (const id of [...wait.keys()]) if (id >> 7 === c) { off(id); wait.delete(id); } } } else if (k === 192) { prog[c] = d.getUint8(o++); if (ch.has(c) && !ch.get(c).notes.length) ch.get(c).program = prog[c]; } else if (k === 208) o++; else if (k === 160 || k === 224) o += 2; else throw Error('damaged');
        }
      } catch (e) { if (!ch.size) throw Error('That MIDI file is damaged.'); }   // keep what could be read
      for (const id of held.keys()) while (held.get(id).length) off(id);
      for (const [c, x] of ch) if (x.notes.length) parts.push(Object.assign(x, { name: name && ch.size > 1 ? `${name} ${c + 1}` : name })); o = end;
    }
    let beats = 4, k = 1; if (sig && sig[0]) { const q = sig[0] * 4 / sig[1]; if (Number.isInteger(q)) beats = q; else { beats = sig[0]; k = sig[1] / 4; } } beats = Math.min(12, beats); bpm = (bpm || 120) * k; if (k !== 1) for (const p of parts) for (const n of p.notes) { n.t *= k; n.d *= k; }
    while (bpm > 240) { bpm /= 2; for (const p of parts) for (const n of p.notes) { n.t /= 2; n.d /= 2; } } while (bpm < 30) { bpm *= 2; for (const p of parts) for (const n of p.notes) { n.t *= 2; n.d *= 2; } }
    return { bpm: Math.round(bpm * 100) / 100, beats, key: key && { root: ((key[0] * 7 + (key[1] ? 9 : 0)) % 12 + 12) % 12, scale: key[1] ? 'minor' : 'major' }, parts, tempos };
  },
  write({ bpm, beats, parts }) {
    const DIV = 480, out = [], be = (n, b) => Array.from({ length: b }, (_, i) => n >>> 8 * (b - 1 - i) & 255), vlq = n => { const r = [n & 127]; while (n >>= 7) r.unshift(n & 127 | 128); return r; }, str = s => [...s].map(c => c.charCodeAt(0));
    const track = ev => { ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let t = 0; const b = []; for (const [at, , data] of ev) { b.push(...vlq(at - t)); for (const x of data) b.push(x); t = at; } b.push(0, 255, 47, 0); return [...str('MTrk'), ...be(b.length, 4), ...b]; };
    const chunks = [track([[0, 0, [255, 81, 3, ...be(Math.round(6e7 / bpm), 3)]], [0, 0, [255, 88, 4, beats, 2, 24, 8]]])]; let ch = 0;
    for (const p of parts) {
      const c = p.drum ? 9 : ch; if (!p.drum) { ch = (ch + 1) % 16; if (ch === 9) ch = 10; } const nm = [...new TextEncoder().encode(p.name)], ev = [[0, 0, [255, 3, ...vlq(nm.length), ...nm]]]; if (!p.drum) ev.push([0, 0, [192 | c, p.program || 0]]);
      for (const n of p.notes) { const a = Math.max(0, Math.round(n.t * DIV)), b = Math.max(a + 1, Math.round((n.t + n.d) * DIV)); ev.push([a, 2, [144 | c, n.p, Math.max(1, Math.min(127, Math.round(127 * n.v)))]], [b, 1, [128 | c, n.p, 0]]); } chunks.push(track(ev));
    }
    out.push(...str('MThd'), ...be(6, 4), ...be(1, 2), ...be(chunks.length, 2), ...be(DIV, 2)); for (const c of chunks) for (const x of c) out.push(x); return new Uint8Array(out);
  }
};
