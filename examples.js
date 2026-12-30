// Finished pieces to open and take apart. Each one leans on a different part of Phantascope, and is built here from the
// same layers, scores, and tracks that a person would use. The recordings are in examples/audio (see examples/CREDITS.md).
function PHANTASCOPE_EXAMPLES(T) {
  'use strict';
  const { D, MX, layer, base, picture, region, plain, newId } = T;
  const file = name => { const s = atob(PHANTASCOPE_AUDIO[name]), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return new Blob([b], { type: 'audio/mpeg' }); };
  const read = name => T.decode(file(name), 600);
  // a curve over time, written in the slider's own units: [share of the length, value]
  const curve = (l, k, pts) => { const s = D.ENGINES[l.type].params.find(p => p.k === k); (l.auto = l.auto || {})[k] = pts.map(([t, v]) => [t, s.log ? Math.log(v / s.min) / Math.log(s.max / s.min) : (v - s.min) / (s.max - s.min)]); return l; };
  const clipLayer = (type, sname, p, o) => { const l = layer(type, p, o); l.sname = sname; return l; };
  // one Sound lab block. pics: [picture key, start, length, lowest, highest, more]
  function lab(name, layers, o) {
    o = o || {}; const p = base(layers, Object.assign({ on: !!(o.pics && o.pics.length) }, o.sigil), o.space, o.master, o.dur);
    p.images = (o.pics || []).map(([key, start, len, fLow, fHigh, more]) => picture(key, Object.assign({ start, len, fLow, fHigh }, more)));
    if (o.paint) Object.assign(p.paint, o.paintSet); if (o.wear) Object.assign(p.wear, o.wear); p.filmStart = o.at || 0;
    return region(Object.assign({ name, track: o.track || 0, stale: true, b: { patch: p, images: Object.fromEntries(p.images.map(q => [q.key, T.imgStore.get(q.key)])), paint: o.paint || null } }, o.region));
  }
  const clip = (name, s, at, o) => { const src = newId(); T.keepAudio(src, s); const r = region(Object.assign({ kind: 'audio', name, src }, o)); r.b = plain(at, s.L.length / D.SR); return r; };
  const score = (name, at, s, o) => { s = Object.assign({ bpm: 72, bars: 4, beats: 4, inst: 'Grand piano', root: 9, scale: 'minor', seed: 7 }, T.defs(D.SCORE), s); const r = region(Object.assign({ kind: 'score', name, score: s, stale: true }, o)); r.b = plain(at, s.bars * s.beats * 60 / s.bpm); return r; };
  const tr = (name, role, o) => Object.assign(MX.track(name, role), o);
  const four = () => [tr('Dialogue', 'Dialogue'), tr('Music', 'Music'), tr('Effects', 'Effects'), tr('Ambience', 'Ambience')];
  const line = (t0, step, ps, d, v) => ps.map((p, i) => p == null ? null : ({ t: t0 + i * step, d: d || step * 0.95, p, v: v || 0.6 })).filter(Boolean);

  const LIST = [
    {
      id: 'moth', name: 'A moth in the static', room: 'lab', about: 'Three pictures hidden in wind and a soft choir of tones.', feature: 'Hidden pictures',
      tip: 'The dashed boxes are pictures turned into sound. Wherever a picture is bright, small bells are struck.',
      steps: [['Press Play to listen. Then press Reveal this mix and Play, and watch the pictures develop.', '#revealMix', 'Reveal this mix'], ['Drag a box to move a picture, or click another sample to add it.', '#samples'], ['Turn Chime down to hear the pictures hum instead, or Glow down to hide them deeper.', '#sigil']],
      async make() {
        const k = ['keyhole', 'moth', 'moon'].map(x => T.sampleKey(x));
        // far-off notes in the same scale carry the ear from one picture to the next, and the low tones swell under the moth
        const hum = layer('swarm', { freq: 55, law: 'harmonic', voices: 8, tilt: 1.5, motion: 0.5 }, { seed: 12, gain: -17 }), far = layer('bell', { freq: 523.25, ratio: 2, index: 0.8, ring: 4, soft: 0.03, strikes: 0.8, spread: 0.75, width: 0.9 }, { seed: 2091, gain: -17 }), g = D.COMMON.find(p => p.k === 'gain');
        hum.auto = { gain: [[0, -20], [0.3, -18], [0.5, -10], [0.7, -17], [1, -22]].map(([t, v]) => [t, (v - g.min) / (g.max - g.min)]) };
        return { reels: [lab('A moth in the static', [layer('wind', { pitch: 300, howl: 0.45, gust: 0.5, speed: 0.35, dark: 0.7 }, { seed: 3, gain: -15 }), hum, far],
          { dur: 18, region: { loose: true }, pics: [[k[0], 0.4, 4, 500, 9000, { fit: 1 }], [k[1], 4.4, 6.4, 500, 9000, { fit: 1 }], [k[2], 9.9, 4.2, 500, 9000, { fit: 1 }]], sigil: { glow: 0.95, chime: 1, wet: 0.4, carve: 0.35, harm: 0.2, scale: 'pentatonic', root: 55, jitter: 0.85, tilt: -5 }, space: { mix: 0.35, decay: 7 } })], tracks: four(), trk: 3 };
      }
    }, {
      id: 'backwards', name: 'The backwards voice', room: 'lab', about: 'A voice running in reverse, with words that only read correctly when the sound is played backwards.', feature: 'Reversed audio and hidden words',
      tip: 'The voice is a real recording played in reverse. The words are flipped to match, so turning the sound around makes both clear.',
      steps: [['Listen first. Then press Reveal this mix, Play it backwards, and Play.', '#revealMix', 'Reveal this mix'], ['Load your own recording into the Reverse layer, or record one.', '#layers .strip'], ['Type your own message here. Mirror flips it.', '#wordsForm']],
      async make() {
        const v = await read('darkness'), w = T.wordsKey('TOTAL / DARKNESS'); T.keepClip('Fourteen hours', [v.L]);
        return { reels: [lab('The backwards voice', [
          clipLayer('reverse', 'Fourteen hours', { ends: 'play once' }, { seed: 1, gain: -3 }), layer('swarm', { freq: 41, voices: 14, spread: 0.08, tilt: 1, motion: 0.5 }, { seed: 21, gain: -13 }), layer('resonator', { freq: 82, material: 'plate', decay: 9, bow: 0.35, strikes: 0.15 }, { seed: 5, gain: -18 })],
          { dur: 10, region: { loose: true }, pics: [[w, 2.4, 5, 2500, 12000, { flip: true }]], sigil: { glow: 0.6, carve: 0.6, harm: 0, jitter: 0.8, smear: 0.05 }, space: { mix: 0.3, decay: 6 } })], tracks: four(), trk: 3 };
      }
    }, {
      id: 'machine', name: 'Machine that dreams', room: 'lab', about: 'Pendulums, a cellular automaton, and bells, with their settings drawn as curves so nothing stays still.', feature: 'Math engines and curves',
      tip: 'Every sound here is an equation. The lit wavy buttons mark sliders that move by themselves along a curve.',
      steps: [['Click a lit wave beside a slider to see its curve, then drag the points.', '#layers .ctl .auto[aria-pressed=true]'], ['Press Play and watch the pendulums draw.', '#scope'], ['The small dagger beside a name explains the math.', '#layers button.dagger']],
      async make() {
        const h = layer('harmono', { freq: 110, rx: 2, ry: 3, second: 0.12, r2: 5 }, { seed: 4, gain: -12, fin: 0.15, fout: 0.3 }), a = layer('automaton', { rule: 110, cells: 20, rate: 1.5, freq: 110, scale: 'pentatonic', glide: 0.9, tilt: 1.4 }, { seed: 8, gain: -13, fin: 0.35, fout: 0.25 }), b = layer('bell', { freq: 220, ratio: 2.76, index: 1.2, ring: 6, soft: 0.09, strikes: 0.6, spread: 0.8 }, { seed: 15, gain: -10 });
        const loud = (l, pts) => { l.auto = l.auto || {}; const g = D.COMMON.find(p => p.k === 'gain'); l.auto.gain = pts.map(([t, v]) => [t, (v - g.min) / (g.max - g.min)]); };
        curve(h, 'detune', [[0, 0.1], [0.45, 0.5], [0.65, 2], [1, 0.1]]); curve(a, 'rate', [[0, 0.8], [0.55, 3.5], [0.7, 3.5], [1, 0.6]]); curve(b, 'index', [[0, 0.4], [0.6, 1.8], [1, 0.3]]);
        // each one steps forward in turn, so the ear gets a rest
        loud(h, [[0, -12], [0.25, -15], [0.4, -24], [0.62, -13], [0.8, -26], [1, -40]]); loud(a, [[0, -40], [0.22, -24], [0.45, -13], [0.66, -14], [0.85, -28], [1, -40]]);
        return { reels: [lab('Machine that dreams', [h, a, b], { dur: 26, region: { loose: true }, space: { mix: 0.4, decay: 6, damp: 0.6 }, master: { fout: 0.12 } })], tracks: four(), trk: 3 };
      }
    }, {
      id: 'whales', name: 'Whales, by hand', room: 'lab', about: 'Calls painted onto the spectrogram with a brush, then sung by a throat.', feature: 'Painting sound',
      tip: 'Each call is one brush stroke. Throat gives it the overtones and the growl of a living thing. Nothing here was recorded.',
      steps: [['Pick the Brush and draw a call of your own. Higher up is higher pitch.', '[data-tool=brush]'], ['Open Paint: Throat adds the overtones, Growl the roughness. Turn Throat to 0 to hear the bare strokes.', '#paint'], ['Cut paints silence. Erase rubs strokes out.', '[data-tool=brush]']],
      async make() {
        const LEN = 32, paint = T.painting(dab => {
          // one call: [seconds from its start, pitch, strength], joined by smooth lines
          const call = (at, size, pts) => { for (let i = 0; i + 1 < pts.length; i++) { const [t0, f0, a0] = pts[i], [t1, f1, a1] = pts[i + 1], n = Math.max(6, Math.ceil(Math.max((t1 - t0) * 60, Math.abs(Math.log2(f1 / f0)) * 40))); for (let k = 0; k <= n; k++) { const u = k / n, e = u * u * (3 - 2 * u); dab((at + t0 + (t1 - t0) * u) / LEN, f0 * Math.pow(f1 / f0, e), size, a0 + (a1 - a0) * u); } } };
          const swoop = (at, a) => call(at, 5, [[0, 880, a * 0.15], [0.5, 560, a * 0.4], [1.15, 345, a * 0.7], [1.45, 390, a], [1.65, 640, a], [2.1, 610, a * 0.7], [2.5, 590, a * 0.1]]);
          const flick = (at, a, to) => call(at, 5, [[0, 520, a * 0.4], [0.15, 600, a], [0.4, 700, a], [0.55, to, a * 0.9], [1.1, to * 0.98, a * 0.5], [1.5, to * 0.96, a * 0.1]]);
          const moan = (at, len, a, f) => call(at, 5, [[0, f * 1.35, a * 0.2], [len * 0.25, f * 1.08, a * 0.7], [len * 0.7, f * 0.96, a], [len * 0.93, f * 0.92, a], [len, f * 1.6, a * 0.6]]);
          const arch = (at, a) => call(at, 4, [[0, 560, a * 0.2], [0.35, 860, a * 0.8], [0.8, 1010, a], [1.4, 880, a * 0.7], [1.9, 690, a * 0.1]]);
          const whoop = (at, a) => call(at, 5, [[0, 270, a * 0.5], [0.12, 380, a], [0.3, 1150, a * 0.7], [0.36, 1300, a * 0.2]]);
          swoop(1, 0.75); flick(4.3, 0.7, 930); arch(6.6, 0.3); moan(8.6, 1.9, 0.75, 185); arch(11, 0.35); swoop(13.2, 0.65); whoop(16.2, 0.6);
          moan(17.6, 2.4, 0.8, 250); whoop(20.4, 0.65); arch(21.2, 0.35); moan(22.6, 2, 0.75, 170); flick(25.2, 0.6, 990); swoop(27.2, 0.5);
        });
        return { reels: [lab('Whales, by hand', [layer('wind', { pitch: 130, howl: 0.1, gust: 0.5, speed: 0.15, dark: 1 }, { seed: 6, gain: -27 })], { dur: LEN, region: { loose: true }, paint, paintSet: { throat: 1, growl: 0.65, wet: 0.24, level: 1.2, width: 0.6 }, space: { mix: 0.25, decay: 3.2, size: 2, damp: 0.8 } })], tracks: four(), trk: 3 };
      }
    }, {
      id: 'canon', name: 'Canon for piano and glass', room: 'score', about: 'Four short parts. The glass plays the piano\'s tune four bars late, and it still fits.', feature: 'Writing music',
      tip: 'This is a canon: one melody chasing itself over the same four chords. Each part is its own score on the timeline.',
      steps: [['Press Play to hear all four parts. Turn off With the song to hear the piano alone.', '#withSong', null, 'score'], ['Pick a Transform: turn the tune upside down, or answer it as another canon.', '#roomScore', null, 'score'], ['All four parts are laid out in Arrange, where you can move and mix them.', '#arrScroll', null, 'arrange'], ['Got a better bass line in your head? Click Bass on the shelf and press Play live. Turn off Keep old notes, start from bar 5, and play it over the whole song.', '#shelf', null, 'score']],
      async make() {
        const o = null, A1 = [69, 72, 76, 74, 72, 71, 72, o, 77, 76, 72, 69, 72, o, 74, 72, 76, 79, 76, 74, 72, 71, 72, 74, 71, o, 74, 71, 67, 69, 71, o], B1 = [64, o, 69, o, 71, 72, o, 71, 65, o, 69, o, 72, 69, o, 65, 67, o, 72, o, 71, 67, o, 64, 67, o, 71, o, 74, 71, 67, 68];
        const roots = [45, 41, 48, 43], chords = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]], bar = 4, s = { bpm: 88, bars: 13, root: 9, scale: 'minor' }, strings = [], bass = [];
        for (let b = 0; b < 12; b++) { for (const p of chords[b % 4]) strings.push({ t: b * bar, d: 3.9, p, v: 0.32 + 0.15 * Math.sin(Math.PI * b / 12) }); }
        // the bass builds: two plain bars, then a syncopated figure as the glass comes in, then sixteenths that walk into each chord
        const third = { 45: 48, 41: 45, 48: 52, 43: 47 }, walk = { 45: [48, 47, 45, 43], 41: [41, 43, 45, 47], 48: [52, 50, 47, 45], 43: [43, 47, 43, 44] };
        for (let b = 2; b < 12; b++) {
          const R = roots[b % 4], put = (t, d, p, v) => bass.push({ t: b * bar + t, d, p, v }), full = b % 4 !== 0;
          if (b < 4) { put(0, 2.4, R, 0.6); put(2.5, 1.3, R, 0.42); continue; }
          put(0, 0.65, R, 0.66); put(0.75, 0.2, R, 0.36); put(1, 0.4, R + 7, 0.46); put(1.75, 0.2, R, 0.38); put(2, 0.45, R + 12, 0.54);
          if (full) { put(2.5, 0.2, R + 7, 0.4); put(2.75, 0.2, third[R], 0.36); walk[R].forEach((p, i) => put(3 + i * 0.25, 0.22, p, 0.42 + i * 0.05)); } else { put(2.75, 0.2, R + 7, 0.36); put(3, 0.45, third[R], 0.48); put(3.5, 0.22, walk[R][2], 0.42); put(3.75, 0.22, walk[R][3], 0.46); }
        }
        strings.push(...[57, 60, 64].map(p => ({ t: 48, d: 4, p, v: 0.3 }))); bass.push({ t: 48, d: 4, p: 45, v: 0.55 });
        const piano = [...line(0, 0.5, A1, 0.7, 0.55), ...line(16, 0.5, B1, 0.9, 0.5), ...line(32, 0.5, A1, 0.7, 0.6), { t: 48, d: 4, p: 69, v: 0.5 }, { t: 48, d: 4, p: 57, v: 0.4 }], glass = [...line(16, 0.5, A1.map(p => p && p + 12), 0.7, 0.42), ...line(32, 0.5, B1.map(p => p && p + 12), 0.9, 0.42), { t: 48, d: 4, p: 88, v: 0.35 }];
        return { tempo: { on: true, bpm: 88, beats: 4, at: 0 }, reels: [score('Piano', 0, { ...s, notes: piano }, { track: 0 }), score('Glass, four bars late', 0, { ...s, inst: 'Glass', attack: 0.05, release: 1.2, notes: glass }, { track: 1 }), score('Strings', 0, { ...s, inst: 'Strings', attack: 0.7, release: 1.5, notes: strings }, { track: 2 }), score('Bass', 0, { ...s, inst: 'Double bass', release: 0.12, loose: 0.08, notes: bass }, { track: 3 })],
          tracks: [tr('Piano', 'Music', { send: -16 }), tr('Glass', 'Music', { gain: -3, send: -12, pan: 0.3 }), tr('Strings', 'Music', { gain: -7, send: -12 }), tr('Bass', 'Music', { gain: -8 })], mix: { size: 3.5 }, trk: 0, focus: 0 };
      }
    }, {
      id: 'tape', name: 'The damaged tape', room: 'arrange', about: 'A voice buried in mains hum and hiss, waiting for you to rescue it.', feature: 'Repairing a recording',
      tip: 'The hum and hiss were added on purpose. The clip is already selected, so its repair tools are open below.',
      steps: [['Press Play and hear how bad it is. Then click "Hum 60 Hz".', '#roomArrange .inspect'], ['Set Noise to about 0.7 and click Reduce.', '#roomArrange .inspect'], ['Now put it somewhere: down a phone, through a wall, on an old radio.', '#roomArrange .inspect'], ['The clean original is further along, muted. Compare it with yours.', '#arrScroll']],
      async make() {
        const v = await read('darkness'), pad = Math.round(1.2 * D.SR), n = v.L.length + pad * 2, L = new Float32Array(n); let q = 12345;
        for (let i = 0; i < n; i++) { q = (q * 16807) % 2147483647; const t = i / D.SR * Math.PI * 2; L[i] = (v.L[i - pad] || 0) * 0.8 + (q / 2147483647 - 0.5) * 0.045 + 0.05 * Math.sin(60 * t) + 0.035 * Math.sin(120 * t + 1) + 0.025 * Math.sin(180 * t + 2) + 0.012 * Math.sin(300 * t); }
        return { reels: [clip('Damaged tape', { L, R: null }, 0, { track: 0 }), clip('Clean original', v, 12, { track: 0, mute: true })], tracks: four(), marks: [{ t: 12, name: 'Clean original', note: 'Unmute it to compare' }], trk: 0, focus: 0 };
      }
    }, {
      id: 'gold', name: 'The gold train', room: 'mix', about: 'A short sound film about a real train robbery in 1855: narration, train, rain, heartbeat, and music.', feature: 'Mixing and delivering a film',
      tip: 'Everything comes together here. The music and the train step back whenever the narrator speaks.',
      steps: [['Press Play, then set Duck to 0 on the Music strip to hear why it is there.', '#roomMix', null, 'mix'], ['Try an effect on the narrator, or switch Speakers to 5.1 surround.', '#speakers', null, 'mix'], ['A keyhole is hidden in the heartbeat. Double-click that block to find it.', '#arrScroll', null, 'arrange'], ['When you like it, Export measures it and writes the finished file.', '#exportFilm', null, 'deliver']],
      async make() {
        const say = await Promise.all([1, 2, 3, 4, 5, 6].map(i => read('gold-' + i))), rain = await read('rain'), clock = await read('clock'), key = T.sampleKey('keyhole'), at = [3.5, 14.5, 23.5, 30.5, 42, 51.25];
        T.keepClip('Rain', [rain.L]); T.keepClip('Clock', [clock.L]);
        const beat = layer('pulse', { steps: 8, hits: 3, rate: 4, pitch: 62, ring: 0.16, tone: 0.55 }, { seed: 2, gain: -5 }), rail = layer('pulse', { steps: 8, hits: 5, rot: 1, rate: 4, pitch: 640, ring: 0.03, tone: 0.1 }, { seed: 3, gain: -17 }); for (const l of [beat, rail]) curve(l, 'rate', [[0, 2.2], [0.3, 9], [0.8, 9.5], [1, 3]]);
        const heart = curve(layer('heart', { bpm: 70, unease: 0.1 }, { seed: 7, gain: -4 }), 'bpm', [[0, 62], [0.75, 118], [1, 70]]);
        const M = { bpm: 60, bars: 17, root: 2, scale: 'minor' }, pad = [[38, 50, 57], [38, 50, 58], [36, 48, 55], [38, 50, 57], [34, 46, 53], [36, 48, 57], [33, 45, 52], [34, 46, 53], [33, 45, 52]], low = [];
        pad.forEach((c, i) => c.forEach(p => low.push({ t: i * 7, d: i === 8 ? 6 : 7.2, p, v: 0.4 + (i > 2 && i < 6 ? 0.15 : 0) })));
        for (const p of [38, 50, 57]) low.push({ t: 62, d: 5.8, p, v: 0.45 });   // home, once the story is over
        const keys = [...line(1, 1, [74, null, 69], 2, 0.4), ...line(12, 1, [74, 77, 76, null, 69], 1.8, 0.42), ...[62, 65, 69, 65, 62, 65, 70, 65, 62, 65, 69, 65, 62, 65, 58, 62, 65, 62, 58, 62, 67, 62, 58, 62, 65, 62, 58, 62, 60, 64, 67, 64, 60, 64].map((p, i) => ({ t: 21 + i / 2, d: 0.9, p, v: 0.3 + 0.18 * Math.sin(Math.PI * Math.min(1, i / 33)) })), { t: 38, d: 3.5, p: 69, v: 0.4 }, ...line(39, 1, [81, null, 77, 76], 1.8, 0.4), ...line(50.5, 1, [74, 69, 65, 62], 3, 0.34), ...line(62, 0.75, [74, 69, 65], 3, 0.4), { t: 64.5, d: 3.5, p: 62, v: 0.42 }, { t: 64.5, d: 3.5, p: 50, v: 0.36 }];
        const reels = say.map((s, i) => clip(['All right', 'The train starts', 'The first safe', 'Hiding', 'Dover', 'Home again'][i], s, at[i], { track: 0, fo: 0.05 }));
        reels.push(score('Low strings', 0, { ...M, inst: 'Strings', attack: 0.9, release: 2, tone: 0.3, notes: low }, { track: 1, fi: 1.5, fo: 2 }), score('Piano', 0, { ...M, inst: 'Grand piano', release: 1.2, notes: keys }, { track: 1 }),
          lab('Station clock', [clipLayer('clip', 'Clock', { ends: 'loop' }, { seed: 1, gain: 0 })], { dur: 12, at: 0, track: 2, space: { mix: 0.25, decay: 2 }, region: { fi: 1, fo: 1.5 } }),
          lab('Departure bell', [layer('bell', { freq: 587, ratio: 1.41, index: 3, ring: 2.5, strikes: 2.2, spread: 0 }, { seed: 9 })], { dur: 5, at: 11.3, track: 2, space: { mix: 0.4, decay: 4 }, master: { fout: 3 }, region: { gain: -6 } }),
          lab('Heartbeat, with a keyhole', [heart, layer('whisper', { crowd: 2, rate: 3, voice: 0, gaps: 0.4 }, { seed: 17, gain: -20 })], { dur: 15, at: 27, track: 2, pics: [[key, 5.5, 4, 1200, 10000]], sigil: { glow: 0.35, carve: 0.3, harm: 0.2, jitter: 0.8 }, space: { mix: 0.2, decay: 3 }, region: { fi: 1.5, fo: 1.5 } }),
          lab('Train', [beat, rail, layer('wind', { pitch: 240, howl: 0.35, gust: 0.4, speed: 0.8, dark: 0.7 }, { seed: 4, gain: -13 })], { dur: 40, at: 13.5, track: 3, space: { mix: 0.18, decay: 2 }, region: { fi: 4, fo: 4 } }),
          lab('Rain on the roof', [clipLayer('clip', 'Rain', { ends: 'loop' }, { seed: 1, gain: -3 })], { dur: 69, at: 0, track: 4, space: { mix: 0.1 }, region: { fi: 1.5, fo: 4 } }));
        return { reels, tracks: [tr('Narrator', 'Dialogue', { cut: 80, thr: -26, ratio: 3, make: 3, gain: -2, send: -28 }), tr('Music', 'Music', { gain: -15, duck: 6, send: -21 }), tr('Effects', 'Effects', { gain: -13, duck: 3, send: -24 }), tr('Train', 'Ambience', { gain: -13, duck: 5 }), tr('Rain', 'Ambience', { gain: -13, duck: 3 })],
          mix: { size: 2.5 }, trk: 0, marks: [{ t: 13.5, name: 'Train leaves', note: '' }, { t: 27, name: 'In the dark', note: 'Keep this quiet' }, { t: 51, name: 'Gone', note: '' }], out: { target: 'Web and video sites (−14 LUFS)', rate: 48000, stems: false, title: 'The gold train' } };
      }
    }
  ];
  return LIST;
}
