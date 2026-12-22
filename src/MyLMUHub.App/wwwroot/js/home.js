// Home page: live session summary, the last 7 days (pace-week.js), the two features, your recent sessions.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, M = P.paceMath, R = P.paceRef, H = P.hub;
  function $(id) { return document.getElementById(id); }
  H.header('home');
  $('openRc').onclick = H.openRaceControl;
  document.addEventListener('pw-names', function () { setTimeout(function () { location.reload(); }, 300); });

  // ---- what is new: after an update, every version you missed, newest first (whatsnew.js, data/whatsnew.json); #whatsnew on the address opens the whole list again
  (function () {
    var W = P.whatsNew, KEY = 'pw-whatsnew-seen';
    function show(list, cur) {
      var back = document.createElement('div'); back.className = 'wn-back';
      back.innerHTML = '<div class="wn" role="dialog" aria-modal="true" aria-label="What is new"><div class="wn-h"><div class="clabel">What is new</div><h2>My LMU Hub v' + H.esc(cur) + '</h2></div><div class="wn-list">' +
        list.map(function (n) { return '<div class="wn-v"><div class="wn-vh"><b>v' + H.esc(n.v) + '</b>' + (n.date ? '<span>' + H.esc(n.date) + '</span>' : '') + '</div>' + (n.title ? '<div>' + H.esc(n.title) + '</div>' : '') +
          '<ul>' + (n.items || []).map(function (t) { return '<li>' + H.esc(t) + '</li>'; }).join('') + '</ul></div>'; }).join('') +
        '</div><div class="wn-f"><button class="btn lime" id="wnOk">Got it</button></div></div>';
      function close() { try { localStorage.setItem(KEY, cur); } catch (e) {} document.removeEventListener('keydown', onKey); back.remove(); }
      function onKey(e) { if (e.key === 'Escape') close(); }
      back.onclick = function (e) { if (e.target === back) close(); };
      document.addEventListener('keydown', onKey); document.body.appendChild(back); back.querySelector('#wnOk').onclick = close; back.querySelector('#wnOk').focus();
    }
    function open(all) {
      H.json('api/update').then(function (u) {
        var cur = u && u.current; if (!cur) return;
        fetch('data/whatsnew.json').then(function (r) { return r.json(); }).then(function (notes) {
          var seen = ''; try { seen = localStorage.getItem(KEY) || ''; } catch (e) {}
          var list = all ? notes.filter(function (n) { return W.cmp(n.v, cur) <= 0; }).sort(function (a, b) { return W.cmp(b.v, a.v); }) : W.pick(notes, seen, cur);
          if (list.length) show(list, cur); else if (!seen) { try { localStorage.setItem(KEY, cur); } catch (e) {} }
        }).catch(function () {});
      }, function () {});
    }
    open(location.hash === '#whatsnew');
    var l = $('wnLink'); if (l) l.onclick = function () { open(true); };
  })();

  H.live(function (s) {
    $('liveTiles').hidden = !s;
    $('liveLaps').style.display = s && s.standings && s.standings.driving ? 'inline-flex' : 'none';                     // V4: while you drive, your laps so far in the lap viewer (live)
    if (!s) { $('liveText').textContent = 'Game not running. Start Le Mans Ultimate and join a session: Race Control fills in by itself.'; $('rcFollow').textContent = '--'; return; }
    var st = s.standings, top = s.top || {}, car = s.car || {};
    $('liveText').textContent = st.focusDriver ? (st.driving ? 'You are driving' : 'Watching ' + st.focusDriver) + (car.model ? ' · ' + car.model : '') : 'Live session, no car to follow yet (pick one with SPECTATE in Race Control).';
    $('lvTrack').textContent = (s.track && s.track.name) || '--';
    $('lvSession').textContent = top.session >= 0 ? F.sessionName(top.session) : '--';
    $('lvPos').textContent = st.focusPos ? 'P' + st.focusPos + ' / ' + st.count : '--';
    $('lvLeft').textContent = st.remaining >= 0 ? F.hms(st.remaining) : '--';
    $('rcFollow').textContent = st.focusDriver || '--';
    $('rcLast').textContent = F.lap(top.last); $('rcBest').textContent = 'best ' + F.lap(top.best);
  });

  H.loadPace(function (i) {
    $('rpProg').hidden = false; $('rpProg').firstChild.style.width = (i.total ? Math.round(100 * i.done / i.total) : 0) + '%';
    $('rpNote').textContent = 'Reading result files: ' + i.done + ' / ' + i.total;
  }, function (i) { show(i); H.watchPace(i.gen, show); });                                 // then follows new laps / result files by itself (hub.js watchPace)

  // Get started: your driver names, your results folder (found by itself), your team. A step is done by itself when the app sees it; Hide keeps it away.
  var startData = { names: null, folder: null, team: null };
  function startCard() {
    if (!H.inApp) return;
    var hidden = false; try { hidden = localStorage.getItem('pw-start-hidden') === '1'; } catch (e) {}
    var S = [
      ['names', 'Your driver names', 'As the game shows them (part of the name is enough), so the app knows which laps are yours.', 'Settings: your driver names', 'settings.html'],
      ['folder', 'Your result files', 'The game\'s results folder: found by itself through Steam. Your race pace and Improve come from it.', 'Settings: results folder', 'settings.html'],
      ['team', 'Join your team (optional)', 'Log in with Discord and join with your team\'s invite link: team races, everyone\'s race pace and live races are shared.', 'Settings: Online', 'settings.html']
    ];
    var known = S.every(function (s) { return startData[s[0]] !== null; }), done = S.filter(function (s) { return startData[s[0]]; }).length;
    $('startCard').hidden = hidden || !known || done === S.length;
    if ($('startCard').hidden) return;
    $('startCount').textContent = done + ' of ' + S.length + ' done';
    $('startBar').style.width = Math.round(done / S.length * 100) + '%';
    $('startSteps').innerHTML = S.map(function (s, k) {
      var ok = startData[s[0]];
      return '<div class="start-step' + (ok ? ' ok' : '') + '"><span class="start-n">' + (ok ? '✓' : k + 1) + '</span><span><b>' + H.esc(s[1]) + '</b><small>' + H.esc(s[2]) + '</small>' +
        (ok ? '<em class="start-done">Done</em>' : '<a class="start-go" href="' + s[4] + '">' + H.esc(s[3]) + ' &rarr;</a>') + '</span></div>';
    }).join('');
  }
  $('startHide').onclick = function () { try { localStorage.setItem('pw-start-hidden', '1'); } catch (e) {} $('startCard').hidden = true; };
  if (H.inApp) fetch('api/team?op=status', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: '{}' })
    .then(function (r) { return r.json(); }).then(function (s) { startData.team = !!(s && s.member && s.me && (s.me.teams || []).length); startCard(); }, function () { startData.team = false; startCard(); });

  function show(i) {
    startData.names = !!(i.names && i.names.length && i.names[0]); startData.folder = !i.error && (i.sessions || []).length > 0; startCard();
    $('rpProg').hidden = true; $('rpNote').textContent = i.error || '';
    H.setWho(i.names && i.names[0]);
    if (i.names && i.names[0]) $('hello').textContent = 'Welcome back, ' + i.names[0].split(/[ #]/)[0];
    var ss = i.sessions || [], groups = M.groups(ss), tracks = {}, laps = 0;
    ss.forEach(function (s) { tracks[s.track] = 1; laps += s.laps.length; });
    $('rpSessions').textContent = F.count(ss.length); $('rpLaps').textContent = F.count(laps) + ' laps';
    $('rpCombos').textContent = F.count(groups.length); $('rpTracks').textContent = Object.keys(tracks).length + ' tracks';
    recent(ss.slice(-8).reverse());
    var refP = H.inApp ? H.json('api/reference') : Promise.reject();                          // the sheet's game patches (which sessions are an older version)
    refP.then(function (r) { return R.parse(r.csv); }, function () { return {}; }).then(function (ref) { P.paceWeek(ss, ref); });
  }

  function recent(list) {
    var t = $('recent');
    if (!list.length) { t.innerHTML = '<tbody><tr><td class="empty">No sessions of yours found yet.</td></tr></tbody>'; return; }
    var h = '<thead><tr><th>Date</th><th>Track</th><th>Session</th><th>Car</th><th class="num">Laps</th><th class="num">Best</th><th class="num">Pace</th><th class="num">vs class best</th><th></th></tr></thead><tbody>';
    list.forEach(function (s) {
      var a = M.session(s), d = a.dry.best ? a.dry : a.wet, wet = !a.dry.best && a.wet.best;
      h += '<tr class="click" data-href="' + H.esc('s=' + encodeURIComponent(s.file + '|' + s.car)) + '"><td>' + F.day(s.time) + '</td><td>' + H.esc(s.track) + '</td><td>' + H.esc(s.type) + '</td><td>' + H.esc(s.car) +
        '<span class="two">' + H.esc(R.classLabel(s['class'])) + '</span></td><td class="num">' + s.laps.length + '</td><td class="num">' + F.lap(d.best) + '</td><td class="num">' + F.lap(d.pace) +
        '</td><td class="num">' + F.pctOver(d.best && s.classBest ? d.best / s.classBest : null) + '</td><td>' + (s.live ? '<span class="chip lime" title="the session you are driving now: its result file comes when it ends">LIVE</span>' : '') + (wet ? '<span class="chip wet">WET</span>' : '') + '</td></tr>';
    });
    t.innerHTML = h + '</tbody>';
    t.onclick = function (e) { var r = e.target.closest('tr[data-href]'); if (r) location.href = 'sessions.html#' + r.getAttribute('data-href'); };   // a session opens on the Sessions page (V4.1)
  }
})(window);
