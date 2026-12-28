// Opens one example, follows every "Show me" on its card, and plays it.
module.exports = async (t, id) => {
  const { p, ok } = t;
  await p.click('#examplesBtn');
  await p.click(`#examples [data-x=${id}]`);
  await p.waitForSelector('#exCard:not([hidden])', { timeout: 50000 });
  await t.idle();
  const silent = await p.evaluate(() => PHANTASCOPE.film.reels.filter(r => !r.loose && !PHANTASCOPE.audio.get(r.src || r.id)).map(r => r.name));
  ok(id + ' opens with sound', !silent.length, silent);
  const jump = p.locator('#exCard .primary');
  if (await jump.count()) {
    await jump.click();
    await t.wait(400);
  }
  const n = await p.locator('#exCard .show').count(),
    missed = [];
  for (let i = 0; i < n; i++) {
    await p.evaluate(() => document.querySelectorAll('.flash').forEach(e => e.classList.remove('flash')));
    await p.locator('#exCard .show').nth(i).click();
    await t.wait(150);
    if (
      !(await p.evaluate(() => {
        const e = document.querySelector('.flash');
        return !!e && e.getClientRects().length > 0;
      }))
    )
      missed.push(i + 1);
  }
  ok(`${id}: ${n} "Show me" links`, n > 0 && !missed.length, missed);
  await p.click('#playFilm');
  await p.waitForFunction(() => /Stop/.test(document.querySelector('#playFilm').textContent), null, { timeout: 15000 });
  await t.wait(400);
  ok(id + ' plays', /Stop/.test(await p.textContent('#playFilm')));
  await p.click('#playFilm');
};
