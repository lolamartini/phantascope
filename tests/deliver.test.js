const { go, out, clip } = require('./harness.js'),
  { fill, fake } = require('./film-setup.js'),
  fs = require('fs');
go(async t => {
  const { p, ok } = t;
  p.on('dialog', d => d.accept());
  await fake(p);
  await fill(t);
  await p.evaluate(() => {
    const f = PHANTASCOPE.film;
    f.mix.format = '5.1';
    f.tracks[3].back = 1;
    f.tracks[1].fx = [PHANTASCOPE_MIX(44100).fx('echo')];
    f.tracks[1].send = -14;
  });
  await t.room('mix');
  await t.room('deliver');
  await p.selectOption('#target', { index: 3 });
  await p.fill('#filmTitle', 'Test');
  await p.check('#wantStems');
  await p.click('#exportFilm');
  await p.waitForFunction(() => /exported|failed/i.test(document.querySelector('#status').textContent), null, { timeout: 60000 });
  console.log((await p.textContent('#roomDeliver .wide')).slice(0, 300));
  const r = await p.evaluate(async () => {
    const o = {};
    for (const n in FILES) o[n] = await head(n);
    const N = 200000,
      w = await pcm('Test 5.1.wav', 48000 * 5, N),
      st = await Promise.all(['Dialogue', 'Music', 'Ambience'].map(q => pcm('Test 5.1 - ' + q + '.wav', 48000 * 5, N)));
    let e = 0;
    for (let c = 0; c < 6; c++) for (let i = 0; i < N; i++) e = Math.max(e, Math.abs(w[c][i] - st.reduce((a, x) => a + x[c][i], 0)));
    return { o, e };
  });
  ok('files', Object.keys(r.o).length === 5, r.o);
  ok('stem files add up', r.e < 1e-5, r.e);
  for (const n of ['Test 5.1.wav', 'Test stereo.wav']) {
    const b = await p.evaluate(async n => {
      const f = new FileReader();
      return new Promise(r => {
        f.onload = () => r(f.result.split(',')[1]);
        f.readAsDataURL(FILES[n]);
      });
    }, n);
    fs.writeFileSync(out + 'x-' + n, Buffer.from(b, 'base64'));
  }
  await p.uncheck('#wantStems');
  await p.evaluate(() => {
    PHANTASCOPE.film.tracks[0].gain = -3;
  });
  await p.click('#exportFilm');
  await p.waitForFunction(() => /^Writing/.test(document.querySelector('#status').textContent));
  await p.click('text=Cancel');
  await p.waitForFunction(() => /Cancelled|exported/.test(document.querySelector('#status').textContent));
  ok('cancel', /Cancelled/.test(await t.st()), await p.evaluate(() => String(FILES['Test 5.1.wav']).slice(0, 20)));
});
