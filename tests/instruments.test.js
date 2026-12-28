// The recorded instruments, playing live from the computer's keys and from a pretend MIDI keyboard, and recording a take.
const { go } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  await p.addInitScript(() => {
    window.KEYBOARD = { name: 'Pretend keyboard', state: 'connected', onmidimessage: null };
    navigator.requestMIDIAccess = async () => ({ inputs: new Map([['a', window.KEYBOARD]]), onstatechange: null });
  });
  await t.open();
  await t.room('score');
  await p.click('#shelfScore');
  await t.idle();
  await p.evaluate(() => {
    const s = PHANTASCOPE.film.reels.find(r => r.kind === 'score').score;
    s.bpm = 180;
    s.bars = 2;
  });
  const names = await p.$$eval('.scorebar select[aria-label=Instrument] option', o => o.map(x => x.value).filter(v => v[0] !== '+'));
  ok('ten instruments', names.length === 10, names);
  const levels = await p.evaluate(async names => {
    const o = {};
    for (const inst of names) {
      const s = { bpm: 120, bars: 1, beats: 4, root: 9, scale: 'minor', seed: 7, tone: 0.5, attack: 0.3, release: 0.5, loose: 0, width: 0.5, inst };
      const ps = inst === 'Drum kit' ? [36, 38, 42, 49] : [45, 57, 64, 76];
      s.notes = ps.map((q, i) => ({ t: i, d: 1, p: q, v: 0.7 }));
      const r = await PHANTASCOPE.suite.ask({ job: 'score', score: s });
      let m = 0,
        bad = 0;
      for (const v of r.L) {
        if (!isFinite(v)) bad++;
        m = Math.max(m, Math.abs(v));
      }
      o[inst] = bad ? -1 : +m.toFixed(2);
    }
    return o;
  }, names);
  ok(
    'every instrument sounds, none clips',
    Object.values(levels).every(v => v > 0.05 && v <= 1),
    levels,
  );
  console.log('     peaks', JSON.stringify(levels));
  await p.click('text=Play live');
  await t.wait(1500);
  ok('keyboard is found', /Pretend keyboard is connected/.test(await p.textContent('#midiBar')), await p.textContent('#midiBar'));
  const live = () => p.evaluate(() => PHANTASCOPE.suite.voices());
  await p.keyboard.down('a');
  await p.keyboard.up('a');
  await t.wait(900);
  await p.keyboard.down('a');
  await p.keyboard.down('d');
  await t.wait(150);
  ok('computer keys play a chord', (await live()) === 2, await live());
  await p.keyboard.up('a');
  await p.keyboard.up('d');
  await t.wait(100);
  ok('and let go', (await live()) === 0, await live());
  const send = (...d) => p.evaluate(d => window.KEYBOARD.onmidimessage({ data: d, timeStamp: performance.now() }), d);
  await send(0x90, 60, 100);
  await send(0xb0, 64, 127);
  await send(0x80, 60, 0);
  ok('the pedal holds a note', (await live()) === 1, await live());
  await send(0xb0, 64, 0);
  ok('and releases it', (await live()) === 0, await live());
  await p.click('text=Record my notes');
  await p.waitForFunction(() => /^Recording/.test(document.querySelector('#status').textContent));
  await send(0x90, 60, 90);
  await t.wait(320);
  await send(0x80, 60, 0);
  await send(0x90, 64, 90);
  await t.wait(320);
  await send(0x80, 64, 0);
  await p.waitForFunction(() => /recorded and picked/.test(document.querySelector('#status').textContent));
  await t.wait(600);
  const notes = await p.evaluate(() => PHANTASCOPE.film.reels.find(r => r.kind === 'score').score.notes);
  ok(
    'two notes on the grid',
    notes.length === 2 && notes.every(n => Math.abs(n.t / 0.5 - Math.round(n.t / 0.5)) < 1e-6 && !('t0' in n)) && notes[1].t > notes[0].t,
    notes,
  );
  await p.click('text=Record guitar or voice');
  await p.waitForFunction(() => /^Take 1 is recorded/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
  const f = await p.evaluate(() => PHANTASCOPE.film.reels.map(r => [r.name, !!r.loose, +(r.b.patch.filmStart + r.cutL).toFixed(2)]));
  const take = f.find(r => r[0] === 'Take 1'),
    score = f.find(r => /^Score/.test(r[0]));
  ok('a recorded take lines up with the score', take && !score[1] && Math.abs(take[2] - score[2]) < 0.03, f);
});
