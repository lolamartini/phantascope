const { go, out, clip } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  await t.open();
  await p.click('#helpBtn');
  const n = await p.locator('#help button.show').count();
  let bad = [];
  for (let i = 0; i < n; i++) {
    await p.evaluate(i => document.querySelectorAll('#help button.show')[i].click(), i);
    await t.wait(110);
    const r = await p.evaluate(() => {
      const e = document.querySelector('.flash');
      const v = !!e && e.getClientRects().length > 0;
      document.querySelectorAll('.flash').forEach(x => x.classList.remove('flash'));
      return v;
    });
    if (!r) bad.push(await p.evaluate(i => document.querySelectorAll('#help button.show')[i].parentNode.textContent.slice(0, 60), i));
  }
  ok('guide links ' + n, !bad.length, bad);
  await p.click('#help header button:text("Take the tour")');
  let c = 0,
    ttl = [];
  while ((await p.locator('#tourCard').isVisible()) && c < 20) {
    ttl.push(await p.textContent('#tourCard h4'));
    await p.click('#tourCard button.on');
    await t.wait(200);
    c++;
  }
  ok('tour', c === 13, ttl);
  let nn = [];
  for (const r of ['arrange', 'score', 'mix', 'deliver', 'lab']) {
    await t.room(r);
    const k = await p.locator('button.dagger:visible').count();
    for (let i = 0; i < k; i++) {
      await p.locator('button.dagger:visible').nth(i).click();
      nn.push(await p.textContent('#note h4'));
      await p.keyboard.press('Escape');
    }
  }
  ok('notes open', nn.length > 8, nn.join(', '));
});
