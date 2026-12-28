const { speech, music } = require('./harness.js');
exports.fill = async t => {
  const { p } = t;
  await t.open();
  await t.p.click('#shelfPut');
  await t.room('arrange');
  await p.locator('.head').nth(0).click();
  await p.setInputFiles('#audioFile', speech);
  await p.waitForFunction(() => PHANTASCOPE.film.reels.length === 2);
  await p.evaluate(() => PHANTASCOPE.suite.hush());
  await p.keyboard.press('Home');
  await p.locator('.head').nth(1).click();
  await p.setInputFiles('#audioFile', music());
  await p.waitForFunction(() => PHANTASCOPE.film.reels.length === 3);
  await t.idle();
};
exports.fake = async p =>
  p.addInitScript(() => {
    window.FILES = {};
    const mk = n => ({
      name: n,
      createWritable: async () => {
        const parts = [];
        return {
          write: async b => {
            parts.push(b instanceof Blob ? b : new Blob([b]));
          },
          close: async () => {
            FILES[n] = new Blob(parts);
          },
          abort: async () => {
            FILES[n] = 'aborted';
          },
        };
      },
    });
    window.showSaveFilePicker = async o => mk(o.suggestedName);
    window.showDirectoryPicker = async () => ({
      getFileHandle: async (n, o) => {
        if (!o && !FILES[n]) throw new Error('none');
        return mk(n);
      },
    });
    window.head = async n => {
      const b = FILES[n],
        v = new DataView(await b.slice(0, 80).arrayBuffer());
      return { size: b.size, ch: v.getUint16(22, true), rate: v.getUint32(24, true), tag: v.getUint16(20, true).toString(16) };
    };
    window.pcm = async (n, from, cnt) => {
      const h = await head(n),
        off = h.ch > 2 ? 68 : 44,
        b = new Uint8Array(await FILES[n].slice(off + from * h.ch * 3, off + (from + cnt) * h.ch * 3).arrayBuffer()),
        o = Array.from({ length: h.ch }, () => new Float32Array(cnt));
      for (let i = 0; i < cnt; i++)
        for (let c = 0; c < h.ch; c++) {
          const k = (i * h.ch + c) * 3;
          o[c][i] = (((b[k] | (b[k + 1] << 8) | (b[k + 2] << 16)) << 8) >> 8) / 8388608;
        }
      return o;
    };
  });
