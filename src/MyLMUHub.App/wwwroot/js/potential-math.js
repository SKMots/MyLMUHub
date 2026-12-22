// Untapped potential: where you can gain the most. Pure maths on the Race Pace sessions (pace-math.js), the reference sheet (pace-ref.js) and your
// segment times (SegmentStore.cs). Numbers only; potential.js draws them.
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {}, M = P.paceMath, R = P.paceRef;
  var DAY = 86400;

  // sessions on an older game version than the sheet's patch for that track + class (else the newest you drove) never count (as on the Race Pace page)
  function markOld(sessions, ref) {
    var cur = null; sessions.forEach(function (s) { var m = R.major(s.version); if (m && (!cur || m > cur)) cur = m; });
    sessions.forEach(function (s) { var rf = R.lookup(ref, s.track, s.layout, s['class']); s.old = R.isOld(s.version, rf && rf.patch, cur); });
  }

  // per track + class: your race pace (dry, all session types, counted laps) as % of the alien race pace, against YOUR LEVEL NOW = the median of that %
  // over the tracks you drove in the last `recent` days (else over all). Gain = how far this track is behind your level: per lap in % and seconds.
  // A track driven long ago is often far behind simply because you got faster since (stale = last driven before the recent window).
  function tracks(sessions, ref, now, slow, recent) {
    recent = recent > 0 ? recent : 30; var by = {}, list = [];
    sessions.forEach(function (s) {
      if (s.old) return;
      var rf = R.lookup(ref, s.track, s.layout, s['class']); if (!rf || !rf.race || !(rf.race[0] > 0)) return;
      var k = R.trackKey(s.track, s.layout) + '\u0001' + (R.className(s['class']) || s['class']);
      if (!by[k]) { by[k] = { key: k, track: R.trackName(s.track, s.layout) || s.track, layout: s.layout, course: s.track, cls: s['class'], ref: rf, sessions: [], last: 0 }; list.push(by[k]); }
      by[k].sessions.push(s); by[k].last = Math.max(by[k].last, s.time);
    });
    list.forEach(function (g) {
      var c = M.combine(g.sessions, slow, null).dry;
      g.pace = c.clean >= 5 ? c.pace : null; g.clean = c.clean; g.best = c.best;
      g.ratio = g.pace ? g.pace / g.ref.race[0] : null;
      g.hot = g.best && g.ref.hot ? g.best / g.ref.hot : null;
      var lastS = g.sessions.slice().sort(function (a, b) { return b.time - a.time; }), rc = M.combine(lastS.slice(0, 3), slow, null).dry;
      g.recentRatio = rc.clean >= 5 ? rc.pace / g.ref.race[0] : null;                  // your last 3 sessions there
      g.days = Math.floor((now - g.last) / DAY);
    });
    var withPace = list.filter(function (g) { return g.ratio; });
    // your level per class (a GT3 level says nothing about LMP2): the median over that class's tracks of the last `recent` days (at least 2), else all of the class
    function levelOf(set) { var fresh = set.filter(function (g) { return now - g.last <= recent * DAY; }); return { v: M.median((fresh.length >= 2 ? fresh : set).map(function (g) { return g.ratio; })), from: fresh.length >= 2 ? 'recent' : 'all' }; }
    var levels = {}, laps = {};
    withPace.forEach(function (g) { var c = R.className(g.cls) || g.cls; (levels[c] = levels[c] || []).push(g); laps[c] = (laps[c] || 0) + g.clean; });
    Object.keys(levels).forEach(function (c) { var n = levels[c].length; levels[c] = levelOf(levels[c]); levels[c].tracks = n; });
    withPace.forEach(function (g) {
      var lv = levels[R.className(g.cls) || g.cls]; g.level = lv.v; g.alone = lv.tracks < 2;                  // the only track of its class: nothing to compare with
      g.gain = lv.v && !g.alone ? g.ratio - lv.v : null; g.gainSec = g.gain !== null ? g.gain * g.ref.race[0] : null;
      g.stale = now - g.last > recent * DAY;
    });
    var main = Object.keys(laps).sort(function (a, b) { return laps[b] - laps[a]; })[0], ml = main ? levels[main] : { v: null, from: 'all' };   // the class you drive most: the headline
    return { level: ml.v, levelFrom: ml.from, levelClass: main || '', levels: levels, recentDays: recent,
             list: withPace.sort(function (a, b) { return (b.gainSec || -1e9) - (a.gainSec || -1e9); }) };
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

  // per track + car: the time left on the table in ONE lap = your best lap minus your optimal lap (your best three sectors added up), and how far your
  // race pace is from your best lap (consistency). Dry laps, current game version.
  function optimal(sessions, slow) {
    return M.groups(sessions.filter(function (s) { return !s.old; })).map(function (g) {
      var c = M.combine(g.sessions, slow, null).dry;
      if (c.best && c.optimal > c.best) c.optimal = c.best;                                  // your best lap has no sector times: it is the optimal lap then
      return { key: g.key, track: g.track, layout: g.sessions[0].layout, car: g.car, cls: g.cls, last: g.last, best: c.best, optimal: c.optimal, sectors: c.sectors,
               gap: c.best && c.optimal ? c.best - c.optimal : null, pace: c.clean >= 5 ? c.pace : null, spread: c.clean >= 5 && c.best ? c.pace - c.best : null };
    }).filter(function (o) { return o.gap !== null; }).sort(function (a, b) { return b.gap - a.gap; });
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

  // ---------- focus (the Improve page's ranking and "next session focus") ----------
  // per track + car, from the result files (dry laps, current game version): per sector your best ever, your typical time now (median of the counted laps
  // of your last `recent` sessions there with 3+ counted laps, default 5; fewer than 5 such laps: all your counted laps), what you lose there (typical - best)
  // and how much it varies (spreadOf); per one of those sessions which sector cost the most, and so how often each sector was the weakest.
  // potential = race pace - optimal lap; with the level gap from tracks() (if behind) added: score = what there is to find per lap. Sorted by score as a
  // share of the lap (rel), so a long track does not always come first.
  function focus(sessions, ref, now, slow, recent) {
    var lv = tracks(sessions, ref, now, slow, 30), byTrack = {};
    lv.list.forEach(function (g) { byTrack[R.trackKey(g.course, g.layout) + '\u0001' + (R.className(g.cls) || g.cls)] = g; });
    var n = recent > 0 ? recent : 5;
    return M.groups(sessions.filter(function (s) { return !s.old; })).map(function (g) {
      var c = M.combine(g.sessions, slow, null).dry; if (!c.optimal || c.clean < 5) return null;
      var clean = [], per = [];
      g.sessions.slice().sort(function (a, b) { return b.time - a.time; }).forEach(function (s) {
        var l = M.session(s, slow).laps.filter(function (x) { return !x.why && !x.wet && x.s[0] > 0 && x.s[1] > 0 && x.s[2] > 0; });
        clean = clean.concat(l); if (l.length >= 3 && per.length < n) per.push(l);
      });
      if (clean.length < 5) return null;
      var weak = [0, 0, 0];
      per.forEach(function (l) {
        var loss = [0, 1, 2].map(function (i) { return M.median(l.map(function (x) { return x.s[i]; })) - c.sectors[i]; });
        weak[loss.indexOf(Math.max.apply(null, loss))]++;
      });
      var lately = [].concat.apply([], per), use = lately.length >= 5 ? lately : clean;
      var sec = [0, 1, 2].map(function (i) {
        var v = use.map(function (x) { return x.s[i]; }), typ = M.median(v);
        return { i: i, best: c.sectors[i], typical: typ, loss: typ - c.sectors[i], sd: spreadOf(v, typ), weakest: weak[i] };
      });
      var top = sec.slice().sort(function (a, b) { return b.loss - a.loss; })[0], first = g.sessions[0];
      var t = byTrack[R.trackKey(first.track, first.layout) + '\u0001' + (R.className(g.cls) || g.cls)];
      var behind = t && t.gainSec > 0 ? t.gainSec : 0, potential = c.pace - c.optimal;
      return { key: g.key, track: g.track, layout: first.layout, car: g.car, cls: g.cls, last: g.last, best: c.best, optimal: c.optimal, pace: c.pace, clean: clean.length,
               spread: c.pace - c.best, potential: potential, behind: behind, stale: !!(t && t.stale && behind > 0), days: Math.floor((now - g.last) / DAY),
               score: potential + behind, rel: (potential + behind) / c.optimal, sectors: sec, top: top.i, sessions: per.length };
    }).filter(Boolean).sort(function (a, b) { return b.rel - a.rel; });
  }

  // how much a sector varies from lap to lap: the median distance from the typical time, scaled to match a standard deviation (one odd lap does not blow it up)
  function spreadOf(v, typ) { var d = M.median(v.map(function (x) { return Math.abs(x - typ); })); return d === null ? null : d * 1.4826; }

  // one entry per track (layout) + class: the car with your fastest best lap there (another car on the same track says little more); keeps the order
  function fastestCar(list) {
    var pick = {};
    list.forEach(function (f) { var k = R.trackKey(f.track, f.layout) + '\u0001' + (R.className(f.cls) || f.cls); if (!pick[k] || f.best < pick[k].best) pick[k] = f; });
    return list.filter(function (f) { return pick[R.trackKey(f.track, f.layout) + '\u0001' + (R.className(f.cls) || f.cls)] === f; });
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

  // repeat weaknesses over all tracks + cars: a sector that was the weakest in at least `min` (default 3) of the recent sessions there
  function repeats(list, min) {
    var out = [];
    list.forEach(function (f) { f.sectors.forEach(function (s) { if (s.weakest >= (min > 0 ? min : 3)) out.push({ f: f, sector: s, seen: s.weakest, of: f.sessions }); }); });
    return out.sort(function (a, b) { return b.seen / b.of - a.seen / a.of || b.sector.loss - a.sector.loss; });
  }

  // ---------- driving lines (api/segments?line=: per reading [metres into the lap, x, z, km/h, throttle %, brake %] one after another, -1 = not known) ----------
  var LS = 6;
  // a line in one stretch of the lap (from, len metres; it may run over the line), braking looked for up to `pre` m (default 150) before it.
  // -> { entry, min, exit (km/h), minAt (m into the lap), brakeAt (m: where the braking for the slowest point starts), brakeMax (%),
  //      throttleAt (m: full throttle again after the slowest point) }, a field null = not in the data / did not happen; null = no line here
  function lineSpot(line, from, len, L, pre) {
    if (!line || !(L > 0) || !(len > 0)) return null;
    pre = pre >= 0 ? pre : 150;
    var start = from - pre, pts = [], i, j;
    for (i = 0; i + LS <= line.length; i += LS) {
      var r = ((line[i] - start) % L + L) % L;
      if (r <= len + pre) pts.push({ r: r, d: line[i], v: line[i + 3], t: line[i + 4], b: line[i + 5] });
    }
    pts.sort(function (a, b) { return a.r - b.r; });
    var inside = pts.filter(function (p) { return p.r >= pre; });
    if (inside.length < 3) return null;
    var o = { entry: null, min: null, minAt: null, exit: null, brakeAt: null, brakeMax: null, throttleAt: null }, k = -1;
    pts.forEach(function (p, n) {
      if (p.r < pre || !(p.v >= 0)) return;
      if (o.entry === null) o.entry = p.v;
      if (o.min === null || p.v < o.min) { o.min = p.v; o.minAt = p.d; k = n; }
      o.exit = p.v;
    });
    if (k >= 0) {
      for (j = k; j >= 0 && !(pts[j].b >= 10); j--) {}                                      // the last braking before the slowest point ...
      if (j >= 0) {
        var mx = 0; for (; j >= 0 && pts[j].b >= 10; j--) mx = Math.max(mx, pts[j].b);      // ... back to where it started
        o.brakeAt = pts[j + 1].d; o.brakeMax = mx;
      }
      for (j = k; j < pts.length; j++) if (pts[j].t >= 95) { o.throttleAt = pts[j].d; break; }
    }
    return o;
  }
  // the median of each field over several laps' lineSpot (nulls left out); n = how many laps had this stretch
  function lineMedian(list) {
    list = (list || []).filter(Boolean); if (!list.length) return null;
    var o = { n: list.length };
    ['entry', 'min', 'minAt', 'exit', 'brakeAt', 'brakeMax', 'throttleAt'].forEach(function (f) {
      var v = list.map(function (x) { return x[f]; }).filter(function (x) { return x !== null && x !== undefined; }).sort(function (a, b) { return a - b; });
      o[f] = !v.length ? null : v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    });
    return o;
  }
  // tips for one spot: your fastest lap there (best = lineSpot) against your usual (lineMedian of your recent laps). L = lap length (metres wrap round the
  // line). -> [{ k: 'brake' | 'brakeHard' | 'min' | 'throttle' | 'exit', d (the difference, m / km/h / %), best, usual }], biggest first-ish in driving order;
  // [] = your usual is like your fastest here. Only differences big enough to feel: 5 m, 2 km/h, 10 % brake.
  function spotTips(best, usual, L) {
    var out = []; if (!best || !usual) return out;
    function dm(a, b) { if (a === null || b === null || a === undefined || b === undefined) return null; var d = a - b; if (L > 0) { if (d > L / 2) d -= L; else if (d < -L / 2) d += L; } return d; }
    function dv(a, b) { return a === null || b === null || a === undefined || b === undefined ? null : a - b; }
    var b = dm(best.brakeAt, usual.brakeAt);                                                  // + = your fastest lap braked later
    if (b !== null && Math.abs(b) >= 5) out.push({ k: 'brake', d: b, best: best.brakeAt, usual: usual.brakeAt });
    var h = dv(best.brakeMax, usual.brakeMax);
    if (h !== null && h >= 10) out.push({ k: 'brakeHard', d: h, best: best.brakeMax, usual: usual.brakeMax });
    var m = dv(best.min, usual.min);
    if (m !== null && Math.abs(m) >= 2) out.push({ k: 'min', d: m, best: best.min, usual: usual.min });
    var t = dm(usual.throttleAt, best.throttleAt);                                             // + = your fastest lap was on full throttle sooner
    if (t !== null && Math.abs(t) >= 5) out.push({ k: 'throttle', d: t, best: best.throttleAt, usual: usual.throttleAt });
    var e = dv(best.exit, usual.exit);
    if (e !== null && Math.abs(e) >= 2) out.push({ k: 'exit', d: e, best: best.exit, usual: usual.exit });
    return out;
  }
  // optimal.json -> one line (the pieces of your best segments in order; a missing piece leaves a gap) and how many pieces are known
  function optimalLine(opt) {
    var out = [], have = 0, last = -1;
    ((opt && opt.pieces) || []).forEach(function (p) {
      if (!p || !p.line || p.line.length < LS) return; have++;
      for (var i = 0; i + LS <= p.line.length; i += LS) { if (p.line[i] <= last) continue; last = p.line[i]; for (var k = 0; k < LS; k++) out.push(p.line[i + k]); }
    });
    return { line: out, have: have, n: opt && opt.n ? opt.n : 0 };
  }

  P.potentialMath = { markOld: markOld, tracks: tracks, optimal: optimal, segments: segments, focus: focus, zones: zones, segSessions: segSessions, windows: windows, sectorAt: sectorAt, repeats: repeats, fastestCar: fastestCar,
                      lineSpot: lineSpot, lineMedian: lineMedian, spotTips: spotTips, optimalLine: optimalLine, turns: turns,
                      apexes: apexes, turnLabel: turnLabel, whereOnLap: whereOnLap, paceOf: paceOf, classTracks: classTracks, levelOver: levelOver, raceLine: raceLine, setTurns: function (t) { TURNS = t || null; } };
  // the turn table, loaded once in the page (pages wait for it before they draw turns; without it the turns come from your speed as before)
  P.potentialMath.ready = typeof fetch === 'function' && typeof document !== 'undefined' ? fetch('data/turns.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (t) { TURNS = t || null; }, function () {}) : Promise.resolve();
  if (typeof module !== 'undefined') module.exports = P.potentialMath;
})(typeof window !== 'undefined' ? window : globalThis);
