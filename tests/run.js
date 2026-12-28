// Runs every *.test.js here, a few at a time. Name some to run only those: node tests/run.js score film
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const want = process.argv.slice(2);
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && (!want.length || want.some(w => f.startsWith(w))));
let bad = 0;
const next = () => {
  const f = files.shift();
  if (!f) return null;
  return new Promise(done => {
    let text = '';
    const c = spawn(process.execPath, [path.join(__dirname, f)]);
    c.stdout.on('data', d => (text += d));
    c.stderr.on('data', d => (text += d));
    c.on('close', code => {
      const fails = text.split('\n').filter(l => l.startsWith('FAIL'));
      if (code) bad++;
      console.log(`${code ? 'FAIL' : 'ok  '} ${f} (${(text.match(/^ok /gm) || []).length} passed)`);
      if (code) console.log((fails.length ? fails.join('\n') : text).replace(/^/gm, '     '));
      done();
    });
  }).then(next);
};
Promise.all([1, 2, 3, 4].map(next)).then(() => {
  console.log(bad ? `${bad} failed` : 'All passed');
  process.exitCode = bad ? 1 : 0;
});
