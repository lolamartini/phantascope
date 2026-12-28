// The small things: the space bar, starting anywhere, copying notes, quick edits, MIDI files, input set-up, naming, bars and looping.
const { go, out } = require('./harness.js');
const fs = require('fs');
go(
  async t => {
    const { p, ok } = t;
    const sounding = () => p.evaluate(() => PHANTASCOPE.suite.sounding);
    const bass = () => p.evaluate(() => PHANTASCOPE.film.reels.find(r => r.name === 'Bass').score.notes);
    const quiet = () => p.waitForFunction(() => PHANTASCOPE.film.reels.every(r => !r.stale) && !PHANTASCOPE.busy);
    await t.open();
    // naming stems and sounds
    await p.click('#stems');
    await p.fill('#stemsDlg input', 'My cave');
    const files = [];
    p.on('download', d => files.push(d.suggestedFilename()));
    await p.click('#stemsDlg button.primary');
    for (let i = 0; i < 100 && files.length < 2; i++) await t.wait(100);
    ok('stems take the name you give', files.join() === 'My cave - bed.wav,My cave - pictures.wav', files);
    await t.idle();

    await p.click('#examplesBtn');
    await p.click('#examples [data-x=canon]');
    await p.waitForSelector('#exCard:not([hidden])', { timeout: 40000 });
    await p.click('#exCard [aria-label=Close]');
    await t.room('score');
    await p.click('#shelfList .card2:has-text("Bass")');
    await t.wait(300);
    ok('no spare sound on the shelf', (await p.locator('#shelfList .card2').count()) === 4);
    // space after a click plays, and does not press the button again
    await p.click('text=Loop >> visible=true');
    await p.click('text=Loop >> visible=true');
    await p.selectOption('[aria-label=Grid]', '1/16');
    const bars = await p.locator('#bars').boundingBox();
    const barW = bars.width / 13;
    await p.mouse.click(bars.x + barW * 6.5, bars.y + 8);
    ok('clicking a bar moves the start', Math.abs((await p.evaluate(() => PHANTASCOPE.suite.at)) - (24 * 60) / 88) < 0.01);
    await p.keyboard.press('Space');
    await p.waitForFunction(() => PHANTASCOPE.suite.sounding);
    const at = await p.evaluate(() => PHANTASCOPE.suite.at);
    ok('Space plays from that bar', at > 16.3 && at < 17.5, at);
    // an edit while the song plays
    await p.click('text=Pick all');
    const t0 = Date.now();
    await p.keyboard.press('ArrowUp');
    await quiet();
    await p.waitForFunction(() => PHANTASCOPE.suite.sounding);
    const place = await p.evaluate(() => PHANTASCOPE.suite.at);
    ok('an edit keeps playing where it was', Math.abs(place - at - (Date.now() - t0) / 1000) < 1.5, [at, place]);
    await p.keyboard.press('ArrowDown');
    await quiet();
    const apart = await p.evaluate(async () => {
      const S = PHANTASCOPE.suite,
        id = PHANTASCOPE.film.reels.find(r => r.name === 'Bass').id,
        [a, b, c] = await Promise.all([{}, { skip: id }, { only: id }].map(o => S.renderRange(14, 4, { ch: 2, ...o })));
      return a[0].reduce((m, v, i) => Math.max(m, Math.abs(v - b[0][i] - c[0][i])), 0);
    });
    ok('the song and the part add up to the whole', apart < 1e-4, apart);
    await p.keyboard.press('Space');
    ok('Space stops', !(await sounding()));
    // copy and paste
    const n0 = (await bass()).length;
    await p.keyboard.press('Control+a');
    await p.keyboard.press('Control+x');
    ok('cut', (await bass()).length === 0);
    await p.mouse.click(bars.x + barW * 2.5, bars.y + 8);
    await p.keyboard.press('Control+v');
    const back = await bass();
    ok('paste lands in the bar clicked', back.length === n0 && Math.min(...back.map(n => n.t)) === 8, [n0, back.length]);
    // timing
    await p.evaluate(() => {
      for (const n of PHANTASCOPE.film.reels.find(r => r.name === 'Bass').score.notes) n.t += 0.06;
    });
    await p.selectOption('[aria-label="Transform notes"]', 'Tidy the timing');
    ok(
      'timing can be tidied afterwards',
      (await bass()).every(n => Math.abs(n.t * 4 - Math.round(n.t * 4)) < 1e-6),
    );
    await quiet();
    // MIDI out and in again
    const get = async sel => {
      const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]);
      await d.saveAs(out + d.suggestedFilename());
      return out + d.suggestedFilename();
    };
    const all = await get('#midiFiles >> text=Save every part');
    ok('a MIDI file is written', fs.readFileSync(all).toString('latin1', 0, 4) === 'MThd' && /All parts\.mid$/.test(all));
    const was = await p.evaluate(() =>
      PHANTASCOPE.film.reels.filter(r => r.kind === 'score').map(r => [r.name, r.score.inst, r.score.notes.length].join()),
    );
    await p.click('#newProj', { force: true }).catch(() => {});
    await p.evaluate(() => document.querySelector('#newProj').click());
    await t.idle();
    await p.setInputFiles('#patchFile', all);
    await p.waitForFunction(() => PHANTASCOPE.film.reels.filter(r => r.kind === 'score').length === 4);
    const now = await p.evaluate(() =>
      PHANTASCOPE.film.reels.filter(r => r.kind === 'score').map(r => [r.name, r.score.inst, r.score.notes.length].join()),
    );
    ok(
      'and reads back the same',
      was.join('|') === now.join('|') && (await p.evaluate(() => PHANTASCOPE.film.reels.find(r => r.kind).score.bpm)) === 88,
      [was, now],
    );
    await p.waitForFunction(() => PHANTASCOPE.film.reels.every(r => r.loose || PHANTASCOPE.audio.has(r.id)));
    // bars, beats and a loop in Arrange
    await p.click('#tempoBtn');
    ok(
      'the timeline takes its tempo from the music',
      (await p.inputValue('#tempoBox [aria-label=Tempo]')) === '88' && (await p.locator('#arr .barline.bar').count()) > 10,
    );
    const arr = await p.locator('#arr').boundingBox();
    const pps = await p.evaluate(() => parseFloat(document.querySelectorAll('#arr .pk')[0].style.width) / ((13 * 4 * 60) / 88));
    const bar = (4 * 60) / 88;
    await p.mouse.click(arr.x + pps * bar * 4 + 4, arr.y + 10);
    ok('the white line snaps to a bar', Math.abs((await p.evaluate(() => PHANTASCOPE.pos)) - bar * 4) < 1e-6);
    await p.evaluate(() => PHANTASCOPE.sel.clear());
    await p.click('#loopFilm');
    await p.evaluate(() => (PHANTASCOPE.film.loop.b = PHANTASCOPE.film.loop.a + 1.2));
    const L = await p.evaluate(() => PHANTASCOPE.film.loop);
    await p.keyboard.press('Space');
    await p.waitForFunction(() => PHANTASCOPE.playing);
    const seen = await p.evaluate(async () => {
      const o = [];
      for (let i = 0; i < 70; i++) {
        o.push(PHANTASCOPE.pos);
        await new Promise(r => setTimeout(r, 50));
      }
      return o;
    });
    const turns = seen.filter((x, i) => i && x < seen[i - 1] - 0.5).length;
    ok('the loop goes round and stays inside', turns >= 2 && seen.every(x => x > L.a - 0.2 && x < L.b + 0.05), [
      turns,
      L,
      Math.min(...seen),
      Math.max(...seen),
    ]);
    await p.keyboard.press('Space');
    // choosing an input, and its level
    await p.click('#micSetup');
    await p.waitForFunction(() => +document.querySelector('#inputDlg .level').dataset.db > -60);
    ok('the input dialog lists devices and shows a level', (await p.locator('#inputDlg option').count()) > 0);
    await p.screenshot({ path: out + 'input.png' });
    await p.click('#inputDlg >> text=Done');
  },
  1600,
  1000,
);
