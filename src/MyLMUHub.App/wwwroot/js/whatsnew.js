// "What's new" (Home): the notes live in data/whatsnew.json, newest first: [{ v: '4.0.1', date: '2026-12-20', title, items: ['plain words', ...] }].
// After an update the first Home visit shows every version you missed as one scrolling list, newest first; seen = the app's version, kept in localStorage.
// A first start with nothing remembered shows the current version only. Pure functions (tests/js/whatsnew.test.js).
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {};
  function parts(v) { return String(v || '').split(/[.\-+]/).map(function (x) { return parseInt(x, 10) || 0; }); }
  // -1 / 0 / 1
  function cmp(a, b) { var x = parts(a), y = parts(b); for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; } return 0; }
  // the entries to show: newer than `seen`, up to `current`; nothing remembered (seen empty): the current version only. Newest first.
  function pick(notes, seen, current) {
    if (!Array.isArray(notes) || !current) return [];
    return notes.filter(function (n) { return n && n.v && cmp(n.v, current) <= 0 && (seen ? cmp(n.v, seen) > 0 : cmp(n.v, current) === 0); })
      .sort(function (a, b) { return cmp(b.v, a.v); });
  }
  P.whatsNew = { cmp: cmp, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = P.whatsNew;
})(typeof window !== 'undefined' ? window : globalThis);
