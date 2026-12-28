// Takes, the count-in, moving tracks, copying blocks, undoing Loop and Bars, and folding the mixer.
const { go, out } = require('./harness.js');
go(
  async t => {
    const { p, ok } = t;
    const F = fn => p.evaluate(fn);
    await t.open();
    await p.click('#examplesBtn');
    await p.click('#examples [data-x=canon]');
    await p.waitForSelector('#exCard:not([hidden])', { timeout: 40000 });
    await p.click('#exCard [aria-label=Close]');
    await t.room('arrange');
    // undo for loop and bars
    await p.click('#loopFilm');
    await t.wait(500);
    await p.click('#undoAll');
    ok('Loop can be undone', await F(() => !(PHANTASCOPE.film.loop && PHANTASCOPE.film.loop.on)));
    await p.click('#tempoBtn');
    await t.wait(500);
    await p.click('#undoAll');
    ok('Bars can be undone', await F(() => PHANTASCOPE.film.tempo.on));
    // two takes in one place, after a count-in
    await F(() => {
      window.ticks = 0;
      const o = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        window.ticks++;
        return o.call(this);
      };
    });
    const bar = (4 * 60) / 88;
    const take = async n => {
      const a = await p.locator('#arr').boundingBox();
      const pps = await F(() => parseFloat(document.querySelector('#arr .pk').style.width) / ((13 * 4 * 60) / 88));
      await p.mouse.click(a.x + pps * bar * 2, a.y + 10);
      await p.click('#recBtn');
      if (n === 1) await p.waitForFunction(() => /Counting|Recording/.test(document.querySelector('#status').textContent));
      if (n === 1) ok('it counts in first', /Counting/.test(await t.st()), await t.st());
      await p.waitForFunction(b => PHANTASCOPE.pos > b, bar * 2 + 1.2);
      await p.click('#recBtn');
      await p.waitForFunction(k => new RegExp(`Take ${k} recorded`).test(document.querySelector('#status').textContent), n);
    };
    await take(1);
    ok('and clicks on the beats', (await F(() => window.ticks)) >= 5, await F(() => window.ticks));
    await take(2);
    const T = () =>
      F(() => PHANTASCOPE.film.reels.filter(r => /^Take/.test(r.name)).map(r => ({ n: r.name, mute: !!r.mute, at: r.b.patch.filmStart + r.cutL })));
    let k = await T();
    ok(
      'takes start where the recording did',
      k.every(x => Math.abs(x.at - bar * 2) < 0.01),
      k,
    );
    ok('only the newest take plays', k[0].mute && !k[1].mute, k);
    await p.click('#takes >> text=Take 1');
    k = await T();
    ok('an earlier take can be brought back', !k[0].mute && k[1].mute, k);
    // copy blocks
    const n0 = await F(() => PHANTASCOPE.film.reels.length);
    await p.keyboard.press('Control+c');
    await p.keyboard.press('Control+v');
    await p.keyboard.press('Control+v');
    const c = await F(() => PHANTASCOPE.film.reels.filter(r => / copy$/.test(r.name)).map(r => r.b.patch.filmStart + r.cutL));
    const long = await F(() => {
      const r = PHANTASCOPE.film.reels.find(r => r.name === 'Take 1');
      return r.b.patch.dur - r.cutL - r.cutR;
    });
    ok('pasted blocks follow one another', (await F(() => PHANTASCOPE.film.reels.length)) === n0 + 2 && Math.abs(c[1] - c[0] - long) < 0.02, [
      c,
      long,
    ]);
    // move a track
    const names = () =>
      F(() => [
        PHANTASCOPE.film.tracks.map(t => t.name).join(),
        PHANTASCOPE.film.tracks[PHANTASCOPE.film.reels.find(r => r.name === 'Bass').track].name,
      ]);
    const hd = await p.locator('#heads .head').nth(3).boundingBox();
    await p.mouse.move(hd.x + 40, hd.y + 20);
    await p.mouse.down();
    await p.mouse.move(hd.x + 40, hd.y - 100, { steps: 6 });
    await p.mouse.up();
    let nm = await names();
    ok('dragging a track moves it and its blocks', nm[0] === 'Piano,Bass,Glass,Strings' && nm[1] === 'Bass', nm);
    await t.wait(500);
    await p.keyboard.press('Alt+ArrowUp');
    nm = await names();
    ok('Alt and an arrow key does too', nm[0] === 'Bass,Piano,Glass,Strings' && nm[1] === 'Bass', nm);
    await t.wait(500);
    await p.click('#undoAll');
    ok('and it can be undone', (await names())[0] === 'Piano,Bass,Glass,Strings', await names());
    const rows = await F(
      () => new Set([...document.querySelectorAll('#arrHead > :not([hidden])')].map(e => Math.round(e.getBoundingClientRect().top / 20))).size,
    );
    ok('the timeline buttons fit on one row', rows === 1, rows);
    // the mixer
    await t.room('mix');
    await p.click('.mstrip .sect[data-s=even] summary >> nth=1');
    ok('sections fold on every strip together', (await p.locator('.sect[data-s=even][open]').count()) === 4);
    await p.click('.mstrip .sect[data-s=even] summary >> nth=1');
    const low = await F(
      () =>
        Math.max(...[...document.querySelectorAll('.desk .mstrip > *')].map(e => e.getBoundingClientRect().bottom)) -
        document.querySelector('#dock').getBoundingClientRect().top,
    );
    ok('a strip fits above the play bar', low < 0, low);
    await p.screenshot({ path: out + 'mix.png' });
  },
  1366,
  900,
);
