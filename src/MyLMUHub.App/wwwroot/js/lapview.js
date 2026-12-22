// Lap viewer (V4.2 + V4.3; mockups 2A "traces first" and 2B "turn by turn"): the laps the app recorded in one session (LapRecorder.cs:
// api/laps?folder=&session=). Lap A (yours) against lap B (one of this session, or your fastest lap on this track with this car from any session; team-mates
// and lap files come in V4.4). Top: the laps, the map (scroll = zoom, drag = move, click = jump there, double-click / Fit = whole track) with both lines and
// both cars, the times. Below, "Whole lap": one panel per channel (your lap in the channel's colour, B orange), a cursor that moves the traces, the "Where on
// the lap" bar and the map together; a turn button zooms the traces and the map to it. "Turn by turn": per turn what B does differently (braking point,
// slowest point, full throttle, exit speed: lapview-math turnFacts), a tip, speed and inputs through the turn, the map zoomed to it with the braking points.
// Static SVG: redrawn on a change; the cursor moves a few lines and two dots.
// #f=<folder>&s=<session start>&a=<lap file>&b=<lap file | best | none>&v=<lap | turn>&t=<turn>
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, U = P.potentialMath, V = P.lapView, H = P.hub, esc = H.esc;
  function $(id) { return document.getElementById(id); }
  H.header('lapview');
  var hash = {}, list = [], all = [], others = [], cache = {}, A = null, B = null, g = null, recA = null, turns = [], gaps = null, range = null, cur = 0, loadedKey = '', facts = null;
  // b: a session opens on its own (nothing to compare); live mode compares the latest lap with your fastest

  function readHash() {
    var h = new URLSearchParams(location.hash.slice(1));
    hash = { f: h.get('f') || '', s: h.get('s') || '', a: h.get('a') || '', b: h.get('b') || (h.get('live') === '1' ? 'best' : 'none'),  v: h.get('v') === 'turn' ? 'turn' : 'lap', t: h.get('t') || '', tl: h.get('tl') || '', live: h.get('live') === '1' };   // tl = a turn by its name (links from Improve)
    autoA = !hash.a;
    if (hash.live) { hash.f = liveCur && liveCur.folder || ''; hash.s = liveCur ? String(liveCur.start) : ''; }   // #live=1: the session you are in now
  }
  // ---------- live (#live=1, from the home page while you drive): the session you are in; every lap you finish appears by itself (A = your latest lap
  // until you pick one, B = your fastest). Looks every 4 s, only while the page is shown (api/laps?live=1 is cheap) ----------
  var liveCur = null, autoA = true, liveSeen = null;
  function livePoll() {
    if (document.hidden) return;
    H.json('api/laps?live=1').then(function (r) {
      liveCur = r && r.current; var k = liveCur ? liveCur.start + '|' + liveCur.folder + '|' + liveCur.laps : '';
      if (k === liveSeen) return; liveSeen = k;
      if (!liveCur || !liveCur.folder) { $('sub').innerHTML = '<span class="chip lime">LIVE</span> ' + (r && r.driving ? 'Recording: your first lap shows here when you cross the line.' : 'You are not in a session right now: this follows your next one.'); $('traces').innerHTML = ''; return; }
      loadedKey = ''; load();
    }, function () {});
  }
  function setHash(o) { var h = Object.assign({}, hash, o), q = new URLSearchParams(); if (h.live) { h.live = '1'; h.f = h.s = ''; } else h.live = ''; ['live', 'f', 's', 'a', 'b', 'v', 't'].forEach(function (k) { if (h[k] !== '' && h[k] != null) q.set(k, h[k]); }); location.hash = q.toString(); }
  $('back').onclick = function () { var fromList = false; try { fromList = sessionStorage.getItem('lv-list') === '1'; sessionStorage.removeItem('lv-list'); } catch (e) {} location.href = fromList ? 'lapview.html' : 'sessions.html'; };   // opened from the Lap viewer list: back to that list

  // a lap id: a file in this folder, or 'o:<folder>/<file>' = another driver's lap (lap file / team-mate, V4.4)
  function other(id) { var m = /^o:([^/]+)\/(.+)$/.exec(id || ''); return m ? others.filter(function (x) { return x.folder === m[1] && x.id === m[2]; })[0] || null : null; }
  function lap(id) {
    var m = /^o:([^/]+)\/(.+)$/.exec(id);
    if (!cache[id]) cache[id] = H.json(m ? 'api/laps?ofolder=' + encodeURIComponent(m[1]) + '&id=' + encodeURIComponent(m[2]) : 'api/laps?folder=' + encodeURIComponent(hash.f) + '&id=' + encodeURIComponent(id)).then(V.decode);
    return cache[id];
  }
  function fastest(l, but) { var b = null; l.forEach(function (x) { if (x.valid && !x.pit && x.id !== but && x.time > 0 && (!b || x.time < b.time)) b = x; }); return b; }
  function bId() { if (hash.b === 'none') return null; if (hash.b === 'best') { var f = fastest(all, hash.a); return f && f.id; } return hash.b; }
  function headOf(id) { return all.filter(function (x) { return x.id === id; })[0] || list.filter(function (x) { return x.id === id; })[0]; }
  function bLabel() { var b = bId(), o = other(b); if (o) return (o.driver || 'Another driver') + (o.car !== list[0].car ? ' · ' + o.car : '') + ' (' + srcName(o.src) + ')'; var h = b && headOf(b); if (!h) return 'B'; return hash.b === 'best' ? 'Your fastest (lap ' + h.lap + (String(h.start) !== hash.s ? ', ' + F.day(h.start) : '') + ')' : 'Lap ' + h.lap; }
  function aLabel() { var h = headOf(hash.a); return 'You · lap ' + (h ? h.lap : '?'); }
  function bShort() { var b = bId(), o = other(b); if (o) return (o.driver || 'they').split(' ')[0]; var h = b && headOf(b); return h ? 'lap ' + h.lap : 'B'; }   // in sentences: "lap 3 brakes 9 m later"
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function gapCol(v) { return v > 0.0005 ? 'var(--lvBad)' : v < -0.0005 ? 'var(--lvGood)' : 'var(--text)'; }

  // ---------- load (a new folder / session / A / B reloads; a new view or turn only redraws) ----------
  function load() {
    readHash();
    if (!H.inApp) { $('sub').textContent = 'Open this page in the app.'; return; }
    $('recentCard').hidden = !!(hash.f || hash.live); $('viewer').hidden = !(hash.f || hash.live);
    if (!hash.f) { if (!hash.live) recent(); return; }
    if (hash.f + '|' + hash.s + '|' + hash.a + '|' + hash.b === loadedKey && A) { view(); return; }
    Promise.all([H.json('api/laps?folder=' + encodeURIComponent(hash.f) + (hash.s ? '&session=' + encodeURIComponent(hash.s) : '')), H.json('api/laps?folder=' + encodeURIComponent(hash.f))]).then(function (r) {
      list = r[0] || []; all = r[1] || [];
      if (!list.length) { $('sub').textContent = 'No recorded laps here.'; $('traces').innerHTML = '<div class="empty">No recorded laps.</div>'; return; }
      if (!hash.a || !list.some(function (x) { return x.id === hash.a; })) hash.a = (hash.live ? list[list.length - 1] : fastest(list) || list[list.length - 1]).id;   // live: your latest lap
      return H.json('api/laps?others=' + encodeURIComponent(list[0].track)).then(function (o) { others = o || []; }, function () { others = []; }).then(function () {
      var b = bId(); if (/^o:/.test(b || '') && !other(b)) { hash.b = 'best'; b = bId(); }
      return Promise.all([lap(hash.a), b ? lap(b) : null, U.ready]); }).then(function (x) {
        A = x[0]; B = x[1]; loadedKey = hash.f + '|' + hash.s + '|' + hash.a + '|' + hash.b;
        g = B ? V.gap(A, B) : null; recA = V.rec(A); turns = U.turns(recA) || []; gaps = g ? V.turnGaps(turns, g, A.step, A.length) : null; cur = 0;
        top(); view(); teamLaps(); onlineStatus();
      });
    }).catch(function (e) { $('sub').textContent = 'Could not read the laps: ' + e; });
  }
  // the Analyse tab without a session: the sessions the recorder saved laps in (api/laps?list=1: start, laps, valid, folder = track__car), newest first
  function recent() {
    var t = $('recent'); if (t._done) return; t._done = true;
    H.json('api/laps?list=1').then(function (r) {
      r = Array.isArray(r) ? r : [];
      if (!r.length) { t.innerHTML = '<tbody><tr><td class="empty">No recorded laps yet. Drive with the app running (from v4) and every lap you finish shows up here.</td></tr></tbody>'; return; }
      t.innerHTML = '<thead><tr><th>Date</th><th>Track</th><th>Car</th><th class="num">Laps</th><th class="num">Valid</th></tr></thead><tbody>' + r.map(function (x) {
        var p = String(x.track).split('__'), car = (p[1] || '').replace(/-/g, ' ');
        return '<tr class="click" data-h="' + esc(encodeURIComponent(x.track) + '&s=' + x.start) + '"><td>' + F.day(x.start) + ' <span class="faint">' + F.wallClock(x.start * 1000) + '</span></td><td>' + esc(p[0]) + '</td><td>' + esc(car) + '</td><td class="num">' + x.laps + '</td><td class="num">' + x.valid + '</td></tr>';
      }).join('') + '</tbody>';
      t.onclick = function (e) { var tr = e.target.closest('tr[data-h]'); if (tr) { try { sessionStorage.setItem('lv-list', '1'); } catch (e) {} location.hash = 'f=' + tr.getAttribute('data-h'); } };
    }, function () { t.innerHTML = '<tbody><tr><td class="empty">Could not read the recorded laps.</td></tr></tbody>'; });
  }
  window.addEventListener('hashchange', load);
  if (/(^|[#&])live=1/.test(location.hash) && H.inApp) { livePoll(); setInterval(livePoll, 4000); }
  // a session you open while you are still driving it (not #live): a lap you finish is added by itself (your picked A and B stay)
  var openSeen = null;
  function sessionPoll() {
    if (document.hidden || !hash.f || !hash.s || hash.live) { openSeen = null; return; }
    H.json('api/laps?live=1').then(function (r) {
      var c = r && r.current; if (!c || String(c.start) !== String(hash.s)) { openSeen = null; return; }
      var k = c.folder + '|' + c.laps; if (openSeen !== null && k !== openSeen) { loadedKey = ''; load(); } openSeen = k;
    }, function () {});
  }
  if (H.inApp) setInterval(sessionPoll, 4000);
  // team-mates' fastest laps on this track (team server, V4.4): fetched once per track in the background; new ones appear under "Other drivers"
  var teamAsked = {};
  function teamLaps() {
    var tr = list[0] && list[0].track; if (!tr || teamAsked[tr]) return; teamAsked[tr] = true;
    fetch('api/team?op=teamLaps', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify({ track: tr }) }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || !(r.got > 0)) return;
      return H.json('api/laps?others=' + encodeURIComponent(tr)).then(function (o) { others = o || []; top(); });
    }).catch(function () {});
  }

  // ---------- the top: title, laps, compare, times ----------
  function top() {
    var h0 = list[0], best = fastest(list), b = bId();
    $('title').textContent = (P.paceRef.trackName(h0.track, '') || h0.track) + ' · ' + h0.car;
    $('sub').innerHTML = (hash.live ? '<span class="chip lime">LIVE</span> ' + (autoA ? 'your latest lap against your fastest, after every lap · ' : 'new laps appear after every lap · ') : '') + esc(F.day(h0.start) + ' ' + F.wallClock(h0.start * 1000) + (h0.driver ? ' · ' + h0.driver : '') + ' · ' + list.length + ' recorded laps' + (best ? ' · fastest ' + F.lap(best.time) : ''));
    var h = '<thead><tr><th class="num">Lap</th><th class="num">Time</th><th class="num">To fastest</th><th></th><th></th></tr></thead><tbody>';
    list.forEach(function (x) {
      h += '<tr class="click' + (x.id === hash.a ? ' a' : '') + '" data-id="' + esc(x.id) + '"><td class="num">' + x.lap + '</td><td class="num' + (best && x.id === best.id ? ' purple' : '') + '">' + F.lap(x.time) + '</td>' +
        '<td class="num muted">' + (best && x.time > 0 && x.id !== best.id ? F.plusSec(x.time - best.time) : '') + '</td><td>' + (x.pit ? '<span class="chip dim">PIT</span>' : '') +
        (!x.valid ? '<span class="chip" style="background:var(--red);color:#fff" title="this lap does not count: the game invalidated it or gave it no time">INV</span>' : '') +
        '</td><td><span class="ab"><b class="A' + (x.id === hash.a ? ' on' : '') + '" title="look at this lap">A</b><b class="B' + (x.id === b ? ' on' : '') + '" data-b="' + esc(x.id) + '" title="compare with this lap">B</b></span></td></tr>';
    });
    $('laps').innerHTML = h + '</tbody>';
    // the compare pop-up: nothing, your fastest here, a lap of this session, another driver's lap (team / file), open a lap file
    var fa = fastest(all, hash.a), cv = hash.b === 'best' && fa ? 'best' : B ? b : 'none';
    function row(v, name, small) { return '<label class="pop-row" data-b="' + esc(v) + '"><input type="radio" name="cmpR"' + (v === cv ? ' checked' : '') + '><span>' + esc(name) + '</span><small>' + esc(small || '') + '</small></label>'; }
    function head(t) { return '<div class="faint" style="font-size:12px;margin:8px 0 0">' + esc(t) + '</div>'; }
    var o = row('none', 'Nothing', '') + (fa ? row('best', 'Your fastest lap here (any session)', F.lap(fa.time)) : '') + head('This session');
    list.forEach(function (x) { if (x.id !== hash.a) o += row(x.id, 'Lap ' + x.lap + (x.valid ? '' : ' (invalid)'), F.lap(x.time)); });
    o += head('Other drivers');
    others.slice().sort(function (p, q) { return p.time - q.time; }).forEach(function (x) {
      o += row('o:' + x.folder + '/' + x.id, (x.driver || 'Another driver') + (x.car !== h0.car ? ' · ' + x.car : '') + ' · ' + srcName(x.src), F.lap(x.time));
    });
    o += '<label class="pop-row" data-b="import"><span>Open a lap file...</span><small>from a friend</small></label>';
    $('cmpList').innerHTML = o; leaderboard(h0, fa, cv); $('cmpName').textContent = B ? bLabel() : 'nothing';
    $('aName').textContent = aLabel(); $('aTime').textContent = F.lap(A.time);
    $('bCard').hidden = !B; if (B) { $('bName').textContent = 'B · ' + bLabel(); $('bTime').textContent = F.lap(B.time); }
    $('gEnd').textContent = B ? F.plusSec(A.time - B.time) : '--'; $('gEnd').style.color = B ? gapCol(A.time - B.time) : '';
    $('legend').innerHTML = '<span><b style="color:var(--lvA)">━</b> ' + esc(aLabel()) + '</span>' + (B ? '<span><b style="color:var(--lvB)">━</b> ' + esc(bLabel()) + '</span>' : '') + '<span class="faint">Scroll to zoom, drag to move, click to jump there</span>';
  }
  $('laps').onclick = function (e) {
    var t = e.target.closest('[data-b]'); if (t) { e.stopPropagation(); setHash({ b: t.getAttribute('data-b') === hash.a ? 'none' : t.getAttribute('data-b') }); return; }
    var r = e.target.closest('tr[data-id]'); if (r) setHash({ a: r.getAttribute('data-id') });
  };
  // the leaderboard drawer: your fastest here + every other driver's lap on this track, fastest first. Summary (top %, behind the fastest), targets (the next place,
  // the podium, the fastest: what it takes), the list; a click lays that lap over lap A. The online board will feed the same rows.
  // B8.3: logged in, the drawer shows the ONLINE board (GET leaderboard: one row per driver, class buttons, version, car; the server picks the defaults) or "Team & files"
  // (the local list). A click on an online row downloads the lap (boardLap -> laps-others, src online) and makes it lap B.
  var lbCars = 'all', lbSrc = 'on', lbOnline = false, lbAsked = false, lbSel = { cls: '', ver: 0, car: null }, lbBoard = null, lbKey = '', lbErr = '', lbGot = {}, lbRep = null;   // lbSel.car: null = auto (your car when 2+ drivers have it), '' = all
  var REASONS = ['impossible time', 'wrong car or class', 'rude name', 'other'];
  function srcName(s) { return s === 'team' ? 'team' : s === 'online' ? 'online' : 'file'; }
  function onlineStatus() { if (lbAsked) return; lbAsked = true; H.online('status').then(function (s) { lbOnline = !!(s && s.online); $('lbSrcBar').hidden = !lbOnline; if (lbOnline && list[0]) top(); }, function () {}); }
  function boardFetch(h0) {
    var key = [h0.track, lbSel.cls, lbSel.ver, lbSel.car].join('|'); if (key === lbKey) return; lbKey = key; lbErr = '';
    H.online('board', { track: h0.track, cls: lbSel.cls, ver: lbSel.ver, car: lbSel.car || '' }).then(function (r) {
      if (key !== lbKey) return;   // a newer ask is on its way
      lbBoard = r; lbSel.cls = r.cls || ''; lbSel.ver = r.ver || 0;
      if (lbSel.car === null) { var c = (r.cars || []).filter(function (x) { return x.name === h0.car; })[0]; lbSel.car = c && c.drivers >= 2 ? h0.car : ''; }
      if (list[0]) top();
    }, function (e) { if (key !== lbKey) return; lbBoard = null; lbErr = 'Could not reach the online leaderboard (' + e.message + ').'; if (list[0]) top(); });
  }
  function boardControls(h0) {
    var b = lbBoard, el = $('lbOn'); if (!b) { el.innerHTML = ''; return; }
    el.innerHTML = '<span class="seg">' + (b.classes || []).map(function (c) { return '<button data-cls="' + esc(c.name) + '"' + (c.name === b.cls ? ' class="on"' : '') + ' title="' + c.drivers + ' drivers">' + esc(c.name) + '</button>'; }).join('') + '</span>' +
      '<select data-sel="ver" title="game version">' + (b.vers || []).map(function (v) { return '<option value="' + v + '"' + (v === b.ver ? ' selected' : '') + '>Game ' + esc(String(v)) + '</option>'; }).join('') + '</select>' +
      '<select data-sel="car" title="car"><option value="">All cars</option>' + (b.cars || []).map(function (c) { return '<option value="' + esc(c.name) + '"' + (c.name === lbSel.car ? ' selected' : '') + '>' + esc(c.name) + ' (' + c.drivers + ')</option>'; }).join('') + '</select>';
  }
  function leaderboard(h0, fa, cv) {
    var on = lbOnline && lbSrc === 'on';
    $('lbOn').hidden = !on; $('lbCars').parentNode.hidden = on;
    var rows;
    if (on) {
      if (!$('lb').hidden) boardFetch(h0);
      boardControls(h0);
      rows = ((lbBoard && lbBoard.rows) || []).map(function (x) { return { v: x.me && fa ? 'best' : 'ol:' + x.id, id: x.id, name: x.name, car: x.car, time: x.time, src: 'online', me: !!x.me }; });
    } else {
      rows = others.filter(function (x) { return x.src !== 'online' && (lbCars === 'all' || x.car === h0.car); }).map(function (x) { return { v: 'o:' + x.folder + '/' + x.id, name: x.driver || 'Another driver', car: x.car, time: x.time, src: x.src }; });
      if (fa) rows.push({ v: 'best', name: 'You', car: h0.car, time: fa.time, me: true });
    }
    rows = rows.filter(function (r) { return r.time > 0; }).sort(function (p, q) { return p.time - q.time; });
    $('lbTitle').textContent = P.paceRef.trackName(h0.track, '') || h0.track;
    var mi = rows.map(function (r) { return r.me; }).indexOf(true), me = rows[mi], n = rows.length;
    $('lbSum').innerHTML = n && me ? '<div class="tile"><div class="k">Your place</div><div class="v">Top ' + Math.max(1, Math.round(100 * (mi + 1) / n)) + ' %</div><div class="n">' + (mi + 1) + ' of ' + n + '</div></div>' +
      '<div class="tile"><div class="k">Behind the fastest</div><div class="v">' + (mi ? F.plusSec(me.time - rows[0].time) : '0.000') + '</div><div class="n">' + (mi ? 'fastest ' + F.lap(rows[0].time) : 'you are the fastest') + '</div></div>' : '';
    // targets: the next place up, the podium, the fastest (only the ones above you)
    var tg = [], seen = {};
    [[mi - 1, '+1 place', 'up'], [2, 'Podium', 'mid'], [0, 'Fastest', 'top']].forEach(function (t) { if (mi > 0 && t[0] >= 0 && t[0] < mi && !seen[t[0]]) { seen[t[0]] = 1; tg.push({ r: rows[t[0]], label: t[1], kind: t[2] }); } });
    $('lbTargets').innerHTML = tg.map(function (t) { return '<div class="lb-tg ' + t.kind + '" data-b="' + esc(t.r.v) + '" data-name="' + esc(t.r.name) + '" title="lay this lap over yours"><i>' + (t.kind === 'up' ? '&#9650;' : t.kind === 'mid' ? '&#9650;&#9650;' : '&#9733;') + '</i><span>' + t.label + '</span><b class="num">' + F.plusSec(t.r.time - me.time) + '</b><em class="num">' + F.lap(t.r.time) + '</em></div>'; }).join('');
    $('lbList').innerHTML = n ? rows.map(function (r, i) {
      return '<div class="lb-row' + (r.me ? ' me' : '') + (i === 0 ? ' first' : '') + (r.v === cv || lbGot[r.id] === cv ? ' on' : '') + '" data-b="' + esc(r.v) + '" data-name="' + esc(r.name) + '"><b>' + (i + 1) + '</b><u>' + esc((r.name || '?').charAt(0).toUpperCase()) + '</u><span><i>' + esc(r.name) + '</i><small>' + esc(r.car || '') + (r.src && !on ? ' · ' + srcName(r.src) : '') + '</small></span>' +
        (on && !r.me ? '<button class="btn quiet" data-rep="' + r.id + '" title="report this lap">Report</button>' : '') +
        '<em class="num">' + F.lap(r.time) + (me && !r.me ? '<small>' + F.plusSec(r.time - me.time) + '</small>' : '') + '</em></div>' +
        (on && lbRep === r.id ? '<div class="lb-rep">Report this lap:' + REASONS.map(function (x) { return ' <button class="btn" data-reason="' + esc(x) + '" data-id="' + r.id + '">' + esc(x) + '</button>'; }).join('') + '</div>' : '');
    }).join('') : '<div class="empty">' + esc(on ? (lbErr || (lbBoard ? 'No online laps on this track yet. Your fastest dry laps go up while you are online.' : 'Loading...')) : 'No other laps on this track yet. Team-mates\' laps and lap files you opened show up here.') + '</div>';
    $('lbNote').textContent = on ? 'Each driver\'s fastest dry lap in this class and game version. Click a lap to lay it over yours. Updated ' + F.wallClock(Date.now()) + '.'
      : 'Team-mates\' laps and lap files you opened. Updated ' + F.wallClock(Date.now()) + '.' + (lbOnline ? '' : ' Log in (top right) to see the online leaderboard.');
  }
  $('lbSrc').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); lbSrc = b.getAttribute('data-v'); if (list[0]) top(); };
  $('lbOn').onclick = function (e) { var b = e.target.closest('button[data-cls]'); if (!b) return; lbSel.cls = b.getAttribute('data-cls'); lbSel.car = null; if (list[0]) top(); };   // a new class: the car filter starts again
  $('lbOn').onchange = function (e) { var s = e.target.closest('select'); if (!s) return; if (s.getAttribute('data-sel') === 'ver') lbSel.ver = +s.value; else lbSel.car = s.value; if (list[0]) top(); };
  // an online row: download the lap, then it is lap B like any other driver's lap
  function pickOnline(v, name) {
    var id = +v.slice(3); $('lbNote').textContent = 'Downloading the lap...';
    H.online('boardLap', { id: id, name: name }).then(function (r) {
      if (!r || r.error) throw new Error(r && r.error || 'no answer');
      if (r.track !== list[0].track) throw new Error('it is for another track');
      var nb = 'o:' + r.folder + '/' + r.id; lbGot[id] = nb;
      if (hash.b === nb) { loadedKey = ''; load(); } else setHash({ b: nb });
    }).catch(function (e) { top(); MyLMUHub.dialog.alert('Could not open this lap: ' + e.message); });
  }
  function pickRow(r) { var v = r.getAttribute('data-b'); if (/^ol:/.test(v)) pickOnline(v, r.getAttribute('data-name') || ''); else setHash({ b: v }); }
  $('lbCars').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); lbCars = b.getAttribute('data-v'); if (list[0]) top(); };
  $('lbTargets').onclick = function (e) { var r = e.target.closest('[data-b]'); if (r) pickRow(r); };
  $('lbBtn').onclick = function (e) { e.stopPropagation(); $('lb').hidden = !$('lb').hidden; if (!$('lb').hidden) { lbKey = ''; if (list[0]) top(); } };   // opening it asks again (the server answers 304 when nothing changed)
  $('lbX').onclick = function () { $('lb').hidden = true; };
  $('lbList').onclick = function (e) {
    var rp = e.target.closest('[data-rep]'); if (rp) { lbRep = lbRep === +rp.getAttribute('data-rep') ? null : +rp.getAttribute('data-rep'); top(); return; }
    var rs = e.target.closest('[data-reason]');
    if (rs) {
      H.online('report', { id: +rs.getAttribute('data-id'), reason: rs.getAttribute('data-reason') }).then(function (r) { lbRep = null; top(); MyLMUHub.dialog.alert(r && r.result === 'dup' ? 'You reported this lap before.' : 'Thank you. The report is sent; the owner will look at it.'); },
        function (err) { MyLMUHub.dialog.alert('Could not send the report: ' + err.message); });
      return;
    }
    var r = e.target.closest('[data-b]'); if (r) pickRow(r);
  };
  // the laps + times panel on the right: shown by default, a button hides it (remembered)
  var panelOff = false; try { panelOff = localStorage.getItem('pw-lv-panel') === 'off'; } catch (e) {}
  $('lvLayout').classList.toggle('nopanel', panelOff);
  $('panelBtn').onclick = function () { panelOff = !panelOff; $('lvLayout').classList.toggle('nopanel', panelOff); try { localStorage.setItem('pw-lv-panel', panelOff ? 'off' : 'on'); } catch (e) {} };
  $('cmpBtn').onclick = function (e) { e.stopPropagation(); $('cmpPop').hidden = !$('cmpPop').hidden; };
  $('cmpList').onclick = function (e) {
    var r = e.target.closest('[data-b]'); if (!r) return; e.preventDefault(); $('cmpPop').hidden = true;
    var v = r.getAttribute('data-b'); if (v === 'import') { $('importFile').click(); return; } setHash({ b: v });
  };
  document.addEventListener('click', function (e) { if (!$('cmpPop').hidden && !e.target.closest('#cmpPop')) $('cmpPop').hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('cmpPop').hidden = true; $('lb').hidden = true; $('sharePop').hidden = true; } });
  // a friend's lap file: checked and kept by the app (LapFile.Clean), then compared with straight away
  $('importFile').onchange = function () {
    var f = this.files && this.files[0]; this.value = ''; if (!f) return;
    f.arrayBuffer().then(function (buf) { return fetch('api/laps?do=import', { method: 'POST', body: buf }).then(function (r) { return r.json(); }); }).then(function (r) {
      if (!r || r.error) { MyLMUHub.dialog.alert('Could not open this lap file: ' + (r && r.error || 'unknown')); return; }
      if (r.track !== list[0].track) { MyLMUHub.dialog.alert('Kept: ' + (r.driver || 'a lap') + ' on ' + r.track + '. It is for another track; it shows up there.'); return; }
      others = []; loadedKey = ''; setHash({ b: 'o:' + r.folder + '/' + r.id });
    }).catch(function (e) { MyLMUHub.dialog.alert('Could not open this lap file: ' + e); });
  };
  $('export').onclick = function () {
    var btn = this; btn.disabled = true;
    fetch('api/laps?do=export&folder=' + encodeURIComponent(hash.f) + '&id=' + encodeURIComponent(hash.a), { method: 'POST' }).then(function (r) { return r.json(); })
      .then(function (r) { btn.textContent = r && r.file ? 'Saved on your desktop' : 'Could not save'; btn.title = r && r.file || ''; })
      .catch(function () { btn.textContent = 'Could not save'; }).then(function () { setTimeout(function () { btn.disabled = false; btn.textContent = 'Save lap as file'; }, 4000); });
  };
  // B8b: Share = a link anyone can open for 3 days (OnlineClient shareLaps). Valid laps only (owner 2026-12-17); a session: its valid laps, the fastest 60 when more
  function sessionLaps() {
    var v = list.filter(function (x) { return x.valid && x.time > 0; });
    if (v.length > 60) { var keep = v.slice().sort(function (p, q) { return p.time - q.time; }).slice(0, 60); v = v.filter(function (x) { return keep.indexOf(x) >= 0; }); }
    return v;
  }
  $('shareBtn').onclick = function (e) {
    e.stopPropagation(); if (!$('sharePop').hidden) { $('sharePop').hidden = true; return; }
    H.online('status').then(function (s) {
      if (!s || !s.online) { MyLMUHub.dialog.alert('Sharing needs Online: log in with Discord in Settings > Online first.', { title: 'Share a link' }); return; }
      var a = headOf(hash.a), ses = hash.s ? sessionLaps() : [], o = '';
      o += a && a.valid ? '<label class="pop-row" data-share="lap"><span>This lap (lap ' + a.lap + ')</span><small>' + esc(F.lap(a.time)) + '</small></label>'
        : '<div class="pop-row" style="cursor:default"><span class="faint">Lap ' + (a ? a.lap : '?') + ' is invalid: only valid laps can be shared.</span></div>';
      if (ses.length > 1) o += '<label class="pop-row" data-share="session"><span>This session</span><small>' + ses.length + ' valid laps</small></label>';
      $('shareRows').innerHTML = o; $('sharePop').hidden = false;
    }, function () {});
  };
  $('shareRows').onclick = function (e) {
    var r = e.target.closest('[data-share]'); if (!r) return; $('sharePop').hidden = true;
    var ids = r.getAttribute('data-share') === 'lap' ? [hash.a] : sessionLaps().map(function (x) { return x.id; }), btn = $('shareBtn');
    btn.disabled = true; btn.textContent = 'Sharing...';
    H.online('shareLaps', { folder: hash.f, ids: ids }).then(function (res) {
      return MyLMUHub.dialog.prompt('Anyone with this link can download ' + (ids.length === 1 ? 'the lap' : 'the ' + ids.length + ' laps') + ' for 3 days. Paste it in Discord.', res.link, { title: 'Link ready', ok: 'Copy link' })
        .then(function (v) { if (v != null && navigator.clipboard) navigator.clipboard.writeText(res.link).catch(function () {}); });
    }, function (err) { MyLMUHub.dialog.alert('Could not share: ' + err.message, { title: 'Share a link' }); })
      .then(function () { btn.disabled = false; btn.innerHTML = 'Share &#9662;'; });
  };
  document.addEventListener('click', function (e) { if (!$('sharePop').hidden && !e.target.closest('#sharePop')) $('sharePop').hidden = true; });
  $('views').onclick = function (e) { var b = e.target.closest('button[data-v]'); if (b) setHash({ v: b.getAttribute('data-v'), t: b.getAttribute('data-v') === 'turn' ? (hash.t || worst()) : hash.t }); };
  function worst() { if (!gaps || !gaps.length) return turns.length ? '0' : ''; var k = 0; gaps.forEach(function (x, i) { if (x.gap > gaps[k].gap) k = i; }); return String(k); }

  // ---------- the lower part: whole lap or one turn ----------
  function view() {
    [].forEach.call($('views').children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') === hash.v); });
    if (hash.tl) { var byName = turns.map(function (x) { return x.label; }).indexOf(hash.tl); hash.tl = ''; if (byName >= 0) hash.t = String(byName); }
    var tk = hash.t !== '' && turns[+hash.t] ? +hash.t : -1;
    if (hash.v === 'turn' && tk < 0 && turns.length) tk = +worst();
    var t = tk >= 0 ? turns[tk] : null;
    range = t ? { k: tk, a: Math.max(0, t.from - 60), b: Math.min(A.length, (t.to > t.from ? t.to : A.length) + 60) } : null;
    $('lapView').hidden = hash.v !== 'lap'; $('turnView').hidden = hash.v !== 'turn';
    // whole lap: the map next to the traces (sticky); turn by turn: back at the top
    var mb = $('mapBlock'), side = hash.v === 'lap';
    if (side && mb.parentNode !== $('sideSlot')) $('sideSlot').appendChild(mb); else if (!side && mb.parentNode !== $('turnMap')) $('turnMap').appendChild(mb);
    $('lowTitle').textContent = hash.v === 'turn' ? 'Turn by turn' : 'Traces';
    $('whole').style.display = range && hash.v === 'lap' ? '' : 'none';
    chips(tk);
    facts = null;
    if (hash.v === 'lap') traces(); else turnPage(tk);
    cur = range ? range.a : Math.min(Math.max(cur, 0), A.length);
    mapDraw(); cursor(cur); mapFit();
  }
  function short(lbl) { var m = /^Turns? ([\d–-]+)/.exec(lbl || ''); return m ? 'T' + m[1] : (lbl || '').split(' · ')[0]; }
  function chips(tk) {
    $('chips').innerHTML = turns.map(function (x, k) {
      var gp = gaps && gaps[k] ? gaps[k].gap : null, cls = gp === null ? '' : gp > 0.05 ? 'bad' : gp < -0.02 ? 'good' : '';
      return '<button data-k="' + k + '" class="' + cls + (k === tk ? ' on' : '') + '" title="' + esc(x.label) + '"><b>' + esc(short(x.label)) + '</b><i>' + (gp === null ? '&nbsp;' : F.plusSec(gp)) + '</i></button>';
    }).join('') || '<span class="faint">No turns found for this track.</span>';
  }
  $('chips').onclick = function (e) { var b = e.target.closest('button[data-k]'); if (b) setHash({ t: b.getAttribute('data-k') === hash.t && hash.v === 'lap' ? '' : b.getAttribute('data-k') }); };
  $('whole').onclick = function () { setHash({ t: '' }); };
  $('toLap').onclick = function () { setHash({ v: 'lap' }); };

  // ---------- whole lap: one panel per channel ----------
  var PANELS = [
    { k: 'gap', name: 'DELTA', unit: 's', h: 90, col: 'var(--lvDelta)' }, { k: 'v', name: 'SPEED', unit: 'km/h', h: 170, col: 'var(--lvSpeed)' },
    { k: 'thr', name: 'THROTTLE', unit: '%', h: 130, col: 'var(--lvThr)', lo: 0, hi: 100 }, { k: 'brk', name: 'BRAKE', unit: '%', h: 130, col: 'var(--lvBrk)', lo: 0, hi: 100 },
    { k: 'gear', name: 'GEAR', unit: '', h: 60, col: 'var(--lvGear)' }];
  function x0() { return range ? range.a : 0; } function x1() { return range ? range.b : A.length; }
  // a channel as an SVG path in a 1000 x 100 box between a..b (at most ~2 points per pixel)
  function path(lp, k, a, b, lo, hi, step) {
    var s = '', first = true;
    for (var d = a; d <= b + 1e-9; d += step) {
      var v = k === 'gap' ? V.gapAt(g, A.step, d) : V.at(lp, k, d); if (v === null || !isFinite(v)) { first = true; continue; }
      s += (first ? 'M' : 'L') + ((d - a) / (b - a) * 1000).toFixed(1) + ' ' + (100 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 100).toFixed(2); first = false;
    }
    return s;
  }
  function scaleOf(p, a, b) {
    if (p.lo !== undefined) return [p.lo - 3, p.hi + 3];
    var lo = Infinity, hi = -Infinity, i0 = Math.floor(a / A.step), i1 = Math.ceil(b / A.step);
    function take(v) { if (v !== null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    for (var i = i0; i <= i1 && i < A.n; i++) { take(p.k === 'gap' ? g[i] : A.ch[p.k][i]); if (B && p.k !== 'gap') take(V.at(B, p.k, i * A.step)); }
    if (!isFinite(lo)) return [0, 1];
    if (p.k === 'gap') { var c = (lo + hi) / 2, hw = Math.max(hi - lo, 0.05) * 0.55; return [c - hw, c + hw]; }   // zoomed in: the change in the turn, not the gap so far
    if (p.k === 'gear') return [Math.min(0, lo) - 0.4, hi + 0.4];
    var pad = (hi - lo) * 0.08 || 5; return [lo - pad, hi + pad];
  }
  function line(d, col, dash) { return '<path d="' + d + '" style="fill:none;stroke:' + col + ';stroke-width:2.5;stroke-linejoin:round' + (dash ? ';stroke-dasharray:6 4' : '') + '" vector-effect="non-scaling-stroke"/>'; }
  // the panels into el: the whole lap (all channels) or one turn (speed, throttle, brake; a bit lower); the other view's panels are emptied (one cursor)
  function traces() {
    var turn = hash.v === 'turn', el = $(turn ? 'tTraces' : 'traces'); $(turn ? 'traces' : 'tTraces').innerHTML = '';
    var a = x0(), b = x1(), W = el.clientWidth || 1200, step = Math.max(A.step, (b - a) / (W * 2));
    el.innerHTML = PANELS.filter(function (p) { return turn ? /^(v|thr|brk)$/.test(p.k) : p.k !== 'gap' || g; }).map(function (p) {
      var sc = scaleOf(p, a, b), zero = sc[0] < 0 && sc[1] > 0 ? (100 - (0 - sc[0]) / (sc[1] - sc[0]) * 100).toFixed(2) : null;
      return '<figure class="tr"><figcaption><span style="color:' + p.col + '">' + p.name + (p.unit ? ' <span class="faint" style="font-weight:500">' + p.unit + '</span>' : '') + '</span><span class="now" id="now-' + p.k + '"></span></figcaption>' +
        '<svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="height:' + Math.round(p.h * (turn ? 0.7 : 1)) + 'px">' +
        (p.lo !== undefined ? [p.lo, p.hi].map(function (v) { var y = (100 - (v - sc[0]) / (sc[1] - sc[0]) * 100).toFixed(2); return '<line x1="0" x2="1000" y1="' + y + '" y2="' + y + '" style="stroke:color-mix(in srgb, var(--text) 35%, transparent)" vector-effect="non-scaling-stroke"/>'; }).join('') : '') +   // 0 % and 100 %: a clear floor and ceiling
        (zero !== null && p.lo === undefined ? '<line x1="0" x2="1000" y1="' + zero + '" y2="' + zero + '" style="stroke:var(--faint);stroke-dasharray:4 4" vector-effect="non-scaling-stroke"/>' : '') +
        line(path(A, p.k, a, b, sc[0], sc[1], step), p.col) + (B && p.k !== 'gap' ? line(path(B, p.k, a, b, sc[0], sc[1], step), 'var(--lvB)') : '') +
        '<line class="cur" x1="0" x2="0" y1="0" y2="100" style="stroke:var(--text);opacity:.8" vector-effect="non-scaling-stroke"/></svg></figure>';
    }).join('');
    [].forEach.call(el.querySelectorAll('svg'), function (s) {
      function at(e) { var r = s.getBoundingClientRect(); cursor(a + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (b - a)); }
      s.onpointermove = at; s.onpointerdown = at;
    });
  }
  function fmt(k, v) { if (v === null || !isFinite(v)) return '--'; return k === 'gap' ? F.plusSec(v) : k === 'gear' ? (v < 0 ? 'R' : v === 0 ? 'N' : String(Math.round(v))) : String(Math.round(v)); }
  $('scrub').oninput = $('tScrub').oninput = function () { cursor(x0() + this.value / 1000 * (x1() - x0())); };

  // the cursor at d metres: the lines in the traces, the values, the bar, the cards, both cars on the map (the map follows when zoomed in)
  function cursor(d, fromMap) {
    cur = d; var a = x0(), b = x1(), fx = ((d - a) / (b - a) * 1000).toFixed(1);
    [].forEach.call(document.querySelectorAll('line.cur'), function (l) { l.setAttribute('x1', fx); l.setAttribute('x2', fx); });
    PANELS.forEach(function (p) {
      var el = $('now-' + p.k); if (!el) return;
      if (p.k === 'gap') { var gv = V.gapAt(g, A.step, d); el.textContent = fmt('gap', gv); el.style.color = gapCol(gv); return; }
      el.innerHTML = fmt(p.k, V.at(A, p.k, d)) + (B ? '<em>' + fmt(p.k, V.at(B, p.k, d)) + '</em>' : '');
    });
    var sid = hash.v === 'lap' ? 'scrub' : 'tScrub'; $(sid).value = Math.round((d - a) / (b - a) * 1000); $(sid + 'M').textContent = Math.round(d) + ' m';
    $('curWhere').textContent = (U.whereOnLap(recA, d) || F.km(d)) + ' · ' + Math.round(d) + ' m';
    var gv2 = g ? V.gapAt(g, A.step, d) : null; $('curGap').textContent = g ? F.plusSec(gv2) : '--'; $('curGap').style.color = g ? gapCol(gv2) : '';
    dot('dA', A, d); dot('dB', B, d); if (!fromMap) follow(d);
  }

  // ---------- turn by turn (V4.3) ----------
  function where(d) { return d === null ? '--' : U.whereOnLap(recA, d) || F.km(d); }
  function turnPage(k) {
    var t = turns[k];
    if (!t) { $('tHead').textContent = 'No turns found for this track.'; $('tGap').textContent = ''; $('tips').innerHTML = ''; $('tTraces').innerHTML = ''; return; }
    if (!B) { $('tHead').textContent = t.label; $('tGap').textContent = ''; $('tips').innerHTML = '<div class="tip-card"><div class="t">Pick a lap to compare with (B in the list, or "Compare with" above): this page then shows what that lap does differently in each turn.</div></div>'; traces(); return; }
    var gp = gaps[k].gap, bn = bShort(), Bn = cap(bn), f = facts = V.turnFacts(A, B, t.from, t.to), out = [], r = Math.round;
    [f.a.brakeAt, f.b.brakeAt].forEach(function (d) { if (d !== null) range.a = Math.max(0, Math.min(range.a, d - 40)); });   // the braking zone starts before the turn: show it
    $('tHead').textContent = t.label + ' · what ' + bn + ' does differently';
    $('tGap').innerHTML = '<span style="color:' + gapCol(gp) + '">' + F.plusSec(gp) + '</span> <span style="font-size:14px;color:var(--muted);font-weight:500">' + (gp > 0.0005 ? 'you lose here' : gp < -0.0005 ? 'you gain here' : 'even') + '</span>';
    if (f.a.brakeAt === null && f.b.brakeAt !== null) out.push({ w: 9, title: Bn + ' brakes, you only lift', text: Bn + ' brakes ' + where(f.b.brakeAt) + ' (peak ' + r(f.b.peak) + ' %).' });
    else if (f.b.brakeAt === null && f.a.brakeAt !== null) out.push({ w: 9, title: Bn + ' only lifts, you brake', text: 'You brake ' + where(f.a.brakeAt) + ' (peak ' + r(f.a.peak) + ' %).' });
    else if (f.brake !== null && Math.abs(f.brake) >= 3) out.push({ w: Math.abs(f.brake) / 3, title: Bn + ' brakes ' + r(Math.abs(f.brake)) + ' m ' + (f.brake > 0 ? 'later' : 'earlier'), text: 'You brake ' + where(f.a.brakeAt) + ', ' + bn + ' ' + where(f.b.brakeAt) + '.', num: r(Math.abs(f.brake)) + ' m' });
    if (Math.abs(f.minV) >= 1) out.push({ w: Math.abs(f.minV), title: r(Math.abs(f.minV)) + ' km/h ' + (f.minV > 0 ? 'more' : 'less') + ' at the slowest point', text: Bn + ' ' + r(f.b.minV) + ' km/h against your ' + r(f.a.minV) + ' km/h, ' + where(f.a.minAt) + '.', num: (f.minV > 0 ? '+' : '−') + r(Math.abs(f.minV)) + ' km/h' });
    if (f.full !== null && Math.abs(f.full) >= 5) out.push({ w: Math.abs(f.full) / 5, title: 'Full throttle ' + r(Math.abs(f.full)) + ' m ' + (f.full < 0 ? 'earlier' : 'later'), text: Bn + ' is back on full throttle ' + where(f.b.fullAt) + ', you ' + where(f.a.fullAt) + '.', num: r(Math.abs(f.full)) + ' m' });
    if (Math.abs(f.exitV) >= 1) out.push({ w: Math.abs(f.exitV) * 0.8, title: r(Math.abs(f.exitV)) + ' km/h ' + (f.exitV > 0 ? 'more' : 'less') + ' at the end of the turn', text: 'Speed carried onto the next straight: ' + r(f.b.exitV) + ' against your ' + r(f.a.exitV) + ' km/h.', num: (f.exitV > 0 ? '+' : '−') + r(Math.abs(f.exitV)) + ' km/h' });
    if (f.a.brakeAt !== null && f.b.brakeAt !== null && Math.abs(f.peak) >= 10) out.push({ w: Math.abs(f.peak) / 10, title: Bn + ' brakes ' + (f.peak < 0 ? 'less hard' : 'harder'), text: 'Peak brake ' + r(f.b.peak) + ' % against your ' + r(f.a.peak) + ' %.', num: r(f.b.peak) + ' %' });
    out.sort(function (x, y) { return y.w - x.w; }); out = out.slice(0, 3);
    if (!out.length) out.push({ title: 'The same as you', text: 'No difference worth chasing in how you both drive this turn.' });
    out.push({ title: 'Try next session', text: tryNext(t, gp, f, bn), tip: true });
    $('tips').innerHTML = out.map(function (x) { return '<div class="tip-card' + (x.tip ? ' try' : '') + '"><div class="h"><b>' + esc(x.title) + '</b><span class="num">' + esc(x.num || '') + '</span></div><div class="t">' + esc(x.text) + '</div></div>'; }).join('');
    traces();
  }
  function tryNext(t, gp, f, bn) {
    var nm = short(t.label), r = Math.round;
    if (gp < -0.02) return 'You are ' + F.plusSec(-gp).replace('+', '') + ' s faster than ' + bn + ' here: keep doing what you do.';
    if (gp < 0.02) return 'Even with ' + bn + ': nothing worth chasing here.';
    if (f.brake !== null && f.brake >= 5) return 'Move your braking point for ' + nm + ' halfway towards ' + bn + '\'s (about ' + r(f.brake / 2) + ' m later), then the rest once it feels safe.';
    if (f.minV >= 2) return 'Carry more speed to the slowest point of ' + nm + ': aim for ' + r(f.b.minV) + ' km/h (you: ' + r(f.a.minV) + ').';
    if (f.full !== null && f.full <= -8) return 'Get back on full throttle earlier out of ' + nm + ': about ' + r(-f.full) + ' m sooner.';
    if (f.exitV >= 2) return 'Set up the exit of ' + nm + ' for more speed onto the straight.';
    return 'Watch both lines on the map in ' + nm + ': the time is in the line, not in the pedals.';
  }

  // ---------- the map: x, -z (as the other maps); its own zoom / pan (viewBox); dots and labels keep their pixel size ----------
  var vb = null, fitBox = null, svgEl = null;
  // V4.6: the real road (the game's centre line + its track width, api/laps?road=): a ring between the two edges, in metres (it grows when you zoom in).
  // No road for this track yet (no game map saved): the old grey band along your own line.
  var road = null, roadFor = null;
  function roadSvg() {
    function ring(p) { return p.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + (-q[1]).toFixed(1); }).join('') + 'Z'; }
    if (!road) return '<path d="' + pts(A) + '" style="fill:none;stroke:color-mix(in srgb, var(--text) 13%, var(--tile2));stroke-width:26;stroke-linejoin:round;stroke-linecap:round" vector-effect="non-scaling-stroke"/>';
    var d = ring(road.l) + ring(road.r), mid = ring(road.l.map(function (p, i) { return [(p[0] + road.r[i][0]) / 2, (p[1] + road.r[i][1]) / 2]; }));
    return '<path d="' + mid + '" style="fill:none;stroke:color-mix(in srgb, var(--text) 16%, var(--tile2));stroke-width:12;stroke-linejoin:round" vector-effect="non-scaling-stroke"/>' +   // zoomed out the road is under 2 px: at least this wide
      '<path d="' + d + '" style="fill:color-mix(in srgb, var(--text) 16%, var(--tile2));fill-rule:evenodd;stroke:color-mix(in srgb, var(--text) 45%, var(--tile2));stroke-width:1.5" vector-effect="non-scaling-stroke"/>';
  }
  function roadLoad() {
    if (roadFor === hash.f) return; roadFor = hash.f; road = null;
    H.json('api/laps?road=' + encodeURIComponent(hash.f)).then(function (r) { if (roadFor !== hash.f || !r || !r.l) return; road = r; var g = $('roadG'); if (g) g.innerHTML = roadSvg(); }).catch(function () {});
  }
  function pts(lp) { var o = ''; for (var i = 0; i < lp.n; i++) o += (i ? 'L' : 'M') + lp.ch.x[i].toFixed(1) + ' ' + (-lp.ch.z[i]).toFixed(1); return o; }
  function boxOf(a, b) {
    var xa = Infinity, xb = -Infinity, ya = Infinity, yb = -Infinity, i0 = Math.max(0, Math.floor(a / A.step)), i1 = Math.min(A.n - 1, Math.ceil(b / A.step));
    for (var i = i0; i <= i1; i++) { var x = A.ch.x[i], y = -A.ch.z[i]; xa = Math.min(xa, x); xb = Math.max(xb, x); ya = Math.min(ya, y); yb = Math.max(yb, y); }
    var w = Math.max(xb - xa, 60), h = Math.max(yb - ya, 60), pad = Math.max(w, h) * 0.12;
    return { x: (xa + xb) / 2 - w / 2 - pad, y: (ya + yb) / 2 - h / 2 - pad, w: w + 2 * pad, h: h + 2 * pad };
  }
  function mapDraw() {
    var brakes = '';
    if (facts) [[facts.a.brakeAt, A, 'var(--lvA)', 'You brake', -1], [facts.b.brakeAt, B, 'var(--lvB)', cap(bShort()) + ' brakes', 1]].forEach(function (q) {
      if (q[0] === null) return; var x = V.at(q[1], 'x', q[0]).toFixed(1), y = (-V.at(q[1], 'z', q[0])).toFixed(1);
      brakes += '<circle cx="' + x + '" cy="' + y + '" data-r="6" style="fill:' + q[2] + ';stroke:var(--bg);stroke-width:2" vector-effect="non-scaling-stroke"/>' +
        '<text x="' + x + '" y="' + y + '" data-fs="13" data-dx="10" data-dy="' + (q[4] * 12 + 4) + '" style="fill:' + q[2] + ';font-weight:700;paint-order:stroke;stroke:var(--bg);stroke-width:3px">' + esc(q[3]) + '</text>';
    });
    roadLoad();
    $('map').innerHTML = '<svg id="mapSvg" preserveAspectRatio="xMidYMid meet"><g id="roadG">' + roadSvg() + '</g>' +
      (B ? '<path d="' + pts(B) + '" style="fill:none;stroke:var(--lvB);stroke-width:3.5;stroke-linejoin:round" vector-effect="non-scaling-stroke"/>' : '') +
      '<path d="' + pts(A) + '" style="fill:none;stroke:var(--lvA);stroke-width:3.5;stroke-linejoin:round" vector-effect="non-scaling-stroke"/>' +
      '<circle cx="' + A.ch.x[0].toFixed(1) + '" cy="' + (-A.ch.z[0]).toFixed(1) + '" data-r="7" style="fill:none;stroke:var(--text);stroke-width:2" vector-effect="non-scaling-stroke"/>' + brakes +
      (B ? '<circle id="dB" data-r="6" style="fill:var(--lvB);stroke:var(--bg);stroke-width:2" vector-effect="non-scaling-stroke"/>' : '') +
      '<circle id="dA" data-r="7" style="fill:var(--lvA);stroke:var(--text);stroke-width:2.5" vector-effect="non-scaling-stroke"/></svg>';
    svgEl = $('mapSvg'); fitBox = boxOf(0, A.length); bindMap();
  }
  function mapFit() { vb = range ? boxOf(range.a, range.b) : Object.assign({}, fitBox); applyVb(); }
  function perPx() { var r = svgEl.getBoundingClientRect(); return Math.max(vb.w / (r.width || 600), vb.h / (r.height || 440)); }   // metres per pixel ("meet": the larger)
  function applyVb() {
    if (!svgEl || !vb) return; svgEl.setAttribute('viewBox', vb.x.toFixed(1) + ' ' + vb.y.toFixed(1) + ' ' + vb.w.toFixed(1) + ' ' + vb.h.toFixed(1));
    var k = perPx();
    [].forEach.call(svgEl.querySelectorAll('[data-r]'), function (c) { c.setAttribute('r', (c.getAttribute('data-r') * k).toFixed(2)); });
    [].forEach.call(svgEl.querySelectorAll('[data-fs]'), function (t) { ['fs:font-size', 'dx:dx', 'dy:dy'].forEach(function (p) { p = p.split(':'); t.setAttribute(p[1], (t.getAttribute('data-' + p[0]) * k).toFixed(2)); }); });
  }
  function dot(id, lp, d) { var c = $(id); if (!c || !lp) return; c.setAttribute('cx', V.at(lp, 'x', d).toFixed(1)); c.setAttribute('cy', (-V.at(lp, 'z', d)).toFixed(1)); }
  // zoomed in: keep your car in the middle of the view, every step (smooth; a click on the map itself does not move the view)
  function follow(d) {
    if (!vb || !fitBox || vb.w >= fitBox.w * 0.95) return;
    vb.x = V.at(A, 'x', d) - vb.w / 2; vb.y = -V.at(A, 'z', d) - vb.h / 2; applyVb();
  }
  function nearest(x, y) { var b = 0, bd = Infinity; for (var i = 0; i < A.n; i++) { var dx = A.ch.x[i] - x, dy = -A.ch.z[i] - y, q = dx * dx + dy * dy; if (q < bd) { bd = q; b = i; } } return b * A.step; }
  function toMap(e) { var r = svgEl.getBoundingClientRect(), k = perPx(), ox = (r.width * k - vb.w) / 2, oy = (r.height * k - vb.h) / 2; return [vb.x - ox + (e.clientX - r.left) * k, vb.y - oy + (e.clientY - r.top) * k, k]; }
  function bindMap() {
    var drag = null;
    svgEl.onwheel = function (e) {
      e.preventDefault(); var p = toMap(e), f = e.deltaY > 0 ? 1.25 : 0.8;
      if (vb.w * f > fitBox.w * 3 || vb.w * f < 30) return;
      vb = { x: p[0] - (p[0] - vb.x) * f, y: p[1] - (p[1] - vb.y) * f, w: vb.w * f, h: vb.h * f }; applyVb();
    };
    svgEl.onpointerdown = function (e) { drag = { x: e.clientX, y: e.clientY, vb: Object.assign({}, vb), k: perPx(), moved: false }; svgEl.setPointerCapture(e.pointerId); };
    svgEl.onpointermove = function (e) {
      if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      drag.moved = true; svgEl.style.cursor = 'grabbing';
      vb = { x: drag.vb.x - dx * drag.k, y: drag.vb.y - dy * drag.k, w: vb.w, h: vb.h }; applyVb();
    };
    svgEl.onpointerup = function (e) { if (drag && !drag.moved) { var p = toMap(e); cursor(nearest(p[0], p[1]), true); } drag = null; svgEl.style.cursor = ''; };
    svgEl.ondblclick = function () { vb = Object.assign({}, fitBox); applyVb(); };
  }
  $('fit').onclick = function () { if (fitBox) { vb = Object.assign({}, fitBox); applyVb(); } };

  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!A) return; traces(); cursor(cur); applyVb(); }, 150); });
  load();
})(window);
