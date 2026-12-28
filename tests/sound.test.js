// The sound making on its own, without a browser.
const DSP = require('../dsp.js');
const D = DSP();
let failed = 0;
const ok = (name, pass, extra) => {
  if (!pass) failed++;
  console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : JSON.stringify(extra));
};
const defs = ps => Object.fromEntries(ps.map(p => [p.k, p.def]));
const level = x => {
  let s = 0,
    bad = 0;
  for (const v of x) {
    if (!isFinite(v)) bad++;
    s += v * v;
  }
  return { bad, db: 10 * Math.log10(s / x.length + 1e-12) };
};

// the recorded instruments need a browser to unpack them: see instruments.test.js
for (const inst of Object.keys(D.INST).filter(i => !D.RECORDED[i])) {
  const p = 57;
  const score = {
    bpm: 120,
    bars: 1,
    beats: 4,
    root: 9,
    scale: 'minor',
    seed: 7,
    ...defs(D.SCORE),
    inst,
    notes: [
      { t: 0, d: 1, p, v: 0.7 },
      { t: 2, d: 1, p, v: 0.7 },
    ],
  };
  const a = D.job({ job: 'score', score }),
    b = D.job({ job: 'score', score }),
    l = level(a.L);
  ok(inst + ' sounds', !l.bad && l.db > -50, l);
  ok(
    inst + ' is the same every time',
    a.L.every((v, i) => v === b.L[i]),
  );
}
// notes that change must not thump (movement too low to hear) or be squashed at the top
for (const inst of ['Choir', 'Theremin']) {
  const notes = [69, 57, 76, 60, 72, 64].flatMap((p, i) => [0, 4, 7].map(q => ({ t: i / 2, d: 0.6, p: p + q, v: 0.9 })));
  const { L } = D.job({ job: 'score', score: { bpm: 120, bars: 1, beats: 4, root: 9, scale: 'minor', seed: 7, ...defs(D.SCORE), inst, notes } });
  let y = 0,
    z = 0,
    low = 0,
    top = 0,
    a = 1 - Math.exp((-2 * Math.PI * 12) / D.SR);
  for (const v of L) {
    y += a * (v - y);
    z += a * (y - z);
    low = Math.max(low, Math.abs(z));
    top = Math.max(top, Math.abs(v));
  }
  ok(inst + ' does not thump', low < 0.004, low);
  ok(inst + ' is not overloaded', top <= 0.8501, top);
}
const n = 16384,
  x = new Float32Array(n),
  y = new Float32Array(n);
for (let i = 0; i < n; i++) x[i] = y[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / D.SR);
const s = D.spectro(x, y);
ok(
  'spectrogram has data',
  Object.values(s).some(v => v && v.length > 100),
);
process.exitCode = failed ? 1 : 0;
