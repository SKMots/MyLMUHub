// Sessions page (Analyse, V4.1, owner 2026-12-14: one place for a session). The list = every session of yours (api/pace: result files + the one you drive
// now), newest first, filtered by class / type / text; a session (#s=file|car) = its numbers, its laps (chart + table: which count for the pace and why not),
// links to Race Pace (that track + car) and the laps the app recorded in it (api/laps?list=1, V4.0 recorder; the lap viewer is V4.2).
// Below: "Manage result files" (was the My sessions page under Settings): hide / give to a guest / take back / restore / delete files (api/sessions).
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, M = P.paceMath, R = P.paceRef, H = P.hub, esc = H.esc;
  function $(id) { return document.getElementById(id); }
  var data = null, rec = [], cls = '', type = '', find = '', SLOW = 0.05;
  var COL = { counted: 'var(--lime)', wet: 'var(--blue)', slow: 'var(--red)', pit: '#7E8084', dim: '#55575A' };
  var TY = { Practice: 'P', Qualify: 'Q', Race: 'R', Warmup: 'W' };
  var CLASS_LABEL = R.CLASS_LABEL;   // as on Race Pace
  H.header('sessions');

  function keyOf(s) { return s.file + '|' + s.car; }
  function trackOf(s) { return R.trackName(s.track, s.layout) || s.track; }
  function clsOf(s) { return R.className(s['class']) || String(s['class'] || ''); }
  function tile(k, v, n, c) { return '<div class="tile"><div class="k">' + esc(k) + '</div><div class="v ' + (c || '') + '">' + v + '</div><div class="n">' + (n || '') + '</div></div>'; }
  // the app's recorded laps of a session: the recording whose session start is within 15 min of the result file's session time (shortcut: matched by time only,
  // not by track name - the game's names differ between the two; good enough as one PC drives one session at a time)
  // a recording goes to ONE session: the closest in time (two sessions 12 min apart both claimed the same laps)
  function recOf(s) {
    var best = null; rec.forEach(function (r) { var d = Math.abs(r.start - s.time); if (d <= 900 && (!best || d < best.d)) best = { d: d, r: r }; }); if (!best) return null;
    var closer = data && data.sessions.some(function (o) { return o !== s && Math.abs(best.r.start - o.time) < best.d; });
    return closer ? null : best.r;
  }

  // ---------- the list ----------
  function seg(id, fn) {
    $(id).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); fn(b.getAttribute('data-v')); list(); };
  }
  seg('segCls', function (v) { cls = v; });
  seg('segType', function (v) { type = v; });
  $('find').oninput = function () { find = this.value.trim().toLowerCase(); list(); };

  function classButtons() {
    var seen = []; data.sessions.forEach(function (s) { var c = clsOf(s); if (c && seen.indexOf(c) < 0) seen.push(c); });
    $('segCls').innerHTML = '<button data-v=""' + (cls ? '' : ' class="on"') + '>All classes</button>' + seen.map(function (c) { return '<button data-v="' + esc(c) + '"' + (c === cls ? ' class="on"' : '') + '>' + esc(CLASS_LABEL[c] || c) + '</button>'; }).join('');
  }
  function shown() {
    return data.sessions.filter(function (s) {
      return (!cls || clsOf(s) === cls) && (!type || s.type === type) && (!find || (trackOf(s) + ' ' + s.track + ' ' + s.car + ' ' + s['class'] + ' ' + R.classLabel(s['class'])).toLowerCase().indexOf(find) >= 0);
    }).sort(function (a, b) { return b.time - a.time; });
  }
  function list() {
    if (!data) return;
    var l = shown(), t = $('list');
    $('count').textContent = l.length + (l.length === data.sessions.length ? '' : ' of ' + data.sessions.length) + ' sessions';
    if (!l.length) { t.innerHTML = '<tbody><tr><td class="empty">' + (data.sessions.length ? 'No sessions match.' : 'No sessions of yours found yet. Your driver names are set on Settings.') + '</td></tr></tbody>'; return; }
    var h = '<thead><tr><th></th><th>When</th><th>Track</th><th>Car</th><th class="num">Laps</th><th class="num">Best</th><th class="num">Race pace</th><th class="num">Result</th><th>Recorded</th></tr></thead><tbody>';
    l.forEach(function (s) {
      var a = M.session(s, SLOW), d = a.dry.best ? a.dry : a.wet, wet = !a.dry.best && a.wet.best, r = recOf(s);
      h += '<tr class="click" data-k="' + esc(keyOf(s)) + '"><td><span class="ty ' + (TY[s.type] || '') + '" title="' + esc(s.type) + '">' + (TY[s.type] || esc(s.type.charAt(0))) + '</span></td>' +
        '<td>' + F.day(s.time) + '<span class="two">' + esc(F.wallClock(s.time * 1000)) + '</span></td><td>' + esc(trackOf(s)) + '</td><td>' + esc(s.car) + '<span class="two">' + esc(R.classLabel(s['class'])) + '</span></td>' +
        '<td class="num">' + s.laps.length + '</td><td class="num purple">' + F.lap(d.best) + '</td><td class="num">' + F.lap(d.pace) + '</td>' +
        '<td class="num">' + (s.classPos && s.type !== 'Practice' ? 'P' + s.classPos + ' / ' + s.classCars : '--') + '</td>' +
        '<td>' + (s.live ? '<span class="chip lime">LIVE</span> ' : '') + (wet ? '<span class="chip wet">WET</span> ' : '') + (r ? '<span class="chip" title="laps the app recorded with line and inputs">' + r.laps + ' LAPS</span>' : '<span class="faint">times only</span>') + '</td></tr>';
    });
    t.innerHTML = h + '</tbody>';
  }
  $('list').onclick = function (e) { var r = e.target.closest('tr[data-k]'); if (r) location.hash = 's=' + encodeURIComponent(r.getAttribute('data-k')); };

  // ---------- one session ----------
  $('back').onclick = function () { location.hash = ''; };
  var openHash = null;                                                                 // scroll only when another page part opens, not when new data comes in
  function route() {
    var fresh = location.hash !== openHash; if (data) openHash = location.hash;
    var h = new URLSearchParams(location.hash.slice(1)), k = h.get('s');
    if (location.hash === '#manage') { $('manageBox').open = true; if (fresh) $('manage').scrollIntoView(); }
    var s = k && data && data.sessions.filter(function (x) { return keyOf(x) === k; })[0];
    $('detail').hidden = !s; $('listCard').hidden = !!s;
    if (s) { detail(s); if (fresh) window.scrollTo(0, 0); }
  }
  window.addEventListener('hashchange', route);

  function detail(s) {
    var a = M.session(s, SLOW), d = a.dry, w = a.wet, r = recOf(s);
    $('dTitle').textContent = trackOf(s) + ' · ' + s.type;
    $('dChips').innerHTML = '<span class="chip lime">' + esc(R.classLabel(s['class'])) + '</span>' + (s.live ? ' <span class="chip lime">LIVE</span>' : '');
    $('dSub').textContent = s.car + ' · ' + F.day(s.time) + ' ' + F.wallClock(s.time * 1000) + ' · ' + s.laps.length + ' laps' + (s.setting && s.setting !== 'Multiplayer' ? ' · offline' : '') + (s.version > 0 ? ' · game v' + s.version.toFixed(2) : '');
    $('dTiles').innerHTML = tile('Best lap', F.lap(d.best), d.best && s.classBest ? F.pctOver(d.best / s.classBest) + ' vs class best ' + F.lap(s.classBest) : '', 'purple') +
      tile('Optimal lap', F.lap(d.optimal), d.sectors[0] ? 'S1 ' + F.sector(d.sectors[0]) + ' · S2 ' + F.sector(d.sectors[1]) + ' · S3 ' + F.sector(d.sectors[2]) : '', 'green') +
      tile('Race pace', F.lap(d.pace), d.clean ? d.clean + ' counted laps' : 'no counted laps') +
      tile('Consistency', F.spread(d.sd), 'spread of the counted laps') +
      (w.laps ? tile('Wet', F.lap(w.best), w.pace ? 'pace ' + F.lap(w.pace) + ' · ' + w.clean + ' laps' : '', 'blue') : '') +
      tile('Result', s.classPos && s.type !== 'Practice' ? 'P' + s.classPos : '--', s.classCars ? 'of ' + s.classCars + ' in class' : '') +
      tile('Recorded laps', r ? String(r.laps) : '--', r ? r.valid + ' valid, with line and inputs' : 'times only (from the result file)');
    lapChart(a);
    lapTable(a);
    $('dActions').innerHTML = '<a class="btn" href="pace.html#t=' + esc(encodeURIComponent(R.trackKey(s.track, s.layout)) + '&c=' + encodeURIComponent(s.car)) + '">Race Pace on this track with this car</a>' +
      (r ? '<a class="btn lime" href="lapview.html#f=' + esc(encodeURIComponent(r.track) + '&s=' + r.start) + '">Open in the lap viewer</a>' : '<button class="btn" disabled title="no recorded laps in this session">Open in the lap viewer</button>');
    $('dRec').textContent = r ? 'The lap viewer: every recorded lap with its traces and line on the map, compared with another lap.' : 'Only sessions driven with the lap recorder (from v3.0.13.1) have recorded laps.';
  }

  // the laps as bars, coloured by whether they count for the pace (and why not) - was on Race Pace
  var WHY = { '': 'counted', slow: 'slower than the limit (incident, traffic, yellow)', pit: 'pit lap', out: 'out lap / start', invalid: 'no time' };
  function colour(l) { return l.why === '' ? (l.wet ? COL.wet : COL.counted) : (l.why === 'slow' ? COL.slow : (l.why === 'pit' || l.why === 'out' ? COL.pit : COL.dim)); }
  function lapChart(a) {
    var el = $('lapChart'), ls = a.laps.filter(function (l) { return l.t; });
    if (!ls.length) { $('lapTitle').textContent = 'Laps'; el.innerHTML = '<div class="empty">No timed laps.</div>'; return; }
    var counted = ls.filter(function (l) { return !l.why; }).map(function (l) { return l.t; }), med = M.median(counted.length ? counted : ls.map(function (l) { return l.t; }));
    var lo = Math.min.apply(null, ls.map(function (l) { return l.t; })), y0 = lo - Math.max(1, (med - lo) * 1.5), y1 = med * 1.08;
    var nc = ls.filter(function (l) { return !l.why; }).length, bl = ls.reduce(function (m, l) { return l.t < m.t ? l : m; });
    $('lapTitle').textContent = nc + ' of ' + ls.length + ' laps count, your best was lap ' + bl.n + ' (' + F.lap(bl.t) + ')';
    H.chart(el, { h: 240, x0: ls[0].n - 0.5, x1: ls[ls.length - 1].n + 0.5, y0: y0, y1: y1, fmtY: F.lap,
      ticksX: ls.filter(function (l, i) { return i % Math.max(1, Math.ceil(ls.length / 12)) === 0; }).map(function (l) { return [l.n, 'L' + l.n]; }),
      marks: ls.map(function (l) {
        return { kind: 'bar', x: l.n, y: l.t, color: colour(l), tip: '<b>Lap ' + l.n + '</b> <span class="mono">' + F.lap(l.t) + '</span>' + (l.t > y1 ? ' <span class="faint">(off the chart)</span>' : '') +
          '<br>S1 ' + F.sector(l.s[0]) + ' · S2 ' + F.sector(l.s[1]) + ' · S3 ' + F.sector(l.s[2]) + '<br>' + (l.wet ? 'wet tyres · ' : '') + WHY[l.why] + (l.pos ? '<br>P' + l.pos + ' overall' : '') };
      }) });
    el.insertAdjacentHTML('beforeend', '<div class="how">How to read this: one bar per lap, a shorter bar is a faster lap. Only the counted laps make up the pace.</div><div class="legend"><span><i style="background:var(--lime)"></i>Counted</span><span><i style="background:var(--blue)"></i>Counted (wet)</span><span><i style="background:#7E8084"></i>Pit / out lap</span><span><i style="background:var(--red)"></i>Too slow (left out)</span></div>');
  }
  function lapTable(a) {
    var best = null; a.laps.forEach(function (l) { if (l.t && l.why !== 'pit' && l.why !== 'out' && (!best || l.t < best)) best = l.t; });
    var h = '<thead><tr><th class="num">Lap</th><th class="num">Time</th><th class="num">S1</th><th class="num">S2</th><th class="num">S3</th><th class="num">Pos</th><th>Counts for the pace</th></tr></thead><tbody>';
    a.laps.forEach(function (l) {
      h += '<tr><td class="num">' + l.n + '</td><td class="num' + (l.t && l.t === best ? ' purple' : '') + '">' + F.lap(l.t) + '</td><td class="num muted">' + F.sector(l.s[0]) + '</td><td class="num muted">' + F.sector(l.s[1]) +
        '</td><td class="num muted">' + F.sector(l.s[2]) + '</td><td class="num">' + (l.pos ? 'P' + l.pos : '--') + '</td><td><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:' + colour(l) + ';margin-right:6px"></i>' + esc(WHY[l.why]) + (l.wet ? ' · wet' : '') + '</td></tr>';
    });
    $('lapTbl').innerHTML = h + '</tbody>';
  }

  // ---------- data ----------
  function load() {
    H.loadPace(function (i) { $('count').textContent = 'Reading result files: ' + i.done + ' / ' + i.total; }, function (i) {
      data = i; H.setWho(i.names && i.names[0]); classButtons(); list(); route();
      if (!watching) { watching = true; H.watchPace(i.gen, function (n) { data = n; recLoad(); }); }   // new laps / files: the recorded laps too (a live session gets its laps)
    });
    recLoad();
  }
  function recLoad() {
    if (H.inApp) H.json('api/laps?list=1').then(function (r) { rec = Array.isArray(r) ? r : []; if (data) { classButtons(); list(); route(); } }, function () {});
  }
  var watching = false;
  document.addEventListener('pw-names', function () { setTimeout(load, 300); });

  // ---------- manage result files (was the My sessions page) ----------
  var files = null, show = '', mFind = '', ticked = {};
  function who(f) { return f.hidden ? 'hidden' : f.owner ? 'guest' : 'mine'; }
  function text(f) { return f.sessions.map(function (s) { return [s.track, R.trackName(s.track, s.layout) || '', s.car, s.cls, R.classLabel(s.cls), s.type].join(' '); }).join(' ') + ' ' + (f.owner || ''); }
  function fileList() {
    return (files ? files.files : []).filter(function (f) { return (!show || who(f) === show) && (!mFind || text(f).toLowerCase().indexOf(mFind) >= 0); });
  }
  function render() {
    if (!files) return;
    var l = fileList(), all = files.files.length;
    $('mCount').textContent = l.length + (l.length === all ? '' : ' of ' + all) + ' result files' + (files.scanning ? ' (still reading your result files...)' : '');
    if (!l.length) { $('tbl').innerHTML = '<tbody><tr><td class="empty">' + (all ? 'Nothing here.' : 'No result files with your laps yet.') + '</td></tr></tbody>'; sel(); return; }
    var h = '<thead><tr><th><input type="checkbox" id="all"></th><th>Date</th><th>Track</th><th>Session</th><th>Car</th><th class="num">Laps</th><th class="num">Best</th><th>Whose</th></tr></thead><tbody>';
    l.forEach(function (f) {
      var s0 = f.sessions[0], laps = 0, best = null, types = [];
      f.sessions.forEach(function (s) { laps += s.laps; if (s.best && (!best || s.best < best)) best = s.best; if (types.indexOf(s.type) < 0) types.push(s.type); });
      var chip = f.hidden ? '<span class="chip dim">HIDDEN</span>' : f.owner ? '<span class="chip pit">' + esc(f.owner.toUpperCase()) + '</span>' : '<span class="chip lime">YOU</span>';
      h += '<tr class="click' + (ticked[f.file] ? ' sel' : '') + '" data-f="' + esc(f.file) + '"><td><input type="checkbox"' + (ticked[f.file] ? ' checked' : '') + '></td><td>' + esc(F.wallClock(f.time * 1000)) +
        '<span class="two">' + esc(F.day(f.time)) + '</span></td><td>' + esc(R.trackName(s0.track, s0.layout) || s0.track) + '</td><td>' + esc(types.join(' + ')) + '</td><td>' + esc(s0.car) +
        '<span class="two">' + esc(R.classLabel(s0.cls)) + '</span></td><td class="num">' + laps + '</td><td class="num">' + F.lap(best) + '</td><td>' + chip + '</td></tr>';
    });
    $('tbl').innerHTML = h + '</tbody>';
    $('all').checked = l.every(function (f) { return ticked[f.file]; });
    $('all').onclick = function (e) { e.stopPropagation(); var on = this.checked; l.forEach(function (f) { if (on) ticked[f.file] = 1; else delete ticked[f.file]; }); render(); };
    sel();
  }
  $('tbl').onclick = function (e) {
    var r = e.target.closest('tr[data-f]'); if (!r) return;
    var f = r.getAttribute('data-f'); if (ticked[f]) delete ticked[f]; else ticked[f] = 1; render();
  };
  function picked() { return Object.keys(ticked).filter(function (f) { return files && files.files.some(function (x) { return x.file === f; }); }); }
  function sel() {
    var p = picked(), fs = files ? files.files.filter(function (f) { return ticked[f.file]; }) : [];
    $('selInfo').textContent = p.length ? p.length + ' ticked' : 'Nothing ticked';
    $('bHide').disabled = !fs.some(function (f) { return !f.hidden; }); $('bRestore').disabled = !fs.some(function (f) { return f.hidden; });
    $('bGuest').disabled = !p.length; $('bMine').disabled = !fs.some(function (f) { return f.owner; }); $('bDelete').disabled = !p.length;
    var here = H.inApp && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (!here) ['bHide', 'bRestore', 'bGuest', 'bMine', 'bDelete'].forEach(function (b) { $(b).disabled = true; });
  }
  function act(what, name) {
    var fs = picked(); if (!fs.length) return;
    $('msg').textContent = 'Working...';
    fetch('api/sessions', { method: 'POST', body: JSON.stringify({ do: what, files: fs, name: name || null }) }).then(function (r) { return r.json(); }).then(function (r) {
      $('msg').textContent = r.changed + ' result file' + (r.changed === 1 ? '' : 's') + ' changed'; ticked = {}; setTimeout(loadFiles, what === 'delete' ? 1500 : 0);
    }, function () { $('msg').textContent = 'That did not work'; });
  }
  $('bHide').onclick = function () { act('hide'); };
  $('bRestore').onclick = function () { act('restore'); };
  $('bMine').onclick = function () { act('mine'); };
  $('bGuest').onclick = function () {
    var g = (files.guests || []);
    MyLMUHub.dialog.prompt('Give the ticked sessions to which guest?' + (g.length ? '\n\nYour guests: ' + g.join(', ') : '') + '\n\nHe sees them when guest mode is on with his name; they are no longer in your data.', g[0] || '', { title: 'Give to a guest', ok: 'Give' }).then(function (n) { if (n && n.trim()) act('guest', n.trim()); });
  };
  $('bDelete').onclick = function () {
    var n = picked().length;
    MyLMUHub.dialog.confirm('They go to the Windows Recycle Bin (you can still get them back from there) and leave your data and any guest\'s.', { title: 'Delete ' + n + ' result file' + (n === 1 ? '' : 's') + '?', ok: 'Delete', danger: true }).then(function (y) { if (y) act('delete'); });
  };
  $('segShow').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); show = b.getAttribute('data-v'); render();
  };
  $('mFind').oninput = function () { mFind = this.value.trim().toLowerCase(); render(); };
  // read only when the box is opened (most visits are for the list above)
  function loadFiles() {
    if (!H.inApp) { $('tbl').innerHTML = '<tbody><tr><td class="empty">Open this page in the app.</td></tr></tbody>'; return; }
    H.json('api/sessions').then(function (d) { files = d; render(); if (d.scanning) setTimeout(loadFiles, 1500); }, function () { $('tbl').innerHTML = '<tbody><tr><td class="empty">Could not read your sessions.</td></tr></tbody>'; });
  }
  $('manageBox').addEventListener('toggle', function () { if (this.open && !files) loadFiles(); });
  document.addEventListener('pw-names', function () { if (files) setTimeout(loadFiles, 300); });

  load(); route();
})(window);
