const { go, out, clip } = require('./harness.js'),
  { fill, fake } = require('./film-setup.js'),
  fs = require('fs');
go(async t => {
  const { p, ok } = t;
  await fake(p);
  await fill(t);
  await p.setInputFiles('input[accept="video/*"]', clip);
  await t.wait(800);
  ok('video on', await p.locator('video').isVisible());
  await p.keyboard.press('Control+s');
  await p.waitForFunction(() => /Project saved/.test(document.querySelector('#status').textContent));
  ok('dot gone', !(await p.locator('#saveFilm.unsaved').count()));
  const b = await p.evaluate(async () => {
    const k = Object.keys(FILES)[0],
      f = new FileReader();
    return new Promise(r => {
      f.onload = () => r(f.result.split(',')[1]);
      f.readAsDataURL(FILES[k]);
    });
  });
  fs.writeFileSync(out + 'test.phantascope', Buffer.from(b, 'base64'));
  await t.wait(900);
  await p.reload();
  await t.idle();
  await t.room('arrange');
  await t.wait(500);
  ok('video back after reload', await p.locator('video').isVisible());
  await p.click('#more summary');
  await p.click('#newProj');
  await t.idle();
  ok('new project', (await p.evaluate(() => PHANTASCOPE.film.reels.length)) === 1 && !(await p.locator('video').count()));
  await p.waitForTimeout(900);
  await p.reload();
  await t.idle();
  await p.click('#more summary');
  await p.click('#versionsBtn');
  await p.waitForSelector('.verlist button');
  ok('versions listed', (await p.locator('.verlist button').count()) >= 1, await p.locator('.verlist').innerText());
  await p.locator('.verlist button').first().click();
  await t.idle();
  ok(
    'version opened with sound',
    await p.evaluate(async () => {
      const T = await PHANTASCOPE.trackChunk(4, 3);
      return PHANTASCOPE.film.reels.length === 3 && !!T[0] && T[0].L.some(v => v > 0.1);
    }),
  );
  await p.setInputFiles('#patchFile', out + 'test.phantascope');
  await t.idle();
  await t.room('arrange');
  await t.wait(600);
  ok(
    'project file brings video',
    (await p.locator('video').isVisible()) && (await p.evaluate(() => PHANTASCOPE.film.reels.length)) === 3,
    await t.st(),
  );
  for (const k of ['fog', 'tide', 'moss', 'xray']) {
    await p.click('#more summary');
    await p.click(`#looks [data-look=${k}]`);
    await p.keyboard.press('Escape');
    await t.wait(250);
    await p.screenshot({ path: out + 'k-' + k + '.png' });
  }
  await t.room('lab');
  await p.click('#more summary');
  await p.click('#looks [data-look=fog]');
  await p.keyboard.press('Escape');
  await t.idle();
  await p.reload();
  await t.idle();
  ok('look remembered', (await p.evaluate(() => document.documentElement.dataset.look)) === 'fog');
});
