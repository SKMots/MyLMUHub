// Tracks, turns and segments: pure maths on the Race Pace sessions (pace-math.js), the reference sheet (pace-ref.js) and your
// segment times (SegmentStore.cs). Numbers only; the pages draw them.
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {}, M = P.paceMath, R = P.paceRef;
  var DAY = 86400;

  // sessions on an older game version than the sheet's patch for that track + class (else the newest you drove) never count (as on the Race Pace page)
  function markOld(sessions, ref) {
    var cur = null; sessions.forEach(function (s) { var m = R.major(s.version); if (m && (!cur || m > cur)) cur = m; });
    sessions.forEach(function (s) { var rf = R.lookup(ref, s.track, s.layout, s['class']); s.old = R.isOld(s.version, rf && rf.patch, cur); });
  }

  // Tracks page: your numbers over some sessions of one track + class. pace = your RACE pace (5+ dry laps that count) and hot = your best dry lap, as a ratio of the sheet's times
  function paceOf(sessions, rf, slow, old) {
    var c = M.combine(sessions, slow, ['Race']), d = c.dry;
    return { c: c, pace: rf && !old && d.clean >= 5 && rf.race[0] > 0 ? d.pace / rf.race[0] : null, hot: rf && !old && rf.hot > 0 && d.best ? d.best / rf.hot : null };
  }
  // the tracks of ONE class (every layout its own; call markOld first): now = on the current game version, furthest behind the fastest first, then the ones without a race
  // pace, newest first; old = only driven on an older version, newest first. A track with both shows only its current sessions.
  function classTracks(sessions, ref, slow) {
    var by = {}, names = {}, now = [], old = [];
    sessions.forEach(function (s) { var k = R.trackKey(s.track, s.layout); (by[k] = by[k] || []).push(s); });
    Object.keys(by).forEach(function (k) {
      var cur = by[k].filter(function (s) { return !s.old; }), l = (cur.length ? cur : by[k]).sort(function (a, b) { return a.time - b.time; }), s = l[l.length - 1], rf = R.lookup(ref, s.track, s.layout, s['class']), x = paceOf(l, rf, slow, !cur.length);
      var t = { key: k, course: s.track, layout: s.layout, name: R.trackName(s.track, s.layout) || s.track, sessions: l, last: s.time, ref: rf, old: !cur.length, cars: [], c: x.c, pace: x.pace, hot: x.hot };
      l.forEach(function (q) { if (t.cars.indexOf(q.car) < 0) t.cars.push(q.car); });
      names[t.name] = (names[t.name] || 0) + 1; (t.old ? old : now).push(t);
    });
    now.concat(old).forEach(function (t) { if (names[t.name] > 1 && t.layout) t.name += ' · ' + R.variantLabel(t.name, t.layout); });   // several layouts of one track: name them
    var newest = function (a, b) { return b.last - a.last; };
    return { now: now.sort(function (a, b) { return (b.pace || 0) - (a.pace || 0) || newest(a, b); }), old: old.sort(newest) };
  }
  // your level over tracks: the mean of the ratios (as on Race Pace)
  function levelOver(list) {
    var p = list.map(function (t) { return t.pace; }).filter(Boolean), h = list.map(function (t) { return t.hot; }).filter(Boolean);
    return { pace: M.mean(p), hot: M.mean(h), paceN: p.length };
  }
  // your progress: per race (5+ laps that count) [time, % behind the fastest] averaged over the last 5 races; with 6 or more races it starts at the 5th
  function raceLine(list, slow) {
    var p = [];
    list.forEach(function (t) { if (t.ref) t.sessions.forEach(function (s) { var x = s.type === 'Race' && paceOf([s], t.ref, slow).pace; if (x) p.push([s.time, (x - 1) * 100]); }); });
    p.sort(function (a, b) { return a[0] - b[0]; });
    var avg = p.map(function (q, i) { return [q[0], M.mean(p.slice(Math.max(0, i - 4), i + 1).map(function (v) { return v[1]; }))]; });
    return avg.length >= 6 ? avg.slice(4) : avg;
  }

  // one track + car's segments (SegmentStore record): theoretical best, your best lap, and per segment what your best lap lost there (its segment minus
  // your best there) and what you TYPICALLY lose there (median of your last 20 laps minus your best).
  // Theoretical best = your best time over every stretch of about 600 m (a corner with its braking and exit), added up, from the kept laps and your best lap.
  // Not the best of every 150 m segment: those trade time with each other (brake later = faster here, slower apex next), so that sum is a lap nobody drives
  // (Bahrain: 1:58.8 against a 2:01.5 best; per 600 m 2:00.6).
  function theoretical(rec, step) {
    var k = Math.max(1, Math.round(600 / step)), n = rec.n;
    var laps = (rec.laps || []).map(function (l) { return l.segs; }).concat(rec.bestLapSegs ? [rec.bestLapSegs] : [])
      .filter(function (s) { return s && s.length === n && s.every(function (v) { return v > 0; }); });
    if (!laps.length) return null;
    var t = 0;
    for (var a = 0; a < n; a += k) {
      t += Math.min.apply(null, laps.map(function (s) { var x = 0; for (var i = a; i < Math.min(n, a + k); i++) x += s[i]; return x; }));
    }
    return rec.bestLap > 0 ? Math.min(t, rec.bestLap) : t;
  }
  function segments(rec) {
    if (!rec || !rec.n || !rec.best || rec.best.length !== rec.n) return null;
    var laps = (rec.laps || []).slice(-20), seg = [], step = rec.length / rec.n;
    var theo = theoretical(rec, step);
    for (var i = 0; i < rec.n; i++) {
      var med = M.median(laps.map(function (l) { return l.segs[i]; }).filter(function (v) { return v > 0; }));
      seg.push({ i: i, from: i * step, to: (i + 1) * step, best: rec.best[i], bestAt: rec.bestAt ? rec.bestAt[i] : 0,
                 lap: rec.bestLapSegs && rec.bestLapSegs[i] > 0 ? rec.bestLapSegs[i] : null,
                 lost: rec.bestLapSegs && rec.bestLapSegs[i] > 0 ? rec.bestLapSegs[i] - rec.best[i] : null,
                 typical: med !== null ? med - rec.best[i] : null, pts: rec.points ? rec.points[i] : null });
    }
    var typicalLap = M.median((rec.laps || []).slice(-20).map(function (l) { return l.time; }));
    return { theoretical: theo, bestLap: rec.bestLap > 0 ? rec.bestLap : null, gap: theo && rec.bestLap > 0 ? rec.bestLap - theo : null,
             typicalLap: typicalLap, typicalGap: theo && typicalLap ? typicalLap - theo : null, laps: (rec.laps || []).length, segs: seg,
             worst: seg.filter(function (s) { return s.lost > 0; }).sort(function (a, b) { return b.lost - a.lost; }).slice(0, 6),
             worstTypical: seg.filter(function (s) { return s.typical > 0; }).sort(function (a, b) { return b.typical - a.typical; }).slice(0, 6) };
  }

  // a segment record's sessions: the stored summaries (SegmentStore), else (older files) made from the last laps (a new session after an hour, laps within 5 %)
  function segSessions(rec) {
    if (rec.sessions && rec.sessions.length) return rec.sessions.filter(function (s) { return s.sum && s.sum.length === rec.n; });
    var out = [], cur = null;
    (rec.laps || []).forEach(function (l) {
      if (!l.segs || l.segs.length !== rec.n) return;
      if (!cur || l.t - cur.end > 3600) {
        cur = { start: l.t, end: l.t, laps: 0, sum: [], sq: [], best: [] };
        for (var j = 0; j < rec.n; j++) { cur.sum.push(0); cur.sq.push(0); cur.best.push(-1); }
        out.push(cur);
      }
      cur.end = l.t; if (!(rec.bestLap > 0) || l.time > rec.bestLap * 1.05) return;
      cur.laps++; l.segs.forEach(function (v, i) { cur.sum[i] += v; cur.sq[i] += v * v; if (cur.best[i] < 0 || v < cur.best[i]) cur.best[i] = v; });
    });
    return out;
  }
  // the k windows of w segments (round the lap) with the most loss, not overlapping: [{ i0, loss }]
  function windows(loss, w, k) {
    var n = loss.length, sums = [], used = [], out = [];
    for (var i = 0; i < n; i++) { var t = 0; for (var j = 0; j < w; j++) t += Math.max(0, loss[(i + j) % n] || 0); sums.push({ i0: i, loss: t }); }
    sums.sort(function (a, b) { return b.loss - a.loss || a.i0 - b.i0; });
    for (var q = 0; q < sums.length && out.length < k; q++) {
      var z = sums[q], free = true; if (!(z.loss > 0)) break;
      for (var m = 0; m < w; m++) if (used[(z.i0 + m) % n]) free = false;
      if (!free) continue;
      for (m = 0; m < w; m++) used[(z.i0 + m) % n] = true;
      out.push(z);
    }
    return out;
  }
  // which sector (0-2) a distance is in, from the sector lines (-1 = not known)
  function sectorAt(d, lines) { if (!lines || !(lines[0] > 0) || !(lines[1] > lines[0])) return -1; return d < lines[0] ? 0 : d < lines[1] ? 1 : 2; }

  // ---------- turns: the lap split corner by corner (the owner: 'real' mini sectors, a straight never split). A turn = from where you brake (or lift) for a
  // corner to where you brake for the next one: the corner + the straight after it. Found from your best lap's speed (rec.shape: [d, x, z, km/h, brake %] per
  // reading, api/segments): a drop of 15 km/h or more from a top speed starts a turn there. Without a recorded lap: where the track bends (20 degrees or more
  // within a segment), a segment before the bend. The cuts snap to the 150 m segments (the timing). -> [{ t: 1.., i0, len (segments), from, to (m) }] in lap
  // order (Turn 1 = the first after the line; the last one runs over the line), null = fewer than 2 turns found.
  var SH = 5;
  // ---------- the official turns (data/turns.json, built once from the circuits' maps: per track [{ n: number, name, dir: 'L' | 'R', x, z }] at the apex, in
  // world x / z). On a lap: each apex's metres into the lap (the nearest point of your best lap's line, else of the segment points), in lap order.
  var TURNS = null;
  function apexes(rec) {
    var list = rec && TURNS && TURNS[rec.track]; if (!list || !list.length || !rec.n || !(rec.length > 0)) return null;
    var pts = [], sh = rec.shape, i, step = rec.length / rec.n;
    if (sh && sh.length >= SH * 100) for (i = 0; i + SH <= sh.length; i += SH) pts.push([sh[i], sh[i + 1], sh[i + 2]]);
    else if (rec.points && rec.points.length === rec.n) rec.points.forEach(function (p, k) { if (p && p.length >= 4) { pts.push([k * step, p[0], p[1]]); pts.push([(k + 0.5) * step, p[2], p[3]]); } });
    if (pts.length < 20) return null;
    var out = [];
    list.forEach(function (t) {
      var best = null, bd = Infinity;
      pts.forEach(function (p) { var dd = (p[1] - t.x) * (p[1] - t.x) + (p[2] - t.z) * (p[2] - t.z); if (dd < bd) { bd = dd; best = p; } });
      if (best && bd <= 80 * 80) out.push({ d: best[0], n: t.n || null, name: t.name || null, dir: t.dir });    // not on this lap's track (another layout): left out
    });
    out.sort(function (a, b) { return a.d - b.d; });
    return out.length >= 2 ? out : null;
  }
  // the name of a group of official turns: 'Turn 1', 'Turns 9–10', 'Turn 1 · La Source', 'Dunlop Chicane', 'Ford Chicane / Raccordement'
  function turnLabel(ap) {
    var ns = ap.filter(function (a) { return a.n; }).map(function (a) { return a.n; }), names = [];
    ap.forEach(function (a) { if (a.name && names.indexOf(a.name) < 0) names.push(a.name); });
    var num = !ns.length ? '' : ns.length === 1 ? 'Turn ' + ns[0] : 'Turns ' + ns[0] + '–' + ns[ns.length - 1];
    return num && names.length ? num + ' · ' + names.join(' / ') : num || names.join(' / ');
  }
  // a place on the lap the way a driver says it, from the official turns: '100 m before Turn 8', 'Turn 8 apex', '50 m after Turn 8' (boards: 50 m steps)
  function whereOnLap(rec, d) {
    var ap = apexes(rec); if (!ap) return null;
    var L = rec.length, best = null, bd = Infinity;
    ap.forEach(function (a) { var x = ((d - a.d) % L + 1.5 * L) % L - L / 2; if (Math.abs(x) < Math.abs(bd) || (Math.abs(x) === Math.abs(bd) && x < 0)) { bd = x; best = a; } });
    var nm = best.n ? 'Turn ' + best.n : best.name, m = Math.round(Math.abs(bd) / 50) * 50;     // short: 'Turn 8', or the name when the turn has no number
    if (Math.abs(bd) > 300) return 'on the straight ' + (bd < 0 ? 'before ' : 'after ') + nm;
    return Math.abs(bd) < 25 ? nm + ' apex' : (m || 50) + ' m ' + (bd < 0 ? 'before ' : 'after ') + nm;
  }
  function turns(rec) {
    if (!rec || !rec.n || !(rec.length > 0)) return null;
    var n = rec.n, step = rec.length / n, starts = [], sh = rec.shape, i;
    // the official turns when this track has them: a turn = from about 200 m before its apex (braking / turn-in; never before the middle to the previous apex)
    // to the next one's start; turns closer than one segment (150 m) are one group ('Turns 1–2')
    var ap = apexes(rec);
    if (ap) {
      var gs = [];
      ap.forEach(function (a, k) {
        var prev = k ? ap[k - 1] : null, start = prev ? Math.max(a.d - 200, (prev.d + a.d) / 2) : a.d - 200, c = ((Math.round(start / step) % n) + n) % n;
        var g = gs[gs.length - 1];
        if (g && (a.d - prev.d < step || c === g.c)) g.ap.push(a); else gs.push({ c: c, ap: [a] });
      });
      if (gs.length > 1 && gs[0].c === gs[gs.length - 1].c) { gs[0].ap = gs.pop().ap.concat(gs[0].ap); }
      gs.sort(function (a, b) { return a.c - b.c; });
      if (gs.length >= 2) return gs.map(function (g, k) {
        var next = k + 1 < gs.length ? gs[k + 1].c : gs[0].c + n, len = next - g.c;
        return { t: k + 1, label: turnLabel(g.ap), apexes: g.ap, i0: g.c, len: len, from: g.c * step, to: ((g.c + len) * step) % rec.length || rec.length };
      });
    }
    if (sh && sh.length >= SH * 100) {
      var top = -1, topD = 0, low = Infinity, armed = true;
      for (i = 0; i + SH <= sh.length; i += SH) {
        var d = sh[i], v = sh[i + 3]; if (!(v >= 0)) continue;
        if (armed) { if (v >= top) { top = v; topD = d; } else if (v < top - 15) { starts.push(topD); armed = false; low = v; } }
        else if (v < low) low = v; else if (v > low + 10) { armed = true; top = v; topD = d; }
      }
    } else if (rec.points && rec.points.length === n) {
      var hd = [], ok = true;
      for (i = 0; i < n; i++) { var a = rec.points[i], b = rec.points[(i + 1) % n]; if (!a || !b || !(a[0] || a[1]) || !(b[0] || b[1])) { ok = false; break; } hd.push(Math.atan2(b[1] - a[1], b[0] - a[0])); }
      if (ok) {
        var bend = false;
        for (i = 0; i < n; i++) {
          var t = Math.abs(((hd[i] - hd[(i - 1 + n) % n]) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) > 0.35;
          if (t && !bend) starts.push(((i - 1 + n) % n) * step);
          bend = t;
        }
      }
    }
    var cuts = [];
    starts.forEach(function (d) { var c = Math.round(d / step) % n; if (cuts.indexOf(c) < 0) cuts.push(c); });
    cuts.sort(function (a, b) { return a - b; });
    if (cuts.length < 2) return null;
    return cuts.map(function (c, k) {
      var next = k + 1 < cuts.length ? cuts[k + 1] : cuts[0] + n, len = next - c;
      return { t: k + 1, label: 'Turn ' + (k + 1), i0: c, len: len, from: c * step, to: ((c + len) * step) % rec.length || rec.length };
    });
  }
  // a turn's time on a lap = the sum of its segments
  function turnTime(segs, g, n) { var t = 0; for (var j = 0; j < g.len; j++) t += segs[(g.i0 + j) % n]; return t; }

  // zones = your weak spots on the track: the 3 turns (turns(); else windows of 3 segments) where your typical lap of the last `recent` sessions (default 5, 3+ laps each)
  // loses the most against your best ever there. seen = in how many of those sessions the zone overlapped one of that session's 3 biggest losses.
  // Per segment also its typical loss and how much it varies (sd over those sessions' laps).
  function zones(rec, recent) {
    if (!rec || !rec.n || !rec.best || rec.best.length !== rec.n || !rec.best.every(function (b) { return b > 0; })) return null;
    var ses = segSessions(rec).filter(function (s) { return s.laps >= 3; }).slice(-(recent > 0 ? recent : 5));
    if (!ses.length) return null;
    var n = rec.n, step = rec.length / n, W = 3, laps = 0, sum = [], sq = [], i;
    for (i = 0; i < n; i++) { sum.push(0); sq.push(0); }
    ses.forEach(function (s) { laps += s.laps; for (var i = 0; i < n; i++) { sum[i] += s.sum[i]; sq[i] += s.sq[i]; } });
    var segs = [];
    for (i = 0; i < n; i++) {
      var mean = sum[i] / laps, v = laps > 1 ? (sq[i] - laps * mean * mean) / (laps - 1) : 0;
      segs.push({ i: i, from: i * step, to: (i + 1) * step, best: rec.best[i], typical: mean, loss: mean - rec.best[i], sd: Math.sqrt(Math.max(0, v)), pts: rec.points ? rec.points[i] : null });
    }
    var lost = segs.reduce(function (a, s) { return a + Math.max(0, s.loss); }, 0), tg = turns(rec);
    if (tg) {
      // per turn: your typical time there (the sum of the segments' averages) against your best time through it in one lap (your stored laps), how much it
      // varies (the segments' together), and in how many sessions it was one of the 3 turns where you lost the most
      var lapsList = (rec.laps || []).filter(function (l) { return l.segs && l.segs.length === n; }).map(function (l) { return l.segs; });
      if (rec.bestLapSegs && rec.bestLapSegs.length === n) lapsList.push(rec.bestLapSegs);
      tg.forEach(function (g) {
        var typ = 0, v2 = 0, bsum = 0;
        for (var j = 0; j < g.len; j++) { var sg = segs[(g.i0 + j) % n]; typ += sg.typical; v2 += sg.sd * sg.sd; bsum += sg.best; }
        var best = lapsList.length ? Math.min.apply(null, lapsList.map(function (l) { return turnTime(l, g, n); })) : bsum;
        g.typical = typ; g.best = Math.min(best, typ); g.loss = typ - g.best; g.sd = Math.sqrt(v2);
        g.sector = sectorAt(((g.i0 + Math.min(1, g.len - 0.5)) * step) % rec.length, rec.sectors); g.pts = rec.points ? rec.points[(g.i0 + Math.min(1, g.len - 1)) % n] : null;
      });
      var top3 = ses.map(function (s) {
        return tg.map(function (g) { var t = 0; for (var j = 0; j < g.len; j++) t += s.sum[(g.i0 + j) % n] / s.laps; return { t: g.t, loss: t - g.best }; })
          .sort(function (a, b) { return b.loss - a.loss; }).slice(0, 3).map(function (x) { return x.t; });
      });
      var zt = tg.slice().sort(function (a, b) { return b.loss - a.loss || a.t - b.t; }).filter(function (g) { return g.loss >= 0.03; }).slice(0, 3).map(function (g, k) {
        return { n: k + 1, turn: g.t, label: g.label, i0: g.i0, len: g.len, from: g.from, to: g.to, loss: g.loss, sector: g.sector, seen: top3.filter(function (l) { return l.indexOf(g.t) >= 0; }).length,
                 of: ses.length, pts: g.pts };
      });
      return { segs: segs, zones: zt, turns: tg, sessions: ses.length, laps: laps, lost: lost, inZones: zt.reduce(function (a, w) { return a + w.loss; }, 0), sectors: rec.sectors || [-1, -1] };
    }
    var each = ses.map(function (s) { return windows(s.sum.map(function (t, i) { return t / s.laps - rec.best[i]; }), W, 3); });
    var z = windows(segs.map(function (s) { return s.loss; }), W, 3).filter(function (w) { return w.loss >= 0.03; }).map(function (w, k) {
      var seen = each.filter(function (list) { return list.some(function (o) { var d = (o.i0 - w.i0 + n) % n; return d < W || n - d < W; }); }).length;
      var from = w.i0 * step, to = from + W * step, mid = ((w.i0 + 1.5) * step) % rec.length;
      return { n: k + 1, i0: w.i0, len: W, from: from, to: to > rec.length ? to - rec.length : to, loss: w.loss, sector: sectorAt(mid, rec.sectors), seen: seen, of: ses.length,
               pts: rec.points ? rec.points[(w.i0 + 1) % n] : null };
    });
    return { segs: segs, zones: z, sessions: ses.length, laps: laps, lost: lost, inZones: z.reduce(function (a, w) { return a + w.loss; }, 0), sectors: rec.sectors || [-1, -1] };
  }

  P.potentialMath = { markOld: markOld, segments: segments, zones: zones, segSessions: segSessions, windows: windows, sectorAt: sectorAt, turns: turns,
                      apexes: apexes, turnLabel: turnLabel, whereOnLap: whereOnLap, paceOf: paceOf, classTracks: classTracks, levelOver: levelOver, raceLine: raceLine, setTurns: function (t) { TURNS = t || null; },
                      know: function (track, list) { TURNS = TURNS || {}; TURNS[track] = list; } };   // one more track (example.js)
  // the turn table, loaded once in the page (pages wait for it before they draw turns; without it the turns come from your speed as before)
  P.potentialMath.ready = typeof fetch === 'function' && typeof document !== 'undefined' ? fetch('data/turns.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (t) { TURNS = t || null; }, function () {}) : Promise.resolve();
  if (typeof module !== 'undefined') module.exports = P.potentialMath;
})(typeof window !== 'undefined' ? window : globalThis);
