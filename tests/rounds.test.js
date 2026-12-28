// What is played on each time round a loop lands in the right place, and a short retake only replaces the stretch it covers.
const { go } = require('./harness.js');
go(
  async t => {
    const { p, ok } = t;
    const F = (fn, a) => p.evaluate(fn, a);
    await p.addInitScript(() => {
      const was = AudioContext.prototype.resume;
      AudioContext.prototype.resume = function () {
        window.ctx = this;
        return was.call(this);
      };
      navigator.mediaDevices.getUserMedia = async () => {
        window.mic = ctx.createMediaStreamDestination();
        const hiss = ctx.createConstantSource(); // a real microphone is never completely silent
        hiss.offset.value = 0.0001;
        hiss.connect(mic);
        hiss.start();
        return mic.stream;
      };
      window.beep = (when, f) => {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        o.connect(mic);
        o.start(when);
        o.stop(when + 0.05);
      };
      window.begins = r =>
        PHANTASCOPE.audio
          .get(r.src)
          .L.arrayBuffer()
          .then(b => {
            const x = new Float32Array(b).subarray(Math.round(r.cutL * 44100));
            return x.findIndex(v => Math.abs(v) > 0.2) / 44100;
          });
    });
    await t.open();
    await p.click('#examplesBtn');
    await p.click('#examples [data-x=canon]');
    await p.waitForSelector('#exCard:not([hidden])', { timeout: 40000 });
    await p.click('#exCard [aria-label=Close]');
    await t.room('arrange');
    await p.click('#playFilm');
    await t.wait(500);
    await p.click('#playFilm');
    await F(() => (PHANTASCOPE.film.loop = { on: true, a: 3, b: 5 }));
    await p.click('#recBtn');
    await p.waitForFunction(() => PHANTASCOPE.pos > 3.1 && PHANTASCOPE.pos < 3.5);
    await F(() => {
      const zero = ctx.currentTime - PHANTASCOPE.pos + 3;
      [0.8, 1.2, 0.6].forEach((x, i) => beep(zero + i * 2 + x, 900));
    });
    await p.waitForFunction(() => /take 4 round/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
    await p.click('#recBtn');
    await p.waitForFunction(() => /recorded/.test(document.querySelector('#status').textContent));
    const at = await F(() => Promise.all(PHANTASCOPE.film.reels.filter(r => /^Take [123]$/.test(r.name)).map(begins)));
    ok('each time round holds what was played then', at.length === 3 && [0.8, 1.2, 0.6].every((x, i) => Math.abs(at[i] - x) < 0.06), at);
    // a long take on another track, then a short fix in the middle of it
    await F(() => (PHANTASCOPE.film.loop.on = false));
    await p.click('#heads .head >> nth=3');
    const go = async (a, b) => {
      const box = await p.locator('#arr').boundingBox();
      const pps = await F(() => parseFloat(document.querySelector('#arr .pk').style.width) / ((13 * 4 * 60) / 88));
      await p.mouse.click(box.x + pps * a, box.y + 10);
      await p.click('#recBtn');
      await p.waitForFunction(x => PHANTASCOPE.pos > x, b, { timeout: 15000 });
      await p.click('#recBtn');
      await p.waitForFunction(() => /recorded/.test(document.querySelector('#status').textContent));
    };
    const bar = (4 * 60) / 88;
    await go(bar * 2, bar * 2 + 5);
    await go(bar * 2 + 60 / 44, bar * 2 + 60 / 44 + 1.5);
    const S = await F(() =>
      PHANTASCOPE.film.reels
        .filter(r => r.track === 3 && r.take && !r.mute)
        .map(r => [r.name, r.b.patch.filmStart + r.cutL, r.b.patch.filmStart + r.b.patch.dur - r.cutR])
        .sort((a, b) => a[1] - b[1]),
    );
    ok(
      'a short retake replaces only its own stretch',
      S.length === 3 && S[0][0] === S[2][0] && S[1][0] !== S[0][0] && Math.abs(S[0][2] - S[1][1]) < 0.01 && Math.abs(S[1][2] - S[2][1]) < 0.01,
      S,
    );
  },
  1366,
  900,
);
