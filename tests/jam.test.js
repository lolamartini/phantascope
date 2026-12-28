// Jamming: the tuner, loop recording, tapping a tempo, chords, seeing the other parts, swing, and renaming tracks.
const { go, out } = require('./harness.js');
go(
  async t => {
    const { p, ok } = t;
    const F = (fn, a) => p.evaluate(fn, a);
    await t.open();
    await p.click('#examplesBtn');
    await p.click('#examples [data-x=canon]');
    await p.waitForSelector('#exCard:not([hidden])', { timeout: 40000 });
    await p.click('#exCard [aria-label=Close]');
    await t.room('arrange');
    // a pretend guitar string: a weak fundamental and strong overtones
    await F(() => {
      const ac = new AudioContext(),
        d = ac.createMediaStreamDestination(),
        g = ac.createGain();
      g.gain.value = 0.2;
      window.string = f => {
        window.osc && window.osc.stop();
        const o = (window.osc = ac.createOscillator());
        o.setPeriodicWave(ac.createPeriodicWave(new Float32Array([0, 0.25, 1, 0.8, 0.4, 0.3]), new Float32Array(6)));
        o.frequency.value = f;
        o.connect(g);
        g.connect(d);
        o.start();
      };
      navigator.mediaDevices.getUserMedia = async () => d.stream.clone();
    });
    await F(() => string(82.4069));
    await p.click('#micSetup');
    const read = () =>
      F(() => ({ ...document.querySelector('#tuner').dataset, on: [...document.querySelectorAll('.strs b')].findIndex(x => x.className === 'on') }));
    const res = [];
    for (const [f, note, cents, str] of [
      [82.4069, 40, 0, 0],
      [110 * 2 ** (-20 / 1200), 45, -20, 1],
      [146.832, 50, 0, 2],
      [196 * 2 ** (30 / 1200), 55, 30, 3],
      [246.942, 59, 0, 4],
      [329.628, 64, 0, 5],
    ]) {
      await F(x => string(x), f);
      await t.wait(1100);
      const r = await read();
      res.push([+r.note === note && Math.abs(r.cents - cents) <= 2 && r.on === str, r]);
    }
    ok(
      'the tuner reads all six strings',
      res.every(r => r[0]),
      res,
    );
    await p.screenshot({ path: out + 'tuner.png' });
    await p.click('#inputDlg >> text=Done');
    // round and round a loop, with a tone that climbs so that every time round can be told apart
    await F(() => Object.assign((PHANTASCOPE.film.loop = PHANTASCOPE.film.loop || {}), { on: true, a: 60 / 22, b: (60 / 22) * 1.5 }));
    const L = await F(() => PHANTASCOPE.film.loop);
    const d = L.b - L.a;
    await p.click('#recBtn');
    await p.waitForFunction(() => /take 3 round/.test(document.querySelector('#status').textContent), null, { timeout: 20000 });
    await t.wait(400);
    await p.click('#recBtn');
    await p.waitForFunction(() => /takes recorded/.test(document.querySelector('#status').textContent));
    const T = await F(() =>
      PHANTASCOPE.film.reels
        .filter(r => /^Take/.test(r.name))
        .map(r => ({ n: r.name, mute: !!r.mute, a: r.b.patch.filmStart + r.cutL, len: r.b.patch.dur - r.cutL - r.cutR })),
    );
    ok(
      'each time round is its own take',
      T.length === 3 && T.every(x => Math.abs(x.a - L.a) < 0.02) && T.slice(0, 2).every(x => Math.abs(x.len - d) < 0.02) && T[2].len < d * 0.9,
      [T, L],
    );
    ok('the last full one plays', T[0].mute && !T[1].mute && T[2].mute, T);
    ok('and they can be swapped', (await p.locator('#takes button').count()) === 3);
    // rename
    await p.dblclick('#heads .head >> nth=1');
    await p.keyboard.type('Wine glasses');
    await p.keyboard.press('Enter');
    ok(
      'a track can be renamed in place',
      (await F(() => PHANTASCOPE.film.tracks[1].name)) === 'Wine glasses',
      await F(() => PHANTASCOPE.film.tracks[1].name),
    );
    await p.screenshot({ path: out + 'rounds.png' });
    const rows = await F(
      () => new Set([...document.querySelectorAll('#arrHead > :not([hidden])')].map(e => Math.round(e.getBoundingClientRect().top / 20))).size,
    );
    ok('the timeline buttons still fit on one row', rows === 1, rows);
    // the other parts
    await t.room('score');
    await p.click('#shelfList .card2:has-text("Bass")');
    const look = () => F(() => document.querySelector('.roll').toDataURL());
    const plain = await look();
    await p.click('#seeOthers');
    ok('the other parts show behind this one', (await look()) !== plain && (await p.locator('#shades span').count()) === 3);
    await t.wait(200);
    await p.screenshot({ path: out + 'others.png' });
    await p.click('#seeOthers');
    ok('and can be hidden again', (await look()) === plain);
    // chords
    await p.click('#shelfScore');
    await p.waitForSelector('.roll');
    await p.selectOption('[aria-label="Click adds"]', 'Chord');
    const notes = () =>
      F(() =>
        PHANTASCOPE.film.reels
          .find(r => r.id === PHANTASCOPE.suite.scoreId)
          .score.notes.map(n => ({ ...n }))
          .sort((a, b) => a.t - b.t || a.p - b.p),
      );
    const n0 = (await notes()).length;
    await p.click('.roll', { position: { x: 5, y: 400 } });
    let N = await notes();
    const key = await F(() => {
      const s = PHANTASCOPE.film.reels.find(r => r.id === PHANTASCOPE.suite.scoreId).score;
      return [s.root, s.scale];
    });
    ok('one click adds a chord in the key', N.length === n0 + 3 && /^[A-G][♯♭]?(m|dim)?$/.test(await t.st()), [n0, N, key, await t.st()]);
    // tapping
    for (let i = 0; i < 6; i++) {
      await p.click('.scorebar .tap');
      await t.wait(400);
    }
    await p.waitForTimeout(1500);
    if (await p.locator('#tempoDlg').count()) await p.click('#tempoDlg >> text=Only this part');
    const bpm = await F(() => PHANTASCOPE.film.reels.find(r => r.id === PHANTASCOPE.suite.scoreId).score.bpm);
    ok('tapping sets the tempo', bpm > 105 && bpm < 150, bpm);
    // swing
    await F(() => {
      PHANTASCOPE.film.reels.find(r => r.id === PHANTASCOPE.suite.scoreId).score.notes = [0, 0.5, 1, 1.5].map(t => ({ t, d: 0.5, p: 57, v: 0.7 }));
    });
    await p.selectOption('[aria-label="Grid"]', '1/8');
    await p.selectOption('[aria-label="Transform notes"]', 'Swing it');
    N = await notes();
    ok('swing makes a long and a short', N.map(n => n.t.toFixed(2) + ':' + n.d.toFixed(2)).join() === '0.00:0.67,0.67:0.33,1.00:0.67,1.67:0.33', N);
    await p.selectOption('[aria-label="Transform notes"]', 'Loosen it');
    const M = await notes();
    ok(
      'loosen moves notes a little',
      M.some((n, i) => n.t !== N[i].t) && M.every((n, i) => Math.abs(n.t - N[i].t) < 0.06 && Math.abs(n.v - 0.7) < 0.16),
      M,
    );
  },
  1366,
  900,
);
