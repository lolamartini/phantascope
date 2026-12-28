const { go } = require('./harness.js');
go(async t => {
  const { p, ok } = t;
  await t.open();
  await p.click('#examplesBtn');
  const all = await p.$$eval('#examples [data-x]', b => b.map(x => x.dataset.x));
  await p.keyboard.press('Escape');
  ok('there are seven', all.length === 7, all);
  // the two longest are in examples-film.test.js
  for (const id of all.filter(x => x !== 'gold' && x !== 'canon')) await require('./example-check.js')(t, id);
});
