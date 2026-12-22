// Race Pace page. Overview: your level (race pace % vs the alien sheet + category), speed progress, all tracks. A track (#t=...): fastest / most consistent /
// most driven car, the alien reference, progress on that track, your cars; a car (&c=...): its sessions and laps. Maths: pace-math.js, sheet: pace-ref.js, text: format.js.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, M = P.paceMath, R = P.paceRef, H = P.hub, esc = H.esc;
  function $(id) { return document.getElementById(id); }
  var data = null, ref = {}, refInfo = null, types = ['Race'], period = 0, ver = 'current', current = null, cls = null, slow = 0.05, find = '', route = { t: '', c: '' }, selSession = -1;
  var COL = { counted: 'var(--lime)', wet: 'var(--blue)', slow: 'var(--red)', pit: '#7E8084', best: 'var(--purple)', dim: '#55575A' };   // pit / out grey: yellow is too close to lime
  H.header('pace');

  // ---------- data ----------
  function load() {
    H.loadPace(function (i) {
      $('prog').hidden = false; $('prog').firstChild.style.width = (i.total ? Math.round(100 * i.done / i.total) : 0) + '%';
      $('srcLine').textContent = 'Reading result files: ' + i.done + ' / ' + i.total + (i.folder ? ' · ' + i.folder : '');
    }, function (i) { $('prog').hidden = true; data = i; H.setWho(i.names && i.names[0]); render(); if (!watching) { watching = true; H.watchPace(i.gen, function (n) { data = n; render(); }); } });
  }
  var watching = false;                                                                // new laps / result files: the page follows by itself (hub.js watchPace)
  function loadRef() {
    var p = H.inApp ? H.json('api/reference') : fetch('data/alien-times.csv').then(function (r) { return r.text(); }).then(function (csv) { return { csv: csv, source: 'app' }; });
    p.then(function (r) { refInfo = r; ref = R.parse(r.csv); render(); }, function () { refInfo = null; });
  }
  document.addEventListener('pw-names', function () { setTimeout(load, 300); });

  // ---------- filters / routing ----------
  function seg(id, fn) {
    $(id).onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); fn(b.getAttribute('data-v')); render();
    };
  }
  seg('segTypes', function (v) { types = v ? v.split(',') : null; });
  seg('segPeriod', function (v) { period = Number(v); });
  seg('segVer', function (v) { ver = v; });
  seg('segCls', function (v) { cls = v; try { localStorage.setItem('pw-pace-class', v); } catch (e) {} });
  try { cls = localStorage.getItem('pw-pace-class'); } catch (e) {}
  $('slowSel').onchange = function () { slow = Number(this.value); render(); };
  $('find').oninput = function () { find = this.value.trim().toLowerCase(); if (data) overview(); };
  $('back').onclick = function () { go('', ''); };
  var carShown = false;
  function readHash() { var h = new URLSearchParams(location.hash.slice(1)); route = { t: h.get('t') || '', c: h.get('c') || '' }; carShown = false; }
  function go(t, c) { location.hash = t ? 't=' + encodeURIComponent(t) + (c ? '&c=' + encodeURIComponent(c) : '') : ''; }
  window.addEventListener('hashchange', function () { readHash(); selSession = -1; render(); window.scrollTo(0, 0); });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(render, 150); });
  readHash();

  // ---------- grouping ----------
  function trackKey(s) { return R.trackKey(s.track, s.layout); }                       // every layout is its own track
  function refFor(sheet, cls) { var t = ref[sheet], c = R.className(cls); return t && c ? t[c] || null : null; }
  // game versions: a session below the sheet's patch for its track + class (else below the newest major version you drove) is old: never counted;
  // 'current' = left out, 'all' = shown, marked OLD (a track / car with only old sessions shows their numbers, marked, outside your level)
  function markOld() {
    current = null; data.sessions.forEach(function (s) { var m = R.major(s.version); if (m && (!current || m > current)) current = m; });
    data.sessions.forEach(function (s) { var rf = refFor(R.trackName(s.track, s.layout), s['class']); s.old = R.isOld(s.version, rf && rf.patch, current); });
  }
  function sessions() { var from = period ? Date.now() / 1000 - period * 86400 : 0; return data.sessions.filter(function (s) { return s.time >= from && (ver === 'all' || !s.old) && clsOf(s) === cls; }); }
  // the whole page shows one class (the sheet's classes; a class the sheet does not know by its own name)
  var CLASS_LABEL = { LMH: 'Hypercar', LMP2wec: 'LMP2', LMP2elms: 'LMP2 ELMS', LMP3: 'LMP3', LMGT3: 'GT3', GTE: 'GTE', Innovative: 'Innovative' };
  function clsOf(s) { return R.className(s['class']) || String(s['class'] || ''); }
  function clsName(c) { return CLASS_LABEL[c] || c; }
  function classButtons() {
    var laps = {}; data.sessions.forEach(function (s) { if (!s.old) { var c = clsOf(s); laps[c] = (laps[c] || 0) + s.laps.length; } });
    var all = Object.keys(CLASS_LABEL); data.sessions.forEach(function (s) { if (all.indexOf(clsOf(s)) < 0) all.push(clsOf(s)); });
    if (all.indexOf(cls) < 0) cls = all.slice().sort(function (a, b) { return (laps[b] || 0) - (laps[a] || 0); })[0];   // default: the class you drove most
    $('segCls').innerHTML = all.map(function (c) { return '<button data-v="' + esc(c) + '"' + (c === cls ? ' class="on"' : '') + '>' + esc(clsName(c)) + '</button>'; }).join('');
  }
  function counted(list) { var cur = list.filter(function (s) { return !s.old; }); return cur.length ? cur : list; }
  function oldChip(v) { return '<span class="chip dim" title="driven on an older game version: not counted">OLD' + (v > 0 ? ' v' + R.major(v).toFixed(1) : '') + '</span>'; }
  function verOf(list) { var v = 0; list.forEach(function (s) { if (s.version > v) v = s.version; }); return v; }
  function byKey(list, keyFn) {
    var m = {}, out = [];
    list.forEach(function (s) { var k = keyFn(s); if (!m[k]) { m[k] = { key: k, sessions: [], last: 0, laps: 0 }; out.push(m[k]); } m[k].sessions.push(s); m[k].last = Math.max(m[k].last, s.time); m[k].laps += s.laps.length; });
    return out;
  }
  // a track: its classes (stats + reference) and cars; main = the class with most laps
  function trackInfo(g) {
    var s0 = g.sessions[g.sessions.length - 1];
    g.course = s0.track; g.sheet = R.trackName(s0.track, s0.layout); g.base = g.sheet || s0.track; g.layout = R.layoutLabel(s0.layout); g.name = g.base; g.known = !!ref[g.sheet];
    g.classes = byKey(g.sessions, function (s) { return s['class']; }).map(function (c) { c.c = M.combine(counted(c.sessions), slow, types); c.old = c.sessions.every(function (s) { return s.old; }); c.ref = refFor(g.sheet, c.key); return c; }).sort(function (a, b) { return b.laps - a.laps; });
    g.cars = byKey(g.sessions, function (s) { return s.car; }).map(function (c) { c.cls = c.sessions[0]['class']; c.c = M.combine(counted(c.sessions), slow, types); c.old = c.sessions.every(function (s) { return s.old; }); c.ref = refFor(g.sheet, c.cls); return c; }).sort(function (a, b) { return b.last - a.last; });
    g.main = g.classes.filter(function (c) { return !c.old; })[0] || g.classes[0]; g.old = g.main.old;
    return g;
  }
  function ratio(t, base) { return t > 0 && base > 0 ? t / base : null; }
  function paceRatio(c) { return c.ref && c.c.dry.clean >= 5 ? ratio(c.c.dry.pace, c.ref.race[0]) : null; }   // old-only classes / cars too: shown, marked OLD
  function hotRatio(c) { return c.ref ? ratio(c.c.dry.best, c.ref.hot) : null; }
  function catColor(k) { return 'var(--cat' + k.index + ')'; }                          // the sheet's colours, one set per hub theme (hub.css --cat0..5)
  function catChip(r) { var k = R.category(r); return k ? '<span class="chip" style="background:' + catColor(k) + ';color:var(--cat-ink)">' + esc(k.name.toUpperCase()) + '</span>' : ''; }

  function render() {
    if (!data) return;
    if (route.c && !carShown) {                                                            // a link to a car (Sessions, Home): show it in its own class
      carShown = true; var hit = data.sessions.filter(function (s) { return s.car === route.c && trackKey(s) === route.t; })[0];
      if (hit) cls = clsOf(hit);
    }
    markOld(); classButtons();
    $('lvlSub').textContent = clsName(cls) + ': how far you are behind the fastest drivers (the "alien" times of the LMU laptimes sheet). Lower is better.';
    var n = data.sessions.length, laps = 0; data.sessions.forEach(function (s) { laps += s.laps.length; });
    $('srcLine').innerHTML = data.error ? '<span class="red">' + esc(data.error) + '</span>' :
      F.count(n) + ' sessions · ' + F.count(laps) + ' laps as <b>' + esc((data.names || []).join(', ') || 'nobody yet: click your name top right') + '</b>';
    var tracks = byKey(sessions(), trackKey).map(trackInfo), per = {};
    tracks.forEach(function (t) { per[t.base] = (per[t.base] || 0) + 1; });
    tracks.forEach(function (t) { if (per[t.base] > 1 && t.layout) t.name = t.base + ' · ' + R.variantLabel(t.base, t.sessions[0].layout); });   // several layouts of one track: name them
    var g = route.t && tracks.filter(function (x) { return x.key === route.t; })[0];
    $('ov').hidden = !!g; $('tv').hidden = !g;
    if (g) trackPage(g); else overview(tracks);
  }

  // ---------- overview ----------
  var lastTracks = [];
  function overview(tracks) {
    if (tracks) lastTracks = tracks; else tracks = lastTracks;
    level(tracks); progress();
    var h = '<thead><tr><th>Track</th><th>Class</th><th class="num">Cars</th><th class="num">Sessions</th><th class="num">Laps</th><th class="num">Best lap</th><th class="num">Fastest lap %</th>' +
      '<th class="num">' + paceLabel() + '</th><th class="num">Race pace %</th><th>Category</th><th class="num">Last driven</th></tr></thead><tbody>';
    var shown = tracks.filter(function (t) { return !find || (t.name + ' ' + t.course + ' ' + t.cars.map(function (c) { return c.key; }).join(' ')).toLowerCase().indexOf(find) >= 0; })
      .sort(function (a, b) { return b.last - a.last; });
    shown.forEach(function (t) {
      var m = t.main, d = m.c.dry, best = bestCar(t.cars.filter(function (c) { return c.cls === m.key; }), false), pr = paceRatio(m);
      h += '<tr class="click" data-t="' + esc(t.key) + '"' + (t.old ? ' style="opacity:.55"' : '') + '><td><b>' + esc(t.name) + '</b>' + (t.old ? ' ' + oldChip(verOf(t.sessions)) : '') + '<span class="two">' + esc(t.course + (t.layout ? ' · layout ' + t.layout : '') + (t.known ? '' : ' · not in the sheet')) + '</span></td><td>' + esc(m.key) +
        '</td><td class="num">' + t.cars.length + '</td><td class="num">' + t.sessions.length + '</td><td class="num">' + F.count(t.laps) + '</td><td class="num purple">' + F.lap(d.best) +
        '<span class="two">' + esc(best ? best.key : '') + '</span></td><td class="num">' + F.pctOver(hotRatio(m)) + '</td><td class="num">' + F.lap(d.pace) + '<span class="two">' + (d.clean ? d.clean + ' laps' : '') +
        '</span></td><td class="num"><b>' + F.pctOver(pr) + '</b></td><td>' + (t.old ? '' : catChip(pr)) + '</td><td class="num muted">' + F.day(t.last) + '</td></tr>';
    });
    // every track of the sheet is listed: the ones without a session here at the bottom, dimmed (driven before = only on an old game version or outside the period)
    var have = {}, ever = {};
    tracks.forEach(function (t) { if (t.sheet) have[t.sheet] = 1; });
    var from = period ? Date.now() / 1000 - period * 86400 : 0;
    data.sessions.forEach(function (s) { var n = R.trackName(s.track, s.layout); if (n && clsOf(s) === cls) ever[n] = Math.max(ever[n] || 0, s.time >= from ? 2 : 1); });   // 2 = in the period (so: old version only)
    var rest = Object.keys(ref).filter(function (n) { return !have[n] && ref[n][cls] && (!find || n.toLowerCase().indexOf(find) >= 0); }).sort();
    rest.forEach(function (n) {
      h += '<tr style="opacity:.45"><td><b>' + esc(n) + '</b><span class="two">' + (ever[n] === 2 ? 'only driven on an older game version' : ever[n] ? 'not driven in this period' : 'not driven yet') + '</span></td><td colspan="10"></td></tr>';
    });
    if (!shown.length && !rest.length) h += '<tr><td colspan="11" class="empty">' + (data.sessions.length ? 'Nothing here (check the period and the search).' : 'No sessions of yours found. Click your name top right.') + '</td></tr>';
    $('tracks').innerHTML = h + '</tbody>';
  }
  $('tracks').onclick = function (e) { var r = e.target.closest('tr[data-t]'); if (r) go(r.getAttribute('data-t'), ''); };
  // the fastest of these cars: by lap time, or (rel) by % over the alien hotlap of its own class (so a Hypercar does not always win); without a reference by lap time
  function bestCar(cars, rel) {
    var b = null, score = function (c) { return rel && hotRatio(c) ? hotRatio(c) : (rel ? 50 + c.c.dry.best : c.c.dry.best); };
    cars.forEach(function (c) { if (c.c.dry.best && (!b || score(c) < score(b))) b = c; }); return b;
  }
  function paceLabel() { return types && types.length === 1 ? 'Race pace' : 'Pace'; }

  // your level: the average race-pace % over every track + class with a reference and at least 5 counted laps
  function level(tracks) {
    var pr = [], hr = [], used = 0;
    tracks.forEach(function (t) { t.classes.forEach(function (c) { if (c.old) return; var p = paceRatio(c), b = hotRatio(c); if (p) { pr.push(p); used++; } if (b) hr.push(b); }); });   // old versions never count
    var avg = M.mean(pr), k = R.category(avg), avgQ = M.mean(hr), q = R.category(avgQ);
    $('lvlPace').textContent = F.pctOver(avg); $('lvlCat').textContent = k ? k.name : '--'; $('lvlCat').style.color = k ? catColor(k) : '';
    $('lvlHot').textContent = F.pctOver(avgQ); $('lvlCatQ').textContent = q ? q.name : '--'; $('lvlCatQ').style.color = q ? catColor(q) : '';
    $('lvlNh').textContent = hr.length; $('lvlN').textContent = used; $('lvlN2').textContent = used === 1 ? 'track / class with a pace' : 'tracks / classes with a pace';
    // the scale: each step = its name, how far behind the alien time it is, what it means in words; "Your race pace" / "Your qualifying" under the step you are in
    var HINT = ['The fastest drivers', 'Close to the top', 'A solid pace', 'Middle of the field', 'Behind the field', 'Far off the pace'];
    function range(i) { var up = (R.BANDS[i][1] - 1) * 100, lo = i ? (R.BANDS[i - 1][1] - 1) * 100 : 0; return !i ? 'up to +' + up.toFixed(1) + ' %' : up === Infinity ? 'over +' + lo.toFixed(1) + ' %' : '+' + lo.toFixed(1) + ' to +' + up.toFixed(1) + ' %'; }
    $('lvlScale').innerHTML = R.BANDS.map(function (b, i) {
      var tags = (k && k.index === i ? '<i class="tag">Your race pace</i>' : '') + (q && q.index === i ? '<i class="tag q">Your qualifying</i>' : '');
      return '<div style="--c:var(--cat' + i + ')" class="' + (tags ? 'on' : '') + '"><b>' + esc(b[0]) + '</b><span class="rng">' + range(i) + '</span><span class="hint">' + HINT[i] + '</span><span class="tags">' + tags + '</span></div>';
    }).join('');
    $('lvlTitle').textContent = k ? 'Your ' + paceLabel().toLowerCase() + ' level is ' + k.name + ': ' + Math.abs((avg - 1) * 100).toFixed(1) + ' % ' + (avg >= 1 ? 'behind' : 'ahead of') + ' the alien race pace' : 'Your level';
    $('lvlFoot').innerHTML = 'Reference: <a class="limec" href="#" id="sheetLink">Ohne Speed\'s LMU laptimes sheet</a>' + (refInfo ? ' (' + (refInfo.source === 'app' ? 'copy in the app' : 'downloaded ' + F.day(Date.parse(refInfo.date) / 1000)) + ')' : ' (not loaded)') +
      '. The sheet\'s categories assume you are consistent. ' + paceLabel() + ' from ' + typesText() + (period ? ', last ' + (period === 90 ? '3' : '12') + ' months' : '') +
      '. Only sessions on the sheet\'s game version for that track and class count (mostly ' + (current ? current.toFixed(1) : '1.4') + '+); older ones are left out' + (ver === 'all' ? ' (shown, marked OLD)' : '') + '.';
    var a = $('sheetLink'); if (a) a.onclick = function (e) { e.preventDefault(); if (refInfo && refInfo.link) window.open(refInfo.link, '_blank'); };
  }
  function typesText() { return types ? types.join(' + ').replace('Qualify', 'qualifying').toLowerCase() + ' sessions' : 'all sessions'; }

  var chart = H.chart;                                                                 // inline SVG charts (hub.js: Sessions uses them too)
  function range(vals, padFrac) { var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), p = (hi - lo) * (padFrac || 0.08) || 1; return [lo - p, hi + p]; }
  function monthTicks(t0, t1) {
    var out = [], d = new Date(t0 * 1000); d.setDate(1); d.setHours(0, 0, 0, 0);
    var months = (t1 - t0) / 2629800, step = months > 18 ? 3 : (months > 8 ? 2 : 1), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (var i = 0; i < 40; i++) { d.setMonth(d.getMonth() + (i ? step : 1)); var t = d.getTime() / 1000; if (t > t1) break; out.push([t, MON[d.getMonth()] + (d.getMonth() === 0 ? ' ' + d.getFullYear() : '')]); }
    return out;
  }
  function pctAxis(v) { return (v >= 0 ? '+' : '') + v.toFixed(1) + '%'; }

  // speed progress (R7, owner 2026-12-15: keep the LINE, drop the cloud of dots): ONE clean line = the average of the last 5 sessions, one dot for now, a title that says the answer,
  // a "how to read this" line. Race pace and fastest lap are two views (one idea per chart); the reference is the alien times (sheet) or the class best of each session.
  var progMode = 'alien', progSer = 'pace';
  function wire(id, set) { $(id).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); set(b.getAttribute('data-v')); progress(); }; }
  wire('segProg', function (v) { progMode = v; });
  wire('chipSer', function (v) { progSer = v; });
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // pts = [{ x: time, y: % over the reference }] oldest first; what = 'race pace' / 'fastest lap'; ref = 'alien time' / 'class best'
  function drawProgress(pts, what, ref, how, id) {
    id = id || { c: 'progressChart', t: 'progTitle', s: 'progSub', empty: 'Not enough sessions in this period' + (progMode === 'alien' ? ' on tracks in the sheet' : '') + '.', title: 'Speed progress' };
    var el = $(id.c), ti = $(id.t); $(id.s).textContent = how;
    if (pts.length < 2) { ti.textContent = id.title; el.innerHTML = '<div class="empty">' + id.empty + '</div>'; return; }
    var ys = pts.map(function (p) { return p.y; }).sort(function (a, b) { return a - b; }), top = Math.max(1, Math.min(15, ys[Math.floor(ys.length * 0.95)] * 1.15)), bottom = Math.min(0, ys[0]);
    var avg = pts.map(function (p, i) { var w = pts.slice(Math.max(0, i - 4), i + 1); return [p.x, M.mean(w.map(function (q) { return Math.min(q.y, top); }))]; });
    if (pts.length >= 6) avg = avg.slice(4);                                               // the line starts where the title starts: the average of the first 5 sessions
    var now = avg[avg.length - 1][1], t0 = avg[0][0], t1 = pts[pts.length - 1].x;
    var d = avg[0][1] - now, mon = MONTHS[new Date(t0 * 1000).getMonth()];
    ti.textContent = pts.length < 6 ? 'Your ' + what + ' is ' + now.toFixed(1) + ' % over the ' + ref
      : Math.abs(d) < 0.1 ? 'Your ' + what + ' is steady, ' + now.toFixed(1) + ' % over the ' + ref
      : 'Your ' + what + ' is now ' + Math.abs(d).toFixed(1) + ' % ' + (d > 0 ? 'closer to' : 'further from') + ' the ' + ref + ' than in ' + mon;
    chart(el, { h: 250, x0: t0, x1: t1, y0: bottom, y1: top, fmtY: pctAxis, ticksX: monthTicks(t0, t1), lines: [{ pts: avg, color: COL.counted }],
      marks: [{ x: t1, y: now, r: 6, color: COL.counted, tip: '<b>Now</b>: ' + now.toFixed(1) + ' % over the ' + esc(ref) + '<br><span class="faint">average of your last ' + Math.min(5, pts.length) + ' sessions</span>' }] });
  }
  function progress() {
    $('chipSer').hidden = progMode !== 'alien';
    var pts = [];
    if (progMode !== 'alien') {
      sessions().forEach(function (s) {
        if ((s.type !== 'Race' && s.type !== 'Qualify') || !(s.classBest > 0)) return;
        var a = M.session(s, slow), d = a.dry.best ? a.dry : a.wet; if (!d.best) return;
        pts.push({ x: s.time, y: (d.best / s.classBest - 1) * 100 });
      });
      return drawProgress(pts, 'fastest lap', 'class best', 'How to read this: every race and qualifying session, your best lap against the fastest lap of your class in that session. 0 % = you were the fastest. The line is your average of the last 5 sessions, lower is faster.');
    }
    sessions().forEach(function (s) {
      var rf = refFor(R.trackName(s.track, s.layout), s['class']); if (!rf || s.old) return;                       // old game versions: not compared
      var d = M.session(s, slow).dry, r = progSer === 'hot' ? (rf.hot ? ratio(d.best, rf.hot) : null) : ((!types || types.indexOf(s.type) >= 0) && d.clean >= 5 ? ratio(d.pace, rf.race[0]) : null);
      if (r) pts.push({ x: s.time, y: (r - 1) * 100 });
    });
    drawProgress(pts, progSer === 'hot' ? 'fastest lap' : paceLabel().toLowerCase(), progSer === 'hot' ? 'alien hotlap' : 'alien race pace',
      'How to read this: ' + (progSer === 'hot' ? 'your fastest lap in each session against the alien hotlap (qualifying pace)' : 'your ' + paceLabel().toLowerCase() + ' in each session against the alien race pace') + ', for tracks in the sheet. 0 % would be the alien time. The line is your average of the last 5 sessions, lower is faster.');
  }

  // ---------- one track ----------
  function trackPage(g) {
    var m = g.main, pr = paceRatio(m);
    $('tTitle').textContent = g.name; $('tCat').innerHTML = g.old ? oldChip(verOf(g.sessions)) : catChip(pr);
    $('tSub').textContent = g.course + (g.layout ? ' · layout ' + g.layout : '') + ' · ' + g.sessions.length + ' sessions, ' + F.count(g.laps) + ' laps, last on ' + F.day(g.last) + (g.known ? '' : ' · this track is not in the reference sheet');
    var now = g.cars.filter(function (c) { return !c.old; }); if (!now.length) now = g.cars;   // cars driven on an old game version do not compete
    var fast = bestCar(now, true), cons = null, most = null;
    now.forEach(function (c) {
      if (c.c.dry.clean >= 10 && c.c.dry.sd && (!cons || c.c.dry.sd < cons.c.dry.sd)) cons = c;
      if (!most || c.laps > most.laps) most = c;
    });
    $('tTiles').innerHTML =
      tile('Fastest car (vs alien of its class)', fast ? (hotRatio(fast) ? F.pctOver(hotRatio(fast)) : F.lap(fast.c.dry.best)) : '--', fast ? fast.key + ' · ' + F.lap(fast.c.dry.best) : '', 'purple') +
      tile('Most consistent car', cons ? F.spread(cons.c.dry.sd) : '--', cons ? cons.key + ' · ' + cons.c.dry.clean + ' counted laps' : 'needs 10 counted laps') +
      tile('Most driven car', most ? F.count(most.laps) + ' laps' : '--', most ? most.key + ' · ' + most.sessions.length + ' sessions' : '') +
      tile(paceLabel() + ' (' + m.key + ')', F.pctOver(pr), pr ? F.lap(m.c.dry.pace) + ' · ' + R.category(pr).name : (m.ref ? 'needs 5 counted laps' : 'no reference'), 'limec') +
      tile('Fastest lap (' + m.key + ')', F.pctOver(hotRatio(m)), m.ref && m.ref.hot ? F.lap(m.c.dry.best) + ' vs alien ' + F.lap(m.ref.hot) + (hotRatio(m) ? ' · ' + R.category(hotRatio(m)).name : '') : 'no reference');
    trackChart(g); refTable(g); carsTable(g);
    var car = route.c && g.cars.filter(function (c) { return c.key === route.c; })[0];
    $('detail').hidden = !car; if (car) detail(g, car);
  }
  function tile(k, v, n, cls) { return '<div class="tile"><div class="k">' + esc(k) + '</div><div class="v ' + (cls || '') + '">' + esc(v) + '</div><div class="n">' + esc(n || '') + '</div></div>'; }

  // progress on this track (R7): the same clean line as the overview, for this track only: race pace or fastest lap vs the alien times; a track without a reference: fastest lap vs the class best
  var tSer = 'pace', tG = null;
  wire('tChipSer', function (v) { tSer = v; if (tG) trackChart(tG); });
  function trackChart(g) {
    tG = g; var withRef = g.classes.some(function (c) { return c.ref; }), pts = [], hot = tSer === 'hot' || !withRef;
    $('tChipSer').hidden = !withRef;
    g.sessions.forEach(function (s) {
      if (s.old) return;                                                                                         // old game versions: not compared
      var d = M.session(s, slow).dry, rf = refFor(g.sheet, s['class']), r = hot ? (rf && rf.hot ? ratio(d.best, rf.hot) : (withRef ? null : ratio(d.best, s.classBest))) : (rf && d.clean >= 3 ? ratio(d.pace, rf.race[0]) : null);
      if (r) pts.push({ x: s.time, y: (r - 1) * 100 });
    });
    drawProgress(pts, hot ? 'fastest lap' : paceLabel().toLowerCase(), !withRef ? 'class best' : hot ? 'alien hotlap' : 'alien race pace',
      withRef ? 'How to read this: each session on this track against the ' + (hot ? 'alien hotlap' : 'alien race pace') + '. 0 % would be the alien time. The line is your average of the last 5 sessions, lower is faster.'
              : 'This track is not in the reference sheet: your fastest lap in each session against the fastest lap of your class. 0 % = you were the fastest. Lower is faster.',
      { c: 'tChart', t: 'tProgTitle', s: 'tProgSub', empty: 'Not enough sessions on this track to draw a line yet.', title: 'Speed progress on this track' });
  }

  // the sheet's times for this track (the classes you drove), with the column your pace falls in marked
  function refTable(g) {
    var H_ = ['Hotlap', '100%', '101%', '102%', '103%', '104%', '105%', '106%', '107%'], h = '<thead><tr><th>Class</th>' + H_.map(function (x, i) { return '<th class="num"' + (i ? ' style="color:var(--col' + (i - 1) + ')' + '"' : '') + '>' + x + '</th>'; }).join('') + '</tr></thead><tbody>';
    var any = false;
    g.classes.forEach(function (c) {
      if (!c.ref) return; any = true;
      var pr = paceRatio(c), col = pr ? Math.max(0, Math.min(7, Math.round((pr - 1) * 100))) : -1;
      h += '<tr><td><b>' + esc(R.className(c.key)) + '</b><span class="two">' + esc(c.ref.car) + (c.ref.patch ? ' · times for game ' + c.ref.patch.toFixed(1) + '+' : '') + '</span></td><td class="num purple">' + F.lap(c.ref.hot) + '</td>' +
        c.ref.race.map(function (t, i) { var cc = 'var(--col' + i + ')'; return '<td class="num" style="' + (i === col ? 'background:' + cc + ';color:var(--cat-ink);font-weight:800' : 'color:' + cc) + '">' + F.lap(t) + '</td>'; }).join('') + '</tr>';
      h += '<tr><td class="faint">You</td><td class="num">' + F.lap(c.c.dry.best) + '</td><td colspan="8" class="muted">' + (pr ? paceLabel() + ' ' + F.lap(c.c.dry.pace) + ' = ' + F.pctOver(pr) + ' · ' + R.category(pr).name : 'not enough counted laps for a pace') + '</td></tr>';
    });
    h += '<tr><td colspan="10" class="faint">Race pace, if you are consistent: ~100 % Alien · 101 % Competitive · 102-103 % Good · 104-105 % Midpack · 106 % Tail-ender · 107 % or more Offline</td></tr>';
    $('refTbl').innerHTML = any ? h + '</tbody>' : '<tbody><tr><td class="empty">This track is not in the reference sheet.</td></tr></tbody>';
  }

  function carsTable(g) {
    var h = '<thead><tr><th>Car</th><th>Class</th><th class="num">Sessions</th><th class="num">Laps</th><th class="num">Best lap</th><th class="num">Fastest lap %</th><th class="num">Optimal</th><th class="num">To gain</th>' +
      '<th class="num">' + paceLabel() + '</th><th class="num">Race pace %</th><th class="num">Consistency</th><th class="num">Wet best</th><th class="num">Wet pace</th><th class="num">Last driven</th></tr></thead><tbody>';
    g.cars.forEach(function (c) {
      var d = c.c.dry, w = c.c.wet, pr = paceRatio(c);
      h += '<tr class="click' + (c.key === route.c ? ' sel' : '') + '" data-c="' + esc(c.key) + '"><td><b>' + esc(c.key) + '</b>' + (c.old ? ' ' + oldChip(verOf(c.sessions)) : '') + '</td><td>' + esc(c.cls) + '</td><td class="num">' + c.sessions.length + '</td><td class="num">' + F.count(c.laps) +
        '</td><td class="num purple">' + F.lap(d.best) + '</td><td class="num">' + F.pctOver(hotRatio(c)) + '</td><td class="num green">' + F.lap(d.optimal) + '</td><td class="num muted">' + (d.best && d.optimal ? F.plusSec(d.best - d.optimal) : '--') +
        '</td><td class="num">' + F.lap(d.pace) + '<span class="two">' + (d.clean ? d.clean + ' laps' : '') + '</span></td><td class="num"><b>' + F.pctOver(pr) + '</b></td><td class="num muted">' + F.spread(d.sd) +
        '</td><td class="num blue">' + F.lap(w.best) + '</td><td class="num blue">' + F.lap(w.pace) + '</td><td class="num muted">' + F.day(c.last) + '</td></tr>';
    });
    $('cars').innerHTML = h + '</tbody>';
  }
  $('cars').onclick = function (e) { var r = e.target.closest('tr[data-c]'); if (r) { go(route.t, r.getAttribute('data-c')); } };

  // ---------- one car on a track ----------
  function detail(g, car) {
    var d = car.c.dry, w = car.c.wet, list = car.sessions.map(function (s) { return { s: s, a: M.session(s, slow) }; });
    if (selSession < 0 || selSession >= list.length) selSession = list.length - 1;
    $('dTitle').textContent = car.key; $('dClass').innerHTML = '<span class="chip lime">' + esc(car.cls) + '</span>';
    $('dSub').textContent = car.sessions.length + ' sessions on ' + g.name + ', last on ' + F.day(car.last) + '. ' + paceLabel() + ' from ' + typesText() + '.';
    var bestS = null; list.forEach(function (x) { if (x.a.dry.best && x.a.dry.best === d.best) bestS = x.s; });
    var lastRace = list.filter(function (x) { return x.s.type === 'Race' && x.s.classBest && x.a.dry.best; }).pop();
    $('dTiles').innerHTML = tile('Best lap', F.lap(d.best), (hotRatio(car) ? F.pctOver(hotRatio(car)) + ' vs alien hotlap · ' : '') + (bestS ? F.day(bestS.time) + ' · ' + bestS.type : ''), 'purple') +
      tile('Optimal lap', F.lap(d.optimal), d.sectors[0] ? 'S1 ' + F.sector(d.sectors[0]) + ' · S2 ' + F.sector(d.sectors[1]) + ' · S3 ' + F.sector(d.sectors[2]) : '', 'green') +
      tile('To gain', d.best && d.optimal ? F.plusSec(d.best - d.optimal) : '--', 'best lap minus optimal') +
      tile(paceLabel(), F.lap(d.pace), d.clean ? d.clean + ' counted laps' + (paceRatio(car) ? ' · ' + F.pctOver(paceRatio(car)) : '') : 'no counted laps') +
      tile('Consistency', F.spread(d.sd), 'spread of the counted laps') +
      tile('Wet', F.lap(w.best), w.pace ? 'pace ' + F.lap(w.pace) + ' · ' + w.clean + ' laps' : 'no wet laps', 'blue') +
      tile('Last race vs class best', lastRace ? F.pctOver(lastRace.a.dry.best / lastRace.s.classBest) : '--', lastRace ? 'class best ' + F.lap(lastRace.s.classBest) : 'no race yet');

    var el = $('dChart'), pts = list.map(function (x, i) { return { i: i, x: x }; }).filter(function (p) { return p.x.a.dry.best; });
    if (!pts.length) el.innerHTML = '<div class="empty">No dry laps.</div>';
    else {
      var vals = []; pts.forEach(function (p) { vals.push(p.x.a.dry.best); if (p.x.a.dry.pace) vals.push(p.x.a.dry.pace); });
      var rg = range(vals), marks = [], pace = [];
      pts.forEach(function (p) {
        var a = p.x.a.dry, s = p.x.s, t = '<b>' + F.day(s.time) + '</b> · ' + esc(s.type) + '<br>Best <span class="mono purple">' + F.lap(a.best) + '</span><br>Pace <span class="mono">' + F.lap(a.pace) + '</span> (' + a.clean + ' laps)';
        marks.push({ x: p.i, y: a.best, r: p.i === selSession ? 6 : 4.5, color: COL.best, tip: t, i: p.i });
        if (a.pace) { marks.push({ x: p.i, y: a.pace, r: p.i === selSession ? 6 : 4.5, color: COL.counted, tip: t, i: p.i }); pace.push([p.i, a.pace]); }
      });
      chart(el, { h: 240, x0: -0.5, x1: list.length - 0.5, y0: rg[0], y1: rg[1], fmtY: F.lap, lines: [{ pts: pace, color: COL.counted }], marks: marks, click: function (m) { openSession(list[m.i].s); } });
      el.insertAdjacentHTML('beforeend', '<div class="legend"><span><i style="background:var(--purple)"></i>Best lap</span><span><i style="background:var(--lime)"></i>Pace (counted laps)</span><span class="faint">Click a session for its laps (Sessions page)</span></div>');
    }
    sessTable(list, function (i) { openSession(list[i].s); });
  }

  function sessTable(list, pick) {
    var h = '<thead><tr><th>Date</th><th>Session</th><th>Game</th><th class="num">Laps</th><th class="num">Counted</th><th class="num">Best</th><th class="num">Optimal</th><th class="num">Pace</th><th class="num">Consistency</th>' +
      '<th class="num">Wet best</th><th class="num">Class pos</th><th class="num">Class best</th><th class="num">vs class best</th><th></th></tr></thead><tbody>';
    for (var i = list.length - 1; i >= 0; i--) {
      var s = list[i].s, a = list[i].a, d = a.dry, wet = a.wet.laps > 0;
      h += '<tr class="click' + (i === selSession ? ' sel' : '') + '" data-i="' + i + '"><td>' + F.day(s.time) + '</td><td>' + esc(s.type) + (s.setting && s.setting !== 'Multiplayer' ? ' <span class="faint">offline</span>' : '') + '</td><td>' + (s.old ? oldChip(s.version) : '<span class="muted">' + (s.version > 0 ? 'v' + s.version.toFixed(2) : '?') + '</span>') + '</td><td class="num">' + s.laps.length +
        '</td><td class="num">' + (d.clean + a.wet.clean) + '</td><td class="num purple">' + F.lap(d.best) + '</td><td class="num green">' + F.lap(d.optimal) + '</td><td class="num">' + F.lap(d.pace) +
        '</td><td class="num muted">' + F.spread(d.sd) + '</td><td class="num blue">' + F.lap(a.wet.best) + '</td><td class="num">' + (s.classPos ? 'P' + s.classPos + ' / ' + s.classCars : '--') +
        '</td><td class="num muted">' + F.lap(s.classBest) + '</td><td class="num">' + F.pctOver(d.best && s.classBest ? d.best / s.classBest : null) + '</td><td>' + (wet ? '<span class="chip wet">WET</span>' : '') + '</td></tr>';
    }
    $('sessTbl').innerHTML = h + '</tbody>';
    $('sessTbl').onclick = function (e) { var r = e.target.closest('tr[data-i]'); if (r) pick(Number(r.getAttribute('data-i'))); };
  }

  // a session's own laps live on the Sessions page (V4.1: one place for a session; this page keeps the pace over many sessions)
  function openSession(s) { location.href = 'sessions.html#s=' + encodeURIComponent(s.file + '|' + s.car); }
  load(); loadRef();
})(window);
