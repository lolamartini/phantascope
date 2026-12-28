const { go } = require('./harness.js');
go(async t => {
  await t.open();
  for (const id of ['canon', 'gold']) await require('./example-check.js')(t, id);
  // what was open before is kept
  await t.p.click('#more summary');
  await t.p.click('#versionsBtn');
  await t.p.waitForSelector('.verlist button');
  t.ok('earlier work is kept', (await t.p.locator('.verlist button').count()) >= 1);
});
