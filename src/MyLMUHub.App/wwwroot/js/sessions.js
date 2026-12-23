// Sessions page (Analyse; owner 2026-12-22: direction B, docs/DESIGN.md section 7). Left: every session of yours (api/pace: result files + the one you drive now), newest
// first, filtered by text / class / type. Right: the chosen one (#s=file|car, else the one you picked last, else the newest): best lap, result, a bar per lap
// (a recorded one opens in the lap viewer, #...&lap=: lap.js, on the same right side), the turns where you lose the most with this car here (api/segments) and the map.
// #example=1 = the made-up example lap (example.js), also with no sessions at all: that is when Home and the empty pages open it.
// #live=1 (the Live laps button) = the lap viewer on the session you drive now: every lap you finish appears by itself.
// Managing the result files moved to Settings (manage-files.js).
(function (root) {
  'use strict';
  if (location.hash === '#manage') { location.replace('settings.html#manage'); return; }   // the old place of Manage result files
  var P = root.MyLMUHub, F = P.format, M = P.paceMath, R = P.paceRef, U = P.potentialMath, TM = P.trackMap, H = P.hub, esc = H.esc;
  function $(id) { return document.getElementById(id); }
  var data = null, rec = [], segs = [], cls = '', type = '', find = '', cur = null, token = 0, recReady = false, lapOpen = false, SLOW = 0.05;
  var TYPE = { Practice: 'Practice', Qualify: 'Qualifying', Race: 'Race', Warmup: 'Warm-up' };
  H.header('sessions');

  function keyOf(s) { return s.file + '|' + s.car; }
  function trackOf(s) { return R.trackName(s.track, s.layout) || s.track; }
  function clsOf(s) { return R.className(s['class']) || String(s['class'] || ''); }
  function typeOf(s) { return TYPE[s.type] || s.type; }
  function newest() { return data.sessions.reduce(function (m, s) { return !m || s.time > m.time ? s : m; }, null); }
  function recOf(s) { return M.recordingOf(s, data.sessions, rec); }                    // the app's recorded laps of a session

  // ---------- left: the list ----------
  $('find').oninput = function () { find = this.value.trim().toLowerCase(); list(); };
  $('selCls').onchange = function () { cls = this.value; list(); };
  $('selType').onchange = function () { type = this.value; list(); };
  function classes() {
    var seen = []; data.sessions.forEach(function (s) { var c = clsOf(s); if (c && seen.indexOf(c) < 0) seen.push(c); });
    if (seen.indexOf(cls) < 0) cls = '';
    $('selCls').innerHTML = '<option value="">All classes</option>' + seen.sort().map(function (c) { return '<option value="' + esc(c) + '"' + (c === cls ? ' selected' : '') + '>' + esc(R.CLASS_LABEL[c] || c) + '</option>'; }).join('');
  }
  function list() {
    if (!data) return;
    var l = data.sessions.filter(function (s) {
      return (!cls || clsOf(s) === cls) && (!type || s.type === type) && (!find || (trackOf(s) + ' ' + s.track + ' ' + s.car + ' ' + s['class'] + ' ' + R.classLabel(s['class'])).toLowerCase().indexOf(find) >= 0);
    }).sort(function (a, b) { return b.time - a.time; }), day = '', h = '';
    $('count').textContent = l.length + (l.length === data.sessions.length ? '' : ' of ' + data.sessions.length) + ' sessions';
    l.forEach(function (s) {
      var a = M.session(s, SLOW), wet = !a.dry.best && a.wet.best, best = a.dry.best || a.wet.best, d = F.day(s.time), on = s === cur;
      if (d !== day) { h += '<div class="side-day">' + esc(d) + '</div>'; day = d; }
      h += '<a class="side-row' + (on ? ' on' : '') + '"' + (on ? ' aria-current="true"' : '') + ' data-type="' + esc(s.type) + '" href="#s=' + esc(encodeURIComponent(keyOf(s))) + '" title="' + esc(F.wallClock(s.time * 1000) + ' · ' + R.classLabel(s['class'])) + '"><span><b>' + esc(trackOf(s)) + '</b><small>' +
        esc((s.live ? 'Live now, ' : '') + typeOf(s) + ', ' + s.car + (wet ? ', wet' : '')) + '</small></span><span>' + (best ? F.lap(best) : '<span class="muted">no time</span>') + '</span></a>';
    });
    $('list').innerHTML = h || '<div class="empty">' + (data.sessions.length ? 'No sessions match.' : 'No sessions yet.') + '</div>';
  }
  // scroll the list (not the page) to the chosen row
  function showRow() {
    var box = $('list'), r = box.querySelector('.on'); if (!r) return;
    if (r.offsetTop < box.scrollTop || r.offsetTop + r.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = r.offsetTop - box.clientHeight / 3;
  }

  // ---------- which one: the address, else the one picked last while nothing newer was driven, else the newest ----------
  function pick() {
    var k = new URLSearchParams(location.hash.slice(1)).get('s'), n = newest(), by = function (key) { return key && data.sessions.filter(function (x) { return keyOf(x) === key; })[0]; };
    if (!k && n) try { var m = JSON.parse(sessionStorage.getItem('pw-ses') || 'null'); if (m && m.newest === keyOf(n)) k = m.key; } catch (e) {}
    return by(k) || n;
  }
  function route(fresh) {
    if (isExample()) { example(); return; }
    if (!data) return;
    $('detail').classList.remove('none');
    if (isLive()) { liveSeen = null; liveLaps(); return; }
    $('detail').classList.remove('wait'); cur = pick();
    if (cur) try { sessionStorage.setItem('pw-ses', JSON.stringify({ key: keyOf(cur), newest: keyOf(newest()) })); } catch (e) {}
    if (cur) document.querySelector('.nav [data-page="tracks"]').href = trackLink(cur);     // Tracks in the menu opens this session's track
    list(); if (fresh) { showRow(); root.scrollTo(0, 0); }
    var h = new URLSearchParams(location.hash.slice(1)), id = h.get('lap'), r = id && cur && keyOf(cur) === h.get('s') && recOf(cur);
    lapOpen = !!r; $('detail').classList.toggle('lp', lapOpen);
    if (r) { token++; P.lapPage.show($('detail'), { s: cur, r: r, name: trackOf(cur), sessions: data.sessions, a: id, b: h.get('b') || '', t: h.get('t') || '', link: function (o) { return lapLink(o.lap, o.b, o.t); } }); return; }
    P.lapPage.hide();
    if (id && !recReady && H.inApp) { token++; $('detail').innerHTML = '<p>Loading the lap...</p>'; return; }
    detail();
  }
  // another lap or turn: the page stays where you scrolled. A lap opens over the whole width: it grows from the lap you clicked, and back the list from the same place
  var spot = null, clicked = null;
  document.addEventListener('click', function (e) { var a = e.target.closest('a[href^="#"]'); clicked = a && H.middle(a); });
  root.addEventListener('hashchange', function () {
    var was = lapOpen; route(!(lapOpen && /[#&](lap|live|example)=/.test(location.hash))); if (was === lapOpen) { clicked = null; return; }
    if (lapOpen) spot = clicked; clicked = null; H.grow($('detail'), spot);
  });

  // ---------- the example lap ----------
  function isExample() { return /[#&]example=1/.test(location.hash); }
  function example() {
    var h = new URLSearchParams(location.hash.slice(1)); token++; lapOpen = true; $('detail').className = 'view lp';
    P.lapPage.show($('detail'), { example: true, r: { track: 'example', start: 0 }, s: { live: true, car: P.example.car, laps: [] }, name: P.example.track, sessions: [], a: h.get('lap') || 'ex3', b: h.get('b') || '', t: h.get('t') || '',
      link: function (o) { return o.lap ? '#example=1&lap=' + o.lap + (o.b ? '&b=' + o.b : '') + (o.t || o.t === 0 ? '&t=' + o.t : '') : 'home.html'; } });
  }

  // ---------- live laps (#live=1[&lap=&b=&t=]): the session you are in now (api/laps?live=1, asked every 4 s while the page is shown; no result file needed) ----------
  var liveSeen = null;
  function isLive() { return /[#&]live=1/.test(location.hash); }
  function liveLink(o) { return '#live=1' + (o.lap ? '&lap=' + encodeURIComponent(o.lap) : '') + (o.b ? '&b=' + encodeURIComponent(o.b) : '') + (o.t || o.t === 0 ? '&t=' + o.t : ''); }
  // its laps in api/pace: the live session, or its result file once you left the game; not there (yet) = only what the recorder says
  function liveSession(q, driving) {
    var s = data.sessions.filter(function (x) { return x.live && x.time >= q.start - 5; })[0] || !driving && M.ownerOf({ start: q.start, track: q.folder }, data.sessions); if (s) return s;
    var p = q.folder.split('__').map(function (x) { return x.replace(/-/g, ' '); });
    return { live: true, time: q.start, track: p[0], layout: '', car: p[1] || '', laps: [] };
  }
  function liveLaps() {
    if (!H.inApp) { liveWait(false); return; }
    H.json('api/laps?live=1').then(function (x) {
      if (!isLive()) return;
      var q = x.current, k = JSON.stringify(x); if (k === liveSeen) return; liveSeen = k; token++; lapOpen = true;
      $('detail').classList.add('lp'); $('detail').classList.toggle('wait', !(q && q.folder)); if (!q || !q.folder) { P.lapPage.hide(); liveWait(x.driving); return; }
      var h = new URLSearchParams(location.hash.slice(1)), s = liveSession(q, x.driving), real = data.sessions.indexOf(s) >= 0;
      P.lapPage.show($('detail'), { live: true, driving: !!x.driving, home: real ? '#s=' + encodeURIComponent(keyOf(s)) : '#', s: s, r: { track: q.folder, start: q.start }, name: trackOf(s), sessions: data.sessions, a: h.get('lap') || '', b: h.get('b') || '', t: h.get('t') || '', link: liveLink });
    }, function () {});
  }
  // before the first lap, or no session at all
  function liveWait(driving) {
    var my = token;
    $('detail').classList.add('lp', 'wait'); $('detail').innerHTML = '<div><h2 class="lp-name">' + (driving ? '<span class="lp-live">Live</span>' : '') + '<b id="waitT"></b></h2>' + (driving ? '<h3>Your first lap is being recorded</h3><p>It shows here when you cross the line, next to your fastest lap on this track. After that every lap appears by itself, you do not have to click anything.</p><p>The lap out of the garage is left out.</p>' :
      '<h3>You are not driving now</h3><p>Join a session in the game: every lap you finish shows here by itself.</p>') + '<div class="view-do"><a href="#">Your sessions</a></div></div><div class="map" id="waitMap" hidden></div>';
    if (driving) H.json('api/state').then(function (s) {
      var n = s && s.track && s.track.name; if (!n || my !== token || !$('waitT')) return; $('waitT').textContent = R.trackName(n, '') || n;
      return H.json('api/tracks?name=' + encodeURIComponent(n)).then(function (t) { var o = TM.outline(t && t.paths, { W: 1000, H: 640 }); if (o && my === token && $('waitMap')) { $('waitMap').innerHTML = o; $('waitMap').hidden = false; } });
    }).catch(function () {});
  }
  setInterval(function () { if (data && isLive() && H.inApp && !document.hidden) liveLaps(); }, 4000);

  // ---------- right: one session ----------
  function fact(k, v, tip) { return '<div class="fact"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + esc(k) + '<b>' + v + '</b></div>'; }
  function trackLink(s) { return 'tracks.html#t=' + encodeURIComponent(R.trackKey(s.track, s.layout)) + '&k=' + encodeURIComponent(clsOf(s)); }
  // the lap viewer: a lap (its file, or best), the lap to compare with, a turn; without a lap: the session itself
  function lapLink(id, b, t) { return '#s=' + encodeURIComponent(keyOf(cur)) + (id ? '&lap=' + encodeURIComponent(id) + (b ? '&b=' + encodeURIComponent(b) : '') + (t || t === 0 ? '&t=' + t : '') : ''); }
  function detail() {
    var s = cur, my = ++token, box = $('detail');
    if (!s) {
      box.classList.add('none'); P.start.empty(box, 'sessions', data.error);
      return;
    }
    var a = M.session(s, SLOW), wet = !a.dry.best && !!a.wet.best, d = wet ? a.wet : a.dry, both = a.dry.best && a.wet.best, r = recOf(s);
    box.innerHTML = '<h2 class="view-t"><b>' + esc(trackOf(s)) + '</b> in the ' + esc(s.car) + ', ' + esc((wet ? 'wet ' : '') + typeOf(s).toLowerCase()) + ' on ' + esc(F.day(s.time) + ' (' + F.wallClock(s.time * 1000) + ')') + (s.live ? ' <span class="chip lime">LIVE</span>' : '') + '</h2>' +
      '<div class="view-hero"><div class="big" title="Your best lap">' + (d.best ? F.lap(d.best) : 'No time') + '</div>' +
      (s.classPos && s.type !== 'Practice' ? fact(s.type === 'Race' ? 'Finished' : 'Qualified', 'P' + s.classPos + (s.classCars ? ' of ' + s.classCars : ''), 'In your class') : '') +
      (d.pace ? fact(wet ? 'Pace in the wet' : 'Race pace', F.lap(d.pace), 'The average of the laps that count') : '') +
      fact('Laps that count', (a.dry.clean + a.wet.clean) + ' of ' + s.laps.length) + (both ? fact('Best in the wet', F.lap(a.wet.best)) : '') + (r ? '<a class="btn lime view-go" href="' + esc(lapLink('best')) + '">Compare my laps</a>' : '') + '</div>' +
      '<h3 id="barsT"></h3><div id="bars"></div><div id="turns"></div>' + more(s, a, d);
    bars(s, a, d, r, null);
    if (r) H.json('api/laps?folder=' + encodeURIComponent(r.track) + '&session=' + r.start).then(function (h) { if (my === token) bars(s, a, d, r, h); }, function () {});
    turns(s, r, wet, my);
  }

  // one bar per lap; a recorded lap is a link to the lap viewer
  var WHY = { '': 'counts', slow: 'slower than the limit (incident, traffic, yellow)', pit: 'pit lap', out: 'out lap / start', invalid: 'no time' }, again = null;
  function bars(s, a, d, r, heads) {
    again = function () { bars(s, a, d, r, heads); };
    var el = $('bars'), l = d.best ? M.bars(a.laps, d.best) : [], w = el.clientWidth || 900, step = Math.min(110, w / Math.max(1, l.length)), gap = step > 24 ? 10 : 2, every = Math.ceil(30 / step), top = l.filter(function (b) { return b.lap.t === d.best; })[0], links = 0;
    if (!l.length) { $('barsT').textContent = 'No timed laps'; el.innerHTML = ''; return; }
    el.innerHTML = '<svg class="lapbars" preserveAspectRatio="xMinYMin" height="123" viewBox="0 0 ' + w + ' 123">' + l.map(function (b, i) {
      var q = b.lap, h = 17 + b.h * 79, x = i * step, m = r && M.recorded(q, heads);
      var g = '<rect x="' + x.toFixed(1) + '" y="' + (99 - h).toFixed(1) + '" width="' + (step - gap).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="' + Math.min(5, step / 4).toFixed(1) + '" style="fill:var(--' + (b === top ? 'purple' : q.why ? 'tile2' : q.wet && a.dry.best ? 'blue' : 'faint') + ')"/>' +
        (i % every ? '' : '<text x="' + (x + (step - gap) / 2).toFixed(1) + '" y="118">' + q.n + '</text>') +
        '<title>' + esc('Lap ' + q.n + ': ' + F.lap(q.t) + '\nS1 ' + F.sector(q.s[0]) + ', S2 ' + F.sector(q.s[1]) + ', S3 ' + F.sector(q.s[2]) + '\n' + (q.wet ? 'wet tyres, ' : '') + WHY[q.why] + (m ? '\nClick to open it' : '')) + '</title>';
      if (m) links++;
      return m ? '<a href="' + esc(lapLink(m.id)) + '" aria-label="Open lap ' + q.n + '">' + g + '</a>' : '<g>' + g + '</g>';
    }).join('') + '</svg>';
    $('barsT').innerHTML = 'Your best was lap ' + top.lap.n + '<small>shorter is faster, dark laps do not count' + (a.dry.best && a.wet.laps ? ', blue is wet' : '') + (links ? ', click a lap to open it' : '') + '</small>';
  }
  var rt; root.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (again && $('bars')) again(); }, 150); });

  // every lap with its sectors, folded
  function more(s, a, d) {
    var h = '<details id="more"' + (moreOpen ? ' open' : '') + '><summary>All lap times and sectors</summary><p style="margin-top:12px">' + (d.optimal ? 'Your best sectors together: ' + F.lap(d.optimal) + '. ' : '') + (d.sd ? 'Your laps differ by ' + F.spread(d.sd) + ' on average. ' : '') +
      (d.best && s.classBest ? 'Best lap in your class: ' + F.lap(s.classBest) + '. ' : '') + (s.version > 0 ? 'Game version ' + s.version.toFixed(2) + '.' : '') + '</p>' +
      '<table class="tbl"><thead><tr><th class="num">Lap</th><th class="num">Time</th><th class="num">S1</th><th class="num">S2</th><th class="num">S3</th><th class="num">Position</th><th>Counts for the pace</th></tr></thead><tbody>';
    a.laps.forEach(function (l) {
      h += '<tr><td class="num">' + l.n + '</td><td class="num' + (l.t && l.t === d.best ? ' purple' : '') + '">' + F.lap(l.t) + '</td><td class="num muted">' + F.sector(l.s[0]) + '</td><td class="num muted">' + F.sector(l.s[1]) + '</td><td class="num muted">' + F.sector(l.s[2]) +
        '</td><td class="num">' + (l.pos ? 'P' + l.pos : '--') + '</td><td>' + esc(WHY[l.why]) + (l.wet ? ', wet' : '') + '</td></tr>';
    });
    return h + '</tbody></table></details>';
  }
  var moreOpen = false;
  $('detail').addEventListener('toggle', function (e) { if (e.target.id === 'more') moreOpen = e.target.open; }, true);

  // the turns where you lose the most: your recent sessions on this track with THIS car (the segment times are kept per track + car, not per session)
  function segsHere(s) { return segs.filter(function (x) { return (R.trackName(x.track, '') || x.track) === trackOf(s) && clsOf({ 'class': x.cls }) === clsOf(s) && x.car === s.car; }); }
  function turns(s, r, wet, my) {
    var g = segsHere(s)[0], about = '<a href="' + esc(trackLink(s)) + '">All about ' + esc(trackOf(s)) + '</a>';
    Promise.all([g ? H.json('api/segments?key=' + encodeURIComponent(g.key)) : null, U.ready]).then(function (x) {
      if (my !== token) return;
      var q = x[0], z = q && !M.wetOnly(q, data.sessions) && U.zones(q, 5); if (!z || !z.zones.length) return none(s, r, about, wet, my);
      // the turn opens in this session's laps, else in your last session here with this car that has recorded laps
      var from = r ? s : data.sessions.filter(function (x) { return x.car === s.car && trackOf(x) === trackOf(s) && recOf(x); }).sort(function (a, b) { return b.time - a.time; })[0];
      $('turns').innerHTML = '<div class="view-two"><div><h3>' + esc(TM.name(z.zones[0]).split(' · ')[0]) + (/^Turns/.test(TM.name(z.zones[0])) ? ' cost' : ' costs') + ' you the most</h3><p>Time lost per lap against your own best, in your last ' + (z.sessions > 1 ? z.sessions + ' sessions' : 'session') + ' here with this car.</p>' +
        TM.lose(z.zones, from && function (label) { return '#s=' + encodeURIComponent(keyOf(from)) + '&lap=best&t=' + encodeURIComponent(label); }, from && F.day(from.time)) + '<div class="view-do">' + about + '</div></div>' +
        '<div class="map">' + TM.draw(q, TM.vals(q, z, U.segments(q), 'loss'), { zones: z.zones, W: 820, H: 500, title: function (i) { return 'Segment ' + (i + 1); } }) + '</div></div>';
    }).catch(function () { if (my === token) none(s, r, about, wet, my); });
  }
  // no turn times: why, and a car that has them here
  function none(s, r, about, wet, my) {
    var o = data.sessions.filter(function (x) { return x.car !== s.car && trackOf(x) === trackOf(s) && segsHere(x).length; }).sort(function (a, b) { return b.time - a.time; })[0];
    $('turns').innerHTML = '<div class="view-two"><div><h3>No turn by turn yet</h3><p>That needs a few ' + (wet ? 'dry ' : '') + 'laps in this car here, driven with the app open.' + (o ? ' You do have them in the ' + esc(o.car) + ', from ' + esc(F.day(o.time)) + '.' : '') + '</p>' +
      '<div class="view-do">' + (o ? '<a class="btn' + (r ? '' : ' lime') + '" href="#s=' + esc(encodeURIComponent(keyOf(o))) + '">Show the ' + esc(o.car) + ' here</a>' : '') + about + '</div></div><div class="map" id="plain"></div></div>';
    H.json('api/tracks?name=' + encodeURIComponent(s.track)).then(function (t) { if (my === token) $('plain').innerHTML = TM.outline(t && t.paths, { W: 820, H: 500 }); }, function () {});
  }

  // ---------- data ----------
  function load() {
    H.loadPace(function (i) { $('count').textContent = 'Reading result files: ' + i.done + ' / ' + i.total; }, function (i) {
      data = i; H.setWho(i.names && i.names[0]); classes(); route(true); recLoad();
      if (!watching) { watching = true; H.watchPace(i.gen, function (n) { data = n; classes(); route(); recLoad(); }); }   // new laps / files: the recorded laps and turn times too
    });
  }
  function recLoad() {
    if (!H.inApp) { recReady = true; return; }
    Promise.all([H.json('api/laps?list=1').catch(function () { return []; }), H.json('api/segments').catch(function () { return {}; })]).then(function (x) {
      rec = Array.isArray(x[0]) ? x[0] : []; segs = x[1].list || []; recReady = true; if (data) route();
    });
  }
  var watching = false;
  document.addEventListener('pw-names', function () { setTimeout(load, 300); });
  if (isExample()) route();                                                              // needs none of your data
  load();
})(window);
