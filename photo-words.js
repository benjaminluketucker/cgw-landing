// The words a screen reader says for a photo changed from Mission Control. The page already carries today's words;
// this only replaces the ones that were changed, after everything is on screen. Nothing moves. If it fails, nothing happens.
(function () {
  window.addEventListener('load', function () {
    fetch('/assets/website/words').then(function (r) { return r.ok ? r.json() : {}; }).then(function (words) {
      document.querySelectorAll('img[data-photo]').forEach(function (img) {
        var said = words[img.getAttribute('data-photo')];
        if (typeof said === 'string') img.alt = said;
      });
    }).catch(function () {});
  });
})();
