// When an input will not open, the page says why, and still lets another one be chosen.
const { go } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  const F = (fn, a) => p.evaluate(fn, a);
  await p.addInitScript(() => {
    window.fault = ['NotReadableError', 'Could not start audio source'];
    const M = navigator.mediaDevices;
    M.enumerateDevices = async () => ['amp', 'laptop'].map(x => ({ kind: 'audioinput', deviceId: x, label: x }));
    M.getUserMedia = async c => {
      const id = c.audio.deviceId ? c.audio.deviceId.exact : 'amp';
      if (id === window.gone) throw new DOMException('', 'OverconstrainedError');
      if (id === 'amp' && window.fault) throw new DOMException(fault[1], fault[0]);
      const s = new AudioContext().createMediaStreamDestination().stream; // completely silent
      s.getAudioTracks()[0].getSettings = () => ({ deviceId: id });
      return s;
    };
  });
  await t.open();
  await t.room('arrange');
  await p.click('#recBtn');
  await t.wait(300);
  ok('a device that will not start is not called a refusal', /would not start/.test(await t.st()), await t.st());
  await p.click('#micSetup');
  const says = re => p.waitForFunction(r => new RegExp(r).test(document.querySelector('#inputDlg').textContent), re).then(() => true);
  const pick = '#inputDlg select';
  ok('the dialog says so too', await says('would not start'));
  const options = await p.locator(pick + ' option').allTextContents();
  ok('the inputs are still listed', options.join() === 'Choose an input,amp,laptop', options);
  await F(() => (fault = ['NotAllowedError', 'Permission denied by system']));
  await p.click('#inputDlg button:has-text("Try again")');
  ok('a block by the computer is told apart', await says('Your computer is blocking'));
  await F(() => (fault = ['NotAllowedError', 'Permission denied']));
  await p.click('#inputDlg button:has-text("Try again")');
  ok('a refusal by the browser is told apart', await says('beside the address bar'));
  await p.selectOption(pick, 'laptop');
  ok('another input can be chosen, and silence is noticed', await says('completely silent'));
  ok('the chosen input is shown', (await p.inputValue(pick)) === 'laptop' && !(await p.isVisible('#inputDlg button:has-text("Try again")')));
  await p.click('#inputDlg >> text=Done');
  await F(() => {
    fault = null;
    window.gone = 'laptop';
  });
  await p.click('#micSetup');
  await p.waitForFunction(() => document.querySelector('#inputDlg select').value);
  ok('an unplugged input falls back to another', (await p.inputValue(pick)) === 'amp');
});
