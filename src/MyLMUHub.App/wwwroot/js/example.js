// The example lap: a made-up track and car, worked out here (nobody's real lap), so a new user can try the lap viewer before driving (sessions.html#example=1, lap.js
// ctx.example) and see its speed graph on Home and on the empty pages. Each lap drives the same track with its own mistakes: a corner taken slower (grip), braked
// for earlier (brake), left later (power). The numbers come out of that, nothing is typed in. Tested in tests/js/example.test.js.
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {}, V = P.lapView, U = P.potentialMath, F = P.format;
  var TRACK = 'Example track', CAR = 'Example car', STEP = 2;
  // the middle of the track (m), one point per bend or straight, joined by a smooth closed curve
  var PTS = [[0, 0], [260, -8], [520, 0], [700, 40], [742, 150], [650, 232], [520, 226], [430, 290], [470, 400], [610, 450], [650, 560], [560, 650], [380, 640], [250, 560], [180, 420], [60, 372], [-90, 420], [-230, 380], [-270, 240], [-190, 130], [-200, 30], [-120, -10]];
  // per lap: { point of PTS: [grip, brake, power] } (1 = as the fastest lap)
  var LAPS = [{ 4: [0.95, 0.8, 0.9], 7: [0.93, 0.8, 0.8], 13: [0.94, 0.9, 0.8], 18: [0.9, 0.8, 0.8] }, {}, { 4: [0.99, 0.95, 1], 7: [0.9, 0.62, 0.45], 13: [0.97, 0.9, 0.9], 18: [1.01, 1, 1] }, { 10: [0.93, 0.8, 0.7], 16: [0.95, 0.9, 1] }];
  var made = null;

  function line() {                                                                       // Catmull-Rom, then a point every STEP metres
    var raw = [], n = PTS.length, i, k, out = [], len = [0], at = [];
    for (i = 0; i < n; i++) for (k = 0; k < 200; k++) {
      var p = [PTS[(i + n - 1) % n], PTS[i], PTS[(i + 1) % n], PTS[(i + 2) % n]], t = k / 200, q = [0, 1].map(function (c) {
        return 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t * t * t); });
      raw.push(q);
    }
    raw.push(raw[0]);
    for (i = 1; i < raw.length; i++) len[i] = len[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    var L = len[len.length - 1]; for (i = 0; i < n; i++) at[i] = len[i * 200];
    for (i = 0, k = 0; i * STEP < L; i++) { while (len[k + 1] < i * STEP) k++; var f = (i * STEP - len[k]) / (len[k + 1] - len[k] || 1); out.push([raw[k][0] + (raw[k + 1][0] - raw[k][0]) * f, raw[k][1] + (raw[k + 1][1] - raw[k][1]) * f]); }
    return { p: out, at: at, L: out.length * STEP };
  }
  function smooth(a, w) { var n = a.length; return a.map(function (_, i) { var s = 0; for (var j = -w; j <= w; j++) s += a[(i + j + n) % n]; return s / (2 * w + 1); }); }
  function drive(l, off, no) {
    var n = l.p.length, i, j;
    function wrap(d) { return ((d + 1.5 * l.L) % l.L) - l.L / 2; }
    function mix(what, d) { var v = 1; Object.keys(off).forEach(function (k) { var x = wrap(d - l.at[k]); v *= what === 0 ? 1 - (1 - off[k][0]) * Math.exp(-x * x / 9000) : what === 1 ? (x > -260 && x < 10 ? off[k][1] : 1) : (x > 0 && x < 60 ? off[k][2] : 1); }); return v; }
    var bend = smooth(l.p.map(function (q, i) {
      var a = l.p[(i + n - 8) % n], b = l.p[(i + 8) % n], x = Math.atan2(b[1] - q[1], b[0] - q[0]) - Math.atan2(q[1] - a[1], q[0] - a[0]);
      return Math.atan2(Math.sin(x), Math.cos(x)) / (8 * STEP);
    }), 18);
    var v = bend.map(function (k, i) { return Math.min(80, Math.sqrt(16 * mix(0, i * STEP) / Math.max(1e-4, Math.abs(k)))); });
    function pull(s) { return Math.min(7.5, 420 / s); } function drag(s) { return 0.0011 * s * s + 0.3; }
    for (j = 0; j < 2; j++) for (i = 0; i < n; i++) { var a = v[i], nx = (i + 1) % n; v[nx] = Math.min(v[nx], Math.sqrt(a * a + 2 * STEP * Math.max(0.05, pull(a) * mix(2, i * STEP) - drag(a)))); }
    for (j = 0; j < 2; j++) for (i = n - 1; i >= 0; i--) { var c = v[(i + 1) % n]; v[i] = Math.min(v[i], Math.sqrt(c * c + 2 * STEP * 15 * mix(1, i * STEP))); }
    v = smooth(v, 3);
    var t = 0, T = [], thr = [], brk = [], gear = [], side = smooth(bend.map(function (k) { return Math.max(-4, Math.min(4, k * 260)); }), 40);
    for (i = 0; i < n; i++) {
      var w = v[(i + 1) % n], acc = (w * w - v[i] * v[i]) / (2 * STEP) + drag(v[i]);
      T.push(t); t += STEP / ((v[i] + w) / 2);
      thr.push(acc > 0 ? Math.min(100, acc / pull(v[i]) * 104) : 0); brk.push(acc < -0.8 ? Math.min(100, -acc / 16 * 100) : 0);
      gear.push(Math.max(2, Math.min(6, 1 + Math.ceil((v[i] - 6) / 12))));
    }
    var x = [], z = [];
    l.p.forEach(function (q, i) { var b = l.p[(i + 1) % n], h = Math.hypot(b[0] - q[0], b[1] - q[1]) || 1, m = side[i] * (no === 1 ? 1 : 0.6); x.push(q[0] - (b[1] - q[1]) / h * m); z.push(q[1] + (b[0] - q[0]) / h * m); });
    return { track: TRACK, car: CAR, cls: '', driver: '', lap: no, time: Math.round(t * 1000) / 1000, valid: true, pit: false, start: 0, step: STEP, length: l.L, n: n,
      ch: { t: T, x: x, z: z, v: v.map(function (s) { return s * 3.6; }), thr: smooth(thr, 2), brk: smooth(brk, 2), str: bend.map(function () { return 0; }), gear: gear, rpm: gear.map(function () { return 0; }) } };
  }
  function make() {
    if (made) { U.know(TRACK, made.turns); return made; }                                 // again: data/turns.json may have come in since
    var l = line(), laps = LAPS.map(function (o, i) { return drive(l, o, i + 1); });
    // the numbers of its turns, for the names the viewer gives a place on the lap ("100 m before Turn 2")
    var turns = [], v = laps[1].ch.v, top = v[0], low = 0;                                 // a turn = where the fastest lap is slowest between two stretches 12 km/h faster
    v.forEach(function (s, i) { if (low) { if (s < v[low]) low = i; else if (s > v[low] + 12) { turns.push({ n: turns.length + 1, x: l.p[low][0], z: l.p[low][1] }); low = 0; top = s; } } else if (s > top) top = s; else if (s < top - 12) low = i; });
    U.know(TRACK, turns); made = { turns: turns, laps: laps, heads: laps.map(function (x, i) { return { id: 'ex' + (i + 1), start: 0, at: i, lap: i, time: x.time, valid: true, pit: false, track: TRACK, car: CAR, length: x.length, wet: 0 }; }) };
    return made;
  }

  // the speed graph of the example (lap 3 against the fastest, lap 2) as a picture: the turn that costs the most is marked and named
  function graph() {
    var m = make(), a = m.laps[2], b = m.laps[1], g = V.gap(a, b), T = U.turns(V.rec(a)) || [], w = V.turnGaps(T, g, a.step, a.length).sort(function (x, y) { return y.gap - x.gap; })[0], f = V.turnFacts(a, b, w.from, w.to), W = 1000, Hh = 460;
    function X(d) { return (d / a.length * W).toFixed(1); } function Y(v) { return (Hh - 12 - (v - 50) / 250 * (Hh - 24)).toFixed(1); }
    function path(l, col) { var s = ''; for (var i = 0; i < l.n; i += 3) s += (i ? 'L' : 'M') + X(i * l.step) + ' ' + Y(l.ch.v[i]); return '<path d="' + s + '" style="fill:none;stroke:' + col + ';stroke-width:3;stroke-linejoin:round"/>'; }
    var x0 = +X(w.from), x1 = +X(w.to > w.from ? w.to : a.length), left = x1 > W * 0.6;
    return '<div class="ex-graph"><div class="ex-key"><span><i style="background:var(--lvA)"></i>Example lap</span><span><i style="background:var(--lvB)"></i>The faster lap</span><em>Speed over the lap</em></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Example: the speed of two laps, ' + w.label + ': ' + w.gap.toFixed(2) + ' seconds lost"><rect x="' + x0 + '" width="' + (x1 - x0).toFixed(1) + '" height="' + Hh + '" rx="8" style="fill:var(--red);opacity:.16"/>' +
      [100, 150, 200, 250].map(function (v) { return '<line x2="' + W + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:var(--text);opacity:.1"/>'; }).join('') + path(b, 'var(--lvB)') + path(a, 'var(--lvA)') +
      [100, 150, 200, 250].map(function (v) { return '<text x="4" y="' + (Y(v) - 6) + '" class="ax">' + v + ' km/h</text>'; }).join('') +
      '<text x="' + (left ? x0 - 12 : x1 + 12) + '" y="' + (Hh - 46) + '" text-anchor="' + (left ? 'end' : 'start') + '" class="t1">' + w.label + ': ' + w.gap.toFixed(2) + ' s lost</text>' +
      (f.full < -5 ? '<text x="' + (left ? x0 - 12 : x1 + 12) + '" y="' + (Hh - 20) + '" text-anchor="' + (left ? 'end' : 'start') + '" class="t2">back on the throttle ' + Math.round(-f.full) + ' m later</text>' : '') + '</svg></div>';
  }
  P.example = { track: TRACK, car: CAR, heads: function () { return make().heads.map(function (h) { return Object.assign({}, h); }); }, lap: function (id) { return make().laps[+id.slice(2) - 1]; }, graph: graph };
  if (typeof module !== 'undefined') module.exports = P.example;
})(typeof window !== 'undefined' ? window : globalThis);
