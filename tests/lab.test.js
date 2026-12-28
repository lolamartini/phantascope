const { go, out, clip } = require('./harness.js');
go(
  async t => {
    const { p, ok } = t;
    await t.open();
    const fin = () =>
      p.evaluate(() => {
        const r = PHANTASCOPE.result;
        let m = 0;
        for (const v of r.L) {
          if (!isFinite(v)) return -1;
          m = Math.max(m, Math.abs(v));
        }
        return +m.toFixed(2);
      });
    const sc = await p.$$eval('#scene option', o => o.map(x => x.value).filter(Boolean));
    const lv = [];
    for (const s of sc) {
      await p.selectOption('#scene', s);
      await t.idle();
      lv.push(await fin());
    }
    ok(
      'all scenes',
      lv.every(v => v > 0.3),
      lv,
    );
    await p.selectOption('#scene', 'Cellar door');
    await t.idle();
    await p.click('#seance');
    await t.idle();
    ok('séance', (await fin()) > 0.1, await t.st());
    await p.click('#back');
    await t.idle();
    await p.click('[data-tool=brush]');
    const o = await p.locator('#over').boundingBox();
    await p.mouse.move(o.x + 200, o.y + 150);
    await p.mouse.down();
    await p.mouse.move(o.x + 600, o.y + 90, { steps: 8 });
    await p.mouse.up();
    await t.idle();
    ok('paint', await p.evaluate(() => PHANTASCOPE.PC.empty === false));
    await p.keyboard.press('Control+z');
    await t.idle();
    await p.click('[data-tool=select]');
    const g = await p.evaluate(() => PHANTASCOPE.patch.layers.length);
    await p.locator('#add .chip').nth(8).click();
    await t.idle();
    await p.keyboard.press('Control+z');
    await t.idle();
    ok('undo in lab', (await p.evaluate(() => PHANTASCOPE.patch.layers.length)) === g);
    await p.locator('.ctl .auto').first().click();
    await t.idle();
    ok('lane', await p.locator('#laneBox').isVisible());
    await p.click('#laneRemove');
    await p.click('#shapeBtn');
    ok('shaper', await p.locator('#shapeBox').isVisible());
    await p.click('#shapeBtn');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#wav')]);
    ok('export packet', !!d);
    await p.click('#revealMix');
    await t.wait(400);
    ok('reveal', (await p.locator('#revealBar').isVisible()) && !(await p.locator('#filmBar').isVisible()));
    await p.click('#revealExit');
    await p.click('#playFilm');
    await t.wait(700);
    ok('plays', (await p.textContent('#playFilm')) === 'Stop');
    await p.click('#rooms [data-r=arrange]');
    await t.wait(300);
    ok('leaving stops packet', (await p.textContent('#playFilm')) === 'Play all');
  },
  1280,
  760,
);
