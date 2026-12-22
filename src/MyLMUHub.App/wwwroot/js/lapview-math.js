// Lap viewer maths (V4.2): a recorded lap file (LapRecorder.cs, api/laps?folder=&id=) into channels, the value of a channel at a distance, the time gap
// between two laps along the lap, the gap per turn. Pure functions (tests/js/lapview-math.test.js). Units out: d / x / z m, t s, v km/h, thr / brk 0..100 %,
// str -100..100 % of full lock (+ = right as the game gives it), gear, rpm.
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {};

  function undelta(a) { var r = new Array(a.length), s = 0; for (var i = 0; i < a.length; i++) { s += a[i]; r[i] = s; } return r; }
  function scale(a, k) { for (var i = 0; i < a.length; i++) a[i] *= k; return a; }

  // the game gives gear 0 for 2 to 4 m between two gears (up shifts too): a short 0 at speed takes the next gear; standing still, or longer, is a real neutral
  function shifts(g, v, step) {
    for (var i = 1; i < g.length; i++) {
      if (g[i] !== 0) continue;
      var j = i, slow = Infinity; while (j < g.length && g[j] === 0) slow = Math.min(slow, v[j++]);
      if (g[i - 1] > 0 && g[j] > 0 && (j - i) * step <= 10 && slow >= 10) for (var k = i; k < j; k++) g[k] = g[j];
      i = j;
    }
    return g;
  }

  // the stored lap -> { meta..., n, step, length, ch: { t, x, z, v, thr, brk, str, gear, rpm } }
  function decode(f) {
    var c = f.ch || {}, ch = {
      t: scale(undelta(c.t || []), 0.001), x: scale(undelta(c.x || []), 0.1), z: scale(undelta(c.z || []), 0.1), v: scale(undelta(c.v || []), 0.1),
      thr: scale(undelta(c.thr || []), 0.1), brk: scale(undelta(c.brk || []), 0.1), str: scale(undelta(c.str || []), 0.1), gear: undelta(c.gear || []), rpm: undelta(c.rpm || [])
    };
    shifts(ch.gear, ch.v, f.step || 2);
    return { track: f.track, car: f.car, cls: f.cls, driver: f.driver, lap: f.lap, time: f.time, valid: f.valid, pit: f.pit, start: f.sessionStart, at: f.at,
             step: f.step || 2, length: f.length, n: ch.t.length, ch: ch };
  }

  // a channel at d metres (between two points: in a straight line; gear: the point before); outside the lap: its end
  function at(lap, name, d) {
    var a = lap.ch[name], n = a.length; if (!n) return null;
    var f = d / lap.step; if (f <= 0) return a[0]; if (f >= n - 1) return a[n - 1];
    var i = Math.floor(f), k = f - i;
    return name === 'gear' ? a[i] : a[i] + (a[i + 1] - a[i]) * k;
  }

  // the gap along lap A against lap B at every point of A: A's time - B's time at the same distance (+ = A is behind / slower so far)
  function gap(A, B) {
    var out = new Array(A.n);
    for (var i = 0; i < A.n; i++) out[i] = A.ch.t[i] - at(B, 't', i * A.step);
    return out;
  }
  function gapAt(g, step, d) { var f = d / step, n = g.length; if (!n) return null; if (f <= 0) return g[0]; if (f >= n - 1) return g[n - 1]; var i = Math.floor(f); return g[i] + (g[i + 1] - g[i]) * (f - i); }

  // the shape for potential-math turns(): [d, x, z, km/h, brake %] per point, as the segment records carry it
  function rec(lap) {
    var L = lap.length, s = [];
    for (var i = 0; i < lap.n; i++) s.push(i * lap.step, lap.ch.x[i], lap.ch.z[i], lap.ch.v[i], lap.ch.brk[i]);
    return { track: lap.track, n: Math.max(20, Math.min(90, Math.round(L / 150))), length: L, shape: s };
  }

  // time won / lost in each turn (from .. to m; the last turn may run over the line: to < from): the gap at its end minus the gap at its start
  function turnGaps(turns, g, step, L) {
    var end = gapAt(g, step, L);
    return (turns || []).map(function (t) {
      var a = gapAt(g, step, t.from), b = t.to > t.from ? gapAt(g, step, t.to) : end + gapAt(g, step, t.to);
      return { t: t.t, label: t.label, from: t.from, to: t.to, gap: b - a };
    });
  }

  // how one lap drives a turn (from .. to m; over the line: to the line): the slowest point, where the braking for it starts (the brake going over 10 % last
  // before the slowest point, looked for from 250 m before the turn; null = no braking: a lift), its peak brake, where it is back on full throttle
  // (95 %+ after the slowest point), the speed at the end
  function turnDrive(lap, from, to) {
    var s = lap.step, c = lap.ch, n = lap.n, i0 = Math.max(0, Math.floor(from / s)), i1 = Math.min(n - 1, Math.ceil((to > from ? to : lap.length) / s)), lo = i0;
    for (var i = i0; i <= i1; i++) if (c.v[i] < c.v[lo]) lo = i;
    var brake = null, peak = 0, k;
    for (k = lo; k >= Math.max(0, i0 - Math.round(250 / s)); k--) { if (c.brk[k] >= 10 && (k === 0 || c.brk[k - 1] < 10)) { brake = k; break; } }
    if (brake !== null) for (k = brake; k <= lo; k++) peak = Math.max(peak, c.brk[k]);
    var full = null; for (k = lo; k <= i1; k++) if (c.thr[k] >= 95) { full = k; break; }
    return { minV: c.v[lo], minAt: lo * s, brakeAt: brake === null ? null : brake * s, peak: peak, fullAt: full === null ? null : full * s, exitV: c.v[i1] };
  }
  // A against B in a turn: what B does differently (+ = B more / later), numbers only; the page words them
  function turnFacts(A, B, from, to) {
    var a = turnDrive(A, from, to), b = turnDrive(B, from, to);
    return { a: a, b: b, brake: a.brakeAt !== null && b.brakeAt !== null ? b.brakeAt - a.brakeAt : null, minV: b.minV - a.minV,
             full: a.fullAt !== null && b.fullAt !== null ? b.fullAt - a.fullAt : null, exitV: b.exitV - a.exitV, peak: b.peak - a.peak };
  }

  // the biggest difference in a turn in one sentence (Improve: 'what B does differently'); name = who B is
  function why(f, name) {
    var r = Math.round, c = [];
    if (f.a.brakeAt === null && f.b.brakeAt !== null) c.push([9, name + ' brakes here, you only lift.']);
    else if (f.b.brakeAt === null && f.a.brakeAt !== null) c.push([9, name + ' only lifts here, you brake.']);
    else if (f.brake !== null && Math.abs(f.brake) >= 3) c.push([Math.abs(f.brake) / 3, name + ' brakes ' + r(Math.abs(f.brake)) + ' m ' + (f.brake > 0 ? 'later' : 'earlier') + '.']);
    if (Math.abs(f.minV) >= 1) c.push([Math.abs(f.minV), name + ' carries ' + r(Math.abs(f.minV)) + ' km/h ' + (f.minV > 0 ? 'more' : 'less') + ' through the slowest point.']);
    if (f.full !== null && Math.abs(f.full) >= 5) c.push([Math.abs(f.full) / 5, name + ' is back on full throttle ' + r(Math.abs(f.full)) + ' m ' + (f.full < 0 ? 'sooner' : 'later') + '.']);
    if (Math.abs(f.exitV) >= 1) c.push([Math.abs(f.exitV) * 0.8, name + ' leaves the turn ' + r(Math.abs(f.exitV)) + ' km/h ' + (f.exitV > 0 ? 'faster' : 'slower') + '.']);
    c.sort(function (x, y) { return y[0] - x[0]; });
    return c.length ? c[0][1] : 'The difference is in the line, not in the pedals.';
  }

  // which laps to open (heads: { id, time, ok = it counts, wet }). best: your fastest lap that counts, in the same weather, other than `but`.
  // pick: the lap asked for; else your best of this session; when that is your fastest here too, the next one of this session (so there is something to learn)
  function fastest(l) { return l.reduce(function (m, h) { return h.time > 0 && (!m || h.time < m.time) ? h : m; }, null); }
  function best(all, but) { return fastest(all.filter(function (h) { return h.ok && h.id !== but.id && h.wet === but.wet; })); }
  function pick(mine, all, id) {
    var asked = mine.filter(function (h) { return h.id === id; })[0]; if (asked) return asked;
    var f = fastest(mine.filter(function (h) { return h.ok; })), top = f && best(all, f);
    if (!f) return fastest(mine) || mine[0];
    return top && top.time < f.time ? f : best(mine, f) || f;
  }

  // does a recorded lap count, and was it wet: the game's result file says so (q = its lap there, s = its session); without one (yet) what the recorder saw.
  // While you drive (s.live) the app's own lap list has no untimed laps, so a good lap after a cut would look like an out lap there
  function judge(h, q, s) {
    var file = s && !s.live;
    return { ok: file ? !!q && (!q.why || q.why === 'slow') : !!h.valid && !h.pit, wet: file ? !!(q && q.wet) : h.wet > 0.02 };   // 0.02 = LapRecorder.DryMax
  }
  // the turns are worked out per lap, so another lap may number them differently: the place of the same turn (by name), '' = this lap does not have it
  function sameTurn(T, name) { for (var i = 0; i < T.length; i++) if (T[i].label === name) return i; return ''; }

  P.lapView = { judge: judge, sameTurn: sameTurn, best: best, pick: pick, why: why, decode: decode, at: at, gap: gap, gapAt: gapAt, rec: rec, turnGaps: turnGaps, undelta: undelta, turnDrive: turnDrive, turnFacts: turnFacts };
  if (typeof module !== 'undefined') module.exports = P.lapView;
})(typeof window !== 'undefined' ? window : globalThis);
