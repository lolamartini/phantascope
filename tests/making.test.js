const { go, out, clip } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  await t.open();
  const F = f => p.evaluate(f),
    R = () => F(() => PHANTASCOPE.film.reels.map(r => [r.name, !!r.loose, +(r.b.patch.filmStart + (r.cutL || 0)).toFixed(2), r.track]));
  ok('starts in lab, shelf, no timeline', (await p.locator('#shelf').isVisible()) && !(await p.locator('#filmBar').isVisible()) && (await R())[0][1]);
  await p.click('#playFilm');
  await t.wait(700);
  ok(
    'dock plays the sound',
    (await p.textContent('#playFilm')) === 'Stop' && /^0:00\.[4-9]/.test(await p.textContent('#tcNow')),
    await p.textContent('#tcNow'),
  );
  await p.click('#playFilm');
  await p.click('#shelfNew');
  await t.idle();
  ok(
    'new sound',
    (await R())[1][1] && (await p.locator('#layers .strip').count()) === 1 && (await p.locator('#shelfList .card2').count()) === 2,
    await R(),
  );
  await p.fill('#shelfName', 'Dread');
  await p.press('#shelfName', 'Enter');
  await p.click('#shelfDup');
  await t.idle();
  ok('duplicate', (await R()).length === 3 && (await R())[2][0] === 'Dread copy');
  await p.click('#shelfDel');
  await t.idle();
  ok('delete', (await R()).length === 2, await t.st());
  await p.click('#undoAll');
  await t.idle();
  ok('undo delete', (await R()).length === 3, await R());
  await p.locator('.card2').nth(2).click();
  await t.idle();
  await p.click('#shelfDel');
  await t.idle();
  await p.locator('.card2').nth(0).click();
  await t.idle();
  ok('open from shelf', (await F(() => PHANTASCOPE.film.cur)) === 0);
  await p.click('#shelfPut');
  await t.idle();
  ok('put in film', !(await R())[0][1] && (await R())[0][2] === 0, await t.st());
  await p.locator('.card2').nth(1).click();
  await t.idle();
  await p.click('#shelfScore');
  await t.idle();
  ok('score on shelf', (await R())[2][1] && (await p.locator('.card2').count()) === 3);
  const w = await p.locator('.rollwrap').boundingBox();
  for (let i = 0; i < 4; i++) {
    await p.mouse.click(w.x + 100 + i * 110, w.y + 260 - i * 20);
    await t.wait(80);
  }
  await t.idle();
  await p.click('#playFilm');
  await t.wait(900);
  ok(
    'dock plays score',
    (await p.textContent('#playFilm')) === 'Stop' && (await p.textContent('#tcNow')) !== '0:00.0',
    await p.textContent('#tcNow'),
  );
  await p.keyboard.press('Space');
  await t.wait(100);
  ok('stops', (await p.textContent('#playFilm')) === 'Play score');
  await t.room('arrange');
  ok(
    'timeline + tray',
    (await p.locator('#filmBar').isVisible()) && !(await p.locator('#shelf').isVisible()) && (await p.locator('#tray .chip').count()) === 2,
  );
  const c = await p.locator('#tray .chip').nth(0).boundingBox(),
    l = await p.locator('.lane').nth(2).boundingBox();
  await p.mouse.move(c.x + 20, c.y + 10);
  await p.mouse.down();
  await p.mouse.move(l.x + 700, l.y + 20, { steps: 6 });
  await p.mouse.up();
  await t.wait(300);
  ok('drag to track', !(await R())[1][1] && (await R())[1][3] === 2 && (await R())[1][2] > 5, await R());
  await p.keyboard.press('Home');
  await p.locator('#tray .chip').click();
  await t.wait(200);
  ok('click places at line', !(await R())[2][1] && (await R())[2][2] === 0 && !(await p.locator('#tray').isVisible()));
  await p.locator('.pk', { hasText: 'Dread' }).click({ position: { x: 40, y: 25 } });
  await p.keyboard.press('Delete');
  await t.wait(300);
  ok('delete returns to shelf', (await R())[1][1], await t.st());
  await p.keyboard.press('Control+z');
  await t.wait(500);
  ok('undo', !(await R())[1][1]);
  await p.locator('.pk', { hasText: 'Dread' }).click({ position: { x: 40, y: 25 } });
  await p.keyboard.press('d');
  await t.wait(300);
  ok('dup', (await R()).length === 4);
  await p.keyboard.press('Delete');
  await t.wait(300);
  ok('copy really deleted', (await R()).length === 3 && !(await R())[1][1]);
  await p.click('#playFilm');
  await t.wait(900);
  ok('film plays', await F(() => PHANTASCOPE.playing));
  await t.room('lab');
  ok('film stops when making', !(await F(() => PHANTASCOPE.playing)));
  await p.locator('.card2').nth(1).click();
  await t.idle();
  await p.click('#shelfPut');
  ok('show in film', (await F(() => document.body.dataset.room)) === 'arrange');
  await t.room('lab');
  await p.click('#revealMix');
  await t.wait(300);
  ok('reveal: play visible, shelf not', (await p.locator('#playFilm').isVisible()) && !(await p.locator('#shelf').isVisible()));
  await p.click('#playFilm');
  await t.wait(500);
  await p.click('#revealExit');
  await p.click('#seance');
  await t.idle();
  for (const n of ['Resonator', 'Harmonograph', 'Bifurcation']) await p.locator('#add .chip', { hasText: n }).click();
  await t.idle();
  const d = await F(() => [...document.querySelectorAll('.strip h3')].map(h => [h.firstChild.textContent, h.offsetHeight]));
  ok(
    'daggers on the line',
    d.every(x => x[1] < 32),
    d,
  );
  await p.evaluate(() => scrollTo(0, 700));
  await t.wait(1200);
  const a = await R();
  await p.reload();
  await t.idle();
  ok('survives reload', JSON.stringify(a) === JSON.stringify(await R()));
});
