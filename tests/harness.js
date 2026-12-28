// Opens the built page (dist/Phantascope.html) in Chromium and gives each test a few helpers.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'out') + path.sep;
fs.mkdirSync(out, { recursive: true });

exports.out = out;
exports.speech = path.join(root, 'examples', 'audio', 'gold-2.mp3');
exports.clip = path.join(__dirname, 'clip.webm');

// eight seconds of a plain chord, as a 16-bit mono WAV
exports.music = () => {
  const rate = 44100,
    n = rate * 8,
    b = Buffer.alloc(44 + n * 2),
    file = `${out}music-${process.pid}.wav`;
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    b.writeInt16LE(Math.round((6000 * [220, 277.2, 329.6].reduce((a, f) => a + Math.sin((2 * Math.PI * f * i) / rate), 0)) / 1.5), 44 + i * 2);
  fs.writeFileSync(file, b);
  return file;
};

exports.go = async (test, width = 1600, height = 1000) => {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const p = await context.newPage();
  let failed = 0;
  const ok = (name, pass, extra) => {
    if (!pass) failed++;
    console.log(pass ? 'ok  ' : 'FAIL', name, pass || extra === undefined ? '' : JSON.stringify(extra));
  };
  p.setDefaultTimeout(12000);
  // without the native file pickers, saving becomes an ordinary download
  await p.addInitScript(() => {
    window.showSaveFilePicker = window.showDirectoryPicker = undefined;
  });
  p.on('pageerror', e => ok('no page errors', false, e.stack || e.message));
  const t = {
    p,
    ok,
    wait: ms => p.waitForTimeout(ms),
    st: () => p.textContent('#status'),
    room: async r => {
      await p.click(`#rooms [data-r=${r}]`);
      await p.waitForTimeout(300);
    },
    idle: async () => {
      await p.waitForTimeout(700);
      await p.waitForFunction(() => window.PHANTASCOPE && PHANTASCOPE.result && !PHANTASCOPE.busy, null, { timeout: 40000 });
    },
    open: async () => {
      await p.goto('file://' + path.join(root, 'dist', 'Phantascope.html'));
      await t.idle();
      // most tests are not about the first visit
      if (!exports.firstVisit && (await p.isVisible('#hello'))) await p.click('#hello .mini');
    },
  };
  try {
    await test(t);
  } catch (e) {
    ok('ran to the end', false, e.message.slice(0, 600));
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
};
