// Every pattern on every shape of light, the flash limit, and the exact bytes sent to LED controllers. Runs without a browser.
global.LUMI_PATTERNS = require('../lights/patterns.js');
const E = require('../lights/engine.js'), S = require('../lights/sound.js')();
let bad = 0;
const ok = (n, p, x) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', n, p || x === undefined ? '' : JSON.stringify(x)); };
const rate = 44100, [L] = S.tune(rate), T = S.analyse(L, rate);
ok('finds the tempo of the test tune', Math.abs(T.bpm - 118) < 0.5, T.bpm);
const beat = 60 / 118, off = [...T.beats].slice(8, -8).map(t => Math.abs(t / beat - Math.round(t / beat)) * beat);
ok('beats land within 40 ms', off.every(v => v < 0.04), Math.max(...off));
ok('the first beat of the bar is found', Math.abs((T.beats[T.down + 40] / beat) % 4 - 4) < 0.1 || (T.beats[T.down + 40] / beat) % 4 < 0.1);
const at = t => { const i = Math.min(T.n - 1, Math.floor(t * 60)), f = { bands: Float32Array.from(T.bands.subarray(i * 48, i * 48 + 48), v => v / 255), n: [...T.hits.slice(i * 3, i * 3 + 3)], wave: L.subarray(Math.round(t * rate), Math.round(t * rate) + 512) }; for (const k of ['kick', 'snare', 'hat', 'bass', 'mid', 'high', 'level', 'pitch']) f[k] = T[k][i]; f.beatN = Math.floor(t / beat); f.beat = (t / beat) % 1; f.bar = (t / beat / 4) % 1; f.pulse = Math.exp(-f.beat * 4); return f; };
const pals = n => E.lut(E.SCHEMES[n]), dark = [], broken = [], slow = [], still = [];
for (const F of [{ shape: 'Grid', w: 16, h: 16 }, { shape: 'Grid', w: 8, h: 32 }, { shape: 'Grid', w: 64, h: 64 }, { shape: 'Strip', n: 60 }, { shape: 'Ring', n: 24 }]) {
  const G = E.geometry(F);
  for (const p of LUMI_PATTERNS) {
    if (p.id === 'words') continue;
    const l = E.layer(p.id, p.id === 'picture' ? { img: { w: 2, h: 2, d: Buffer.from(Array(16).fill(255)).toString('base64') } } : {}), k = E.look('x', 'Dusk', [l]), P = E.player(G), out = new Float32Array(G.N * 3); global.atob = s => Buffer.from(s, 'base64').toString('binary');
    let sum = 0, nan = false, diff = 0, last = null; const t0 = performance.now();
    for (let i = 0; i < 90; i++) { P.draw(k, at(30 + i / 30), 1 / 30, pals, out); let s = 0; for (const v of out) { if (!(v >= 0 && v <= 255)) nan = true; s += v; } sum += s / out.length; if (last != null) diff += Math.abs(s / out.length - last); last = s / out.length; }
    const name = `${p.name} on ${F.shape} ${G.W}x${G.H}`; if (nan) broken.push(name); if (sum / 90 < 2) dark.push(name + ' ' + (sum / 90).toFixed(2)); if (diff / 90 < 0.05 && p.id !== 'picture') still.push(name); const ms = (performance.now() - t0) / 90; if (ms > 9) slow.push(name + ' ' + ms.toFixed(1) + 'ms');
  }
}
ok('no pattern makes an impossible colour', !broken.length, broken); ok('every pattern lights up on every shape', !dark.length, dark); ok('every pattern moves', !still.length, still); ok('every pattern is quick enough', !slow.length, slow);
const strobe = hz => { const g = E.guard(), h = []; for (let i = 0; i < 300; i++) { const v = (i / 60 * hz) % 1 < 0.5 ? 255 : 0, o = new Float32Array(48).fill(v); g(o, 1 / 60); h.push((o[0] / 255) ** 2.2); } let n = 0, up = false, lo = 1, worst = 0; const at = []; h.forEach((v, i) => { if (!up) { lo = Math.min(lo, v); if (v > lo + 0.1) { up = true; at.push(i / 60); } } else if (v < 0.5) { up = false; lo = v; } }); for (const a of at) worst = Math.max(worst, at.filter(b => b >= a && b < a + 0.98).length); return worst; };
ok('a strobe is held to three flashes a second', strobe(10) <= 3 && strobe(5) <= 3 && strobe(2) === 2, [strobe(10), strobe(5), strobe(2)]);
const a = E.adalight(Uint8Array.from([1, 2, 3, 4, 5, 6]));
ok('USB frames follow Adalight', [...a].join() === '65,100,97,0,1,' + (0 ^ 1 ^ 0x55) + ',1,2,3,4,5,6', [...a]);
const big = Uint8Array.from({ length: 1024 * 3 }, (_, i) => i % 251), D = E.ddp(big, 5); let back = []; for (const p of D) { const v = new DataView(p.buffer); if (v.getUint32(5) !== back.length || v.getUint16(9) !== p.length - 11 || p[0] !== 2) bad++; back.push(...p.slice(11)); }
ok('Wi-Fi frames follow DDP and fit one packet each', back.length === big.length && back.every((v, i) => v === big[i]) && D.every(p => p.length <= 1428) && D.map(p => p[1] & 1).join() === '0,0,1' && D.every(p => p[1] >> 6 === 1), D.map(p => [p.length, p[1]]));
const G = E.geometry({ shape: 'Grid', w: 3, h: 2 }), px = Uint8Array.from({ length: 18 }, (_, i) => Math.floor(i / 3)), w = o => [...E.wire(px, G, o)].filter((_, i) => i % 3 === 0).join('');
ok('wiring orders are right', w({}) === '012345' && w({ zigzag: true }) === '012543' && w({ corner: 'Bottom right' }) === '543210' && w({ columns: true, zigzag: true }) === '034125' , [w({}), w({ zigzag: true }), w({ corner: 'Bottom right' }), w({ columns: true, zigzag: true })]);
const white = new Float32Array(256 * 3).fill(255); ok('the power limit holds', E.amps(white) > 15 && E.amps(E.bytes(white, { limit: 2 })) <= 2.03, [E.amps(white), E.amps(E.bytes(white, { limit: 2 }))]);
// themes: the same rules on songs with different shapes
const TH = require('../lights/themes.js'), looks = E.starters(), th = TH.starters(looks), kinds = ['calm', 'mid', 'big', 'hit'];
ok('every ready-made theme finds all its looks', th.every(t => t.calm.length && t.mid.length && t.big.length && t.hit.length), th.map(t => kinds.map(k => t[k].length).join()));
const songOf = x => { const t = S.analyse(x, rate); return { T: t, beats: [...t.beats], down: t.down, meter: 4, dur: x.length / rate }; }, plan = x => TH.plan(th[0], songOf(x)), P1 = plan(L), mood = (P, t) => { let m = ''; for (const s of P) if (s.t <= t) m = s.mood; return m; };
ok('a song visits quiet, steady and big looks', ['calm', 'mid', 'big'].every(k => P1.some(s => s.mood === k)), P1.map(s => s.t.toFixed(0) + s.mood));
const P2 = plan(L.map(v => v * 0.2)), agree = Array.from({ length: 70 }, (_, t) => mood(P1, t) === mood(P2, t)).filter(Boolean).length; ok('a quiet recording is treated like a loud one', agree >= 63, agree);
const flip = plan(L.slice().reverse()); ok('a different song gets a different plan', flip.map(s => s.t.toFixed(1) + s.look).join() !== P1.map(s => s.t.toFixed(1) + s.look).join());
ok('looks change on bar lines', P1.slice(1).every(s => { const b = s.t / beat; return Math.abs(b - Math.round(b)) < 0.1; })); ok('nothing changes twice in one bar', P1.every((s, i) => !i || s.t - P1[i - 1].t > beat * 3.5));
const flat = new Float32Array(rate * 30).map((_, i) => 0.3 * Math.sin(i * 0.05) * Math.exp(-((i / rate * 2) % 1) * 5)), F2 = plan(flat); ok('a steady song stays steady', F2.length && F2.filter(s => s.mood === 'mid').length >= F2.length - 1, F2.map(s => s.mood));
{ const go = TH.live(th[1]), seen = new Set(); let pal = 0; for (let i = 0; i < 74 * 60; i++) { const r = go(at(i / 60), 1 / 60); if (r) { seen.add(r.mood); if (r.pal) pal++; } } ok('live, it hears the same three moods', ['calm', 'mid', 'big'].every(k => seen.has(k)), [...seen]); ok('and grows its colours from the song', pal > 2 && new Set([0, 0.3, 0.6, 1].map(v => TH.grown(v, 0.5).join())).size === 4); }
{ let n = 0; for (const t of th) for (const k of kinds) for (const i of t[k]) if (!looks.some(l => l.id === i)) n++; ok('no theme points at a missing look', !n); }
process.exitCode = bad ? 1 : 0;
