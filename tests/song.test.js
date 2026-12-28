// One tempo for the whole song, undoing it, exporting one stretch and MP3, and drawing how hard notes are played.
const { go, out } = require('./harness.js');
const fs = require('fs');
go(async t => {
  const { p, ok } = t;
  const bpm = () =>
    p.evaluate(() =>
      PHANTASCOPE.film.reels
        .filter(r => r.kind === 'score')
        .map(r => r.score.bpm)
        .join(),
    );
  const ready = () => p.waitForFunction(() => PHANTASCOPE.film.reels.every(r => !r.stale) && !PHANTASCOPE.busy);
  await t.open();
  await p.click('#examplesBtn');
  await p.click('#examples [data-x=canon]');
  await p.waitForSelector('#exCard:not([hidden])', { timeout: 40000 });
  await p.click('#exCard [aria-label=Close]');
  await t.room('score');
  await p.click('#shelfList .card2:has-text("Bass")');
  // tempo
  await p.fill('[aria-label=bpm]', '110');
  await p.keyboard.press('Enter');
  await p.click('#tempoDlg button.primary');
  await ready();
  ok(
    'the whole song changes tempo',
    (await bpm()) === '110,110,110,110' && (await p.evaluate(() => PHANTASCOPE.film.tempo.bpm)) === 110,
    await bpm(),
  );
  await t.wait(500);
  await p.click('#undoAll');
  await ready();
  ok(
    'one undo brings the old tempo back',
    (await bpm()) === '88,88,88,88' && (await p.evaluate(() => PHANTASCOPE.film.tempo.bpm)) === 88,
    await bpm(),
  );
  await p.fill('[aria-label=bpm]', '100');
  await p.keyboard.press('Enter');
  await p.click('#tempoDlg >> text=Cancel');
  ok('cancelling changes nothing', (await bpm()) === '88,88,88,88' && (await p.inputValue('[aria-label=bpm]')) === '88', await bpm());
  // loudness of notes
  await p.locator('.rollwrap').scrollIntoViewIfNeeded();
  const v = await p.locator('#vel').boundingBox();
  await p.mouse.move(v.x + 2, v.y + 56);
  await p.mouse.down();
  await p.mouse.move(v.x + v.width - 2, v.y + 4, { steps: 5 });
  await p.mouse.up();
  const vs = await p.evaluate(() =>
    PHANTASCOPE.film.reels
      .find(r => r.name === 'Bass')
      .score.notes.slice()
      .sort((a, b) => a.t - b.t)
      .map(n => n.v),
  );
  ok('drawing across makes a rise', vs[0] < 0.35 && vs[vs.length - 1] > 0.85 && vs.every((x, i) => !i || x >= vs[i - 1] - 1e-6), [
    vs[0],
    vs[vs.length - 1],
  ]);
  await ready();
  // one stretch, as WAV and as MP3
  await t.room('arrange');
  await p.click('#loopFilm');
  await p.evaluate(() => Object.assign(PHANTASCOPE.film.loop, { a: 12, b: 17.5 }));
  await t.room('deliver');
  await p.selectOption('#outPiece', 'loop');
  const get = async () => {
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('#exportFilm')]);
    const f = out + d.suggestedFilename();
    await d.saveAs(f);
    await p.waitForSelector('#exportFilm:not([disabled])');
    await t.wait(500);
    return f;
  };
  const wav = await get();
  await p.selectOption('#outKind', 'mp3');
  const mp3 = await get();
  ok('the MP3 is much smaller', /\.mp3$/.test(mp3) && fs.statSync(mp3).size < fs.statSync(wav).size / 6, [
    mp3,
    fs.statSync(wav).size,
    fs.statSync(mp3).size,
  ]);
  const same = await p.evaluate(
    async ([a, b]) => {
      const ac = new OfflineAudioContext(2, 48000, 48000),
        un = s => ac.decodeAudioData(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
      const [x, y] = [await un(a), await un(b)],
        X = x.getChannelData(0),
        Y = y.getChannelData(0);
      let best = 0,
        at = 0;
      for (let lag = 0; lag < 3000; lag++) {
        let xy = 0,
          xx = 0,
          yy = 0;
        for (let i = 48000; i < 48000 * 3; i += 7) {
          xy += X[i] * Y[i + lag];
          xx += X[i] ** 2;
          yy += Y[i + lag] ** 2;
        }
        const c = xy / Math.sqrt(xx * yy);
        if (c > best) [best, at] = [c, lag];
      }
      return { long: x.duration, mp3: y.duration, best, at };
    },
    [wav, mp3].map(f => fs.readFileSync(f).toString('base64')),
  );
  ok('only the stretch is exported', Math.abs(same.long - 5.5) < 0.001, same);
  ok('the MP3 holds the same music', same.best > 0.995, same);
});
