// CGW-2493: the two email hand-off pages count one arrival, before they open the app.
// The script itself is served by the Free app server and tested there
// (scripts/test-smart-email-arrivals.mjs); this holds the website's side of it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const TAG = '<script src="/assets/smart-links/email-arrival.js" defer></script>';
test('the Weekly Edit and Shop the Feed pages load the arrival script before the hand-off to the app', () => {
  for (const page of ['weekly-edit', 'shop-the-feed']) {
    const html = read('open/' + page + '.html');
    assert.equal(html.split(TAG).length, 2, page);
    assert.ok(html.indexOf(TAG) < html.indexOf('/open/app-links.js'), page);
  }
});
test('the script and its count go to the Free app server through addresses the website already forwards', () => {
  const config = JSON.parse(read('vercel.json')), to = source => config.rewrites.find(rule => rule.source === source)?.destination;
  assert.equal(to('/assets/smart-links/:path*'), 'https://free.coolgirlwears.app/assets/smart-links/:path*');
  assert.equal(to('/api/smart-article-link'), 'https://free.coolgirlwears.app/api/smart-article-link');
  const policy = config.headers.find(rule => rule.source === '/(.*)').headers.find(header => header.key === 'Content-Security-Policy').value;
  assert.match(policy, /default-src 'self'/); assert.match(policy, /script-src 'self'/); assert.doesNotMatch(policy, /connect-src/);
});
