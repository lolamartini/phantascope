// Someone's first few minutes: the welcome, and the small things that trip up a new person.
const H = require('./harness');
H.firstVisit = true;
H.go(
  async ({ p, ok, room, open, wait, st }) => {
    await open();
    ok('a first visit asks what you want to make', await p.isVisible('#hello'));
    await p.screenshot({ path: H.out + 'hello.png' });
    await p.click('#hello >> text=Some music');
    await wait(500);
    ok('and takes you there', (await p.evaluate(() => PHANTASCOPE.film.room)) === 'score' && !(await p.isVisible('#hello')));
    await p.reload();
    await wait(2500);
    ok('it asks only once', !(await p.isVisible('#hello')));

    await room('lab');
    await p.click('#shelfNew');
    await wait(600);
    await p.fill('#words', 'BOO');
    await p.press('#words', 'Enter');
    await wait(400);
    ok('Enter adds the words', (await p.evaluate(() => PHANTASCOPE.patch.images.length)) === 1 && (await p.inputValue('#words')) === '');
    const under = await p.evaluate(() => {
      const d = document.querySelector('#dock').getBoundingClientRect();
      return [...document.querySelectorAll('#add button')].filter(e => e.getBoundingClientRect().bottom > d.top).length;
    });
    ok('every layer button is above the play bar', under === 0, under);

    for (const r of ['arrange', 'mix', 'lights', 'deliver']) {
      await room(r);
      await p.click('#playFilm');
      await wait(250);
      ok(`playing nothing in ${r} says why`, /Nothing to play yet/.test(await st()) && !(await p.evaluate(() => PHANTASCOPE.playing)), await st());
      await wait(100);
    }
    const low = await p.evaluate(() => document.querySelector('#exportFilm').getBoundingClientRect().bottom - document.querySelector('#dock').getBoundingClientRect().top);
    ok('Export mix can be seen without scrolling', low < 0, low);
    await p.screenshot({ path: H.out + 'export.png' });
    await wait(11500);
    ok('old messages clear themselves', (await st()).trim() === '', await st());

    await room('lights');
    p.once('filechooser', () => {});
    await p.selectOption('#where', 'file');
    await wait(300);
    ok('cancelling the file picker changes nothing', (await p.inputValue('#where')) === 'project');
    await p.click('#roomLights >> text=Fill screen');
    await wait(700);
    const s = await p.evaluate(() => { const R = document.querySelector('#roomLights').shadowRoot, b = R.querySelector('#panel').getBoundingClientRect(); return [!!document.fullscreenElement, Math.round(b.width - innerWidth), Math.round(b.height - innerHeight)]; });
    ok('the lights can fill this screen', s[0] && !s[1] && !s[2], s);
    await p.screenshot({ path: H.out + 'fill.png' });
    await p.evaluate(() => document.exitFullscreen());
  },
  1366,
  768,
);
