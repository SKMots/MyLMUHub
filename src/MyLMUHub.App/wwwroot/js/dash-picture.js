// A still drawing of the dashboard for the Race Control page: the boxes of a view (layout.json) in the colours of the theme (theme.js), with made-up numbers.
// One SVG text, drawn again only when the view or the theme changes: nothing in it is live, nothing moves. Pure (tests/js/rc.test.js).
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {};
  // what a dashboard that was never opened starts with (= layout.js defaultLayout, the test compares them) and the small boxes on the theme buttons
  var START = [{ type: 'leaderboard', x: 20, y: 20, w: 1523, h: 804 }, { type: 'cards', x: 1580, y: 20, w: 490, h: 445 }];
  var MINI = [{ type: 'leaderboard', x: 0, y: 0, w: 1600, h: 860 }, { type: 'track', x: 1620, y: 0, w: 916, h: 860 }, { type: 'fuel', x: 0, y: 880, w: 1260, h: 502 }, { type: 'tyres', x: 1280, y: 880, w: 1256, h: 502 }];
  var NAMES = ['N. Norvell', 'A. Bassi', 'B. Corvin', 'C. Dahl', 'D. Esposti', 'E. Ferro', 'F. Gale', 'A. Driver', 'B. Iwata', 'C. Juhl', 'D. Kessler', 'E. Lowry', 'S. Partner', 'K. Rookie'], ME = 7;
  var BARS = { session: [['POS', 'P8'], ['LEFT', '04:22:09'], ['LAP', 'L42']], laptimes: [['LAST', '01:51.2'], ['BEST', '01:50.6'], ['EST', '01:50.4']], delta: [['DELTA', '-0.311'], ['S1', '30.515'], ['S2', '-']],
    carinfo: [['BIAS', '54.2'], ['TC', '3'], ['ABS', '6'], ['MAP', '1']], trackcond: [['TRACK', '32°'], ['AIR', '22°'], ['ROAD', 'DRY']], prediction: [['FINISH', 'P6'], ['LAPS', '142']] };
  var TEXTURE = { carbon: 'M0 0h9v9h-9z M9 9h9v9h-9z', brushed: 'M0 4h18', scanlines: 'M0 3h18 M0 12h18', stripes: 'M-4 22L22 -4 M5 31L31 5', dots: 'M8 8h3v3h-3z', grid: 'M0 0h18 M0 0v18' };

  // widgets = [{ type, x, y, w, h, settings }], th = the saved theme, size = the canvas of that kind of screen (views.js canvasFor)
  function draw(widgets, th, size) {
    var T = P.theme, o = {}, W = size ? size.w : 2560, H = size ? size.h : 1440, s = '';
    T.themeOptions(th).forEach(function (x) { o[x.key] = x.type === 'bool' ? x.on : x.value; });
    var k = o.textSize / 100, R = Number(o.radius) || 0, font = (th && th.font) || (T.PRESETS[o.preset] || {}).font || 'Bahnschrift', col = function (c) { return T.themeValue(c, th); };
    function rect(x, y, w, h, c, r) { return '<rect x="' + Math.round(x) + '" y="' + Math.round(y) + '" width="' + Math.max(0, Math.round(w)) + '" height="' + Math.max(0, Math.round(h)) + '" rx="' + (r || 0) + '" fill="' + col(c) + '"/>'; }
    function text(x, y, px, c, t, end) { return '<text x="' + Math.round(x) + '" y="' + Math.round(y) + '" font-size="' + Math.round(px * k) + '" fill="' + col(c) + '"' + (end ? ' text-anchor="end"' : '') + '>' + t + '</text>'; }
    var DRAW = {
      leaderboard: function (x, y, w, h) {
        var n = Math.max(1, Math.min(NAMES.length, Math.floor((h - 90) / 62))), rh = (h - 90) / n, me = Math.min(ME, n - 1), t = text(x + 30, y + 50, 32, 'accent', 'GT3') + rect(x + 20, y + 68, w - 40, 3, 'accent');
        for (var i = 0; i < n; i++) {
          var top = y + 80 + i * rh, b = top + rh / 2 + 11;
          if (i === me) t += rect(x + 8, top, w - 16, rh, 'focusRow') + rect(x + 8, top, 7, rh, 'focusMark');
          if (o.look === 'chips') t += rect(x + 22, b - 34, 50, 44, 'panelDark', 8);
          t += text(x + 30, b, 32, 'white', i + 1) + text(x + 110, b, 32, 'white', i === me ? NAMES[ME] : NAMES[i]) + text(x + w - 40, b, 32, i % 3 ? 'green' : 'red', (i % 3 ? '-' : '+') + (i * 0.7 + 0.4).toFixed(1), 1);
          if (w > 700) t += text(x + w - 180 - (w > 1400 ? 320 : 0), b, 32, i ? 'white' : 'purple', '04:0' + i % 3 + '.' + (106 + i * 57), 1);
          if (w > 1400) t += text(x + w - 280, b, 32, 'white', '04:0' + (1 + i % 3) + '.' + (212 + i * 43), 1) + text(x + w * 0.42, b, 32, 've', (48 - i * 2) + '%', 1);
        }
        return t;
      },
      track: function (x, y, w, h) {
        var m = Math.min(w, h), cx = x + w / 2, cy = y + h / 2 + 20;
        return text(x + 26, y + 48, 28, 'white', 'TRACK') + '<path transform="translate(' + (cx - m * 0.42).toFixed(0) + ' ' + (cy - m * 0.36).toFixed(0) + ') scale(' + (m / 500).toFixed(3) + ')" d="M20 250C10 200 60 190 90 160C130 110 150 40 210 30C270 20 260 90 310 100C370 110 410 130 400 190C390 240 320 220 300 270C280 330 220 340 170 310C120 280 40 310 20 250Z" fill="none" stroke="' + col('track') + '" stroke-width="12"/>' +
          [[-0.2, -0.05, 'accent'], [0.1, -0.18, 'red'], [0.33, 0.02, 'green'], [0, 0.26, 'green']].map(function (d) { return '<circle cx="' + (cx + d[0] * m).toFixed(0) + '" cy="' + (cy + d[1] * m).toFixed(0) + '" r="' + (m * 0.02).toFixed(0) + '" fill="' + col(d[2]) + '"/>'; }).join('');
      },
      tyres: function (x, y, w, h) {
        return text(x + 24, y + 44, 24, 'label', 'TYRES') + [0, 1, 2, 3].map(function (i) {
          var a = x + 20 + (i % 2) * (w - 30) / 2, d = y + 64 + (i >> 1) * (h - 74) / 2, c = i === 1 ? 'yellow' : 'green';
          return rect(a, d, (w - 50) / 2, (h - 94) / 2, 'panelDark', R) + [0, 1, 2].map(function (j) { return rect(a + 18 + j * 18, d + 22, 13, (h - 94) / 2 - 44, c, 4); }).join('') + text(a + 90, d + 68, 40, c, (84 + i * 4) + '°');
        }).join('');
      },
      fuel: function (x, y, w, h) {
        return [['FUEL', '62.4 L', 'white', 'green', '3.12 L', '20.0'], ['ENERGY', '64%', 've', 've', '3.40%', '18.8']].map(function (f, j) {
          var a = x + 24 + j * (w - 30) / 2, e = (w - 70) / 2;
          return text(a, y + 44, 24, 'label', f[0]) + text(a, y + 106, 46, f[2], f[1]) + rect(a, y + 130, e, 18, 'panelDark') + rect(a, y + 130, e * 0.63, 18, f[3]) +
            (h > 270 ? text(a, y + 210, 22, 'label', 'AVERAGE') + text(a, y + 256, 36, 'white', f[4]) : '') + (h > 380 ? text(a, y + 320, 22, 'label', 'LAPS') + text(a, y + 366, 36, 'white', f[5]) : '');
        }).join('');
      },
      damage: function (x, y, w, h) {
        var a = y + h * 0.18, b = h * 0.72;
        return text(x + 24, y + 44, 24, 'label', 'DAMAGE') + rect(x + w * 0.12, a + b * 0.1, w * 0.32, b * 0.24, 'green', 20) + rect(x + w * 0.12, a + b * 0.68, w * 0.32, b * 0.2, 'green', 20) + rect(x + w * 0.16, a, w * 0.24, b, 'border', 40) + rect(x + w * 0.2, a + b * 0.36, w * 0.16, b * 0.32, 'carBody', 20) +
          ['92%', '81%', '100%'].map(function (t, j) { var c = j === 1 ? 'yellow' : 'green'; return text(x + w * 0.56, a + 50 + j * b * 0.32, 40, c, t) + rect(x + w * 0.56, a + 70 + j * b * 0.32, w * 0.36, 9, c); }).join('');
      },
      forecast: function (x, y, w, h) {
        return text(x + 24, y + 44, 24, 'label', 'WEATHER') + ['NOW', '+46m', '+118m', '+190m'].map(function (t, i) {
          var rh = (h - 76) / 4, a = y + 62 + i * rh; return rect(x + 14, a, w - 28, rh - 8, 'panelDark', R / 2) + text(x + 34, a + rh / 2 + 6, 28, 'white', t) + text(x + w - 34, a + rh / 2 + 6, 28, 'blue', (23 - i * 2) + '°', 1);
        }).join('');
      },
      relative: function (x, y, w, h) {
        var n = Math.max(1, Math.min(9, Math.floor((h - 70) / 58))), me = n >> 1, rh = (h - 76) / n, t = text(x + 24, y + 44, 24, 'label', 'RELATIVE');
        for (var i = 0; i < n; i++) { var a = y + 62 + i * rh, g = (me - i) * 2.4; if (i === me) t += rect(x + 14, a, w - 28, rh - 6, 'focusRow', R / 2); t += text(x + 34, a + rh / 2 + 8, 28, i === me ? 'accent' : 'white', NAMES[(ME - me + i + 14) % 14]) + (i === me ? '' : text(x + w - 34, a + rh / 2 + 8, 28, 'white', (g > 0 ? '+' : '') + g.toFixed(1), 1)); }
        return t;
      },
      pb: function (x, y, w, h) { return text(x + 26, y + 44, 24, 'label', 'BEST LAP EVER') + text(x + 26, y + 118, 64, 'purple', '02:20.150') + (h > 190 ? text(x + 26, y + 176, 28, 'white', 'LAST LAP') + text(x + w - 30, y + 176, 28, 'red', '+0.962', 1) : ''); },
      cards: function (x, y, w, h) { return text(x + 26, y + 80, 34, 'white', '+3.77') + text(x + w - 26, y + 80, 34, 'red', '2.16', 1) + rect(x + 16, y + h / 2, w - 32, 3, 'border') + text(x + 26, y + h - 60, 34, 'white', '-2.85') + text(x + w - 26, y + h - 60, 34, 'green', '2.04', 1); },
      twitch: function (x, y) { return text(x + 24, y + 44, 24, 'label', 'CHAT'); }
    };
    function bar(list, type) { return function (x, y, w, h) { return list.map(function (b, j) { var a = x + 24 + j * (w - 20) / list.length; return text(a, y + h * 0.32, Math.min(20, h * 0.2), 'label', b[0]) + text(a, y + h * 0.8, Math.min(38, h * 0.4), type === 'laptimes' || type === 'delta' ? 'green' : 'white', b[1]); }).join(''); }; }
    var tex = TEXTURE[o.texture], ink = col('white'), line = o.texture === 'carbon' || o.texture === 'dots' ? 'fill="' + ink + '"' : 'fill="none" stroke="' + ink + '" stroke-width="' + (o.texture === 'stripes' ? 6 : 2) + '"';
    (widgets || []).forEach(function (w) {
      var d = DRAW[w.type] || (BARS[w.type] && bar(BARS[w.type], w.type)); if (!d || (w.settings && w.settings.show && w.settings.show.float)) return;   // a floating one lies over the others and mostly shows only now and then
      var x = Number(w.x) || 0, y = Number(w.y) || 0, ww = Number(w.w) || 0, h = Number(w.h) || 0, box = '" x="' + x + '" y="' + y + '" width="' + ww + '" height="' + h + '" rx="' + R + '"';
      s += '<rect fill="' + col('panel') + '" stroke="' + col('border') + '" stroke-width="2' + box + '/>' + (tex ? '<rect fill="url(#dp-t)' + box + '/>' : '') + (o.strips ? rect(x + R, y, ww - 2 * R, 5, 'accent') : '') + d(x, y, ww, h);
    });
    var back = o.backdrop === 'dots' ? 'M0 0h3v3h-3z' : o.backdrop === 'grid' ? 'M0 0h40v2h-38v38h-2z' : '';
    return '<svg class="dash-pic" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + String(font).replace(/[^\w \-]/g, '') + ', Segoe UI, sans-serif" font-weight="600" role="img" aria-label="Drawing of this view">' +
      '<defs>' + (tex ? '<pattern id="dp-t" width="18" height="18" patternUnits="userSpaceOnUse"><path d="' + tex + '" ' + line + ' opacity=".07"/></pattern>' : '') + (back ? '<pattern id="dp-b" width="40" height="40" patternUnits="userSpaceOnUse"><path d="' + back + '" fill="' + ink + '" opacity=".12"/></pattern>' : '') + '</defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="' + col('bg') + '"/>' + (back ? '<rect width="' + W + '" height="' + H + '" fill="url(#dp-b)"/>' : '') + '<g transform="translate(12 12)">' + s + '</g></svg>';
  }
  P.dashPicture = { draw: draw, START: START, MINI: MINI };
  if (typeof module !== 'undefined') module.exports = P.dashPicture;
})(typeof window !== 'undefined' ? window : globalThis);
