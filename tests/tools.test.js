// The bundled open source tools: voice, stretch and pitch, sound to notes, SoundFonts and FLAC.
const { go } = require('./harness.js');
const fs = require('fs'), path = require('path'), out = path.join(__dirname, 'out');
// a mono WAV made from a function of time
function wav(sec, f) {
  const n = Math.round(sec * 44100), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f(i / 44100))) * 32000), 44 + i * 2);
  return b;
}
// a tiny SoundFont: one looped 441 Hz tone, called Test Organ, that must play in tune at every key
function font() {
  const chunk = (id, d) => { const h = Buffer.alloc(8); h.write(id, 0); h.writeUInt32LE(d.length, 4); return Buffer.concat([h, d, Buffer.alloc(d.length % 2)]); }, list = (t, ...c) => chunk('LIST', Buffer.concat([Buffer.from(t), ...c]));
  const name = (s, n = 20) => { const b = Buffer.alloc(n); b.write(s); return b; }, u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16LE(x & 0xffff, i * 2)); return b; }, u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  const N = 4410, smpl = Buffer.alloc((N + 46) * 2); for (let i = 0; i < N; i++) smpl.writeInt16LE(Math.round(Math.sin(2 * Math.PI * i / 50) * 20000), i * 2);
  const ph = (s, p, k, b) => Buffer.concat([name(s), u16(p, k, b), u32(0, 0, 0)]), sh = (s, a, b, la, lb, r, key) => Buffer.concat([name(s), u32(a, b, la, lb, r), Buffer.from([key, 0]), u16(0, s === 'EOS' ? 0 : 1)]);
  const body = Buffer.concat([Buffer.from('sfbk'), list('INFO', chunk('ifil', u16(2, 1)), chunk('isng', name('EMU8000', 8)), chunk('INAM', name('Test', 6))), list('sdta', chunk('smpl', smpl)),
    list('pdta', chunk('phdr', Buffer.concat([ph('Test Organ', 19, 0, 0), ph('EOP', 0, 0, 1)])), chunk('pbag', u16(0, 0, 1, 0)), chunk('pmod', Buffer.alloc(10)), chunk('pgen', u16(41, 0, 0, 0)),
      chunk('inst', Buffer.concat([name('Organ'), u16(0), name('EOI'), u16(1)])), chunk('ibag', u16(0, 0, 3, 0)), chunk('imod', Buffer.alloc(10)), chunk('igen', u16(54, 1, 58, 69, 53, 0, 0, 0)), chunk('shdr', Buffer.concat([sh('Tone', 0, N, 1000, 4000, 22050, 69), sh('EOS', 0, 0, 0, 0, 0, 0)])))]);
  return chunk('RIFF', body);
}
// put a sampleID generator last, as the format asks
function fixed() { const b = font(), i = b.indexOf('igen') + 8; b.writeUInt16LE(54, i); b.writeUInt16LE(1, i + 2); b.writeUInt16LE(58, i + 4); b.writeUInt16LE(69, i + 6); b.writeUInt16LE(53, i + 8); b.writeUInt16LE(0, i + 10); return b; }
go(
  async t => {
    const { p, ok, room, open, wait, st } = t, F = (f, a) => p.evaluate(f, a);
    fs.mkdirSync(out, { recursive: true });
    const tune = [60, 64, 67, 72, 71, 67, 64, 62];
    fs.writeFileSync(path.join(out, 'tune.wav'), wav(5, x => { let s = 0; tune.forEach((m, k) => { const u = x - 0.1 - k * 0.5; if (u > 0 && u < 0.45) for (let h = 1; h < 6; h++) s += Math.exp(-u * 5) * Math.sin(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * h * u) * 0.25 / h; }); return s; }));
    fs.writeFileSync(path.join(out, 'test.sf2'), fixed());
    fs.writeFileSync(path.join(out, 'broken.sf2'), 'not a font');
    await open(); await room('arrange');
    await p.setInputFiles('#audioFile', path.join(out, 'tune.wav')); await p.waitForFunction(() => PHANTASCOPE.film.reels.some(r => r.kind === 'audio'));
    await wait(500);
    const said = re => p.waitForFunction(s => new RegExp(s).test(document.querySelector('#status').textContent), re, { timeout: 25000 }).then(() => true, () => false);
    const clip = () => F(async () => { const r = PHANTASCOPE.film.reels.find(r => r.kind === 'audio'), a = PHANTASCOPE.audio.get(r.src), x = new Float32Array(await a.L.arrayBuffer()); const s = Math.round(r.cutL * 44100) + 6000; let best = 0, lag = 1; for (let k = 90; k < 400; k++) { let v = 0; for (let i = 0; i < 6000; i++) v += x[s + i] * x[s + i + k]; if (v > best) { best = v; lag = k; } } return { n: x.length / 44100, hz: 44100 / lag, pk: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), bad: x.some(v => !isFinite(v)) }; });
    const press = async n => { await F(() => { document.querySelector('#status').textContent = ''; }); await p.locator('#roomArrange button', { hasText: new RegExp('^' + n + '$') }).click(); }, was = await clip();
    await press('Stretch'); ok('stretching works', await said('Time stretched\\. ')); let c = await clip(); ok('and makes it a quarter longer at the same pitch', Math.abs(c.n / was.n - 1.25) < 0.01 && Math.abs(c.hz / was.hz - 1) < 0.04 && !c.bad, [was, c]);
    await press('Back to the original'); await press('Shift'); ok('shifting pitch works', await said('Pitch moved\\. ')); c = await clip(); ok('and lowers it five semitones at the same length', Math.abs(c.hz / was.hz - 2 ** (-5 / 12)) < 0.04 && Math.abs(c.n - was.n) < 0.02, c);
    await press('Back to the original'); await p.check('#natural'); await press('Shift'); await said('Pitch moved\\. '); c = await clip(); ok('a natural voice shifts by the same amount', Math.abs(c.hz / was.hz - 2 ** (-5 / 12)) < 0.04 && c.pk > 0.1, [was, c]);
    await press('Back to the original'); await press('Keep'); ok('keeping only the voice works', await said('Voice kept\\. ')); c = await clip(); ok('and leaves the length alone', Math.abs(c.n - was.n) < 0.01 && !c.bad, c);
    await press('Back to the original');
    for (const n of ['Reverse', 'Normalise', 'Hum 50 Hz', 'Hum 60 Hz', 'Down a phone', 'Through a wall', 'On an old radio']) { await press(n); const done = await said('Ctrl\\+Z undoes it'); c = await clip(); ok(`${n} works`, done && !c.bad && c.pk > 0.005, c); await press('Back to the original'); await wait(60); }
    await F(() => { document.querySelector('#status').textContent = ''; });
    await press('Turn into notes'); ok('notes are written down', await said('notes written down')); const s = await F(() => { const r = PHANTASCOPE.film.reels.find(r => r.kind === 'score'); return { n: r.score.notes.sort((a, b) => a.t - b.t).map(n => n.p), t: r.score.notes.map(n => n.t * 60 / r.score.bpm), at: r.b.patch.filmStart }; });
    ok('and they are the right notes', s.n.join() === tune.join(), s.n); ok('at the right moments', s.t.every((v, i) => Math.abs(v - 0.1 - i * 0.5) < 0.05), s.t); await p.screenshot({ path: path.join(out, 'notes.png') });
    // SoundFonts
    const pick = p.waitForEvent('filechooser'); await p.selectOption('#roomScore select[aria-label=Instrument]', '+font'); const fc = await pick; await fc.setFiles(path.join(out, 'broken.sf2')); ok('a file that is not a SoundFont is refused kindly', await said('could not be opened: it is not a SoundFont'));
    const pick2 = p.waitForEvent('filechooser'); await p.selectOption('#roomScore select[aria-label=Instrument]', '+font'); await (await pick2).setFiles(path.join(out, 'test.sf2')); await p.waitForSelector('#fontDlg[open]'); ok('its instruments are listed', (await p.textContent('.fonts')).includes('Test Organ')); await p.screenshot({ path: path.join(out, 'font.png') });
    await p.click('.fonts button'); ok('one can be loaded', await said('Test Organ is loaded'));
    const play = () => F(async () => { const o = await PHANTASCOPE.suite.ask({ job: 'score', score: { inst: 'Test Organ', bpm: 60, bars: 1, beats: 4, root: 0, scale: 'major', tone: 0.8, attack: 0, release: 0.2, loose: 0, width: 0, seed: 1, notes: [{ t: 0, d: 3, p: 57, v: 0.8 }] } }); let z = 0, e = 0; for (let i = 44100; i < 88200; i++) { if (o.L[i] <= 0 && o.L[i + 1] > 0) z++; e += o.L[i] ** 2; } return { z, rms: Math.sqrt(e / 44100) }; });
    c = await play(); ok('it plays in tune and holds its note', Math.abs(c.z - 220.5) < 2 && c.rms > 0.02, c);
    await wait(1500); await p.reload(); await p.waitForFunction(() => window.PHANTASCOPE && PHANTASCOPE.film && PHANTASCOPE.film.fonts); c = await play().catch(e => e.message); ok('it is still there after a reload', c.z > 200, c);
    // FLAC
    await p.addInitScript(() => { delete window.showSaveFilePicker; }); await F(() => { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; }); await room('deliver'); await p.selectOption('#outKind', 'flac'); const dl = p.waitForEvent('download', { timeout: 40000 }); await p.click('#exportFilm'); const d = await dl, to = path.join(out, 'mix.flac'); await d.saveAs(to); const b = fs.readFileSync(to);
    ok('FLAC export makes a FLAC file', d.suggestedFilename().endsWith('.flac') && b.toString('latin1', 0, 4) === 'fLaC', d.suggestedFilename()); ok('that says how long it is and is 24-bit', (() => { const total = (b[21] & 15) * 2 ** 32 + b.readUInt32BE(22), bits = ((b[20] & 1) << 4 | b[21] >> 4) + 1; return bits === 24 && total > 48000 * 4; })());
    const dec = await F(async a => { const x = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(Uint8Array.from(atob(a), c => c.charCodeAt(0)).buffer); return { ch: x.numberOfChannels, s: x.duration, pk: x.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0) }; }, b.toString('base64')); ok('and plays back', dec.ch === 2 && dec.s > 4 && dec.pk > 0.05, dec);
  }, 1366, 768);
