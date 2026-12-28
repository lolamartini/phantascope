// Faults found by using every control in turn: undo straight after a change, stopping a recording, odd values and long names.
const { go, out } = require('./harness');
go(
  async ({ p, ok, room, open, wait, st }) => {
    await open();
    const spread = () => p.evaluate(() => +PHANTASCOPE.patch.layers[0].p.spread.toFixed(3));
    const set = x =>
      p.evaluate(x => {
        const e = [...document.querySelectorAll('input[type=range]')].find(e => e.labels[0] && e.labels[0].textContent.trim().startsWith('Spread'));
        e.value = +e.min + (e.max - e.min) * x;
        for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true }));
      }, x);
    const a = await spread();
    await set(0.9);
    const b = await spread();
    await wait(60);
    await p.keyboard.press('Control+z');
    await wait(100);
    ok('a change can be undone at once', a !== b && (await spread()) === a);
    await wait(1500);
    await set(0.3);
    const c = await spread();
    await wait(1500);
    await p.keyboard.press('Control+z');
    await wait(100);
    ok('so can the first change after an undo', (await spread()) === a, [a, c, await spread()]);
    await p.keyboard.press('Control+Shift+z');
    await wait(100);
    ok('and it can be redone', (await spread()) === c);

    await room('arrange');
    const idle = async () => (await p.textContent('#recBtn')) === 'Record' && !(await p.evaluate(() => PHANTASCOPE.playing));
    for (const [how, stop] of [['the Stop button', () => p.click('#playFilm')], ['Space', () => p.keyboard.press('Space')], ['going to the Sound lab', () => room('lab')]]) {
      await room('arrange');
      await p.click('#recBtn');
      await wait(700);
      await stop();
      await wait(800);
      ok(how + ' ends a recording', await idle(), await st());
    }
    const takes = await p.evaluate(() => PHANTASCOPE.film.reels.filter(r => /^Take/.test(r.name)).length);
    ok('and every take is kept', takes === 3, takes);

    await room('score');
    await p.click('#shelfScore');
    await wait(400);
    const bpm = p.locator('#roomScore [aria-label=bpm]');
    for (const [v, want] of [['', '30'], ['2.7', '30'], ['500', '240']]) {
      await bpm.fill(v);
      await bpm.press('Enter');
      await wait(150);
      ok(`a tempo of "${v}" becomes ${want}`, (await bpm.inputValue()) === want, await bpm.inputValue());
    }
    await p.fill('[aria-label="Name of the open sound"]', 'long '.repeat(60) + 'y'.repeat(200));
    await p.keyboard.press('Enter');
    await room('mix');
    await wait(400);
    ok('a very long name does not stretch the page', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({ path: out + 'long.png' });
  },
  1366,
  768,
);
