(() => {
  'use strict';
  const D = PHANTASCOPE_DSP(), SR = D.SR, COMMON = D.COMMON, MAXLEN = 300, MX = PHANTASCOPE_MIX(D.SR);
  const $ = s => document.querySelector(s);
  // every drawing takes its colors from the chosen look, which lives in style.css
  const C = {}, LOOKS = { velvet: ['Velvet', [[0, 0], [0.32, 62, 26, 78], [0.56, 168, 58, 108], [0.76, 246, 130, 104], [0.91, 255, 214, 160], [1, 255, 250, 236]]], fog: ['Fog', [[0, 0], [0.32, 66, 48, 112], [0.56, 122, 96, 186], [0.76, 206, 150, 214], [0.91, 252, 212, 226], [1, 255, 252, 250]]], tide: ['Tide', [[0, 0], [0.32, 10, 62, 82], [0.56, 24, 132, 138], [0.76, 118, 204, 170], [0.91, 250, 228, 160], [1, 255, 252, 236]]], moss: ['Moss', [[0, 0], [0.32, 50, 66, 30], [0.56, 122, 132, 44], [0.76, 222, 164, 72], [0.91, 250, 220, 160], [1, 255, 252, 238]]], xray: ['X-ray', [[0, 0], [0.3, 16, 42, 52], [0.55, 52, 104, 116], [0.75, 128, 178, 184], [0.9, 206, 232, 230], [1, 250, 255, 250]]] };
  const LUT = new Uint8Array(768), prefs = (() => { try { return JSON.parse(localStorage.getItem('eidolon-prefs')) || {}; } catch (e) { return {}; } })(), keepPrefs = () => { try { localStorage.setItem('eidolon-prefs', JSON.stringify(prefs)); } catch (e) { } };
  function setLook(k) {
    if (!LOOKS[k]) k = 'velvet'; document.documentElement.dataset.look = k; const cs = getComputedStyle(document.documentElement), rgb = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)), al = x => { const q = rgb(x); return a => `rgba(${q},${a})`; };
    for (const n of ['well', 'pencil', 'ink', 'hot', 'edge', 'dim', 'live', 'wave', 'core', 'score']) C[n] = cs.getPropertyValue('--c-' + n).trim(); C.i = al(C.ink); C.w = al(C.well); C.l = al(C.live); C.p = al(C.pencil);
    const st = LOOKS[k][1].map(a => a.length === 2 ? [0, ...rgb(C.well)] : a); for (let i = 0; i < 256; i++) { const u = i / 255; let j = 0; while (u > st[j + 1][0]) j++; const a = st[j], b = st[j + 1], t = (u - a[0]) / (b[0] - a[0]); for (let c = 0; c < 3; c++) LUT[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * t; }
  }
  setLook(prefs.look);
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
    e.append(...kids.filter(x => x != null)); return e;
  };
  const defs = ps => Object.fromEntries(ps.map(p => [p.k, p.def]));
  let uid = 1, patch = null, selImg = 0, result = null, view = 'log';
  const imgStore = new Map();   // key -> data URL of each loaded picture
  const clips = new Map();      // file name -> sample key, so reopened scenes find their audio again

  const layer = (type, p, o) => Object.assign({ id: uid++, type, seed: (Math.random() * 1e9) | 0, mute: false, solo: false, gain: -6, fin: 0, fout: 0, p: Object.assign(defs(D.ENGINES[type].params), p) }, o);
  const picture = (key, o) => Object.assign({ id: uid++, key, start: 3, len: 10, fLow: 400, fHigh: 9000, invert: false }, o);
  const curPic = () => patch && patch.images.find(q => q.id === selImg);
  const base = (layers, sigil, space, master, dur, pic) => {
    dur = dur || 16; pic = Object.assign({ start: 0.2, len: 0.6 }, pic);
    const c = curPic();
    return {
      v: 2, dur, filmStart: 0, layers,
      images: [picture(c ? c.key : 'eye', Object.assign({}, pic, { start: pic.start * dur, len: pic.len * dur }))],
      sigil: Object.assign(defs(D.SIGIL), { on: true, seed: 7 }, sigil),
      paint: Object.assign(defs(D.PAINT), { on: true }), shape: { on: true, pts: [], shift: 0 }, wear: defs(D.WEAR),
      space: Object.assign(defs(D.SPACE), space), master: Object.assign(defs(D.MASTER), master)
    };
  };

  const SCENES = {
    'Cellar door': () => base([
      layer('swarm', { freq: 49, voices: 16, spread: 0.1, drift: 0.5, motion: 0.7 }, { seed: 11 }),
      layer('resonator', { freq: 73, decay: 6, bow: 0.6, strikes: 0.25, warp: 0.15 }, { seed: 23, gain: -9 }),
      layer('endless', { speed: -3, detune: 0.4 }, { seed: 5, gain: -14 })
    ], { root: 49 }),
    'Descent': () => base([
      layer('endless', { speed: -7, density: 2, detune: 0.8, dark: 0.3 }, { seed: 3 }),
      layer('logistic', { rate: 90, r0: 3.3, r1: 3.99, tremor: 0.5 }, { seed: 9, gain: -16, fin: 0.3 })
    ], { on: false }, { decay: 10, mix: 0.45 }, { drive: 0.25 }, 20),
    'Dead channel': () => base([
      layer('automaton', { rule: 30, rate: 9, scale: 'octatonic', freq: 110, glide: 0.15 }, { seed: 2, gain: -8 }),
      layer('attractor', { system: 'rossler', speed: 2, base: 60, bite: 0.8, range: 2.5 }, { seed: 4, gain: -10 }),
      layer('logistic', { rate: 6000, r0: 3.6, r1: 4, smooth: 0 }, { seed: 6, gain: -26 })
    ], { jitter: 1, harm: 0, glow: 0.8, carve: 0.6, smear: 0.1 }, { mix: 0.15, decay: 2 }, {}, 12, { fLow: 900, fHigh: 14000 }),
    'Butterfly': () => base([
      layer('attractor', { voices: 5, butterfly: 1e-5, speed: 0.5, range: 1, base: 165, bite: 0.1 }, { seed: 8 }),
      layer('swarm', { freq: 41, law: 'golden', voices: 9, tilt: 1.2 }, { seed: 12, gain: -12 })
    ], { on: false }, { decay: 12, mix: 0.5, size: 2 }, {}, 24),
    'Something in the walls': () => base([
      layer('whisper', { crowd: 5, rate: 3.5, voice: 0.15, gaps: 0.35 }, { seed: 31, gain: -8 }),
      layer('heart', { bpm: 52, unease: 0.3 }, { seed: 7, gain: -6 }),
      layer('resonator', { freq: 55, decay: 8, bow: 0.7, strikes: 0.1 }, { seed: 19, gain: -14 })
    ], { glow: 0.6, carve: 0.5, jitter: 0.6 }, { decay: 9, mix: 0.4 }, {}, 24),
    'Storm cellar': () => base([
      layer('wind', { pitch: 380, howl: 0.85, gust: 0.8, speed: 0.5 }, { seed: 3, gain: -6 }),
      layer('crackle', { rate: 9, heavy: 0.7, size: 0.0008 }, { seed: 14, gain: -16 }),
      layer('bell', { freq: 98, ratio: 1.41, index: 6, ring: 9, strikes: 0.12, spread: 0.3 }, { seed: 22, gain: -12 })
    ], { glow: 0.5, carve: 0.4 }, { decay: 11, mix: 0.45 }, {}, 28),
    'Procession': () => base([
      layer('pulse', { steps: 16, hits: 5, rate: 3, pitch: 52, ring: 0.3, tone: 0.9 }, { seed: 2, gain: -6 }),
      layer('bell', { freq: 147, ratio: 2.76, index: 4, ring: 7, strikes: 0.3, spread: 0.6 }, { seed: 9, gain: -13 }),
      layer('whisper', { crowd: 7, rate: 1.4, voice: 0.6, pitch: 70, size: 1.3, gaps: 0.2 }, { seed: 17, gain: -11 })
    ], { glow: 0.5, carve: 0.3, scale: 'phrygian' }, { decay: 8, mix: 0.4 }, {}, 24),
    'Last broadcast': () => { const p = base([
      layer('whisper', { crowd: 2, rate: 4.5, voice: 0.5, pitch: 120, gaps: 0.45 }, { seed: 40, gain: -7 }),
      layer('crackle', { rate: 60, heavy: 0.4, hiss: 0.5 }, { seed: 41, gain: -18 }),
      layer('logistic', { rate: 3000, r0: 3.7, r1: 3.99 }, { seed: 42, gain: -30 })
    ], { glow: 0.7, jitter: 0.9, harm: 0 }, { decay: 2, mix: 0.12 }, {}, 20, { fLow: 1500, fHigh: 9000 }); Object.assign(p.wear, { wow: 0.5, flutter: 0.45, age: 0.6, drop: 0.5, hiss: 0.35 }); return p; },
    'Only the image': () => base([], { glow: 1, carve: 0, harm: 0.75, scale: 'pentatonic', jitter: 0.2 }, { mix: 0.3 }, {}, 12, { start: 0.05, len: 0.9, fLow: 200, fHigh: 12000 })
  };

  // ---------- worker ----------
  let worker = null; const assetLog = [];
  const jobs = new Map(); let jobN = 0;
  // one-off work for the worker: play a score, treat a clip
  // recorded instruments are unpacked the first time a score needs them
  const instruments = new Map();
  const fontOf = name => film && film.fonts && film.fonts[name];
  async function fontBank(f) {
    const b = clipBlobs.get(f.key) || await idb.get('c:' + f.key); if (!b) throw new Error('the recordings of that instrument are missing. Open its SoundFont again'); clipBlobs.set(f.key, b);
    const chans = await Promise.all(b.map(async x => new Float32Array(await x.arrayBuffer()))); sendAsset({ type: 'asset', kind: 'inst', key: f.key, map: f.map, chans }); return { map: f.map, chans };
  }
  function instrument(name) {
    const f = fontOf(name); if (f) { if (!instruments.has(f.key)) { const p = fontBank(f); instruments.set(f.key, p); p.catch(() => instruments.delete(f.key)); } return instruments.get(f.key); } if (!D.INST[D.RENAMED[name] || name]) return Promise.reject(new Error(`the instrument ${name} is missing`));
    const k = D.RECORDED[D.RENAMED[name] || name]; if (!k) return Promise.resolve(null);
    if (!instruments.has(k)) instruments.set(k, (async () => {
      const s = atob(PHANTASCOPE_INSTRUMENTS[k]), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
      const a = await decode(new Blob([b]), 600), map = PHANTASCOPE_INSTRUMENTS.map[k], chans = [a.L, a.R || a.L]; sendAsset({ type: 'asset', kind: 'inst', key: k, map, chans }); return { map, chans };
    })().catch(e => { instruments.delete(k); throw e; }));
    return instruments.get(k);
  }
  async function ask(m) { if (m.job === 'score') { await instrument(m.score.inst); const f = fontOf(m.score.inst); if (f) m = Object.assign({}, m, { score: Object.assign({}, m.score, { bank: f.key }) }); } return post(m); }
  function post(m) { return new Promise((res, rej) => { m = Object.assign({ type: 'job', id: ++jobN }, m); jobs.set(m.id, { m, done: o => o.error ? rej(new Error(o.error.split('\n')[0])) : res(o) }); if (worker) worker.postMessage(m); else setTimeout(() => runHere(m), 10); }); }
  function runHere(m) { let o; try { o = D.job(m); } catch (e) { o = { error: String(e) }; } const j = jobs.get(m.id); jobs.delete(m.id); if (j) j.done(o); }
  function fallback() { if (!worker) return; worker = null; assetLog.forEach(m => D.setAsset(m)); [...jobs.values()].forEach(j => runHere(j.m)); busy = false; go(); }
  try {
    worker = new Worker(URL.createObjectURL(new Blob(['(' + PHANTASCOPE_DSP.toString() + ')().serve()'], { type: 'text/javascript' })));
    worker.onmessage = e => { if (e.data.job) { const j = jobs.get(e.data.job); jobs.delete(e.data.job); if (j) j.done(e.data); } else if (e.data.progress) { if (busy && room === 'lab') status(e.data.progress + '…', true); } else onResult(e.data); };
    worker.onerror = fallback;
  } catch (e) { worker = null; }
  function sendAsset(m) {
    const i = assetLog.findIndex(a => a.kind === m.kind && a.key === m.key); if (i >= 0) assetLog.splice(i, 1);
    assetLog.push(m); if (worker) worker.postMessage(m); else D.setAsset(m);
  }

  let busy = false, dirty = false, req = 0, timer = 0;
  function schedule() { changes++; if (film) film.reels[film.cur].stale = true; save(); clearTimeout(timer); timer = setTimeout(go, patch.dur > 60 ? 450 : 80); }
  function go(stems) {
    if (busy) { if (!stems) dirty = true; return; }
    busy = true; (room === 'lab' && status('Rendering…', true));
    const msg = { type: 'render', id: ++req, patch: JSON.parse(JSON.stringify(patch)), stems: !!stems };
    if (!stems) sent = { id: req, pk: film.reels[film.cur].id, at: changes };
    if (worker) worker.postMessage(msg);
    else setTimeout(() => { let o; try { o = D.render(msg.patch, msg.stems); } catch (e) { o = { error: String(e) }; } o.id = msg.id; onResult(o); }, 20);
  }
  const over0 = pk => pk > 1.0001 ? `Peaks are ${(20 * Math.log10(pk)).toFixed(1)} dB too loud and will clip: lower some layer levels` : '';
  function onResult(r) {
    busy = false;
    if (r.error) status('Render failed: ' + r.error.split('\n')[0]);
    else if (r.stems) {
      keepStems(r);
    } else {
      if (sent && sent.id === r.id && sent.at === changes && !swapping && film.reels[film.cur].id === sent.pk) { keepAudio(sent.pk, r); film.reels[film.cur].stale = false; save(); buildFilm(); refilm(); }
      if (!dirty) recordHistory();
      result = r; r.avg = avgSpec(r); drawShape(); if (!reveal) { drawSpec(); if (EV.t1 - EV.t0 < 1) respecSoon(); } swapAudio();
      { const say = [omen, over0(r.peak)].filter(Boolean).join('. '), was = $('#status'); omen = ''; if (room === 'lab' ? say || was.classList.contains('busy') : /^Rendering/.test(was.textContent)) status(room === 'lab' ? say : ''); }   // a sound finishing in the background must not wipe a message
    }
    if (dirty) { dirty = false; go(); }
    else if (!r.stems) waiters = waiters.filter(w => w.need > r.id || (w.res(), false));
  }
  function status(t, on) { const s = $('#status'); s.textContent = t; s.classList.toggle('busy', !!on); clearTimeout(status.t); if (t && !on) status.t = setTimeout(() => { s.textContent = ''; }, 7000 + t.length * 60); }   // old news clears itself

  // ---------- persistence ----------
  const usedImages = () => Object.fromEntries(patch.images.filter(q => imgStore.has(q.key)).map(q => [q.key, imgStore.get(q.key)]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const snapshotReel = () => ({ patch: clone(patch), images: usedImages(), paint: paintURLs(), view: { t0: EV.t0, t1: EV.t1, f0: EV.f0, f1: EV.f1, mode: view, shape: !$('#shapeBox').hidden } });
  function bundle() { return JSON.stringify(Object.assign({ phantascope: 1 }, snapshotReel()), null, 1); }

  // ---------- film: sounds arranged on tracks, kept in the browser's own storage ----------
  let omen = '';
  const stash = [], keepReel = () => { stash.push(snapshotReel()); if (stash.length > 20) stash.shift(); $('#back').hidden = false; };
  let film = null, persistT = 0, waiters = [], exporting = false, swapping = false, changes = 0, sent = null;
  // the browser storage keeps the app's first name, so that work already kept in a browser is still found
  const idb = {
    db: null,
    open() { return new Promise(res => { try { const r = indexedDB.open('eidolon', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { idb.db = r.result; res(true); }; r.onerror = () => res(false); } catch (e) { res(false); } }); },
    get(k) { return new Promise(res => { if (!idb.db) return res(null); try { const r = idb.db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch (e) { res(null); } }); },
    set(k, v, sorry) { if (!idb.db) return; try { idb.db.transaction('kv', 'readwrite').objectStore('kv').put(v, k).transaction.onabort = () => status(sorry || 'This browser has run out of room to keep the project. Use Save project to keep a copy.'); } catch (e) { } },
    keys() { return new Promise(res => { if (!idb.db) return res([]); try { const r = idb.db.transaction('kv').objectStore('kv').getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => res([]); } catch (e) { res([]); } }); },
    del(k) { if (!idb.db) return; try { idb.db.transaction('kv', 'readwrite').objectStore('kv').delete(k); } catch (e) { } }
  };
  const audio = new Map();   // sound id -> samples, held as blobs so a long film does not sit in memory
  const newId = () => 'p' + Date.now().toString(36) + ((Math.random() * 1e6) | 0).toString(36);
  function storeCurrent() { if (film && patch && !swapping) film.reels[film.cur].b = snapshotReel(); }
  let histT = 0;
  function save() { storeCurrent(); clearTimeout(persistT); persistT = setTimeout(() => { idb.set('film', film); keepVersion(); }, 700); setDirty(true); clearTimeout(histT); histT = setTimeout(recordFilm, 350); }
  // a copy of the arrangement every few minutes, so that a bad evening can be taken back
  let verAt = Date.now(), verKey = ''; const VERMAX = 12;
  const soundsOf = f => f.reels.flatMap(r => [r.src || r.id, r.orig && r.orig.src]).filter(Boolean), clipsOf = f => f.reels.flatMap(r => r.b && r.b.patch ? r.b.patch.layers.map(l => l.sname) : []).concat(Object.values(f.fonts || {}).map(q => q.key)).filter(Boolean);
  async function keepVersion(now) {
    if (!film || !patch || swapping || exporting || film.reels.some(r => !r.b) || (!now && Date.now() - verAt < 240000)) return; const k = JSON.stringify([film.tracks, film.mix, film.reels]); if (k === verKey) return; verKey = k; verAt = Date.now();
    idb.set('v:' + verAt, clone(film)); const all = (await idb.keys()).filter(x => /^v:/.test(x)).sort(); for (const x of all.slice(0, Math.max(0, all.length - VERMAX))) idb.del(x);
  }
  let unsaved = false; function setDirty(v) { unsaved = v; $('#saveFilm').classList.toggle('unsaved', v); $('#saveFilm').title = v ? 'There are changes since the last saved file. Ctrl+S saves too' : 'One file holding the whole project, sound included. Ctrl+S saves too'; }
  let saveT = 0; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 600); };
  // Everything on the timeline is a region: a Sound lab sound (no kind), an imported 'audio' clip, or a 'score'.
  // Each has a source of some length; cutL and cutR hide its ends, fi and fo fade it.
  const isLab = r => !r.kind, aud = r => audio.get(r.src || r.id);
  const pOf = i => i === film.cur && patch && !swapping ? patch : film.reels[i].b.patch;
  const rStart = i => pOf(i).filmStart + (film.reels[i].cutL || 0), rLen = i => Math.max(0.02, pOf(i).dur - (film.reels[i].cutL || 0) - (film.reels[i].cutR || 0)), rEnd = i => rStart(i) + rLen(i);
  const onFilm = () => film.reels.map((r, i) => i).filter(i => !film.reels[i].loose);
  const filmSpan = () => { let a = Infinity, b = 0; for (const i of onFilm()) { a = Math.min(a, rStart(i)); b = Math.max(b, rEnd(i)); } return [a === Infinity ? 0 : a, b]; };
  const filmSynced = p => p.layers.some(l => (l.type === 'reverse' || l.type === 'clip') && l.p.sync === 'timeline time');
  const MAXTR = 32;
  function tidyFilm(f) {
    f.reels.forEach(r => { r.id = r.id || newId(); r.track = r.track || 0; r.gain = r.gain || 0; for (const k of ['cutL', 'cutR', 'fi', 'fo']) r[k] = r[k] || 0; if (r.b) r.b.patch.filmStart = r.b.patch.filmStart || 0;
      if (r.kind === 'score' && r.made !== 2) { r.made = 2; r.stale = true; r.score.inst = D.RENAMED[r.score.inst] || r.score.inst; } if (r.b && r.b.patch.sigil) { const p = r.b.patch; p.sigil = Object.assign(defs(D.SIGIL), p.sigil); p.paint = Object.assign(defs(D.PAINT), p.paint); } });
    f.cur = Math.min(f.cur || 0, f.reels.length - 1); if (f.reels[f.cur].kind) f.cur = Math.max(0, f.reels.findIndex(isLab));
    if (!f.tracks) f.tracks = Array.from({ length: Math.max(...f.reels.map(r => r.track)) + 1 }, (_, i) => MX.track('Track ' + (i + 1), 'Effects'));
    while (f.tracks.length <= Math.max(...f.reels.map(r => r.track))) f.tracks.push(MX.track('Track ' + (f.tracks.length + 1), 'Effects'));
    f.tracks = f.tracks.map(t => Object.assign(MX.track(t.name, t.role), t)); f.mix = Object.assign(MX.mix(), f.mix); f.marks = f.marks || []; f.fps = f.fps || 24; f.trk = Math.min(f.trk || 0, f.tracks.length - 1);
    return f;
  }
  function keepAudio(id, r) {
    const n = r.L.length, W = Math.max(300, Math.round(n / SR * 40)), wave = new Float32Array(W);
    for (let x = 0; x < W; x++) { let m = 0; const a = Math.floor(x / W * n), b = Math.floor((x + 1) / W * n), st = Math.max(1, ((b - a) / 200) | 0); for (let i = a; i < b; i += st) { const v = Math.max(Math.abs(r.L[i]), r.R ? Math.abs(r.R[i]) : 0); if (v > m) m = v; } wave[x] = m; }
    const L = new Blob([r.L]), e = { L, R: r.R && r.R !== r.L ? new Blob([r.R]) : L, n, wave }; audio.set(id, e); idb.set('a:' + id, e); return e;
  }
  const pull = async e => { const [a, b] = await Promise.all([e.L.arrayBuffer(), e.R.arrayBuffer()]); return [new Float32Array(a), new Float32Array(b)]; };
  // your own recordings used inside Sound lab layers are kept too, so they come back with the project
  const clipBlobs = new Map();
  function keepClip(name, chans) { const b = chans.map(c => new Blob([c])); clipBlobs.set(name, b); idb.set('c:' + name, b); }
  async function wakeClips(p) {
    for (const l of p.layers) if (l.sname && !clips.has(l.sname)) {
      const b = clipBlobs.get(l.sname) || await idb.get('c:' + l.sname); if (!b) continue; clipBlobs.set(l.sname, b);
      const key = 's' + (uid++), chans = await Promise.all(b.map(async x => new Float32Array(await x.arrayBuffer()))); sendAsset({ type: 'asset', kind: 'sample', key, chans }); clips.set(l.sname, key);
    }
  }

  // the arrangement: a ruler, track headers, and one block per region
  const nameBox = h('input', { type: 'text', id: 'reelName', 'aria-label': 'Name of the selected block' }), levelBox = h('div', { id: 'pkLevel' });
  let TRH = 44, arrZoom = 1, pps = 10, filmPos = 0, fp = null, limiter = null, sel = new Set(), rides = false; const RUL = 22;
  // bars and beats on the timeline, counted from the start of the music; and one stretch that can be played round and round
  const beatLen = () => 60 / film.tempo.bpm, gridStep = min => { const b = beatLen(), B = b * film.tempo.beats; return b * pps >= min ? b : [1, 2, 4, 8, 16, 32].map(k => k * B).find(x => x * pps >= min) || 64 * B; };
  const looping = () => film.loop && film.loop.on && film.loop.b - film.loop.a > 0.05 ? film.loop : null;
  const selI = () => { const id = [...sel].pop(); return id ? film.reels.findIndex(r => r.id === id) : -1; };
  const tcf = t => { const F = Math.round(Math.max(0, t) * film.fps), f = Math.round(film.fps), s = Math.floor(F / f), p = x => String(x).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(F % f)}`; };
  // frames only matter when there is a video to line up with
  const tenths = t => tc(Math.floor(t)) + '.' + Math.floor(t % 1 * 10), clockAt = t => film.vname ? tcf(t) : tenths(t);
  const colOf = r => { if (r.kind === 'audio') return MX.RCOL[film.tracks[r.track].role]; if (r.kind === 'score') return C.score; const p = r.id === film.reels[film.cur].id && patch ? patch : r.b.patch; return p.layers[0] ? D.ENGINES[p.layers[0].type].color : C.dim; };
  const KIND = r => r.kind === 'audio' ? 'Clip' : r.kind === 'score' ? 'Score' : 'Sound';
  function buildFilm() {
    const sc = $('#arrScroll'), box = $('#arr'), end = Math.max(filmSpan()[1], suite ? suite.videoLength() : 0), span = Math.max(30, end * 1.12), W = Math.max(200, sc.clientWidth - 2) * arrZoom, T = film.tracks;
    pps = W / span; box.textContent = ''; box.style.width = W + 'px'; box.style.height = RUL + T.length * TRH + 'px';
    const heads = $('#heads'); heads.textContent = ''; heads.append(h('div', { class: 'corner', style: `height:${RUL}px` }, h('button', { id: 'addTrack', class: 'mini', title: 'Add a track at the bottom', onclick: () => suite.addTrack() }, '+ Track')));
    T.forEach((t, k) => {
      const tg = (key, txt, tip) => h('button', { class: 'mini' + (t[key] ? ' on' : ''), title: tip, 'aria-pressed': !!t[key], onclick: e => { e.stopPropagation(); t[key] = !t[key]; mixChanged(); buildFilm(); } }, txt);
      heads.append(h('div', { class: 'head' + (k === film.trk ? ' on' : ''), style: `height:${TRH}px;--acc:${MX.RCOL[t.role]}`, title: `${t.name}, ${t.role}. Click to choose where new sounds land, double-click to rename, drag up or down to move the track`, onpointerdown: e => headDown(e, k) }, h('strong', {}, t.name), tg('mute', 'M', 'Mute this track'), tg('solo', 'S', 'Hear only this track')));
      box.append(h('div', { class: 'lane' + (k === film.trk ? ' on' : ''), style: `top:${RUL + k * TRH}px;height:${TRH}px` }));
    });
    // blocks that lie on top of each other share the height of the track, so each can still be reached; short overlaps are left alone as crossfades
    const row = new Map(); T.forEach((_, k) => { const L = onFilm().filter(i => film.reels[i].track === k).sort((a, b) => rStart(a) - rStart(b)); let grp = [], end = -1; const done = () => { const n = Math.min(3, Math.max(1, ...grp.map(g => g[1] + 1))); grp.forEach(g => row.set(g[0], [g[1] % 3, n])); };
      for (const i of L) { if (rStart(i) >= end) { done(); grp = []; } const hit = grp.filter(g => Math.min(rEnd(g[0]), rEnd(i)) - rStart(i) > 0.5 * Math.min(rLen(g[0]), rLen(i))).map(g => g[1]); let q = 0; while (hit.includes(q)) q++; grp.push([i, q]); end = Math.max(end, rEnd(i)); } done(); });
    for (const i of onFilm()) {
      const [rw, rn] = row.get(i), bh = (TRH - 6) / rn, r = film.reels[i], s = rStart(i), len = rLen(i), w = Math.max(6, len * pps), a = aud(r), on = sel.has(r.id), t = T[r.track];
      const el = h('div', { class: 'pk' + (on ? ' on' : '') + (room === 'lab' && i === film.cur ? ' cur' : '') + (r.stale || !a ? ' stale' : '') + (r.mute || t.mute ? ' muted' : ''), style: `left:${s * pps}px;top:${RUL + r.track * TRH + 3 + rw * bh}px;width:${w}px;height:${bh}px;--acc:${colOf(r)}`, title: `${r.name}, ${tc(s)} to ${tc(s + len)}. Drag to move, drag an edge to trim, double-click to open`, role: 'button', 'aria-pressed': on, 'data-id': r.id, tabindex: 0 },
        h('canvas'), h('strong', {}, (r.kind === 'score' ? '♪ ' : r.kind ? '' : '◉ ') + r.name), h('i', { class: 'ed l' }), h('i', { class: 'ed r' }), w > 40 ? h('i', { class: 'fd l', title: 'Drag to fade in', style: `left:${r.fi * pps}px` }) : null, w > 40 ? h('i', { class: 'fd r', title: 'Drag to fade out', style: `right:${r.fo * pps}px` }) : null);
      el.onpointerdown = e => pkDown(e, r, el); el.ondblclick = () => openRegion(r);
      el.onkeydown = e => { if (e.key === 'Enter') openRegion(r); }; el.onfocus = () => { if (!sel.has(r.id) && el.matches(':focus-visible')) { choose(r.id); } };
      box.append(el);
    }
    if (rides) T.forEach((t, k) => box.append(rideLine(t, k, W)));
    box.append(h('div', { id: 'filmHead', style: `left:${filmPos * pps}px` })); dock(); buildShelf(); buildTray();
    viewArr(); topBar(); if (suite) suite.refresh();
  }
  // only what is on screen is drawn, so an hour of sound stays quick
  function viewArr() {
    const sc = $('#arrScroll'), box = $('#arr'), x0 = sc.scrollLeft, vw = sc.clientWidth, step = nice(Math.max(1 / pps * 90, 0.1)); if (!vw) return;
    box.querySelectorAll('.tick, .mk, .barline, .loopband').forEach(e => e.remove()); const T = film.tempo && film.tempo.on ? film.tempo : null;
    if (T) { const g = gridStep(9), big = gridStep(48), B = beatLen() * T.beats, lab = Math.max(B, big); for (let k = Math.ceil((x0 / pps - T.at) / g - 1e-6); T.at + k * g < (x0 + vw) / pps; k++) { const t = T.at + k * g; if (t < -1e-6) continue; const near = u => Math.abs(k * g / u - Math.round(k * g / u)) < 1e-4; box.prepend(h('span', { class: 'barline' + (near(B) ? ' bar' : ''), style: `left:${t * pps}px` })); if (near(lab) && k >= 0) box.prepend(h('span', { class: 'tick', style: `left:${t * pps}px` }, 1 + Math.round(k * g / B))); } }
    if (film.loop && film.loop.on) box.append(h('div', { class: 'loopband', title: 'This stretch repeats. Drag its ends, or drag the middle to move it', style: `left:${film.loop.a * pps}px;width:${Math.max(4, (film.loop.b - film.loop.a) * pps)}px`, onpointerdown: loopDown }, h('i', { class: 'l' }), h('i', { class: 'r' })));
    if (!T) for (let t = Math.floor(x0 / pps / step) * step; t * pps < x0 + vw; t += step) box.prepend(h('span', { class: 'tick', style: `left:${t * pps}px` }, step < 1 ? tc(Math.floor(t + 1e-6)) + '.' + Math.round((t + 1e-6) % 1 * 10) : tc(t)));
    for (const m of film.marks) box.append(h('button', { class: 'mk', style: `left:${m.t * pps}px`, title: `${tcf(m.t)} ${m.name}`, onclick: e => { e.stopPropagation(); goTo(m.t); } }, m.name));
    box.querySelectorAll('.pk').forEach(el => {
      const i = film.reels.findIndex(r => r.id === el.dataset.id), r = film.reels[i], a = r && aud(r), cv = el.firstChild; if (!a) return;
      const left = rStart(i) * pps, w = Math.max(6, rLen(i) * pps), v0 = Math.max(0, x0 - left - 200), v1 = Math.min(w, x0 + vw - left + 200); if (v1 <= v0) { cv.width = 1; return; }
      const cw = Math.max(2, Math.round(v1 - v0)), H = Math.round(el.offsetHeight) || TRH - 6; cv.width = cw; cv.height = H; cv.style.left = v0 + 'px'; cv.style.width = cw + 'px'; const g = cv.getContext('2d'), mid = H / 2 + (H > 30 ? 5 : 0), K = a.wave.length / (a.n / SR), gn = Math.min(4, Math.pow(10, r.gain / 20)); g.fillStyle = colOf(r);
      for (let x = 0; x < cw; x++) { const t = (v0 + x) / pps, k0 = Math.floor((t + r.cutL) * K), k1 = Math.max(k0, Math.floor((t + r.cutL + 1 / pps) * K)); let m = 0; for (let k = k0; k <= k1; k++) m = Math.max(m, a.wave[k] || 0); m = Math.min(1, m * gn * fadeAt(r, t, rLen(i))) * (H > 30 ? mid - 10 : mid - 2); g.fillRect(x, mid - m, 1, Math.max(1, 2 * m)); }
      if (r.fi || r.fo) { g.strokeStyle = C.i(.6); g.beginPath(); g.moveTo(-v0, H); g.lineTo(r.fi * pps - v0, 0); g.moveTo(w - r.fo * pps - v0, 0); g.lineTo(w - v0, H); g.stroke(); }
    });
  }
  function moveTrack(a, b) {
    if (exporting || a === b || b < 0 || b >= film.tracks.length) return; storeCurrent(); const order = film.tracks.map((_, i) => i); order.splice(b, 0, order.splice(a, 1)[0]); const to = order.map((_, i) => order.indexOf(i));
    film.tracks = order.map(i => film.tracks[i]); film.reels.forEach(r => { r.track = to[r.track] ?? r.track; }); film.trk = b; mixChanged(); buildFilm(); if (room === 'mix') suite.enter('mix'); refilm();
  }
  function renameTrack(k) {
    const t = film.tracks[k], el = $('#heads').querySelectorAll('.head')[k], n = el && el.querySelector('strong'); if (!n) return; const e = h('input', { type: 'text', value: t.name, 'aria-label': 'Track name' }); let done = false;
    const end = keep => { if (done) return; done = true; if (keep) t.name = e.value.trim() || t.name; save(); buildFilm(); if (room === 'mix') suite.enter('mix'); };
    e.onkeydown = ev => { if (ev.key !== 'Enter' && ev.key !== 'Escape') return; ev.preventDefault(); ev.stopPropagation(); end(ev.key === 'Enter'); }; e.onblur = () => end(true); n.replaceWith(e); setTimeout(() => { e.focus(); e.select(); });
  }
  function headDown(e, k) {
    if (e.button || exporting || e.target.closest('button, input')) return; const y0 = e.clientY, el = e.currentTarget, all = [...$('#heads').querySelectorAll('.head')]; let to = k, moved = false;
    const mv = ev => { const dy = ev.clientY - y0; if (!moved && Math.abs(dy) < 6) return; moved = true; to = Math.max(0, Math.min(all.length - 1, k + Math.round(dy / TRH))); el.classList.add('lifted'); el.style.transform = `translateY(${Math.max(-k, Math.min(all.length - 1 - k, dy / TRH)) * TRH}px)`; all.forEach((q, i) => { if (q !== el) q.style.transform = i > k && i <= to ? `translateY(${-TRH}px)` : i < k && i >= to ? `translateY(${TRH}px)` : ''; }); };
    const up = ev => { for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) window.removeEventListener(n, f); if (moved && to !== k && ev.type === 'pointerup') return moveTrack(k, to); if (ev.type === 'pointerup' && !moved) { film.trk = k; saveSoon(); } buildFilm(); if (moved || ev.type !== 'pointerup') return; const twice = headDown.k === k && performance.now() - headDown.t < 450; headDown.k = k; headDown.t = twice ? 0 : performance.now(); if (twice) renameTrack(k); };
    for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) window.addEventListener(n, f);
  }
  function loopDown(e) {
    if (e.button || exporting) return; e.stopPropagation(); const L = film.loop, a = L.a, b = L.b, x0 = e.clientX, c = e.target.className, el = e.currentTarget;
    const mv = ev => { const d = (ev.clientX - x0) / pps, sn = t => Math.max(0, snapTo(t, new Set(), ev.altKey)); if (c === 'l') L.a = Math.min(b - 0.1, sn(a + d)); else if (c === 'r') L.b = Math.max(a + 0.1, sn(b + d)); else { L.a = sn(a + d); L.b = L.a + b - a; } el.style.left = L.a * pps + 'px'; el.style.width = (L.b - L.a) * pps + 'px'; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); viewArr(); save(); refilm(); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function toggleLoop() {
    if (film.loop && film.loop.on) film.loop.on = false;
    else {
      const ix = onFilm().filter(i => sel.has(film.reels[i].id)), key = ix.map(i => film.reels[i].id).join(), T = film.tempo; let a, b;
      if (ix.length) { a = Math.min(...ix.map(rStart)); b = Math.max(...ix.map(rEnd)); } else if (film.loop) ({ a, b } = film.loop); else { a = filmPos; b = a + 8; if (T && T.on) { const B = beatLen() * T.beats; a = Math.max(0, T.at + Math.floor((a - T.at) / B + 1e-6) * B); b = a + 4 * B; } }
      film.loop = { on: true, a, b }; status('This stretch now repeats. Drag its ends above the tracks to change it.');
    }
    viewArr(); topBar(); save(); refilm();
  }
  function toggleTempo() {
    if (film.tempo && film.tempo.on) film.tempo.on = false;
    else {
      const L = onFilm().filter(i => film.reels[i].kind === 'score').sort((a, b) => rStart(a) - rStart(b)), i = L.find(i => sel.has(film.reels[i].id)) ?? L[0], T = Object.assign({ bpm: 100, beats: 4, at: 0 }, film.tempo, { on: true });
      if (i != null) { const q = film.reels[i].score; T.bpm = q.bpm; T.beats = q.beats; const B = 60 / q.bpm * q.beats, s = pOf(i).filmStart; T.at = s - Math.floor(s / B + 1e-6) * B; if (T.at < 1e-4) T.at = 0; } film.tempo = T;
    }
    viewArr(); topBar(); save();
  }
  const fadeAt = (r, t, len) => { let g = 1; const a = Math.max(r.fi, r.cutL ? 0.004 : 0), b = Math.max(r.fo, r.cutR ? 0.004 : 0); if (t < a) g = Math.sin(Math.max(0, t / a) * Math.PI / 2); if (len - t < b) g *= Math.sin(Math.max(0, (len - t) / b) * Math.PI / 2); return g; };
  function topBar() {
    const i = selI(), r = film.reels[i]; nameBox.value = r ? r.name : '';
    for (const id of ['dupReel', 'delReel', 'muteReel']) $('#' + id).disabled = !r; $('#muteReel').classList.toggle('on', !!(r && r.mute)); $('#muteReel').setAttribute('aria-pressed', !!(r && r.mute)); $('#film').value = tc(patch.filmStart);
    const lo = !!(film.loop && film.loop.on), T = film.tempo, to = !!(T && T.on), tb = $('#tempoBox'); $('#loopFilm').classList.toggle('on', lo); $('#loopFilm').setAttribute('aria-pressed', lo); $('#tempoBtn').classList.toggle('on', to); $('#tempoBtn').setAttribute('aria-pressed', to); tb.hidden = !to;
    if (to && !tb.contains(document.activeElement)) { const num = (k, a, b, w, label) => { const e = h('input', { type: 'number', min: a, max: b, value: T[k], 'aria-label': label, style: `width:${w}px` }); e.onchange = () => { const was = film.tempo.bpm; film.tempo[k] = Math.max(a, Math.min(b, +e.value || a)); if (k === 'beats') film.tempo[k] = Math.round(film.tempo[k]); e.value = film.tempo[k]; if (k === 'bpm' && was !== film.tempo.bpm) return suite.retempo(null, was, film.tempo.bpm); viewArr(); save(); }; return h('label', {}, e, ' ' + (k === 'bpm' ? 'bpm' : 'beats')); }; tb.textContent = ''; tb.append(num('bpm', 30, 240, 66, 'Tempo'), suite.tapper(now => { const was = film.tempo.bpm; if (now === was) return; film.tempo.bpm = now; suite.retempo(null, was, now); }), num('beats', 1, 12, 50, 'Beats to a bar')); }
    const lv = levelBox; lv.textContent = ''; if (r) lv.append(ctl({ k: 'gain', label: 'Level', min: -36, max: 12, def: 0, unit: 'dB', tip: 'How loud this block is, before its track' }, r, () => { save(); viewArr(); refilmSoon(); }));
  }
  function choose(id, add) { if (!add) sel.clear(); if (id) { if (add && sel.has(id)) sel.delete(id); else sel.add(id); } const r = film.reels.find(x => x.id === id); if (r) film.trk = r.track; buildFilm(); }
  function openRegion(r) { const i = film.reels.indexOf(film.reels.find(x => x.id === r.id)); if (i < 0) return; sel = new Set([r.id]); if (r.kind === 'score') setRoom('score'); else if (r.kind === 'audio') { setRoom('arrange'); } else setRoom('lab'); }
  function setStart(i, s) {   // s is where the visible part begins
    const r = film.reels[i], v = Math.max(0, s) - r.cutL, p = pOf(i); if (p.filmStart === v) return; p.filmStart = v; r.b.patch.filmStart = v;
    if (isLab(r) && filmSynced(p)) { if (i === film.cur) schedule(); else r.stale = true; } if (i === film.cur) { drawOverlay(); buildImages(); }
  }
  const snapTo = (t, ex, off) => { if (off) return t; const e = [0, filmPos, ...film.marks.map(m => m.t)]; for (const i of onFilm()) if (!ex.has(film.reels[i].id)) e.push(rStart(i), rEnd(i)); let b = t, d = 7 / pps; for (const x of e) if (Math.abs(x - t) < d) { d = Math.abs(x - t); b = x; } if (b === t && film.tempo && film.tempo.on) { const g = gridStep(16), q = film.tempo.at + Math.round((t - film.tempo.at) / g) * g; if (q >= 0 && Math.abs(q - t) < 7 / pps) b = q; } return b; };
  function pkDown(e, r, el) {
    if (exporting || e.button) return; e.stopPropagation(); const i = film.reels.findIndex(x => x.id === r.id); r = film.reels[i];
    const c = e.target.classList, mode = c.contains('ed') ? (c.contains('l') ? 'tl' : 'tr') : c.contains('fd') ? (c.contains('l') ? 'fi' : 'fo') : 'move', was = sel.has(r.id);
    if (e.shiftKey) return choose(r.id, true); if (!was) { sel = new Set([r.id]); film.trk = r.track; $('#arr').querySelectorAll('.pk').forEach(x => x.classList.toggle('on', x === el)); topBar(); if (suite) suite.refresh(); }
    const x0 = e.clientX, y0 = e.clientY, p = pOf(i), o = { cutL: r.cutL, cutR: r.cutR, fi: r.fi, fo: r.fo }, S = rStart(i), len = rLen(i), grp = [...sel].map(id => film.reels.findIndex(x => x.id === id)).filter(j => j >= 0).map(j => ({ j, s: rStart(j), k: film.reels[j].track, el: $('#arr').querySelector(`[data-id="${film.reels[j].id}"]`) }));
    let moved = false, ds = 0, dk = 0; const lo = Math.min(...grp.map(q => q.s)), kmin = Math.min(...grp.map(q => q.k)), kmax = Math.max(...grp.map(q => q.k));
    const mv = ev => {
      const dx = (ev.clientX - x0) / pps, dy = ev.clientY - y0; if (!moved && Math.abs(ev.clientX - x0) + Math.abs(dy) < 4) return; moved = true;
      if (mode === 'move') {
        let s = Math.max(S - lo, S + dx); const a = snapTo(s, sel, ev.altKey), b = snapTo(s + len, sel, ev.altKey) - len; s = Math.abs(a - s) > 1e-9 && (Math.abs(b - s) < 1e-9 || Math.abs(a - s) <= Math.abs(b - s)) ? a : b; ds = Math.max(-lo, s - S);
        dk = Math.max(-kmin, Math.min(film.tracks.length - 1 - kmax, Math.round(dy / TRH))); for (const q of grp) { q.el.style.left = (q.s + ds) * pps + 'px'; q.el.style.top = RUL + (q.k + dk) * TRH + 3 + 'px'; q.el.classList.add('drag'); }
        $('#tcNow').textContent = clockAt(S + ds); return;
      }
      if (mode === 'tl') { const t = snapTo(S + dx, sel, ev.altKey); r.cutL = Math.max(0, Math.max(-p.filmStart, Math.min(p.dur - r.cutR - 0.05, t - p.filmStart))); }
      else if (mode === 'tr') { const t = snapTo(S + len + dx, sel, ev.altKey); r.cutR = Math.max(0, Math.min(p.dur - r.cutL - 0.05, p.filmStart + p.dur - t)); }
      else if (mode === 'fi') r.fi = Math.max(0, Math.min(rLen(i) - r.fo, o.fi + dx)); else r.fo = Math.max(0, Math.min(rLen(i) - r.fi, o.fo - dx));
      el.style.left = rStart(i) * pps + 'px'; el.style.width = rLen(i) * pps + 'px'; const f = el.querySelectorAll('.fd'); if (f[0]) { f[0].style.left = r.fi * pps + 'px'; f[1].style.right = r.fo * pps + 'px'; } viewArr();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!moved) { if (was && sel.size > 1) { sel = new Set([r.id]); buildFilm(); } if (room === 'lab' && isLab(r) && i !== film.cur) switchReel(i); else if (room === 'score' && r.kind === 'score') buildFilm(); return; }
      r.fi = Math.min(r.fi, rLen(i)); r.fo = Math.min(r.fo, rLen(i) - r.fi);
      if (mode === 'move') { for (const q of grp) { setStart(q.j, Math.round((q.s + ds) * 1000) / 1000); film.reels[q.j].track = q.k + dk; } film.trk = r.track; }
      save(); buildFilm(); refilm();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  // volume lines: a loudness curve along a whole track
  const RY = dB => (6 - dB) / 42, rideAt = (pts, t) => { if (!pts.length) return 0; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1e-9); } return pts[pts.length - 1][1]; };
  function rideLine(t, k, W) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), hh = TRH - 6; s.setAttribute('class', 'ride'); s.style.cssText = `top:${RUL + k * TRH + 3}px;height:${hh}px;width:${W}px;--acc:${MX.RCOL[t.role]}`;
    const draw = () => {
      s.textContent = ''; const y = d => Math.max(0, Math.min(1, RY(d))) * hh, l = document.createElementNS(NS, 'polyline'); l.setAttribute('points', [[0, rideAt(t.ride, 0)], ...t.ride, [W / pps, rideAt(t.ride, 1e9)]].map(p => p[0] * pps + ',' + y(p[1])).join(' ')); s.append(l);
      t.ride.forEach(p => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', p[0] * pps); c.setAttribute('cy', y(p[1])); c.setAttribute('r', 4); s.append(c); });
    }; draw();
    s.onpointerdown = e => {
      e.stopPropagation(); if (e.button) return; const b = s.getBoundingClientRect(), at = ev => [Math.max(0, (ev.clientX - b.left) / pps), Math.max(-36, Math.min(6, 6 - (ev.clientY - b.top) / hh * 42))], [tt, d] = at(e);
      let p = t.ride.find(q => Math.abs(q[0] - tt) * pps < 8 && Math.abs(RY(q[1]) - RY(d)) * hh < 9); if (!p) { p = [tt, Math.abs(d - rideAt(t.ride, tt)) < 3 ? rideAt(t.ride, tt) : d]; t.ride.push(p); t.ride.sort((x, y) => x[0] - y[0]); draw(); }
      s.setPointerCapture(e.pointerId); s.onpointermove = ev => { const q = at(ev); p[0] = q[0]; p[1] = ev.shiftKey ? p[1] : q[1]; t.ride.sort((x, y) => x[0] - y[0]); draw(); status(`${t.name}: ${p[1].toFixed(1)} dB at ${tcf(p[0])}`); }; s.onpointerup = () => { s.onpointermove = s.onpointerup = null; save(); refilm(); };
    };
    s.ondblclick = e => { const b = s.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; const i = t.ride.findIndex(p => Math.abs(p[0] * pps - x) < 9 && Math.abs(RY(p[1]) * hh - y) < 10); if (i >= 0) { t.ride.splice(i, 1); draw(); save(); refilm(); } };
    return s;
  }
  function syncFilm() { storeCurrent(); buildFilm(); }
  function switchReel(i) {
    return new Promise(res => { storeCurrent(); if (playing) stop(); off = 0; film.cur = i; swapping = true; loadBundle(clone(film.reels[i].b), p => { adopt(p); waiters.push({ need: req + 1, res }); }); });
  }
  const region = o => Object.assign({ id: newId(), name: 'Region', track: film.trk, gain: 0, cutL: 0, cutR: 0, fi: 0, fo: 0 }, o);
  const plain = (start, dur) => ({ patch: { filmStart: start, dur, layers: [] } });   // what a clip or score needs in place of a Sound lab patch
  function copyRegion(r) { const c = clone(Object.assign({}, r, { b: null })); c.b = clone(r.b); c.id = newId(); c.of = kin(r); const a = audio.get(r.id); if (a) { audio.set(c.id, a); idb.set('a:' + c.id, a); } return c; }
  function addSound() {
    if (exporting) return; storeCurrent();
    const cur = film.reels[film.cur], b = { patch: base([layer('swarm')]), images: {}, paint: null }; b.patch.images = []; if (!making()) b.patch.filmStart = filmPos;
    let n = film.reels.filter(isLab).length + 1; while (film.reels.some(r => r.name === 'Sound ' + n)) n++;
    const r = region({ name: 'Sound ' + n, track: making() ? cur.track : film.trk, stale: true, b }); if (making()) r.loose = true; film.reels.push(r); sel = new Set([r.id]);
    if (room !== 'lab') setRoom('lab'); else switchReel(film.reels.length - 1);
  }
  function duplicate() {
    if (exporting || !sel.size) return; storeCurrent(); const ix = [...sel].map(id => film.reels.findIndex(r => r.id === id)), a = Math.min(...ix.map(rStart)), b = Math.max(...ix.map(rEnd)), made = [];
    for (const i of ix) { const c = copyRegion(film.reels[i]); delete c.take; c.name = film.reels[i].name.replace(/ copy$/, '') + ' copy'; c.b.patch.filmStart += b - a; c.loose = false; film.reels.push(c); made.push(c.id); }
    sel = new Set(made); save(); buildFilm(); refilm(); if (room === 'lab' && made.length === 1 && isLab(film.reels[film.reels.length - 1])) switchReel(film.reels.length - 1);
  }
  let blockClip = null;
  function editBlocks(k) {
    if (exporting) return false; storeCurrent(); const say = n => `${n} ${n === 1 ? 'block' : 'blocks'}`;
    if (k === 'a') { sel = new Set(onFilm().map(i => film.reels[i].id)); buildFilm(); return true; }
    if (k === 'c' || k === 'x') {
      if (!sel.size) { status('Select some blocks first.'); return true; } const ix = [...sel].map(id => film.reels.findIndex(r => r.id === id)), n = ix.length;
      blockClip = { from: Math.min(...ix.map(rStart)), to: Math.max(...ix.map(rEnd)), blocks: ix.map(i => { const c = copyRegion(film.reels[i]); delete c.take; return { c, a: audio.get(c.src || c.id) }; }) }; if (k === 'x') removeSel(); status(`${say(n)} ${k === 'x' ? 'cut' : 'copied'}. Ctrl+V pastes at the white line.`); return true;
    }
    if (k !== 'v') return false; if (!blockClip) { status('Copy some blocks first.'); return true; }
    const q = blockClip, at = filmPos, made = q.blocks.map(({ c, a }) => { if (a && !audio.has(c.src || c.id)) keepBack(c.src || c.id, a); const r = copyRegion(c); r.name = c.name.replace(/ copy$/, '') + ' copy'; r.loose = false; r.track = Math.min(r.track, film.tracks.length - 1); r.b.patch.filmStart += at - q.from; if (isLab(r) && filmSynced(r.b.patch)) r.stale = true; film.reels.push(r); return r.id; });
    sel = new Set(made); save(); buildFilm(); goTo(at + q.to - q.from); if (fp) refilm(); status(`${say(made.length)} pasted. The white line has moved to the end, ready for the next one.`); return true;
  }
  const keepBack = (id, a) => { audio.set(id, a); idb.set('a:' + id, a); };
  function removeSel() {
    if (exporting || !sel.size) return; storeCurrent(); recordFilm(); const curId = film.reels[film.cur].id; let back = 0;
    // sounds and scores made here go back on the shelf rather than being destroyed; copies, pieces, and recordings are deleted
    for (const r of film.reels) if (sel.has(r.id) && r.kind !== 'audio' && !film.reels.some(o => !sel.has(o.id) && kin(o) === kin(r))) { Object.assign(r, { loose: true, piece: false, mute: false, cutL: 0, cutR: 0, fi: 0, fo: 0 }); sel.delete(r.id); back++; }
    const labs = film.reels.filter(r => isLab(r) && !sel.has(r.id));
    film.reels = film.reels.filter(r => !sel.has(r.id)); const n = sel.size; sel.clear();
    let c = film.reels.findIndex(r => r.id === curId); if (c < 0) { film.cur = film.reels.indexOf(labs[labs.length - 1]); if (playing) stop(); swapping = true; loadBundle(clone(film.reels[film.cur].b), adopt); } else film.cur = c;
    save(); buildFilm(); refilm(); status(back ? 'Taken off the timeline. It is still on your shelf.' : n ? 'Deleted. Ctrl+Z brings it back.' : '');
  }
  // ---------- the shelf: every sound and score you have made, whether or not the film uses it ----------
  const kin = r => r.of || r.id, making = () => room === 'lab' || room === 'score';
  const openOne = () => room === 'score' ? film.reels.find(r => r.id === suite.scoreId) : film.reels[film.cur];
  function mini(r, w, H) { const c = h('canvas', { width: w, height: H }), a = aud(r), g = c.getContext('2d'); g.fillStyle = colOf(r); if (a) for (let x = 0; x < w; x += 3) { const k = Math.floor(x / w * a.wave.length), m = Math.min(1, Math.max(a.wave[k], a.wave[k + 1] || 0)) * (H / 2 - 1); g.fillRect(x, H / 2 - m, 2, Math.max(1.5, 2 * m)); } return c; }
  function buildShelf() {
    if (!making() || !suite) return; const box = $('#shelfList'), open = openOne(), left = box.scrollLeft, made = film.reels.filter(r => r.kind !== 'audio' && !r.spare); box.textContent = '';
    for (const r of made) {
      if (r.piece && r !== open && made.some(o => o !== r && kin(o) === kin(r) && (!o.piece || made.indexOf(o) < made.indexOf(r)))) continue;
      const on = r === open, i = film.reels.indexOf(r);
      box.append(h('button', { class: 'card2' + (on ? ' on' : ''), style: '--acc:' + colOf(r), 'aria-pressed': on, title: `${r.name}, ${tc(pOf(i).dur)}. ${r.loose ? 'Not on the timeline yet' : 'On the timeline at ' + tc(rStart(i))}`, onclick: () => { if (exporting || on) return; sel = new Set([r.id]); const to = r.kind === 'score' ? 'score' : 'lab'; to === room && to === 'lab' ? switchReel(i) : setRoom(to); } },
        mini(r, 132, 26), h('strong', {}, (r.kind === 'score' ? '♪ ' : '') + r.name), h('small', {}, r.loose ? tc(pOf(i).dur) : `${tc(pOf(i).dur)}, on the timeline`)));
    }
    box.scrollLeft = left; const on = box.querySelector('.on'); if (on && buildShelf.was !== open.id) { box.scrollLeft = on.offsetLeft - box.offsetLeft - 60; buildShelf.was = open.id; }
    for (const id of ['shelfName', 'shelfDup', 'shelfDel', 'shelfPut']) $('#' + id).hidden = !open; if (!open) return;
    $('#shelfName').value = open.name; const b = $('#shelfPut'); b.textContent = open.loose ? 'Add to timeline' : 'Show on timeline'; b.classList.toggle('go', !!open.loose); b.title = open.loose ? 'Adds it after the last sound there. You can move it in Arrange' : 'Go to it on the timeline in Arrange'; $('#startsAt').hidden = !!open.loose;
  }
  function putIn(r, at, track) {
    storeCurrent(); r = film.reels.find(x => x.id === r.id); delete r.loose; if (track != null) r.track = track; setStart(film.reels.indexOf(r), at); film.trk = r.track; sel = new Set([r.id]); save(); buildFilm(); refilm(); return r;
  }
  function shelfPut() {
    const r = openOne(); if (!r || exporting) return; if (!r.loose) { const s = rStart(film.reels.indexOf(r)); sel = new Set([r.id]); setRoom('arrange'); arrS.scrollLeft = s * pps - 80; return goTo(s); }
    const q = putIn(r, filmSpan()[1]); status(`${q.name} is on the timeline at ${tc(rStart(film.reels.indexOf(q)))}, on the ${film.tracks[q.track].name} track.`);
  }
  function shelfDup() {
    const r = openOne(); if (!r || exporting) return; storeCurrent(); const c = copyRegion(film.reels.find(x => x.id === r.id)); delete c.of; Object.assign(c, { name: r.name.replace(/ copy$/, '') + ' copy', loose: true, piece: false, cutL: 0, cutR: 0, fi: 0, fo: 0 }); c.b.patch.filmStart = 0;
    film.reels.push(c); sel = new Set([c.id]); save(); isLab(c) ? switchReel(film.reels.length - 1) : setRoom('score');
  }
  let trashed = false;
  function shelfDel() {
    const r = openOne(); if (!r || exporting) return; if (isLab(r) && film.reels.filter(isLab).length < 2) return status('This is your only sound, so it stays. Start a new one first.');
    storeCurrent(); recordFilm(); const id = r.id, curId = film.reels[film.cur].id, at = film.reels.findIndex(x => x.id === id); film.reels = film.reels.filter(x => x.id !== id); sel.clear(); trashed = true;
    if (id === curId) { let k = film.reels.map((x, i) => i).filter(i => isLab(film.reels[i])); film.cur = k.filter(i => i < at).pop() ?? k[0]; if (playing) stop(); swapping = true; loadBundle(clone(film.reels[film.cur].b), p => { adopt(p); save(); }); } else { film.cur = film.reels.findIndex(x => x.id === curId); suite.enter(room); save(); buildFilm(); }
    omen = 'Deleted. Undo brings it back'; if (room === 'score') status(omen + '.'), omen = '';
  }
  // in the film rooms, whatever is not placed yet waits above the timeline
  function buildTray() {
    const box = $('#tray'); if (making()) return; const L = film.reels.filter(r => r.loose && !r.spare); box.hidden = !L.length; box.textContent = ''; $('#noFilm').hidden = !!onFilm().length;
    if (L.length) box.append(h('span', {}, 'Waiting to be placed'), ...L.map(r => { const b = h('button', { class: 'chip', style: '--acc:' + colOf(r), title: 'Drag onto a track, or click to drop it at the white line' }, h('canvas'), r.name); b.firstChild.replaceWith(mini(r, 60, 20)); b.onpointerdown = e => trayDown(e, r, b); b.onclick = e => { if (!e.detail) putIn(r, filmPos); }; return b; }));
  }
  function trayDown(e, r, b) {
    if (e.button || exporting) return; e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, len = r.b.patch.dur; let g = null;
    const spot = ev => { const q = $('#arr').getBoundingClientRect(), v = arrS.getBoundingClientRect(), k = Math.floor((ev.clientY - q.top - RUL) / TRH); return ev.clientX < v.left || ev.clientX > v.right || k < 0 || k >= film.tracks.length ? null : { t: snapTo(Math.max(0, (ev.clientX - q.left) / pps), new Set(), ev.altKey), k }; };
    const mv = ev => { if (!g && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 5) return; if (!g) { g = h('div', { class: 'pk drag', style: `--acc:${colOf(r)};height:${TRH - 6}px;width:${Math.max(6, len * pps)}px` }, h('strong', {}, r.name)); $('#arr').append(g); b.classList.add('lift'); } const s = spot(ev); g.hidden = !s; if (s) { g.style.left = s.t * pps + 'px'; g.style.top = RUL + s.k * TRH + 3 + 'px'; } };
    const end = ev => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); b.classList.remove('lift'); if (g) g.remove(); if (ev.type === 'pointercancel') return; const s = g ? spot(ev) : { t: filmPos }; if (s) putIn(r, s.t, s.k); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  // the bar at the bottom plays whatever the room is about: the open sound, the score, or the film
  function dock() {
    const b = $('#playFilm'), on = room === 'lab' ? playing : room === 'score' ? !!(suite && suite.sounding) : ownSong() ? lights.playing : !!fp, t = b && (room === 'lab' ? pos() : room === 'score' ? (suite ? suite.at : 0) : filmPos);
    const say = on ? (making() ? 'Stop' : 'Stop') : room === 'lab' ? 'Play sound' : room === 'score' ? 'Play score' : 'Play all'; if (b.textContent !== say) { b.textContent = say; b.title = making() ? 'Play what you have open (Space)' : 'Play every track together, from the white line (Space)'; } b.classList.toggle('on', on); $('#mark').classList.toggle('spin', on);
    $('#tcNow').textContent = making() ? tenths(t) : ownSong() ? tenths(lights.at) : clockAt(filmPos);
  }
  const ownSong = () => room === 'lights' && !!lights && lights.own;   // the lights can listen to a song that is not part of the project
  function splitAt(t) {
    const hit = i => t > rStart(i) + 0.02 && t < rEnd(i) - 0.02; storeCurrent(); let ix = onFilm().filter(i => sel.has(film.reels[i].id) && hit(i)); if (!ix.length) ix = onFilm().filter(i => film.reels[i].track === film.trk && hit(i));
    if (!ix.length) return status('Nothing to split: put the white line inside a block first.');
    for (const i of ix) { const r = film.reels[i], p = pOf(i), at = t - p.filmStart, c = copyRegion(r); c.cutL = at; c.fi = 0; c.piece = true; r.cutR = p.dur - at; r.fo = 0; film.reels.push(c); sel = new Set([c.id]); }
    save(); buildFilm(); refilm();
  }

  // undo and redo for the arrangement, the mix, and the score
  let fh = [], fhp = -1;
  const lightKey = () => JSON.stringify([film.tracks, film.mix, film.marks, film.loop || 0, film.tempo || 0, film.lights || 0, film.reels.map((r, i) => [Object.assign({}, r, { b: 0, stale: 0 }), pOf(i).filmStart, r.kind ? r.b.patch.dur : 0])]);
  function recordFilm() {
    if (!film || !patch || swapping || exporting || film.reels.some(r => !r.b)) return; const key = lightKey(); if (fh[fhp] && fh[fhp].key === key) return;
    fh.length = fhp + 1; fh.push({ key, cur: film.reels[film.cur].id, tracks: clone(film.tracks), mix: clone(film.mix), marks: clone(film.marks), loop: clone(film.loop || null), tempo: clone(film.tempo || null), lights: clone(film.lights || null), reels: film.reels.map((r, i) => ({ r: clone(Object.assign({}, r, { b: null })), b: r.b, fs: pOf(i).filmStart, dur: r.b.patch.dur })) }); if (fh.length > 80) fh.shift(); fhp = fh.length - 1;
  }
  function filmTravel(d) {
    if (exporting || swapping) return; clearTimeout(histT); recordFilm(); const s = fh[fhp + d]; if (!s) return status(d < 0 ? 'Nothing more to undo.' : 'Nothing to redo.');
    fhp += d; storeCurrent(); const now = new Map(film.reels.map(r => [r.id, r])), curId = film.reels[film.cur].id;
    film.tracks = clone(s.tracks); film.mix = clone(s.mix); film.marks = clone(s.marks); film.loop = clone(s.loop); film.tempo = clone(s.tempo); if (s.lights) film.lights = clone(s.lights); else delete film.lights; film.trk = Math.min(film.trk, film.tracks.length - 1);
    film.reels = s.reels.map(e => { const l = now.get(e.r.id), b = Object.assign({}, l ? l.b : e.b), r = clone(e.r); b.patch = Object.assign({}, b.patch, { filmStart: e.fs }, r.kind ? { dur: e.dur } : null); r.b = b; if (l) r.stale = l.stale; if (r.kind === 'score' && l && JSON.stringify(l.score) !== JSON.stringify(r.score)) r.stale = true; return r; });
    sel = new Set([...sel].filter(id => film.reels.some(r => r.id === id))); let c = film.reels.findIndex(r => r.id === curId);
    if (c < 0) { film.cur = Math.max(0, film.reels.findIndex(r => r.id === s.cur)); swapping = true; loadBundle(clone(film.reels[film.cur].b), adopt); } else { film.cur = c; patch.filmStart = film.reels[c].b.patch.filmStart; }
    suite.renderStale(); idb.set('film', film); suite.rebuild(); buildFilm(); mixChanged(true); lights.sync(); refilm(); status(d < 0 ? 'Undone' : 'Redone');
  }
  // undo and redo inside the Sound lab: a short history of the sound's settings
  let hist = [], hpos = -1, histFor = null;
  function recordHistory() {
    const id = film.reels[film.cur].id, j = JSON.stringify(patch); if (id !== histFor) { hist = []; hpos = -1; histFor = id; }
    if (hist[hpos] === j) return; hist.length = hpos + 1; hist.push(j); if (hist.length > 60) hist.shift(); hpos = hist.length - 1;
  }
  function timeTravel(d) {
    if (!exporting && !swapping && histFor === film.reels[film.cur].id) recordHistory();   // a change made a moment ago counts too
    if (d < 0 && trashed && hpos < 1 && !exporting && !swapping) { trashed = false; return filmTravel(-1); }
    if (exporting || swapping || histFor !== film.reels[film.cur].id || !hist[hpos + d]) return status(d < 0 ? 'Nothing more to undo.' : 'Nothing to redo.');
    hpos += d; const v = snapshotReel().view; adopt(JSON.parse(hist[hpos])); hist[hpos] = JSON.stringify(patch); applyView(v); omen = d < 0 ? 'Undone' : 'Redone';
  }
  // ---------- the open source tools: each is unpacked into a worker of its own the first time it is wanted ----------
  const toolbox = {};
  async function tool(kind, msg, say, pass) {
    const T = toolbox[kind] || (toolbox[kind] = (async () => {
      const raw = Uint8Array.from(atob(PHANTASCOPE_TOOLS[kind]), c => c.charCodeAt(0)), code = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).blob();
      const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))), wait = new Map(); let n = 0;
      w.onmessage = e => { const q = wait.get(e.data.id), d = e.data; if (!q) return; if (d.at != null) return q.say && q.say(d.at); wait.delete(d.id); d.error ? q.no(new Error(d.error)) : q.yes(d.done); }; w.onerror = e => { for (const q of wait.values()) q.no(new Error(e.message || 'the tool stopped')); wait.clear(); delete toolbox[kind]; };
      return (m, say, pass) => new Promise((yes, no) => { const id = ++n; wait.set(id, { yes, no, say }); w.postMessage(Object.assign({ id }, m), pass || []); });
    })());
    return (await T)(msg, say, pass);
  }
  // every region needs its sound before the film can be played or exported
  async function ensureAudio() {
    await suite.renderStale();
    const need = onFilm().filter(i => isLab(film.reels[i]) && (film.reels[i].stale || !audio.has(film.reels[i].id))); if (!need.length) return;
    exporting = true; document.body.classList.add('exporting'); const keep = film.cur;
    try { for (let j = 0; j < need.length; j++) { omen = `Preparing sound ${j + 1} of ${need.length}`; await switchReel(need[j]); } if (film.cur !== keep) await switchReel(keep); }
    finally { exporting = false; document.body.classList.remove('exporting'); }
  }
  // the sound of each track between two moments, before the mixer: region level, fades, and volume line applied
  async function trackChunk(t, len, only) {
    const n = Math.round(len * SR), a0 = Math.round(t * SR), T = film.tracks.map(() => null);
    for (const i of only && only.also ? [...onFilm(), film.reels.findIndex(r => r.id === only.also)] : onFilm()) {
      const r = film.reels[i], a = r && aud(r); if (!a || r.mute || !only && suite.quiet(r.id) || only && (only.skip === r.id || only.only && only.only !== r.id && !(only.hush && film.tracks[r.track].role === 'Dialogue'))) continue;
      const s0 = rStart(i), L = rLen(i), s = Math.round(s0 * SR), c = Math.round(r.cutL * SR), rn = Math.min(Math.round((L + (r.kind === 'score' && !r.cutR ? 3 : 0)) * SR), a.n - c), from = Math.max(a0, s), to = Math.min(a0 + n, s + rn); if (to <= from) continue;
      const q = [(from - s + c) * 4, (to - s + c) * 4], [bl, br] = await Promise.all([a.L, a.R].map(b => b.slice(q[0], q[1]).arrayBuffer())), xl = new Float32Array(bl), xr = new Float32Array(br), g0 = Math.pow(10, r.gain / 20), o = from - a0, full = rn / SR;
      const d = T[r.track] || (T[r.track] = { L: new Float32Array(n), R: new Float32Array(n) }), ride = film.tracks[r.track].ride, A = Math.max(r.fi, 0.004), B = full - Math.max(r.fo, 0.004);
      const rg = u => ride.length ? Math.pow(10, rideAt(ride, u) / 20) : 1; let g1 = rg(from / SR), g2 = g1;
      for (let j = 0; j < xl.length; j++) {
        const k = j & 63; if (!k) { g1 = g2; g2 = rg((from + j + 64) / SR); } const u = (from - s + j) / SR; let g = g0 * (g1 + (g2 - g1) * k / 64); if (u < A || u > B) g *= fadeAt(r, u, full);
        d.L[o + j] += xl[j] * g; d.R[o + j] += xr[j] * g;
      }
    }
    return T;
  }
  // playing the whole arrangement through the mixer, a few seconds of sound queued ahead of the playhead
  let gr = null, grKey = '', tap = null;
  // the mixer for listening: stereo, or 5.1 brought to whatever is plugged in
  function desk() {
    const six = film.mix.format === '5.1', how = six ? prefs.listen || 'head' : '', key = (six ? 6 : 2) + how; if (gr && key === grKey) return; if (gr) { gr.out.disconnect(); if (tap) tap.disconnect(); }
    grKey = key; gr = MX.graph(ac, { live: true, meters: true, ch: six ? 6 : 2 }); const real = how === 'six' && ac.destination.maxChannelCount >= 6; if (ac.destination.maxChannelCount) ac.destination.channelCount = real ? 6 : Math.min(2, ac.destination.maxChannelCount);
    if (real) { gr.out.connect(ac.destination); tap = MX.fold(ac, gr.out); tap.connect(scopeIn()); } else { tap = six ? (how === 'two' ? MX.fold : MX.headphones)(ac, gr.out) : gr.out; tap.connect(limiter); }
  }
  const filmNow = () => { if (!fp) return filmPos; const T = fp.turns; while (T.length > 1 && T[1].when <= ac.currentTime) T.shift(); return Math.max(0, ac.currentTime - T[0].base); };
  function filmUI() { dock(); moveHead(); if (suite) suite.tick(!!fp); drawScope(); }
  function moveHead() { const hd = $('#filmHead'); if (hd) hd.style.left = filmPos * pps + 'px'; if (!making()) $('#tcNow').textContent = clockAt(filmPos); if (fp && arrZoom > 1) { const sc = $('#arrScroll'), x = filmPos * pps - sc.scrollLeft; if (x < 0 || x > sc.clientWidth * 0.92) sc.scrollLeft = filmPos * pps - sc.clientWidth * 0.1; } }
  function wake() { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SR }); ac.resume(); return ac; }
  function mixChanged(quiet) { if (fp && !grKey.startsWith(film.mix.format === '5.1' ? '6' : '2')) refilm(); else if (gr) gr.update(film.tracks, film.mix); if (!quiet) save(); }
  // everything loud goes out through one limiter
  function speaker() {
    if (!limiter) { limiter = ac.createDynamicsCompressor(); limiter.threshold.value = -2; limiter.knee.value = 1; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.1; const trim = ac.createGain(); trim.gain.value = Math.pow(10, -1.1 / 20); limiter.connect(trim); trim.connect(ac.destination); trim.connect(scopeIn()); }
    return limiter;
  }
  async function playFilm(from, lead) {
    if (exporting) return; if (!onFilm().length && !suite.videoLength() && !suite.recording()) return status(making() ? '' : room === 'arrange' ? 'Nothing to play yet. Drag a sound onto a track, or add a recording with + Audio.' : 'Nothing to play yet. Put a sound on the timeline in Arrange first.');
    if (playing) stop(); stopFilm(true); if (suite) suite.hush(); const token = {}; playFilm.want = token;
    await ensureAudio(); if (playFilm.want !== token) return; wake();
    speaker(); desk(); gr.update(film.tracks, film.mix);
    const end = Math.max(filmSpan()[1], suite.videoLength()), loop = looping(); if (loop && !fp && (from < loop.a - 0.01 || from >= loop.b - 0.05)) from = loop.a; else if (from >= end - 0.05 && !fp) from = suite.recording() ? from : 0;
    const me = fp = { base: ac.currentTime + 0.15 + (lead || 0) - from, next: from, end: suite.recording() ? Math.max(end, from) + 600 : loop && from < loop.b ? Infinity : end, loop: loop && from < loop.b ? { a: loop.a, b: loop.b } : null, nodes: [] }; me.base0 = me.base; me.turns = [{ when: 0, base: me.base }]; filmPos = from; filmUI(); pump(me);
    (function tick() { if (fp !== me) return; filmPos = filmNow(); if (filmPos >= me.end) { suite.recording() ? suite.stopRecording() : stopFilm(); filmPos = 0; return filmUI(); } moveHead(); suite.tick(true); drawScope(); requestAnimationFrame(tick); })();
  }
  async function pump(me) {
    while (fp === me && me.next < me.end - 1e-6 && me.next + me.base - ac.currentTime < 10) {
      const Lp = me.loop, at = me.next, len = Math.min(4, (Lp ? Lp.b : me.end) - at), T = await trackChunk(at, len); if (fp !== me) return;
      const when = me.base + at, late = ac.currentTime - when;
      if (Lp) for (const c of T) if (c) for (const x of [c.L, c.R]) { const F = 200, n = x.length; if (Math.abs(at - Lp.a) < 1e-6 && me.round) for (let i = 0; i < F && i < n; i++) x[i] *= i / F; if (at + len >= Lp.b - 1e-6) for (let i = 0; i < F && i < n; i++) x[n - 1 - i] *= i / F; }   // no click where the end meets the beginning
      T.forEach((c, k) => { if (!c || !gr.strips[k]) return; const buf = ac.createBuffer(2, c.L.length, SR); buf.getChannelData(0).set(c.L); buf.getChannelData(1).set(c.R); const nd = ac.createBufferSource(); nd.buffer = buf; nd.connect(gr.strips[k].in); if (late > 0) { if (late < len) nd.start(0, late); } else nd.start(when); nd.end = when + len; me.nodes.push(nd); });
      me.nodes = me.nodes.filter(x => x.end > ac.currentTime); me.next += len;
      if (Lp && me.next >= Lp.b - 1e-6) { const d = Lp.b - Lp.a; me.round = true; me.turns.push({ when: me.base + Lp.b, base: me.base + d }); me.base += d; me.next = Lp.a; }
    }
    if (fp === me) setTimeout(() => pump(me), 700);
  }
  function stopFilm(quiet) { playFilm.want = null; if (!fp) return; filmPos = filmNow(); for (const nd of fp.nodes) try { nd.stop(); } catch (e) { } fp = null; if (!quiet) filmUI(); }
  function refilm() { if (fp) playFilm(filmNow()); }
  let rfT = 0; const refilmSoon = () => { clearTimeout(rfT); rfT = setTimeout(refilm, 180); };
  function goTo(t) { filmPos = Math.max(0, t); if (fp) playFilm(filmPos); else filmUI(); }

  // rooms: the first two make sounds and show the shelf; the last three finish the film and show the timeline
  let room = 'lab', suite = null, lights = null;
  function setRoom(r) {
    if (exporting) return; if (suite && suite.recording() && (r === 'lab' || r === 'score' || r === 'lights')) suite.stopRecording(); if (reveal && r !== 'lab') exitReveal(); if (playing && r !== 'lab') stop(); if (suite) suite.hush(); if (fp && (r === 'lab' || r === 'score')) stopFilm(); if (lights && room === 'lights' && r !== 'lights') lights.leave();
    room = r; film.room = r; document.body.dataset.room = r; document.querySelectorAll('#rooms button').forEach(b => { b.classList.toggle('on', b.dataset.r === r); b.setAttribute('aria-pressed', b.dataset.r === r); });
    if (r === 'lab') { const i = selI(), q = film.reels[i >= 0 && isLab(film.reels[i]) ? i : film.cur]; if (q) delete q.spare; }   // it was only kept in reserve until somebody opened the Sound lab
    TRH = r === 'arrange' ? 58 : 40; const i = selI();
    if (r === 'lab') { if (i >= 0 && isLab(film.reels[i]) && i !== film.cur) switchReel(i); else if (patch) { sel = new Set(film.reels[film.cur].loose ? [] : [film.reels[film.cur].id]); viewChanged(true); drawShape(); } }
    if (!making()) sel = new Set([...sel].filter(id => film.reels.some(q => q.id === id && !q.loose)));
    suite.enter(r); buildFilm(); if (r === 'lights') { closeExample(); lights.enter(); } saveSoon(); if (!making()) drawGhost();
  }
  // bring scenes saved by earlier versions up to date
  function upgrade(p, j) {
    if (!p.paint) p.paint = Object.assign(defs(D.PAINT), { on: true });
    if (!p.images) {
      const s = p.sigil, d = p.dur;
      p.images = [picture(j && (j.image || j.imgURL) ? 'old' : 'eye', { start: (s.start || 0) * d, len: (s.len || 1) * d, fLow: s.fLow || 400, fHigh: s.fHigh || 9000, invert: !!s.invert })];
      for (const k of ['start', 'len', 'fLow', 'fHigh', 'invert']) delete s[k];
    }
    if (!p.master.level) p.master.level = 'match peak';
    if (!p.shape) p.shape = { on: true, pts: [], shift: 0 };
    if (!p.wear) p.wear = defs(D.WEAR);
    for (const l of p.layers) if (l.type === 'reverse') { if (l.p.sync === 'this reel') l.p.sync = 'this packet'; if (!l.p.ends) l.p.ends = 'loop'; }
    p.filmStart = p.filmStart || 0; p.v = 2;
    return p;
  }
  function adopt(p) {
    closeLane(); patch = p; swapping = false;
    patch.layers.forEach(l => { l.id = uid++; if (D.ENGINES[l.type].sample) l.p.sample = clips.get(l.sname) || null; });
    patch.images.forEach(q => { q.id = uid++; }); selImg = patch.images[0] ? patch.images[0].id : 0;
    Object.assign(EV, { t0: 0, t1: 1, f0: FMIN, f1: FMAX });
    buildAll(); schedule(); syncFilm();
  }
  function loadBundle(j, then) {
    const p = upgrade(j.patch, j), urls = Object.assign({}, j.images); if (j.image || j.imgURL) urls.old = j.image || j.imgURL;
    loadPaint(j.paint, () => Promise.all(Object.keys(urls).filter(k => k !== 'eye' && imgStore.get(k) !== urls[k]).map(k => loadImage(urls[k], k))).then(() => wakeClips(p)).then(() => { then(p); if (j.view) applyView(j.view); }));
  }
  function applyView(v) {
    Object.assign(EV, { t0: v.t0, t1: v.t1, f0: v.f0, f1: v.f1 }); view = v.mode || 'log'; if (view !== 'log') setTool('select');
    $('#view').textContent = { log: 'Log scale', linear: 'Linear scale', wave: 'Waveform' }[view]; $('#shapeBox').hidden = !v.shape; $('#shapeBtn').classList.toggle('on', !!v.shape); viewChanged(true); drawShape();
  }

  // ---------- controls ----------
  function fmt(v, s) {
    if (s.off != null && v <= s.off) return 'off';
    let t; const a = Math.abs(v);
    if (s.step >= 1) t = String(Math.round(v)); else if (a >= 1000) t = (v / 1000).toFixed(1) + 'k'; else if (a >= 100) t = v.toFixed(0);
    else if (a >= 10) t = v.toFixed(1); else if (a >= 0.01 || a === 0) t = v.toFixed(2); else t = v.toExponential(0);
    return s.unit ? t + ' ' + s.unit : t;
  }
  function ctl(s, obj, cb, host, title, color) {
    cb = cb || (() => { schedule(); drawOverlay(); });
    const row = h('label', { class: 'ctl', title: s.tip || '' }, h('span', { class: 'n' }, s.label));
    if (s.opts) {
      const sel = h('select', {}, ...s.opts.map(o => h('option', { value: o }, o === 'this packet' ? 'this sound' : o)));
      sel.value = obj[s.k]; sel.onchange = () => { obj[s.k] = sel.value; cb(); };
      row.append(sel); return row;
    }
    const toV = u => { let v = s.log ? s.min * Math.pow(s.max / s.min, u) : s.min + (s.max - s.min) * u; if (s.step) v = Math.round(v / s.step) * s.step; return v; };
    const toU = v => Math.max(0, Math.min(1, s.log ? Math.log(v / s.min) / Math.log(s.max / s.min) : (v - s.min) / (s.max - s.min)));
    const inp = h('input', { type: 'range', min: 0, max: 1000, step: 1, 'aria-label': s.label }), val = h('span', { class: 'v' });
    const show = () => { const u = toU(obj[s.k]); inp.value = u * 1000; inp.style.setProperty('--u', u); val.textContent = fmt(obj[s.k], s); };
    inp.oninput = () => { obj[s.k] = toV(inp.value / 1000); inp.style.setProperty('--u', inp.value / 1000); val.textContent = fmt(obj[s.k], s); cb(); };
    inp.ondblclick = () => { if (s.def == null) return; obj[s.k] = s.def; show(); cb(); };
    row.append(inp, val); show(); row.refresh = show;
    if (host && s.auto) {
      const has = () => !!(host.auto && host.auto[s.k]);
      const b = h('button', { class: 'auto', title: 'Draw how this changes over time', 'aria-label': 'Automate ' + s.label }, '∿');
      const sync = () => { const on = has(); row.classList.toggle('automated', on); inp.disabled = on; b.setAttribute('aria-pressed', on); if (on) val.textContent = 'curve'; else show(); };
      b.onclick = e => {
        e.preventDefault();
        if (!has()) { host.auto = host.auto || {}; const u = toU(obj[s.k]); host.auto[s.k] = [[0, u], [1, u]]; schedule(); }
        openLane({ host, s, title, color }); sync();
      };
      row.append(b); sync();
    }
    return row;
  }

  function buildLayers() {
    const box = $('#layers'); box.textContent = '';
    if (!patch.layers.length) box.append(h('p', { class: 'empty' }, 'No layers yet. Add one above, or let the pictures stand alone.'));
    patch.layers.forEach((l, i) => {
      const E = D.ENGINES[l.type];
      const tog = (k, text, title) => h('button', { class: 'mini' + (l[k] ? ' on' : ''), title, 'aria-pressed': !!l[k], onclick: () => { l[k] = !l[k]; buildLayers(); schedule(); } }, text);
      const viz = E.viz ? vizBox(l, E) : null, cb = viz ? () => { schedule(); viz.draw(); } : null;
      box.append(h('section', { class: 'strip' + (l.mute ? ' muted' : ''), style: '--acc:' + E.color },
        h('header', {},
          h('h3', {}, E.name, noteMark(l.type)),
          h('div', { class: 'tools' },
            tog('mute', 'Mute', 'Silence this layer'), tog('solo', 'Solo', 'Hear only this layer'),
            h('button', { class: 'mini', title: 'New random variation with the same settings', onclick: () => { l.seed = (Math.random() * 1e9) | 0; schedule(); } }, 'Reroll'),
            h('button', { class: 'mini', title: 'Remove layer', 'aria-label': 'Remove layer', onclick: () => { patch.layers.splice(i, 1); if (lane && lane.host === l) closeLane(); buildLayers(); schedule(); } }, '✕'))),
        h('p', { class: 'desc' }, E.desc),
        E.sample ? sampleRow(l) : null, viz && viz.el,
        h('div', { class: 'ctls' }, ...E.params.map(s => { const row = ctl(s, l.p, cb, l, E.name, E.color); if (viz) viz.rows[s.k] = row; return row; }), ...COMMON.map(s => ctl(s, l, null, l, E.name, E.color)))));
      if (viz) viz.draw();
    });
  }
  async function decode(f, maxSec) {
    const oc = new OfflineAudioContext(2, SR, SR), buf = await oc.decodeAudioData(await f.arrayBuffer()), len = Math.min(buf.length, SR * maxSec);
    const L = buf.getChannelData(0).slice(0, len), R = buf.numberOfChannels > 1 ? buf.getChannelData(1).slice(0, len) : null;
    return { L, R, cut: buf.length > len };
  }
  let rec = null;
  function sampleRow(l) {
    const file = h('input', { type: 'file', accept: 'audio/*', hidden: '' });
    const load = (name, chans) => { const b0 = name; for (let k = 2; clipBlobs.has(name) && clipBlobs.get(name)[0].size !== chans[0].byteLength; k++) name = `${b0} (${k})`; keepClip(name, chans); const key = 's' + (uid++); sendAsset({ type: 'asset', kind: 'sample', key, chans }); clips.set(name, key); l.p.sample = key; l.sname = name; buildLayers(); schedule(); };
    const take = async (f, name) => {
      status('Reading ' + name + '…', true);
      try {
        const a = await decode(f, 1200); if (/^Recording /.test(name)) evenMic(a); const long = a.L.length > SR * 300;
        if (long && a.R) for (let i = 0; i < a.L.length; i++) a.L[i] = (a.L[i] + a.R[i]) * 0.5;   // long clips are kept in mono to save memory
        load(name, long || !a.R ? [a.L] : [a.L, a.R]);
        if (a.cut) status('Only the first 20 minutes of that clip were loaded. Cut longer narration into one file per sound.');
      } catch (e) { status('Could not read that audio. Try WAV, MP3, or OGG.'); }
    };
    file.onchange = () => { const f = file.files[0]; if (f) take(f, f.name); };
    const recording = rec && rec.layer === l;
    const record = async () => {
      if (rec) { rec.mr.stop(); return; }
      try {
        const stream = await openMic(), mr = recorder(stream), parts = [];
        mr.ondataavailable = e => parts.push(e.data);
        mr.onstop = () => { const tgt = rec.layer; rec = null; stream.getTracks().forEach(t => t.stop()); if (patch.layers.includes(tgt)) take(new Blob(parts, { type: mr.mimeType }), 'Recording ' + new Date().toTimeString().slice(0, 8).replace(/:/g, '.')); else buildLayers(); };
        rec = { mr, layer: l }; mr.start(); buildLayers(); status('Recording from the microphone. Press Stop recording when you are done.');
      } catch (e) { status(micWhy(e)); }
    };
    return h('div', { class: 'sample' },
      h('span', {}, l.p.sample ? l.sname : l.sname ? `Load ${l.sname} again to hear this layer.` : 'No recording loaded, so this layer is silent.'), file,
      h('button', { class: 'mini', onclick: () => file.click() }, 'Load audio'),
      h('button', { class: 'mini' + (recording ? ' on' : ''), title: 'Record from the microphone', onclick: record }, recording ? 'Stop recording' : 'Record'),
      h('button', { class: 'mini', title: 'Feed the current mix back in as the source', onclick: () => { if (result) load('Captured mix', [result.L.slice(), result.R.slice()]); } }, 'Capture mix'));
  }
  function buildAdd() {
    const box = $('#add'); box.textContent = '';
    for (const t in D.ENGINES) box.append(h('button', { class: 'chip', style: '--acc:' + D.ENGINES[t].color, title: D.ENGINES[t].desc, onclick: () => { patch.layers.push(layer(t)); buildLayers(); schedule(); } }, '+ ' + D.ENGINES[t].name));
  }
  function buildImages() {
    const strip = $('#frames'); strip.textContent = '';
    [...patch.images].sort((a, b) => a.start - b.start).forEach((q, i) => {
      strip.append(h('button', { class: 'frame' + (q.id === selImg ? ' on' : ''), style: `background-image:url(${imgStore.get(q.key) || ''})`, title: `Picture ${i + 1}, starts at ${tc(q.start + patch.filmStart)}`, 'aria-pressed': q.id === selImg, onclick: () => { selImg = q.id; buildImages(); drawOverlay(); } }, h('span', {}, String(i + 1))));
    });
    strip.append(h('button', { class: 'frame addf', title: 'Add one or more pictures', onclick: () => $('#imgFile').click() }, '+ Add pictures'));
    const q = curPic(), box = $('#place'); box.textContent = '';
    $('#picTools').hidden = !q;
    if (q) {
      const d = patch.dur;
      box.append(
        ctl({ k: 'start', label: 'Starts at', min: 0, max: Math.max(0.5, d - 0.5), unit: 's' }, q),
        ctl({ k: 'len', label: 'Lasts', min: 0.5, max: d, unit: 's' }, q),
        ctl({ k: 'fLow', label: 'Lowest', min: 20, max: 8000, def: 400, log: 1, unit: 'Hz' }, q),
        ctl({ k: 'fHigh', label: 'Highest', min: 200, max: 20000, def: 9000, log: 1, unit: 'Hz' }, q));
      $('#invert').checked = q.invert; $('#flip').checked = !!q.flip;
    }
    const s = $('#sigil'); s.textContent = ''; s.append(...D.SIGIL.map(sp => ctl(sp, patch.sigil, null, patch.sigil, 'Pictures')));
    $('#sigilOn').checked = patch.sigil.on; $('#imagePanel').classList.toggle('off', !patch.sigil.on);
  }
  function buildPost() {
    $('#space').textContent = ''; $('#space').append(...D.SPACE.map(s => ctl(s, patch.space, null, patch.space, 'Room')));
    $('#master').textContent = ''; $('#master').append(...D.MASTER.map(s => ctl(s, patch.master, null, patch.master, 'Output')));
    $('#paint').textContent = ''; $('#paint').append(...D.PAINT.map(s => ctl(s, patch.paint, null, patch.paint, 'Paint')));
    $('#paintOn').checked = patch.paint.on;
    $('#wear').textContent = ''; $('#wear').append(...D.WEAR.map(s => ctl(s, patch.wear, null, patch.wear, 'Tape wear')));
  }
  function buildAll() { buildLayers(); buildImages(); buildPost(); buildShape(); $('#dur').value = patch.dur; $('#film').value = tc(patch.filmStart); viewChanged(true); }

  // ---------- pictures ----------
  const IW = 512, IH = 256, imgData = new Map();
  function registerCanvas(key, c) {
    const px = c.getContext('2d').getImageData(0, 0, IW, IH).data, data = new Float32Array(IW * IH);
    for (let i = 0; i < IW * IH; i++) data[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255 * (px[i * 4 + 3] / 255);
    imgStore.set(key, c.toDataURL('image/jpeg', 0.85)); imgData.set(key, data);
    sendAsset({ type: 'asset', kind: 'image', key, w: IW, h: IH, data });
  }
  // How wide a picture looks depends on how long it lasts, how much pitch it spans and the size of this window.
  // This sets its length so that it shows in its own proportions here; if it will not fit, it narrows the band of pitch instead.
  const imgAspect = new Map();
  function trueShape(q, keepStart) {
    const r = over.getBoundingClientRect(); if (!r.width || !r.height) return;
    const asp = Math.max(0.2, Math.min(8, q.aspect || imgAspect.get(q.key) || 2)), mid = q.start + q.len / 2; q.aspect = asp;
    let len = asp * r.height * Math.log(q.fHigh / q.fLow) / LR / r.width * patch.dur;
    if (len > patch.dur) { len = patch.dur; const ra = Math.exp(LR * (r.width / asp) / r.height), c = Math.sqrt(q.fLow * q.fHigh); q.fLow = Math.max(FMIN, c / Math.sqrt(ra)); q.fHigh = Math.min(FMAX, c * Math.sqrt(ra)); }
    q.len = Math.max(0.5, len); q.start = Math.max(0, Math.min(patch.dur - q.len, keepStart ? q.start : mid - q.len / 2));
  }
  // a dark drawing on a see-through background would be black on black, so its shape is used instead
  function inkUp(g) {
    const d = g.getImageData(0, 0, IW, IH), x = d.data; let clear = 0, top = 0; for (let i = 0; i < x.length; i += 4) { if (x[i + 3] < 16) clear++; else top = Math.max(top, Math.max(x[i], x[i + 1], x[i + 2]) * x[i + 3] / 255); }
    if (clear < IW * IH * 0.01 || clear === IW * IH || top > 90) return; for (let i = 0; i < x.length; i += 4) x[i] = x[i + 1] = x[i + 2] = 255; g.putImageData(d, 0, 0);
  }
  function loadImage(src, key) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => { const c = h('canvas', { width: IW, height: IH }), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, IW, IH); inkUp(g); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, IW, IH); registerCanvas(key, c); if (im.naturalHeight) imgAspect.set(key, im.naturalWidth / im.naturalHeight); res(true); };
      im.onerror = () => res(false);
      im.src = src;
    });
  }
  function defaultImage() {
    const c = h('canvas', { width: IW, height: IH }), g = c.getContext('2d'), cx = IW / 2, cy = IH / 2;
    g.fillStyle = '#000'; g.fillRect(0, 0, IW, IH); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
    g.lineWidth = 7; g.beginPath(); g.moveTo(40, cy); g.quadraticCurveTo(cx, -30, IW - 40, cy); g.quadraticCurveTo(cx, IH + 30, 40, cy); g.stroke();
    g.lineWidth = 2;
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.globalAlpha = 0.45 + 0.4 * ((i * 7) % 5) / 5; g.beginPath(); g.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34); g.lineTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74); g.stroke(); }
    g.globalAlpha = 1; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 78, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx, cy, 26, 0, 7); g.fill();
    g.lineWidth = 4;
    for (let i = 0; i < 9; i++) { const x = 90 + i * 41.5, t = (x - 40) / (IW - 80), y = cy - 4 * t * (1 - t) * (cy + 12) * 0.92; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + (x - cx) * 0.12, y - 30); g.stroke(); }
    registerCanvas('eye', c);
  }
  const readURL = f => new Promise(res => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.readAsDataURL(f); });
  async function addPictures(files) {
    files = [...files].filter(f => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); if (!files.length) return;
    const ref = curPic() || { len: Math.min(8, patch.dur * 0.4), fLow: 400, fHigh: 9000 };
    // a lone built-in eye is a placeholder: the first real picture takes its place
    const swap = patch.images.length === 1 && patch.images[0].key === 'eye' ? patch.images[0] : null;
    let end = patch.images.reduce((m, q) => Math.max(m, q.start + q.len), 0), bad = 0;
    for (const f of files) {
      const key = 'i' + (uid++) + Date.now().toString(36);
      if (!await loadImage(await readURL(f), key)) { bad++; continue; }
      if (swap && swap.key === 'eye') { swap.key = key; delete swap.aspect; trueShape(swap); selImg = swap.id; continue; }
      const len = Math.min(ref.len, patch.dur), q = picture(key, { start: Math.max(0, Math.min(patch.dur - len, end)), len, fLow: ref.fLow, fHigh: ref.fHigh });
      trueShape(q, true); end = q.start + q.len; patch.images.push(q); selImg = q.id;
    }
    patch.sigil.on = true; buildImages(); drawOverlay(); schedule();
    if (bad) status(`${bad} of those files could not be read as pictures.`);
  }
  // typed words become a picture, so a message can be hidden in the sound
  function addWords(text) {
    text = text.replace(/^[\s\/]+|[\s\/]+$/g, ''); if (!text) return status('Type a word or two first. A slash between words starts a new line.');
    placePicture(wordsKey(text));
  }
  function wordsKey(text) {
    const c = h('canvas', { width: IW, height: IH }), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, IW, IH);
    const lines = text.split(/\s*\/\s*/).slice(0, 4), face = '"Arial Black", "Helvetica Neue", Arial, sans-serif'; let size = Math.min(200, (IH - 30) / lines.length);
    g.font = `900 ${size}px ${face}`; const widest = Math.max(...lines.map(t => g.measureText(t).width)); if (widest > IW - 30) size *= (IW - 30) / widest;
    g.font = `900 ${size}px ${face}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((t, i) => g.fillText(t, IW / 2, IH / 2 + (i - (lines.length - 1) / 2) * size * 1.05));
    const key = 't' + (uid++) + Date.now().toString(36); registerCanvas(key, c); return key;
  }
  function placePicture(key) {
    const ref = curPic() || { len: Math.min(8, patch.dur * 0.4), fLow: 400, fHigh: 9000 }, lone = patch.images.length === 1 && patch.images[0].key === 'eye' ? patch.images[0] : null;
    if (lone) { lone.key = key; delete lone.aspect; trueShape(lone); selImg = lone.id; }
    else { const len = Math.min(ref.len, patch.dur), end = patch.images.reduce((m, q) => Math.max(m, q.start + q.len), 0), q = picture(key, { start: Math.max(0, Math.min(patch.dur - len, end)), len, fLow: ref.fLow, fHigh: ref.fHigh }); trueShape(q, true); patch.images.push(q); selImg = q.id; }
    patch.sigil.on = true; buildImages(); drawOverlay(); schedule();
  }
  // ---------- sample pictures, all drawn here from shapes ----------
  const ell = (g, x, y, rx, ry, rot) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, 7); g.fill(); };
  const SAMPLES = {
    eye: { name: 'Eye' },
    skull: { name: 'Skull', draw(g) {
      ell(g, 256, 104, 94, 90); g.beginPath(); g.roundRect(204, 150, 104, 70, 14); g.fill();
      g.fillStyle = '#000'; ell(g, 216, 112, 25, 29); ell(g, 296, 112, 25, 29);
      g.beginPath(); g.moveTo(256, 138); g.lineTo(243, 168); g.lineTo(269, 168); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 4; g.beginPath(); for (let x = 222; x <= 290; x += 17) { g.moveTo(x, 184); g.lineTo(x, 222); } g.moveTo(204, 198); g.lineTo(308, 198); g.stroke();
    } },
    moth: { name: 'Moth', draw(g) {
      for (const s of [-1, 1]) {
        const X = d => 256 + s * d;
        g.globalAlpha = 0.85; g.beginPath(); g.moveTo(X(6), 108); g.bezierCurveTo(X(70), 10, X(230), 0, X(236), 70); g.bezierCurveTo(X(236), 120, X(120), 150, X(6), 132); g.fill();
        g.globalAlpha = 0.6; g.beginPath(); g.moveTo(X(6), 130); g.bezierCurveTo(X(110), 150, X(170), 190, X(120), 236); g.bezierCurveTo(X(70), 250, X(20), 200, X(6), 160); g.fill();
        g.globalAlpha = 1; g.fillStyle = '#000'; ell(g, X(150), 76, 30, 30); g.fillStyle = '#fff'; ell(g, X(150), 76, 13, 13); g.fillStyle = '#000'; ell(g, X(150), 76, 5, 5); ell(g, X(84), 190, 14, 14); g.fillStyle = '#fff';
        g.lineWidth = 3; g.beginPath(); g.moveTo(X(4), 84); g.quadraticCurveTo(X(30), 30, X(64), 22); g.stroke();
      }
      ell(g, 256, 140, 11, 66); ell(g, 256, 82, 13, 13);
    } },
    hand: { name: 'Hand', draw(g) {
      g.beginPath(); g.roundRect(204, 128, 104, 104, 34); g.fill(); g.fillRect(226, 214, 60, 42);
      g.lineWidth = 23; g.beginPath(); for (const [a, b, c, d] of [[222, 150, 196, 52], [246, 140, 238, 22], [272, 140, 282, 28], [296, 150, 322, 60], [214, 204, 150, 150]]) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
    } },
    tree: { name: 'Dead tree', draw(g) {
      const r = D_rng(41), br = (x, y, a, len, w, d) => {
        const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
        if (d) for (let i = 0, k = 2 + (r() < 0.35); i < k; i++) br(x2, y2, a + (i - (k - 1) / 2) * (0.45 + r() * 0.4) + (r() - 0.5) * 0.3, len * (0.66 + r() * 0.14), Math.max(1, w * 0.68), d - 1);
      };
      br(256, 256, -Math.PI / 2, 62, 13, 7);
    } },
    doorway: { name: 'Figure in a doorway', draw(g) {
      g.globalAlpha = 0.9; g.fillRect(190, 16, 132, 240); g.globalAlpha = 0.25; g.beginPath(); g.moveTo(190, 256); g.lineTo(322, 256); g.lineTo(420, 256); g.lineTo(322, 190); g.fill();
      g.globalAlpha = 1; g.fillStyle = '#000'; ell(g, 256, 104, 17, 20); g.beginPath(); g.moveTo(228, 132); g.lineTo(284, 132); g.lineTo(292, 210); g.lineTo(276, 256); g.lineTo(236, 256); g.lineTo(220, 210); g.fill();
    } },
    moon: { name: 'Moon', draw(g) {
      ell(g, 256, 124, 96, 96); g.fillStyle = 'rgba(0,0,0,.35)'; for (const [x, y, s] of [[226, 96, 22], [290, 150, 28], [276, 84, 12], [220, 158, 14], [300, 106, 9]]) ell(g, x, y, s, s);
      g.fillStyle = 'rgba(255,255,255,.45)'; for (const [x, y, w] of [[150, 150, 150], [330, 176, 170], [230, 210, 200], [380, 90, 90]]) ell(g, x, y, w, 7);
    } },
    face: { name: 'Hollow face', draw(g) {
      g.filter = 'blur(3px)'; g.globalAlpha = 0.8; ell(g, 256, 128, 84, 118); g.globalAlpha = 1;
      g.fillStyle = '#000'; ell(g, 224, 100, 19, 31, 0.25); ell(g, 288, 100, 19, 31, -0.25); ell(g, 256, 192, 21, 44); g.filter = 'none';
    } },
    keyhole: { name: 'Keyhole', draw(g) { ell(g, 256, 92, 50, 50); g.beginPath(); g.moveTo(236, 118); g.lineTo(276, 118); g.lineTo(304, 234); g.lineTo(208, 234); g.fill(); } },
    spiral: { name: 'Spiral', draw(g) {
      g.lineWidth = 5; g.beginPath(); for (let t = 0; t < 34; t += 0.05) { const rr = 3 * Math.exp(0.112 * t), x = 256 + Math.cos(t) * rr * 1.9, y = 128 + Math.sin(t) * rr; t ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    } },
    rings: { name: 'Ripples', draw(g) { g.lineWidth = 3; for (let i = 1; i < 12; i++) { g.globalAlpha = 1 - i / 13; g.beginPath(); g.ellipse(256, 128, i * 21, i * 10.5, 0, 0, 7); g.stroke(); } } },
    sigil: { name: 'A new sigil every time', fresh: true, draw(g, seed) {
      const r = D_rng(seed || 5), n = 5 + ((r() * 5) | 0), R0 = 112, P = i => [256 + Math.cos(i / n * 6.2832 - 1.5708) * R0 * 1.7, 128 + Math.sin(i / n * 6.2832 - 1.5708) * R0];
      let k = 2 + ((r() * (n - 3)) | 0); const gcd = (a, b) => b ? gcd(b, a % b) : a; while (gcd(k, n) > 1) k--; if (k < 2 && n > 4) k = 2;
      g.lineWidth = 4; g.beginPath(); g.ellipse(256, 128, R0 * 1.7, R0, 0, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.ellipse(256, 128, R0 * 1.55, R0 * 0.91, 0, 0, 7); g.stroke();
      g.lineWidth = 4; g.beginPath(); for (let i = 0, j = 0; i <= n; i++, j = (j + k) % n) { const [x, y] = P(j); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      for (let i = 0; i < n; i++) if (r() < 0.6) { const [x, y] = P(i); ell(g, x, y, 9, 9); }
      g.lineWidth = 3; const m = (r() * 3) | 0;
      if (m === 0) { g.beginPath(); g.moveTo(256, 96); g.lineTo(256, 160); g.moveTo(234, 118); g.lineTo(278, 118); g.stroke(); }
      else if (m === 1) { ell(g, 256, 128, 20, 20); g.fillStyle = '#000'; ell(g, 266, 124, 17, 17); }
      else { g.beginPath(); g.ellipse(256, 128, 34, 16, 0, 0, 7); g.stroke(); ell(g, 256, 128, 8, 8); }
    } }
  };
  function D_rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function sampleCanvas(k, seed) {
    const c = h('canvas', { width: IW, height: IH }), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, IW, IH);
    g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; SAMPLES[k].draw(g, seed); return c;
  }
  const useSample = k => placePicture(sampleKey(k));
  function sampleKey(k) {
    const s = SAMPLES[k]; let key = k === 'eye' ? 'eye' : 'smp-' + k;
    if (s.fresh) { key = 'sg' + (uid++) + Date.now().toString(36); registerCanvas(key, sampleCanvas(k, (Math.random() * 1e9) | 0)); }
    else if (!imgStore.has(key)) registerCanvas(key, sampleCanvas(k));
    return key;
  }
  function buildSamples() {
    const box = $('#samples');
    for (const k in SAMPLES) box.append(h('button', { class: 'frame', title: SAMPLES[k].name, 'aria-label': 'Add sample picture: ' + SAMPLES[k].name, style: `background-image:url(${k === 'eye' ? imgStore.get('eye') : sampleCanvas(k).toDataURL('image/jpeg', 0.7)})`, onclick: () => useSample(k) }));
  }

  // ---------- séance: roll the dice and see what turns up ----------
  const pick = a => a[(Math.random() * a.length) | 0];
  function seance() {
    if (exporting) return; keepReel();
    const pool = Object.keys(D.ENGINES).filter(t => !D.ENGINES[t].sample), want = 2 + ((Math.random() * 3) | 0), types = [pick(['swarm', 'endless', 'resonator'])];
    while (types.length < want) { const t = pick(pool); if (!types.includes(t)) types.push(t); }
    const layers = types.map((t, i) => {
      const p = {};
      for (const s of D.ENGINES[t].params) {
        if (s.opts) { p[s.k] = pick(s.opts); continue; }
        let u = Math.random(); if (/^(freq|base|pitch)$/.test(s.k)) u *= 0.45; if (t === 'logistic' && s.k === 'rate') u *= 0.6;
        p[s.k] = D.mapU(s, u); if (s.step) p[s.k] = Math.round(p[s.k] / s.step) * s.step;
      }
      return layer(t, p, { gain: i ? -8 - Math.random() * 10 : -6, fin: Math.random() < 0.3 ? Math.random() * 0.3 : 0 });
    });
    const scales = D.SIGIL.find(s => s.k === 'scale').opts;
    const p = base(layers, { glow: 0.45 + Math.random() * 0.55, carve: Math.random() * 0.6, jitter: Math.random(), harm: Math.random(), scale: pick(scales), smear: Math.random() * 0.5, root: pick([41, 49, 55, 65, 73]) },
      { decay: 4 + Math.random() * 10, mix: 0.25 + Math.random() * 0.3 }, { level: patch.master.level }, patch.dur);
    p.filmStart = patch.filmStart; p.paint = clone(patch.paint);
    const lone = patch.images.length === 1 && patch.images[0].key === 'eye';
    if (!lone) p.images = clone(patch.images);
    omen = `${pick(['The', 'A', 'Your'])} ${pick(['drowned', 'patient', 'hollow', 'unfinished', 'borrowed', 'sleepless', 'ninth', 'wrong', 'buried', 'listening'])} ${pick(['choir', 'visitor', 'clock', 'lullaby', 'radio', 'congregation', 'breath', 'tenant', 'signal', 'procession'])} ${pick(['under the stairs', 'in the walls', 'behind the mirror', 'at the foot of the bed', 'below the ice', 'in the next room', 'on the dead channel', 'beneath the orchard', 'at the end of the hall'])}`;
    adopt(p);
    if (lone) useSample(pick(Object.keys(SAMPLES).filter(k => k !== 'eye')));
  }

  function spreadEvenly() {
    const list = [...patch.images].sort((a, b) => a.start - b.start), slot = patch.dur / list.length;
    list.forEach((q, i) => { q.len = slot * 0.9; q.start = i * slot + slot * 0.05; });
    buildImages(); drawOverlay(); schedule();
  }

  // ---------- the math inside a layer, drawn on its card ----------
  let mandel = null;
  const MB = { x0: -2.15, x1: 0.75, y0: -1.2, y1: 1.2, w: 300, h: 180 };
  function mandelImage() {
    if (mandel) return mandel;
    const c = h('canvas', { width: MB.w, height: MB.h }), g = c.getContext('2d'), im = g.createImageData(MB.w, MB.h), px = im.data;
    for (let py = 0; py < MB.h; py++) for (let qx = 0; qx < MB.w; qx++) {
      const cx = MB.x0 + qx / MB.w * (MB.x1 - MB.x0), cy = MB.y1 - py / MB.h * (MB.y1 - MB.y0); let zx = 0, zy = 0, it = 0;
      while (it < 120 && zx * zx + zy * zy <= 4) { const t = zx * zx - zy * zy + cx; zy = 2 * zx * zy + cy; zx = t; it++; }
      const v = it === 120 ? 0 : Math.min(200, 50 + it * 5), i = (py * MB.w + qx) * 4; px[i] = LUT[v * 3]; px[i + 1] = LUT[v * 3 + 1]; px[i + 2] = LUT[v * 3 + 2]; px[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return mandel = c;
  }
  function vizBox(l, E) {
    const p = l.p, rows = {};
    if (E.viz === 'orbit') {
      const c = h('canvas', { class: 'viz map', width: MB.w, height: MB.h, title: 'Click or drag to choose the point whose orbit you hear' });
      const X = x => (x - MB.x0) / (MB.x1 - MB.x0) * MB.w, Y = y => (MB.y1 - y) / (MB.y1 - MB.y0) * MB.h;
      const draw = () => {
        const g = c.getContext('2d'); g.drawImage(mandelImage(), 0, 0);
        let zx = 0, zy = 0; g.strokeStyle = E.color; g.lineWidth = 1; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(X(0), Y(0));
        for (let k = 0; k < Math.round(p.depth); k++) { const t = zx * zx - zy * zy + p.cx; zy = 2 * zx * zy + p.cy; zx = t; if (zx * zx + zy * zy > 4) { zx = 0; zy = 0; g.moveTo(X(0), Y(0)); } else g.lineTo(X(zx), Y(zy)); }
        g.stroke(); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(p.cx), Y(p.cy), 5, 0, 7); g.stroke();
      };
      const pick = e => {
        const r = c.getBoundingClientRect();
        p.cx = Math.max(-2, Math.min(0.6, MB.x0 + (e.clientX - r.left) / r.width * (MB.x1 - MB.x0))); p.cy = Math.max(-1.2, Math.min(1.2, MB.y1 - (e.clientY - r.top) / r.height * (MB.y1 - MB.y0)));
        for (const k of ['cx', 'cy']) if (rows[k] && !rows[k].classList.contains('automated')) rows[k].refresh();
        draw(); schedule();
      };
      c.onpointerdown = e => { c.setPointerCapture(e.pointerId); pick(e); }; c.onpointermove = e => { if (e.buttons & 1) pick(e); };
      return { el: c, rows, draw };
    }
    if (E.viz === 'pulse') {
      const c = h('canvas', { class: 'viz', width: 300, height: 130 });
      const draw = () => {
        const g = c.getContext('2d'), N = Math.round(p.steps), K = Math.min(N, Math.round(p.hits)), rot = Math.round(p.rot), cx = 150, cy = 65, R0 = 50, hits = [];
        g.fillStyle = C.well; g.fillRect(0, 0, 300, 130); g.strokeStyle = C.i(.25); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R0, 0, 7); g.stroke();
        for (let i = 0; i < N; i++) { const s = (i + rot) % N, a = i / N * 6.2832 - 1.5708, x = cx + Math.cos(a) * R0, y = cy + Math.sin(a) * R0, on = (s * K) % N < K; if (on) hits.push([x, y]); g.fillStyle = on ? E.color : C.i(.35); g.beginPath(); g.arc(x, y, on ? 5 : 2, 0, 7); g.fill(); }
        g.strokeStyle = E.color; g.globalAlpha = 0.6; g.beginPath(); hits.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke(); g.globalAlpha = 1;
      };
      return { el: c, rows, draw };
    }
    const c = h('canvas', { class: 'viz', width: 300, height: 160 });
    const draw = () => {
      const g = c.getContext('2d'), w = c.width, hh = c.height, N = 3000, sc = 0.44 * hh / (1 + p.second), TAU = Math.PI * 2;
      g.fillStyle = C.well; g.fillRect(0, 0, w, hh); g.strokeStyle = E.color; g.lineWidth = 1; g.globalAlpha = 0.75; g.beginPath();
      for (let i = 0; i <= N; i++) {
        const u = i / N, t = u * TAU * 12, e = p.friction > 0 ? Math.exp(-u * p.friction * 3) : 1, py = p.ry * t + p.detune * 0.12 * t;
        const x = (Math.sin(p.rx * t) + p.second * Math.sin(p.rx * t * p.r2)) * e, y = (Math.sin(py + p.phase * TAU) + p.second * Math.sin(py * p.r2 + p.phase * Math.PI)) * e;
        i ? g.lineTo(w / 2 + x * sc * 1.6, hh / 2 - y * sc) : g.moveTo(w / 2 + x * sc * 1.6, hh / 2 - y * sc);
      }
      g.stroke(); g.globalAlpha = 1;
    };
    return { el: c, rows, draw };
  }

  // ---------- spectrogram ----------
  const spec = $('#spec'), over = $('#over'), FMIN = 20, FMAX = 20000, LR = Math.log(FMAX / FMIN);
  // the view window: both the editing view and the reveal view can zoom and pan
  const EV = { t0: 0, t1: 1, f0: FMIN, f1: FMAX, black: -72, gamma: 1 };
  let reveal = null;
  const VW = () => reveal ? reveal.vw : EV;
  const shown = () => reveal || result;
  const curDur = () => reveal ? reveal.dur : patch.dur;
  const fOfY = v => { const V = VW(); return view === 'log' ? V.f1 * Math.pow(V.f0 / V.f1, v) : V.f1 - (V.f1 - V.f0) * v; };
  const yOfF = f => { const V = VW(); return view === 'log' ? Math.log(V.f1 / f) / Math.log(V.f1 / V.f0) : (V.f1 - f) / (V.f1 - V.f0); };
  const xOfT = t => { const V = VW(); return (t / curDur() - V.t0) / (V.t1 - V.t0); };
  const tOfX = u => { const V = VW(); return (V.t0 + u * (V.t1 - V.t0)) * curDur(); };
  function drawSpec() {
    const res = shown(); if (!res) return;
    if (view === 'wave') return drawWave(res);
    const V = VW(), SW = res.specW, W = 1400, H = res.specH, PH = 420, S = res.spec, binHz = SR / 2 / H, s0 = res.s0 || 0, s1 = res.s1 == null ? 1 : res.s1;
    spec.width = W; spec.height = PH;
    const g = spec.getContext('2d'), im = g.createImageData(W, PH), px = im.data, lo = new Int32Array(PH), hi = new Int32Array(PH), tone = new Uint8Array(256);
    for (let i = 0; i < 256; i++) { const db = i / 2.55 - 100, u = Math.max(0, Math.min(1, (db - V.black) / (-V.black))); tone[i] = Math.pow(u, V.gamma) * 255; }
    for (let y = 0; y < PH; y++) {
      const a = Math.floor(fOfY((y + 1) / PH) / binHz), b = Math.ceil(fOfY(y / PH) / binHz);
      lo[y] = Math.max(0, Math.min(H - 1, a)); hi[y] = Math.max(lo[y] + 1, Math.min(H, b));
    }
    for (let x = 0; x < W; x++) {
      const col = Math.floor(((V.t0 + (x + 0.5) / W * (V.t1 - V.t0)) - s0) / (s1 - s0) * SW), o = col * H, ok = col >= 0 && col < SW;
      for (let y = 0; y < PH; y++) {
        let m = 0; if (ok) for (let k = lo[y]; k < hi[y]; k++) if (S[o + k] > m) m = S[o + k];
        m = tone[m];
        const i = (y * W + x) * 4; px[i] = LUT[m * 3]; px[i + 1] = LUT[m * 3 + 1]; px[i + 2] = LUT[m * 3 + 2]; px[i + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0); drawOverlay();
  }
  function drawWave(res) {
    const V = VW(), W = 1400, PH = 420, n = res.L.length, a = V.t0 * n, sp = (V.t1 - V.t0) * n; spec.width = W; spec.height = PH;
    const g = spec.getContext('2d'); g.fillStyle = C.well; g.fillRect(0, 0, W, PH);
    [res.L, res.R].forEach((x, ch) => {
      const cy = PH * (ch ? 0.75 : 0.25), amp = PH * 0.23; g.fillStyle = C.i(.18); g.fillRect(0, cy, W, 1);
      for (let px = 0; px < W; px++) {
        const i0 = Math.max(0, Math.floor(a + px / W * sp)), i1 = Math.min(n, Math.max(i0 + 1, Math.floor(a + (px + 1) / W * sp))), st = Math.max(1, ((i1 - i0) / 400) | 0); let lo = 1, hi = -1, sq = 0, c = 0;
        for (let i = i0; i < i1; i += st) { const v = x[i]; if (v < lo) lo = v; if (v > hi) hi = v; sq += v * v; c++; }
        if (!c) continue; const rms = Math.sqrt(sq / c);
        g.fillStyle = C.wave; g.fillRect(px, cy - hi * amp, 1, Math.max(1, (hi - lo) * amp));
        g.fillStyle = C.core; g.fillRect(px, cy - rms * amp, 1, Math.max(1, 2 * rms * amp));
      }
    });
    drawOverlay();
  }
  function boxRect(q, w, hh) { const x = xOfT(q.start) * w, y = yOfF(Math.min(q.fHigh, FMAX)) * hh; return [x, y, xOfT(q.start + q.len) * w - x, yOfF(Math.max(q.fLow, FMIN)) * hh - y]; }
  const nice = x => { const p = Math.pow(10, Math.floor(Math.log10(x))), m = x / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
  const hz = f => f >= 1000 ? +(f / 1000).toFixed(2) + ' kHz' : +f.toFixed(1) + ' Hz';
  const tc = t => { if (t < -0.5) return '−' + tc(-t); t = Math.max(0, Math.round(t)); const hr = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (hr ? hr + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const parseTC = s => { const p = String(s).trim().split(':').map(Number); return p.some(isNaN) ? 0 : Math.max(0, p.reduce((a, b) => a * 60 + b, 0)); };
  const clock = (t, step) => { const f = t + (reveal ? 0 : patch.filmStart); return f >= 60 && step >= 1 ? tc(f) : +f.toFixed(2) + ' s'; };
  function drawOverlay() {
    const r = over.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = r.width, hh = r.height;
    if (!w || !patch) return;
    if (over.width !== Math.round(w * dpr) || over.height !== Math.round(hh * dpr)) { over.width = Math.round(w * dpr); over.height = Math.round(hh * dpr); }
    const g = over.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const V = VW();
    if (reveal) {
      const xr = Math.max(-28, xOfT(reveal.max) * w), gr = g.createLinearGradient(xr, 0, xr + 28, 0);
      gr.addColorStop(0, C.w(0)); gr.addColorStop(1, C.w(1));
      g.fillStyle = gr; g.fillRect(xr, 0, 28, hh); g.fillStyle = C.well; g.fillRect(xr + 28, 0, w, hh);
    }
    g.font = '11px ' + getComputedStyle(document.body).fontFamily; g.textBaseline = 'middle';
    let ticks = [];
    if (view === 'wave') { g.fillStyle = C.i(.6); g.fillText('left', 8, 14); g.fillText('right', 8, hh / 2 + 14); }
    else if (view === 'log') for (let d = 10; d <= 10000; d *= 10) for (const m of [1, 2, 5]) if (d * m > V.f0 * 1.05 && d * m < V.f1 * 0.95) ticks.push(d * m);
    if (view !== 'wave' && ticks.length < 3) { ticks = []; const st = nice((V.f1 - V.f0) / 6); for (let f = Math.ceil(V.f0 / st) * st; f < V.f1; f += st) if (f > V.f0) ticks.push(f); }
    for (const f of ticks) {
      const y = yOfF(f) * hh; g.fillStyle = C.i(.10); g.fillRect(0, y, w, 1);
      g.fillStyle = C.i(.6); g.fillText(hz(f), 8, y - 8);
    }
    const ta = tOfX(0), tb = tOfX(1), stepT = nice((tb - ta) / 9); g.textBaseline = 'bottom';
    for (let t = Math.ceil(ta / stepT + 1e-6) * stepT; t < tb - stepT * 0.2; t += stepT) { const x = xOfT(t) * w; g.fillStyle = C.i(.10); g.fillRect(x, 0, 1, hh); g.fillStyle = C.i(.6); g.fillText(clock(t, stepT), x + 5, hh - 5); }
    if (!reveal && patch.sigil.on && view !== 'wave') {
      [...patch.images].sort((a, b) => a.start - b.start).forEach((q, i) => {
        const [x, y, bw, bh] = boxRect(q, w, hh), on = q.id === selImg;
        g.strokeStyle = on ? C.pencil : C.p(.5); g.lineWidth = 1; g.setLineDash(on ? [] : [5, 4]); g.strokeRect(x + .5, y + .5, bw, bh); g.setLineDash([]);
        g.fillStyle = g.strokeStyle; g.textBaseline = 'bottom'; g.fillText(on ? `picture ${i + 1}, drag to move` : String(i + 1), Math.max(x + 4, 52), y - 3);
      });
    }
    if (!reveal && brush.tool !== 'select') {
      const m = paintMap(w, hh);
      g.globalAlpha = 0.8; for (const c of [PC.add, PC.cut]) g.drawImage(c, m.tx, m.ty, w * m.sx, hh * m.sy, 0, 0, w, hh); g.globalAlpha = 1;
      if (cur) { g.strokeStyle = brush.tool === 'cut' ? C.hot : brush.tool === 'erase' ? C.ink : C.pencil; g.lineWidth = 1; g.beginPath(); g.arc(cur[0], cur[1], brush.size, 0, 7); g.stroke(); }
    }
    if (reveal && !playing && reveal.max === 0) { g.fillStyle = C.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 20px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif'; g.fillText('Press Play to develop the picture', w / 2, hh / 2); g.textAlign = 'left'; }
    if (shown()) { const x = xOfT(pos()) * w; g.fillStyle = '#fff'; g.fillRect(x, 0, 1.5, hh); }
  }

  // ---------- zoom, pan, fit ----------
  let respecT = 0;
  function respecSoon() {
    clearTimeout(respecT);
    respecT = setTimeout(() => { const c = shown(); if (!c) return; const n = c.L.length, v = VW(); Object.assign(c, D.spectro(c.L, c.R, Math.floor(v.t0 * n), Math.ceil(v.t1 * n)), { s0: v.t0, s1: v.t1 }); drawSpec(); }, 160);
  }
  function viewChanged(timeMoved) {
    const V = VW(); let sp = V.t1 - V.t0;
    sp = Math.max(Math.min(1, 0.25 / curDur()), Math.min(1, sp)); V.t0 = Math.max(0, Math.min(1 - sp, V.t0)); V.t1 = V.t0 + sp;
    const zoomed = sp < 1 || V.f0 > FMIN * 1.01 || V.f1 < FMAX * 0.99; if (!reveal && film) saveSoon();
    $('#whole').hidden = !zoomed || !!reveal; $('#pan').hidden = sp >= 1;
    drawSpec(); drawOverlay(); drawLane(); drawPan();
    if (timeMoved && shown()) respecSoon();
  }
  function zoomTime(k, u) { const V = VW(), c = V.t0 + u * (V.t1 - V.t0), sp = Math.min(1, (V.t1 - V.t0) * k); V.t0 = c - u * sp; V.t1 = V.t0 + sp; viewChanged(true); }
  function zoomPitch(k, v) {
    if (view === 'wave') return; const V = VW(), c = fOfY(v);
    if (view === 'log') { const ra = Math.max(1.15, Math.min(FMAX / FMIN, Math.pow(V.f1 / V.f0, k))); V.f1 = c * Math.pow(ra, v); V.f0 = V.f1 / ra; if (V.f1 > FMAX) { V.f1 = FMAX; V.f0 = FMAX / ra; } if (V.f0 < FMIN) { V.f0 = FMIN; V.f1 = FMIN * ra; } }
    else { const sp = Math.max(100, Math.min(FMAX - FMIN, (V.f1 - V.f0) * k)); V.f1 = c + v * sp; V.f0 = V.f1 - sp; if (V.f1 > FMAX) { V.f1 = FMAX; V.f0 = FMAX - sp; } if (V.f0 < FMIN) { V.f0 = FMIN; V.f1 = FMIN + sp; } }
    viewChanged(false);
  }
  function showAll() { Object.assign(VW(), { t0: 0, t1: 1, f0: FMIN, f1: FMAX }); viewChanged(true); }
  function fitPicture() {
    const F = reveal.full, W = F.specW, H = F.specH, S = F.spec, binHz = SR / 2 / H; let mx = 0;
    for (let i = 0; i < S.length; i += 7) if (S[i] > mx) mx = S[i];
    const th = Math.max(40, mx - 45 * 2.55), rows = new Uint32Array(H), cols = new Uint32Array(W);
    for (let x = 0; x < W; x++) for (let k = 2; k < H; k++) if (S[x * H + k] > th) { rows[k]++; cols[x]++; }
    const need = Math.max(2, W * 0.01); let k0 = 2, k1 = H - 1, x0 = 0, x1 = W - 1;
    while (k0 < k1 && rows[k0] < need) k0++; while (k1 > k0 && rows[k1] < need) k1--;
    while (x0 < x1 && cols[x0] < 3) x0++; while (x1 > x0 && cols[x1] < 3) x1--;
    const V = reveal.vw, pt = Math.max(0.01, (x1 - x0) / W * 0.04);
    V.t0 = Math.max(0, x0 / W - pt); V.t1 = Math.min(1, (x1 + 1) / W + pt);
    V.f0 = Math.max(FMIN, k0 * binHz / 1.12); V.f1 = Math.min(FMAX, k1 * binHz * 1.12); if (V.f1 < V.f0 * 1.2) V.f1 = V.f0 * 1.2;
    viewChanged(true);
  }
  over.addEventListener('wheel', e => {
    e.preventDefault();
    const r = over.getBoundingClientRect(), V = VW();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.shiftKey) { const sp = V.t1 - V.t0; V.t0 += e.deltaX / r.width * sp; V.t1 = V.t0 + sp; return viewChanged(true); }
    const k = Math.exp((e.deltaY || e.deltaX) * 0.0018);
    if (e.shiftKey || e.ctrlKey) zoomPitch(k, (e.clientY - r.top) / r.height); else zoomTime(k, (e.clientX - r.left) / r.width);
  }, { passive: false });
  // the strip under the picture shows which part of the reel is in view; drag it to move along
  const pan = $('#pan');
  function drawPan() {
    if (pan.hidden) return; const r = pan.getBoundingClientRect(), V = VW(), g = pan.getContext('2d');
    if (!r.width) return; pan.width = r.width; pan.height = r.height;
    g.fillStyle = C.edge; g.fillRect(0, 3, r.width, r.height - 6); g.fillStyle = C.ink; g.fillRect(V.t0 * r.width, 0, Math.max(6, (V.t1 - V.t0) * r.width), r.height);
    if (shown()) { g.fillStyle = C.pencil; g.fillRect(pos() / curDur() * r.width, 0, 1.5, r.height); }
  }
  const panTo = e => { const r = pan.getBoundingClientRect(), V = VW(), sp = V.t1 - V.t0; V.t0 = (e.clientX - r.left) / r.width - sp / 2; V.t1 = V.t0 + sp; viewChanged(true); };
  pan.onpointerdown = e => { pan.setPointerCapture(e.pointerId); panTo(e); };
  pan.onpointermove = e => { if (e.buttons & 1) panTo(e); };

  // ---------- pointer on the picture ----------
  let drag = null;
  over.onpointerdown = e => {
    const r = over.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    over.setPointerCapture(e.pointerId);
    if (reveal) { drag = { rv: true, mx, my, r, v: Object.assign({}, reveal.vw), moved: false }; return; }
    if (brush.tool !== 'select') { snapshot(); stroke = { r, x: mx, y: my, y0: my }; stamp(mx, my, r); drawOverlay(); return; }
    let hit = null;
    if (patch.sigil.on && view !== 'wave') for (const q of patch.images) { const [x, y, bw, bh] = boxRect(q, r.width, r.height); if (mx >= x && mx <= x + bw && my >= y && my <= y + bh && (!hit || q.id === selImg)) hit = q; }
    drag = { mx, my, r, moved: false, pic: hit, s: hit && Object.assign({}, hit), v: Object.assign({}, EV) };
  };
  over.onpointermove = e => {
    const r = (drag && drag.r) || (stroke && stroke.r) || over.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (!reveal && brush.tool !== 'select') {
      let y = my;
      if (stroke) {
        if (e.shiftKey) y = stroke.y0;
        const dx = mx - stroke.x, dy = y - stroke.y, nSt = Math.ceil(Math.hypot(dx, dy) / Math.max(1, brush.size / 3));
        for (let i = 1; i <= nSt; i++) stamp(stroke.x + dx * i / nSt, stroke.y + dy * i / nSt, stroke.r);
        stroke.x = mx; stroke.y = y;
      }
      cur = [mx, y]; drawOverlay(); return;
    }
    if (!drag) return;
    const dx = mx - drag.mx, dy = my - drag.my, V = VW(), v = drag.v, sp = v.t1 - v.t0;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true; if (!drag.moved) return;
    if (drag.rv) {
      V.t0 = Math.max(0, Math.min(1 - sp, v.t0 - dx / r.width * sp)); V.t1 = V.t0 + sp;
      if (view === 'log') { let k = Math.pow(v.f1 / v.f0, dy / r.height); k = Math.max(FMIN / v.f0, Math.min(FMAX / v.f1, k)); V.f0 = v.f0 * k; V.f1 = v.f1 * k; }
      else { let d = dy / r.height * (v.f1 - v.f0); d = Math.max(FMIN - v.f0, Math.min(FMAX - v.f1, d)); V.f0 = v.f0 + d; V.f1 = v.f1 + d; }
      return viewChanged(dx !== 0);
    }
    if (!drag.pic) return;
    const q = drag.pic, s = drag.s; selImg = q.id;
    q.start = Math.max(0, Math.min(patch.dur - 0.5, s.start + dx / r.width * sp * patch.dur));
    if (view === 'log') { let k = Math.pow(V.f1 / V.f0, -dy / r.height); k = Math.max(FMIN / s.fLow, Math.min(FMAX / s.fHigh, k)); q.fLow = s.fLow * k; q.fHigh = s.fHigh * k; }
    else { let d = -dy / r.height * (V.f1 - V.f0); d = Math.max(FMIN - s.fLow, Math.min(FMAX - s.fHigh, d)); q.fLow = s.fLow + d; q.fHigh = s.fHigh + d; }
    drawOverlay();
  };
  over.onpointerleave = () => { cur = null; drawOverlay(); };
  over.onpointerup = e => {
    if (stroke) { stroke = null; commitPaint(); return; }
    if (!drag) return; const d = drag; drag = null;
    if (d.moved) { if (d.pic) { buildImages(); schedule(); } return; }
    if (d.pic && d.pic.id !== selImg) { selImg = d.pic.id; buildImages(); }
    seek(tOfX(d.mx / d.r.width));
  };

  // ---------- automation lane ----------
  let lane = null, lpt = null;
  const laneC = $('#lane'), PAD = 12;
  const lanePts = () => lane && lane.host.auto && lane.host.auto[lane.s.k];
  function openLane(l) {
    lane = l; $('#laneBox').hidden = false; $('#laneBox').style.setProperty('--acc', l.color || C.pencil);
    $('#laneTitle').textContent = `${l.title} ${l.s.label.toLowerCase()} over time`; drawLane(); drawOverlay();
  }
  function closeLane() { lane = null; $('#laneBox').hidden = true; }
  const laneXY = (pt, w, hh) => [(pt[0] - EV.t0) / (EV.t1 - EV.t0) * w, PAD + (1 - pt[1]) * (hh - 2 * PAD)];
  function drawLane() {
    if (!lane) return; const pts = lanePts(); if (!pts) return closeLane();
    const r = laneC.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = r.width, hh = r.height; if (!w) return;
    if (laneC.width !== Math.round(w * dpr)) { laneC.width = Math.round(w * dpr); laneC.height = Math.round(hh * dpr); }
    const g = laneC.getContext('2d'), col = lane.color || C.pencil; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const ta = tOfX(0), tb = tOfX(1), stepT = nice((tb - ta) / 9);
    g.fillStyle = C.i(.10); for (let t = Math.ceil(ta / stepT + 1e-6) * stepT; t < tb; t += stepT) g.fillRect(xOfT(t) * w, 0, 1, hh);
    g.fillRect(0, PAD, w, 1); g.fillRect(0, hh - PAD, w, 1);
    g.font = '11px ' + getComputedStyle(document.body).fontFamily; g.fillStyle = C.i(.6);
    g.textBaseline = 'top'; g.fillText(fmt(D.mapU(lane.s, 1), lane.s), 8, PAD + 3); g.textBaseline = 'bottom'; g.fillText(fmt(D.mapU(lane.s, 0), lane.s), 8, hh - PAD - 3);
    g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath();
    g.moveTo(Math.min(0, laneXY(pts[0], w, hh)[0]), laneXY(pts[0], w, hh)[1]); for (const p of pts) g.lineTo(...laneXY(p, w, hh));
    const last = laneXY(pts[pts.length - 1], w, hh); g.lineTo(Math.max(w, last[0]), last[1]); g.stroke();
    pts.forEach((p, i) => { const [x, y] = laneXY(p, w, hh); g.fillStyle = i === lpt ? '#fff' : col; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); });
    if (lpt != null && pts[lpt]) { const [x, y] = laneXY(pts[lpt], w, hh), t = fmt(D.mapU(lane.s, pts[lpt][1]), lane.s); g.fillStyle = '#fff'; g.textBaseline = 'bottom'; g.textAlign = x > w - 80 ? 'right' : 'left'; g.fillText(t, x + (x > w - 80 ? -8 : 8), Math.max(14, y - 6)); g.textAlign = 'left'; }
    if (result) { g.fillStyle = '#fff'; g.fillRect(xOfT(pos()) * w, 0, 1.5, hh); }
  }
  function laneHit(e) {
    const r = laneC.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, pts = lanePts();
    let best = -1, bd = 11; pts.forEach((p, i) => { const [x, y] = laneXY(p, r.width, r.height), d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = i; } });
    return { t: Math.max(0, Math.min(1, EV.t0 + mx / r.width * (EV.t1 - EV.t0))), u: Math.max(0, Math.min(1, 1 - (my - PAD) / (r.height - 2 * PAD))), i: best };
  }
  laneC.onpointerdown = e => {
    if (!lane) return; const hit = laneHit(e), pts = lanePts();
    if (hit.i < 0) { let k = pts.findIndex(p => p[0] > hit.t); if (k < 0) k = pts.length; pts.splice(k, 0, [hit.t, hit.u]); hit.i = k; }
    lpt = hit.i; laneC.setPointerCapture(e.pointerId); drawLane();
  };
  laneC.onpointermove = e => {
    if (lpt == null || !(e.buttons & 1)) return; const hit = laneHit(e), pts = lanePts();
    pts[lpt][0] = Math.max(lpt ? pts[lpt - 1][0] : 0, Math.min(lpt < pts.length - 1 ? pts[lpt + 1][0] : 1, hit.t)); pts[lpt][1] = hit.u; drawLane();
  };
  laneC.onpointerup = () => { if (lpt != null) { lpt = null; drawLane(); schedule(); } };
  // ready-made curves, so a lane does not have to be drawn point by point
  const SHAPES = {
    Rise: () => [[0, 0], [1, 1]], Fall: () => [[0, 1], [1, 0]], Swell: () => [[0, 0], [0.5, 1], [1, 0]], Dip: () => [[0, 1], [0.5, 0], [1, 1]],
    Tremble: () => Array.from({ length: 65 }, (_, i) => [i / 64, 0.5 + 0.4 * Math.sin(i / 64 * Math.PI * 16)]),
    'Drunk walk': () => { let u = Math.random(); return Array.from({ length: 41 }, (_, i) => { u = Math.max(0, Math.min(1, u + (Math.random() - 0.5) * 0.3)); return [i / 40, u]; }); },
    Stairs: () => { const o = []; for (let i = 0; i < 8; i++) { const u = Math.random(); o.push([i / 8, u], [(i + 1) / 8 - 0.001, u]); } return o; },
    'Outline of the selected picture': () => {
      const q = curPic(), d = q && imgData.get(q.key); if (!d) { status('Select a picture first.'); return null; }
      const o = []; let last = 0.5;
      for (let i = 0; i < 64; i++) { const x = Math.round(i / 63 * (IW - 1)); let sum = 0, top = -1; for (let y = 0; y < IH; y++) { const v = d[y * IW + x]; if (v > 0.25) { if (top < 0) top = y; sum += v; } } if (top >= 0) last = 1 - top / (IH - 1); o.push([i / 63, last]); }
      return o;
    }
  };
  function dropCurve() { if (!lane) return; delete lane.host.auto[lane.s.k]; closeLane(); buildAll(); schedule(); }
  laneC.ondblclick = e => {
    if (!lane) return; const hit = laneHit(e), pts = lanePts(); if (hit.i < 0) return;
    pts.splice(hit.i, 1); if (!pts.length) return dropCurve(); drawLane(); schedule();
  };
  const shapeSel = $('#laneShape'); shapeSel.append(h('option', { value: '' }, 'Use a ready-made curve'), ...Object.keys(SHAPES).map(k => h('option', {}, k)));
  shapeSel.onchange = () => { if (lane && shapeSel.value) { const pts = SHAPES[shapeSel.value](); if (pts) { lane.host.auto[lane.s.k] = pts; drawLane(); schedule(); } } shapeSel.value = ''; };
  $('#laneRemove').onclick = dropCurve; $('#laneClose').onclick = closeLane;

  // ---------- paint ----------
  const PW = 2048, PHH = 384, PC = { add: h('canvas', { width: PW, height: PHH }), cut: h('canvas', { width: PW, height: PHH }) };
  const brush = { tool: 'select', size: 14, strength: 0.7 };
  let undo = [], stroke = null, cur = null;
  const pctx = c => c.getContext('2d', { willReadFrequently: true });
  // paint is stored over the whole reel and the whole pitch range; this maps the current view onto it
  function paintMap(w, hh) { return { sx: PW * (EV.t1 - EV.t0) / w, tx: EV.t0 * PW, sy: PHH * Math.log(EV.f1 / EV.f0) / LR / hh, ty: PHH * Math.log(FMAX / EV.f1) / LR }; }
  function snapshot() { undo.push([pctx(PC.add).getImageData(0, 0, PW, PHH), pctx(PC.cut).getImageData(0, 0, PW, PHH)]); if (undo.length > 16) undo.shift(); }
  function stamp(x, y, r) {
    const er = brush.tool === 'erase', a = brush.strength * (er ? 0.6 : 0.4), m = paintMap(r.width, r.height);
    for (const c of er ? [PC.add, PC.cut] : [brush.tool === 'brush' ? PC.add : PC.cut]) {
      const g = pctx(c), col = c === PC.add ? '232,212,77' : '236,96,124';
      g.setTransform(m.sx, 0, 0, m.sy, m.tx, m.ty);
      g.globalCompositeOperation = er ? 'destination-out' : 'source-over';
      const gr = g.createRadialGradient(x, y, 0, x, y, brush.size);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.55, `rgba(${col},${a * 0.7})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x - brush.size, y - brush.size, brush.size * 2, brush.size * 2);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
  function alphaOf(c) {
    const px = pctx(c).getImageData(0, 0, PW, PHH).data, out = new Float32Array(PW * PHH); let any = false;
    for (let i = 0; i < out.length; i++) { const v = px[i * 4 + 3] / 255; out[i] = v; if (v > 0.02) any = true; }
    return [out, any];
  }
  function commitPaint(quiet) {
    const [add, hasAdd] = alphaOf(PC.add), [cut, hasCut] = alphaOf(PC.cut);
    sendAsset({ type: 'asset', kind: 'paint', w: PW, h: PHH, add, cut, hasAdd, hasCut });
    PC.empty = !hasAdd && !hasCut; PC.urls = PC.empty ? null : { add: PC.add.toDataURL(), cut: PC.cut.toDataURL() }; drawOverlay(); if (!quiet) schedule();
  }
  function paintURLs() { return PC.urls || null; }
  function loadPaint(u, then) {
    pctx(PC.add).clearRect(0, 0, PW, PHH); pctx(PC.cut).clearRect(0, 0, PW, PHH); undo = [];
    if (!u) { commitPaint(true); return then(); }
    let left = 2; const done = () => { if (--left === 0) { commitPaint(true); then(); } };
    for (const k of ['add', 'cut']) { const im = new Image(); im.onload = () => { pctx(PC[k]).drawImage(im, 0, 0, PW, PHH); done(); }; im.onerror = done; im.src = u[k]; }
  }
  function setTool(t) {
    brush.tool = t;
    document.querySelectorAll('#tools [data-tool]').forEach(b => { b.classList.toggle('on', b.dataset.tool === t); b.setAttribute('aria-pressed', b.dataset.tool === t); });
    over.style.cursor = t === 'select' ? '' : 'none';
    if (t !== 'select') { if (!patch.paint.on) { patch.paint.on = true; $('#paintOn').checked = true; schedule(); } if (view !== 'log') { view = 'log'; $('#view').textContent = 'Log scale'; drawSpec(); } }
    drawOverlay();
  }
  function undoPaint() { const u = undo.pop(); if (!u) return status('There are no brush strokes to undo.'); pctx(PC.add).putImageData(u[0], 0, 0); pctx(PC.cut).putImageData(u[1], 0, 0); commitPaint(); }

  // ---------- reveal: play any audio file and watch its spectrogram develop ----------
  function enterReveal(L, R, name) {
    if (room !== 'lab') setRoom('lab'); stopFilm();
    if (playing) stop(); setTool('select'); closeLane();
    const full = D.spectro(L, R);
    reveal = Object.assign({ L, R, name, dur: L.length / SR, max: 0, full, s0: 0, s1: 1, vw: { t0: 0, t1: 1, f0: FMIN, f1: FMAX, black: -72, gamma: 1 } }, full); off = 0;
    const box = $('#revealCtl'); box.textContent = '';
    box.append(ctl({ k: 'black', label: 'Black point', min: -100, max: -20, def: -72, unit: 'dB' }, reveal.vw, drawSpec), ctl({ k: 'gamma', label: 'Contrast', min: 0.4, max: 3, def: 1, log: 1 }, reveal.vw, drawSpec));
    document.body.classList.add('revealing'); $('#revealBar').hidden = false; $('#revealName').textContent = name;
    viewChanged(false); ui();
  }
  function exitReveal() { if (playing) stop(); reveal = null; off = 0; document.body.classList.remove('revealing'); $('#revealBar').hidden = true; viewChanged(true); ui(); }
  async function revealFile(f) {
    status('Reading ' + f.name + '…', true);
    try { const a = await decode(f, 600); enterReveal(a.L, a.R || a.L, f.name); status(f.name + (a.cut ? ', first 10 minutes' : '')); }
    catch (e) { status('Could not read that audio file. Try WAV, MP3, or OGG.'); }
  }


  // ---------- margin notes: the math behind each part, shown only when asked for ----------
  const NOTES = {
    bench: ['Taking a clip apart', 'X(t, f) = |X| · e^(iφ)', 'Noise, Stretch, and Pitch all work on short overlapping Fourier transforms of the clip. Noise reduction measures the average spectrum of the quietest tenth of the clip, and turns down any frequency that is not clearly above it.', 'Stretching writes the same spectra further apart. The magnitudes can be reused as they are, but the phases must be advanced so that each partial carries on smoothly, which is what a phase vocoder does. Pitch is a stretch followed by a change of speed that undoes the change in length. The stretching itself is done by Signalsmith Stretch. A natural voice keeps its formants, the resonances of the throat, where they were while the notes move.', 'Voice is RNNoise, a small network trained by Jean-Marc Valin and Xiph to tell speech from everything else. Every hundredth of a second it sets the level of 22 frequency bands. Turn into notes is Basic Pitch, from Spotify: it looks at two seconds at a time and marks which of the 88 piano keys are sounding and which have just begun. Both only listen. Neither makes any sound of its own.'],
    score: ['Equal temperament', 'f = 440 · 2^((n − 69) / 12)', 'Every semitone multiplies the frequency by the same amount, the twelfth root of two.', 'Turning a melody upside down reflects it about its first note, and playing it backwards reflects it in time. Composers have used both for centuries, and together they form a small symmetry group. The chaotic melody iterates x → 3.86 x (1 − x) and reads each x as a step of the scale. A Euclidean rhythm spreads its hits as evenly as whole steps allow.'],
    eq: ['Filters', 'H(z) = (b₀ + b₁z⁻¹ + b₂z⁻²) / (1 + a₁z⁻¹ + a₂z⁻²)', 'Each tone control is a filter with two poles and two zeros. Moving them around the unit circle decides which frequencies are lifted and which are lowered.'],
    comp: ['Compression', 'out = T + (in − T) / R, in decibels', 'Above the threshold T, every R decibels coming in give one decibel going out. The level is an average over about a hundredth of a second, so the shape of each wave survives and only its loudness changes.'],
    duck: ['Ducking', 'g = 10^(−duck / 20)', 'The loudness of every Dialogue track is turned into a signal between 0 and 1 that means someone is speaking. It is smoothed over a fraction of a second, and used to lower this track. The voice itself is never touched.'],
    fx: ['Effects in a row', 'y = f₃(f₂(f₁(x)))', 'Each effect hands its result to the next, so order matters: an echo of a distorted voice is not the same as a distorted echo. Move an effect earlier with its arrow.', 'Formula is an effect you write yourself. It is a transfer curve: x is the sound at one instant, and the answer replaces it. sin(3*x) folds loud peaks back on themselves, x^3 swallows quiet sounds, and round(x*8)/8 is a very old computer. Any constant offset is taken out for you.'],
    surround: ['Surround', 'L² + R² + C² + Ls² + Rs² = constant', 'A 5.1 cinema has three speakers behind the screen, one on each side at the back, and a subwoofer. Moving a sound toward the back trades front for back along a quarter circle, cos θ and sin θ, so that the power stays the same on the way.', 'On headphones, each speaker is placed around your head with a measured response of a human ear, which is how you can hear behind you with two channels. It is only a preview: the exported file holds the six plain channels.'],
    convolve: ['Convolution', 'y(t) = ∫ x(τ) h(t − τ) dτ', 'A room can be described by its answer to one click, h. Every instant of sound is a small click, so adding up all the answers gives the sound of the room. Here h is decaying noise, and Softness makes its high frequencies die first, as curtains do.'],
    lufs: ['Loudness', 'L = −0.691 + 10 log₁₀ Σ mean(z²)', 'Peak level says little about how loud something sounds. This follows ITU-R BS.1770: the sound is filtered to match the ear, squared, and averaged in blocks of 0.4 seconds. Silence is ignored, then anything more than 10 below the average is ignored too, and what is left is averaged again.', 'The highest peak is estimated between the samples as well as on them, because a player rebuilds the smooth curve that passes through them.'],
    swarm: ['Beating', 'sin a + sin b = 2 sin ½(a + b) · cos ½(a − b)', 'Two tones a few hertz apart sum to one tone whose loudness swells and fades at the difference between them. A swarm is many partials, each slightly off, beating against all the others at once, which the ear hears as slow movement inside a chord that never changes.', 'Golden spacing steps the partials by 0.618 of the base pitch, the golden ratio less one. The step is irrational, so they never fall into a harmonic series and the chord cannot settle.'],
    endless: ['The Shepard–Risset glide', 'fₖ(t) = f₀ · 2^((k + rt) mod K)', 'Sine waves an octave apart all slide the same way under a fixed bell-shaped loudness curve. Each one fades to nothing at one edge while another fades in at the far edge, so the whole keeps falling and never gets lower. It is the staircase that only goes down.'],
    attractor: ['Strange attractors', 'ẋ = σ(y − x)   ẏ = x(ρ − z) − y   ż = xy − βz', 'Lorenz\'s three equations are fully determined and yet never repeat. Two starts that differ by a hair drift apart exponentially, which is what Butterfly sets: the voices begin almost in unison and lose each other.', 'The orbit is stepped with fourth-order Runge–Kutta, and its coordinates steer the pitch and tone of each voice.'],
    resonator: ['Modal synthesis', 'y(t) = Σ aₖ e^(−t/τₖ) sin 2π fₖ t', 'A struck object rings as a sum of decaying sine waves, and the ratios between them tell the ear what it is. A free bar rings at 1 : 2.76 : 5.40 : 8.93. A round skin follows the zeros of Bessel functions, 1 : 1.59 : 2.14 : 2.30. Each mode here is a two-pole filter, hit by strikes or rubbed by bow noise.'],
    logistic: ['The logistic map', 'x ← r x (1 − x)', 'One line of arithmetic, repeated. Below r = 3 it settles on one value. At 3 it starts to alternate between two, then four, then eight, and each doubling is heard as the pitch dropping an octave. The gaps between doublings shrink by Feigenbaum\'s constant, 4.669…, and past r ≈ 3.57 the sequence is chaos, with brief windows of order inside it.'],
    automaton: ['Elementary cellular automata', 'rule 30 = 00011110₂', 'A row of cells, each on or off. A cell\'s next state depends on itself and its two neighbors: eight possible cases, so 2⁸ = 256 possible rules. The rule number written in binary is the lookup table. Rule 90 draws Sierpiński triangles, rule 30 is random enough to have been used as a random number generator, and rule 110 can compute anything. Each cell here switches one partial on or off.'],
    harmono: ['Lissajous figures', 'x = sin(at)   y = sin(bt + φ)', 'Two pendulums at right angles draw a closed figure whenever a : b is a ratio of whole numbers, and the same ratio is the musical interval you hear: 2 : 3 is a fifth, 4 : 5 a major third. Nudge one off and the figure slowly turns, which the ear hears as beating. Friction multiplies everything by e^(−t/τ), as in the Victorian drawing machine.'],
    orbit: ['Orbits of the Mandelbrot map', 'z ← z² + c,   z₀ = 0', 'Pick c and iterate. Inside the large heart-shaped region the orbit falls to a single point, which is near silence. In each bulb it cycles through a fixed number of points, giving a short repeating wave rich in harmonics. Close to the edge it wanders without repeating, which is noise. The interesting sounds are on the border.'],
    wind: ['Colored noise', 'S(f) ∝ 1 / f^β', 'White noise has equal power at every frequency, β = 0. Add up white noise as it goes and you get brown noise, β = 2, the path of a drunkard\'s walk. Darkness blends from one toward the other. A great many natural things, from river levels to heartbeats, sit in between at β ≈ 1.', 'The howl is two narrow resonances whose pitch is steered by slow sine waves of unrelated speeds, so the pattern does not repeat.'],
    bell: ['Frequency modulation', 'y = sin(2π f t + I sin 2π r f t)', 'Bend the pitch of one sine wave with another, fast, and the result is not a wobble but a whole family of new tones at f ± k·rf. How loud each one is follows the Bessel functions Jₖ(I), so turning up the depth I spreads energy outward through the overtones.', 'When r is not a whole number the new tones are not harmonics of anything, which is exactly what a bell is. John Chowning found this in 1967; it became the sound of the 1980s.'],
    pulse: ['Euclidean rhythm', 'hit at step i when (i · k) mod n < k', 'Spread k hits over n steps as evenly as whole numbers allow. The procedure is Euclid\'s algorithm for the greatest common divisor, two and a half thousand years old, and it turns out to generate a large share of the world\'s dance rhythms: 3 in 8 is the Cuban tresillo, 5 in 8 the cinquillo, 5 in 12 a West African bell pattern.'],
    crackle: ['A Poisson process', 'P(k clicks in time t) = (λt)ᵏ e^(−λt) / k!', 'Each instant has the same tiny chance of a click, whatever happened before. The gaps between clicks then follow an exponential law, and the process has no memory: after a long silence the next click is no more due than it ever was. Raindrops, radioactive decay, and dust on a record all behave this way.'],
    wear: ['Wow and flutter', 'y(t) = x(t − d(t)),   pitch × (1 − d′(t))', 'The sound is read back through a delay whose length keeps changing. While the delay grows the sound arrives stretched and flat, while it shrinks it arrives squeezed and sharp, the same effect as a siren passing. Slow changes are wow, fast ones flutter. Age is a pair of simple filters, and dropouts are a gain that sags at random moments.'],
    whisper: ['Source and filter', 'ah ≈ 730, 1090, 2440 Hz    ee ≈ 270, 2290, 3010 Hz', 'A vowel is not a pitch. It is a set of resonances of the throat and mouth, called formants, and the ear recognizes a voice from those alone. Here breath noise and a low buzz pass through three resonators that glide from one vowel shape to another and never land on a word. Formants scale as one over the length of the throat, so a long throat sounds larger than any person.'],
    heart: ['A falling sine', 'y(t) = e^(−t/τ) sin 2π∫f,   f(t) = f₀(1 + 1.6 e^(−45t))', 'Each thump is a sine wave that starts high and falls to its resting pitch within a few hundredths of a second while it dies away. The second thump of each beat is quieter and a little higher. Unease stretches and shortens the gaps at random and sometimes drops a beat.'],
    reverse: ['Time reversal', 'x(−t)  ⟷  X(f)*', 'Reversing a sound leaves the strength of every frequency exactly as it was and only flips the phases. So the color is the same and all the timing is backwards: every decay becomes a swell, and consonants arrive after their own echoes. In a spectrogram the picture is simply mirrored left to right.'],
    stretch: ['Extreme stretching', '|X(f)| kept,   phase ← random', 'A long slice of the sound is transformed, the strength of each frequency is kept, and its phase is thrown away and replaced at random. The slices are then overlapped at a much slower rate. Everything that happened inside a slice is lost, so only the color of the sound remains, smeared out for as long as you like.'],
    pictures: ['The short-time Fourier transform', 'X(m, k) = Σₙ x[n + mH] w[n] e^(−2πikn/N)', 'A spectrogram cuts sound into overlapping frames and measures how much of each frequency is in each one. Running it backwards turns a picture into sound: each column of the picture becomes the strengths of one frame, bright meaning loud. Here N = 4096 and H = N/4, so a row is 10.8 Hz tall and a frame lasts 93 ms.', 'You cannot be sharp in both directions. Δt · Δf ≥ 1/4π, the same inequality as Heisenberg\'s, so fine detail in time blurs in pitch and the reverse. Breath randomizes the phases: the picture is unchanged and the sound turns from ringing tones to hiss.'],
    paint: ['Painting magnitudes', '|Y(m, k)| = |X(m, k)| · (1 − cut) + brush', 'Strokes are handled exactly like a picture: the canvas is a map of time against frequency, and what you draw is added to the strength of those frequencies in those frames. Cut multiplies them toward zero instead, removing whatever was there.'],
    room: ['A feedback delay network', 'g = 10^(−3d / T₆₀)', 'Eight delay lines of unrelated lengths feed back into one another through a mixing matrix that neither adds nor loses energy. A single click becomes thousands of echoes within a second. Each line is turned down by g on every pass, chosen so that a line of length d seconds has fallen by 60 dB after the Decay time.'],
    output: ['Saturation and width', 'y = tanh(g · x)      M = ½(L + R),  S = ½(L − R)', 'Drive bends the waveform through a tanh curve. Quiet parts pass almost untouched and peaks are squashed, which adds odd harmonics. Width splits the sound into what the two ears share and what differs between them, and scales the difference.'],
    scope: ['Four ways to look at a wave', 'Delay view: plot x(t) against x(t − τ)', 'Figure draws the left channel against the right. Wave is pressure against time. Spectrum is the strength of each frequency.', 'Delay is the odd one. Takens\' theorem says that plotting one signal against a delayed copy of itself rebuilds the shape of whatever system produced it. A steady tone draws a closed loop, chaos draws a tangle that never closes, and noise fills the square.'],
    shape: ['Editing the Fourier transform', 'Y(k) = G(k) · X(k − d)', 'The sound is cut into frames and each is transformed. Every frequency bin is multiplied by the curve you draw, the frame is transformed back, and the frames are overlapped and added. Each point is a bell: its gain in decibels is g · e^(−½(octaves / width)²).', 'Shift moves every bin by the same number of hertz. That is not a change of pitch. Harmonics at f, 2f, 3f become f + Δ, 2f + Δ, 3f + Δ, which are no longer multiples of anything, so voices turn to bells and bells to something worse.']
  };
  const noteBox = h('aside', { id: 'note', role: 'note', hidden: '' }); document.body.append(noteBox);
  let noteFor = null;
  function closeNote() { if (noteFor) noteFor.setAttribute('aria-expanded', 'false'); noteFor = null; noteBox.hidden = true; }
  function noteMark(key) {
    const N = NOTES[key]; if (!N) return null;
    const b = h('button', { class: 'dagger', title: 'The math behind this', 'aria-label': 'The math behind this', 'aria-expanded': 'false' }, '†');
    b.onclick = e => {
      e.preventDefault(); e.stopPropagation(); if (noteFor === b) return closeNote(); closeNote();
      noteBox.textContent = ''; noteBox.append(h('h4', {}, N[0]), h('p', { class: 'eq' }, N[1]), ...N.slice(2).map(t => h('p', {}, t)));
      noteBox.hidden = false; noteFor = b; b.setAttribute('aria-expanded', 'true');
      const r = b.getBoundingClientRect(), w = noteBox.offsetWidth, hh = noteBox.offsetHeight;
      noteBox.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left - 20)) + 'px';
      noteBox.style.top = (r.bottom + hh + 14 > innerHeight && r.top - hh - 8 > 0 ? r.top - hh - 8 : r.bottom + 8) + 'px';
    };
    return b;
  }
  window.addEventListener('pointerdown', e => { if (noteFor && !noteBox.contains(e.target) && e.target !== noteFor) closeNote(); });
  window.addEventListener('scroll', closeNote, true);

  // ---------- spectrum shaper: bells drawn over the average spectrum ----------
  const shapeC = $('#shape'), DBT = 24, DBB = -48;
  let spt = null;
  const sU = f => Math.log(f / 20) / Math.log(1000), sF = u => 20 * Math.pow(1000, u);
  function avgSpec(r) { const W = r.specW, H = r.specH, S = r.spec, a = new Float32Array(H); for (let x = 0; x < W; x += 3) { const o = x * H; for (let k = 0; k < H; k++) a[k] += S[o + k]; } const m = 3 / W; for (let k = 0; k < H; k++) a[k] *= m; return a; }
  const shapeDb = u => { let db = 0; for (const p of patch.shape.pts) { const o = (u - p[0]) * 9.966 / p[2]; db += p[1] * Math.exp(-0.5 * o * o); } return db; };
  function drawShape() {
    if ($('#shapeBox').hidden || !patch) return;
    const r = shapeC.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = r.width, hh = r.height; if (!w) return;
    if (shapeC.width !== Math.round(w * dpr)) { shapeC.width = Math.round(w * dpr); shapeC.height = Math.round(hh * dpr); }
    const g = shapeC.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const Y = db => (DBT - db) / (DBT - DBB) * hh, pts = patch.shape.pts;
    if (result && result.avg) {
      const a = result.avg, H = a.length, binHz = SR / 2 / H; g.fillStyle = C.l(.28); g.beginPath(); g.moveTo(0, hh);
      for (let x = 0; x <= w; x += 2) { const k0 = Math.max(1, Math.floor(sF(x / w) / binHz)), k1 = Math.min(H, Math.max(k0 + 1, Math.ceil(sF((x + 2) / w) / binHz))); let m = 0; for (let k = k0; k < k1; k++) if (a[k] > m) m = a[k]; g.lineTo(x, hh - m / 255 * hh * 0.95); }
      g.lineTo(w, hh); g.fill();
    }
    g.font = '11px ' + getComputedStyle(document.body).fontFamily; g.textBaseline = 'bottom';
    for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = sU(f) * w; g.fillStyle = C.i(.10); g.fillRect(x, 0, 1, hh); g.fillStyle = C.i(.6); g.fillText(hz(f), x + 4, hh - 3); }
    for (const db of [12, 0, -12, -24, -36]) { g.fillStyle = db ? C.i(.10) : C.i(.3); g.fillRect(0, Y(db), w, 1); g.fillStyle = C.i(.6); g.fillText((db > 0 ? '+' : '') + db + ' dB', 6, Y(db) - 2); }
    g.strokeStyle = C.pencil; g.lineWidth = 1.5; g.beginPath(); for (let x = 0; x <= w; x += 2) { const y = Y(shapeDb(x / w)); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    pts.forEach((p, i) => { const x = p[0] * w, y = Y(p[1]); g.fillStyle = i === spt ? '#fff' : C.pencil; g.fillRect(x - 4, y - 4, 8, 8); });
    if (spt != null && pts[spt]) { const p = pts[spt], x = p[0] * w; g.fillStyle = '#fff'; g.textAlign = x > w - 190 ? 'right' : 'left'; g.fillText(`${hz(sF(p[0]))}, ${p[1] > 0 ? '+' : ''}${p[1].toFixed(1)} dB, ${p[2].toFixed(2)} octaves wide`, x + (x > w - 190 ? -9 : 9), Math.max(14, Y(p[1]) - 7)); g.textAlign = 'left'; }
    if (!pts.length) { g.fillStyle = C.i(.75); g.textAlign = 'center'; g.fillText('Click to add a bell, drag it up to boost or down to cut. Scroll over a point to widen or narrow it. Double-click removes it.', w / 2, Y(DBT) + 22); g.textAlign = 'left'; }
  }
  function shapeHit(e) {
    const r = shapeC.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let best = -1, bd = 12;
    patch.shape.pts.forEach((p, i) => { const d = Math.hypot(p[0] * r.width - mx, (DBT - p[1]) / (DBT - DBB) * r.height - my); if (d < bd) { bd = d; best = i; } });
    return { u: Math.max(0, Math.min(1, mx / r.width)), db: Math.max(DBB, Math.min(DBT, DBT - my / r.height * (DBT - DBB))), i: best };
  }
  shapeC.onpointerdown = e => { const hit = shapeHit(e), pts = patch.shape.pts; if (hit.i < 0) { if (pts.length >= 24) return; pts.push([hit.u, hit.db, 0.5]); hit.i = pts.length - 1; } spt = hit.i; shapeC.setPointerCapture(e.pointerId); drawShape(); };
  shapeC.onpointermove = e => { if (spt == null || !(e.buttons & 1)) return; const hit = shapeHit(e), p = patch.shape.pts[spt]; p[0] = hit.u; p[1] = Math.abs(hit.db) < 0.6 ? 0 : hit.db; drawShape(); };
  shapeC.onpointerup = () => { if (spt != null) { spt = null; drawShape(); if (!patch.shape.on) { patch.shape.on = true; $('#shapeOn').checked = true; } schedule(); } };
  shapeC.ondblclick = e => { const hit = shapeHit(e); if (hit.i < 0) return; patch.shape.pts.splice(hit.i, 1); drawShape(); schedule(); };
  shapeC.addEventListener('wheel', e => { const hit = shapeHit(e); if (hit.i < 0) return; e.preventDefault(); const p = patch.shape.pts[hit.i]; p[2] = Math.max(0.04, Math.min(4, p[2] * Math.exp(e.deltaY * 0.002))); spt = hit.i; drawShape(); spt = null; schedule(); }, { passive: false });
  function buildShape() {
    const box = $('#shapeCtl'); box.textContent = ''; box.append(ctl({ k: 'shift', label: 'Shift', min: -2000, max: 2000, def: 0, step: 1, unit: 'Hz', tip: 'Moves every frequency by the same number of hertz' }, patch.shape));
    $('#shapeOn').checked = patch.shape.on; $('#shapeBtn').classList.toggle('on', !$('#shapeBox').hidden); drawShape();
  }


  // ---------- help: a guide in a side drawer, and a short tour ----------
  // each step is [text, selector of the thing it talks about]; "Show me" scrolls to it and marks it
  const GUIDE = [
    ['The rooms', 'You make sounds first and put them together at the end. The rooms run in that order, left to right.', [
      ['Sound lab builds sounds out of mathematics and hides pictures inside them. It is where you start.', '#rooms [data-r=lab]'],
      ['Score is a piano roll for writing music.', '#rooms [data-r=score]'],
      ['Both show your shelf: every sound and score you have made. Click one to open it. None of it is on the timeline until you say so.', '#shelf'],
      ['Arrange, Mix, Lights, and Export put several sounds together on a timeline: a song, a soundscape, a podcast, or a film. You can ignore them if you only want single sounds.', '#rooms [data-r=arrange]'],
      ['Double-click any block on the timeline to go back to where it was made.', '#arr']]],
    ['Your shelf', 'The row of sounds at the top of the Sound lab and Score.', [
      ['+ New sound starts from one plain layer. + New score starts an empty piano roll.', '#shelfNew'],
      ['Type in the box to rename the open one. Duplicate makes a copy to take in another direction.', '#shelfName'],
      ['Export sound, lower down, writes the open sound as a WAV file, named as you like. You never need the other rooms for that.', '#wav'],
      ['Add to timeline puts it after whatever is already on the timeline.', '#shelfPut'],
      ['In Arrange, sounds that are not placed yet wait above the timeline. Drag one onto a track, or click it to drop it at the white line.', '#filmBar', 'arrange'],
      ['Deleting a sound from the timeline only takes it out of the mix. It stays on your shelf.', '#delReel', 'arrange']]],
    ['A film from start to finish', 'One sensible order to work in.', [
      ['Make the sounds and music you want on your shelf. Try things: they cost nothing until you place them.', '#shelf', 'lab'],
      ['In Arrange, load the video. It plays in step with the timeline.', '.picture', 'arrange'],
      ['Watch it through and press M wherever something needs a sound. That is your spotting list.', '.marks', 'arrange'],
      ['Bring in dialogue and other recordings on their own tracks. Clean them up with Reduce and the hum buttons.', '#impAudio', 'arrange'],
      ['Drag your sounds into place. If something is missing, + Sound makes a new one right there.', '#newReel', 'arrange'],
      ['In Mix, set the dialogue level first and bring everything else up around it. Give music and ambience some Duck so that they step back when people speak.', '.desk', 'mix'],
      ['In Export, choose where it is going and write the file.', '#exportFilm', 'deliver']]],
    ['Working on the timeline', 'Every sound is a block on a track.', [
      ['+ Audio brings files in on the highlighted track at the white line. You can also drop files where you want them.', '#impAudio'],
      ['Drag a block to move it, and its edges to trim. Nothing is thrown away: pull the edge back out to recover it. Blocks snap to each other, to markers, and to the white line. Hold Alt to stop that.', '#arr'],
      ['Drag the dot in a block\'s top corner to fade it. Shift and click selects several blocks.', '#arr'],
      ['Split cuts a block at the white line.', '#splitBtn'],
      ['Scroll with Ctrl held to zoom. Fit shows the whole timeline.', '#arrFit'],
      ['Volume lines let you draw how loud a track is over time.', '#ridesBtn'],
      ['Bars counts the timeline in bars and beats, starting from your music, and blocks snap to them.', '#tempoBtn'],
      ['Loop repeats one stretch while you work on it: the selected blocks, or a few bars from the white line. Drag its ends above the tracks. It works in Mix too.', '#loopFilm'],
      ['Double-click a track to rename it. Drag it by its name to move it up or down. Ctrl+C and Ctrl+V copy the selected blocks to the white line, and again after that.', '#heads'],
      ['Record twice in one place and the newer take plays while the older one waits, muted. Select either to switch between them. Split them first to use the best parts of each.', '#recBtn'],
      ['With Loop on, Record goes round and round, and every time round becomes its own take. The last full one plays; pick another under the timeline.', '#loopFilm'],
      ['With Bars on, Record counts in for one bar and clicks along. Input has the switch for that. Tap sets the tempo from the beat in your head.', '#tempoBtn'],
      ['Input chooses your microphone or interface, shows how loud it is, tunes your guitar, and corrects takes that land early or late.', '#micSetup'],
      ['Record puts the microphone on the highlighted track while everything plays: a guitar part, a line of dialogue, footsteps. Wear headphones.', '#recBtn']]],
    ['Repairing and reshaping clips', 'Select an imported or recorded clip in Arrange to see these. Each can be undone, and Back to the original removes them all.', [
      ['Reduce learns the background noise from the quietest moments and turns it down. A little is usually better than a lot. The hum buttons remove mains buzz.', '.inspect', 'arrange'],
      ['Voice is for speech in a noisy place. Keep holds on to the voice and turns down traffic, fans, and typing. For music, use Noise instead.', '.inspect', 'arrange'],
      ['Turn into notes listens to a guitar, a hum, or a melody and writes it down as a score, for any instrument to play. It suits one clear instrument, and you should expect to correct a few notes.', '.inspect', 'arrange'],
      ['Stretch changes length without pitch, Pitch changes pitch without length, and Speed changes both, like tape. Tick Keep a voice natural to raise or lower a voice without the chipmunk effect.', '.inspect', 'arrange'],
      ['Down a phone, Through a wall, and On an old radio put a sound somewhere else.', '.inspect', 'arrange'],
      ['Take to the Sound lab uses the clip as a layer, so you can hide a picture in it or bury it. Print to a clip does the reverse for lab sounds and scores.', '.inspect', 'arrange']]],
    ['Writing music', 'The piano roll writes notes, and ten built-in instruments, or your own, play them.', [
      ['+ Score starts a new piece at the white line.', '#newScore'],
      ['For more instruments, choose Open a SoundFont in the instrument list. SoundFonts are .sf2 files, and many free ones are online; check what each one lets you do with it. The instrument you pick is saved inside your project.', '#roomScore', 'score'],
      ['Click the grid to add a note and drag to lengthen it. Drag a note to move it, or its right end to resize. Double-click removes it.', '#roomScore', 'score'],
      ['Play live turns your computer keys into this instrument: the middle row is the white notes, the row above it the black ones. A MIDI keyboard works too.', '#roomScore', 'score'],
      ['With the song, beside Loop, plays every other part around the one that is open, both when you listen and when you record.', '#roomScore', 'score'],
      ['Tap sets the tempo: click it in time, at least four times, then wait a moment.', '#roomScore', 'score'],
      ['Each click can add a whole chord, fitted to your key. Drag to make it longer.', '#roomScore', 'score'],
      ['Other parts shows the rest of the song faintly behind your notes, once there are scores on the timeline.', '#roomScore', 'score'],
      ['Changing the bpm asks whether the whole song should follow. Recordings keep their own speed.', '#roomScore', 'score'],
      ['The bars under the notes show how hard each one is played. Drag across them to draw a rise or a fall.', '#roomScore', 'score'],
      ['Click a bar number above the notes to play or record from there.', '#roomScore', 'score'],
      ['Pick notes and press Ctrl+C, then Ctrl+V to repeat them in the next bars. Tidy the timing, under Transform, straightens notes you have already played.', '#roomScore', 'score'],
      ['MIDI files bring in music from other software and take yours back out. Open and dropping a file on the page work too.', '#roomScore', 'score'],
      ['To replace a part, turn off Keep old notes and set From bar to where it should begin. Only the stretch you play over is replaced.', '#roomScore', 'score'],
      ['Record my notes, under Play live, counts in one bar and writes down what you play. Record guitar or voice records real sound over the score instead, through a microphone or an audio interface. Wear headphones.', '#roomScore', 'score'],
      ['Stay in key keeps your notes on the scale you chose. Rows outside it are darker.', '#roomScore', 'score'],
      ['Transform swings or loosens notes, turns them backwards or upside down, answers them as a canon, or adds chaotic, random-walk, or Euclidean patterns to edit.', '#roomScore', 'score'],
      ['One score plays one instrument. For several, stack scores on different tracks.', '#arr']]],
    ['Mixing', 'Each track has a strip, and changes are heard at once while it plays.', [
      ['Quick setting is a starting point: Clear speech, Under speech, Far away, Heavy.', '.desk', 'mix'],
      ['Tone, Even out, Effects, and Place and room fold open and shut, on every strip at once.', '.desk', 'mix'],
      ['Tone shapes the frequencies. Low cut removes rumble, which almost all dialogue needs.', '.desk', 'mix'],
      ['Even out holds down anything louder than Above, then Make up lifts the result, so quiet words and loud ones sit closer together.', '.desk', 'mix'],
      ['Duck drops a track whenever a Dialogue track is speaking. Room sends some of it to the shared room.', '.desk', 'mix'],
      ['Open Effects for + Effect, which adds an echo, chorus, drive, gate, and more to a track, in any order. Formula is an effect you write yourself, as a sum.', '.addfx', 'mix'],
      ['Speakers switches the whole mix between stereo and 5.1 surround. In surround, each strip gets a small map of the cinema: drag the dot to place the track, and Center to send it to the speaker behind the screen.', '#speakers', 'mix'],
      ['Listen on appears in surround. Headphones places the speakers around your head, so you can judge what is behind you without owning any.', '#speakers', 'mix'],
      ['The role on each strip decides what counts as dialogue and which stem it exports to.', '.desk', 'mix']]],
    ['A light show for your music', 'The Lights room turns sound into patterns for LED panels, another screen, or a video.', [
      ['Looks: a look is one or more patterns stacked up, sharing a color scheme. Click one on the left, or press 1 to 9.', '#roomLights', 'lights'],
      ['Press the ♪ beside any slider and part of the music will move it: the bass, the claps, the beat. The small mark shows where it is right now.', '#roomLights', 'lights'],
      ['To invent a pattern, use + Add pattern, then Pattern maker. Cross two shapes, bend them, and choose which notes light which places. Turn into a formula shows the math, and lets you change that instead.', '#roomLights', 'lights'],
      ['Theme: say which looks suit quiet, steady, and big parts. It listens and chooses, so the same theme works with any song. Grow a new theme invents all its looks for you.', '#roomLights', 'lights'],
      ['Show: place looks along one song by hand, or press number keys while it plays. Every change lands on a beat.', '#roomLights', 'lights'],
      ['Listening to: your project, another music file, the microphone, or whatever this computer is playing.', '#roomLights', 'lights'],
      ['Connect: tell it the size of your lights, then use USB, Wi-Fi, this screen, another screen, or save a video. Set the power limit no higher than your power supply.', '#roomLights', 'lights'],
      ['Fast flashing can cause seizures in some people. Flashes are limited to three a second unless you switch that off, which lowers the risk but cannot remove it. Tell your audience.', '#roomLights', 'lights']]],
    ['Exporting the finished mix', 'Everything on the timeline, as files.', [
      ['File chooses WAV, which keeps everything, FLAC, which also keeps everything but takes less room, or MP3, which is small enough to send to a friend. Which part exports only the stretch marked by Loop.', '#roomDeliver', 'deliver'],
      ['Choose the loudness for where it is going. Leave it as mixed for cinema.', '#target', 'deliver'],
      ['Tick the stems box for dialogue, music, effects, and ambience as separate files. They add up to the full mix.', '#wantStems', 'deliver'],
      ['Measure only shows how loud the mix is without writing anything.', '#exportFilm', 'deliver'],
      ['The file starts at 0:00 on the timeline. Line it up with the start of the picture in your video editor.', '#exportFilm', 'deliver'],
      ['For cinema choose 5.1 surround under Speakers. The channels run left, right, center, sub, left behind, right behind. You can have a stereo version written at the same time.', '#outFormat', 'deliver'],
      ['Phantascope cannot load VST or AU plugins, because a browser is not allowed to. To use one, export with stems, treat the file in the program that has the plugin, and bring it back with + Audio at 0:00.', '#wantStems', 'deliver']]],
    ['The Sound lab in one minute', 'The lab makes sound out of mathematics and hides pictures inside it. You build a sound from layers, optionally embed pictures that only show up in a spectrogram, and place sounds on the timeline. Nothing is generated for you: every sound comes from settings you can see and change.', [
      ['The big picture in the middle is a spectrogram of your sound: time runs left to right, pitch runs bottom to top, and brightness is loudness.', '.film'],
      ['Every change re-renders the sound by itself within a second or two. There is no render button.', '#status'],
      ['The small dagger beside a name opens a note on the math behind that part.', '#layers button.dagger']]],
    ['Your first sound', 'Start from something that already works and change it.', [
      ['Examples opens finished pieces to play and take apart, each about a different part of the app.', '#examplesBtn'],
      ['Pick a starting point from Scenes.', '#scene'],
      ['Press Play, or the space bar. Loop keeps it going round.', '#playFilm', 'lab'],
      ['Move any slider on a layer and listen again. Double-click a slider to put it back.', '#layers .strip'],
      ['Reroll keeps a layer\'s settings and changes its randomness, so you get a variation.', '#layers .strip .tools'],
      ['Séance rolls the dice on the whole sound and names the result. Bring it back steps back through earlier ones.', '#seance'],
      ['Ctrl+Z undoes almost anything.', '#undoAll']]],
    ['Layers', 'A layer is one sound source. A sound is all of its layers mixed together.', [
      ['Click a chip to add a layer. Hover over a chip to read what it does.', '#add'],
      ['Each card has Mute, Solo (hear only this one), Reroll, and a cross to remove it.', '#layers .strip .tools'],
      ['Level sets how loud the layer is. Fade in and Fade out are shares of the sound\'s length.', '#layers .strip'],
      ['Clip, Reverse, and Stretch use your own audio: load a file, record from the microphone, or capture the current mix and feed it back in.', '#add'],
      ['Length sets how long the sound is, up to 300 seconds. Longer sounds take longer to render.', '#dur']]],
    ['Hiding pictures', 'A picture is turned into sound so that it appears when the sound is viewed as a spectrogram.', [
      ['Click a sample picture to add it, or use Add pictures for your own files. Bold, high-contrast pictures work best.', '#samples'],
      ['Type words to hide a message. A slash starts a new line.', '#wordsForm'],
      ['Each picture has a box on the spectrogram. Drag the box to move it in time and pitch.', '.film'],
      ['Starts at and Lasts set when it sounds. Lowest and Highest set the band of pitch it fills. Above about 4 kHz it stays clear of voices.', '#place'],
      ['Glow is how loud the picture is. Carve cuts the picture\'s shape out of the layers underneath. Breath goes from ringing tones to hiss. Tuned pulls it onto a musical scale.', '#sigil'],
      ['True shape sets how long the selected picture lasts so that it shows in its own proportions in this window. A picture that looks stretched or squashed is only lasting too long or too short for its band of pitch.', '#trueShape'],
      ['Mirror flips a picture so it reads correctly when the sound is played backwards. Spread evenly lays all pictures out across the sound.', '#picTools'],
      ['Embed switches every picture off and on, to compare.', '#sigilOn']]],
    ['Painting sound', 'You can draw straight onto the spectrogram.', [
      ['Brush adds sound where you draw. Hold Shift for a level line, which is a steady tone.', '#tools'],
      ['Cut paints silence and removes whatever is underneath, pictures included. Erase rubs out strokes.', '#tools'],
      ['The Paint panel sets how strokes sound. Hear it switches them off without deleting them.', '#paint'],
      ['Switch back to Select to move pictures again.', '#tools']]],
    ['Changing things over time', 'Most sliders can follow a curve across the length of the sound.', [
      ['Click the small wave beside a slider. A lane opens under the spectrogram, lined up with it in time.', '.ctl .auto'],
      ['Click the lane to add a point, drag to move it, double-click a point to delete it.', '.ctl .auto'],
      ['Or choose a ready-made curve: a rise, a swell, a drunk walk, or the outline of the selected picture. The list is at the right of the lane.', '.ctl .auto'],
      ['Remove curve turns it back into a plain slider.', '.ctl .auto']]],
    ['Shaping the spectrum', 'An equalizer that works directly on the Fourier transform of the finished sound.', [
      ['Open it with Shape spectrum. The filled shape is the average spectrum of your sound.', '#shapeBtn'],
      ['Click to add a bell. Drag up to boost, down to cut, sideways to move in pitch. Scroll over a point to widen or narrow it. Double-click removes it.', '#shapeBox'],
      ['Shift moves every frequency by the same number of hertz, which turns tuneful sounds metallic.', '#shapeCtl']]],
    ['Looking at the sound', 'Several views of the same thing.', [
      ['Scroll over the picture to zoom in time. Hold Shift and scroll to zoom in pitch. Show whole sound zooms back out.', '.film'],
      ['This button cycles a log pitch axis, a linear one, and the waveform.', '#view'],
      ['The scope shows the sound while it plays, four ways. When nothing is playing it watches you.', '#scopeModes']]],
    ['Room, output, and wear', 'What happens to the whole sound after the layers are mixed.', [
      ['Room adds reverberation: Amount, how long it rings, how big it is.', '#space'],
      ['Output: Drive adds grit, Width widens or narrows the stereo, and the fades apply to the whole sound. Keep fixed loudness stops sounds being leveled individually.', '#master'],
      ['Tape wear makes it sound old: drifting pitch, dull top, dropouts, and hiss.', '#wear']]],
    ['Revealing a hidden picture', 'The other half of the trick: showing what is hidden in a sound file.', [
      ['Reveal a file opens any audio file, or drop one anywhere on the page. Reveal this mix does it for what you are working on.', '#revealFile'],
      ['Press Play and the picture develops from left to right. Fit to picture, the zoom buttons, Black point, and Contrast help with faint ones.', '#revealMix'],
      ['Play it backwards turns the file around, to hear anything recorded in reverse.', '#revealMix']]],
    ['Saving', 'Your project is kept in this browser between visits, but a file is the safe copy.', [
      ['Save project writes everything into one file: recordings, music, and the video unless you untick it under Picture. A dot on the button means there are changes you have not saved.', '#saveFilm'],
      ['Open reads a project back in. It also opens films and sounds from earlier versions.', '#openPatch'],
      ['The menu holds New project and Earlier versions. A copy of your work is kept every few minutes, up to twelve, and opening an old one never loses the current one.', '#more'],
      ['The menu also has Looks, which change the colors.', '#more'],
      ['Save sound, Export sound, and Export stems in the Sound lab work on the one sound you have open.', '#wav', 'lab']]],
    ['Keys', '', [
      ['Ctrl+S: save the project.', null], ['Space: play and stop. In the Sound lab it plays the sound, in Score the score, and elsewhere the whole timeline.', null], ['Ctrl+Z: undo. Ctrl+Shift+Z: redo. In the Sound lab this covers the open sound, and elsewhere the timeline, score, and mix.', null], ['In Arrange and Mix: S splits, D duplicates, Delete deletes, M drops a marker, L loops, Home goes to the start, the arrow keys move one frame, or one second with Shift. Ctrl+A, C, X, and V work on blocks, and Alt with up or down moves the track.', null], ['In Score: arrow keys move the picked notes, and Shift with up or down moves them an octave. Ctrl+A picks them all, Ctrl+C copies, Ctrl+X cuts, Ctrl+V pastes.', null],
      ['Scroll: zoom in time. Shift and scroll: zoom in pitch.', null], ['Shift while painting: a level line.', null],
      ['Alt while dragging: no snapping. Ctrl and scroll on the timeline: zoom.', null], ['Double-click a slider: back to its default.', null], ['?: open this guide. Escape: close it.', null]]],
    ['If something seems wrong', '', [
      ['A track is silent: check Mute, and whether another track has Solo on. Export lists anything that will be left out.', '#heads'],
      ['A layer is silent: Clip, Reverse, and Stretch need audio loaded. The card says so when it is missing.', null],
      ['The picture is faint: raise Glow, lower the levels of the layers, add some Carve, or move the picture to a band with less going on.', '#sigil'],
      ['The status line warns about clipping: lower some layer levels, or set Loudness back to match peak.', '#status'],
      ['Rendering is slow: long sounds take longer. Shorten Length while you design, then lengthen it.', '#dur'],
      ['You changed something and regret it: Ctrl+Z, or Bring it back after a scene or séance.', null]]]
  ];
  const TOUR = [
    ['#rooms', 'Make first, put together last', 'The two rooms on the left are for making sounds. The rooms on the right put them together, whether that is a song or a whole film.'],
    ['#shelf', 'Your shelf', 'Every sound and score you make sits here. Click one to open it. None of them are on the timeline until you put them there.', 'lab'],
    ['.film', 'Sound lab: the spectrogram', 'Time runs left to right, pitch bottom to top, brightness is loudness. The box is a hidden picture.', 'lab'],
    ['#add', 'Sound lab: layers', 'Each chip adds a sound source made from mathematics. Hover to read what it does. Scenes and Séance, higher up, give you starting points.', 'lab'],
    ['#dock', 'Playing', 'This plays whatever the room is about: the open sound, the score, or the whole timeline. The small ghost is the meter, and its hem is the sound you are hearing.', 'lab'],
    ['#roomScore', 'Score', 'Write music on a piano roll. Scores go on the same shelf.', 'score'],
    ['#shelfPut', 'Onto the timeline', 'When a sound is ready, this adds it to the timeline.', 'lab'],
    ['#filmBar', 'Arrange: the timeline', 'This is the timeline. Every sound on it is a block on a track, and sounds you have not placed wait above it.', 'arrange'],
    ['#roomArrange', 'Arrange: picture and repairs', 'Load the video on the left. Click a block on the timeline and its settings appear in the middle.', 'arrange'],
    ['#roomMix', 'Mix', 'One strip per track. Turn it while everything plays and you hear it at once.', 'mix'],
    ['#roomLights', 'Lights', 'Design light shows that dance to your music, for LED panels, another screen, or a video. Themes work with any song.', 'lights'],
    ['#roomDeliver', 'Export', 'Choose where it is going, and export it at the right loudness.', 'deliver'],
    ['#helpBtn', 'This guide', 'Everything is written up here by task, each step with a Show me link. You can reopen it any time with the ? key.']
  ];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const roomFor = sel => { const e = document.querySelector(sel); return !e ? null : e.closest('.stage, .deck') ? 'lab' : e.closest('#filmBar') && making() ? 'arrange' : e.closest('#shelf') && !making() ? 'lab' : null; };
  function showMe(sel, rm) {
    rm = rm || roomFor(sel); if (rm && rm !== room) setRoom(rm);
    { const q = document.querySelector(sel); if (q && q.closest('#filmBar') && !q.getClientRects().length) setRoom('arrange'); }   // Export leaves the arranging buttons out
    if (/^#shape(Box|Ctl)/.test(sel) && $('#shapeBox').hidden) $('#shapeBtn').click();
    const el = document.querySelector(sel), fold = el && el.closest('details:not([open])'); if (fold) fold.open = true; if (!el || !el.getClientRects().length) return status('That part is not on screen right now. It appears once you use the feature it belongs to.');
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); clearTimeout(showMe.t); showMe.t = setTimeout(() => el.classList.remove('flash'), 2600);
  }
  const helpBox = h('aside', { id: 'help', hidden: '', 'aria-label': 'Guide' }); document.body.append(helpBox);
  function buildHelp() {
    const search = h('input', { type: 'search', placeholder: 'Search the guide', 'aria-label': 'Search the guide' }), list = h('div', { class: 'topics' });
    GUIDE.forEach(([title, intro, steps], i) => {
      const d = h('details', {}, h('summary', {}, title), intro ? h('p', { class: 'intro' }, intro) : null,
        h('ol', {}, ...steps.map(([text, sel, rm]) => h('li', {}, text, sel ? h('button', { class: 'show', onclick: () => showMe(sel, rm) }, 'Show me') : null))));
      if (!i) d.open = true; list.append(d);
    });
    search.oninput = () => { const q = search.value.trim().toLowerCase(); list.querySelectorAll('details').forEach((d, i) => { const hit = !q || d.textContent.toLowerCase().includes(q); d.hidden = !hit; d.open = q ? hit : i === 0; }); };
    helpBox.append(h('header', {}, h('h2', {}, 'Guide'), h('button', { class: 'mini', onclick: () => { toggleHelp(false); startTour(); } }, 'Take the tour'), h('button', { class: 'mini', 'aria-label': 'Close the guide', onclick: () => toggleHelp(false) }, '✕')), search, list);
  }
  function toggleHelp(on) { if (!helpBox.firstChild) buildHelp(); helpBox.hidden = on === undefined ? !helpBox.hidden : !on; $('#helpBtn').classList.toggle('on', !helpBox.hidden); $('#helpBtn').setAttribute('aria-expanded', !helpBox.hidden); if (!helpBox.hidden) helpBox.querySelector('input').focus(); }
  const ring = h('div', { id: 'tourRing', hidden: '' }), card = h('div', { id: 'tourCard', hidden: '', role: 'dialog', 'aria-label': 'Tour' }); document.body.append(ring, card);
  let tourAt = -1;
  function placeTour() {
    if (tourAt < 0) return; const el = document.querySelector(TOUR[tourAt][0]), r = el.getBoundingClientRect(), pad = 6;
    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    const cw = card.offsetWidth, ch = card.offsetHeight, below = r.bottom + ch + 20 < innerHeight, above = r.top - ch - 20 > 0;
    card.style.left = Math.max(10, Math.min(innerWidth - cw - 10, r.left)) + 'px';
    card.style.top = (below ? r.bottom + 14 : above ? r.top - ch - 14 : innerHeight - ch - 14) + 'px';
  }
  function tourStep(i) {
    if (i < 0 || i >= TOUR.length) return endTour(); tourAt = i; const [sel, title, text, rm] = TOUR[i]; if (rm && rm !== room) setRoom(rm); const el = document.querySelector(sel);
    if (!el || !el.getClientRects().length) return tourStep(i + 1);
    card.textContent = ''; card.append(h('h4', {}, title), h('p', {}, text), h('div', { class: 'row' }, h('span', {}, `${i + 1} of ${TOUR.length}`),
      i ? h('button', { class: 'mini', onclick: () => tourStep(i - 1) }, 'Back') : null, h('button', { class: 'mini', onclick: endTour }, 'End tour'),
      h('button', { class: 'mini on', onclick: () => tourStep(i + 1) }, i === TOUR.length - 1 ? 'Done' : 'Next')));
    ring.hidden = card.hidden = false; el.scrollIntoView({ block: 'center' }); placeTour(); card.querySelector('button.on').focus();
  }
  function startTour() { closeNote(); tourStep(0); }
  function endTour() { tourAt = -1; ring.hidden = card.hidden = true; }
  window.addEventListener('scroll', placeTour, true); window.addEventListener('resize', placeTour);

  // ---------- playback ----------
  let ac = null, node = null, abuf = null, playing = false, t0 = 0, off = 0, loop = true;
  function pos() {
    if (!playing) return off;
    const p = ac.currentTime - t0, d = abuf.duration;
    return loop && !reveal ? p % d : Math.min(p, d);
  }
  function mkBuf() { const res = shown(); abuf = ac.createBuffer(2, res.L.length, SR); abuf.getChannelData(0).set(res.L); abuf.getChannelData(1).set(res.R); }
  function start(at) {
    if (node) { node.onended = null; try { node.stop(); } catch (e) { } }
    at = Math.max(0, at % abuf.duration);
    const nd = node = ac.createBufferSource(); nd.buffer = abuf; nd.loop = loop && !reveal; nd.connect(ac.destination); nd.connect(scopeIn()); nd.start(0, at);
    nd.onended = () => { if (node === nd) { playing = false; off = 0; if (reveal) reveal.max = reveal.dur; ui(); } };
    t0 = ac.currentTime - at; playing = true; ui(); tick();
  }
  function stop() { off = pos(); if (node) { node.onended = null; try { node.stop(); } catch (e) { } node = null; } playing = false; ui(); }
  function toggle() {
    if (!shown()) return;
    if (playing) return stop();
    stopFilm(); wake(); mkBuf(); start(off);
  }
  function seek(t) { if (reveal) reveal.max = Math.max(reveal.max, t); if (playing) start(t); else { off = t; drawOverlay(); drawLane(); drawPan(); dock(); } }
  function swapAudio() { if (reveal) return; if (playing) { const p = pos(); mkBuf(); start(p); } else if (off > patch.dur) off = 0; }
  function tick() {
    if (reveal && playing) reveal.max = Math.max(reveal.max, pos());
    if (playing) { const V = VW(), sp = V.t1 - V.t0, x = xOfT(pos()); if (sp < 1 && (x < 0 || x > 1)) { V.t0 = pos() / curDur() - sp * 0.05; V.t1 = V.t0 + sp; viewChanged(true); } }
    drawOverlay(); drawLane(); drawPan(); drawScope(); dock(); if (playing) requestAnimationFrame(tick);
  }
  // the scope draws left against right, so a Harmonograph layer shows its own figure
  let scopeMode = 'figure', fb = null;
  let split = null, aL = null, aR = null, bL = null, bR = null;
  function scopeIn() {
    if (!split) { split = ac.createChannelSplitter(2); aL = ac.createAnalyser(); aR = ac.createAnalyser(); aL.fftSize = aR.fftSize = 2048; fb = new Float32Array(1024); split.connect(aL, 0); split.connect(aR, 1); bL = new Float32Array(2048); bR = new Float32Array(2048); }
    return split;
  }
  // when nothing is playing, the scope looks back
  const gaze = { x: 0, y: 0, blink: -1e9 };
  function idleEye(g, w, hh) {
    const cx = w / 2, cy = hh / 2, age = performance.now() - gaze.blink, open = Math.max(0.04, age < 240 ? 1 - Math.sin(Math.PI * age / 240) : 1), a = 84, b = 40 * open;
    g.beginPath(); g.moveTo(cx - a, cy); g.quadraticCurveTo(cx, cy - b * 2, cx + a, cy); g.quadraticCurveTo(cx, cy + b * 2, cx - a, cy);
    g.strokeStyle = C.i(.4); g.lineWidth = 1.5; g.stroke(); g.save(); g.clip();
    const ix = cx + gaze.x * 26, iy = cy + gaze.y * 12;
    g.beginPath(); g.arc(ix, iy, 27, 0, 7); g.stroke(); g.fillStyle = C.i(.5); g.beginPath(); g.arc(ix + gaze.x * 3, iy + gaze.y * 2, 10, 0, 7); g.fill(); g.restore();
    if (age < 240) requestAnimationFrame(drawScope);
  }
  window.addEventListener('pointermove', e => {
    if (playing) return; const r = $('#scope').getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 300);
    gaze.x = dx / d * k; gaze.y = dy / d * k; drawScope();
  });
  (function blinkLater() { setTimeout(() => { if (!playing && !document.hidden) { gaze.blink = performance.now(); drawScope(); } blinkLater(); }, 3000 + Math.random() * 7000); })();
  let ghostY = 0, lookX = 0, lookY = 0;
  window.addEventListener('pointermove', e => { const r = $('#ghost').getBoundingClientRect(), dx = e.clientX - r.left - 30, dy = e.clientY - r.top - 26, d = Math.hypot(dx, dy) || 1; lookX = dx / d * Math.min(1, d / 200); lookY = dy / d * Math.min(1, d / 200); if (!playing && !fp && !(suite && suite.sounding)) drawGhost(); });
  // This is Hertz. She is small, but she has a lot of power per second.
  function drawGhost() {
    const c = $('#ghost'), dpr = Math.max(2, window.devicePixelRatio || 1); if (c.width !== 60 * dpr) { c.width = 60 * dpr; c.height = 60 * dpr; } const g = c.getContext('2d'), on = (playing || fp || suite && suite.sounding) && aL; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, 60, 60);
    let lv = 0; if (on) for (let i = 0; i < 512; i++) lv = Math.max(lv, Math.abs(bL[i]), Math.abs(bR[i])); ghostY += (lv - ghostY) * 0.25; const top = 12 - ghostY * 5, hem = x => on ? 47 + Math.max(-1, Math.min(1, (bL[Math.floor((x - 13) / 34 * 900)] || 0) * 1.6)) * 7 : 47 + Math.sin((x - 13) / 34 * Math.PI * 4) * 2.6;
    g.fillStyle = C.core; g.globalAlpha = 0.86 + 0.14 * Math.min(1, ghostY * 2); g.beginPath(); g.moveTo(13, 47); g.lineTo(13, top + 17); g.bezierCurveTo(13, top - 6, 47, top - 6, 47, top + 17); g.lineTo(47, 47); for (let x = 47; x >= 13; x--) g.lineTo(x, hem(x)); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.fillStyle = C.well; for (const x of [24, 36]) { g.beginPath(); g.ellipse(x + lookX * 2.4, top + 15 + lookY * 2, 2.6, 4.2, 0, 0, 7); g.fill(); } if (ghostY > 0.12) { g.beginPath(); g.ellipse(30 + lookX * 2, top + 24.5 + lookY * 1.5, 2.6, 1 + ghostY * 5, 0, 0, 7); g.fill(); }
  }
  function drawGhostLive() { if (aL && suite.sounding) { aL.getFloatTimeDomainData(bL); aR.getFloatTimeDomainData(bR); } drawGhost(); }
  function drawScope() {
    if (aL && (playing || fp || suite && suite.sounding)) { aL.getFloatTimeDomainData(bL); aR.getFloatTimeDomainData(bR); } drawGhost(); if (room !== 'lab') return;
    const c = $('#scope'), g = c.getContext('2d'), w = c.width, hh = c.height;
    g.fillStyle = (playing || fp) && (scopeMode === 'figure' || scopeMode === 'delay') ? C.w(.3) : C.well; g.fillRect(0, 0, w, hh);
    if (!playing && !fp) return idleEye(g, w, hh);
    if (!aL) return;
    g.strokeStyle = C.i(.85); g.lineWidth = 1; g.beginPath();
    if (scopeMode === 'figure') for (let i = 0; i < bL.length; i++) { const x = w / 2 + bL[i] * w * 0.48, y = hh / 2 - bR[i] * hh * 0.48; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    else if (scopeMode === 'delay') for (let i = 24; i < bL.length; i++) g.lineTo(w / 2 + bL[i] * w * 0.48, hh / 2 - bL[i - 24] * hh * 0.48);
    else if (scopeMode === 'wave') {
      let s = 1; while (s < 1000 && !(bL[s - 1] < 0 && bL[s] >= 0)) s++; if (s >= 1000) s = 0;   // start on a rising zero so the wave stands still
      for (let i = 0; i < 1024; i++) g.lineTo(i / 1023 * w, hh * 0.27 - bL[s + i] * hh * 0.24);
      g.stroke(); g.beginPath(); for (let i = 0; i < 1024; i++) g.lineTo(i / 1023 * w, hh * 0.73 - bR[s + i] * hh * 0.24);
    } else {
      aL.getFloatFrequencyData(fb); g.moveTo(0, hh);
      for (let x = 0; x <= w; x++) { const k = Math.min(1023, Math.max(1, Math.round(sF(x / w) / (SR / 2) * 1024))); g.lineTo(x, hh * (1 - Math.max(0, Math.min(1, (fb[k] + 100) / 85)))); }
      g.lineTo(w, hh); g.fillStyle = C.l(.3); g.fill();
    }
    g.stroke();
  }
  function ui() { drawScope(); dock(); drawOverlay(); drawPan(); }

  // ---------- export ----------
  function download(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  function wavHeader(n, rate) { rate = rate || SR;
    const buf = new ArrayBuffer(44), v = new DataView(buf), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 6, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); str(36, 'data'); v.setUint32(40, n * 6, true);
    return buf;
  }
  function pcm24(L, R) {
    const n = L.length, b = new Uint8Array(n * 6);
    for (let i = 0, o = 0; i < n; i++) {
      let s = Math.max(-1, Math.min(1, L[i])) * 8388607 | 0; b[o++] = s; b[o++] = s >> 8; b[o++] = s >> 16;
      s = Math.max(-1, Math.min(1, R[i])) * 8388607 | 0; b[o++] = s; b[o++] = s >> 8; b[o++] = s >> 16;
    }
    return b;
  }
  const exportName = () => film.reels[film.cur].name.replace(/[^\p{L}\p{N} ,_-]+/gu, '').trim() || 'sound';
  // ask what to call it and where it goes, where the browser can; otherwise it downloads under the sound's own name
  // two files, so it asks once for the name and then where the platform allows for the folder
  function askStems() {
    if (busy) return status('Still rendering. Try again in a moment.');
    const e = h('input', { type: 'text', value: exportName(), 'aria-label': 'Name' }), d = h('dialog', { id: 'stemsDlg' }), say = h('p', { class: 'dim' }), tell = () => { say.textContent = `You get two files: “${name()} - bed.wav” and “${name()} - pictures.wav”.`; }, name = () => e.value.replace(/[\\/:*?"<>|]+/g, '').trim() || exportName();
    const go2 = async () => { stemTo = { name: name(), dir: null }; if (window.showDirectoryPicker) try { stemTo.dir = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (x) { if (x.name === 'AbortError') return; } d.close(); go(true); };
    e.oninput = tell; e.onkeydown = x => { if (x.key === 'Enter') { x.preventDefault(); go2(); } }; tell(); d.append(h('h2', {}, 'Export stems'), h('p', { class: 'dim' }, 'The sound and its hidden pictures as separate files, to balance somewhere else.'), h('div', { class: 'form' }, h('label', {}, 'Name', e)), say, h('div', { class: 'row' }, h('button', { class: 'primary', onclick: go2 }, 'Export'), h('button', { onclick: () => d.close() }, 'Cancel')));
    d.onclose = () => d.remove(); document.body.append(d); d.showModal(); e.select();
  }
  let stemTo = null;
  async function keepStems(r) {
    const t = stemTo || { name: exportName() }, F = [[t.name + ' - bed.wav', wavBlob(r.bedL, r.bedR)], [t.name + ' - pictures.wav', wavBlob(r.picL, r.picR)]]; stemTo = null;
    try { if (t.dir) for (const [n, b] of F) { const f = await t.dir.getFileHandle(n, { create: true }), w = await f.createWritable(); await w.write(b); await w.close(); } else { download(F[0][1], F[0][0]); await new Promise(q => setTimeout(q, 400)); download(F[1][1], F[1][0]); } } catch (e) { return status('The stems could not be saved there.'); }
    status([`Saved ${F[0][0]} and ${F[1][0]}`, over0(r.peak)].filter(Boolean).join('. '));
  }
  const KINDS = { mp4: ['Video', 'video/mp4', '.mp4'], webm: ['Video', 'video/webm', '.webm'], wav: ['WAV audio', 'audio/wav', '.wav'], mid: ['MIDI file', 'audio/midi', '.mid'], json: ['Phantascope sound', 'application/json', '.json'] };
  async function saveAs(make, name, kind) {
    const [what, mime, ext] = KINDS[kind || 'wav'];
    if (window.showSaveFilePicker) try {
      const f = await window.showSaveFilePicker({ suggestedName: name + ext, types: [{ description: what, accept: { [mime]: [ext] } }] }), w = await f.createWritable(); await w.write(make()); await w.close(); return status(`Saved as ${f.name}.`);
    } catch (e) { if (e.name === 'AbortError') return status('Not saved.'); }
    download(make(), name + ext); status(`Saved as ${name}${ext} in your downloads.`);
  }
  const wavBlob = (L, R) => new Blob([wavHeader(L.length), pcm24(L, R)], { type: 'audio/wav' });

  // ---------- wiring ----------
  const scene = $('#scene');
  scene.append(h('option', { value: '' }, 'Scenes'), ...Object.keys(SCENES).map(k => h('option', {}, k)));
  scene.onchange = () => { if (scene.value) { keepReel(); const p = SCENES[scene.value](); p.filmStart = patch.filmStart; adopt(p); patch.images.forEach(q => trueShape(q)); buildImages(); drawOverlay(); schedule(); } scene.value = ''; };
  $('#dur').onchange = e => {
    const old = patch.dur; patch.dur = Math.max(2, Math.min(MAXLEN, +e.target.value || 16)); e.target.value = patch.dur;
    // pictures keep their place in seconds; only pull back the ones that would now fall off the end
    patch.images.forEach(q => { q.len = Math.min(q.len, patch.dur); q.start = Math.max(0, Math.min(q.start, patch.dur - q.len)); });
    if (patch.dur !== old) { buildImages(); viewChanged(true); schedule(); syncFilm(); }
  };
  $('#film').onchange = e => { patch.filmStart = parseTC(e.target.value); syncFilm(); buildImages(); drawOverlay(); schedule(); };
  $('#loop').onclick = e => { loop = !loop; e.target.classList.toggle('on', loop); e.target.setAttribute('aria-pressed', loop); if (playing) start(pos()); };
  $('#view').onclick = e => { view = { log: 'linear', linear: 'wave', wave: 'log' }[view]; if (view !== 'log') setTool('select'); Object.assign(VW(), { f0: FMIN, f1: FMAX }); e.target.textContent = { log: 'Log scale', linear: 'Linear scale', wave: 'Waveform' }[view]; viewChanged(false); saveSoon(); };
  $('#whole').onclick = showAll;
  $('#wav').onclick = () => { if (result) saveAs(() => wavBlob(result.L, result.R), exportName()); };
  $('#stems').onclick = askStems;
  $('#savePatch').onclick = () => saveAs(() => new Blob([bundle()], { type: 'application/json' }), exportName() + '.phantascope', 'json');
  // a project file is a short text header followed by the raw sound of everything on the timeline
  let projFile = null;
  async function saveProject() {
    storeCurrent(); const name = (film.out && film.out.title || 'project').replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'project';
    if (window.showSaveFilePicker && !projFile) try { projFile = await window.showSaveFilePicker({ suggestedName: name + '.phantascope', types: [{ description: 'Phantascope project', accept: { 'application/x-phantascope': ['.phantascope'] } }] }); } catch (e) { if (e.name === 'AbortError') return status('Not saved'); }
    status('Saving the project…', true); const parts = [], at = new Map(), put = b => { if (!at.has(b)) { at.set(b, parts.length); parts.push(b); } return at.get(b); };
    const sounds = {}, cl = {}; for (const id of soundsOf(film)) { const a = audio.get(id); if (a) sounds[id] = { L: put(a.L), R: put(a.R), n: a.n }; } for (const n of clipsOf(film)) if (clipBlobs.has(n)) cl[n] = clipBlobs.get(n).map(put);
    const v = film.keepVideo !== false ? await idb.get('video') : null, video = v && v.blob ? { name: v.name, type: v.blob.type, i: put(v.blob) } : null, head = new TextEncoder().encode(JSON.stringify({ film, sounds, clips: cl, video, sizes: parts.map(b => b.size) })), blob = new Blob(['PHANTAS1', new Uint32Array([head.length]), head, ...parts]);
    try { if (projFile) { const w = await projFile.createWritable(); await w.write(blob); await w.close(); } else download(blob, name + '.phantascope'); } catch (e) { projFile = null; return status('The project could not be saved there: ' + e.message + '. Press Save project to choose another place.'); }
    setDirty(false); status(`Project saved${projFile ? ' to ' + projFile.name : ''}, sound${video ? ' and video' : ''} included`);
  }
  function keepVideo(f) { idb.set('video', { name: f.name, blob: f }, 'The video is too big for this browser to remember, so you will need to load it again next time.'); }
  async function openProject(f) {
    closeExample();
    const n = new Uint32Array(await f.slice(8, 12).arrayBuffer())[0], j = JSON.parse(await f.slice(12, 12 + n).text()); let o = 12 + n; const blobs = [];
    status('Opening the project…', true); for (let i = 0; i < j.sizes.length; i++) { const z = j.sizes[i]; blobs.push(j.video && j.video.i === i ? new Blob([f.slice(o, o + z)], { type: j.video.type }) : new Blob([await f.slice(o, o + z).arrayBuffer()])); o += z; }
    await takeFilm(j.film, async () => { for (const id in j.sounds) { const s = j.sounds[id], [L, R] = await pull({ L: blobs[s.L], R: blobs[s.R] }); keepAudio(id, { L, R: s.L === s.R ? null : R }); } for (const k in j.clips) { clips.delete(k); const b = j.clips[k].map(i => blobs[i]); clipBlobs.set(k, b); idb.set('c:' + k, b); } if (j.video) { const v = new File([blobs[j.video.i]], j.video.name, { type: j.video.type }); keepVideo(v); suite.loadVideo(v, true); } });
  }
  async function takeFilm(f, before, same, made) {
    await keepVersion(true); if (playing) stop(); stopFilm(); if (!same) { audio.clear(); projFile = null; suite.dropVideo(); idb.del('video'); } sel.clear(); fh = []; fhp = -1; swapping = true; if (before) await before(); film = tidyFilm(made ? made() : f); filmPos = 0; arrZoom = 1;
    await new Promise(res => loadBundle(clone(film.reels[film.cur].b), p => { adopt(p); suite.renderStale(); suite.rebuild(); setRoom(film.room || 'arrange'); setTimeout(() => setDirty(false)); res(); }));
  }
  const blankFilm = () => ({ reels: [{ name: 'Cellar door', track: 3, loose: true, b: null }], cur: 0, tracks: [['Dialogue', 'Dialogue'], ['Music', 'Music'], ['Effects', 'Effects'], ['Ambience', 'Ambience']].map(t => MX.track(...t)), trk: 3 });
  function freshFilm() { document.body.dataset.room = 'lab'; film = tidyFilm(blankFilm()); adopt(SCENES['Cellar door']()); patch.images.forEach(q => trueShape(q)); buildImages(); drawOverlay(); schedule(); }
  async function newProject() {
    if (exporting) return; closeExample(); await keepVersion(true); if (playing) stop(); stopFilm(); audio.clear(); sel.clear(); fh = []; fhp = -1; projFile = null; suite.dropVideo(); idb.del('video'); filmPos = 0; arrZoom = 1; selImg = 0; freshFilm(); suite.rebuild(); setRoom('lab'); status('New project. The last one is under Earlier versions, in the menu.');
  }
  async function versions() {
    const keys = (await idb.keys()).filter(k => /^v:/.test(k)).sort().reverse(), d = h('dialog', { id: 'versions' }), list = h('div', { class: 'verlist' });
    for (const k of keys) { const v = await idb.get(k); if (!v) continue; const n = v.reels.filter(r => !r.loose).length, w = new Date(+k.slice(2)); list.append(h('button', { onclick: async () => { d.close(); const f = clone(v), ids = soundsOf(f); await keepVersion(true); takeFilm(f, async () => { for (const id of ids) if (!audio.has(id)) { const a = await idb.get('a:' + id); if (a) audio.set(id, a); } for (const c of clipsOf(f)) if (!clipBlobs.has(c)) { const b = await idb.get('c:' + c); if (b) clipBlobs.set(c, b); } }, true).then(() => status('Opened the version from ' + w.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))); } }, h('strong', {}, w.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })), h('span', {}, `${n} ${n === 1 ? 'block' : 'blocks'} on ${v.tracks.length} tracks`))); }
    if (!list.firstChild) list.append(h('p', { class: 'empty' }, 'None yet. While you work, a copy is kept every few minutes, up to twelve of them.'));
    d.append(h('h2', {}, 'Earlier versions'), h('p', { class: 'dim' }, 'Opening one keeps a copy of what you have now, so you can always come back.'), list, h('div', { class: 'row' }, h('button', { onclick: () => d.close() }, 'Close'))); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
  }
  // ---------- examples: finished pieces to open and take apart ----------
  // paint for an example is drawn on spare canvases; dab(when 0..1, pitch in Hz, size, strength)
  function painting(draw) {
    const add = h('canvas', { width: PW, height: PHH }), cut = h('canvas', { width: PW, height: PHH }), g = add.getContext('2d');
    draw((t, f, r, a) => { const x = t * PW, y = PHH * Math.log(FMAX / f) / LR, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(232,212,77,${a})`); gr.addColorStop(1, 'rgba(232,212,77,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); });
    return { add: add.toDataURL(), cut: cut.toDataURL() };
  }
  const EXAMPLES = PHANTASCOPE_EXAMPLES({ D, MX, layer, base, picture, region, plain, newId, defs, decode, keepAudio, keepClip: (n, c) => { clips.delete(n); keepClip(n, c); }, sampleKey, wordsKey, painting, imgStore });
  const ROOMS = { lab: 'the Sound lab', score: 'Score', arrange: 'Arrange', mix: 'Mix', lights: 'Lights', deliver: 'Export' }, exCard = h('aside', { id: 'exCard', hidden: '', role: 'dialog', 'aria-label': 'About this example' }); document.body.append(exCard);
  function closeExample() { exCard.hidden = true; }
  // the first visit starts with a question instead of a wall of sliders
  const hello = h('aside', { id: 'hello', hidden: '', role: 'dialog', 'aria-label': 'Welcome' }); document.body.append(hello);
  function sayHello() {
    const met = () => { hello.hidden = true; prefs.met = true; keepPrefs(); }, way = (name, about, go) => h('button', { onclick: () => { met(); go(); } }, h('strong', {}, name), h('span', {}, about));
    hello.append(h('button', { class: 'mini', 'aria-label': 'Close', onclick: met }, '✕'), h('h4', {}, 'What would you like to make?'),
      way('A sound', 'Build one from math, and hide a picture in it', () => { status('This one is yours to change. Press Space to hear it.'); }),
      way('Some music', 'Click notes in, or play them on your keyboard', () => $('#shelfScore').click()),
      way('A light show', 'Patterns that dance to any song', () => setRoom('lights')),
      way('Show me an example first', 'Finished pieces to play and take apart', showExamples),
      h('p', { class: 'dim small' }, 'Phantascope is experimental. Expect rough edges, and save your work to a file often.')); hello.hidden = false;
  }
  function exampleCard(x) {
    const away = x.room !== room, go = (sel, rm) => {
      showMe(sel, rm); exampleCard(x);
      setTimeout(() => { const el = document.querySelector(sel); if (!el || exCard.hidden) return; const a = el.getBoundingClientRect(), b = exCard.getBoundingClientRect(); if (a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom && a.width < innerWidth * 0.7) fold(true); }, reduce ? 50 : 500);
    }, fold = on => { exCard.classList.toggle('folded', on); foldBtn.textContent = on ? 'Open' : 'Fold'; foldBtn.setAttribute('aria-expanded', !on); }, foldBtn = h('button', { class: 'mini', title: 'Tuck this away without losing it', onclick: () => fold(!exCard.classList.contains('folded')) }, 'Fold');
    exCard.textContent = ''; exCard.hidden = false; hello.hidden = true; fold(false);
    exCard.append(h('button', { class: 'mini', 'aria-label': 'Close', onclick: closeExample }, '✕'), foldBtn, h('h4', {}, x.name), h('p', {}, x.tip),
      h('ol', {}, ...x.steps.map(([text, sel, label, rm]) => h('li', {}, text, ' ', h('button', { class: 'show', onclick: () => go(sel, rm) }, 'Show me')))),
      h('div', { class: 'row' }, away ? h('button', { class: 'primary', onclick: () => { setRoom(x.room); exampleCard(x); } }, 'Take me to ' + ROOMS[x.room]) : null, h('button', { onclick: () => { closeExample(); showExamples(); } }, 'More examples')));
  }
  let opening = false;
  // ---------- what to record from ----------
  async function openMic() {
    const want = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, M = navigator.mediaDevices;
    if (prefs.mic) try { return await M.getUserMedia({ audio: Object.assign({ deviceId: { exact: prefs.mic } }, want) }); } catch (e) { if (e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError') throw e; }   // it was unplugged, so fall back to whatever is there. One that is there but will not start is reported instead, so that the wrong input is never recorded
    return M.getUserMedia({ audio: want });
  }
  // why an input did not open: a refusal by the browser, a refusal by the computer, and a device that will not start each need a different fix
  function micWhy(e) {
    if (e.name === 'NotFoundError') return 'Nothing to record from was found. Plug in a microphone or an interface, then try again.';
    if (e.name === 'NotAllowedError' && /system/i.test(e.message)) return 'Your computer is blocking the microphone for this browser. On Windows, open Settings, Privacy & security, Microphone, and let desktop apps use it. Then try again.';
    if (e.name === 'NotAllowedError') return 'This page is not allowed to use the microphone. Allow it beside the address bar, then try again.';
    if (e.name === 'NotReadableError' || e.name === 'AbortError') return 'The input would not start. Set up input shows what to try.';
    return `The input could not be opened (${e.name}: ${e.message}).`;
  }
  const recorder = s => new MediaRecorder(s, { audioBitsPerSecond: 256000 }), lag = k => (prefs['lag_' + k] || 0) / 1000;
  // a guitar in the first socket of an interface arrives on the left only, so a silent side borrows the other one
  function evenMic(a) { if (!a.R || a.R === a.L) return a; let l = 0, r = 0; for (let i = 0; i < a.L.length; i += 3) { l += a.L[i] ** 2; r += a.R[i] ** 2; } if (r > 1000 * l) a.L = a.R; else if (l > 1000 * r) a.R = a.L; return a; }
  // how high a sound is: the shift at which it best matches itself is one turn of the wave (McLeod's method)
  function pitchOf(b, rate) {
    const W = 3000, top = Math.floor(rate / 38), low = Math.floor(rate / 1100), o = b.length - W - top - 2, N = new Float32Array(top + 2); let e = 0; for (let i = 0; i < W; i++) e += b[o + i] ** 2; if (e / W < 9e-6) return null;
    for (let k = 0; k < N.length; k++) { let xy = 0, m = 0; for (let i = 0; i < W; i++) { const x = b[o + i], y = b[o + i + k]; xy += x * y; m += x * x + y * y; } N[k] = 2 * xy / m; }
    const P = []; let k = 1; while (k < top && N[k] > 0) k++; for (; k < top; k++) if (k >= low && N[k] > 0.5 && N[k] >= N[k - 1] && N[k] > N[k + 1]) P.push(k); if (!P.length) return null;
    const best = Math.max(...P.map(q => N[q])); if (best < 0.88) return null; k = P.find(q => N[q] > 0.93 * best); const a = N[k - 1], c = N[k + 1]; return rate / (k + (a - c) / (2 * (a - 2 * N[k] + c)));
  }
  function tuner() {
    const NN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], ST = [[40, 'E'], [45, 'A'], [50, 'D'], [55, 'G'], [59, 'B'], [64, 'E']], big = h('strong', {}, '–'), pin = h('i'), hint = h('span', { class: 'dim' }, 'Pluck one string.'), strings = ST.map(q => h('b', {}, q[1])), el = h('div', { class: 'tuner', id: 'tuner' }, big, h('div', {}, h('div', { class: 'dial' }, pin), hint, h('div', { class: 'strs', title: 'The six strings of a guitar in standard tuning, thickest first' }, ...strings))); let L = [], seen = 0, last = 0;
    el.read = (b, rate) => {
      const now = performance.now(); if (now - last < 70) return; last = now; const f = pitchOf(b, rate); if (!f) { L = []; if (now - seen > 2500) { big.textContent = '–'; hint.textContent = 'Pluck one string.'; pin.style.left = '50%'; el.className = 'tuner'; strings.forEach(x => { x.className = ''; }); } return; }
      const m = 69 + 12 * Math.log2(f / 440); if (L.length && Math.abs(L[L.length - 1] - m) > 0.7) L = []; L.push(m); if (L.length > 7) L.shift(); if (L.length < 3) return; seen = now; const v = [...L].sort((a, b) => a - b)[L.length >> 1], n = Math.round(v), c = Math.round((v - n) * 100), ok = Math.abs(c) <= 4;
      big.textContent = NN[((n % 12) + 12) % 12]; pin.style.left = 50 + c + '%'; el.className = 'tuner' + (ok ? ' good' : ''); el.dataset.cents = c; el.dataset.note = n; hint.textContent = ok ? 'In tune' : c < 0 ? `Too low by ${-c}. Tighten the string` : `Too high by ${c}. Loosen the string`; strings.forEach((x, i) => { x.className = ST[i][0] === n ? 'on' : ''; });
    }; return el;
  }
  function setupInput() {
    if (document.querySelector('#inputDlg')) return; const d = h('dialog', { id: 'inputDlg' }), pick = h('select', { 'aria-label': 'Record from' }), bar = h('i'), meter = h('div', { class: 'level', role: 'img', 'aria-label': 'Input level' }, bar), say = h('p', { class: 'dim' }, 'Allow this page to use your microphone to see its level.'); let stream = null, src = null, live = true, top = -90, hold = 0, turn = 0;
    const count = h('input', { type: 'checkbox', id: 'countIn' }); count.checked = prefs.click !== false; count.onchange = () => { prefs.click = count.checked; keepPrefs(); };
    const tune = tuner(), shut = () => { if (src) src.disconnect(); if (stream) stream.getTracks().forEach(t => t.stop()); src = stream = null; };
    const again = h('button', { class: 'mini', hidden: true, onclick: () => open() }, 'Try again');
    // the inputs can be listed even when the chosen one will not open, so that another can be chosen. Before permission is given they have no ids, and are left out
    const list = async () => { const L = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audioinput' && x.deviceId); pick.textContent = ''; L.forEach((x, i) => pick.append(h('option', { value: x.deviceId }, x.label || 'Input ' + (i + 1)))); };
    const open = async () => {
      const me = ++turn; shut(); again.hidden = true; let s; try { s = await openMic(); } catch (e) { if (!live || me !== turn) return; bar.style.width = 0; again.hidden = false; await list(); if (live && me === turn) {
        // a page opened from a file is not told which inputs there are until one has started, but the browser's own question has a list
        const stuck = e.name === 'NotReadableError' || e.name === 'AbortError', other = pick.length ? 'choose another input above' : 'press Try again and choose another microphone in the list inside the browser’s question, before you allow it';
        say.textContent = stuck ? `The input would not start. First, ${other}. If none of them start, open Settings, Privacy & security, Microphone in Windows, and let desktop apps use it. If only one fails, close other apps that may be using it, then unplug it and plug it back in. (${e.name}: ${e.message})` : micWhy(e); pick.prepend(h('option', { value: '', disabled: true }, pick.length ? 'Choose an input' : 'Choose in the browser’s question')); pick.selectedIndex = 0; } return; } if (!live || me !== turn) return s.getTracks().forEach(t => t.stop()); stream = s;
      await list(); if (!live || me !== turn) return; pick.value = s.getAudioTracks()[0].getSettings().deviceId; if (pick.selectedIndex < 0) pick.selectedIndex = 0;
      const ac = wake(), an = ac.createAnalyser(); an.fftSize = 8192; const b = new Float32Array(8192); src = ac.createMediaStreamSource(s); src.connect(an); top = -90; let sound = performance.now();
      (function tick() { if (!live || me !== turn) return; an.getFloatTimeDomainData(b); tune.read(b, ac.sampleRate); let m = 0; for (let i = 6144; i < 8192; i++) m = Math.max(m, Math.abs(b[i])); const dB = 20 * Math.log10(m + 1e-5); if (dB > top || performance.now() - hold > 2500) { top = dB; hold = performance.now(); } if (dB > -80) sound = performance.now(); bar.style.width = Math.max(0, Math.min(100, (dB + 60) / 0.6)) + '%'; bar.className = top > -1 ? 'hot' : ''; meter.dataset.db = Math.round(top);
        say.textContent = top > -1 ? 'Too loud: it is distorting. Turn it down on the interface.' : top > -24 ? 'That is a good level.' : top > -50 ? 'Quiet. Turn it up a little if you can.' : performance.now() - sound > 4000 ? 'This input is open, but completely silent. Check its volume, its mute switch, and the cable, or choose another input above.' : 'Play something. Your loudest moment should reach the last third of the bar.'; requestAnimationFrame(tick); })();
    };
    pick.onchange = () => { prefs.mic = pick.value; keepPrefs(); open(); }; const o = { mic: prefs.lag_mic || 0, keys: prefs.lag_keys || 0 }, nudge = (k, label) => ctl({ k, label, min: -300, max: 300, def: 0, step: 5, unit: 'ms' }, o, () => { prefs['lag_' + k] = o[k]; keepPrefs(); });
    d.append(h('h2', {}, 'Recording input'), h('div', { class: 'form' }, h('label', {}, 'Record from', pick)), meter, say, again, h('h3', { class: 'sub' }, 'Tuner'), tune, h('label', { class: 'check', title: 'In Arrange this follows Bars. In Score it has its own switch' }, count, ' Count in and click when recording in Arrange with Bars on'), h('h3', { class: 'sub' }, 'If your takes land early or late'), h('p', { class: 'dim small' }, 'Move them left (minus) if they land late, right if they land early. It applies to the next take.'), nudge('mic', 'Guitar, voice'), nudge('keys', 'Played notes'), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => d.close() }, 'Done')));
    d.onclose = () => { live = false; shut(); d.remove(); }; document.body.append(d); d.showModal(); open();
  }
  async function openExample(x) {
    if (exporting || opening) return; opening = true; closeExample(); closeNote(); if (tourAt >= 0) endTour(); toggleHelp(false); if (reveal) exitReveal(); status(`Opening ${x.name}…`, true);
    try {
      let f = null; await keepVersion(true);
      // it opens where you can see the whole piece; the card then points at the room it is about
      await takeFilm({ reels: [], cur: 0 }, async () => { f = await x.make(); }, false, () => { f.cur = 0; f.room = x.room === 'lab' ? 'lab' : 'arrange'; if (!f.reels.some(isLab)) f.reels.push(region({ name: 'Sound 1', spare: true, loose: true, stale: true, b: { patch: Object.assign(base([layer('swarm')], { on: false }), { images: [] }), images: {}, paint: null } })); return f; });
      if (room === 'lab') { let moved = false; patch.images.forEach(q => { if (q.fit) { delete q.fit; delete q.aspect; trueShape(q, true); moved = true; } }); if (moved) { buildImages(); drawOverlay(); schedule(); } }
      else { await ensureAudio(); sel = new Set(f.focus == null ? [] : [film.reels[f.focus].id]); film.trk = f.trk || 0; suite.enter(room); buildFilm(); }
      save(); setDirty(false); exampleCard(x); status(`${x.name} is open. What you had before is under Earlier versions, in the menu.`);
    } catch (e) { console.error(e); swapping = false; status('That example could not be opened: ' + e.message); }
    finally { opening = false; }
  }
  function showExamples() {
    if (exporting) return; const d = h('dialog', { id: 'examples' }), list = h('div', { class: 'exlist' }), tag = { lab: 'Sound lab', score: 'Score', arrange: 'Arrange', mix: 'Mix' };
    for (const x of EXAMPLES) list.append(h('button', { 'data-x': x.id, onclick: () => { d.close(); openExample(x); } }, h('strong', {}, x.name), h('span', { class: 'tag' }, tag[x.room]), h('span', { class: 'say' }, x.about), h('span', { class: 'feat' }, x.feature)));
    d.append(h('h2', {}, 'Examples'), h('p', { class: 'dim' }, 'Finished pieces to play and take apart. Opening one keeps a copy of what you have now under Earlier versions.'), list, h('div', { class: 'row' }, h('button', { onclick: () => d.close() }, 'Close'))); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
  }
  $('#examplesBtn').onclick = showExamples;
  const pf = $('#patchFile');
  $('#openPatch').onclick = () => pf.click();
  pf.onchange = async () => {
    const f = pf.files[0]; pf.value = ''; if (!f) return;
    try {
      const top = await f.slice(0, 8).text(); if (top === 'PHANTAS1') return await openProject(f); if (top.startsWith('MThd')) return await suite.openMidi(f);
      const j = JSON.parse(await f.text());
      if (!j.patch) throw 0; j.patch.filmStart = patch.filmStart; if (room !== 'lab') setRoom('lab'); loadBundle(j, adopt);
    } catch (e) { status('That file is not a Phantascope project, a sound, or a MIDI file.'); }
  };
  const rf = $('#revealInput');
  $('#revealFile').onclick = () => rf.click();
  rf.onchange = () => { if (rf.files[0]) revealFile(rf.files[0]); rf.value = ''; };
  $('#revealMix').onclick = () => { if (result) enterReveal(result.L.slice(), result.R.slice(), 'This mix'); };
  $('#revealAgain').onclick = () => { if (playing) stop(); off = 0; reveal.max = 0; drawOverlay(); };
  $('#revealExit').onclick = exitReveal;
  $('#revealFlip').onclick = () => { const r = reveal, back = / \(backwards\)$/.test(r.name); r.L.reverse(); if (r.R !== r.L) r.R.reverse(); enterReveal(r.L, r.R, back ? r.name.replace(/ \(backwards\)$/, '') : r.name + ' (backwards)'); };
  $('#fit').onclick = fitPicture; $('#showAll').onclick = showAll;
  for (const [id, fn, k] of [['tIn', zoomTime, 0.6], ['tOut', zoomTime, 1 / 0.6], ['pIn', zoomPitch, 0.6], ['pOut', zoomPitch, 1 / 0.6]]) $('#' + id).onclick = () => fn(k, 0.5);
  $('#sigilOn').onchange = e => { patch.sigil.on = e.target.checked; buildImages(); drawOverlay(); schedule(); };
  $('#invert').onchange = e => { const q = curPic(); if (q) { q.invert = e.target.checked; schedule(); } };
  $('#removePic').onclick = () => { const i = patch.images.findIndex(q => q.id === selImg); if (i < 0) return; patch.images.splice(i, 1); selImg = patch.images[0] ? patch.images[0].id : 0; buildImages(); drawOverlay(); schedule(); };
  $('#spread').onclick = spreadEvenly;
  $('#trueShape').onclick = () => { const q = curPic(); if (!q) return; trueShape(q); buildImages(); drawOverlay(); schedule(); };
  document.querySelectorAll('#scopeModes button').forEach(b => b.onclick = () => { scopeMode = b.dataset.m; document.querySelectorAll('#scopeModes button').forEach(o => { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b); }); drawScope(); });
  $('#shapeBtn').onclick = () => { $('#shapeBox').hidden = !$('#shapeBox').hidden; $('#shapeBtn').classList.toggle('on', !$('#shapeBox').hidden); drawShape(); saveSoon(); };
  $('#shapeClose').onclick = () => $('#shapeBtn').click();
  $('#shapeFlat').onclick = () => { patch.shape.pts = []; patch.shape.shift = 0; buildShape(); schedule(); };
  $('#shapeOn').onchange = e => { patch.shape.on = e.target.checked; schedule(); };
  document.querySelectorAll('h2').forEach(el => { const m = noteMark({ Pictures: 'pictures', Scope: 'scope', Room: 'room', Output: 'output', Paint: 'paint', 'Tape wear': 'wear' }[el.textContent]); if (m) el.append(m); });
  $('#shapeName').append(noteMark('shape'));
  $('#seance').onclick = seance;
  $('#back').onclick = () => { if (!stash.length || exporting) return; const s = stash.pop(); $('#back').hidden = !stash.length; loadBundle(s, adopt); };
  $('#flip').onchange = e => { const q = curPic(); if (q) { q.flip = e.target.checked; schedule(); } };
  $('#wordsForm').onsubmit = e => { e.preventDefault(); addWords($('#words').value); $('#words').value = ''; };
  document.querySelectorAll('#rooms button').forEach(b => b.onclick = () => { if (b.dataset.r !== room && !$('#status').classList.contains('busy')) status(''); setRoom(b.dataset.r); });
  $('#newReel').onclick = () => addSound(); $('#dupReel').onclick = duplicate; $('#delReel').onclick = removeSel;
  $('#shelfNew').onclick = () => addSound(); $('#shelfPut').onclick = shelfPut; $('#shelfDup').onclick = shelfDup; $('#shelfDel').onclick = shelfDel;
  $('#shelfName').onchange = e => { const r = openOne(); if (r) { r.name = e.target.value.trim() || KIND(r); save(); buildFilm(); } };
  $('#muteReel').onclick = () => { const v = !film.reels[selI()].mute; for (const r of film.reels) if (sel.has(r.id)) r.mute = v; save(); buildFilm(); refilm(); };
  $('#playFilm').onclick = () => room === 'lab' ? toggle() : room === 'score' ? suite.space() : ownSong() ? lights.space() : suite.recording() ? suite.stopRecording() : fp ? stopFilm() : playFilm(filmPos);
  const arrS = $('#arrScroll');
  function zoomArr(k, x) { const t = (arrS.scrollLeft + x) / pps, z = Math.max(1, Math.min(600, arrZoom * k)); if (z === arrZoom) return; arrZoom = z; buildFilm(); arrS.scrollLeft = t * pps - x; viewArr(); }
  const headX = () => { const x = filmPos * pps - arrS.scrollLeft; return x > 0 && x < arrS.clientWidth ? x : arrS.clientWidth / 2; };
  $('#arrIn').onclick = () => zoomArr(2, headX()); $('#arrOut').onclick = () => zoomArr(0.5, headX()); $('#arrFit').onclick = () => { arrZoom = 1; buildFilm(); };
  let vT = 0; arrS.onscroll = () => { cancelAnimationFrame(vT); vT = requestAnimationFrame(viewArr); };
  arrS.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomArr(Math.exp(-e.deltaY * 0.004), e.clientX - arrS.getBoundingClientRect().left); }, { passive: false });
  $('#arr').onpointerdown = e => {
    if (e.target.closest('.pk, .mk, .ride') || e.button) return; const box = $('#arr').getBoundingClientRect(), at = ev => Math.max(0, (ev.clientX - box.left) / pps), k = Math.floor((e.clientY - box.top - RUL) / TRH);
    if (k >= 0 && k < film.tracks.length) film.trk = k; if (sel.size && room !== 'lab') sel.clear(); buildFilm(); goTo(snapTo(at(e), new Set(), e.altKey));
    const mv = ev => { if (!fp) goTo(at(ev)); }, up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  nameBox.onchange = e => { const r = film.reels[selI()]; if (r) { r.name = e.target.value.trim() || KIND(r); buildFilm(); save(); } };
  $('#loopFilm').onclick = toggleLoop; $('#tempoBtn').onclick = toggleTempo; $('#micSetup').onclick = () => setupInput();
  $('#splitBtn').onclick = () => splitAt(filmPos); $('#ridesBtn').onclick = e => { rides = !rides; e.target.classList.toggle('on', rides); e.target.setAttribute('aria-pressed', rides); buildFilm(); if (rides) status('Click a line to add a point and drag it up or down. Double-click a point to remove it.'); };
  $('#saveFilm').onclick = saveProject; { const b = document.querySelector('meta[name=phantascope-built]'), m = b && /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/.exec(b.content); $('#built').textContent = m ? 'Version of ' + new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5])).toLocaleString([], { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Running from source'; $('#built').append(h('br'), 'Experimental: save your work to a file often.'); } $('#newProj').onclick = () => { $('#more').open = false; newProject(); }; $('#versionsBtn').onclick = () => { $('#more').open = false; versions(); };
  Object.keys(LOOKS).forEach(k => $('#looks').append(h('button', { 'data-look': k, title: LOOKS[k][0], onclick: () => { prefs.look = k; keepPrefs(); setLook(k); lookUI(); viewChanged(true); buildLayers(); buildFilm(); drawOverlay(); drawLane(); drawPan(); drawShape(); drawScope(); drawGhost(); if (room !== 'lab') suite.enter(room); } }, h('i'), LOOKS[k][0])));
  const lookUI = () => document.querySelectorAll('#looks button').forEach(b => { const on = b.dataset.look === document.documentElement.dataset.look; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); lookUI();
  document.addEventListener('pointerdown', e => { if ($('#more').open && !$('#more').contains(e.target)) $('#more').open = false; });
  $('#undoAll').onclick = () => room === 'lab' ? (brush.tool !== 'select' && undo.length ? undoPaint() : timeTravel(-1)) : filmTravel(-1); $('#redoAll').onclick = () => room === 'lab' ? timeTravel(1) : filmTravel(1); $('#toStart').onclick = () => room === 'lab' ? seek(0) : room === 'score' ? suite.restart() : ownSong() ? lights.rewind() : goTo(0);
  document.querySelectorAll('#tools [data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#brushCtl').append(ctl({ k: 'size', label: 'Size', min: 2, max: 60, def: 14, step: 1 }, brush, drawOverlay), ctl({ k: 'strength', label: 'Strength', min: 0.05, max: 1, def: 0.7 }, brush, () => { }));
  $('#undo').onclick = undoPaint;
  $('#clearPaint').onclick = () => { if (PC.empty !== false) return status('Nothing is painted yet.'); snapshot(); pctx(PC.add).clearRect(0, 0, PW, PHH); pctx(PC.cut).clearRect(0, 0, PW, PHH); commitPaint(); };
  $('#paintOn').onchange = e => { patch.paint.on = e.target.checked; schedule(); };
  const imf = $('#imgFile');
  imf.onchange = () => { addPictures(imf.files); imf.value = ''; };
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files], mid = fs.find(f => /\.midi?$/i.test(f.name)); if (mid) return suite.openMidi(mid); const sf = fs.find(f => /\.sf2$/i.test(f.name)); if (sf) return suite.openFont(sf); const a = fs.filter(f => /^audio\//.test(f.type)); if (room === 'lights' && a.length) return lights.load(a[0]); const v = fs.find(f => /^video\//.test(f.type)), onTl = e.target.closest && e.target.closest('#arrScroll'); if (v) { if (making()) setRoom('arrange'); suite.loadVideo(v); } else if (a.length && (room !== 'lab' || onTl)) { if (making()) setRoom('arrange'); let t = filmPos; if (onTl) { const b = $('#arr').getBoundingClientRect(), k = Math.floor((e.clientY - b.top - RUL) / TRH); t = Math.max(0, (e.clientX - b.left) / pps); if (k >= 0 && k < film.tracks.length) film.trk = k; } suite.importAudio(a, t); } else if (a.length) revealFile(a[0]); else if (!reveal && room === 'lab') addPictures(fs); });
  $('#helpBtn').onclick = () => toggleHelp();
  window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); return saveProject(); } if (e.code === 'Escape') { $('#more').open = false; if (!document.querySelector('dialog[open]')) closeExample(); closeNote(); if (tourAt >= 0) endTour(); else if (!helpBox.hidden) toggleHelp(false); } if (e.key === '?' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); toggleHelp(); } if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.code === 'KeyY') && !/^(text|number)$/.test(e.target.type || '')) { e.preventDefault(); if (room !== 'lab') return filmTravel(e.code === 'KeyY' || e.shiftKey ? 1 : -1); if (e.code === 'KeyY' || e.shiftKey) return timeTravel(1); return brush.tool !== 'select' && undo.length ? undoPaint() : timeTravel(-1); } const typing = /^(text|number|search)$/.test(e.target.type || '') || /SELECT|TEXTAREA/.test(e.target.tagName);
    if ((e.ctrlKey || e.metaKey) && !typing && !e.shiftKey && !e.altKey && (suite.edit(e) || /^[acxv]$/i.test(e.key) && !making() && room !== 'lights' && !document.querySelector('dialog[open]') && !String(window.getSelection()) && editBlocks(e.key.toLowerCase()))) return e.preventDefault();
    if (e.altKey && !typing && !making() && room !== 'lights' && film && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); return moveTrack(film.trk, film.trk + (e.key === 'ArrowUp' ? -1 : 1)); }
    if (e.code === 'Space' && !typing && !document.querySelector('dialog[open]') && !e.target.matches('button, summary, input[type=checkbox]')) { e.preventDefault(); $('#playFilm').click(); }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || !film || exporting) return; if (suite.key(e)) return e.preventDefault(); if (room === 'lights') { if (lights.key(e)) e.preventDefault(); return; } if (room === 'lab' || room === 'score' || room === 'deliver') return;
    const k = e.key.toLowerCase(), fr = 1 / film.fps; if (k === 's') splitAt(filmPos); else if (k === 'd') duplicate(); else if (e.key === 'Delete' || e.key === 'Backspace') removeSel(); else if (k === 'm') suite.addMark(); else if (k === 'l') toggleLoop(); else if (e.key === 'Home') goTo(0);
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target.type !== 'range') goTo(filmPos + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : fr)); else return; e.preventDefault(); });
  // a control used with the mouse lets go of the keyboard again, so Space plays instead of pressing it twice; tabbing to it still works as usual
  let mouse = false; window.addEventListener('pointerdown', () => { mouse = true; }, true); window.addEventListener('keydown', () => { mouse = false; }, true);
  const letGo = () => { const a = document.activeElement; if (a && !a.closest('dialog') && a.matches('button, summary, select, input[type=checkbox]')) a.blur(); };
  document.addEventListener('click', e => { if (e.detail && e.target.closest('button, summary, label, input[type=checkbox]')) { letGo(); setTimeout(letGo); } }, true); document.addEventListener('change', e => { if (mouse && e.target.tagName === 'SELECT') setTimeout(letGo); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[type=number], input[type=text]:not(.formula)') && !e.target.closest('dialog') && !e.target.form) e.target.blur(); });
  window.addEventListener('resize', () => { buildShelf.was = 0; if (film && patch) buildFilm(); drawOverlay(); drawLane(); drawPan(); drawShape(); closeNote(); });

  // ---------- start ----------
  suite = PHANTASCOPE_SUITE({
    h, $, D, MX, SR, C, keepVideo, wide: () => wake().destination.maxChannelCount >= 6, get listen() { return prefs.listen || 'head'; }, set listen(v) { prefs.listen = v; keepPrefs(); refilm(); }, ctl, status, tc, tcf, parseTC, noteMark, download, wavHeader, pcm24, decode, ask, instrument, clockAt, speaker, audio, keepAudio, pull, tool, fontOf, region, plain, newId, clone, layer, base, keepClip, clipBlobs, clips, sendAsset, defs,
    nameBox, levelBox, prefs, keepPrefs, openMic, micWhy, recorder, evenMic, lag, setupInput, saveAs,
    dock, scopeIn, scope: drawGhostLive, making, save, saveSoon, buildFilm, viewArr, refilm, refilmSoon, mixChanged, playFilm, stopFilm, goTo, setRoom, choose, ensureAudio, trackChunk, filmSpan, onFilm, rStart, rLen, rEnd, pOf, looping, copyRegion, isLab, aud, KIND, setStart, wake, selI, switchReel, storeCurrent,
    get film() { return film; }, get room() { return room; }, get fp() { return fp; }, get pos() { return filmPos; }, get gr() { return gr; }, get exporting() { return exporting; }, set exporting(v) { exporting = v; document.body.classList.toggle('exporting', v); }, get sel() { return sel; }, set sel(v) { sel = v; }
  });
  const barsOf = end => {   // the project's own beat, when it has one: the bars on the timeline, or the one tempo its scores share
    let T = film.tempo && film.tempo.on ? film.tempo : null; if (!T) { const S = onFilm().filter(i => film.reels[i].kind === 'score'), q = S.map(i => film.reels[i].score); if (!q.length || q.some(s => s.bpm !== q[0].bpm || s.beats !== q[0].beats)) return null; T = { bpm: q[0].bpm, beats: q[0].beats, at: Math.min(...S.map(i => pOf(i).filmStart)) }; }
    const b = 60 / T.bpm, k0 = -Math.floor(T.at / b + 1e-6), beats = []; for (let k = k0; T.at + k * b < end; k++) if (T.at + k * b >= -1e-6) beats.push(Math.max(0, T.at + k * b)); const first = Math.round((beats[0] - T.at) / b); return { beats, meter: T.beats, down: ((-first % T.beats) + T.beats) % T.beats, bpm: T.bpm };
  };
  let skAt = 0, skWas = ''; const songKey = quick => { const t = performance.now(); if (quick && t - skAt < 500) return skWas; skAt = t; return skWas = JSON.stringify([film.tracks, film.mix, film.tempo || 0, onFilm().map(i => { const r = film.reels[i], a = aud(r); return [Object.assign({}, r, { b: 0, name: 0 }), rStart(i), a ? a.n + ':' + a.wave.reduce((s, v, k) => (s * 31 + Math.round(v * 9999) * (k + 1)) % 1000003, 7) : 0]; })]); };
  lights = PHANTASCOPE_LIGHTS({ status, dock, save, saveAs, download, wake, scopeIn, openMic, micWhy, ensureAudio, filmSpan, onFilm, playFilm, stopFilm, goTo, clock: filmNow, songKey, barsOf, SR, renderRange: (a, b, c) => suite.renderRange(a, b, c), importAudio: (f, t) => suite.importAudio(f, t), space: () => $('#playFilm').click(), get film() { return film; }, get room() { return room; }, get fp() { return fp; }, get exporting() { return exporting; } });
  buildAdd(); defaultImage(); buildSamples(); commitPaint(true);
  (async () => {
    await idb.open();
    let f = await idb.get('film');
    if (f) {
      film = tidyFilm(f); swapping = true; const keys = await idb.keys(), used = new Set(soundsOf(film)), names = new Set(clipsOf(film));
      for (const id of used) { const a = await idb.get('a:' + id); if (a && a.L) audio.set(id, a); } for (const n of names) { const b = await idb.get('c:' + n); if (b) clipBlobs.set(n, b); }
      for (const k of keys) if (/^v:/.test(k)) { const v = await idb.get(k); if (v) { soundsOf(v).forEach(x => used.add(x)); clipsOf(v).forEach(x => names.add(x)); } }
      for (const k of keys) if ((/^a:/.test(k) && !used.has(k.slice(2))) || (/^c:/.test(k) && !names.has(k.slice(2)))) idb.del(k);   // sounds nothing uses any more, not even an earlier version
      const v = await idb.get('video'); if (v && v.blob) suite.loadVideo(new File([v.blob], v.name, { type: v.blob.type }), true);
      loadBundle(clone(film.reels[film.cur].b), p => { adopt(p); suite.renderStale(); setRoom(film.room || 'lab'); });
    }
    else { freshFilm(); $('#helpBtn').classList.add('fresh'); setRoom('lab'); if (!prefs.met) sayHello(); }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  })();
  window.PHANTASCOPE = { PC, EV, tool, D, get film() { return film; }, get patch() { return patch; }, get result() { return result; }, get busy() { return busy || dirty || exporting || jobs.size > 0; }, get pos() { return filmPos; }, get playing() { return !!fp; }, get gr() { return gr; }, get sel() { return sel; }, get audio() { return audio; }, setRoom, trackChunk, get suite() { return suite; }, get lights() { return lights; } };
})();
