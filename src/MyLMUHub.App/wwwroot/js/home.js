// Home (owner 2026-12-22: "One big box", docs/DESIGN.md section 7). One big box answers "where was I?": your last session, or while the game is in a session the lap you
// just drove (watching your partner: his place), or for a new user the example lap. Under it: Get started (new users), small boxes (how much faster you got, your team,
// Race Control) and your four sessions before the last. A box with nothing to say is not there. Plus the welcome of the first start and "Updated to v..".
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, M = P.paceMath, R = P.paceRef, U = P.potentialMath, TM = P.trackMap, H = P.hub, S = P.start, esc = H.esc, SLOW = 0.05;
  function $(id) { return document.getElementById(id); }
  function kept(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function keep(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var data = null, game = null, segs = [], laps = [], ref = {}, team = null, lives = [], drawn = {}, bigToken = 0;
  H.header('home');

  var TYPE = { Practice: 'Practice', Qualify: 'Qualifying', Race: 'Race', Warmup: 'Warm-up' };
  function kind(s) { return '<span class="hm-kind">' + esc(TYPE[s.type] || s.type) + '</span>'; }
  function trackOf(s) { return R.trackName(s.track, s.layout) || s.track; }
  function clsOf(s) { return R.className(s['class']) || String(s['class'] || ''); }
  function sesLink(s) { return 'sessions.html#s=' + encodeURIComponent(s.file + '|' + s.car); }
  function bestOf(s) { var a = M.session(s, SLOW); return a.dry.best || a.wet.best; }
  // draw a part only when it changed (the game's state comes every 3 s): true = drawn now
  function put(id, h) { if (drawn[id] === h) return false; drawn[id] = h; $(id).innerHTML = h; $(id).hidden = !h; return true; }
  function outline(el, name) { H.json('api/tracks?name=' + encodeURIComponent(name)).then(function (t) { if (el.isConnected) el.innerHTML = TM.outline(t && t.paths, { W: el.offsetWidth > 500 ? 820 : 360, H: el.offsetWidth > 500 ? 460 : 150 }); }, function () {}); }

  // ---------- the big box ----------
  function past() { return data.sessions.filter(function (s) { return !s.live; }).sort(function (a, b) { return b.time - a.time; }); }
  function big() {
    if (game) return bigLive();
    if (!data) return;
    var s = past()[0]; if (!s) { if (put('big', S.hero('See where your lap loses time', 'You drive, the app records. Then it shows turn by turn what your fastest lap did differently.', S.OPEN))) { bigToken++; S.drawExample($('big')); } return; }
    var n = M.session(s, SLOW), best = n.dry.best || n.wet.best, clean = n.dry.clean + n.wet.clean;
    var say = s.type === 'Race' && s.classPos ? 'You finished P' + s.classPos + (s.classCars ? ' of ' + s.classCars : '') + ' in your class.' : best ? 'Your best of ' + F.count(clean) + (clean === 1 ? ' lap.' : ' laps.') : 'No lap with a time in this session.';
    if (!put('big', '<section class="hm-box hm-hero kind" data-type="' + esc(s.type) + '"><div><p class="hm-lead">' + kind(s) + '<b>' + esc(trackOf(s)) + '</b>' + (!n.dry.best && n.wet.best ? ' in the wet' : '') + ', in the ' + esc(s.car) + ', ' + esc(F.day(s.time)) + '</p><div class="hm-time">' + (best ? F.lap(best) : 'No time') +
      '</div><p class="hm-say">' + say + ' <span id="cost"></span></p><div class="hm-acts"><a class="btn lime" href="' + esc(sesLink(s)) + '">Open session</a></div></div><div class="hm-map" id="bigMap"></div></section>')) return;
    turn(s, ++bigToken);
  }
  // the turn that costs you the most there with that car (as on Sessions), red on the map; without turn times the plain track
  function turn(s, my) {
    var g = segs.filter(function (x) { return (R.trackName(x.track, '') || x.track) === trackOf(s) && clsOf({ 'class': x.cls }) === clsOf(s) && x.car === s.car; })[0], el = $('bigMap');
    Promise.all([g ? H.json('api/segments?key=' + encodeURIComponent(g.key)) : null, U.ready]).then(function (x) {
      if (my !== bigToken) return; var q = x[0], z = q && !M.wetOnly(q, data.sessions) && U.zones(q, 5), w = z && z.zones[0]; if (!w) return outline(el, s.track);
      var name = TM.name(w).split(' · ')[0];
      $('cost').innerHTML = esc(name) + (/^Turns/.test(name) ? ' cost' : ' costs') + ' you the most here: <b>' + w.loss.toFixed(2) + ' s</b> a lap.';
      el.innerHTML = TM.draw(q, U.segments(q).segs.map(function () { return 1; }), { W: 820, H: 460, dim: function (i) { return (i - w.i0 + q.n) % q.n >= w.len; } });
    }).catch(function () { if (my === bigToken) outline(el, s.track); });
  }
  // in a session: your last lap and Live laps; watching your partner: his place and Race Control (no laps are recorded then)
  function bigLive() {
    var st = game.standings, top = game.top || {}, me = !!st.driving, raw = (game.track && game.track.name) || '', d = me && top.last > 0 && top.best > 0 ? top.last - top.best : null, ses = top.session >= 0 ? F.sessionName(top.session).toLowerCase() : 'session';
    var rc = '<button type="button" class="btn ' + (me ? 'grey' : 'lime') + '" data-rc>Race Control</button>', where = '<span class="lp-live">Live</span><b>' + esc(R.trackName(raw, '') || raw) + '</b>, ' + esc(ses);
    var h = '<section class="hm-box hm-hero kind live"><div><p class="hm-lead">' + where + (me ? '' : ', watching ' + esc(st.focusDriver || 'the race')) + '</p><div class="hm-time">' + (me ? top.last > 0 ? F.lap(top.last) : 'First lap' : st.focusPos ? 'P' + st.focusPos + '<small> of ' + st.count + '</small>' : 'On track') + '</div><p class="hm-say">' +
      (me ? d === null ? 'Every lap you finish appears by itself.' : d < 0.0005 ? 'Your best lap of this session.' : '<b>' + d.toFixed(3) + ' s</b> slower than your best of this session.' : top.last > 0 ? 'Last lap ' + F.lap(top.last) + (top.best > 0 ? ', best ' + F.lap(top.best) : '') + '.' : 'No car picked yet: choose one with Spectate in Race Control.') +
      (me && st.focusPos ? ' You are P' + st.focusPos + ' of ' + st.count + '.' : '') + '</p><div class="hm-acts">' + (me ? '<a class="btn lime" href="sessions.html#live=1">Open live laps</a>' : '') + rc + '</div></div><div class="hm-map" id="bigMap"></div></section>';
    var map = $('bigMap') && drawn.map === raw ? $('bigMap').innerHTML : '';
    if (put('big', h)) { bigToken++; if (map) $('bigMap').innerHTML = map; else { drawn.map = raw; if (raw) outline($('bigMap'), raw); } }
  }

  // ---------- the small boxes ----------
  function small(title, text, go, value) { return '<section class="hm-box hm-small"><div><h2>' + title + '</h2>' + (value || '') + '<p>' + text + '</p></div>' + go + '</section>'; }
  // the biggest gain in race pace against everything before: the last 30 days, else 60, else 90; nothing found = no box
  function faster() {
    var cur = null, l; data.sessions.forEach(function (s) { var m = R.major(s.version); if (m && (!cur || m > cur)) cur = m; });
    l = data.sessions.filter(function (s) { var rf = R.lookup(ref, s.track, s.layout, s['class']); return !R.isOld(s.version, rf && rf.patch, cur); });
    for (var i = 0, days = [30, 60, 90]; i < 3; i++) {
      var g = M.weekly(l, Date.now() / 1000, function (s) { return R.trackKey(s.track, s.layout) + '\u0001' + clsOf(s); }, SLOW, ['Race'], days[i]).filter(function (x) { return x.paceDiff !== null && x.paceDiff <= -0.05; }).sort(function (a, b) { return a.paceRel - b.paceRel; })[0];
      if (g) return small('Faster at ' + esc(trackOf(g.sample)), esc(R.CLASS_LABEL[clsOf(g.sample)] || clsOf(g.sample)) + ' race pace, the last ' + days[i] + ' days against before', '<a class="btn grey" href="tracks.html#t=' + encodeURIComponent(R.trackKey(g.sample.track, g.sample.layout)) + '&k=' + encodeURIComponent(clsOf(g.sample)) + '">Show me</a>', '<div class="hm-num green">' + Math.abs(g.paceDiff).toFixed(2) + ' s a lap</div>');
    }
    return '';
  }
  function row() {
    var x = lives[0], tm = !team ? '' : small(esc(team), x ? esc([R.trackName(x.track, '') || x.track, F.sessionName(x.session).toLowerCase(), x.sum && x.sum.classPos ? 'P' + x.sum.classPos + ' in class' : ''].filter(Boolean).join(', ')) + (lives.length > 1 ? ', and ' + (lives.length - 1) + ' more' : '') : 'Nobody is driving now',
      '<a class="btn grey" href="team.html">' + (x ? 'Watch' : 'Open') + '</a>', x ? '<div class="hm-who"><i></i>' + esc(x.name) + ' is driving</div>' : '');
    put('row', (game ? small('Strategy during the race', 'Pit times, energy target and damage, next to your plan', '<a class="btn grey" href="live.html">Open</a>') : data ? faster() : '') + tm +
      (game ? '' : small('Race Control', 'Standings, gaps, tyres, energy and weather on your second screen', '<button type="button" class="btn grey" data-rc>Open</button>')));
  }
  function recent() {
    if (!data) return;
    var l = past().slice(game ? 0 : 1).slice(0, 4);
    if (put('recent', l.length ? '<div class="hm-cards">' + l.map(function (s) {
      var b = bestOf(s); return '<a class="hm-box hm-ses kind" data-type="' + esc(s.type) + '" href="' + esc(sesLink(s)) + '"><b>' + esc(trackOf(s)) + '</b><small>' + kind(s) + esc(s.car) + '</small><div class="hm-map" data-map="' + esc(s.track) + '"></div><div class="hm-foot"><span>' + (b ? F.lap(b) : 'No time') + '</span><em>' + esc(F.day(s.time)) + '</em></div></a>';
    }).join('') + '</div><a class="btn grey hm-all" href="sessions.html">All sessions</a>' : '')) [].forEach.call($('recent').querySelectorAll('[data-map]'), function (e) { outline(e, e.getAttribute('data-map')); });
  }

  // ---------- Get started: only for a new user; ticks itself off, Hide puts it away ----------
  function steps() {
    if (!data || !H.inApp) return;
    var ok = [S.named(), laps.length > 0, kept('pw-lap-opened') === '1'], n = ok.filter(Boolean).length, now = ok.indexOf(false);
    if (kept('pw-start-hidden') === '1' || n === 3 || !(kept('pw-new') === '1' || !past().length)) { put('steps', ''); return; }
    var T = [['Which driver are you?', '<div id="pick"></div>'], ['Drive a few laps', '<p>Keep the app open. Every lap records itself, there is nothing to press.</p>'], ['Open your first lap', '<p>' + (laps.length ? '<a class="btn grey" href="sessions.html">Pick a session</a>' : 'It is laid over your fastest, so you see where the time goes.') + '</p>']];
    if (put('steps', '<div class="hm-head"><h2>Get started</h2><span>' + n + ' of 3 done</span><button type="button" class="btn grey" id="stepsHide">Hide</button></div><div class="hm-row">' + T.map(function (t, i) {
      return '<section class="hm-box hm-step' + (ok[i] ? ' ok' : i === now ? ' now' : '') + '"><i>' + (ok[i] ? '✓' : i + 1) + '</i><div><h2>' + t[0] + '</h2>' + (ok[i] ? '<p>Done</p>' : t[1]) + '</div></section>'; }).join('') + '</div>')) {
      if ($('pick')) S.names($('pick')); $('stepsHide').onclick = function () { keep('pw-start-hidden', '1'); steps(); };
    }
  }
  function all() { big(); steps(); row(); recent(); }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-rc]')) H.openRaceControl(); });

  // ---------- data ----------
  function extra() {                                                                       // what the app recorded: the turns and whether there are laps
    if (!H.inApp) return Promise.resolve();
    return Promise.all([H.json('api/segments').catch(function () { return {}; }), H.json('api/laps?list=1').catch(function () { return []; }), H.json('api/reference').then(function (r) { return R.parse(r.csv); }).catch(function () { return {}; })])
      .then(function (x) { segs = x[0].list || []; laps = Array.isArray(x[1]) ? x[1] : []; ref = x[2]; });
  }
  function take(i) { extra().then(function () { data = i; H.setWho(i.names && i.names[0]); drawn.big = null; all(); }); }
  var watching = false;
  function load() { H.loadPace(function () {}, function (i) { take(i); if (!watching) { watching = true; H.watchPace(i.gen, take); } }); }
  document.addEventListener('pw-names', function () { drawn.steps = null; setTimeout(load, 300); });
  function teams() {
    if (!H.inApp || document.hidden) return;
    function api(op) { return fetch('api/team?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: '{}' }).then(H.ok).then(function (r) { return r.json(); }); }
    api('status').then(function (s) {
      var l = (s && s.connected && s.member && s.me && s.me.teams) || []; team = l.length ? l[0].name : null; if (!team) { lives = []; row(); return; }
      return api('live').then(function (x) { lives = (x || []).filter(function (y) { return !y.me; }); row(); });
    }).catch(function () {});
  }
  row(); load(); teams(); setInterval(teams, 60000);
  H.live(function (s) { var was = !!game; game = s; if (game || was) all(); });

  // ---------- after an update: one quiet line at the top; a click opens every version you missed (whatsnew.js). Never for a new user. #whatsnew = the whole list ----------
  (function () {
    var W = P.whatsNew, KEY = 'pw-whatsnew-seen';
    function show(list, cur) {
      var back = document.createElement('div'); back.className = 'wn-back';
      back.innerHTML = '<div class="wn" role="dialog" aria-modal="true" aria-label="What is new"><div class="wn-h"><div class="clabel">What is new</div><h2>My LMU Hub v' + esc(cur) + '</h2></div><div class="wn-list">' +
        list.map(function (n) { return '<div class="wn-v"><div class="wn-vh"><b>v' + esc(n.v) + '</b>' + (n.date ? '<span>' + esc(n.date) + '</span>' : '') + '</div>' + (n.title ? '<div>' + esc(n.title) + '</div>' : '') +
          '<ul>' + (n.items || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>'; }).join('') +
        '</div><div class="wn-f"><button class="btn lime" id="wnOk">Got it</button></div></div>';
      function close() { document.removeEventListener('keydown', onKey); back.remove(); }
      function onKey(e) { if (e.key === 'Escape') close(); }
      back.onclick = function (e) { if (e.target === back) close(); };
      document.addEventListener('keydown', onKey); document.body.appendChild(back); back.querySelector('#wnOk').onclick = close; back.querySelector('#wnOk').focus();
    }
    H.json('api/update').then(function (u) {
      var cur = u && u.current; if (!cur) return;
      return fetch('data/whatsnew.json').then(function (r) { return r.json(); }).then(function (notes) {
        if (location.hash === '#whatsnew') { keep(KEY, cur); show(notes.filter(function (n) { return W.cmp(n.v, cur) <= 0; }).sort(function (a, b) { return W.cmp(b.v, a.v); }), cur); return; }
        var seen = kept(KEY), list = seen ? W.pick(notes, seen, cur) : []; if (!seen) keep(KEY, cur); if (!list.length) return;
        var q = document.createElement('div'); q.className = 'hm-upd'; q.setAttribute('role', 'status');
        q.innerHTML = '<span>Updated to <b>v' + esc(cur) + '</b></span><button type="button" class="btn grey">See what is new</button><button type="button" class="xbtn" aria-label="Close">&times;</button>';
        q.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; keep(KEY, cur); q.remove(); if (!b.classList.contains('xbtn')) show(list, cur); };
        document.body.appendChild(q);
      });
    }).catch(function () {});
  })();

  // ---------- the welcome (settings NewUser): log in with Discord, or stay offline. Once: on the very first start, or after the update to 5.0.4 for who is not logged in (upgraded). #welcome shows it again (DEV app, Settings) ----------
  (function () {
    if (!H.inApp || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
    H.json('api/app').then(function (a) {
      var again = location.hash === '#welcome'; if (!a.newUser && !again) return;
      return H.online('status').then(function (s) { if (s.online && !again) { done(); return; } show(s.online, !!a.upgraded, a.startWithWindows); });
    }).catch(function () {});
    function done() { fetch('api/app?welcomed=1', { method: 'POST' }).catch(function () {}); }
    function show(on, upgraded, starts) {
      var back = document.createElement('div'); back.className = 'wn-back';
      function draw(s) {
        back.innerHTML = '<div class="wn hm-wel" role="dialog" aria-modal="true" aria-labelledby="welT">' + (s ?
          '<h2 id="welT">You are online</h2><p>Others see you as <b>' + esc(s.name || '?') + '</b>. You can change that name, and what you share, in Settings.</p><div class="hm-acts"><button type="button" class="btn lime" data-go>Show me the app</button></div>' :
          '<h2 id="welT">Welcome to ' + (upgraded ? 'the new ' : '') + 'My LMU Hub</h2><p>Log in with Discord and your fastest laps get their place on the leaderboard. You can also drive with a team and compare laps with other drivers.</p><div class="hm-acts"><button type="button" class="btn lime" data-login>Log in with Discord</button></div>' +
          '<p class="hm-err" id="welErr" role="status"></p><div class="hm-sends"><b>What the app then shares</b><ul><li>Your name and your fastest laps, on the public leaderboard and with your teams. Others can open those laps</li><li>Your race pace and your car\'s live numbers, only with your teams</li><li>The name of this PC, only in your own list of devices</li></ul><p>You can switch sharing off in Settings.</p></div>' +
          '<div class="hm-skip"><button type="button" class="btn grey" data-go aria-describedby="welTip">Skip and stay offline</button><span id="welTip" role="tooltip">You can always go online later: click Offline at the top right.</span></div>') +
          '<p class="hm-note">' + (upgraded ? 'New: when you close the window, the app keeps running next to the clock, so no lap is missed.' + (starts ? ' It also starts with Windows, as before.' : '') + ' You can switch this off in Settings, and it stays off.'
            : 'The app starts with Windows and keeps running next to the clock, so no lap is missed. You can change that in Settings.') + '</p></div>';
        var b = back.querySelector('.lime'); if (b) b.focus();
      }
      function close() { if (!on) H.online('cancel').catch(function () {}); document.removeEventListener('pw-online', online); document.removeEventListener('keydown', key); if (!upgraded) keep('pw-new', '1'); done(); back.remove(); steps(); }
      function online(e) { var s = e.detail || {}; if (s.online && !on) { on = true; draw(s); } else if (!s.online && $('welErr')) $('welErr').textContent = s.note ? (s.note === 'expired' ? 'The login took too long. Try again.' : s.note) : ''; }
      function key(e) {                                                                    // Tab stays inside the window
        if (e.key !== 'Tab') return; var l = back.querySelectorAll('button:not(:disabled)'), at = [].indexOf.call(l, document.activeElement), to = e.shiftKey ? at - 1 : at + 1;
        if (at < 0 || to < 0 || to >= l.length) { e.preventDefault(); l[at < 0 || to >= l.length ? 0 : l.length - 1].focus(); }
      }
      back.onclick = function (e) { if (e.target.closest('[data-go]')) close(); };
      document.addEventListener('pw-online', online); document.addEventListener('keydown', key); draw(null); document.body.appendChild(back); back.querySelector('.lime').focus(); on = false; H.onlineState();
    }
  })();
})(window);
