// Playing and recording one part while the rest of the song plays around it.
const { go } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  await t.open();
  await p.click('#examplesBtn');
  await p.click('#examples [data-x=canon]');
  await p.waitForSelector('#exCard:not([hidden])', { timeout: 40000 });
  await p.click('#exCard [aria-label=Close]');
  await t.room('score');
  await p.click('#shelfList .card2:has-text("Bass")');
  await t.wait(300);
  const sum = await p.evaluate(async () => {
    const S = PHANTASCOPE.suite,
      F = PHANTASCOPE.film,
      id = F.reels.find(r => r.name === 'Bass').id,
      rms = x => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
    const all = await S.renderRange(6, 4, { ch: 2 }),
      rest = await S.renderRange(6, 4, { ch: 2, skip: id }),
      early = await S.renderRange(1, 3, { ch: 2 }),
      early2 = await S.renderRange(1, 3, { ch: 2, skip: id });
    return { bass: rms(all[0].map((v, i) => v - rest[0][i])), rest: rms(rest[0]), before: rms(early[0].map((v, i) => v - early2[0][i])) };
  });
  ok('the song without the bass is the song minus the bass', sum.bass > 0.01 && sum.rest > 0.01 && sum.before < 1e-4, sum);
  const T0 = Date.now();
  await p.click('#playFilm');
  await p.waitForFunction(() => PHANTASCOPE.suite.sounding && PHANTASCOPE.suite.at > 0.2);
  console.log('     song starts after', Date.now() - T0, 'ms');
  ok('plays with the song', (await p.getAttribute('#withSong', 'aria-pressed')) === 'true');
  await p.click('#withSong');
  await t.wait(600);
  ok('switching to the part alone keeps the place', await p.evaluate(() => PHANTASCOPE.suite.sounding && PHANTASCOPE.suite.at > 0.7));
  await p.click('#withSong');
  await p.click('#playFilm');
  await p.click('text=Play live');
  await p.fill('#fromBar', '5');
  await p.keyboard.press('Tab');
  await p.click('#midiBar label:has-text("Keep old notes")');
  const before = await p.evaluate(() => PHANTASCOPE.film.reels.find(r => r.name === 'Bass').score.notes);
  await p.click('text=Record my notes');
  await p.waitForFunction(() => /^Recording/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
  ok(
    'starts at bar five',
    await p.evaluate(() => Math.abs(PHANTASCOPE.suite.at - (16 * 60) / 88) < 0.25),
    await p.evaluate(() => PHANTASCOPE.suite.at),
  );
  await t.wait(300);
  await p.keyboard.down('a');
  await t.wait(250);
  await p.keyboard.up('a');
  await t.wait(900);
  await p.keyboard.press('Space');
  await p.waitForFunction(() => /recorded and picked/.test(document.querySelector('#status').textContent));
  const after = await p.evaluate(() => PHANTASCOPE.film.reels.find(r => r.name === 'Bass').score.notes),
    one = after.filter(n => n.p === 36 && n.t < 20);
  ok('one new note after bar five', one.length === 1 && one[0].t >= 16 && one[0].t < 19, one);
  const gone = before.length - (after.length - 1);
  ok('only the stretch played over is replaced', gone >= 2 && gone < 14 && after.some(n => n.t > 40), { gone, before: before.length });
  await t.wait(1500);
  await p.click('#undoAll');
  await t.wait(500);
  const undone = await p.evaluate(() => PHANTASCOPE.film.reels.find(r => r.name === 'Bass').score.notes.length);
  ok('one undo brings the old line back', undone === before.length, { undone, before: before.length });
  await p.click('text=Record guitar or voice');
  await p.waitForFunction(() => /^Recording/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
  await t.wait(900);
  await p.keyboard.press('Space');
  await p.waitForFunction(() => /^Take 1 is recorded/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
  const at = await p.evaluate(() => {
    const r = PHANTASCOPE.film.reels.find(r => r.name === 'Take 1');
    return r.b.patch.filmStart + r.cutL;
  });
  ok('a guitar take lands at bar five', Math.abs(at - (16 * 60) / 88) < 0.05, at);
});
