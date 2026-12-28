// Exporting a single sound asks for a name, and falls back to the sound's own name.
const { go } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  await p.addInitScript(() => {
    window.saved = [];
    window.showSaveFilePicker = async o => {
      window.saved.push(o.suggestedName);
      if (window.refuse) throw new DOMException('no', window.refuse);
      return { name: 'My own name.wav', createWritable: async () => ({ write: async b => window.saved.push(b.size), close: async () => {} }) };
    };
  });
  await t.open();
  await p.fill('#shelfName', 'Door in the fog');
  await p.keyboard.press('Tab');
  await t.idle();
  await p.click('#wav');
  await p.waitForFunction(() => /Saved as My own name/.test(document.querySelector('#status').textContent));
  const s = await p.evaluate(() => window.saved);
  ok('asks, with the sound named', s[0] === 'Door in the fog.wav' && s[1] > 100000, s);
  await p.evaluate(() => (window.refuse = 'AbortError'));
  await p.click('#wav');
  await p.waitForFunction(() => document.querySelector('#status').textContent === 'Not saved.');
  ok('cancelling saves nothing', true);
  await p.evaluate(() => (window.refuse = 'SecurityError'));
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#wav')]);
  ok('otherwise downloads under its own name', d.suggestedFilename() === 'Door in the fog.wav', d.suggestedFilename());
  await t.room('arrange');
  const words = await p.evaluate(() => document.body.innerText);
  ok('nobody is told they are making a film', !/play film|the film|deliver/i.test(words), words.match(/.{0,40}(play film|the film|deliver).{0,40}/i));
});
