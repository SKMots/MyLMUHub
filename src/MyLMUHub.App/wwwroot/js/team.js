// Hub page "Team" (owner 2026-12-23: option 4, docs/DESIGN.md section 7; the online service /api/v2). One page, the address says what is open:
//   nothing    = the front page: the team-mate driving now, else the last team race, big; race pace there, who is fastest where, members, the races before
//   #race=<id> #driver=<user> #track=<name> #live=<user> = the list on the left, the chosen one on the right (without a value: the newest / you / the last one)
//   #manage    = join asks, members, join link, sharing, logo and name, the team races found in your files (sent by themselves: TeamClient.Suggest)
// What you click on the front page grows into the opened view and back (H.grow): 0.16 s, nothing runs at rest.
// Every action goes through the app (api/team?op=..., TeamClient.cs): the device key stays in the app. Text from the server is shown as text (esc), never HTML.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, H = P.hub, F = P.format, R = P.paceRef, PM = P.paceMath, RM = P.reviewMath, TM = P.trackMap, esc = H.esc;
  var $ = function (id) { return document.getElementById(id); };
  H.header('team');
  if (H.inApp) H.json('api/pace?light=1').then(function (i) { H.setWho(i.names && i.names[0]); }, function () {});
  var st = null, team = null, members = [], tinfo = {}, results = [], pace = [], lives = [], sug = { races: [], teams: [] }, mySessions = null, ready = false;
  var at = { k: '', v: '' }, cls = '', pCar = '', find = '', races = {}, stint = 0, open = {}, drawn = {}, maps = {};

  function api(op, body) {
    return fetch('api/team?op=' + encodeURIComponent(op), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error((j && j.error) || ('error ' + r.status)); e.status = r.status; throw e; } return j; }); });
  }
  function info(t, bad) { $('info').textContent = t || ''; $('info').hidden = !t; $('info').classList.toggle('loss', !!bad); }
  function fail(e) { info(e.message, true); }
  function show(id, on) { $(id).hidden = !on; }
  // draw a part only when it changed (live data comes every 2 s): true = drawn now
  function put(id, h) { if (drawn[id] === h) return false; drawn[id] = h; $(id).innerHTML = h; return true; }
  function trackName(t) { return (R && R.trackName(t, '')) || t || ''; }
  function clsOf(p) { return (R && R.className(p.cls)) || p.cls || '?'; }
  function clsLabel(c) { return R.CLASS_LABEL[c] || c; }
  function roleWords(r) { return (r || []).map(function (x) { return x === 'manager' ? 'Manager' : x === 'engineer' ? 'Engineer' : 'Driver'; }).join(', ') || 'Member'; }
  function isManager() { return !!team && !!team.manager; }
  function teams() { return (st && st.me && st.me.teams) || []; }
  function teamById(id) { return teams().filter(function (t) { return t.id === id; })[0]; }
  function lap(v) { return v > 0 ? F.lap(v) : '--'; }
  function gap(d) { return (d > 0 ? '+' : '') + d.toFixed(3); }
  function count(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function first(n) { return String(n || '?').trim().split(/\s+/)[0]; }
  function initial(n) { return esc((String(n || '?').trim()[0] || '?').toUpperCase()); }
  function lenText(r) { return r.lengthKind === 'time' ? F.hm(r.length) + ' h' : r.length + ' laps'; }
  function place(r) { return r.classPos ? 'P' + r.classPos : '--'; }
  function sesName(n) { return ((F.sessionName(n) || 'session') + '').toLowerCase(); }
  function facts(a) { return a.filter(Boolean).map(function (x) { return '<div class="fact">' + x[0] + '<b' + (x[2] ? ' class="' + x[2] + '"' : '') + '>' + x[1] + '</b></div>'; }).join(''); }
  function head(line, big, f) { return '<div class="view-t">' + line + '</div><div class="view-hero"><div class="big">' + big + '</div>' + facts(f) + '</div>'; }
  function you(m) { return m.me ? '<i class="you">you</i>' : ''; }

  // a driver's colour = the place in the member list, the same everywhere on this page; a name in a result file belongs to a member when all words of the member's name are in it
  function words(n) { return String(n || '').toLowerCase().split(/[\s._-]+/).filter(Boolean); }
  function isName(m, name) { var my = words(m.name), w = words(name); return my.length > 0 && my.every(function (y) { return w.indexOf(y) >= 0; }); }
  function colorAt(i) { return 'var(--d' + i % 6 + ')'; }
  function colorOf(id) { for (var i = 0; i < members.length; i++) if (members[i].id === id) return colorAt(i); return 'var(--faint)'; }
  function colorName(name, all) { for (var i = 0; i < members.length; i++) if (isName(members[i], name)) return colorAt(i); return colorAt(members.length + Math.max(0, all.indexOf(name))); }
  function av(name, col) { return '<span class="tm-av" style="--c:' + col + '">' + initial(name) + '</span>'; }
  function racesOf(m) { return results.filter(function (x) { return ((x.result && x.result.drivers) || []).some(function (q) { return isName(m, q.name); }); }); }
  function lapsOf(m, x) { return x.result.drivers.filter(function (q) { return isName(m, q.name); })[0]; }
  // the game's own outline of a track (api/tracks), kept: a redraw every 30 s never asks again
  function drawMaps(id) {
    [].forEach.call($(id).querySelectorAll('[data-map]'), function (e) {
      var n = e.getAttribute('data-map'), big = e.offsetWidth > 500, k = n + big, p = maps[k] = maps[k] || H.json('api/tracks?name=' + encodeURIComponent(n)).then(function (t) { return TM.outline(t && t.paths, { W: big ? 820 : 360, H: big ? 460 : 150 }); }, function () { return ''; });
      p.then(function (h) { if (e.isConnected) e.innerHTML = h; });
    });
  }

  // ---------- load ----------
  document.addEventListener('pw-online', function (e) { if (st && !!e.detail.online !== !!st.connected) load(); });   // logged in or out just now
  function load() {
    if (!H.inApp) { info('Open this page in the app.'); return Promise.resolve(); }
    return api('status').then(function (s) {
      st = s; info('');
      var member = !!(s.connected && s.member && s.me), keep = team && teamById(team.id);
      team = member ? keep || teams()[0] || null : null; show('topRow', !!team);
      if (!team) { ready = false; drawn = {}; ['front', 'opened', 'manage'].forEach(function (id) { show(id, false); }); noTeam(member); H.loaded(); return; }
      show('noTeam', false); renderTeams(); loadSuggest(); return loadTeam();
    }, fail);
  }
  function noTeam(member) {
    var el = $('noTeam'); show('noTeam', true);
    if (!st.connected) { P.start.empty(el, 'team'); return; }
    el.innerHTML = '<div class="hm fill">' + (member ? P.start.hero('You are in no team yet', 'Make one and send your team-mates its link, or join your team with the link a manager sent you.', '<button type="button" class="btn lime" data-form="new">Make a team</button><button type="button" class="btn grey" data-form="join">Join with a link</button>')
      : P.start.hero('Your team is not here right now', st.reachable ? 'Log in again with Online at the top.' : 'The online service cannot be reached. Try again in a few minutes.', '<button type="button" class="btn grey" data-again>Try again</button>')) + '</div>';
    P.start.drawTeam(el);
  }
  $('noTeam').addEventListener('click', function (e) { var b = e.target.closest('[data-form]'); if (b) openForm(b.getAttribute('data-form')); else if (e.target.closest('[data-again]')) load(); });
  function loadSuggest() {
    $('syncInfo').textContent = 'Checking your files...';
    api('suggest').then(function (s) {
      sug = s || { races: [], teams: [] }; renderNew();
      if (team && (sug.races || []).some(function (r) { return r.status === 'sent now' && r.sentTo.indexOf(team.id) >= 0; })) loadTeam();
    }, function () { $('syncInfo').textContent = 'Your files could not be checked now.'; });
  }
  function loadTeam() {
    if (!team) return Promise.resolve();
    var id = team.id; loadLogos();
    return Promise.all([api('team', { team: id }), api('results', { team: id }), api('pace', { team: id }).catch(function () { return []; }), api('live').catch(function () { return []; })]).then(function (a) {
      if (!team || team.id !== id) return;
      tinfo = a[0] || {}; members = tinfo.members || []; results = a[1] || []; pace = a[2] || []; setLives(a[3]);
      if (st.sharePace && !resent[id] && !pace.some(function (p) { return p.me; })) { resent[id] = true; try { localStorage.removeItem('pw-team-pace'); } catch (e) {} H.shareMine({ sessions: mySessions }); }   // none of yours there: send it again
      classes(); ready = true; route(); H.loaded();
    }, fail);
  }

  // ---------- which team, make one, join one ----------
  var resent = {};                                                                      // teams your pace was sent again for: once per visit
  var logos = {};                                                                      // team id -> { at, src } (src '' = none / loading; fetched once per version of it)
  function logoHtml(t) { var l = t && logos[t.id]; return l && l.src ? '<img src="' + l.src + '" alt="">' : initial(t && t.name); }
  function loadLogos() {
    teams().forEach(function (t) {
      var v = t.logo || 0, l = logos[t.id];
      if (l && l.at === v) return;
      logos[t.id] = { at: v, src: '' };
      if (!v) { renderTeams(); return; }
      api('logo', { team: t.id }).then(function (r) {
        if (!r || !r.png || !/^[A-Za-z0-9+/=]+$/.test(r.png)) return;
        logos[t.id] = { at: v, src: 'data:image/png;base64,' + r.png }; renderTeams();
      }, function () {});
    });
  }
  function renderTeams() {
    if (!team) return;
    var asks = team.asks || 0;
    $('teamName').textContent = $('setName').textContent = team.name; $('teamLogo').innerHTML = $('logoPrev').innerHTML = logoHtml(team);
    show('logoBox', isManager()); show('logoDel', !!team.logo);
    $('manageBtn').innerHTML = (isManager() ? 'Manage team' : 'Team settings') + (asks ? ' <span class="tm-cnt" title="' + (asks === 1 ? '1 person' : asks + ' people') + ' asking to join">' + asks + '</span>' : '');
    $('teamList').innerHTML = teams().map(function (t) {
      return '<button type="button" data-team="' + t.id + '"' + (t.id === team.id ? ' class="on" aria-current="true"' : '') + '><span class="tlogo">' + logoHtml(t) + '</span><span>' + esc(t.name) + '<small>' + esc(roleWords(t.roles)) + (t.asks ? ', ' + t.asks + ' asking to join' : '') + '</small></span></button>';
    }).join('');
  }
  $('teamList').onclick = function (e) {
    var c = e.target.closest('[data-team]'), t = c && teamById(+c.getAttribute('data-team')); $('teamMenu').open = false; if (!t || t.id === team.id) return;
    team = t; races = {}; cls = pCar = find = ''; $('invOut').innerHTML = ''; info(''); renderTeams();
    if (at.k && at.k !== 'manage') history.replaceState(null, '', location.pathname);       // a race or driver of the other team: to the front page
    loadTeam();
  };
  var formKind = '', joinLink = '';
  function openForm(kind) {
    formKind = kind; joinLink = ''; $('teamMenu').open = false; show('teamForm', true);
    $('teamFormLabel').textContent = kind === 'new' ? 'Name of the new team' : 'Paste the team link a manager sent you';
    $('teamOk').textContent = kind === 'new' ? 'Make the team' : 'Look up the team';
    $('teamInput').value = ''; $('teamInput').hidden = false; $('teamInput').focus();
  }
  function closeForm() { show('teamForm', false); }
  $('newTeamBtn').onclick = function () { openForm('new'); };
  $('joinTeamBtn').onclick = function () { openForm('join'); };
  $('teamCancel').onclick = closeForm;
  $('teamInput').onkeydown = function (e) { if (e.key === 'Enter') $('teamOk').click(); else if (e.key === 'Escape') closeForm(); };
  $('teamOk').onclick = function () {
    var v = $('teamInput').value.trim();
    if (formKind === 'new') {
      if (!v) return;
      api('create', { name: v }).then(function (r) { closeForm(); team = { id: r.id }; races = {}; load().then(function () { location.hash = 'manage'; info('Team made. Make a join link and send it to your team-mates.'); }); }, fail);
    } else if (!joinLink) {
      if (!v) return;
      api('joinLook', { link: v }).then(function (t) {
        if (t.member || t.asked) { closeForm(); info(t.member ? 'You are in ' + t.team + ' already.' : 'You asked to join ' + t.team + ' already: a manager will accept you.'); return; }
        joinLink = v; $('teamInput').hidden = true;                                       // step 2: say which team, one button to join or ask
        $('teamFormLabel').textContent = t.join === 'anyone' ? 'Join ' + t.team + '? You join at once.' : 'Ask to join ' + t.team + '? A team manager accepts you.';
        $('teamOk').textContent = t.join === 'anyone' ? 'Join the team' : 'Ask to join';
      }, fail);
    } else {
      api('join', { link: joinLink }).then(function (r) {
        closeForm(); load().then(function () { info(r.result === 'joined' ? 'You are in the team.' : 'You asked to join: a manager will accept you.'); });
      }, fail);
    }
  };
  // the small menus (the team, More): one open at a time, a click beside it or Esc closes it
  document.addEventListener('pointerdown', function (e) { [].forEach.call(document.querySelectorAll('.tm .sp-menu[open]'), function (m) { if (!m.contains(e.target)) m.open = false; }); });
  document.addEventListener('keydown', function (e) { var m = e.key === 'Escape' && document.querySelector('.tm .sp-menu[open]'); if (m) { m.open = false; m.firstElementChild.focus(); } });

  // ---------- what is open (the address), and the movement between the front page and the opened view ----------
  function parse(h) {
    var m = /^#(race|driver|track|live|manage)(?:=(.*))?$/.exec(h || ''), v = m && m[2] || ''; if (!m) return { k: '', v: '' };
    try { v = decodeURIComponent(v); } catch (e) {} return { k: m[1], v: v };
  }
  function link(k, v) { return 'href="#' + k + '=' + esc(encodeURIComponent(v)) + '"'; }
  function pane() { return !at.k ? 'front' : at.k === 'manage' ? 'manage' : 'opened'; }
  function draw() {
    if (!ready) return;
    var p = pane(); ['front', 'opened', 'manage'].forEach(function (id) { show(id, id === p); });
    show('inviteBtn', isManager() && p !== 'manage'); show('manageBtn', p !== 'manage'); show('manageBack', p === 'manage');
    if (p === 'front') front(); else if (p === 'manage') manage(); else { list(); view(); }
    watch();
  }
  var from = null, scroll = 0;                                                         // the link on the front page that opened the view: its place, to go back into
  $('front').addEventListener('click', function (e) { var a = e.target.closest('a[href^="#"]'); if (a) from = [].indexOf.call($('front').querySelectorAll('a[href^="#"]'), a); });
  function origin() { var a = from === null ? null : $('front').querySelectorAll('a[href^="#"]')[from]; return a && (a.closest('.hm-hero') || a); }
  function route(e) {
    var was = pane(), old = at.k + '=' + at.v; at = parse(location.hash); if (!ready) return;
    var now = pane(); if (at.k + '=' + at.v !== old) { stint = 0; info(''); }
    if (!e || was === now) { draw(); if (e) { showRow(); root.scrollTo(0, 0); } return; }
    var o = null, card = was === 'front' && now === 'opened' && origin();
    if (was === 'front') { scroll = root.scrollY; if (card) o = H.middle(card); }
    draw(); root.scrollTo(0, now === 'front' ? scroll : 0); if (now === 'opened') showRow();
    card = was === 'opened' && now === 'front' && origin(); if (card) o = H.middle(card);
    H.grow($(now), o);
    var f = now === 'opened' ? $('view') : card && (card.matches('a') ? card : card.querySelector('a')); if (f) f.focus({ preventScroll: true });
  }
  root.addEventListener('hashchange', route);

  // ---------- the front page ----------
  function front() {
    var x = lives[0], r0 = results[0], r = r0 && r0.result, tr = x ? trackName(x.track) : r ? trackName(r.track) : '', c = r && !x ? clsOf(r) : cls, h;
    if (x) {
      var s = x.sum || {}, also = lives.slice(1).map(function (o) { return '<a class="btn grey" ' + link('live', o.user) + '>Watch ' + esc(first(o.name)) + '</a>'; }).join('');
      h = '<section class="hm-box hm-hero kind live"><div><p class="hm-lead"><span class="lp-live">Live</span><b>' + esc(x.name) + '</b> is driving at <b>' + esc(trackName(x.track)) + '</b>, ' + esc(sesName(x.session)) + '</p><div class="hm-time">' + (s.classPos > 0 ? 'P' + s.classPos + '<small> in class</small>' : 'On track') + '</div><div class="view-hero">' +
        facts([s.lap > 0 && ['Lap', s.lap], s.timeLeft >= 0 && ['Time left', F.clock(s.timeLeft)], s.overall > 0 && ['Overall', 'P' + s.overall]]) + '</div><div class="hm-acts"><a class="btn lime" ' + link('live', x.user) + '>Watch ' + esc(first(x.name)) + '</a>' + also + '</div></div><div class="hm-map" data-map="' + esc(x.track) + '"></div></section>';
    } else if (r) {
      var ds = r.drivers || [], q = ds.filter(function (d) { return d.best > 0; }).sort(function (a, b) { return a.best - b.best; })[0], n = ds.map(function (d) { return first(d.name); });
      h = '<section class="hm-box hm-hero kind" data-type="Race"><div><p class="hm-lead"><span class="hm-kind">Race</span><b>' + esc(tr) + '</b>, ' + esc(lenText(r)) + ', ' + esc(F.day(r.date)) + '</p><div class="hm-time">' + place(r) + (r.classCars ? '<small> of ' + r.classCars + '</small>' : '') + '</div><p class="hm-say">' +
        esc((n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || 'The team') + ' drove ' + count(r.laps, 'lap') + '.' + (q ? ' Fastest lap: ' + first(q.name) + ', ' + F.lap(q.best) + '.' : '')) + '</p><div class="hm-acts"><a class="btn lime" ' + link('race', r0.id) + '>Open the race</a></div></div><div class="hm-map" data-map="' + esc(r.track) + '"></div></section>';
    } else h = P.start.hero('No team race yet', 'Drive a special event with your team-mates. The race comes here by itself, with every stint and lap.', isManager() ? '<a class="btn lime" href="#manage">Invite a driver</a>' : '');
    if (put('hero', h)) { drawMaps('hero'); P.start.drawTeam($('hero')); }
    // the race pace on that track, who is fastest on the others, the members
    var here = tr ? paced(tr, c) : [], others = trackList(c, '').filter(function (g) { return g.name !== tr; }).slice(0, 3), mates = members.filter(function (m) { return !m.me; }).sort(function (a, b) { return !!liveOf(b.id) - !!liveOf(a.id); }).slice(0, 3);
    put('boxes', '<div class="tm-boxes"><section class="hm-box"><div class="tm-h"><h2>Race pace' + (tr ? ' at ' + esc(tr) : '') + '</h2></div>' + (here.slice(0, 3).map(function (d) {
        return '<a class="tm-row" ' + link('driver', d.user) + '>' + av(d.name, colorOf(d.user)) + '<span class="f"><b>' + esc(d.name) + you(d) + '</b><small>' + esc(d.paceCar) + '</small></span><span><b>' + lap(d.pace) + '</b><small>' + (d === here[0] ? 'fastest' : gap(d.pace - here[0].pace)) + '</small></span></a>';
      }).join('') || '<p>Nobody has shared a race pace here yet.</p>') + '</section>' +
      '<section class="hm-box"><div class="tm-h"><h2>Who is fastest where</h2>' + (others.length ? '<a class="btn grey go" href="#track">All tracks</a>' : '') + '</div>' + (others.map(function (g) {
        return '<a class="tm-row" ' + link('track', g.name) + '><span class="f"><b>' + esc(g.name) + '</b><small>' + mineText(g) + '</small></span><span><b>' + (g.top ? esc(first(g.top.name)) : '--') + '</b><small>' + (g.top ? lap(g.top.pace) : 'no race pace') + '</small></span></a>';
      }).join('') || '<p>Every track you drive in a race shows here who of you is the fastest.</p>') + '</section>' +
      '<section class="hm-box"><div class="tm-h"><h2>Members</h2><a class="btn grey go" href="#driver">All ' + members.length + '</a></div>' + (mates.map(function (m) {
        var n = racesOf(m).length; return '<a class="tm-row" ' + (liveOf(m.id) ? link('live', m.id) : link('driver', m.id)) + '>' + av(m.name, colorOf(m.id)) + '<span class="f"><b>' + esc(m.name) + '</b><small>' + esc(roleWords(m.roles)) + '</small></span><span><small>' + (liveOf(m.id) ? '<span class="good">driving now</span>' : n ? count(n, 'team race') : 'since ' + esc(F.day(m.joined))) + '</small></span></a>';
      }).join('') || '<p>Only you so far. Send your team-mates the join link.</p>') + '</section></div>');
    var more = results.slice(x ? 0 : 1);
    if (put('cards', more.length ? '<div class="hm-cards">' + more.slice(0, 4).map(function (y) {
      var q = y.result; return '<a class="hm-box hm-ses kind" data-type="Race" ' + link('race', y.id) + '><b>' + esc(trackName(q.track)) + '</b><small>' + esc(lenText(q) + ', ' + q.car) + '</small><div class="hm-map" data-map="' + esc(q.track) + '"></div><div class="hm-foot"><span>' + place(q) + (q.classCars ? ' <small>of ' + q.classCars + '</small>' : '') + '</span><em>' + esc(F.day(q.date)) + '</em></div></a>';
    }).join('') + '</div>' + (more.length > 4 ? '<a class="btn grey hm-all" href="#race">All races</a>' : '') : '')) drawMaps('cards');
  }

  // ---------- race pace (one class at a time, one row per track, a driver's cars folded in: owner rule) ----------
  // the class with the most laps first, until another one is chosen
  function classes() {
    var n = {}; pace.forEach(function (p) { var c = clsOf(p); n[c] = (n[c] || 0) + (p.laps || 0); });
    var l = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }); if (l.indexOf(cls) < 0) { cls = l[0] || ''; pCar = ''; } return l;
  }
  // one row per driver: race pace = the average over their cars (by clean laps), best lap = their best in any car; which car had the best race pace, the fastest lap, the steadiest laps
  function perDriver(rows) {
    var by = {};
    rows.forEach(function (p) { (by[p.user] = by[p.user] || []).push(p); });
    return Object.keys(by).map(function (u) {
      var rs = by[u], wp = rs.filter(function (p) { return p.pace > 0 && p.clean > 0; }), n = wp.reduce(function (t, p) { return t + p.clean; }, 0);
      var bl = rs.filter(function (p) { return p.best > 0; }).sort(function (a, b) { return a.best - b.best; })[0], bp = wp.slice().sort(function (a, b) { return a.pace - b.pace; })[0];
      var cs = wp.filter(function (p) { return p.sd > 0 && p.clean >= 5; }).sort(function (a, b) { return a.sd - b.sd; })[0];
      var opt = rs.filter(function (p) { return p.optimal > 0; }).sort(function (a, b) { return a.optimal - b.optimal; })[0];
      return { user: +u, name: rs[0].name, me: rs[0].me, cars: rs.length, pace: n ? wp.reduce(function (t, p) { return t + p.pace * p.clean; }, 0) / n : 0,
        best: bl ? bl.best : 0, bestCar: bl ? bl.car : '', paceCar: bp ? bp.car : '', pacePace: bp ? bp.pace : 0, consCar: cs ? cs.car : '', consSd: cs ? cs.sd : 0,
        optimal: opt ? opt.optimal : 0, clean: rs.reduce(function (t, p) { return t + (p.clean || 0); }, 0), laps: rs.reduce(function (t, p) { return t + (p.laps || 0); }, 0),
        last: Math.max.apply(null, rs.map(function (p) { return p.last; })) };
    }).sort(function (a, b) { return (a.pace > 0 ? a.pace : 1e9) - (b.pace > 0 ? b.pace : 1e9) || (a.best || 1e9) - (b.best || 1e9); });
  }
  function drivers(track, c, car) { return perDriver(pace.filter(function (p) { return trackName(p.track) === track && clsOf(p) === c && (!car || p.car === car); })); }
  function paced(track, c, car) { return drivers(track, c, car).filter(function (d) { return d.pace > 0; }); }
  function trackList(c, car) {
    var by = {}; pace.forEach(function (p) { if (clsOf(p) !== c || (car && p.car !== car)) return; var k = trackName(p.track); by[k] = by[k] || { name: k, raw: p.track, last: 0 }; by[k].last = Math.max(by[k].last, p.last); });
    return Object.keys(by).map(function (k) { var g = by[k], w = paced(k, c, car); g.top = w[0]; g.mine = w.filter(function (d) { return d.me; })[0]; return g; }).sort(function (a, b) { return b.last - a.last; });
  }
  function mineText(g) { return !g.mine ? 'not raced by you' : g.mine === g.top ? 'you are the fastest' : 'you ' + gap(g.mine.pace - g.top.pace); }

  // ---------- opened: the list ----------
  function liveOf(id) { return lives.filter(function (x) { return x.user === id; })[0]; }
  function memberAt() { return members.filter(function (m) { return String(m.id) === at.v; })[0] || members.filter(function (m) { return m.me; })[0] || members[0]; }
  function raceAt() { return results.filter(function (x) { return String(x.id) === at.v; })[0] || results[0]; }
  function trackAt() { var l = trackList(cls, pCar); return l.filter(function (g) { return g.name === at.v; })[0] || (at.v ? { name: at.v, raw: '' } : l[0]); }
  function options(id, l, on) { put(id, l.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === on ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('')); $(id).value = on; }
  function row(k, v, on, style, name, small, right) { return '<a class="side-row' + (on ? ' on" aria-current="true' : '') + '" ' + style + ' ' + link(k, v) + '><span><b>' + name + '</b><small>' + small + '</small></span><span>' + right + '</span></a>'; }
  function list() {
    var t = at.k === 'live' ? 'race' : at.k, h = '';
    [].forEach.call($('tabs').children, function (b) { var on = b.getAttribute('data-v') === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); H.glide($('tabs'));
    show('trackPick', t === 'track');
    if (lives.length) h += '<div class="side-day">Driving now</div>' + lives.map(function (x) {
      var s = x.sum || {}; return row('live', x.user, at.k === 'live' && String(x.user) === at.v, 'data-type="live"', esc(x.name), esc(trackName(x.track) + ', ' + sesName(x.session)), '<b class="p">' + (s.classPos > 0 ? 'P' + s.classPos : '') + '</b>');
    }).join('');
    if (t === 'race') {
      var r0 = at.k === 'race' && raceAt();
      h += '<div class="side-day">Team races</div>' + (results.map(function (x) {
        var r = x.result; return row('race', x.id, x === r0, 'data-type="Race"', esc(trackName(r.track)), esc([F.day(r.date), lenText(r)].concat((r.drivers || []).map(function (d) { return first(d.name); })).join(', ')), '<b class="p">' + place(r) + '</b>');
      }).join('') || '<div class="empty">No team races yet.</div>');
    } else if (t === 'driver') {
      var m0 = memberAt();
      h += '<div class="side-day">Members</div>' + members.map(function (m, i) { var n = racesOf(m).length; return row('driver', m.id, m === m0, 'data-type="driver" style="--kind:' + colorAt(i) + '"', esc(m.name) + you(m), esc(roleWords(m.roles)), n ? count(n, 'race') : ''); }).join('');
    } else {
      var l = trackList(cls, pCar), g0 = trackAt(), q = find.toLowerCase(), cars = {};
      pace.forEach(function (p) { if (clsOf(p) === cls) cars[p.car] = 1; });
      options('selCls', classes().map(function (c) { return [c, clsLabel(c)]; }), cls); options('selCar', [['', 'All cars']].concat(Object.keys(cars).sort().map(function (c) { return [c, c]; })), pCar);
      h += '<div class="side-day">Race pace</div>' + (l.filter(function (g) { return !q || (g.name + ' ' + g.raw).toLowerCase().indexOf(q) >= 0; }).map(function (g) {
        return row('track', g.name, g0 && g.name === g0.name, '', esc(g.name), mineText(g), g.top ? esc(first(g.top.name)) + '<small>' + lap(g.top.pace) + '</small>' : '');
      }).join('') || '<div class="empty">' + (l.length ? 'No track matches.' : 'No race pace shared yet. Everyone shares theirs by opening the app.') + '</div>');
    }
    put('list', h);
  }
  function showRow() { var box = $('list'), r = box.querySelector('.on'); if (r && (r.offsetTop < box.scrollTop || r.offsetTop + r.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = r.offsetTop - box.clientHeight / 3; }
  $('tabs').onclick = function (e) { var b = e.target.closest('button'); if (b) location.hash = b.getAttribute('data-v'); };
  $('selCls').onchange = function () { cls = this.value; pCar = ''; draw(); };
  $('selCar').onchange = function () { pCar = this.value; draw(); };
  $('find').oninput = function () { find = this.value.trim(); list(); };
  root.addEventListener('resize', function () { if (pane() === 'opened') H.glide($('tabs')); });

  // ---------- opened: the chosen one ----------
  function view() {
    if (at.k === 'live') { liveView(); return; }
    var h = at.k === 'race' ? raceView() : at.k === 'driver' ? driverView() : trackView();
    if (put('view', h)) {
      drawMaps('view'); var b = $('removeRace'), x = at.k === 'race' && raceAt(), id = x && x.id;
      if (b) H.hold(b, 'Remove this race?', 'Remove', function () { api('deleteResult', { team: team.id, id: id }).then(function () { location.hash = 'race'; loadTeam(); loadSuggest(); }, fail); });
    }
  }
  function fold(k, title, body) { return '<details data-fold="' + k + '"' + (open[k] ? ' open' : '') + '><summary>' + title + '</summary>' + body + '</details>'; }
  $('view').addEventListener('toggle', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-fold'); if (k) open[k] = e.target.open; }, true);
  $('view').onclick = function (e) {
    var b = e.target.closest('[data-stint]'), r = e.target.closest('tr[data-go]'), s = e.target.closest('tr[data-laps]');
    if (b) { var i = +b.getAttribute('data-stint'); stint = stint === i ? -1 : i; view(); var n = $('view').querySelector('[data-stint="' + i + '"]'); if (n) n.focus({ preventScroll: true }); }
    else if (r) location.hash = r.getAttribute('data-go');
    else if (s) { var k = 'laps' + s.getAttribute('data-laps'); open[k] = !open[k]; view(); }
  };

  // the stints as one line of blocks (as on Strategy) and the laps of the clicked one as bars
  function blocks(sts, col, now) {
    return '<div class="sp-line' + (sts.length > 10 ? ' many' : '') + '">' + sts.map(function (s, i) {
      var n = now && i === sts.length - 1, t = s.lapList[0].et;
      return '<button type="button" class="sp-blk' + (n ? ' now' : '') + (i === stint ? ' sel' : '') + '" data-stint="' + i + '" aria-pressed="' + (i === stint) + '" style="flex-grow:' + s.laps + ';--c:' + (n ? now.col : col(s)) + (n ? ';--p:' + now.p + '%' : '') + '"><b>' + (n ? esc(now.name) + ', now' : now ? 'Stint ' + s.n : esc(first(s.driver))) + '</b>' + (t >= 0 && !n ? '<em>' + F.hm(t) + '</em>' : '') +
        '<span class="v"><span><b>' + s.laps + '</b>' + (s.laps === 1 ? 'lap' : 'laps') + '</span></span><span class="w"><b>' + (sts.length > 14 ? s.laps + '</b><small>' + (s.laps === 1 ? 'lap' : 'laps') : lap(s.avg) + '</b><small>average') + '</small></span></button>';
    }).join('') + '</div>' + lapBars(sts[stint]);
  }
  function whyDark(s, l) { return l.pit ? 'lap into the pits' : s.n > 1 && l === s.lapList[0] ? 'lap out of the pits' : l.n === 1 ? 'the start' : l.t && s.avg && l.t > s.avg * 1.07 ? 'slow' : ''; }
  function lapBars(s) {
    if (!s) return '<p class="view-note">Click a stint to see its laps.</p>';
    var l = s.best ? PM.bars(s.lapList, s.best) : [], every = Math.ceil(l.length / 40);
    return '<h3>' + (s.driver ? esc(first(s.driver)) + ', s' : 'S') + 'tint ' + s.n + '<small>' + (l.length ? 'shorter is faster, dark laps do not count' : 'no timed laps') + '</small></h3>' + (l.length ? '<div class="sp-bars">' + l.map(function (b, i) {
      var w = whyDark(s, b.lap); return '<div class="' + (w ? 'x' : b.lap.t === s.best ? 'b' : '') + '" style="height:' + Math.round(14 + b.h * 86) + '%" title="Lap ' + b.lap.n + ': ' + F.lap(b.lap.t) + (w ? ', ' + w : '') + '">' + (i % every ? '' : '<i>' + b.lap.n + '</i>') + '</div>';
    }).join('') + '</div>' : '');
  }

  // a race: its summary is there at once, its laps come from the server (kept while the page is open)
  function raceView() {
    var x = raceAt(); if (!x) return head('<b>Team races</b>', 'None yet', []) + '<p class="view-note">A special event you drive for this team shows here by itself.</p>';
    var r = x.result, c = races[x.id], names = (r.drivers || []).map(function (d) { return d.name; }), col = function (n) { return colorName(n, names); };
    if (!c) { c = races[x.id] = { wait: true }; loadRace(x.id); }
    var rv = c.rv, stops = rv ? rv.stints.filter(function (s) { return s.pitted; }).length : 0;
    var h = (isManager() ? '<details class="sp-menu tm-more"><summary class="btn">More</summary><div class="sp-pop"><button type="button" class="hold" id="removeRace"><span>Remove from the team</span></button></div></details>' : '') +
      head('<b>' + esc(trackName(r.track)) + '</b> in the ' + esc(r.car) + ', ' + esc(lenText(r)) + ' race on ' + esc(F.day(r.date)), place(r) + (r.classCars ? ' of ' + r.classCars : ''),
        [['Laps', r.laps], r.best > 0 && ['Best lap', F.lap(r.best)], rv && ['Stops', stops + (rv.pitLoss ? ', ' + Math.round(rv.pitLoss) + ' s each' : '')], r.pos > 0 && ['Overall', 'P' + r.pos], r.finish && r.finish !== 'Finished' && ['Finish', esc(r.finish), 'loss']]);
    if (c.error) return h + '<p class="view-note loss">The laps could not be loaded: ' + esc(c.error) + '</p>';
    if (c.wait) return h + '<p class="view-note">Loading the laps...</p>';
    if (!rv) return h + '<h3>Drivers</h3>' + drvTable((r.drivers || []).map(function (d) { return { name: d.name, laps: d.laps, avg: d.avg, best: d.best }; }), col) + '<p class="view-note">This race was sent without its laps (an older app version), so its stints are not known.</p>';
    return h + '<h3>The race, stint by stint</h3>' + blocks(rv.stints, function (s) { return col(s.driver); }) +
      '<div class="tm-two"><div><h3>Drivers</h3>' + drvTable(rv.drivers, col) + '</div><div><h3>What stands out</h3>' + (rv.findings.map(function (f) { return '<p class="tm-find"><b>' + esc(f.title) + '.</b> ' + esc(f.text) + '</p>'; }).join('') || '<p>Nothing to point out.</p>') + '</div></div>' +
      fold('stints', 'All stints as a table', '<p class="view-note">Average = clean laps only. Stop = the lap in and the lap out against two normal laps. Click a stint for its laps.</p><div class="sp-scroll">' + stintTable(rv) + '</div>') + whatIf(rv);
  }
  function loadRace(id) {
    api('result', { team: team.id, id: id }).then(function (x) {
      var r = x.result || {}, names = (r.drivers || []).map(function (d) { return d.name; });
      // the laps as review-math reads them: [n, time, pit, tyre %, driver, VE used, VE left, wheels, race clock]
      var laps = (x.lapRows || []).map(function (l) {
        var v = function (k) { return l[k] >= 0 ? l[k] : null; };
        return [l[0], v(1), l[2] ? 1 : 0, v(6), l[3] >= 0 ? names[l[3]] || '' : '', v(4), v(5), l.length >= 12 ? [l[8], l[9], l[10], l[11]] : null, v(7)];
      });
      races[id] = { rv: laps.length ? RM.review({ track: r.track, time: r.date, laps: laps, car: { team: r.teamName, vehicle: r.entry, carType: r.car, cls: r.cls, pos: r.pos, classPos: r.classPos, finishTime: r.finishTime || 0, best: r.best, finish: r.finish } },
        { length: r.lengthKind === 'time' && r.length > 0 ? { kind: 'time', time: r.length } : null }) : null };
    }).catch(function (e) { races[id] = { error: e.message }; }).then(function () { if (at.k === 'race') view(); if (races[id] && races[id].error) delete races[id]; });   // the next visit tries again
  }
  function drvTable(l, col) {
    var ve = l.some(function (d) { return d.vePerLap; }), best = Math.min.apply(null, l.map(function (d) { return d.best || 1e9; }));
    return '<div class="sp-scroll"><table class="tbl"><thead><tr><th>Driver</th>' + (l[0] && l[0].stints ? '<th class="num">Stints</th>' : '') + '<th class="num">Laps</th><th class="num">Average</th><th class="num">Fastest</th>' + (ve ? '<th class="num">VE a lap</th>' : '') + '</tr></thead><tbody>' + l.map(function (d) {
      return '<tr><td><i class="sw2" style="--c:' + col(d.name) + '"></i>' + esc(d.name || '?') + '</td>' + (d.stints ? '<td class="num">' + d.stints + '</td>' : '') + '<td class="num">' + d.laps + '</td><td class="num">' + lap(d.avg) + '</td><td class="num' + (d.best === best ? ' best' : '') + '">' + lap(d.best) + '</td>' + (ve ? '<td class="num">' + (d.vePerLap ? F.pct(d.vePerLap, 2) : '--') + '</td>' : '') + '</tr>';
    }).join('') + '</tbody></table></div>';
  }
  function stintTable(rv) {
    return '<table class="tbl"><thead><tr><th class="num">#</th><th>Driver</th><th class="num">Laps</th><th class="num">Average</th><th class="num">Fastest</th><th class="num">VE a lap</th><th class="num">VE left</th><th>Stop after</th></tr></thead><tbody>' + rv.stints.map(function (s, i) {
      var nx = rv.stints[i + 1], stop = !s.pitted ? 'finish' : (s.stopLoss > 0 ? Math.round(s.stopLoss) + ' s' : 'stop') + (!nx ? '' : (nx.tyres ? ', ' + RM.tyreWord(nx.tyres) + (nx.tyresLikely ? ' (likely)' : '') : nx.tyres === '' ? ', no tyres' : '') + (nx.driver && nx.driver !== s.driver ? ', swap to ' + esc(nx.driver) : ''));
      return '<tr class="click" data-laps="' + i + '"><td class="num">' + s.n + '</td><td>' + esc(s.driver || '?') + '</td><td class="num">' + s.laps + '<span class="two">' + s.from + '-' + s.to + '</span></td><td class="num">' + lap(s.avg) + '<span class="two">' + s.clean + ' clean</span></td><td class="num best">' + lap(s.best) + '</td>' +
        '<td class="num">' + (s.ve ? F.pct(s.ve, 2) : '--') + '</td><td class="num">' + (s.veLeft !== null && s.veLeft >= 0 ? F.pct(s.veLeft, 1) : '--') + '</td><td>' + stop + '</td></tr>' + (open['laps' + i] ? lapsRow(s) : '');
    }).join('') + '</tbody></table>';
  }
  // the laps of one stint, under its row
  function lapsRow(s) {
    return '<tr class="tm-laps"><td colspan="8"><table class="tbl"><thead><tr><th class="num">Lap</th><th class="num">Time</th><th class="num">Against the average</th><th class="num">VE used</th><th class="num">VE left</th><th class="num">Tyres left</th><th></th></tr></thead><tbody>' + s.lapList.map(function (l) {
      var note = whyDark(s, l) || (l.t ? '' : 'not timed'), d = l.t && s.avg && !note ? l.t - s.avg : null, w = l.wheels;
      return '<tr><td class="num">' + l.n + '</td><td class="num' + (l.t && l.t === s.best ? ' best' : '') + '">' + lap(l.t) + '</td><td class="num ' + (d === null ? '' : d <= 0 ? 'good' : 'loss') + '">' + (d === null ? '' : gap(d)) + '</td><td class="num">' + (l.veUsed ? F.pct(l.veUsed, 2) : '--') + '</td><td class="num">' + (l.veLeft !== null && l.veLeft >= 0 ? F.pct(l.veLeft, 1) : '--') + '</td>' +
        '<td class="num">' + (w ? Math.round((w[0] + w[1] + w[2] + w[3]) * 25) + '%' : '') + '</td><td>' + note + '</td></tr>';
    }).join('') + '</tbody></table></td></tr>';
  }
  function whatIf(rv) {
    var w = rv.whatIf; if (!w || !w.options.length) return '';
    return fold('whatif', 'What if we stopped less, or more?', '<p class="view-note">' + 'The race again with its own numbers: ' + F.lap(w.pace) + ' a lap, ' + F.pct(w.rate, 2) + ' VE a lap without lifting, ' + Math.round(rv.pitLoss) + ' s a stop. ' +
      (w.costKnown ? 'Lifting costs ' + (rv.cost.cost * 0.1).toFixed(2) + ' s a lap per 0.1% (from this race).' : 'What lifting costs is not known from this race, so the lap times stay the same.') + '</p><div class="sp-scroll"><table class="tbl"><thead><tr><th class="num">Laps a stint</th><th class="num">VE a lap</th><th class="num">Lifting</th><th class="num">Lap time</th><th class="num">Stops</th><th class="num">Laps</th><th class="num">Finish</th><th></th></tr></thead><tbody>' +
      w.options.map(function (o) {
        return '<tr' + (o === w.best ? ' class="mine"' : '') + '><td class="num">' + o.laps + '</td><td class="num">' + F.pct(o.perLap, 2) + '</td><td class="num">' + (o.save > 0 ? F.pct(o.save, 2) : 'none') + '</td><td class="num">' + F.lap(o.lap) + '</td><td class="num">' + o.stops + '</td><td class="num">' + o.raceLaps + '</td><td class="num">' + F.clock(o.end) + '</td><td>' + [o === w.best && 'best', o.laps === w.did && 'you did this'].filter(Boolean).join(', ') + '</td></tr>';
      }).join('') + '</tbody></table></div>');
  }

  // a member: where they are the fastest, their race pace per track, their team races
  function driverView() {
    var m = memberAt(); if (!m) return '';
    var rows = pace.filter(function (p) { return p.user === m.id; }), n = {}, seen = {}, top = 0, mine = racesOf(m);
    rows.forEach(function (p) {
      var c = clsOf(p), k = trackName(p.track) + '|' + c; n[c] = (n[c] || 0) + (p.laps || 0); if (seen[k]) return; seen[k] = 1;
      var l = paced(trackName(p.track), c); if (l.length > 1 && l[0].user === m.id) top++;
    });
    var cl = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }), c = n[cls] ? cls : cl[0] || '', steady = rows.filter(function (p) { return p.sd > 0 && p.clean >= 5; }).sort(function (a, b) { return a.sd - b.sd; })[0];
    var tr = trackList(c, '').map(function (g) { var l = drivers(g.name, c), d = l.filter(function (x) { return x.user === m.id; })[0]; return d && { g: g, d: d, me: g.mine }; }).filter(Boolean).sort(function (a, b) { return b.d.last - a.d.last; });
    var laps = mine.reduce(function (t, x) { return t + (lapsOf(m, x).laps || 0); }, 0);
    return (cl.length > 1 ? '<select class="sel tm-more" id="drvCls" aria-label="Class">' + cl.map(function (x) { return '<option value="' + esc(x) + '"' + (x === c ? ' selected' : '') + '>' + esc(clsLabel(x)) + '</option>'; }).join('') + '</select>' : '') +
      head('<b>' + esc(m.name) + '</b>, ' + esc(roleWords(m.roles).toLowerCase()) + (m.joined ? ', in the team since ' + esc(F.day(m.joined)) : ''), top ? 'Fastest on ' + count(top, 'track') : mine.length ? count(mine.length, 'team race') : esc(roleWords(m.roles.filter(function (x) { return x !== 'manager'; }))),
        [top && mine.length && ['Team races', mine.length], laps && ['Laps in them', laps], steady && ['Steadiest car', esc(steady.car)], steady && ['Spread', '± ' + steady.sd.toFixed(2) + ' s']]) +
      '<div class="tm-two"><div><h3>Race pace per track' + (c ? '<small>' + esc(clsLabel(c)) + '</small>' : '') + '</h3>' + (tr.length ? '<div class="sp-scroll"><table class="tbl"><thead><tr><th>Track</th><th class="num">Race pace</th><th class="num">In the team</th>' + (m.me ? '' : '<th class="num">Against you</th>') + '<th class="num">Best lap</th><th class="num">Last driven</th></tr></thead><tbody>' + tr.map(function (x) {
        var d = x.d.pace > 0 && x.me ? x.d.pace - x.me.pace : null;
        return '<tr class="click" data-go="track=' + esc(encodeURIComponent(x.g.name)) + '"><td><b>' + esc(x.g.name) + '</b><span class="two">' + esc(x.d.paceCar || x.d.bestCar) + (x.d.cars > 1 ? ', ' + x.d.cars + ' cars' : '') + '</span></td><td class="num">' + lap(x.d.pace) + '</td><td class="num">' + (!(x.d.pace > 0) ? '--' : x.g.top.user === m.id ? '<span class="good">fastest</span>' : gap(x.d.pace - x.g.top.pace)) + '</td>' +
          (m.me ? '' : '<td class="num">' + (d === null ? '--' : Math.abs(d).toFixed(3) + (d < 0 ? ' faster' : ' slower')) + '</td>') + '<td class="num">' + lap(x.d.best) + '</td><td class="num">' + esc(F.day(x.d.last)) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p>No race pace shared with the team yet.</p>') + '</div><div><h3>Team races</h3>' + (mine.map(function (x) {
        var r = x.result, d = lapsOf(m, x); return '<a class="tm-row" ' + link('race', x.id) + '><span class="f"><b>' + esc(trackName(r.track)) + ', ' + place(r) + '</b><small>' + esc(F.day(r.date) + ', ' + lenText(r)) + '</small></span><span><b>' + count(d.laps, 'lap') + '</b><small>' + (d.avg ? F.lap(d.avg) + ' average' : '') + '</small></span></a>';
      }).join('') || '<p>No team race yet.</p>') + '</div></div>';
  }
  $('view').addEventListener('change', function (e) { if (e.target.id === 'drvCls') { cls = e.target.value; pCar = ''; draw(); } });

  // a track: who is the fastest of you, the gaps as bars, everyone's numbers
  function trackView() {
    var g = trackAt(); if (!g) return head('<b>Race pace</b>', 'Nothing yet', []) + '<p class="view-note">Every member shares their race pace by opening the app. Your own switch is under ' + (isManager() ? 'Manage team' : 'Team settings') + '.</p>';
    var ds = drivers(g.name, cls, pCar), wp = ds.filter(function (d) { return d.pace > 0; }), top = wp[0], mine = wp.filter(function (d) { return d.me; })[0], max = wp.length ? wp[wp.length - 1].pace - top.pace : 0;
    var q = ds.filter(function (d) { return d.best > 0; }).sort(function (a, b) { return a.best - b.best; })[0], many = ds.some(function (d) { return d.cars > 1; });
    return head('<b>' + esc(g.name) + '</b>, ' + esc(clsLabel(cls)) + (pCar ? ', ' + esc(pCar) : '') + ' race pace', !top ? 'No race pace yet' : top.me ? 'You are the fastest' : esc(first(top.name)) + ' is the fastest',
        [mine && mine !== top && ['You', gap(mine.pace - top.pace) + ' s a lap'], wp.length > 1 && ['Team average', lap(wp.reduce(function (t, d) { return t + d.pace; }, 0) / wp.length)], q && ['Best single lap', lap(q.best) + ' <small>' + esc(first(q.name)) + '</small>']]) +
      '<div class="tm-two"><div><h3>Seconds behind the fastest, per lap</h3>' + (wp.map(function (d) {
        return '<div class="tm-bar"><b>' + esc(d.name) + you(d) + '</b><span><i style="width:' + (max ? Math.max(1, (d.pace - top.pace) / max * 100) : 1).toFixed(1) + '%;--c:' + colorOf(d.user) + '"></i></span><b>' + lap(d.pace) + '</b><em>' + (d === top ? 'fastest' : gap(d.pace - top.pace)) + '</em></div>';
      }).join('') || '<p>Nobody has 3 clean race laps here in this class.</p>') + '</div><div class="tm-map"><div class="hm-map" data-map="' + esc(g.raw) + '"></div></div></div>' +
      (ds.length ? '<h3>More about the drivers here</h3><div class="sp-scroll"><table class="tbl"><thead><tr><th>Driver</th><th class="num">Best lap</th><th class="num">Optimal</th><th class="num">Clean laps</th>' + (many ? '<th>Best race pace</th><th>Fastest lap</th><th>Steadiest</th>' : '<th>Car</th><th class="num">Spread</th>') + '<th class="num">Last driven</th></tr></thead><tbody>' + ds.map(function (d) {
        return '<tr class="click" data-go="driver=' + d.user + '"><td><i class="sw2" style="--c:' + colorOf(d.user) + '"></i>' + esc(d.name) + you(d) + '</td><td class="num' + (d === q ? ' best' : '') + '">' + lap(d.best) + '</td><td class="num">' + lap(d.optimal) + '</td><td class="num">' + d.clean + ' of ' + d.laps + '</td>' +
          (many ? '<td>' + esc(d.paceCar || '--') + (d.cars > 1 && d.pacePace ? '<span class="two">' + lap(d.pacePace) + '</span>' : '') + '</td><td>' + esc(d.bestCar || '--') + '</td><td>' + esc(d.consCar || '--') + (d.consSd ? '<span class="two">± ' + d.consSd.toFixed(2) + ' s</span>' : '') + '</td>' : '<td>' + esc(d.paceCar || d.bestCar) + '</td><td class="num">' + (d.consSd ? '± ' + d.consSd.toFixed(2) + ' s' : '--') + '</td>') + '<td class="num">' + esc(F.day(d.last)) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '') +
      fold('note', 'How these numbers are made', '<p class="view-note">Race pace = the average of the clean laps in race sessions (dry, no pit laps, nothing over 5% slower than that session\'s median), from 3 clean laps. With several cars: the average over them. Spread = how much the clean laps differ, smaller is steadier. Best single lap = from any session.</p>');
  }

  // ---------- a team-mate driving now (live v2): the list = summaries every 30 s; the opened one is asked every 2 s, which switches their app from a 30 s summary to
  // the full numbers every 2 s (so the car, energy and laps can take up to 30 s to appear) ----------
  var watched = null, gone = false, watching = '', watchTimer = null;
  function setLives(l) { lives = (l || []).filter(function (x) { return !x.me; }); }
  function liveLoad() {
    if (!team || !ready) return;
    api('live').then(function (l) { setLives(l); if (!ready) return; if (pane() === 'front') front(); else if (pane() === 'opened') { list(); if (at.k === 'live') liveView(); } }, function () {});
  }
  function watch() {
    var id = at.k === 'live' ? at.v : ''; if (id === watching) return;
    watching = id; watched = null; gone = false; clearInterval(watchTimer); if (id) { ask(); watchTimer = setInterval(ask, 2000); }
  }
  function ask() {
    if (document.hidden) return; var id = watching;
    api('liveOne', { user: +id }).then(function (w) { if (watching === id) { watched = w; gone = false; liveView(); } }, function () { if (watching === id) { gone = true; liveView(); } });
  }
  function liveView() {
    if (!$('lvHead')) { ['lvHead', 'lvLaps', 'lvCar'].forEach(function (k) { delete drawn[k]; }); }
    if (put('view', '<span class="tm-more" id="lvAge"></span><div id="lvHead"></div><div id="lvLaps"></div><div id="lvCar"></div>')) ['lvHead', 'lvLaps', 'lvCar'].forEach(function (k) { delete drawn[k]; });
    var x = watched || lives.filter(function (l) { return String(l.user) === at.v; })[0], m = members.filter(function (q) { return String(q.id) === at.v; })[0];
    if (!x) { $('lvAge').textContent = ''; put('lvHead', head('<b>' + esc(m ? m.name : 'Your team-mate') + '</b>', gone ? 'Not driving now' : 'Looking...', [])); return; }
    var s = x.sum || {}, full = !!x.car, c = x.car || { model: s.model, inPits: s.inPits }, t = x.top || { lap: s.lap, classPos: s.classPos, overall: s.overall, timeLeft: s.timeLeft }, ve = c.ve || {}, fu = c.fuel || {}, name = c.driver || x.name;
    $('lvAge').textContent = gone ? 'not live any more' : full ? 'updated ' + Math.max(0, Math.round((Date.now() - (x.fullAt || x.at)) / 1000)) + ' s ago' : 'car, energy and laps can take 30 s';
    put('lvHead', head((gone ? '' : '<span class="lp-live">Live</span>') + '<b>' + esc(name) + '</b> at <b>' + esc(trackName(x.track)) + '</b>, ' + esc([sesName(x.session), c.model || x.entry, c.inPits && 'in the pits'].filter(Boolean).join(', ')), t.classPos > 0 ? 'P' + t.classPos + ' in class' : 'On track',
      [t.lap > 0 && ['Lap', t.lap], t.timeLeft >= 0 ? ['Time left', F.clock(t.timeLeft)] : t.lapsLeft >= 0 && ['Laps left', Math.ceil(t.lapsLeft)], t.overall > 0 && ['Overall', 'P' + t.overall], t.last > 0 && ['Last lap', F.lap(t.last)], t.best > 0 && ['Best', F.lap(t.best)],
        ve.now >= 0 && full && ['Energy', F.pct(ve.now, 0) + (ve.laps > 0 ? ', ' + ve.laps.toFixed(1) + ' laps' : ''), F.veColor && F.veColor(ve.now, { none: '', low: 'loss', mid: 'warn', ok: '' })], fu.now > 0 && ['Fuel', fu.now.toFixed(1) + ' L' + (fu.avg > 0 ? ', ' + fu.avg.toFixed(2) + ' a lap' : '')]]));
    // the stints of this session from their app: who drove the earlier ones is not known
    var laps = (x.laps || []).map(function (l) { return [l[0], l[1] > 0 ? l[1] : null, l[2] ? 1 : 0, null, '', l[3] > 0 ? l[3] : null, l[4] >= 0 ? l[4] : null, null, -1]; }), sts = laps.length ? RM.stints({ laps: laps }) : [], end = sts[sts.length - 1], left = ve.laps > 0 ? ve.laps : 0;
    if (end) { if (stint === 0 && !open.liveStint) { stint = -1; open.liveStint = 1; } put('lvLaps', '<h3>The session so far</h3>' + blocks(sts, function () { return 'var(--faint)'; }, end.pitted ? { name: '', col: 'var(--faint)', p: 0, none: 1 } : { name: first(name), col: m ? colorOf(m.id) : 'var(--faint)', p: left ? Math.round(end.laps / (end.laps + left) * 100) : 100 })); }
    if (full && put('lvCar', '<h3>The car</h3>' + P.liveCar.html(c))) P.liveCar.paint($('lvCar'));
  }
  setInterval(liveLoad, 30000);

  // ---------- manage: join asks, members (a manager or not; driver and / or engineer; one owner who can hand the team over), the join link, sharing, logo, name ----------
  function manage() {
    var own = isManager(), me = members.filter(function (m) { return m.me; })[0], canHand = own && me && (!tinfo.owner || tinfo.owner === me.id), asks = own ? tinfo.asks || [] : [];
    show('asksBox', asks.length > 0); show('inviteBox', own); if (own) { $('joinMode').value = tinfo.join || 'ask'; show('linkOffBtn', !!tinfo.link); } $('shareChk').checked = !!st.sharePace;
    put('asks', asks.map(function (a, i) {
      return '<div class="tm-row">' + av(a.name, 'var(--faint)') + '<span class="f"><b>' + esc(a.name) + '</b><small>asked ' + esc(F.day(a.at)) + '</small></span><button type="button" class="btn ' + (i ? 'grey' : 'lime') + '" data-ask="' + a.id + '" data-ok="1">Accept</button><button type="button" class="btn grey" data-ask="' + a.id + '">Decline</button></div>';
    }).join(''));
    delete drawn.memRows;                                                                // a refused change: the menus show the server's answer again
    put('memRows', members.map(function (m, i) {
      var has = function (x) { return m.roles.indexOf(x) >= 0; }, role = (has('driver') ? 'driver' : '') + (has('driver') && has('engineer') ? ',' : '') + (has('engineer') ? 'engineer' : ''), menu = own && !m.me;
      return '<div class="tm-row">' + av(m.name, colorAt(i)) + '<span class="f"><b>' + esc(m.name) + you(m) + '</b><small>since ' + esc(F.day(m.joined)) + (tinfo.owner === m.id ? ', owner' : '') + '</small></span>' +
        (own || m.me ? select('role', m, [['driver', 'Driver'], ['engineer', 'Engineer'], ['driver,engineer', 'Driver and engineer'], ['', 'No role']], role) : '<span>' + esc(roleWords(m.roles.filter(function (x) { return x !== 'manager'; }))) + '</span>') +
        (own ? select('mgr', m, [['', 'Member'], ['1', 'Manager']], m.manager ? '1' : '') : m.manager ? '<span>Manager</span>' : '') +
        (menu ? '<details class="sp-menu"><summary class="btn grey">More</summary><div class="sp-pop">' + (canHand ? '<button type="button" data-owner="' + m.id + '">Make owner</button>' : '') + '<button type="button" class="tm-bad" data-remove="' + m.id + '">Remove from the team</button></div></details>' : own ? '<span class="tm-gap"></span>' : '') + '</div>';
    }).join(''));
  }
  function select(k, m, l, on) { return '<select class="sel" data-' + k + '="' + m.id + '" aria-label="' + (k === 'role' ? 'Role' : 'Manager or member') + ' of ' + esc(m.name) + '">' + l.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === on ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'; }
  $('memRows').onclick = function (e) {
    var o = e.target.closest('[data-owner]'), b = o || e.target.closest('[data-remove]'), tid = team.id; if (!b) return;
    var m = members.filter(function (x) { return x.id === +b.getAttribute(o ? 'data-owner' : 'data-remove'); })[0]; if (!m) return; b.closest('details').open = false;
    if (o) P.dialog.confirm('Make ' + m.name + ' the owner of ' + team.name + '? They become a manager too. You stay a manager until you step down.', { ok: 'Make owner' }).then(function (y) { if (y) api('owner', { team: tid, user: m.id }).then(function () { return loadTeam(); }).then(function () { info('Saved.'); }, fail); });
    else P.dialog.confirm('Remove ' + m.name + ' from ' + team.name + '? The races they drove with the team stay.', { ok: 'Remove', danger: true }).then(function (y) { if (y) api('remove', { team: tid, user: m.id }).then(loadTeam, fail); });
  };
  $('memRows').onchange = function (e) {
    var c = e.target, mgr = c.hasAttribute('data-mgr'), u = +c.getAttribute(mgr ? 'data-mgr' : 'data-role'); if (!u) return;
    api('member', mgr ? { team: team.id, user: u, manager: !!c.value } : { team: team.id, user: u, label: c.value })          // "" = no role
      .then(load).then(function () { info('Saved.'); }, function (er) { loadTeam().then(function () { fail(er); }); });
  };
  $('asks').onclick = function (e) { var b = e.target.closest('[data-ask]'); if (b) api('answer', { team: team.id, user: +b.getAttribute('data-ask'), accept: b.hasAttribute('data-ok') }).then(load, fail); };
  // the join link (managers): a new one is shown once and stops the old one
  $('inviteBtn').onclick = function () { setTimeout(function () { $('invBtn').focus(); }, 300); };
  $('invBtn').onclick = function () {
    if (tinfo.link) P.dialog.confirm('Make a new link? The old link stops working.', { ok: 'Make a new link' }).then(function (y) { if (y) newLink(); }); else newLink();
  };
  function newLink() {
    api('link', { team: team.id }).then(function (r) {
      $('invOut').innerHTML = '<div class="tm-link">' + esc(r.url) + '</div><p>Shown only now: copy it and send it in a chat.</p><div class="sp-bt"><button type="button" class="btn grey" id="copyLink">Copy</button></div>';
      $('copyLink').onclick = function () { try { navigator.clipboard.writeText(r.url); this.textContent = 'Copied'; } catch (e) {} };
      tinfo.link = true; show('linkOffBtn', true);
    }, fail);
  }
  $('linkOffBtn').onclick = function () {
    var tid = team.id;
    P.dialog.confirm('Turn the join link off? Nobody can join with it any more.', { ok: 'Turn off', danger: true }).then(function (y) { if (y) api('linkOff', { team: tid }).then(function () { $('invOut').innerHTML = ''; return loadTeam(); }).then(function () { info('The join link is off.'); }, fail); });
  };
  $('joinMode').onchange = function () { api('joinMode', { team: team.id, join: this.value }).then(function () { info('Saved.'); }, function (e) { loadTeam().then(function () { fail(e); }); }); };
  // the account-wide switch (Settings): off = the server keeps my sheet but my teams do not see it
  $('shareChk').onchange = function () { H.online('share', { pace: this.checked }).then(function (s) { st.sharePace = s.sharePace; return loadTeam(); }).then(function () { info('Saved.'); }, function (e) { manage(); fail(e); }); };
  $('renameTeamBtn').onclick = function () {
    var tid = team.id, old = team.name;
    P.dialog.prompt('New name for the team "' + old + '":', old, { title: 'Rename the team', ok: 'Rename' }).then(function (nn) {
      if (nn === null || !nn.trim() || nn.trim() === old) return;
      api('renameTeam', { team: tid, name: nn.trim() }).then(load).then(function () { info('The team is now called ' + nn.trim() + '.'); }, fail);
    });
  };
  $('leaveBtn').onclick = function () {
    var me = members.filter(function (m) { return m.me; })[0]; if (!me) return;
    var name = team.name, tid = team.id;
    P.dialog.confirm('Leave "' + name + '"? The races you drove with the team stay in its results.' + (members.length === 1 ? ' You are its last member: the team is deleted.' : ''), { title: 'Leave the team', ok: 'Leave', danger: true }).then(function (y) {
      if (y) api('remove', { team: tid, user: me.id }).then(function (r) { team = null; races = {}; history.replaceState(null, '', location.pathname); return load().then(function () { info(r.teamDeleted ? name + ' is deleted.' : 'You left ' + name + '.'); }); }).catch(fail);
    });
  };
  // a picture -> 256 x 256 PNG here (canvas: only its pixels leave this PC) -> the server (which checks and rebuilds it)
  $('logoPick').onclick = function () { $('logoFile').value = ''; $('logoFile').click(); };
  $('logoFile').onchange = function () {
    var f = this.files && this.files[0]; if (!f || !team) return;
    if (f.size > 15 * 1024 * 1024) { info('That picture is too big (15 MB at most).', true); return; }
    var url = URL.createObjectURL(f), img = new Image(), id = team.id;
    img.onload = function () {
      URL.revokeObjectURL(url);
      var send = function (side) {
        var c = document.createElement('canvas'); c.width = c.height = side; var g = c.getContext('2d'), k = Math.min(side / img.width, side / img.height);
        var w = Math.round(img.width * k), h = Math.round(img.height * k); g.drawImage(img, Math.round((side - w) / 2), Math.round((side - h) / 2), w, h);
        var png = c.toDataURL('image/png').split(',')[1];
        if (png.length > 230000 && side > 96) return send(Math.round(side * 0.75));                     // a busy photo: a little smaller
        api('setLogo', { team: id, png: png }).then(load).then(function () { info('Logo saved.'); }, function (e) { info('The logo was not saved: ' + e.message, true); });
      };
      send(256);
    };
    img.onerror = function () { URL.revokeObjectURL(url); info('That file is not a picture this app can read.', true); };
    img.src = url;
  };
  $('logoDel').onclick = function () { var id = team.id; P.dialog.confirm('Remove the logo of ' + team.name + '?', { ok: 'Remove', danger: true }).then(function (y) { if (y) api('removeLogo', { team: id }).then(load).then(function () { info('Logo removed.'); }, fail); }); };

  // the team races found in your files
  var STATUS = { 'sent': ['sent', 'good'], 'sent now': ['sent just now', 'good'], 'incomplete': ['not sent: no finish or laps missing in your files', 'warn'], 'unclear': ['not sent: fits more than one team', 'warn'], 'unknown': ['not sent: no team recognised', ''] };
  function renderNew() {
    var l = sug.races || [], sent = l.filter(function (r) { return r.sentTo.length; }).length;
    $('syncInfo').textContent = l.length ? 'Sent to the team by themselves: ' + sent + ' of ' + l.length + '.' : 'No special events of yours in the last 60 days (10 laps or more).'; show('newFold', l.length > 0);
    $('newTbl').innerHTML = '<thead><tr><th>When</th><th>Race</th><th class="num">Class</th><th>Team</th><th>Status</th></tr></thead><tbody>' + l.map(function (r) {
      var c = r.candidates[0], to = r.sentTo.map(function (id) { var t = teamById(id); return t ? t.name : '?'; }), s = STATUS[r.status] || ['', ''];
      return '<tr><td>' + esc(F.day(r.date)) + '</td><td>' + esc(trackName(r.track)) + '<span class="two">' + esc([r.car, r.teamName].filter(Boolean).join(', ')) + ', ' + r.laps + ' laps</span></td><td class="num">' + (r.classPos ? 'P' + r.classPos : '--') + '</td><td>' +
        esc(to.length ? to.join(', ') : c ? r.candidates.map(function (x) { return x.name; }).join(' / ') : '--') + (c ? '<span class="two">' + esc(c.why.join(', ')) + '</span>' : '') + '</td><td class="' + s[1] + '">' + esc(s[0]) + '</td></tr>';
    }).join('') + '</tbody>';
  }

  // your own race pace goes to your teams from hub.js (loadPace: one sheet for all of them); sent just now = the numbers here again
  document.addEventListener('pw-shared', function () { if (team) loadTeam(); });
  if (H.inApp) H.loadPace(function () {}, function (data) { mySessions = data.sessions; });
  load();
})(typeof window !== 'undefined' ? window : globalThis);
