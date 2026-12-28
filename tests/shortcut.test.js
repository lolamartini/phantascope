// The desktop shortcut's updater picks the newest complete copy from Downloads. Needs PowerShell (pwsh); set PWSH to its path, or this is skipped.
const { execFileSync, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ps = process.env.PWSH || 'pwsh', script = path.join(__dirname, '..', 'windows', 'open.ps1');
if (spawnSync(ps, ['-NoProfile', '-Command', '1'], { env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: '1' } }).error) { console.log('ok   skipped: PowerShell is not here'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phantascope-')), app = path.join(dir, 'app'), dl = path.join(dir, 'Down loads'); fs.mkdirSync(app); fs.mkdirSync(dl); let bad = 0;
const page = (v, cut) => `<!DOCTYPE html>\n<html>\n<head>\n${v ? `<meta name="phantascope-built" content="${v}">\n` : ''}<title>Phantascope</title>\n${'x'.repeat(150000)}${cut ? '' : '</html>\n'}`, put = (f, t) => { fs.mkdirSync(path.dirname(path.join(dl, f)), { recursive: true }); fs.writeFileSync(path.join(dl, f), t); };
const run = () => execFileSync(ps, ['-NoProfile', '-File', script, '-Folder', app, '-Downloads', dl, '-Check'], { env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: '1' } }).toString().trim(), installed = () => (/content="(\d+)"/.exec(fs.readFileSync(path.join(app, 'Phantascope.html'), 'utf8')) || [])[1];
const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c ? '' : x); if (!c) bad++; };
fs.writeFileSync(path.join(app, 'Phantascope.html'), page('202612280700'));
run(); ok('nothing new leaves it alone', installed() === '202612280700');
put('Phantascope_5.html', page('')); put('Phantascope.html', page('202612250000')); run(); ok('older copies are ignored, even if downloaded later', installed() === '202612280700');
put('Phantascope (7).html', page('203001010000', true)); run(); ok('a half-finished download is ignored', installed() === '202612280700');
put('Phantascope_8.html', page('202701020000')); put('Phantascope_9.html', page('202701010000')); run(); ok('the newest one is installed', installed() === '202701020000', installed());
put('Phantascope-for-Windows (2)/Phantascope/Phantascope.html', page('202702020000')); run(); ok('so is one inside an extracted zip', installed() === '202702020000', installed());
ok('Downloads is left as it was', fs.readdirSync(dl).length === 6 && !fs.existsSync(path.join(app, 'new.html')), fs.readdirSync(dl));
fs.copyFileSync(path.join(__dirname, '..', 'dist', 'Phantascope.html'), path.join(dl, 'Phantascope_real.html')); fs.writeFileSync(path.join(app, 'Phantascope.html'), 'old'); fs.rmSync(path.join(dl, 'Phantascope-for-Windows (2)'), { recursive: true }); fs.rmSync(path.join(dl, 'Phantascope_8.html')); fs.rmSync(path.join(dl, 'Phantascope_9.html')); run();
ok('a real build is recognised', fs.readFileSync(path.join(app, 'Phantascope.html')).equals(fs.readFileSync(path.join(__dirname, '..', 'dist', 'Phantascope.html'))));
fs.rmSync(dir, { recursive: true }); process.exitCode = bad ? 1 : 0;
