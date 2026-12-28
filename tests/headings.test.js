const { go, out, clip } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  await t.open();
  await t.idle();
  await t.room('lab');
  ok(
    'font loaded',
    await p.evaluate(
      () => document.fonts.check('20px "Young Serif"') && [...document.fonts].some(f => /Young/.test(f.family) && f.status === 'loaded'),
    ),
  );
  const clip = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('h2,h3,.mstrip>input[type=text],#seance')]
        .filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1)
        .map(e => (e.textContent || e.value).slice(0, 30)),
    );
  for (const r of ['lab', 'score', 'arrange', 'mix', 'deliver']) {
    await t.room(r);
    await t.wait(250);
    const c = await clip();
    ok('no cut headings ' + r, !c.length, c);
  }
  await t.room('lab');
  await p.click('#helpBtn');
  await t.wait(400);
  await p.keyboard.press('Escape');
  for (const w of [1280, 390]) {
    await p.setViewportSize({ width: w, height: 700 });
    for (const r of ['lab', 'mix']) {
      await t.room(r);
      await t.wait(150);
      ok('fits ' + w + r, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), await clip());
    }
  }
});
