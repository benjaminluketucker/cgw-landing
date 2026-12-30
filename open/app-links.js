/* One public link resolver and one best-effort handoff per history entry. */
(function (root) {
  'use strict';
  if (!root.document || !root.location) return;
  const button = root.document.getElementById('open-app');
  if (!button) return;
  let destination;
  try {
    const url = new URL(root.location.href);
    if (url.origin !== 'https://coolgirlwears.app') return;
    const path = url.pathname.replace(/\/$/, '').replace(/\.html$/, '');
    if (path === '/open/weekly-edit') {
      const editions = url.searchParams.getAll('edition');
      if (!editions.length) destination = 'cgw://'; // Existing current-Weekly entry.
      else if (editions.length === 1 && /^[a-z0-9][a-z0-9._~-]{0,179}$/i.test(editions[0]) && !['.', '..'].includes(editions[0])) destination = 'cgw://week/' + editions[0];
    } else if (path === '/open/shop-the-feed') {
      const posts = url.searchParams.getAll('post');
      if (!posts.length) destination = 'cgw://shop-the-feed';
      else destination = root.CGWArticleLinks?.articleDestination('https://coolgirlwears.app/shop-the-feed' + url.search);
    } else if (path === '/open/discover') destination = 'cgw://discover';
    else destination = root.CGWArticleLinks?.articleDestination(url.href);
  } catch (_) { return; }
  if (!destination) return; // Never replace an invalid identity with Home.
  // The button's own address (CGW-5053). An edition, Shop the Feed and an article also have an address that the
  // installed app answers by itself: every build since 1.0.1 names that host. A tap on it opens the app on that
  // page with no question from the browser, and where no app catches it the server there passes her on to the
  // App Store. She taps one button either way and never reads the address. Every other page keeps the app's own name.
  let tap;
  try {
    const page = /^cgw:\/\/(week\/[a-z0-9][a-z0-9._~-]{0,179}|shop-the-feed|article\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\?articleSource=(?:shop_the_feed|weekly_edit|guide|premium))?)$/i.exec(destination);
    if (page) {
      const from = new URL(root.location.href).searchParams.getAll('utm_source');
      const source = from.length === 1 && /^[a-z]{1,24}$/.test(from[0]) ? '&utm_source=' + from[0] : '';
      tap = 'https://free.coolgirlwears.app/' + page[1] + (page[1].includes('?') ? '&' : '?') + 'cgwAction=store' + source;
    }
  } catch (_) { tap = undefined; }
  button.setAttribute('href', tap || destination);
  const banner = root.document.querySelector('meta[name="apple-itunes-app"]');
  if (banner) banner.setAttribute('content', 'app-id=6812481375, app-argument=' + destination);
  const isiOS = /iPhone|iPad|iPod/.test(root.navigator.userAgent) ||
    (root.navigator.platform === 'MacIntel' && root.navigator.maxTouchPoints > 1);
  if (!isiOS) return;
  button.hidden = false;
  // A page whose button opens the app by itself does not also call the app's own name when it opens (CGW-5053).
  // On a phone without the app that call raised an error box before she could read the page; with the app it was
  // the browser's question. One tap on the button now does both jobs. Every other page calls once, as before.
  if (tap) return;
  if (root.document.visibilityState !== 'visible' || root.document.prerendering) return;
  // Mark before navigation. Refresh/back/return cannot cause a launch loop.
  // If history is unavailable, keep the explicit Open link instead.
  try {
    const state = root.history.state;
    if (state?.cgwAppHandoff === destination) return;
    if (state !== null && (typeof state !== 'object' || Array.isArray(state))) return;
    root.history.replaceState({ ...state, cgwAppHandoff: destination }, '');
    root.location.assign(destination);
  } catch (_) { /* Browser may require the retained Open tap. */ }
}(typeof window === 'undefined' ? globalThis : window));
