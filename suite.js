// The rooms around the Sound lab: Arrange, Score, Mix, and Export. app.js owns the timeline and hands its tools in as A.
function PHANTASCOPE_SUITE(A) {
  'use strict';
  const { h, $, D, MX, SR, ctl, status, tcf, parseTC, noteMark, audio, clone, C } = A;
  const db = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1), btn = (text, fn, title, cls) => h('button', { onclick: fn, title: title || '', class: cls || '' }, text);
  const cur = () => A.film.reels[A.selI()], head = (t, key) => h('h2', {}, t, key ? noteMark(key) : null);

  const size = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB';
  // ================= picture =================
  const vid = h('video', { playsinline: '', preload: 'auto' }); vid.muted = true; let vfile = null;
  const vf = h('input', { type: 'file', accept: 'video/*', hidden: '' }); vf.onchange = () => { if (vf.files[0]) loadVideo(vf.files[0]); vf.value = ''; };
  function dropVideo() { if (vid.src) URL.revokeObjectURL(vid.src); vid.removeAttribute('src'); vid.load(); vfile = null; }
  const videoLength = () => vfile && isFinite(vid.duration) ? Math.max(0, (A.film.vstart || 0) + vid.duration) : 0;
  function loadVideo(f, quiet) {
    if (!quiet) A.keepVideo(f);
    if (vid.src) URL.revokeObjectURL(vid.src); vfile = f; vid.src = URL.createObjectURL(f); vid.onloadedmetadata = () => { A.film.vname = f.name; if (!quiet) A.save(); if (A.room === 'arrange') buildArrange(); A.buildFilm(); syncVideo(false); if (!quiet) status(`${f.name} loaded, ${A.tc(vid.duration)} long`); };
    vid.onerror = () => { if (!vfile) return; vfile = null; if (A.room === 'arrange') buildArrange(); status('This browser cannot play that video. MP4 (H.264) and WebM usually work.'); };
  }
  function syncVideo(on) {
    if (!vfile || !isFinite(vid.duration)) return; const t = A.pos - (A.film.vstart || 0), inside = t >= 0 && t < vid.duration;
    if (!inside) { if (!vid.paused) vid.pause(); vid.style.opacity = 0.15; return; } vid.style.opacity = 1;
    if (on) { if (vid.paused) { vid.currentTime = t; vid.play().catch(() => { }); } else if (Math.abs(vid.currentTime - t) > 0.12) vid.currentTime = t; } else { if (!vid.paused) vid.pause(); if (Math.abs(vid.currentTime - t) > 0.01) vid.currentTime = t; }
  }
  async function videoSound() {
    status('Reading the sound of the picture…', true);
    try { const a = await A.decode(vfile, 14400), r = place({ L: a.L, R: a.R }, vfile.name.replace(/\.\w+$/, '') + ' sound', A.film.vstart || 0); A.choose(r.id); A.save(); A.refilm(); status('The sound from the picture is on the timeline'); } catch (e) { status('That video has no sound this browser can read.'); }
  }

  // ================= clips on the timeline =================
  function place(s, name, start, o) {
    const src = A.newId(), r = A.region(Object.assign({ kind: 'audio', name, src }, o)); A.keepAudio(src, s); r.b = A.plain(start, s.L.length / SR); A.film.reels.push(r); return r;
  }
  async function importAudio(files, at) {
    let t = at == null ? A.pos : at, n = 0, last = null;
    for (const f of files) {
      status(`Reading ${f.name}…`, true);
      try { const a = await A.decode(f, 14400); last = place({ L: a.L, R: a.R }, f.name.replace(/\.\w+$/, ''), t); t += a.L.length / SR; n++; } catch (e) { console.warn(e); status(`Could not read ${f.name}. Try WAV, MP3, FLAC, or OGG.`); }
    }
    if (last) { A.choose(last.id); A.save(); A.refilm(); status(n === 1 ? last.name + ' is on the timeline' : n + ' files laid end to end'); }
  }
  // treatments work on the visible part plus two seconds either side, so an edge can still be pulled out afterward
  async function treat(op, v, label) {
    const r = cur(), i = A.selI(); if (!r || r.kind !== 'audio' || A.exporting) return; const e = A.aud(r); if (!e) return; status(label + '…', true);
    try {
      const p = r.b.patch, s = A.rStart(i), len = A.rLen(i), a = Math.max(0, r.cutL - 2), b = Math.min(p.dur, r.cutL + len + 2), [L, R] = await A.pull({ L: e.L.slice(Math.round(a * SR) * 4, Math.round(b * SR) * 4), R: e.R.slice(Math.round(a * SR) * 4, Math.round(b * SR) * 4) });
      const chans = e.L === e.R ? [L] : [L, R], own = () => A.ask({ job: 'bench', op, v, chans }), say = at => status(`${label}: ${Math.round(at * 100)}%`, true), two = c => ({ L: c.chans[0], R: c.chans[1] || null });
      const o = op === 'voice' ? two(await A.tool('voice', { rate: SR, amount: v, chans }, say)) : op === 'stretch' || op === 'pitch' ? await A.tool('stretch', { rate: SR, time: op === 'stretch' ? v : 1, semis: op === 'pitch' ? v : 0, voice: op === 'pitch' && tool.natural, chans }, say).then(two, own) : await own(); if (!A.film.reels.includes(r)) return;
      const src = A.newId(); A.keepAudio(src, { L: o.L, R: o.R }); r.orig = r.orig || { src: r.src, dur: p.dur, cutL: r.cutL, cutR: r.cutR };
      const dur = o.L.length / SR, k = dur / (b - a); let l = (r.cutL - a) * k, q = (b - r.cutL - len) * k; if (op === 'reverse') [l, q] = [q, l];
      Object.assign(r, { src, cutL: l, cutR: q, fi: r.fi * k, fo: r.fo * k }); p.dur = dur; p.filmStart = s - l; if (op !== 'normalise' || r.done) r.done = [...(r.done || []), label]; else r.done = [label];
      A.save(); A.buildFilm(); A.refilm(); status(label + '. Ctrl+Z undoes it.');
    } catch (err) { status('That did not work: ' + err.message); }
  }
  function restore() { const r = cur(), s = A.rStart(A.selI()), o = r.orig; if (!o) return; Object.assign(r, { src: o.src, cutL: o.cutL, cutR: o.cutR }); r.b.patch.dur = o.dur; r.b.patch.filmStart = s - o.cutL; delete r.orig; delete r.done; A.save(); A.buildFilm(); A.refilm(); }
  // a clip can be taken into the Sound lab as a layer, and anything can be printed to a plain clip
  async function toLab() {
    const r = cur(), i = A.selI(), e = A.aud(r); if (!e) return; const s = A.rStart(i), len = Math.min(300, A.rLen(i)), q = [Math.round(r.cutL * SR) * 4, Math.round((r.cutL + len) * SR) * 4]; status('Taking it to the Sound lab…', true);
    const [L, R] = await A.pull({ L: e.L.slice(...q), R: e.R.slice(...q) }), name = `${r.name} (${A.newId().slice(-4)})`; A.keepClip(name, e.L === e.R ? [L] : [L, R]);
    let pk = 0; for (const x of [L, R]) for (const v of x) pk = Math.max(pk, Math.abs(v));   // the lab levels its layers, so the block puts the clip's own level back
    const l = A.layer('clip', { ends: 'play once' }, { gain: 0 }); l.sname = name; const p = A.base([l], { on: false }, { mix: 0 }, { level: 'keep fixed', drive: 0, fin: 0, fout: 0, width: 1 }, Math.max(2, Math.round(len * 10) / 10)); p.filmStart = s; p.images = [];
    const n = A.region({ name: r.name + ' in the lab', track: r.track, gain: r.gain + 20 * Math.log10(Math.max(1e-4, pk) / 0.5) + 3.1, fi: r.fi, fo: r.fo, stale: true, b: { patch: p, images: {}, paint: null } }); r.mute = true; A.film.reels.push(n); A.sel = new Set([n.id]); A.setRoom('lab');
  }
  // ---------- from sound to notes ----------
  function keyOf(N) { const hist = new Array(12).fill(0); N.forEach(n => { hist[n.p % 12] += n.d; }); let key = null, best = -1; for (let q = 0; q < 12; q++) for (const sc of ['major', 'minor']) { const v = SCALES[sc].reduce((a, d) => a + hist[(q + d) % 12], 0) + 0.5 * hist[q] + 0.25 * hist[(q + 7) % 12]; if (v > best) { best = v; key = { root: q, scale: sc }; } } return key; }
  async function toNotes() {
    const r = cur(), i = A.selI(), e = A.aud(r); if (!e || A.exporting) return; const from = A.rStart(i), L = A.rLen(i), q = [Math.round(r.cutL * SR) * 4, Math.round((r.cutL + L) * SR) * 4]; status('Listening for notes…', true);
    try {
      const [l, m] = await A.pull({ L: e.L.slice(...q), R: e.R.slice(...q) }), o = await A.tool('notes', { rate: SR, chans: e.L === e.R ? [l] : [l, m] }, at => status(`Listening for notes: ${Math.round(at * 100)}%`, true)); if (!A.film.reels.includes(r)) return; if (!o.notes.length) return status('No clear notes in there. It works best on one instrument or voice, without much echo.');
      const T = A.film.tempo && A.film.tempo.on ? A.film.tempo : null, last = [...A.film.reels].reverse().find(x => x.kind === 'score'), bpm = T ? T.bpm : last ? last.score.bpm : 100, beats = T ? T.beats : last ? last.score.beats : 4, bar = beats * 60 / bpm, at = T ? Math.floor(from / bar + 1e-6) * bar : from, k = bpm / 60;
      const all = o.notes.map(n => { let p = n.p; while (p < LOW) p += 12; while (p > HIGH) p -= 12; return { t: Math.max(0, (n.t + from - at) * k), d: Math.max(0.1, n.d * k), p, v: Math.max(0.15, Math.min(1, n.v * 1.1)) }; }), bars = Math.max(1, Math.min(64, Math.ceil(Math.max(...all.map(n => n.t + n.d)) / beats - 0.02))), notes = all.filter(n => n.t < bars * beats); notes.forEach(n => { n.d = Math.min(n.d, bars * beats - n.t); });
      const key = keyOf(notes), s = Object.assign({ bpm, bars, beats, inst: 'Grand piano', root: key.root, scale: key.scale, seed: (Math.random() * 1e9) | 0, notes }, A.defs(D.SCORE), { loose: 0 }), f = A.film; let tr = r.track; if (f.tracks.length < 32) { f.tracks.push(MX.track('Notes from ' + f.tracks[r.track].name.slice(0, 13), 'Music')); tr = f.tracks.length - 1; }
      const c = A.region({ kind: 'score', name: ('Notes from ' + r.name).slice(0, 40), score: s, made: 2, stale: true, track: tr }); c.b = A.plain(at, len(s)); f.reels.push(c); A.sel = new Set([c.id]); f.trk = tr; sid = c.id; picked.clear(); A.save(); render(c); A.setRoom('score');
      status(`${notes.length} notes written down. It may have misheard a few, so check them against the clip.` + (all.length > notes.length ? ' Only the first 64 bars fit.' : ''));
    } catch (err) { status('That did not work: ' + err.message); }
  }
  // ---------- SoundFonts ----------
  const sff = h('input', { type: 'file', accept: '.sf2' }); let fontList = null; const pickFont = () => sff.click(); sff.onchange = () => { if (sff.files[0]) openFont(sff.files[0]); sff.value = ''; };
  const kinds = [[0, 'Piano'], [8, 'Bells and mallets'], [16, 'Organ'], [24, 'Guitar'], [32, 'Bass'], [40, 'Strings'], [48, 'Ensemble'], [56, 'Brass'], [64, 'Reed'], [72, 'Pipe'], [80, 'Synth lead'], [88, 'Synth pad'], [96, 'Synth effects'], [104, 'From around the world'], [112, 'Percussive'], [120, 'Sound effects']];
  async function openFont(file) {
    if (A.exporting) return; status(`Reading ${file.name}…`, true);
    try { const b = await file.arrayBuffer(), id = new Uint8Array(b.slice(0, 12)), tag = String.fromCharCode(...id); if (!/^RIFF.{4}sfbk/s.test(tag)) throw new Error('it is not a SoundFont'); const { list } = await A.tool('font', { file: b }, null, [b]); if (!list.length) throw new Error('it only holds drum kits, which cannot be used here yet'); fontList = { name: file.name.replace(/\.sf2$/i, ''), list }; status(`${file.name} is open.`); showFont(); }
    catch (e) { status(`That SoundFont could not be opened: ${e.message}`); }
  }
  function showFont() {
    let d = $('#fontDlg'); if (d) d.remove(); const find = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search the instruments' }), box = h('div', { class: 'fonts' });
    const draw = () => { box.textContent = ''; const w = find.value.trim().toLowerCase(); let g = ''; for (const p of fontList.list) { const k = [...kinds].reverse().find(x => p.program >= x[0])[1]; if (w && !(p.name + ' ' + k).toLowerCase().includes(w)) continue; const t = p.bank ? 'Variations' : k; if (t !== g) { g = t; box.append(h('h3', { class: 'sub' }, t)); } box.append(h('button', { onclick: () => { d.close(); useFont(p); } }, p.name)); } if (!g) box.append(h('p', { class: 'empty' }, 'Nothing by that name.')); };
    find.oninput = draw; d = h('dialog', { id: 'fontDlg' }, h('div', { class: 'colhead' }, h('h2', {}, fontList.name), h('button', { class: 'mini', 'aria-label': 'Close', onclick: () => d.close() }, '✕')), h('p', { class: 'dim' }, `${fontList.list.length} instruments. Choose one for ${scoreR() && A.room === 'score' ? 'this score' : 'a new score'}.`), find, box); document.body.append(d); draw(); d.showModal();
  }
  async function useFont(p) {
    status(`Loading ${p.name}…`, true);
    try {
      const o = await A.tool('font', { pick: p.i, rate: SR }), f = A.film, F = f.fonts || (f.fonts = {}), src = fontList.name; let name = p.name; for (let k = 2; D.INST[name] || F[name] && (F[name].from !== src || F[name].i !== p.i); k++) name = `${p.name} (${k})`;
      if (!F[name]) { const key = 'font:' + A.newId(); A.keepClip(key, o.chans); F[name] = { key, map: o.map, from: src, i: p.i, program: p.program }; }
      if (A.room !== 'score' || !scoreR()) newScore(); const r = scoreR(); if (!r) return; const s = r.score; if (s.inst === 'Drum kit') s.notes.forEach(n => { n.p = fit(s, 48 + n.p % 24); }); s.inst = name; delete $('#roomScore').dataset.sid; changed(true); status(`${name} is loaded, and is kept inside your project.`);
    } catch (e) { status('That instrument could not be loaded: ' + e.message); }
  }
  async function print() {
    await A.ensureAudio(); const r = cur(), i = A.selI(), e = A.aud(r); if (!e) return; const [L, R] = await A.pull(e), c = place({ L, R }, r.name + ' (printed)', A.pOf(i).filmStart, { track: r.track, gain: r.gain, cutL: r.cutL, cutR: r.cutR + (r.kind === 'score' ? 3 : 0), fi: r.fi, fo: r.fo });
    r.mute = true; A.choose(c.id); A.save(); A.refilm(); status('Printed to a plain clip. The original is still there, muted.');
  }

  // ================= recording =================
  // recording over an earlier take keeps it, muted underneath, and any of them can be brought back. A take that has been split can be mixed and matched
  const span = r => { const i = A.film.reels.indexOf(r); return [A.rStart(i), A.rEnd(i)]; }, over = (a, b) => { const [s, e] = span(a), [u, v] = span(b); return Math.min(e, v) - Math.max(s, u) > 0.5 * Math.min(e - s, v - u); };
  const mates = r => r.take ? A.film.reels.filter(q => q.take === r.take && q.track === r.track && !q.loose && (q === r || over(q, r))) : [];
  // only the stretch that was recorded over goes quiet, so a long take is cut where the new one starts and ends
  function trim(q, r) { const [u, v] = span(q), [s, e] = span(r); if (q.mute) return; const part = (l, c) => { const x = A.copyRegion(q); x.name = q.name; x[l] += c; A.film.reels.push(x); }; const a = s - u > 0.3, b = v - e > 0.3; if (a) { part('cutR', v - s); } if (b) { part('cutL', e - u); } if (a) { q.cutL += s - u; q.fi = 0; } if (b) { q.cutR += v - e; q.fo = 0; } }
  function newTake(r) { r.take = r.id; const was = A.film.reels.filter(q => q !== r && q.take && q.track === r.track && !q.loose && over(q, r)); if (was.length) { r.take = was[0].take; was.forEach(q => { trim(q, r); q.take = r.take; q.mute = true; }); } return was.length; }
  function useTake(r) { mates(r).forEach(q => { q.mute = q !== r; }); A.save(); A.choose(r.id); A.refilm(); }
  const tock = (ac, out, t, strong) => { const o = ac.createOscillator(), e = ac.createGain(); o.frequency.value = strong ? 1570 : 1050; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.16, t + 0.002); e.gain.exponentialRampToValueAtTime(0.0005, t + 0.05); o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.06); };
  // a take recorded round a loop is cut into one take for each time round, with a little hidden at both ends in case you want it
  function rounds(a, at, lp, trk, n) {
    const d = lp.b - lp.a, all = a.L.length / SR, made = []; let best = null;
    for (let p = 0; ; p++) { const s0 = lp.a - at + p * d, s = Math.max(0, s0), e = Math.min(all, s0 + d); if (e - s < Math.max(0.3, 0.05 * d)) { if (p) break; if (s0 + d > all) break; continue; } const i0 = Math.max(0, s - 0.25), i1 = Math.min(all, e + 0.25), [x, y] = [i0, i1].map(v => Math.round(v * SR)), r = place({ L: a.L.slice(x, y), R: a.R.slice(x, y) }, 'Take ' + (n + made.length), lp.a + i0 - s0, { track: trk, cutL: s - i0, cutR: i1 - e, fi: 0.01, fo: 0.01 }); if (made.length) { r.take = made[0].take; made[made.length - 1].mute = true; } else newTake(r); made.push(r); if (!best || e - s > 0.9 * d) best = r; }
    if (!made.length) throw 0; useTake(best); status(made.length === 1 ? `${best.name} recorded` : `${made.length} takes recorded, one for each time round. ${best.name} is playing; choose between them under the timeline.`);
  }
  let rec = null;
  function stopRecording() { if (!rec) return; if (rec.mr.state !== 'inactive') return rec.mr.stop(); rec.mr.stream.getTracks().forEach(t => t.stop()); rec = null; recUI(); A.stopFilm(); status('Nothing was recorded.'); }   // the second case is a change of mind during the count-in
  async function record() {
    if (rec) return stopRecording();
    let stream; try { stream = await A.openMic(); } catch (e) { return status('The microphone could not be used. Check that this page is allowed to use it.'); }
    const mr = A.recorder(stream), parts = [], trk = A.film.trk, lp = A.looping(), from = lp ? lp.a : A.pos, T = A.film.tempo, click = T && T.on && A.prefs.click !== false ? { b: 60 / T.bpm, n: T.beats, at: T.at } : null; let at = from; rec = { mr, quiet: new Set(A.film.reels.filter(q => { if (!q.take || q.track !== trk || q.loose) return false; const [s, e] = span(q); return e > from + 0.05 && s < (lp ? lp.b : from + 1); }).map(q => q.id)) }; recUI();
    mr.ondataavailable = e => parts.push(e.data); mr.onstart = () => { const ac = A.wake(); if (A.fp) at = ac.currentTime - A.fp.base0 - (ac.outputLatency || 0) + A.lag('mic'); };
    mr.onstop = async () => {
      rec = null; recUI(); stream.getTracks().forEach(t => t.stop()); A.stopFilm();
      try { const a = A.evenMic(await A.decode(new Blob(parts, { type: mr.mimeType }), 14400)), n = A.film.reels.filter(r => /^Take \d+$/.test(r.name)).length + 1, skip = Math.max(0, from - at); if (a.L.length / SR < skip + 0.1) throw 0; if (lp) return rounds(a, at, lp, trk, n); const r = place({ L: a.L, R: a.R }, 'Take ' + n, at, { track: trk, cutL: skip }), older = newTake(r); A.choose(r.id); A.save(); status(r.name + ' recorded' + (older ? '. The one before it is muted; choose between them under the timeline.' : '')); } catch (e) { status('Nothing was recorded.'); }
    };
    const lead = click ? click.b * click.n : 0; await A.playFilm(from, lead); if (!rec) return; mr.start(); const me = rec, fp = A.fp;
    const turns = () => { if (!lp || rec !== me || A.fp !== fp) return; status(`Recording take ${1 + Math.max(0, Math.floor((A.wake().currentTime - fp.base0 - lp.a) / (lp.b - lp.a)))} round the Loop. Press Stop when you are done.`, true); setTimeout(turns, 200); };
    if (click && fp) {   // ticks are laid down a little ahead, for as long as the take lasts
      const ac = A.wake(), g = ac.createGain(); g.connect(ac.destination); let k = Math.ceil((from - lead - click.at) / click.b - 1e-6), base = fp.base0;
      (function more() { if (rec !== me || A.fp !== fp) return g.disconnect(); for (; ; k++) { if (lp && click.at + k * click.b >= lp.b - 1e-6) { base += lp.b - lp.a; k = Math.ceil((lp.a - click.at) / click.b - 1e-6); } const t = base + click.at + k * click.b; if (t > ac.currentTime + 1.2) break; if (t > ac.currentTime) tock(ac, g, t, !(((k % click.n) + click.n) % click.n)); } setTimeout(more, 300); })();
      status('Counting in…', true); setTimeout(() => { if (rec === me) { status('Recording. Press Stop when you are done.', true); turns(); } }, lead * 1000 + 150); return;
    }
    status('Recording. Wear headphones so that the rest is not recorded too. Press Stop when you are done.', true); if (lp) setTimeout(turns, 2500);
  }
  function recUI() { const b = $('#recBtn'); b.textContent = rec ? 'Stop recording' : 'Record'; b.classList.toggle('live', !!rec); }

  // ================= markers =================
  function addMark() { A.film.marks.push({ t: A.pos, name: 'Cue ' + (A.film.marks.length + 1), note: '' }); A.film.marks.sort((a, b) => a.t - b.t); A.save(); A.buildFilm(); }
  function buildMarks(box) {
    box.textContent = ''; const M = A.film.marks; if (!M.length) box.append(h('p', { class: 'empty' }, 'Press M while it plays to leave a note at that moment. With a film, use them for everything that needs a sound.'));
    M.forEach((m, i) => box.append(h('div', { class: 'mrow' }, h('button', { class: 'mini', title: 'Go there', onclick: () => A.goTo(m.t) }, A.clockAt(m.t)), (() => { const e = h('input', { type: 'text', value: m.name, 'aria-label': 'Marker name' }); e.onchange = () => { m.name = e.value; A.save(); A.buildFilm(); }; return e; })(), (() => { const e = h('input', { type: 'text', value: m.note || '', placeholder: 'What does it need?', 'aria-label': 'Note' }); e.onchange = () => { m.note = e.value; A.save(); }; return e; })(), h('button', { class: 'mini', 'aria-label': 'Delete marker', onclick: () => { M.splice(i, 1); A.save(); A.buildFilm(); } }, '✕'))));
  }

  // ================= Arrange =================
  const tool = { voice: 1, natural: false, noise: 0.5, hum: 60, stretch: 1.25, pitch: -5, speed: 0.8 }; let markBox = null, insBox = null;
  function buildArrange() {
    const box = $('#roomArrange'); box.textContent = ''; const f = A.film;
    const off = h('input', { type: 'text', value: A.tc(f.vstart || 0), 'aria-label': 'Picture starts at', size: 6 }); off.onchange = () => { f.vstart = parseTC(off.value); A.save(); A.buildFilm(); syncVideo(false); };
    const fps = h('select', { 'aria-label': 'Frames per second' }, ...['23.976', '24', '25', '29.97', '30'].map(v => h('option', {}, v))); fps.value = String(f.fps); fps.onchange = () => { f.fps = +fps.value; A.save(); A.buildFilm(); };
    const kv = h('input', { type: 'checkbox', id: 'keepVid' }); kv.checked = f.keepVideo !== false; kv.onchange = () => { f.keepVideo = kv.checked; A.save(); };
    const pic = !(vfile || f.vname) ? h('div', { class: 'card picture' }, h('div', { class: 'colhead' }, head('Video')), h('p', { class: 'dim' }, 'Making sound for a film or a clip? Load it and it plays in step with the timeline.'), btn('Load video', () => vf.click())) :
      h('div', { class: 'card picture' }, h('div', { class: 'colhead' }, head('Video'), btn(vfile ? 'Change video' : 'Load video', () => vf.click(), 'The video plays in step with the timeline')), vfile ? vid : h('button', { class: 'screen', onclick: () => vf.click() }, f.vname ? `Load ${f.vname} again to see the picture` : 'Load the video'),
        h('div', { class: 'row' }, h('label', {}, 'Starts at ', off), h('label', {}, fps, ' fps'), vfile ? btn('Use its sound', videoSound, 'Put the sound that is in the video on the chosen track', 'mini') : null), vfile ? h('label', { class: 'check', title: 'Makes the project file bigger by the size of the video' }, kv, ` Save the video inside the project file (${size(vfile.size)})`) : null);
    insBox = h('div', { class: 'card inspect' }); box.classList.toggle('novid', !(vfile || f.vname));
    const mk = h('div', { class: 'card marks' }, h('div', { class: 'colhead' }, head('Markers'), btn('+ Marker', addMark, 'At the white line (M)')), markBox = h('div'));
    box.append(...(vfile || f.vname ? [pic, insBox, mk] : [insBox, mk, pic])); buildInspect(); buildMarks(markBox);
  }
  function buildInspect() {
    if (!insBox) return; insBox.textContent = ''; const r = cur(), i = A.selI(), ch = () => { A.save(); A.refilmSoon(); };
    insBox.append(h('div', { class: 'colhead' }, r ? A.nameBox : head('Selected block'), r ? h('span', { class: 'dim' }, `${A.KIND(r)} on ${A.film.tracks[r.track].name}`) : null));
    if (!r) return insBox.append(h('p', { class: 'empty' }, 'Click a block on the timeline to see what you can do with it. Drag its edges to trim, and the small dots in its top corners to fade.'));
    if (A.sel.size > 1) insBox.append(h('p', { class: 'dim' }, `${A.sel.size} blocks are selected. Moving, muting, and deleting apply to all of them; the settings here apply to the last one.`));
    const st = h('input', { type: 'text', value: A.clockAt(A.rStart(i)), 'aria-label': 'Starts at' }); st.onchange = () => { const p = st.value.trim().split(':').map(Number), fr = p.length === 4 ? p.pop() / A.film.fps : 0; if (p.some(isNaN) || isNaN(fr)) { st.value = A.clockAt(A.rStart(i)); return; } A.setStart(i, p.reduce((a, b) => a * 60 + b, 0) + fr); A.save(); A.buildFilm(); A.refilm(); };
    const L = A.rLen(i), fade = (k, label) => ctl({ k, label, min: 0, max: Math.max(0.1, Math.min(30, L)), def: 0, unit: 's' }, r, () => { const o = k === 'fi' ? 'fo' : 'fi'; r[k] = Math.min(r[k], L - r[o]); ch(); A.viewArr(); });
    insBox.append(h('div', { class: 'row' }, h('label', {}, 'Starts at ', st), h('span', { class: 'dim' }, `${L.toFixed(2)} s long`)), h('div', { class: 'ctls' }, A.levelBox, fade('fi', 'Fade in'), fade('fo', 'Fade out')));
    const tk = mates(r); if (tk.length > 1) insBox.append(h('h3', { class: 'sub' }, 'Takes'), h('div', { class: 'row wrap', id: 'takes' }, ...tk.map(q => h('button', { class: q.mute ? '' : 'on', 'aria-pressed': !q.mute, title: q.mute ? 'Hear this one instead' : 'This is the one you hear', onclick: () => useTake(q) }, q.name))));
    if (r.kind === 'audio') {
      const v = (k, o) => ctl(Object.assign({ k }, o), tool, () => { }), T = (label, ctrl, name, op, title) => h('div', { class: 'treat' }, ctrl, btn(name, () => treat(op, tool[op], label()), title, 'mini'));
      insBox.append(h('h3', { class: 'sub' }, 'Repair and reshape', noteMark('bench')),
        T(() => 'Noise reduced', v('noise', { label: 'Noise', min: 0, max: 1, def: 0.5, tip: 'Learns the hiss from the quietest moments of the clip' }), 'Reduce', 'noise', 'Turn down steady background noise'),
        T(() => 'Voice kept', v('voice', { label: 'Voice', min: 0.1, max: 1, def: 1, tip: 'For speech. It listens for a voice and turns down everything else: traffic, fans, typing. Music and singing suffer, so use Noise for those' }), 'Keep', 'voice', 'Keep the voice and turn down everything that is not one'),
        T(() => 'Time stretched', v('stretch', { label: 'Stretch', min: 0.25, max: 4, def: 1.25, log: 1, unit: '×', tip: 'Longer or shorter at the same pitch' }), 'Stretch', 'stretch'),
        T(() => 'Pitch moved', v('pitch', { label: 'Pitch', min: -24, max: 24, def: -5, step: 1, unit: 'st', tip: 'Higher or lower at the same length, in semitones' }), 'Shift', 'pitch'),
        (() => { const e = h('input', { type: 'checkbox', id: 'natural' }); e.checked = tool.natural; e.onchange = () => { tool.natural = e.checked; }; return h('label', { class: 'check', title: 'The size of the throat stays the same, so a raised voice does not turn into a chipmunk' }, e, ' Keep a voice natural when shifting its pitch'); })(),
        T(() => 'Speed changed', v('speed', { label: 'Speed', min: 0.25, max: 4, def: 0.8, log: 1, unit: '×', tip: 'Like tape: slower is also lower' }), 'Apply', 'speed'),
        h('div', { class: 'row wrap' }, btn('Reverse', () => treat('reverse', 0, 'Reversed'), '', 'mini'), btn('Normalize', () => treat('normalise', 0, 'Normalized'), 'Bring the loudest moment up to −1 dB', 'mini'), btn('Hum 50 Hz', () => treat('hum', 50, 'Hum removed'), 'Mains hum in Europe, Africa, and most of Asia', 'mini'), btn('Hum 60 Hz', () => treat('hum', 60, 'Hum removed'), 'Mains hum in the Americas', 'mini')),
        h('h3', { class: 'sub' }, 'Put it somewhere'), h('div', { class: 'row wrap' }, btn('Down a phone', () => treat('phone', 0, 'Phone'), '', 'mini'), btn('Through a wall', () => treat('wall', 0, 'Wall'), '', 'mini'), btn('On an old radio', () => treat('radio', 0, 'Radio'), '', 'mini')),
        r.done ? h('p', { class: 'dim' }, 'Done so far: ' + r.done.join(', ') + '.') : '',
        h('div', { class: 'row wrap' }, r.orig ? btn('Back to the original', restore, 'Undo every treatment on this clip') : null, btn('Turn into notes', toNotes, 'Listen for the notes in this clip and write them down as a score, for any instrument to play'), btn('Take to the Sound lab', toLab, 'Use this clip as a layer: hide pictures in it, stretch it, bury it in a room')));
    } else insBox.append(h('div', { class: 'row wrap' }, btn(r.kind === 'score' ? 'Open the piano roll' : 'Open in the Sound lab', () => A.setRoom(r.kind === 'score' ? 'score' : 'lab'), '', 'primary'), btn('Print to a clip', print, 'Make a plain recording of this, which can then be repaired, stretched, or reversed')));
  }

  // ================= Score =================
  const KEYS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], SCALES = Object.assign({ minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], 'harmonic minor': [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11] }, D.SCALES);
  const GRID = { '1 bar': 0, '1/2': 2, '1/4': 1, '1/8': 0.5, '1/8 triplet': 1 / 3, '1/16': 0.25, '1/32': 0.125 }, LOW = 24, HIGH = 96;
  let sid = null, picked = new Set(), grid = '1/8', stay = true, part = null, ploop = true, ppb = 40, roll = null, vel = null, keys = null, wrap = null, velBox = null;
  const scoreR = () => A.film.reels.find(r => r.id === sid && r.kind === 'score'), rows = s => s.inst === 'Drum kit' ? Object.keys(D.DRUMS).map(Number).sort((a, b) => a - b) : Array.from({ length: HIGH - LOW + 1 }, (_, i) => LOW + i), gridOf = s => GRID[grid] || s.beats;
  const inKey = (s, p) => SCALES[s.scale].includes(((p - s.root) % 12 + 12) % 12), fit = (s, p) => { if (!stay || s.inst === 'Drum kit') return p; for (let d = 0; d < 7; d++) { if (inKey(s, p + d)) return p + d; if (inKey(s, p - d)) return p - d; } return p; };
  const step = (s, p, n) => { let q = fit(s, p); const d = Math.sign(n); for (let k = 0; k < Math.abs(n); k++) { do q += d; while (!inKey(s, q)); } return q; };
  function newScore() {
    const last = [...A.film.reels].reverse().find(r => r.kind === 'score'), o = last ? last.score : null, music = A.film.tracks.findIndex(t => t.role === 'Music');
    const s = Object.assign({ bpm: 72, bars: 4, beats: 4, inst: 'Grand piano', root: 9, scale: 'minor', seed: (Math.random() * 1e9) | 0, notes: [] }, A.defs(D.SCORE), o ? { bpm: o.bpm, beats: o.beats, root: o.root, scale: o.scale, inst: o.inst } : null, A.film.tempo && A.film.tempo.on ? { bpm: A.film.tempo.bpm, beats: A.film.tempo.beats } : null);
    const r = A.region({ kind: 'score', name: 'Score ' + (A.film.reels.filter(x => x.kind === 'score').length + 1), score: s, made: 2, stale: true, track: music >= 0 ? music : A.film.trk }); if (A.making()) r.loose = true; r.b = A.plain(r.loose ? 0 : A.pos, len(s)); A.film.reels.push(r); A.sel = new Set([r.id]); A.film.trk = r.track; A.save(); render(r); A.setRoom('score');
  }
  const len = s => s.bars * s.beats * 60 / s.bpm;
  // a new tempo, for one part or for everything that shared the old one. Music keeps its bar numbers; recordings cannot change speed, so they stay put
  async function retempo(r, was, now) {
    const f = A.film, all = f.reels.filter(q => q.kind === 'score' && q !== r && Math.abs(q.score.bpm - was) < 1e-6), T = f.tempo, back = () => { if (r) r.score.bpm = was; else T.bpm = was; };
    let ans = 'one'; if (all.length) ans = await new Promise(res => {
      const d = h('dialog', { id: 'tempoDlg' }), end = v => { res(v); d.close(); }, takes = f.reels.some(q => q.kind === 'audio' && !q.loose);
      d.append(h('h2', {}, `${now} bpm for the whole song?`), h('p', { class: 'dim' }, `${all.length === 1 ? 'One other part is' : all.length + ' other parts are'} at ${was} bpm. ` + (r ? 'Changing only this part would let them drift apart.' : 'Changing only the bar lines would leave them out of step.') + (takes ? ' Recordings keep their speed and their place.' : '')), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => end('all') }, 'Change the whole song'), h('button', { onclick: () => end('one') }, r ? 'Only this part' : 'Only the bar lines'), h('button', { onclick: () => end('') }, 'Cancel')));
      d.onclose = () => { d.remove(); res(''); }; document.body.append(d); setTimeout(() => d.showModal(), 60);   // after the Enter that ended the typing, or it would answer the question too
    });
    if (!ans) { back(); if (A.room === 'score') buildScore(); A.buildFilm(); return; }
    const k = was / now, L = ans === 'all' ? [...all, ...(r ? [r] : [])] : r ? [r] : [], first = [...L].filter(q => !q.loose).sort((a, b) => a.b.patch.filmStart - b.b.patch.filmStart)[0], O = T && T.on ? T.at : first ? first.b.patch.filmStart : 0;
    for (const q of L) { q.score.bpm = now; q.stale = true; for (const c of ['cutL', 'cutR', 'fi', 'fo']) q[c] *= k; if (ans === 'all' && !q.loose) q.b.patch.filmStart = Math.max(0, O + (q.b.patch.filmStart - O) * k); q.b.patch.dur = len(q.score); }
    if (T && (ans === 'all' || !r)) { T.bpm = now; T.at = Math.min(T.at, 60 / now * T.beats); } if (ans === 'all' && f.loop) { f.loop.a = Math.max(0, O + (f.loop.a - O) * k); f.loop.b = Math.max(f.loop.a + 0.1, O + (f.loop.b - O) * k); }
    A.save(); if (part) stopPart(); renderStale(); if (A.room === 'score') buildScore(); A.buildFilm(); A.refilm(); if (ans === 'all') status(`Every part is now at ${now} bpm. Ctrl+Z undoes it.`);
  }
  async function render(r) { for (;;) { const key = JSON.stringify(r.score), o = await A.ask({ job: 'score', score: r.score }); const live = A.film.reels.find(x => x.id === r.id); if (!live || !live.score) return; r = live; if (JSON.stringify(r.score) !== key) continue; A.keepAudio(r.id, o); r.stale = false; if (part && part.id === r.id) playPart(true); A.buildFilm(); A.refilm(); return; } }
  const under = new Map();   // scores being rendered now, so that two callers share one render
  const renderStale = () => Promise.all(A.film.reels.filter(r => r.kind === 'score' && (r.stale || !audio.has(r.id))).map(r => { const k = r.id + JSON.stringify(r.score); if (!under.has(k)) under.set(k, render(r).finally(() => under.delete(k))); return under.get(k); }));
  let rT = 0; const pending = new Set();
  function changed(redraw) { const r = scoreR(); if (!r) return; r.stale = true; r.b.patch.dur = len(r.score); pending.add(r); A.save(); clearTimeout(rT); rT = setTimeout(() => { for (const q of pending) if (q.stale) render(q).then(warm); pending.clear(); }, 140); if (redraw) buildScore(); else drawRoll(); }
  async function hear(p) { const s = scoreR().score, ac = A.wake(), o = await A.ask({ job: 'score', score: Object.assign({}, s, { bars: 1, beats: 1, bpm: 60, loose: 0, notes: [].concat(p).map(q => ({ t: 0, d: 0.5, p: q, v: 0.7 })) }) }); play(ac, o, 0, false); }
  function play(ac, o, at, loop, sec, vol) { const b = ac.createBuffer(2, o.L.length, SR); b.getChannelData(0).set(o.L); b.getChannelData(1).set(o.R); const n = ac.createBufferSource(), g = ac.createGain(); g.gain.value = vol || 0.8; n.buffer = b; if (loop) { n.loop = true; n.loopEnd = sec; } n.connect(g); g.connect(A.speaker()); n.start(0, at); return n; }
  const partAt = () => { const t = A.wake().currentTime - part.t0; return ploop ? t % part.len : t; };
  // the open part among all the others: on by default once it is on the timeline
  let band = null, asked = 0; const kept = {};
  const others = r => A.onFilm().some(i => A.film.reels[i].id !== r.id), withBand = r => others(r) && (band == null ? !r.loose : band);
  // A part that others duck under, or that shares effects with another, cannot be mixed apart from the song and added back
  const apart = r => { const T = A.film.tracks, t = T[r.track], duck = T.some(x => x.duck > 0), shared = A.film.reels.some(q => q !== r && !q.loose && q.track === r.track); return !(duck && t.role === 'Dialogue' || shared && (t.thr < -0.01 || (t.fx || []).some(f => f.on))); };
  // the stretch of the song that this score covers, through the mixer: 'all' of it, the 'rest' without this part, or the part 'solo'
  const doing = {};
  async function bounce(r, what) {
    A.storeCurrent(); const f = A.film, sec = len(r.score) + 2, key = JSON.stringify([what, r.id, r.b.patch.filmStart, sec, f.tracks, f.mix, what === 'rest' ? f.reels.filter(q => q !== r) : what === 'solo' ? Object.assign({}, r) : f.reels]); if (kept[what] && kept[what].key === key) return kept[what]; if (doing[what] && doing[what].key === key) return doing[what].p;
    const p = mixPart(r, what, sec, key); doing[what] = { key, p }; try { return await p; } finally { if (doing[what] && doing[what].p === p) delete doing[what]; }
  }
  async function mixPart(r, what, sec, key) {
    const N = Math.round(sec * SR), K = Math.max(1, Math.min(4, Math.ceil(sec / 12))), step = Math.ceil(N / K), L = new Float32Array(N), R = new Float32Array(N);   // a few pieces at once is much quicker than one long run
    await Promise.all(Array.from({ length: K }, async (_, k) => { const at = k * step, [l, q] = await renderRange((r.b.patch.filmStart || 0) + at / SR, Math.min(step, N - at) / SR, { ch: 2, skip: what === 'rest' ? r.id : null, only: what === 'solo' ? r.id : null, also: r.loose && what !== 'rest' ? r.id : null }); L.set(l.subarray(0, N - at), at); R.set(q.subarray(0, N - at), at); }));
    const n = L.length; for (let i = 0; i < SR; i++) { L[n - 1 - i] *= i / SR; R[n - 1 - i] *= i / SR; } return kept[what] = { key, L, R };
  }
  let warmT = 0; function warm() { clearTimeout(warmT); warmT = setTimeout(() => { const r = scoreR(); if (r && A.room === 'score' && !part && !take && !A.exporting && withBand(r)) song(r, false, true).catch(() => { }); }, 500); }   // so that Play has nothing to wait for
  async function song(r, without, hushed) {
    const say = !hushed && !kept.rest && !kept.all; if (say) status('Mixing the song around this part…', true); await A.ensureAudio(); const q = scoreR(); if (!q || q.id !== r.id) return null;
    const o = await Promise.all((without ? ['rest'] : apart(q) ? ['rest', 'solo'] : ['all']).map(w => bounce(q, w))); if (say) status(''); return o;
  }
  const cue = s => Math.min(midi.from - 1, s.bars - 1) * s.beats * 60 / s.bpm, halt = n => { try { n.onended = null; n.stop(); } catch (e) { } };
  async function playPart(keep) {
    const r = scoreR(); if (!r) return; if (!keep) { stopPart(); A.stopFilm(); } const mine = ++asked; if (r.stale || !audio.has(r.id)) await render(r); if (keep && !part) return;
    const all = withBand(r) ? await song(r) : null, own = all ? null : await A.pull(audio.get(r.id)); if (mine !== asked || keep && !part || A.room !== 'score' || !scoreR() || scoreR().id !== r.id || !all && !own) return;
    const ac = A.wake(), sec = len(r.score), old = part, s = Math.min(keep ? partAt() : cue(r.score), sec - 0.01);
    if (own && ploop) { const m = Math.round(sec * SR); for (const c of own) for (let i = m; i < c.length && i - m < m; i++) c[i - m] += c[i]; }   // what rings past the end comes round with the loop
    // after an edit the rest of the song just carries on, and only this part is swapped
    const same = old && keep && all && all[1] && old.bed === all[0] && old.loop === ploop && old.len === sec, me = part = { id: r.id, len: sec, loop: ploop, t0: ac.currentTime - s, bed: all && all[1] ? all[0] : null };
    if (same) { me.t0 = old.t0; halt(old.ns[1]); me.ns = [old.ns[0], play(ac, all[1], s, ploop, sec, 1)]; } else { if (old) old.ns.forEach(halt); me.ns = all ? all.map(o => play(ac, o, s, ploop, sec, 1)) : [play(ac, { L: own[0], R: own[1] }, s, ploop, sec, 0.8)]; }
    me.ns[me.ns.length - 1].onended = () => { if (part === me) stopPart(); }; partUI(); (function t() { if (part !== me) return; drawHead(); A.dock(); A.scope(); requestAnimationFrame(t); })();
  }
  function stopPart() { asked++; if (!part) return; part.ns.forEach(halt); part = null; partUI(); }
  function partUI() { A.dock(); A.scope(); drawHead(); }
  function drawHead() { const e = $('#partHead'), r = scoreR(); if (!e || !r) return; const b = take ? takeBeat() : part ? partAt() * r.score.bpm / 60 : cue(r.score) * r.score.bpm / 60; e.style.display = b >= 0 && b <= r.score.bars * r.score.beats ? '' : 'none'; e.style.left = b * ppb + 'px'; }
  // click a bar to play or record from there
  function goBar(b) { const r = scoreR(); if (!r || take) return; midi.from = Math.max(1, Math.min(r.score.bars, b)); if (clip) { clip.at = midi.from; clip.id = r.id; } midiBar(); drawRuler(); partUI(); if (part) playPart(); }
  function drawRuler() { const e = $('#bars'), r = scoreR(); if (!e || !r) return; const s = r.score, w = s.beats * ppb, k = [1, 2, 4, 8, 16].find(k => k * w > 34) || 32; e.textContent = ''; for (let b = 0; b < s.bars; b += k) e.append(h('span', { style: `left:${b * w}px` }, b + 1)); e.append(h('i', { style: `left:${Math.min(midi.from - 1, s.bars - 1) * w}px` })); }
  // tapping in time: the tempo is the average gap, and it is set once the tapping has stopped
  const taps = { L: [], to: 0 };
  function tapper(set) {
    const b = h('button', { class: 'tap', title: 'Click in time with the beat in your head, at least four times' }, taps.L.length > 1 ? tapped() + '' : 'Tap'); b.onclick = e => { const now = e.timeStamp; if (taps.L.length && now - taps.L[taps.L.length - 1] > 2100) taps.L = []; taps.L.push(now); b.textContent = taps.L.length > 1 ? tapped() : '…'; clearTimeout(taps.to); taps.to = setTimeout(() => { const n = taps.L.length, v = n > 1 ? tapped() : 0; taps.L = []; b.textContent = 'Tap'; if (n < 4) return status('Tap at least four times to set the tempo.'); set(v); }, 1500); }; return b;
  }
  const tapped = () => Math.max(30, Math.min(240, Math.round(60000 * (taps.L.length - 1) / (taps.L[taps.L.length - 1] - taps.L[0]))));
  // a chord from one note: each shape takes the thirds and sevenths that belong to the key
  let shape = 'One note'; const CHORD = { 'One note': [[0]], 'Chord': [[0], [4, 3], [7, 6, 8]], 'Seventh chord': [[0], [4, 3], [7, 6, 8], [10, 11, 9]], 'Spread chord': [[0], [7, 6, 8], [12], [16, 15]], 'Power chord': [[0], [7], [12]], 'Major chord': [[0], [4], [7]], 'Minor chord': [[0], [3], [7]] };
  const chordAt = (s, p) => s.inst === 'Drum kit' ? [p] : CHORD[shape].map(c => p + (c.find(q => inKey(s, p + q)) ?? c[0])).filter(q => q <= HIGH);
  const chordName = (s, P) => { const i = P.map(p => p - P[0]), has = n => i.includes(n) || i.includes(n + 12), m = has(3) && !has(4); return KEYS[P[0] % 12] + (!has(3) && !has(4) ? '5' : has(6) && m ? (has(10) ? 'm7♭5' : has(9) ? 'dim7' : 'dim') : (m ? 'm' : '') + (has(8) && !has(7) ? '+' : '') + (has(10) ? '7' : has(11) ? 'maj7' : has(9) ? '6' : '')); };
  // the rest of the song's notes, shown faintly behind this part, in its own beats
  const SHADE = ['#c3a6ff', '#8edfc3', '#ff8d92', '#8cc8ff', '#e6d27a'];
  function behind(r) { if (r.loose) return []; const s = r.score, t0 = r.b.patch.filmStart, kit = s.inst === 'Drum kit'; return A.film.reels.filter(q => q !== r && q.kind === 'score' && !q.loose && !q.mute && (q.score.inst === 'Drum kit') === kit).map((q, i) => { const k = 60 / q.score.bpm, [a, b] = span(q), u = x => (x - t0) * s.bpm / 60; return { name: q.name, col: SHADE[i % SHADE.length], notes: q.score.notes.map(n => { const x = q.b.patch.filmStart + n.t * k; return { p: n.p, t: u(Math.max(a, x)), e: u(Math.min(b, x + n.d * k)) }; }).filter(n => n.e > n.t) }; }); }
  const rowH = s => s.inst === 'Drum kit' ? 30 : 14;
  function buildScore() {
    const box = $('#roomScore'), top = wrap ? wrap.scrollTop : -1, left = wrap ? wrap.scrollLeft : 0, was = box.dataset.sid; const c = cur(); if (c && c.kind === 'score' && c.id !== sid) { sid = c.id; picked.clear(); if (part) stopPart(); } if (!scoreR()) { const f = A.film.reels.find(r => r.kind === 'score'); sid = f ? f.id : null; }
    box.textContent = ''; roll = wrap = null; const r = scoreR(); if (!r) { box.append(h('div', { class: 'card blank' }, head('Score'), h('p', { class: 'empty' }, 'Write music on a piano roll, with ten instruments, played with your mouse, your computer keys, or a MIDI keyboard, and a few mathematical ways to vary what you write.'), h('div', { class: 'row' }, btn('+ New score', newScore, '', 'primary'), btn('Open a MIDI file', pickMidi)))); return; }
    const s = r.score, num = (k, a, b, w) => { const e = h('input', { type: 'number', min: a, max: b, value: s[k], 'aria-label': k, style: `width:${w}px` }); e.onchange = () => { const was = s[k]; s[k] = Math.max(a, Math.min(b, Math.round(+e.value) || a)); e.value = s[k]; if (k === 'bpm') { if (s.bpm !== was) retempo(r, was, s.bpm); return; } if (k !== 'bpm') s.notes = s.notes.filter(n => n.t < s.bars * s.beats); changed(true); }; return e; };
    const pick = (opts, v, fn, label) => { const e = h('select', { 'aria-label': label }, ...opts.map(o => h('option', { value: o[0] }, o[1]))); e.value = v; e.onchange = () => fn(e.value); return e; };
    const sk = pick([['', 'Transform…'], ...Object.keys(TRANSFORM).map(k => [k, k])], '', v => { if (v) transform(v); }, 'Transform notes'); sk.title = 'Works on the picked notes, or on all of them if none are picked';
    const st = h('input', { type: 'checkbox' }); st.checked = stay; st.onchange = () => { stay = st.checked; drawRoll(); };
    box.append(h('div', { class: 'scorebar' }, btn('Loop', e => { ploop = !ploop; e.target.classList.toggle('on', ploop); if (part) playPart(true); }, '', ploop ? 'on' : ''), others(r) ? h('button', { id: 'withSong', class: withBand(r) ? 'on' : '', 'aria-pressed': withBand(r), title: 'Hear every other part around this one, when you play and when you record', onclick: e => { band = !withBand(r); e.target.classList.toggle('on', band); e.target.setAttribute('aria-pressed', band); if (part) playPart(true); } }, 'With the song') : null, behind(r).length ? h('button', { id: 'seeOthers', class: A.prefs.others ? 'on' : '', 'aria-pressed': !!A.prefs.others, title: 'Show the notes of the other parts faintly behind this one', onclick: () => { A.prefs.others = !A.prefs.others; A.keepPrefs(); buildScore(); } }, 'Other parts') : null,
      pick([...Object.keys(D.INST), ...Object.keys(A.film.fonts || {})].map(k => [k, k]).concat(fontList ? [['+more', `More from ${fontList.name}…`]] : [], [['+font', 'Open a SoundFont…']]), s.inst, v => { if (v[0] === '+') { buildScore(); return v === '+more' ? showFont() : pickFont(); } const kit = v === 'Drum kit' !== (s.inst === 'Drum kit'); s.inst = v; if (kit && s.notes.length) { const R = rows(s); s.notes.forEach(n => { n.p = v === 'Drum kit' ? R[n.p % 8] : fit(s, 48 + n.p % 24); }); } delete box.dataset.sid; changed(true); }, 'Instrument'),
      h('label', {}, num('bpm', 30, 240, 68), ' bpm'), tapper(now => { const was = s.bpm; if (now === was) return; s.bpm = now; retempo(r, was, now); }), h('label', {}, num('bars', 1, 64, 50), ' bars of '), num('beats', 1, 12, 46), pick(KEYS.map((k, i) => [i, k]), s.root, v => { s.root = +v; changed(true); }, 'Key'), pick(Object.keys(SCALES).map(k => [k, k]), s.scale, v => { s.scale = v; changed(true); }, 'Scale'), h('label', { class: 'check', title: 'New and moved notes land on notes of the key' }, st, ' Stay in key'),
      h('label', {}, 'Grid ', pick(Object.keys(GRID).map(k => [k, k]), grid, v => { grid = v; drawRoll(); }, 'Grid')), s.inst === 'Drum kit' ? null : h('label', {}, 'Click adds ', pick(Object.keys(CHORD).map(k => [k, k]), shape, v => { shape = v; }, 'Click adds')), sk, noteMark('score'), btn('Play live', midiToggle, 'Play this instrument with your computer keys or a MIDI keyboard, and record what you play', midi.on ? 'on' : ''), h('span', { class: 'gap' }), btn('−', () => { ppb = Math.max(10, ppb / 1.4); buildScore(); }, 'Zoom out'), btn('+', () => { ppb = Math.min(200, ppb * 1.4); buildScore(); }, 'Zoom in')));
    if (midi.sid !== sid) { midi.sid = sid; midi.from = Math.min(midi.from, s.bars); }
    if (midi.inst !== s.inst) { midi.inst = s.inst; midi.oct = /bass/i.test(s.inst) ? 2 : s.inst === 'Low brass' ? 3 : 4; }   // start the keys where the instrument lives
    if (midi.on) box.append(midi.bar = h('div', { class: 'scorebar', id: 'midiBar' })), midiBar();
    const total = s.bars * s.beats, H = rows(s).length * rowH(s); if (was !== sid) ppb = Math.max(18, Math.min(120, (box.clientWidth - 330) / total)); const W = Math.max(200, Math.round(total * ppb));
    vel = h('canvas', { id: 'vel', width: Math.min(W, 16000), height: 60, title: 'How hard each note is played. Drag across to draw it; if notes are picked, only those change', style: `width:${W}px` }); keys = h('canvas', { class: 'keys', width: 58, height: H }); roll = h('canvas', { class: 'roll', width: Math.min(W, 16000), height: H, style: `width:${W}px;height:${H}px` }); wrap = h('div', { class: 'rollwrap' }, h('div', { class: 'keycol' }, h('b'), keys, h('span', {}, 'Loudness')), h('div', { class: 'rollin', style: `width:${W}px` }, h('div', { id: 'bars', title: 'Click a bar to start from there', onpointerdown: e => { if (!e.button) goBar(1 + Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / ppb / s.beats)); } }), roll, vel, h('div', { id: 'partHead' })));
    vel.onpointerdown = velDown; velBox = h('div'); box.append(h('div', { class: 'scoremain' }, wrap, h('div', { class: 'card' }, h('p', { class: 'dim' }, (D.INST[s.inst] || (A.fontOf(s.inst) ? `From the SoundFont ${A.fontOf(s.inst).from}` : 'This instrument is missing')) + '.'), h('div', { class: 'ctls' }, ...D.SCORE.map(q => ctl(q, s, () => changed()))), A.prefs.others && behind(r).length ? h('div', { class: 'shades', id: 'shades' }, ...behind(r).map(o => h('span', { style: `--c:${o.col}` }, o.name))) : null, h('h3', { class: 'sub' }, 'Picked notes'), velBox, h('div', { class: 'row wrap', id: 'noteTools' }, btn('Pick all', () => edit('a'), 'Ctrl+A', 'mini'), btn('Copy', () => edit('c'), 'Ctrl+C', 'mini'), btn('Paste', () => edit('v'), 'Ctrl+V. Lands in the bar after what you copied, or in the bar you click above the notes', 'mini')), h('p', { class: 'dim small' }, 'Click to add a note and drag to lengthen it. Drag a note to move it, or its right end to resize. Shift and drag picks several. Double-click or Delete removes.'), h('h3', { class: 'sub' }, 'MIDI files'), h('div', { class: 'row wrap', id: 'midiFiles' }, btn('Open', pickMidi, 'Bring in music from other software', 'mini'), btn('Save this part', () => saveMidi([r]), 'Notes only, to use in other music software', 'mini'), A.film.reels.some(q => q !== r && q.kind === 'score' && !q.loose) ? btn('Save every part', () => saveMidi(A.film.reels.filter(q => q.kind === 'score' && !q.loose)), 'All the scores on the timeline in one file', 'mini') : null))));
    keys.onpointerdown = e => { const p = rows(s)[rows(s).length - 1 - Math.floor(e.offsetY / rowH(s))]; if (p) hear(p); }; roll.onpointerdown = rollTouch; roll.addEventListener('touchstart', e => { const b = roll.getBoundingClientRect(), t = e.touches[0]; if (e.touches.length === 1 && noteAt({ offsetX: t.clientX - b.left, offsetY: t.clientY - b.top }).n) e.preventDefault(); }, { passive: false }); roll.ondblclick = e => { const n = noteAt(e).n; if (n) { s.notes.splice(s.notes.indexOf(n), 1); picked.delete(n); changed(); } };
    roll.onpointermove = e => { if (e.buttons) return; const q = noteAt(e); roll.style.cursor = q.n ? (q.edge ? 'ew-resize' : 'grab') : 'crosshair'; };
    if (was === sid && top >= 0) { wrap.scrollTop = top; wrap.scrollLeft = left; } else { const mid = s.notes.length ? s.notes.reduce((a, n) => a + n.p, 0) / s.notes.length : 60; wrap.scrollTop = s.inst === 'Drum kit' ? 0 : (HIGH - mid) * 14 - 190; } box.dataset.sid = sid; drawKeys(); drawRuler(); drawRoll(); partUI(); warm();
  }
  function drawKeys() { const s = scoreR().score, g = keys.getContext('2d'), R = rows(s), rh = rowH(s); g.font = '11px Nunito, sans-serif'; R.forEach((p, i) => { const y = (R.length - 1 - i) * rh, kit = s.inst === 'Drum kit', blk = !kit && [1, 3, 6, 8, 10].includes(p % 12); g.fillStyle = kit ? C.i(.1) : blk ? C.well : C.i(.78); g.fillRect(0, y, 58, rh - 1); g.fillStyle = kit ? C.ink : C.well; if (kit) g.fillText(D.DRUMS[p], 4, y + 19, 52); else if (p % 12 === 0) g.fillText('C' + (p / 12 - 1), 34, y + 11); }); }
  let marq = null;
  function drawRoll() {
    const r = scoreR(); if (!r || !roll) return; const s = r.score, g = roll.getContext('2d'), W = roll.width, H = roll.height, k = W / parseFloat(roll.style.width), R = rows(s), rh = rowH(s), kit = s.inst === 'Drum kit', px = ppb * k; g.clearRect(0, 0, W, H);
    R.forEach((p, i) => { const y = (R.length - 1 - i) * rh; g.fillStyle = kit ? (i % 2 ? C.i(.05) : C.i(.09)) : !inKey(s, p) ? C.i(.03) : p % 12 === s.root ? C.i(.17) : C.i(.09); g.fillRect(0, y, W, rh - 1); });
    const gd = gridOf(s), total = s.bars * s.beats; for (let b = 0; b <= total + 1e-6; b += gd) { const bar = Math.abs(b / s.beats - Math.round(b / s.beats)) < 1e-6, bt = Math.abs(b - Math.round(b)) < 1e-6; if (!bar && gd * ppb < 6) continue; g.fillStyle = bar ? C.i(.32) : bt ? C.i(.13) : C.i(.05); g.fillRect(Math.round(b * px), 0, 1, H); }
    if (A.prefs.others) for (const o of behind(r)) { g.fillStyle = o.col; g.globalAlpha = 0.38; for (const n of o.notes) { const i = R.indexOf(n.p); if (i < 0 || n.e < 0) continue; g.beginPath(); g.roundRect(n.t * px, (R.length - 1 - i) * rh + 3, Math.max(3, (n.e - n.t) * px - 1), rh - 7, 3); g.fill(); } g.globalAlpha = 1; }
    for (const n of s.notes) { const i = R.indexOf(n.p); if (i < 0) continue; const y = (R.length - 1 - i) * rh, x = n.t * px, w = Math.max(3, n.d * px - 1); g.fillStyle = picked.has(n) ? '#fff' : C.p(0.35 + 0.5 * n.v); g.beginPath(); g.roundRect(x, y + 1, w, rh - 3, Math.min(5, w / 2)); g.fill(); }
    if (vel) { const q = vel.getContext('2d'), some = s.notes.some(n => picked.has(n)); q.clearRect(0, 0, W, 60); q.fillStyle = C.i(.07); q.fillRect(0, 0, W, 60); for (const n of [...s.notes].sort((a, b) => b.v - a.v)) { const y = 56 - 52 * n.v, x = n.t * px, on = picked.has(n); q.fillStyle = on ? '#fff' : C.p(some ? 0.35 : 0.8); q.fillRect(x, y, 3, 60 - y); q.beginPath(); q.arc(x + 1.5, y, 3.5, 0, 7); q.fill(); } }
    if (marq) { g.strokeStyle = C.pencil; g.strokeRect(...marq); }
    if (velBox) { velBox.textContent = ''; const P = [...picked].filter(n => s.notes.includes(n)); if (P.length) { const o = { v: P.reduce((a, n) => a + n.v, 0) / P.length }; velBox.append(ctl({ k: 'v', label: 'Loudness', min: 0.05, max: 1, def: 0.7 }, o, () => { P.forEach(n => { n.v = o.v; }); const keep = velBox; velBox = null; changed(); velBox = keep; })); } else velBox.append(h('p', { class: 'dim' }, 'None. Click a note to pick it.')); }
  }
  function noteAt(e) { const s = scoreR().score, R = rows(s), b = e.offsetX / ppb, p = R[R.length - 1 - Math.floor(e.offsetY / rowH(s))], n = [...s.notes].reverse().find(q => q.p === p && b >= q.t && b < q.t + Math.max(q.d, 4 / ppb)); return { n, p, b, edge: n && (n.t + n.d - b) * ppb < Math.min(8, n.d * ppb / 3) }; }
  // a finger scrolls the page of notes, so an empty spot only gets a note once the finger lifts without having moved
  function rollTouch(e) {
    if (e.pointerType !== 'touch' || noteAt(e).n) return rollDown(e); const x = e.clientX, y = e.clientY, q = { offsetX: e.offsetX, offsetY: e.offsetY, clientX: x, clientY: y, button: 0 }, end = ev => { roll.removeEventListener('pointerup', end); roll.removeEventListener('pointercancel', end); if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x, ev.clientY - y) < 10) { rollDown(q); window.dispatchEvent(new PointerEvent('pointerup')); } }; roll.addEventListener('pointerup', end); roll.addEventListener('pointercancel', end);
  }
  function rollDown(e) {
    if (e.button) return; const s = scoreR().score, R = rows(s), rh = rowH(s), q = noteAt(e), gd = gridOf(s), total = s.bars * s.beats, x0 = e.clientX, y0 = e.clientY; let n = q.n, mode = q.edge ? 'size' : 'move', fresh = false;
    if (e.shiftKey && !n) { const o = [e.offsetX, e.offsetY], k = roll.width / parseFloat(roll.style.width), mv = ev => { const b = roll.getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top; marq = [Math.min(o[0], x) * k, Math.min(o[1], y), Math.abs(x - o[0]) * k, Math.abs(y - o[1])]; picked = new Set(s.notes.filter(m => { const yy = (R.length - 1 - R.indexOf(m.p)) * rh; return m.t * ppb < Math.max(o[0], x) && (m.t + m.d) * ppb > Math.min(o[0], x) && yy < Math.max(o[1], y) && yy + rh > Math.min(o[1], y); })); drawRoll(); }; return drag(mv, () => { marq = null; drawRoll(); }); }
    if (n && e.shiftKey) { picked.has(n) ? picked.delete(n) : picked.add(n); return drawRoll(); }
    if (!n) { n = { t: Math.max(0, Math.floor(q.b / gd + 1e-6) * gd), d: gd, p: fit(s, q.p), v: 0.7 }; if (n.t >= total) return; const C = chordAt(s, n.p); s.notes.push(n); picked = new Set([n]); mode = 'size'; fresh = true;
      if (C.length > 1) { n.v = 0.6; for (const p of C.slice(1)) if (!s.notes.some(m => m.p === p && Math.abs(m.t - n.t) < 0.01)) { const m = Object.assign({}, n, { p }); s.notes.push(m); picked.add(m); } status(chordName(s, C)); hear(C); } } else if (!picked.has(n)) picked = new Set([n]);
    if (!fresh || picked.size === 1) hear(n.p); const P = [...picked].map(m => ({ m, t: m.t, d: m.d, i: R.indexOf(m.p) })), t0 = n.t; let moved = fresh, lp = n.p; drawRoll();
    drag(ev => {
      const dx = (ev.clientX - x0) / ppb, snap = v => ev.altKey ? v : Math.round(v / gd) * gd; if (!fresh && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 4 && !moved) return; moved = true;
      if (mode === 'size') { const base = P.find(o => o.m === n), end = fresh ? Math.max(gd, snap(q.b - n.t + dx + gd / 2)) : Math.max(gd / 4, snap(base.t + base.d + dx) - base.t); for (const o of P) o.m.d = Math.max(0.05, Math.min(total - o.t, o.d + end - base.d)); }
      else { const dt = Math.max(-Math.min(...P.map(o => o.t)), snap(t0 + dx) - t0), di = Math.round((y0 - ev.clientY) / rh); for (const o of P) { o.m.t = Math.min(total - 0.05, o.t + dt); o.m.p = fit(s, R[Math.max(0, Math.min(R.length - 1, o.i + di))]); } if (n.p !== lp) { lp = n.p; hear(lp); } }
      drawRoll();
    }, () => { if (moved) changed(); });
  }
  // drawing across the strip under the notes sets how hard they are played
  function velDown(e) {
    if (e.button) return; const s = scoreR().score, some = s.notes.some(n => picked.has(n)), box = () => vel.getBoundingClientRect(); let px = e.clientX - box().left, pv = null, hit = false;
    const at = ev => { const b = box(), x = ev.clientX - b.left, v = Math.max(0.05, Math.min(1, (56 - (ev.clientY - b.top)) / 52)), a = Math.min(px, x) - 5, z = Math.max(px, x) + 3; for (const n of s.notes) { const nx = n.t * ppb; if (nx < a || nx > z || some && !picked.has(n)) continue; const u = pv == null || x === px ? 1 : Math.max(0, Math.min(1, (nx - px) / (x - px))); n.v = pv == null ? v : pv + (v - pv) * u; hit = true; } px = x; pv = v; drawRoll(); };
    at(e); drag(at, () => { if (hit) changed(); });
  }
  function drag(mv, up) { const u = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', u); up(); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', u); }
  // the composer's old tricks, and a few of the mathematician's
  const tidy = (s, N, u) => { const g = gridOf(s); return N.map(n => Object.assign({}, n, { t: Math.max(0, n.t + (Math.round(n.t / g) * g - n.t) * u) })); };
  const TRANSFORM = {
    'Tidy the timing': (s, N) => tidy(s, N, 1), 'Tidy it halfway': (s, N) => tidy(s, N, 0.5),
    // swing holds the first half of each beat for two thirds of it (or of each half beat, on a grid of sixteenths)
    'Swing it': (s, N) => { const u = gridOf(s) <= 0.25 + 1e-6 ? 0.5 : 1, w = t => { const b = Math.floor(t / u + 1e-6), x = t / u - b; return u * (b + (x < 0.5 ? x * 4 / 3 : 2 / 3 + (x - 0.5) * 2 / 3)); }; return N.map(n => { const t = w(n.t); return Object.assign({}, n, { t, d: Math.max(0.05, w(n.t + n.d) - t) }); }); },
    'Loosen it': (s, N) => { const z = () => Math.random() + Math.random() - 1; return N.map(n => Object.assign({}, n, { t: Math.max(0, n.t + z() * 0.022 * s.bpm / 60), v: Math.max(0.05, Math.min(1, n.v * (1 + z() * 0.22))) })); },
    'Repeat to the end': (s, N, a, b) => { const o = [...N], T = s.bars * s.beats, L = Math.max(gridOf(s), Math.ceil((b - a) / s.beats - 1e-6) * s.beats); for (let t = L; a + t < T; t += L) for (const n of N) if (n.t + t < T) o.push(Object.assign({}, n, { t: n.t + t })); return o; },
    'Play it backwards': (s, N, a, b) => N.map(n => Object.assign({}, n, { t: a + b - n.t - n.d })), 'Turn it upside down': (s, N) => { const c = N[0].p; return N.map(n => Object.assign({}, n, { p: fit(s, 2 * c - n.p) })); },
    'Twice as slow': (s, N, a) => N.map(n => Object.assign({}, n, { t: a + (n.t - a) * 2, d: n.d * 2 })), 'Twice as fast': (s, N, a) => N.map(n => Object.assign({}, n, { t: a + (n.t - a) / 2, d: n.d / 2 })),
    'Answer as a canon': (s, N) => [...N, ...N.map(n => Object.assign({}, n, { t: n.t + s.beats, p: step(s, n.p, 4), v: n.v * 0.75 }))], 'Harmonize in the key': (s, N) => N.flatMap(n => [n, Object.assign({}, n, { p: step(s, n.p, 2), v: n.v * 0.8 }), Object.assign({}, n, { p: step(s, n.p, 4), v: n.v * 0.8 })]),
    'Up an octave': (s, N) => N.map(n => Object.assign({}, n, { p: n.p + 12 })), 'Down an octave': (s, N) => N.map(n => Object.assign({}, n, { p: n.p - 12 })),
    'New: chaotic melody': s => { const o = []; let x = 0.2 + Math.random() * 0.6; const gd = gridOf(s), T = s.bars * s.beats; for (let t = 0; t < T - 1e-6; t += gd) { x = 3.86 * x * (1 - x); if (x > 0.18) o.push({ t, d: gd * 0.95, p: step(s, 60 + (s.root % 12) - 12, Math.round(x * 13)), v: 0.4 + 0.5 * x }); } return o; },
    'New: drunk walk': s => { const o = [], gd = gridOf(s), T = s.bars * s.beats; let k = 0; for (let t = 0; t < T - 1e-6; t += gd) { k = Math.max(-6, Math.min(9, k + [-2, -1, -1, 0, 1, 1, 2][(Math.random() * 7) | 0])); o.push({ t, d: gd * 0.95, p: step(s, 48 + (s.root % 12), k), v: 0.5 + Math.random() * 0.3 }); } return o; },
    'New: Euclidean rhythm': s => { const o = [], n = 16, st = s.beats / n, H = [3, 5, 7][(Math.random() * 3) | 0], kit = s.inst === 'Drum kit'; for (let b = 0; b < s.bars; b++) for (let i = 0; i < n; i++) { const t = b * s.beats + i * st; if ((i * H) % n < H) o.push({ t, d: st, p: kit ? 36 : step(s, 36 + s.root % 12, 0), v: i ? 0.65 : 0.9 }); if (kit && (i * 11) % n < 11) o.push({ t, d: st, p: 42, v: 0.35 }); if (kit && i === 8) o.push({ t, d: st, p: 38, v: 0.75 }); } return o; }
  };
  function transform(k) {
    const s = scoreR().score, P = s.notes.filter(n => picked.has(n)), N = (P.length ? P : s.notes).slice().sort((a, b) => a.t - b.t), T = s.bars * s.beats, R = rows(s), isNew = /^New/.test(k); if (!N.length && !isNew) { buildScore(); return status('Write a few notes first.'); }
    let o = TRANSFORM[k](s, N, N.length ? N[0].t : 0, N.length ? Math.max(...N.map(n => n.t + n.d)) : 0); if (s.inst === 'Drum kit') o = o.map(n => Object.assign(n, { p: R.includes(n.p) ? n.p : R[n.p % 8] }));
    const rest = isNew ? s.notes : s.notes.filter(n => !N.includes(n)); o = o.filter(n => n.t < T - 1e-6 && n.p >= R[0] && n.p <= R[R.length - 1]); o.forEach(n => { n.d = Math.min(n.d, T - n.t); }); s.notes = [...rest, ...o]; picked = new Set(o); changed(true); status(k.replace('New: ', 'Added a ') + '. Ctrl+Z undoes it.');
  }
  // notes on the clipboard keep their distance from the bar line; each paste lands after the last, or in the bar clicked above the notes
  let clip = null;
  function edit(k) {
    const r = scoreR(); if (!r || take) return false; const s = r.score, P = s.notes.filter(n => picked.has(n)), say = n => `${n} ${n === 1 ? 'note' : 'notes'}`;
    if (k === 'a') { picked = new Set(s.notes); drawRoll(); status(s.notes.length ? say(s.notes.length) + ' picked' : 'There are no notes yet.'); return true; }
    if (k === 'c' || k === 'x') {
      if (!P.length) { status('Pick some notes first.'); return true; } const a = Math.floor(Math.min(...P.map(n => n.t)) / s.beats + 1e-6), b = Math.ceil(Math.max(...P.map(n => n.t + n.d)) / s.beats - 0.02);
      clip = { bars: Math.max(1, b - a), beats: s.beats, kit: s.inst === 'Drum kit', at: (k === 'x' ? a : a + Math.max(1, b - a)) + 1, id: r.id, notes: P.map(n => ({ t: n.t - a * s.beats, d: n.d, p: n.p, v: n.v })) };
      if (k === 'x') { s.notes = s.notes.filter(n => !picked.has(n)); picked.clear(); changed(); } status(`${say(P.length)} ${k === 'x' ? 'cut' : 'copied'}. Ctrl+V pastes them in bar ${clip.at}, or click a bar above the notes first.`); return true;
    }
    if (k !== 'v') return false; if (!clip) { status('Copy some notes first.'); return true; }
    if (clip.id !== r.id) { clip.at = midi.from; clip.id = r.id; } const t0 = (clip.at - 1) * s.beats, T = s.bars * s.beats, R = rows(s);
    if (clip.kit !== (s.inst === 'Drum kit')) { status('Drum notes and other notes cannot be swapped.'); return true; } if (t0 >= T) { status('There are no bars left to paste into. Add some at the top.'); return true; }
    const o = clip.notes.map(n => Object.assign({}, n, { t: t0 + n.t })).filter(n => n.t < T - 1e-6 && R.includes(n.p)); o.forEach(n => { n.d = Math.min(n.d, T - n.t); }); s.notes.push(...o); picked = new Set(o); status(`${say(o.length)} pasted in bar ${clip.at}`); clip.at += clip.bars; changed(); return true;
  }
  const MF = PHANTASCOPE_MIDI, mf = h('input', { type: 'file', accept: '.mid,.midi,audio/midi' }); const pickMidi = () => mf.click(); mf.onchange = () => { if (mf.files[0]) openMidi(mf.files[0]); mf.value = ''; };
  async function openMidi(file) {
    if (A.exporting) return; let m; try { m = MF.read(await file.arrayBuffer()); if (!m.parts.length) throw Error('There are no notes in that MIDI file.'); } catch (e) { return status(e.message || 'That MIDI file could not be read.'); }
    A.storeCurrent(); const f = A.film, base = A.onFilm().length ? A.pos : 0, many = m.parts.length > 1, title = file.name.replace(/\.midi?$/i, ''), made = []; let lost = 0;
    const key = m.key || keyOf(m.parts.filter(p => !p.drum).flatMap(p => p.notes));
    for (const p of m.parts) {
      const inst = p.drum ? 'Drum kit' : MF.stand(p.program), B = 64 * m.beats, N = []; for (const n of p.notes) { let q = n.p; if (p.drum) q = GM[q] || (D.DRUMS[q] ? q : 0); else { while (q < LOW) q += 12; while (q > HIGH) q -= 12; } if (!q) { lost++; continue; } N.push({ t: n.t, d: n.d, p: q, v: Math.max(0.08, Math.pow(n.v, 0.8)) }); } if (!N.length) continue;
      let k = made.length ? -1 : f.tracks.findIndex((t, i) => t.role === 'Music' && !f.reels.some(r => !r.loose && r.track === i)); if (k < 0) { if (f.tracks.length < 32) { f.tracks.push(MX.track((p.name || inst).slice(0, 24), 'Music')); k = f.tracks.length - 1; } else k = 31; }
      for (let c = 0; c * B < Math.max(...N.map(n => n.t + 1e-6)); c++) {   // a score holds 64 bars, so longer music goes on in the next one
        const notes = N.filter(n => n.t >= c * B && n.t < (c + 1) * B).map(n => Object.assign(n, { t: n.t - c * B, d: Math.min(n.d, (c + 1) * B - n.t) })); if (!notes.length) continue; const bars = Math.max(1, Math.min(64, Math.ceil(Math.max(...notes.map(n => n.t + n.d)) / m.beats - 0.02))); notes.forEach(n => { n.d = Math.min(n.d, bars * m.beats - n.t); });
        const s = Object.assign({ bpm: m.bpm, bars, beats: m.beats, inst, root: key.root, scale: key.scale, seed: (Math.random() * 1e9) | 0, notes }, A.defs(D.SCORE)), r = A.region({ kind: 'score', name: (p.name || (many ? inst : title)) + (c ? ` (${c + 1})` : ''), score: s, made: 2, stale: true, track: k }); r.b = A.plain(base + c * B * 60 / m.bpm, len(s)); f.reels.push(r); made.push(r);
      }
    }
    if (!made.length) return status('There are no notes in that MIDI file that can be played here.');
    A.sel = new Set([made[0].id]); f.trk = made[0].track; sid = made[0].id; picked.clear(); A.save(); renderStale(); A.setRoom(many ? 'arrange' : 'score');
    status(`${title} is open: ${m.parts.length} ${many ? 'parts' : 'part'}.` + (m.tempos > 1 ? ' It changes tempo along the way; this keeps the first tempo.' : '') + (lost ? ` ${lost} drum hits have no match here and were left out.` : ''));
  }
  function saveMidi(L) {
    const s0 = L[0].score, one = L.length === 1, t0 = one ? L[0].b.patch.filmStart : 0;
    const parts = L.map(r => { const s = r.score, a = (r.b.patch.filmStart - t0) * s0.bpm / 60, k = s0.bpm / s.bpm; return { name: r.name, drum: s.inst === 'Drum kit', program: MF.PROGRAM[s.inst] ?? (A.fontOf(s.inst) || {}).program ?? 0, notes: s.notes.map(n => ({ t: a + n.t * k, d: n.d * k, p: n.p, v: Math.pow(n.v, 1.25) })) }; });
    A.saveAs(() => new Blob([MF.write({ bpm: s0.bpm, beats: s0.beats, parts })], { type: 'audio/midi' }), (one ? L[0].name : 'All parts').replace(/[^\p{L}\p{N} ,_-]+/gu, '').trim() || 'score', 'mid');
  }
  function space() { if (take) endTake(); else if (part) stopPart(); else playPart(); }

  // ---------- MIDI keyboard: play an instrument live, and keep what was played as notes ----------
  const midi = { on: false, access: null, bar: null, down: new Map(), pedal: false, under: new Set(), voices: new Map(), snap: true, click: true, keep: true, from: 1, why: '', oct: 4, keys: new Map() }, GM = { 35: 36, 37: 38, 39: 40, 41: 43, 45: 43, 44: 42, 47: 48, 50: 48, 51: 49, 52: 49, 55: 49, 57: 49 };
  let take = null;
  const takeBeat = () => (A.wake().currentTime - take.t0) * take.s.bpm / 60;
  const inputs = () => midi.access ? [...midi.access.inputs.values()].filter(i => i.state !== 'disconnected') : [];
  function midiBar() {
    const b = midi.bar, n = inputs().map(i => i.name || 'A keyboard'); if (!b) return; b.textContent = '';
    const tick = (k, text, tip) => { const e = h('input', { type: 'checkbox' }); e.checked = midi[k]; e.onchange = () => { midi[k] = e.checked; }; return h('label', { class: 'check', title: tip }, e, ' ' + text); };
    b.append(take ? btn('Stop recording', endTake, 'Space also stops it', 'on') : btn('Record my notes', () => startTake(), 'One bar is counted in, then you play along', 'primary'), take ? null : btn('Record guitar or voice', () => startTake(true), 'Records whatever is plugged in, or the microphone, while the score plays. Wear headphones'), take ? null : btn('Set up input', A.setupInput, 'Choose what to record from, check its level, and correct takes that land early or late'), h('label', {}, 'From bar ', (() => { const e = h('input', { type: 'number', min: 1, max: scoreR() ? scoreR().score.bars : 1, value: midi.from, id: 'fromBar', style: 'width:50px' }); e.onchange = () => { e.blur(); goBar(Math.round(+e.value) || 1); }; return e; })()), tick('keep', 'Keep old notes', 'Turn this off to replace what is there. The old notes go quiet while you record, and only the stretch you play over is replaced'), tick('snap', 'Tidy timing', 'Moves each recorded note to the nearest line of the grid'), tick('click', 'Click', 'Ticks on every beat while you record'),
      h('span', { class: 'dim', id: 'midiState' }, n.length ? n.join(', ') + (n.length > 1 ? ' are' : ' is') + ' connected.' : midi.why || 'A MIDI keyboard will appear here when you plug one in.'),
      h('p', { class: 'dim', style: 'flex-basis:100%;margin:2px 0 0' }, scoreR() && scoreR().score.inst === 'Drum kit' ? 'On your computer keys: A S D F G H J K are the eight drums.' : `On your computer keys: A S D F G H J K L are the white notes, W E T Y U O P the black ones. Z and X change octave. A is C${midi.oct} now.`));
  }
  async function midiToggle() {
    if (midi.on) { midi.on = false; if (take) endTake(); allOff(); for (const i of inputs()) i.onmidimessage = null; return buildScore(); }
    midi.on = true; midi.why = ''; buildScore();
    if (!navigator.requestMIDIAccess) midi.why = 'This browser cannot listen to MIDI keyboards. Chrome, Edge, and Firefox can.';
    else if (!midi.access) try { midi.access = await navigator.requestMIDIAccess(); midi.access.onstatechange = listen; } catch (e) { midi.why = 'MIDI keyboards are blocked in this browser. To use one, allow it beside the address bar, then press Play live twice.'; }
    listen(); ready().catch(e => status('The instrument could not be loaded: ' + e.message));
  }
  function listen() { if (!midi.on) return; for (const i of inputs()) i.onmidimessage = heard; midiBar(); }
  // one short buffer per recorded note, with its loop already smoothed so it can be held for as long as the key is down
  const banks = new Map();
  function ready() {
    const s = scoreR() && scoreR().score; if (!s) return Promise.resolve(null); const I = s.inst, K = (A.fontOf(I) || {}).key || I; if (banks.has(K)) return banks.get(K);
    const p = (async () => {
      const ac = A.wake(), b = await A.instrument(I), font = !!A.fontOf(I);
      const buf = (chans, at, n, la, lb) => { const o = ac.createBuffer(2, n, SR); chans.forEach((c, k) => { const d = o.getChannelData(k); d.set(c.subarray(at, at + n)); if (lb) { const X = font ? 0 : Math.min(5000, la); for (let i = 0; i < X; i++) { const u = i / X; d[lb - X + i] = c[at + lb - X + i] * Math.sqrt(1 - u) + c[at + la - X + i] * Math.sqrt(u); } } }); return o; };
      if (b) return b.map.map(([p, ct, at, n, la, lb, lo, hi, gain, att, hold, dec, sus, scale]) => ({ p: p + ct / 100, key: p, buf: buf(b.chans[1] ? b.chans : [b.chans[0], b.chans[0]], at, n, la, lb), la: la / SR, lb: lb / SR, font: font && { root: p, ct, scale, lo, hi, gain, att, hold, dec, sus } }));
      const ps = [28, 34, 40, 46, 52, 58, 64, 70, 76, 82]; return Promise.all(ps.map(async p => { const o = await A.ask({ job: 'score', score: Object.assign({}, A.defs(D.SCORE), { inst: I, tone: s.tone, bars: 1, beats: 5, bpm: 60, loose: 0, width: 0, attack: 0.05, release: 0.1, seed: 3, notes: [{ t: 0, d: 5, p, v: 0.8 }] }) }); return { p, key: p, buf: buf([o.L, o.R], 0, Math.min(o.L.length, 5 * SR), 0, 0), la: 0, lb: 0, made: true }; }));
    })();
    banks.set(K, p); p.catch(() => banks.delete(K)); return p;
  }
  let zones = null, zoneInst = '';
  function sound(p, v) {
    const s = scoreR().score; const zk = (A.fontOf(s.inst) || {}).key || s.inst; if (zoneInst !== zk) { zones = null; const I = s.inst; ready().then(z => { if (scoreR() && scoreR().score.inst === I) { zones = z; zoneInst = zk; } }); return; } if (!zones) return;
    const kit = s.inst === 'Drum kit', z = kit ? zones.find(q => q.key === p) : zones.find(q => q.font && p >= q.font.lo && p <= q.font.hi) || zones.reduce((a, q) => Math.abs(q.p - p) < Math.abs(a.p - p) ? q : a); if (!z) return; quiet(p, 0.03);
    const ac = A.wake(), n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = z.buf; n.playbackRate.value = kit ? 1 : Math.pow(2, (z.font ? (p - z.font.root) * z.font.scale - z.font.ct / 100 : p - z.p) / 12); if (z.lb) { n.loop = true; n.loopStart = z.la; n.loopEnd = z.lb; }
    f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = Math.min(18000, 900 * Math.pow(2, s.tone * 4.2 + v * 2.6)); const r = scoreR(), lvl = withBand(r) ? Math.pow(10, (A.film.tracks[r.track].gain + r.gain) / 20) : 0.8, G = lvl * (z.made ? 1.3 * Math.pow(v, 1.25) : kit ? 0.75 * v : 1.9 * Math.pow(v, 1.25) * (s.inst === 'Glass' ? 2 : 1)), slow = z.lb ? Math.min(0.25, 0.01 + s.attack * s.attack * 0.6) : 0.002; g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(G * (z.font ? z.font.gain : 1), ac.currentTime + slow); if (z.font && z.font.sus) { const F = z.font, d = ac.currentTime + slow + F.att + F.hold; g.gain.setValueAtTime(G * F.gain, d); g.gain.exponentialRampToValueAtTime(Math.max(1e-5, G * F.gain * Math.pow(10, -F.sus / 20)), d + Math.max(0.01, F.dec * F.sus / 100)); }
    n.connect(f); f.connect(g); g.connect(A.speaker()); n.start(0, z.lb && s.attack < 0.5 ? 0.06 : 0); midi.voices.set(p, { n, g, kit });
  }
  function quiet(p, t) { const v = midi.voices.get(p); if (!v) return; midi.voices.delete(p); if (v.kit && t > 0.03) return; const ac = A.wake(); v.g.gain.cancelScheduledValues(ac.currentTime); v.g.gain.setTargetAtTime(0, ac.currentTime, t / 3); v.n.stop(ac.currentTime + t * 2.5); }
  function allOff() { for (const p of [...midi.voices.keys()]) quiet(p, 0.1); midi.down.clear(); midi.under.clear(); midi.pedal = false; }
  function lift(p, at) { const s = scoreR() && scoreR().score; quiet(p, s ? Math.max(0.06, Math.min(2, s.release)) : 0.2); const n = midi.down.get(p); midi.down.delete(p); if (n && take) { n.d = Math.max(0.05, at - n.t0); drawRoll(); } }
  function heard(e) {
    const r = scoreR(); if (!midi.on || A.room !== 'score' || !r) return; const [st, a, b] = e.data, cmd = st & 0xf0, ac = A.wake(), late = Math.max(0, Math.min(0.2, (performance.now() - e.timeStamp) / 1000 || 0)), s = r.score, kit = s.inst === 'Drum kit', p = kit ? GM[a] || a : a;
    const at = take ? (ac.currentTime - late - (ac.outputLatency || 0) + A.lag('keys') - take.t0) * s.bpm / 60 : 0;
    if (cmd === 0x90 && b) {
      const v = Math.max(0.08, Math.pow(b / 127, 0.8)); sound(p, v); midi.under.delete(p); const st = $('#midiState'); if (st) st.textContent = kit ? D.DRUMS[p] || 'No drum on that key' : ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'][p % 12] + (Math.floor(p / 12) - 1);
      if (take && at > take.from - 0.3 && at < take.end && rows(s).includes(p)) { const n = { t: Math.max(take.from, at), t0: at, d: 0.1, p, v }; take.notes.push(n); s.notes.push(n); midi.down.set(p, n); drawRoll(); }
    } else if (cmd === 0x80 || cmd === 0x90) { if (midi.pedal) midi.under.add(p); else lift(p, at); } else if (cmd === 0xb0 && a === 64) { midi.pedal = b >= 64; if (!midi.pedal) { for (const q of midi.under) lift(q, at); midi.under.clear(); } } else if (cmd === 0xb0 && (a === 120 || a === 123)) allOff();
  }
  // the computer's own keys, laid out like a piano: the middle row is white, the row above is black
  const TYPE = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15 }, HIT = 'asdfghjk';
  const typed = e => {
    if (!midi.on || A.room !== 'score' || !scoreR() || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || /^(SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.tagName === 'INPUT' && !/^(range|checkbox)$/.test(e.target.type)) return; const k = e.key.toLowerCase(), kit = scoreR().score.inst === 'Drum kit';
    if (e.type === 'keyup') { if (!midi.keys.has(k)) return; heard({ data: [0x80, midi.keys.get(k), 0], timeStamp: e.timeStamp }); midi.keys.delete(k); return; }
    if (k === 'z' || k === 'x') { midi.oct = Math.max(1, Math.min(6, midi.oct + (k === 'x' ? 1 : -1))); midiBar(); } else if (kit ? HIT.includes(k) && k.length === 1 : k in TYPE) { if (!e.repeat && !midi.keys.has(k)) { const p = kit ? rows(scoreR().score)[HIT.indexOf(k)] : 12 * (midi.oct + 1) + TYPE[k]; midi.keys.set(k, p); heard({ data: [0x90, p, 88], timeStamp: e.timeStamp }); } } else return;
    e.preventDefault(); e.stopImmediatePropagation();
  };
  window.addEventListener('keydown', typed, true); window.addEventListener('keyup', e => { if (midi.keys.has(e.key.toLowerCase())) typed(e); }, true); window.addEventListener('blur', () => { midi.keys.clear(); if (midi.on && !take) allOff(); });
  async function startTake(sound) {
    const r = scoreR(); if (!r || take) return; let mic = null;
    if (sound === true) try { mic = await A.openMic(); } catch (e) { return status('Nothing to record from. Plug in an interface or a microphone, and allow this page to use it.'); } stopPart(); A.stopFilm(); if (r.stale || !audio.has(r.id)) await render(r); await ready(); const quietly = !midi.keep, mixed = withBand(r) ? await song(r, quietly) : null, own = !mixed && !quietly && r.score.notes.length ? await A.pull(audio.get(r.id)) : null, back = mixed || (own ? [{ L: own[0], R: own[1] }] : []); if (!midi.on || take || A.room !== 'score' || !scoreR() || scoreR().id !== r.id) { if (mic) mic.getTracks().forEach(t => t.stop()); return; }
    const s = r.score, ac = A.wake(), beat = 60 / s.bpm, end = s.bars * s.beats, from = Math.min(midi.from - 1, s.bars - 1) * s.beats, go = ac.currentTime + 0.15 + s.beats * beat, t0 = go - from * beat, g = ac.createGain(), nodes = [g]; g.connect(ac.destination); const me = take = { id: r.id, s, t0, from, end, quietly, notes: [], nodes };
    for (let b = from - s.beats; b < end; b++) { if (b >= from && !midi.click) break; tock(ac, g, t0 + b * beat, !(b % s.beats)); }
    if (mic) { const mr = A.recorder(mic), parts = []; me.mic = mic; me.mr = mr; mr.ondataavailable = e => parts.push(e.data); mr.onstart = () => { me.m0 = ac.currentTime - (ac.outputLatency || 0) + A.lag('mic'); }; mr.onstop = () => { mic.getTracks().forEach(t => t.stop()); keepTake(me, new Blob(parts, { type: mr.mimeType })); }; mr.start(); }
    for (const { L, R } of back) { const b = ac.createBuffer(2, L.length, SR), n = ac.createBufferSource(), v = ac.createGain(); b.getChannelData(0).set(L); b.getChannelData(1).set(R); v.gain.value = mixed ? 1 : 0.8; n.buffer = b; n.connect(v); v.connect(A.speaker()); nodes.push(v); { const late = Math.max(0, ac.currentTime - go); n.start(go + late, from * beat + late); } nodes.push(n); }
    midiBar(); partUI(); status('Counting in…'); (function tick() { if (take !== me) return; const b = takeBeat(); if (b >= end) return endTake(); if (b >= from && !me.said) { me.said = true; status('Recording. Space stops it.'); } drawHead(); A.dock(); A.scope(); requestAnimationFrame(tick); })();
  }
  // a recorded guitar or voice becomes a clip in the film, lined up with the score it was played to
  async function keepTake(k, blob) {
    try {
      const a = A.evenMic(await A.decode(blob, 3600)), r = A.film.reels.find(q => q.id === k.id); if (!r || k.m0 == null) throw 0; const early = k.t0 - k.m0, skip = Math.max(0, early + k.from * 60 / k.s.bpm); if (a.L.length / SR < skip + 0.2) return status('That was too short to keep.');
      if (r.loose) { r.loose = false; r.b.patch.filmStart = 0; } const at = r.b.patch.filmStart, n = A.film.reels.filter(q => /^Take \d/.test(q.name)).length + 1, c = place({ L: a.L, R: a.R }, 'Take ' + n, at - early, { track: r.track, cutL: skip, fi: 0.01, fo: 0.05 }), older = newTake(c);
      A.save(); A.buildFilm(); status(`${c.name} is recorded. It is on the timeline with the rest of the song. In Arrange, Turn into notes writes it down.` + (older ? ' The take before it is muted.' : ''));
    } catch (e) { status('Nothing was recorded.'); }
  }
  function endTake() {
    const k = take; if (!k) return; const at = takeBeat(); for (const [, n] of midi.down) n.d = Math.max(0.05, Math.min(at, k.end) - n.t0); midi.down.clear(); take = null; for (const n of k.nodes) try { n.disconnect(); if (n.stop) n.stop(); } catch (e) { }
    if (k.mr) { try { k.mr.stop(); } catch (e) { } if (!k.notes.length) { midiBar(); return partUI(); } }
    const s = k.s, gd = gridOf(s); for (const n of k.notes) { delete n.t0; if (midi.snap) { n.t = Math.round(n.t / gd) * gd; n.d = Math.max(gd * 0.95, Math.round(n.d / gd) * gd * 0.98); } n.t = Math.min(n.t, k.end - 0.05); n.d = Math.min(n.d, k.end - n.t); }
    if (k.quietly && k.notes.length) s.notes = s.notes.filter(n => k.notes.includes(n) || n.t < k.from - 1e-6 || n.t >= Math.min(at, k.end));
    picked = new Set(k.notes); midiBar(); partUI(); if (k.notes.length && scoreR() && scoreR().score === s) changed(); status(k.notes.length ? `${k.notes.length} ${k.notes.length === 1 ? 'note' : 'notes'} recorded and picked. Ctrl+Z undoes it.` : 'Nothing was played.');
  }

  // ================= Mix =================
  const QUICK = { 'Clear speech': { cut: 90, low: -2, mid: 3, midF: 2800, high: 1, thr: -26, ratio: 3, make: 5 }, 'Under speech': { duck: 9 }, 'Far away': { cut: 180, low: -4, mid: 0, midF: 1200, high: -9, send: -6 }, 'Heavy': { cut: 25, low: 7, mid: -3, midF: 400, high: 0, thr: -20, ratio: 4, make: 4 }, 'Flat again': null };
  const toDb = u => u <= 0 ? -60 : 12 - 72 * Math.pow(1 - u, 1.7), toU = d => 1 - Math.pow(Math.max(0, (12 - d) / 72), 1 / 1.7), meters = []; const mb = new Float32Array(1024);
  function fader(o, name, fn) { const e = h('input', { type: 'range', class: 'fader', min: 0, max: 1000, 'aria-label': name + ' level', title: 'Double-click for 0 dB' }), v = h('output', { class: 'fv' }), show = () => { v.textContent = o.gain <= -60 ? 'off' : db(o.gain) + ' dB'; }; e.value = toU(o.gain) * 1000; show(); e.oninput = () => { o.gain = Math.abs(toDb(e.value / 1000)) < 0.4 ? 0 : Math.max(-60, toDb(e.value / 1000)); show(); fn(); }; e.ondblclick = () => { o.gain = 0; e.value = toU(0) * 1000; show(); fn(); }; return [e, v]; }
  function rack(t, k, ch) {
    const F = t.fx, redo = () => { ch(); buildMix(); }, add = h('select', { class: 'addfx', 'aria-label': `Add an effect to ${t.name}` }, h('option', { value: '' }, '+ Effect'), ...Object.keys(MX.FX).map(f => h('option', { value: f }, MX.FX[f].name))); add.onchange = () => { if (F.length >= 8) return status('Eight effects on one track is the limit.'); F.push(MX.fx(add.value)); redo(); };
    return [...F.map((f, i) => {
      const E = MX.FX[f.type]; if (!E) return null; const mini = (txt, tip, fn, on) => h('button', { class: 'mini' + (on ? ' on' : ''), title: tip, 'aria-label': tip, onclick: fn }, txt);
      let text = null; if (E.text) { text = h('input', { type: 'text', class: 'formula', value: f.text, 'aria-label': 'Formula', spellcheck: 'false', title: 'Use x, + − * / ^, brackets, pi, e, and sin cos tan tanh atan abs sign sqrt exp log floor round min max' }); const pic = h('canvas', { width: 180, height: 60, class: 'curve' }), draw = () => { const fn = MX.formula(text.value), g = pic.getContext('2d'); g.fillStyle = C.well; g.fillRect(0, 0, 180, 60); g.fillStyle = C.i(.15); g.fillRect(0, 30, 180, 1); g.fillRect(90, 0, 1, 60); text.classList.toggle('bad', !fn); if (!fn) return false; g.strokeStyle = C.pencil; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 180; x += 2) g.lineTo(x, 30 - 28 * Math.max(-1, Math.min(1, fn(x / 90 - 1) || 0))); g.stroke(); return true; }; text.oninput = () => { if (draw()) { f.text = text.value; ch(); } else status('That is not a formula yet. Try sin(3*x) or x^3.'); }; draw(); text = h('div', {}, text, pic); }
      return h('div', { class: 'fx' + (f.on ? '' : ' off') }, h('div', { class: 'fxhead' }, h('strong', { title: E.tip }, E.name), i ? mini('↑', `Move ${E.name} earlier`, () => { F.splice(i - 1, 0, F.splice(i, 1)[0]); redo(); }) : null, mini(f.on ? 'On' : 'Off', f.on ? 'Switch this effect off' : 'Switch this effect on', () => { f.on = !f.on; redo(); }, f.on), mini('✕', `Remove ${E.name}`, () => { F.splice(i, 1); redo(); })), text, ...E.params.map(q => ctl(q, f, ch)));
    }), add];
  }
  // the cinema seen from above: screen at the top, audience in the middle
  function pad(t, rows, ch) {
    const puck = h('i'), el = h('div', { class: 'pad', title: 'Drag to place this track in the cinema. The screen is at the top. Double-click to put it back' }, h('span', {}, 'Screen'), puck), show = () => { puck.style.left = 50 + t.pan * 44 + '%'; puck.style.top = 32 + t.back * 54 + '%'; }; show(); const all = () => { show(); rows.forEach(r => r.refresh && r.refresh()); ch(); };
    el.onpointerdown = e => { el.setPointerCapture(e.pointerId); const mv = ev => { const b = el.getBoundingClientRect(), z = v => Math.abs(v) < 0.06 ? 0 : v; t.pan = z(Math.max(-1, Math.min(1, ((ev.clientX - b.left) / b.width - 0.5) / 0.44))); t.back = z(Math.max(0, Math.min(1, ((ev.clientY - b.top) / b.height - 0.32) / 0.54))); all(); }; mv(e); el.onpointermove = mv; el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; };
    el.ondblclick = () => { t.pan = t.back = 0; all(); }; rows.forEach(r => r.addEventListener('input', () => show())); return el;
  }
  function where(t, k, spec, ch) { const a = spec(MX.TRACK.place); if (A.film.mix.format !== '5.1') return a; const b = spec(MX.TRACK.surround); return [pad(t, [...a, ...b], ch), ...a, ...b]; }
  // the sections of a strip fold, all strips together so that they still line up
  const SHOW = () => A.prefs.strips || (A.prefs.strips = { tone: true });
  const fold = (id, name, mark, rows) => { const d = h('details', { class: 'sect', 'data-s': id }, h('summary', {}, name, mark), ...rows); d.open = !!SHOW()[id]; d.querySelector('summary').onclick = e => { if (e.target.closest('.dagger')) return; e.preventDefault(); const on = !d.open; SHOW()[id] = on; A.keepPrefs(); document.querySelectorAll(`#roomMix .sect[data-s=${id}]`).forEach(x => { x.open = on; }); }; return d; };
  function buildMix() {
    const box = $('#roomMix'), f = A.film, x = box.querySelector('.desk'), sl = x ? x.scrollLeft : 0; box.textContent = ''; meters.length = 0; const ch = () => A.mixChanged();
    const strips = f.tracks.map((t, k) => {
      const nm = h('input', { type: 'text', value: t.name, 'aria-label': 'Track name' }); nm.onchange = () => { t.name = nm.value.trim() || 'Track ' + (k + 1); A.save(); A.buildFilm(); };
      const role = h('select', { 'aria-label': 'Role', title: 'Dialogue drives ducking, and each role exports as its own stem' }, ...MX.ROLES.map(r => h('option', {}, r))); role.value = t.role; role.onchange = () => { t.role = role.value; ch(); A.buildFilm(); buildMix(); };
      const quick = h('select', { 'aria-label': 'Quick setting' }, h('option', { value: '' }, 'Quick…'), ...Object.keys(QUICK).map(q => h('option', {}, q))); quick.onchange = () => { const q = QUICK[quick.value]; if (q) Object.assign(t, q); else { const d = MX.track(t.name, t.role); for (const g of Object.values(MX.TRACK)) for (const s of g) t[s.k] = d[s.k]; } ch(); buildMix(); };
      const tg = (key, txt) => h('button', { class: 'mini' + (t[key] ? ' on' : ''), 'aria-pressed': !!t[key], onclick: () => { t[key] = !t[key]; ch(); A.buildFilm(); buildMix(); } }, txt), m = h('canvas', { width: 10, height: 150, class: 'meter' }); meters.push({ c: m, k, hold: [] });
      const [fd, fv] = fader(t, t.name, ch), used = f.reels.some(r => r.track === k && !r.loose), G = MX.TRACK, spec = l => l.filter(s => s.k !== 'duck' || t.role !== 'Dialogue').map(s => ctl(s, t, ch));
      return h('div', { class: 'mstrip', style: `--acc:${MX.RCOL[t.role]}` }, nm, h('div', { class: 'row' }, role, quick),
        h('div', { class: 'fbox' }, h('div', { class: 'fcol' }, tg('mute', 'Mute'), tg('solo', 'Solo'), fv, !used && f.tracks.length > 1 ? btn('Remove', () => { f.tracks.splice(k, 1); f.reels.forEach(r => { if (r.track > k) r.track--; }); f.trk = Math.min(f.trk, f.tracks.length - 1); ch(); A.buildFilm(); buildMix(); }, 'Remove this empty track', 'mini') : null), fd, m),
        fold('tone', 'Tone', k ? null : noteMark('eq'), spec(G.tone)), fold('even', 'Even out', k ? null : noteMark('comp'), spec(G.even)), fold('fx', 'Effects' + (t.fx.length ? ` (${t.fx.length})` : ''), k ? null : noteMark('fx'), rack(t, k, ch)), fold('place', 'Place and room', k ? null : f.mix.format === '5.1' ? h('span', {}, noteMark('duck'), noteMark('surround')) : noteMark('duck'), where(t, k, spec, ch)));
    });
    const mm = h('canvas', { width: f.mix.format === '5.1' ? 42 : 18, height: 150, class: 'meter' }); meters.push({ c: mm, k: -1, hold: [] }); const [fd, fv] = fader(f.mix, 'Whole mix', ch);
    box.append(h('div', { class: 'desk' }, ...strips), h('div', { class: 'mstrip master' }, head('Whole mix'), h('div', { class: 'form' }, h('label', {}, 'Speakers', choice({ stereo: 'Stereo', '5.1': '5.1 surround' }, f.mix.format, v => { f.mix.format = v; ch(); buildMix(); }, 'speakers')), f.mix.format === '5.1' ? h('label', {}, 'Listen on', choice(Object.assign({ head: 'Headphones', two: 'Two speakers' }, A.wide() ? { six: 'Surround speakers' } : {}), A.listen, v => { A.listen = v; }, 'listen')) : null), h('div', { class: 'fbox' }, h('div', { class: 'fcol' }, fv), fd, mm), h('h3', { class: 'sub' }, 'Groups'), ...MX.ROLES.map(r => { const c = ctl(Object.assign({}, MX.GAIN, { k: r, label: r }), f.mix.bus, ch); c.style.setProperty('--acc', MX.RCOL[r]); return c; }), h('h3', { class: 'sub' }, 'Shared room', noteMark('convolve')), ...[...MX.MIX, ...(f.mix.format === '5.1' ? [MX.WRAP] : [])].map(s => ctl(s, f.mix, () => { clearTimeout(irT); irT = setTimeout(ch, 120); })), h('p', { class: 'dim small' }, 'Raise Room on a track to send it here.')));
    box.querySelector('.desk').scrollLeft = sl; drawMeters(false);
  }
  const choice = (o, v, fn, id) => { const e = h('select', { id }, ...Object.keys(o).map(k => h('option', { value: k }, o[k]))); e.value = v; if (e.selectedIndex < 0) e.selectedIndex = 0; e.onchange = () => fn(e.value); return e; };
  let irT = 0;
  const peakOf = an => { an.getFloatTimeDomainData(mb); let p = 0; for (const v of mb) p = Math.max(p, Math.abs(v)); return 20 * Math.log10(p + 1e-6); };
  function drawMeters(on) {
    if (A.room !== 'mix') return; const g = A.gr;
    for (const m of meters) {
      const an = on && g ? m.k < 0 ? g.mans : g.strips[m.k] ? [g.strips[m.k].an] : [] : [], n = Math.max(1, an.length), c = m.c.getContext('2d'), W = m.c.width, H = m.c.height, y = d => H * Math.min(1, Math.max(0, -d / 60)); m.hold = m.hold.length === n ? m.hold : Array(n).fill(-90);
      c.fillStyle = C.well; c.fillRect(0, 0, W, H); for (let i = 0; i < n; i++) { const v = m.hold[i] = an[i] ? Math.max(peakOf(an[i]), m.hold[i] - 0.5) : -90, w = W / n; c.fillStyle = v > -1 ? C.hot : v > -9 ? C.pencil : C.live; c.fillRect(i * w + (n > 1 ? 0.5 : 0), y(v), w - (n > 1 ? 1 : 0), H); }
      c.fillStyle = C.i(.3); for (const d of [-6, -12, -20, -40]) c.fillRect(0, y(d), 3, 1);
    }
  }

  // ================= Deliver =================
  const TARGET = { 'Leave the loudness as mixed': [null, -1, 'Nothing is turned up or down, only peaks are caught. Use this for cinema, where the mix is judged by ear in a calibrated room.'], 'Web and video sites (−14 LUFS)': [-14, -1, 'About the level the large video and music sites play back at.'], 'Podcast (−16 LUFS)': [-16, -1, 'Loud enough for headphones outdoors.'], 'European TV, EBU R 128 (−23 LUFS)': [-23, -1, 'The broadcast standard in Europe, measured over the whole program.'], 'US TV, ATSC A/85 (−24 LKFS)': [-24, -2, 'The broadcast standard in the United States.'], 'Streaming film (−27 LUFS)': [-27, -2, 'Large streaming services ask for −27 measured on the dialogue alone. This measures the whole mix, so check their specification before you send it.'] };
  let job = null, report = null, outBox = null;
  function checks() {
    const f = A.film, o = [], on = A.onFilm(), solo = f.tracks.filter(t => t.solo).map(t => t.name), mute = f.tracks.filter((t, k) => t.mute && on.some(i => f.reels[i].track === k)).map(t => t.name); if (!on.length) o.push('There is nothing on the timeline yet.');
    if (solo.length) o.push(`Solo is on for ${solo.join(', ')}, so every other track will be left out.`); if (mute.length) o.push(`Muted tracks will be left out: ${mute.join(', ')}.`); const m = on.filter(i => f.reels[i].mute && !mates(f.reels[i]).some(q => !q.mute)).length; if (m) o.push(`${m} muted ${m === 1 ? 'block' : 'blocks'} will be left out.`);
    for (const i of on) { const r = f.reels[i]; if (r.kind === 'audio' && !A.aud(r)) o.push(`${r.name} has lost its sound. Import the file again.`); if (A.isLab(r)) for (const l of A.pOf(i).layers) if (D.ENGINES[l.type].sample && !l.mute && (!l.sname || !A.clipBlobs.has(l.sname))) o.push(`A ${D.ENGINES[l.type].name} layer in ${r.name} has no recording loaded and is silent.`); }
    return o;
  }
  function buildDeliver() {
    const box = $('#roomDeliver'), f = A.film; box.textContent = ''; f.out = Object.assign({ target: Object.keys(TARGET)[1], rate: 48000, stems: false, title: 'My mix' }, f.out); if (!TARGET[f.out.target]) f.out.target = Object.keys(TARGET)[0]; const O = f.out;
    const sel = h('select', { 'aria-label': 'Loudness', id: 'target' }, ...Object.keys(TARGET).map(k => h('option', {}, k))), why = h('p', { class: 'dim' }, TARGET[O.target][2]); sel.value = O.target; sel.onchange = () => { O.target = sel.value; why.textContent = TARGET[O.target][2]; A.save(); };
    const rate = h('select', { 'aria-label': 'Sample rate' }, h('option', { value: 48000 }, '48 kHz, for film and video'), h('option', { value: 44100 }, '44.1 kHz, for music')); rate.value = O.rate; rate.onchange = () => { O.rate = +rate.value; A.save(); };
    const six = f.mix.format === '5.1', kind = choice({ wav: 'WAV, full quality', flac: 'FLAC, the same quality in a smaller file', mp3: six ? 'MP3 for the stereo version, WAV for surround' : 'MP3, small enough to send' }, O.kind || 'wav', v => { O.kind = v; A.save(); buildDeliver(); }, 'outKind'), lp = f.loop && f.loop.b > f.loop.a ? f.loop : null, piece = choice(Object.assign({ all: 'All of it' }, lp ? { loop: `Only the Loop, ${A.clockAt(lp.a)} to ${A.clockAt(lp.b)}` } : {}), lp && O.piece === 'loop' ? 'loop' : 'all', v => { O.piece = v; A.save(); buildDeliver(); }, 'outPiece'), some = lp && O.piece === 'loop'; piece.title = 'Set a Loop above the timeline to export just that stretch';
    const st = h('input', { type: 'checkbox', id: 'wantStems' }); st.checked = O.stems; st.onchange = () => { O.stems = st.checked; A.save(); }; const ti = h('input', { type: 'text', value: O.title, 'aria-label': 'Title', id: 'filmTitle' }); ti.onchange = () => { O.title = ti.value.trim() || 'My mix'; A.save(); };
    const fo = h('input', { type: 'checkbox', id: 'wantFold' }); fo.checked = O.fold !== false; fo.onchange = () => { O.fold = fo.checked; A.save(); }; const [, end] = A.filmSpan(), bad = checks();
    const doIt = [h('div', { class: 'row' }, h('button', { id: 'exportFilm', class: 'primary', onclick: () => run(true) }, 'Export mix'), btn('Measure only', () => run(false), 'Work out how loud the mix is without writing a file'), job ? btn('Cancel', () => { job.stop = true; }) : null), h('p', { class: 'dim' }, `${A.tc(some ? lp.b - lp.a : end)} long, ${O.kind === 'mp3' && !six ? 'stereo MP3 at 256 kbps, made with LAME' : `24-bit ${six ? '5.1' : 'stereo'} ${O.kind === 'flac' ? 'FLAC, made with libFLAC' : 'WAV'}`}. ` + (some ? 'It starts and stops exactly at the ends of the Loop.' : 'The file starts at 0:00 on the timeline, so it lines up with the picture.'))];
    box.append(h('div', { class: 'card' }, h('div', { class: 'colhead' }, head('Export', 'lufs')), h('div', { class: 'form' }, h('label', {}, 'Title', ti), h('label', {}, 'Loudness', sel), why, h('label', {}, 'Speakers', choice({ stereo: 'Stereo', '5.1': '5.1 surround' }, f.mix.format, v => { f.mix.format = v; A.mixChanged(); buildDeliver(); }, 'outFormat')), h('label', {}, 'Which part', piece), h('label', {}, 'File', kind), h('label', {}, 'Sample rate', rate), h('label', { class: 'check' }, st, ' Also export dialogue, music, effects, and ambience on their own'), f.mix.format === '5.1' ? h('label', { class: 'check' }, fo, ' Also export a stereo version of the surround mix') : null),
      ),
      h('div', { class: 'card' }, h('div', { class: 'colhead' }, head('Before you export')), bad.length ? h('ul', {}, ...bad.map(c => h('li', {}, c))) : h('p', { class: 'dim' }, 'Nothing is muted, soloed, or missing.'), ...doIt, h('h3', { class: 'sub' }, 'Paperwork'), h('div', { class: 'row wrap' }, btn('Cue sheet', cueSheet, 'A spreadsheet of every block: track, name, in, and out'), btn('Spotting list', spotList, 'A spreadsheet of your markers and notes'))),
      outBox = h('div', { class: 'card wide' })); drawReport();
  }
  function drawReport() {
    if (!outBox) return; outBox.textContent = ''; outBox.append(h('div', { class: 'colhead' }, head('Loudness')));
    if (job) return outBox.append(h('p', { id: 'jobLine' }, job.text || 'Starting…'), h('progress', { id: 'jobBar', max: 1, value: job.at || 0 })); if (!report) return outBox.append(h('p', { class: 'dim' }, 'Export or measure the mix to see how loud it is from beginning to end.'));
    const m = report, big = (v, l) => h('div', { class: 'fig' }, h('strong', {}, v), h('span', {}, l)); outBox.append(h('div', { class: 'figs' }, big(isFinite(m.lufs) ? m.lufs.toFixed(1).replace('-', '−') + ' LUFS' : 'Silent', 'whole mix'), big(isFinite(m.max) ? m.max.toFixed(1).replace('-', '−') + ' LUFS' : '', 'loudest three seconds'), big(m.lra.toFixed(1) + ' LU', 'quiet to loud'), big(m.tp > -100 ? m.tp.toFixed(1).replace('-', '−') + ' dBTP' : '', 'highest peak')), m.line ? h('p', { class: 'dim' }, m.line) : '');
    const c = h('canvas', { width: 1400, height: 170, class: 'loud' }); outBox.append(c); const g = c.getContext('2d'), W = 1400, H = 170, y = d => (0 - d) / 60 * H; g.font = '13px Nunito, sans-serif'; for (const d of [-10, -20, -30, -40, -50]) { g.fillStyle = C.edge; g.fillRect(0, y(d), W, 1); g.fillStyle = C.dim; g.fillText(String(d).replace('-', '−'), 4, y(d) - 3); }
    g.fillStyle = C.l(.55); const n = m.curve.length; for (let x = 0; x < W; x++) { let v = -99; for (let k = Math.floor(x / W * n); k <= Math.min(n - 1, Math.floor((x + 1) / W * n)); k++) v = Math.max(v, m.curve[k]); const t = Math.min(H, Math.max(0, y(v))); g.fillRect(x, t, 1, H - t); } if (isFinite(m.lufs)) { g.fillStyle = C.pencil; g.fillRect(0, y(m.lufs), W, 1.5); }
  }
  // renders the mixer offline, run in early so that rooms, echoes, and levels have settled by the time it counts. o.split gives every role its own channels
  async function renderRange(t, sec, o) {
    o = o || {}; if (o.only && A.film.tracks.some(t => t.duck > 0)) o = Object.assign({}, o, { hush: true, mix: Object.assign({}, A.film.mix, { bus: Object.assign({}, A.film.mix.bus, { Dialogue: -120 }) }) });   // speech still pushes the part down, unheard
    const f = A.film, ch = o.ch || (f.mix.format === '5.1' ? 6 : 2), m = o.margin || 0, a = Math.round(t * SR) - m, n = Math.round(sec * SR) + 2 * m, from = Math.max(0, Math.floor((a - MX.settle(f.tracks, f.mix) * SR) / 128) * 128), tot = a + n - from;
    const T = await A.trackChunk(from / SR, tot / SR, o), oc = new OfflineAudioContext(ch * (o.split ? o.split.length : 1), tot, SR), g = MX.graph(oc, { ch, split: o.split, t0: from / SR }); oc.destination.channelInterpretation = 'discrete'; g.update(f.tracks, o.mix || f.mix); g.out.connect(oc.destination);
    T.forEach((c, k) => { if (!c) return; const b = oc.createBuffer(2, c.L.length, SR); b.getChannelData(0).set(c.L); b.getChannelData(1).set(c.R); const q = oc.createBufferSource(); q.buffer = b; q.connect(g.strips[k].in); q.start(); });
    const r = await oc.startRendering(); return Array.from({ length: r.numberOfChannels }, (_, c) => { const x = r.getChannelData(c); if (a >= from) return x.slice(a - from); const y = new Float32Array(n); y.set(x.subarray(0, n - (from - a)), from - a); return y; });
  }
  // a helper away from the page, so the screen stays quick while a film is written
  function hand() {
    let w = null, n = 0; const wait = new Map(); try { w = new Worker(URL.createObjectURL(new Blob([`(${PHANTASCOPE_MIX.toString()})(${SR}).serve()`], { type: 'text/javascript' }))); } catch (e) { const f = MX.finisher(); const o = async m => f(m); o.end = () => { }; return o; }
    w.onmessage = e => { const q = wait.get(e.data.id); wait.delete(e.data.id); if (e.data.error) q[1](new Error(e.data.error)); else q[0](e.data); }; w.onerror = e => { for (const q of wait.values()) q[1](new Error(e.message || 'the export helper stopped')); wait.clear(); };
    const f = m => new Promise((a, b) => { m.id = ++n; wait.set(m.id, [a, b]); w.postMessage(m, (m.chs || []).map(x => x.buffer)); }); f.end = () => w.terminate(); return f;
  }
  const PIECE = 30;
  // one trip through the film: several pieces are mixed at once, then finished strictly in order
  async function trip(o, say) {
    const o0 = o.start || 0, total = Math.round((o.end - o0) * SR), N = Math.ceil(total / (PIECE * SR)), wide = o.ch * (o.roles.length || 1), W = Math.min(wide > 12 ? 2 : 3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)), conv = o.rate !== SR, H = Array.from({ length: conv ? W : 0 }, hand), last = hand(), jobs = [], T0 = performance.now();
    const make = async i => { const t = i * PIECE, sec = Math.min(PIECE, total / SR - t), x = await renderRange(o0 + t, sec, { ch: o.ch, split: o.roles.length ? o.roles : null, margin: conv ? MX.MARGIN : 0 }); const y = conv ? (await H[i % W]({ t: 'resample', chs: x })).chs : x; if (o.cut) for (const c of y) for (let j = 0; j < 130 && j < c.length; j++) { if (!i) c[j] *= j / 130; if (i === N - 1) c[c.length - 1 - j] *= j / 130; } return y; };
    try {
      await last({ t: 'open', rate: o.rate, ceil: o.ceil, ch: o.ch, stems: o.roles.length, gain: o.gain, write: !!o.sinks, fold: o.fold });
      for (let i = 0; i < N; i++) {
        for (let j = i; j < Math.min(N, i + W); j++) if (!jobs[j]) { jobs[j] = make(j); jobs[j].catch(() => { }); }
        const el = (performance.now() - T0) / 1000, left = i > 3 ? el / i * (N - i) : 0; say(`${o.word} ${A.tc(i * PIECE)} of ${A.tc(o.end - o0)}` + (left > 5 ? `, about ${left < 90 ? Math.ceil(left / 5) * 5 + ' seconds' : Math.round(left / 60) + ' minutes'} left` : ''), i / N);
        const chs = await jobs[i]; jobs[i] = 1; const r = await last({ t: 'push', chs, last: i === N - 1 }); if (o.sinks) for (let k = 0; k < o.sinks.length; k++) await o.sinks[k].write(r.files[k]);
      }
      return await last({ t: 'close' });
    } finally { H.forEach(x => x.end()); last.end(); }
  }
  // an MP3 is the same finished sound, squeezed by LAME in a worker of its own before it reaches the file
  function pressed(on, rate, sink, ch, frames) {
    if (on === 'flac') { const go = A.tool('flac', { start: 1, rate, n: ch, total: frames }), out = async r => { for (const b of r.parts) await sink.write(b); }; go.catch(() => { }); return { write: async b => { await go; const c = new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength).slice(); await out(await A.tool('flac', { b: c }, null, [c.buffer])); }, done: async () => { await go; await out(await A.tool('flac', { end: 1 })); return sink.done(); }, drop: () => sink.drop() }; }
    if (!on) return sink; let n = 0; const wait = new Map(), w = new Worker(URL.createObjectURL(new Blob([PHANTASCOPE_LAME, `;(${function (rate) {
      const enc = new lamejs.Mp3Encoder(2, rate, 256); self.onmessage = e => {
        const b = e.data.b, out = []; if (b) { const n = b.length / 6, ch = [new Int16Array(n), new Int16Array(n)]; for (let i = 0, o = 0; i < n; i++) for (let c = 0; c < 2; c++, o += 3) ch[c][i] = Math.max(-32768, Math.min(32767, Math.round(((b[o] | b[o + 1] << 8 | b[o + 2] << 16) << 8 >> 8) / 256 + Math.random() - Math.random()))); for (let i = 0; i < n; i += 1152) { const x = enc.encodeBuffer(ch[0].subarray(i, i + 1152), ch[1].subarray(i, i + 1152)); if (x.length) out.push(new Uint8Array(x)); } } else { const x = enc.flush(); if (x.length) out.push(new Uint8Array(x)); }
        const a = new Uint8Array(out.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of out) { a.set(x, o); o += x.length; } self.postMessage({ id: e.data.id, a }, [a.buffer]);
      };
    }})(${rate})`], { type: 'text/javascript' }))); w.onmessage = e => { wait.get(e.data.id)[0](e.data.a); wait.delete(e.data.id); }; w.onerror = e => { for (const q of wait.values()) q[1](new Error('the MP3 could not be written')); wait.clear(); };
    const send = b => new Promise((a, z) => { wait.set(++n, [a, z]); w.postMessage({ id: n, b: b && new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength) }); });
    return { write: async b => sink.write(await send(b)), done: async () => { await sink.write(await send(null)); w.terminate(); return sink.done(); }, drop() { w.terminate(); return sink.drop(); } };
  }
  // straight to disk where the browser allows it, otherwise as downloads at the end
  async function openSinks(names, frames, rate, chs) {
    const ext = names.map(n => n.split('.').pop()), mp3 = ext.map(e => e === 'wav' ? '' : e), mime = { wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac' }, heads = chs.map((c, i) => mp3[i] ? new Uint8Array(0) : MX.wavHead(frames, rate, c)); let hs = null;
    try {
      if (names.length === 1 && window.showSaveFilePicker) hs = [await window.showSaveFilePicker({ suggestedName: names[0], types: [{ description: ext[0].toUpperCase() + ' audio', accept: { [mime[ext[0]]]: ['.' + ext[0]] } }] })];
      else if (names.length > 1 && window.showDirectoryPicker) { const d = await window.showDirectoryPicker({ id: 'eidolon', mode: 'readwrite' }), old = []; for (const n of names) { try { await d.getFileHandle(n); old.push(n); } catch (e) { } } if (old.length && !confirm(`That folder already has ${old.join(', ')}. Replace ${old.length === 1 ? 'it' : 'them'}?`)) throw new Error('stopped'); hs = await Promise.all(names.map(n => d.getFileHandle(n, { create: true }))); }
    } catch (e) { if (e.name === 'AbortError' || e.message === 'stopped') throw new Error('stopped'); hs = null; }
    if (hs) { const ws = await Promise.all(hs.map(x => x.createWritable())); await Promise.all(ws.map((w, i) => w.write(heads[i]))); return ws.map((w, i) => pressed(mp3[i], rate, { write: b => w.write(b), done: () => w.close(), drop: () => w.abort().catch(() => { }) }, chs[i], frames)); }
    return names.map((n, i) => { let parts = [heads[i]]; return pressed(mp3[i], rate, { write: async b => { parts.push(new Blob([b])); }, done: async () => { A.download(new Blob(parts, { type: mime[ext[i]] }), n); parts = []; await new Promise(r => setTimeout(r, 350)); }, drop() { parts = []; } }, chs[i], frames); });
  }
  let known = null; const mixKey = () => { A.storeCurrent(); const f = A.film; return JSON.stringify([f.tracks, f.mix, f.reels]); };
  async function run(write) {
    if (job || A.exporting) return; const f = A.film, O = f.out, [target, ceil] = TARGET[O.target], me = job = {}; let sinks = null; A.stopFilm(); hush(); buildDeliver();
    const say = (t, at) => { me.text = t; if (at != null) me.at = at; const l = $('#jobLine'), b = $('#jobBar'); if (l) l.textContent = t; if (b) b.value = me.at || 0; status(t, true); if (me.stop) throw new Error('stopped'); };
    try {
      const e0 = A.filmSpan()[1]; if (!e0) throw new Error('there is nothing on the timeline yet');
      const ch = f.mix.format === '5.1' ? 6 : 2, lp = O.piece === 'loop' && f.loop && f.loop.b > f.loop.a ? f.loop : null, start = lp ? lp.a : 0, end = lp ? lp.b : Math.ceil((e0 + MX.tailOf(f.tracks, f.mix)) * SR) / SR, cut = !!lp, total = Math.round((end - start) * SR), roles = write && O.stems ? MX.ROLES.filter(r => f.tracks.some((t, k) => t.role === r && f.reels.some(q => q.track === k && !q.loose))) : [], fold = write && ch === 6 && O.fold !== false, rate = O.rate, T0 = performance.now();
      if (write) {   // asked first, while the click that started this still counts
        say('Choose where to save…'); const nm = O.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'mix', x = ch === 6 ? ' 5.1' : '', mp = O.kind === 'mp3', fl = O.kind === 'flac', e1 = fl ? 'flac' : mp && ch === 2 ? 'mp3' : 'wav', names = [`${nm}${x}.${e1}`, ...roles.map(r => `${nm}${x} - ${r}.${e1}`), ...(fold ? [`${nm} stereo.${fl ? 'flac' : mp ? 'mp3' : 'wav'}`] : [])]; let frames = 0; for (let s = 0; s < total; s += PIECE * SR) { const n = Math.min(PIECE * SR, total - s); frames += rate === SR ? n : Math.floor(n * 160 / 147); }
        sinks = await openSinks(names, frames, rate, names.map((_, i) => fold && i === names.length - 1 ? 2 : ch));
      }
      say('Getting every sound ready…'); await A.ensureAudio(); A.exporting = true; const key = mixKey() + start + '|' + end, C10 = Math.pow(10, (ceil - 0.05) / 20); let k = 1;
      if (!write || target != null) { if (write && known && known.key === key) k = known.lufs; else { const r = (await trip({ start, end, cut, rate: SR, ch, roles: [], gain: 1, ceil: C10, word: write ? 'First measuring the loudness:' : 'Measuring' }, say)).report; known = { key, lufs: r.lufs }; k = r.lufs; if (!write) { report = r; report.line = target != null && isFinite(k) ? `Exporting for this destination would change the level by ${db(target - k)} dB.` : ''; } } k = target != null && isFinite(k) ? Math.pow(10, Math.max(-40, Math.min(40, target - k)) / 20) : 1; }
      if (write) {
        const r = await trip({ start, end, cut, rate, ch, roles, gain: k, ceil: C10, sinks, fold, word: 'Writing' }, say); say('Finishing the files…', 1); for (const x of sinks) await x.done(); sinks = null;
        report = r.report; const red = -20 * Math.log10(r.low); report.line = [k !== 1 ? `Turned ${k > 1 ? 'up' : 'down'} ${Math.abs(20 * Math.log10(k)).toFixed(1)} dB to reach the target` : '', red > 0.05 ? `peaks held down by up to ${red.toFixed(1)} dB` : 'no peaks needed holding down'].filter(Boolean).join('; ') + '.'; report.line = report.line[0].toUpperCase() + report.line.slice(1);
      }
      const took = Math.round((performance.now() - T0) / 1000); job = null; status(write ? `Mix exported, ${A.tc(end - start)} long, in ${A.tc(took)}` + (roles.length ? `, with ${roles.length} separate stems` : '') : 'Mix measured');
    } catch (e) { job = null; if (sinks) for (const x of sinks) x.drop(); status(e.message === 'stopped' ? 'Canceled' : 'Export failed: ' + e.message); }
    A.exporting = false; if (A.room === 'deliver') buildDeliver();
  }
  const csv = (rows, name) => A.download(new Blob(['\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""').replace(/^([=+@-])/, "'$1")}"`).join(',')).join('\r\n')], { type: 'text/csv' }), name) || status(`${name[0].toUpperCase() + name.slice(1, -4)} saved. It opens in any spreadsheet.`);
  function cueSheet() { const f = A.film; csv([['Track', 'Role', 'Name', 'Kind', 'In', 'Out', 'Length (s)', 'Muted'], ...A.onFilm().sort((a, b) => f.reels[a].track - f.reels[b].track || A.rStart(a) - A.rStart(b)).map(i => { const r = f.reels[i], t = f.tracks[r.track]; return [t.name, t.role, r.name, A.KIND(r), tcf(A.rStart(i)), tcf(A.rEnd(i)), A.rLen(i).toFixed(2), r.mute || t.mute ? 'yes' : '']; })], 'cue sheet.csv'); }
  function spotList() { csv([['Time', 'Cue', 'Note'], ...A.film.marks.map(m => [tcf(m.t), m.name, m.note || ''])], 'spotting list.csv'); }

  // ================= wiring =================
  let suiteAddTrack = null; const af = $('#audioFile'); $('#impAudio').onclick = () => af.click(); af.onchange = () => { importAudio([...af.files]); af.value = ''; };
  $('#newScore').onclick = $('#shelfScore').onclick = newScore; $('#recBtn').onclick = record; suiteAddTrack = () => { if (A.film.tracks.length >= 32) return status('32 tracks is the limit.'); A.film.tracks.push(MX.track('Track ' + (A.film.tracks.length + 1), 'Effects')); A.film.trk = A.film.tracks.length - 1; A.mixChanged(); A.buildFilm(); if (A.room === 'mix') buildMix(); }; document.body.append(vf);
  const build = { arrange: buildArrange, score: buildScore, mix: buildMix, deliver: buildDeliver };
  function hush() { if (take) endTake(); allOff(); stopPart(); }
  return {
    videoLength, loadVideo, dropVideo, importAudio, addMark, renderStale, hush, space, recording: () => !!rec, stopRecording, quiet: id => !!rec && rec.quiet.has(id), tapper, ask: A.ask, voices: () => midi.voices.size, get sounding() { return !!part || !!take; }, get at() { return take ? Math.max(0, A.wake().currentTime - take.t0) : part ? partAt() : scoreR() ? cue(scoreR().score) : 0; }, get scoreId() { return sid; }, restart() { goBar(1); }, renderRange, buildMix, get report() { return report; },
    enter(r) { if (build[r]) build[r](); if (r === 'arrange') syncVideo(!!A.fp); else if (!vid.paused) vid.pause(); }, rebuild() { picked.clear(); if (build[A.room]) build[A.room](); },
    refresh() { if (A.room === 'arrange') { buildInspect(); if (markBox && !markBox.contains(document.activeElement)) buildMarks(markBox); } else if (A.room === 'score') { const c = cur(); if (c && c.kind === 'score' && c.id !== sid) buildScore(); } },
    tick(on) { if (A.room === 'arrange') syncVideo(on); else if (A.room === 'mix') drawMeters(on); else if (A.room === 'score' && !part) drawHead(); },
    addTrack: () => suiteAddTrack(), retempo, openMidi, openFont, edit(e) { const k = e.key.toLowerCase(); return A.room === 'score' && !document.querySelector('dialog[open]') && !String(window.getSelection()) && 'acxv'.includes(k) && k.length === 1 && edit(k); },
    key(e) {
      if (A.room !== 'score' || !scoreR()) return false; const s = scoreR().score, P = s.notes.filter(n => picked.has(n)), k = e.key; if (e.target.type === 'range' && /^Arrow/.test(k) || !P.length) return false;
      if (k === 'Delete' || k === 'Backspace') { s.notes = s.notes.filter(n => !picked.has(n)); picked.clear(); } else if (k === 'ArrowUp' || k === 'ArrowDown') { const d = k === 'ArrowUp' ? 1 : -1, R = rows(s); P.forEach(n => { n.p = s.inst === 'Drum kit' ? R[Math.max(0, Math.min(7, R.indexOf(n.p) + d))] : Math.max(LOW, Math.min(HIGH, e.shiftKey ? n.p + 12 * d : stay ? step(s, n.p, d) : n.p + d)); }); hear(P[0].p); } else if (k === 'ArrowLeft' || k === 'ArrowRight') { const d = (k === 'ArrowRight' ? 1 : -1) * gridOf(s), T = s.bars * s.beats; if (P.some(n => n.t + d < 0 || n.t + d >= T)) return true; P.forEach(n => { n.t += d; }); } else return false; changed(); return true;
    }
  };
}
