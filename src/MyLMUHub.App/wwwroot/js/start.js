// For new users, shared by Home, Sessions, Tracks and Team: "Which driver are you?" with the names found in the game's result files, the box an empty page shows
// instead of a line of text, and the Discord login button. The example they open: example.js + lap.js.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, H = P.hub, U = P.potentialMath, esc = H.esc;
  var EXAMPLE = 'sessions.html#example=1';

  // ---------- [data-login]: opens Discord in the browser; the button says so while it waits ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-login]'); if (!b) return;
    b.disabled = true; H.online('login').then(H.onlineState, function (x) { b.disabled = false; P.dialog.alert(x.message); });
  });
  document.addEventListener('pw-online', function (e) {
    var s = e.detail || {};
    [].forEach.call(document.querySelectorAll('[data-login]'), function (b) { b.disabled = !!s.waiting; b.textContent = s.waiting ? 'Waiting for Discord in your browser' : 'Log in with Discord'; });
  });

  // ---------- your name: one click on a name saves it (more names: Settings) ----------
  function named() { try { return localStorage.getItem('pw-names-ok') === '1'; } catch (e) { return false; } }
  function names(el) {
    if (!H.inApp) { el.textContent = 'Open the hub in the app to choose your name.'; return; }
    H.json('api/pace?light=1').then(function (i) {
      if (!el.isConnected) return;
      var l = (i.candidates || []).slice(0, 4), mine = (i.names || []).map(function (n) { return n.toLowerCase(); });
      if (i.scanning) { el.textContent = 'Looking for names in the game\'s result files...'; setTimeout(function () { names(el); }, 1000); return; }
      if (!l.length) { el.innerHTML = 'Nothing driven yet: the app finds your name by itself after your first session. <a href="settings.html">Type it yourself</a>'; return; }
      el.innerHTML = '<span>Found in the game\'s result files. Your earlier sessions appear at once.</span><div class="hm-names">' + l.map(function (c) {
        return '<button type="button" class="btn grey" data-name="' + esc(c.name) + '">' + esc(c.name) + (mine.indexOf(c.name.toLowerCase()) >= 0 && named() ? ' ✓' : '') + '</button>'; }).join('') + '<a class="btn grey" href="settings.html">Another name</a></div>';
      el.onclick = function (e) {
        var b = e.target.closest('[data-name]'); if (!b) return; var n = b.getAttribute('data-name'); b.disabled = true;
        fetch('api/pace', { method: 'PUT', body: JSON.stringify({ names: [n], folder: null }) }).then(H.ok).then(function () {
          try { localStorage.setItem('pw-names-ok', '1'); } catch (x) {} H.setWho(n); document.dispatchEvent(new CustomEvent('pw-names'));
        }, function () { b.disabled = false; P.dialog.alert('Your name could not be saved. Try again, or set it in Settings.'); });
      };
    }, function () { el.textContent = 'Your names could not be read. You can type them in Settings.'; });
  }

  // ---------- the big box with the example beside it ----------
  function hero(title, text, action) { return '<section class="hm-box hm-hero"><div><h2 class="hm-title">' + title + '</h2><p class="hm-say">' + text + '</p><div class="hm-acts">' + action + '</div></div><div class="hm-ex"></div></section>'; }
  function drawExample(el) { U.ready.then(function () { [].forEach.call(el.querySelectorAll('.hm-ex'), function (x) { x.innerHTML = P.example.graph(); }); }); }
  // the Team page's own picture: made-up names and numbers, the same parts the page has with a real team
  function drawTeam(el) {
    var fact = function (k, v) { return '<div class="fact">' + k + '<b>' + v + '</b></div>'; }, now = [['Alex', 0, 31, '2:21.350'], ['Sam', 1, 31, '2:21.000'], ['Kim', 2, 31, '2:21.900'], ['Sam', 1, 22, '2:21.120']];
    var h = '<div class="ex-graph ex-team" role="img" aria-label="Example of the Team page: who is driving now, the stints of a race and the race pace per driver"><div class="ex-key"><span><span class="lp-live">Live</span><b>Sam</b> is driving at Spa</span><em>Example</em></div>' +
      '<div class="view-hero"><div class="big">P3</div>' + fact('Lap', 97) + fact('Time left', '2:32:00') + fact('Energy', '41%, 13 laps') + '</div><h3>Your last race, stint by stint</h3><div class="sp-line">' + now.map(function (s) {
        return '<div class="sp-blk" style="flex-grow:' + s[2] + ';--c:var(--d' + s[1] + ')"><b>' + s[0] + '</b><span class="w"><b>' + s[2] + ' laps</b><small>' + s[3] + ' average</small></span></div>'; }).join('') + '</div><h3>Seconds behind the fastest, per lap</h3>' +
      [['Sam', 1, 1, 'fastest'], ['Alex', 0, 39, '+0.350'], ['Kim', 2, 100, '+0.900']].map(function (d) { return '<div class="tm-bar"><b>' + d[0] + '</b><span><i style="width:' + d[2] + '%;--c:var(--d' + d[1] + ')"></i></span><em>' + d[3] + '</em></div>'; }).join('') + '</div>';
    [].forEach.call(el.querySelectorAll('.hm-ex'), function (x) { x.innerHTML = h; });
  }
  var OPEN = '<a class="btn lime" href="' + EXAMPLE + '">Open the example lap</a>';
  var PAGES = {
    sessions: ['Your sessions come here by themselves', 'Drive with the app open. Every session gets its lap times, and you can open every lap to see where it lost time.', OPEN],
    tracks: ['Your level on every track', 'After a few races you see how far you are from the fastest drivers, and which track has the most to gain.', OPEN],
    team: ['Drive with a team', 'See who is driving now, watch their race live and lay your laps over theirs. It is free, you only need a Discord login.', '<button type="button" class="btn lime" data-login>Log in with Discord</button>']
  };
  function box(t, p) { return '<section class="hm-box"><h2>' + t + '</h2><p>' + p + '</p></section>'; }
  function empty(el, page, error) {
    var p = PAGES[page];
    el.innerHTML = '<div class="hm fill">' + hero(p[0], p[1], p[2]) + (page === 'team' ? '<div class="hm-row">' + box('Who is driving now', 'Position, lap times, stint, energy and damage of your team-mate, live.') + box('Everyone\'s race pace', 'Side by side per track, so you know who should start.') + box('Got an invite link?', 'Log in first, then choose Join with a link here.') + '</div>'
      : '<section class="hm-box"><h2>Drove before? Which driver are you?</h2><div class="hm-pick"></div>' + (error ? '<p class="hm-err">' + esc(error) + '</p>' : '') + '</section>') + '</div>';
    (page === 'team' ? drawTeam : drawExample)(el); var n = el.querySelector('.hm-pick'); if (n) names(n); if (page === 'team') H.onlineState();
  }
  P.start = { empty: empty, names: names, named: named, hero: hero, drawExample: drawExample, drawTeam: drawTeam, OPEN: OPEN };
})(typeof window !== 'undefined' ? window : globalThis);
