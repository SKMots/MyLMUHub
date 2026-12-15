// My LMU Hub pages (home, Race Pace): the shared header (logo, live line, menu, your name) and small helpers.
// Race Control opens as its own app window (POST api/open) so it can sit full screen on another monitor; outside the app (index.html opened from disk) it is a link.
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {}, F = P.format;
  var inApp = /^https?:/.test(location.protocol);

  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function json(url, opt) { return fetch(url, opt).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var here = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);              // false = opened from another PC on the network
  function openRaceControl() { if (inApp && here) fetch('api/open?what=racecontrol', { method: 'POST' }); else location.href = 'index.html'; }

  function header(active) {
    var h = document.getElementById('hdr');
    h.className = 'hdr';
    h.innerHTML = '<div class="hdr-main"><a class="brand" href="home.html"><img src="assets/logo.svg" alt=""><b><i>my</i>lmu<i>hub</i></b></a>' +
      menuHtml(active) + '<span class="hdr-gap"></span>' +
      '<div class="rule" id="liveRule">offline</div>' +
      '<span class="upd" id="upd">' + (remembered('pw-ver') ? '<span class="faint">' + esc(remembered('pw-ver')) + '</span>' : '') + '</span>' +
      '<button class="dsc" id="dsc" type="button" title="Help and community on Discord" aria-label="Help and community on Discord"><svg viewBox="0 0 24 24" aria-hidden="true">' + DISCORD + '</svg></button>' +
      // guest mode: switched on Settings; here only a badge while it is on (owner 2026-11-16: a cleaner header)
      '<a class="btn lime" id="guestBtn" href="settings.html#guest" hidden></a>' +
      // your name: the Settings page (driver names, team server, phone, theme; owner 2026-11-16: one place instead of popups and lists in the header)
      // Online (B3): dot + Offline / Online; a click opens the small pop-up (onlinePop). Only on the PC the app runs on.
      (inApp && here ? '<button class="onl' + (remembered('pw-online') ? ' on' : '') + '" id="onl" type="button">' + (remembered('pw-online') ? 'Online' : 'Offline') + '</button>' : '') +
      '<a class="who' + (active === 'settings' ? ' on' : '') + '" id="who" href="settings.html" title="Settings: your names, team server, phone, theme"><span>' + esc(remembered('pw-who') ? remembered('pw-who').trim().charAt(0).toUpperCase() : '?') + '</span><em>' + esc(remembered('pw-who') || 'Your names') + '</em></a></div>' + subNavHtml(active);
    guestState();
    if (inApp && here) { update(); onlineState(); document.getElementById('onl').onclick = onlinePop; }   // the update button + Online: only on the PC the app runs on
    document.getElementById('dsc').onclick = function () { if (inApp && here) onlineApi('community'); else root.open(COMMUNITY, '_blank'); };
  }
  // ---------- Online (OnlineClient.cs; owner 2026-12-15: in the top bar next to your name). Offline = the app makes no call to the online service. ----------
  var COMMUNITY = 'https://discord.gg/56QSkJaJvt';
  var DISCORD = '<path d="M19.3 5.3A16.5 16.5 0 0 0 15.2 4l-.5 1a15 15 0 0 0-5.4 0l-.5-1a16.5 16.5 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.8 16.7a16.6 16.6 0 0 0 5 2.5l1.1-1.7-1.7-.8.4-.3a11.8 11.8 0 0 0 10.8 0l.4.3-1.7.8 1.1 1.7a16.6 16.6 0 0 0 5-2.5c.5-4.3-.8-8-2.9-11.4ZM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/>';
  function onlineApi(op, body) {
    return fetch('api/online?op=' + encodeURIComponent(op), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j && j.error) || ('error ' + r.status)); return j; }); });
  }
  var onlineNow = null, onlineWait = null;
  // the pill (and anyone listening, e.g. Settings) gets the state; while the browser login runs: asked again every 2 s (local only)
  function onlineState(s) {
    (s ? Promise.resolve(s) : onlineApi('status')).then(function (s) {
      onlineNow = s; try { localStorage.setItem('pw-online', s.online ? (s.name || '1') : ''); } catch (e) {}
      var b = document.getElementById('onl'); if (b) { b.className = 'onl' + (s.online ? ' on' : ''); b.textContent = s.online ? 'Online' : 'Offline'; b.title = s.online ? 'Online as ' + (s.name || '?') : 'Offline: the app sends nothing'; }
      document.dispatchEvent(new CustomEvent('pw-online', { detail: s }));
      if (onlinePopEl) drawPop();
      clearTimeout(onlineWait); if (s.waiting) onlineWait = setTimeout(function () { onlineState(); }, 2000);
    }, function () {});
  }
  var SENDS = ['Your display name and this PC\'s name (your list of devices)', 'Your race pace per track and car, to your teams', 'Your fastest laps, to your teams and the public leaderboard (change in Settings)', 'While you drive: your car\'s numbers, live to your teams'];
  var onlinePopEl = null;
  function onlinePopClose() { if (onlinePopEl) { onlinePopEl.remove(); onlinePopEl = null; } }
  function drawPop() {
    var s = onlineNow || {}, p = onlinePopEl;
    p.innerHTML = s.online
      ? '<b>Online as ' + esc(s.name || '?') + '</b><span>Your teams, live sharing and the leaderboard are on.</span><div class="row2"><a class="btn" href="settings.html#online">Online settings</a><button class="btn" data-o="logout">Log out</button></div>'
      : s.waiting
      ? '<b>Waiting for Discord</b><span>Your browser opened: log in with Discord there and confirm this PC. This closes by itself when it is done.</span><div class="row2"><button class="btn" data-o="cancel">Cancel</button></div>'
      : '<b>Go online</b><span>Share with your teams, see their pace and live races, and join the leaderboard. Online, the app sends:</span><ul>' + SENDS.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
        '<span>Offline, it sends nothing.' + (s.note ? ' <b style="font-size:inherit;color:var(--red)">' + esc(s.note === 'expired' ? 'The last login timed out: try again.' : s.note) + '</b>' : '') + '</span>' +
        '<div class="row2"><button class="btn lime" data-o="login">Log in with Discord</button></div>';
  }
  function onlinePop(e) {
    if (e) e.stopPropagation();
    if (onlinePopEl) { onlinePopClose(); return; }
    var b = document.getElementById('onl'); onlinePopEl = document.createElement('div'); onlinePopEl.className = 'qpop'; onlinePopEl.setAttribute('role', 'dialog');
    drawPop(); document.body.appendChild(onlinePopEl);
    var r = b.getBoundingClientRect(), w = Math.min(380, innerWidth - 24);
    onlinePopEl.style.width = w + 'px'; onlinePopEl.style.left = Math.max(12, Math.min(r.right - w, innerWidth - w - 12)) + 'px'; onlinePopEl.style.top = (r.bottom + scrollY + 8) + 'px';
    onlinePopEl.onclick = function (ev) {
      var o = ev.target.closest('[data-o]'); if (!o) return; ev.stopPropagation();
      var op = o.getAttribute('data-o');
      if (op === 'logout' && !confirm('Log out? This PC goes offline and sends nothing until you log in again.')) return;
      onlineApi(op).then(function (s) { onlineState(s); if (op === 'logout') onlinePopClose(); }, function (err) { alert(err.message); });
    };
    onlineState();
  }
  document.addEventListener('click', function (e) { if (onlinePopEl && !onlinePopEl.contains(e.target) && e.target.id !== 'onl') onlinePopClose(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') onlinePopClose(); });
  root.addEventListener('focus', function () { if (inApp && here && document.getElementById('onl')) onlineState(); });   // back from the browser (Discord)
  // ---------- the menu (owner 2026-11-17: easier to find things): grouped by what you do. A group is a pill that opens its first page; its pages are the tab strip under the pills
  // with each page and a line on what it is for. Home = the logo; Settings = your name (top right).
  var GROUPS = [
    { id: 'drive', label: 'Drive', sub: 'Race Control', pages: [['rc', 'racecontrol.html', 'Race Control', 'The dashboard for your second screen: open it, views, theme, spectate, hotkeys']] },
    { id: 'analyse', label: 'Analyse', sub: 'Sessions, pace, laps', pages: [
      ['sessions', 'sessions.html', 'Sessions', 'Every session you drove: open one for its laps (V4: and the laps the app recorded); hide, give to a guest or delete result files'],
      ['pace', 'pace.html', 'Race Pace', 'Your race pace and best lap on every track and car, and your level against the alien times'],
      ['potential', 'potential.html', 'Improve', 'What to work on next: the tracks and turns where you lose the most'],
      ['lapview', 'lapview.html', 'Lap viewer', 'The laps the app recorded: speed, throttle, brake and line, turn by turn, against another lap']] },
    { id: 'plan', label: 'Plan', sub: 'Endurance plan, live', pages: [
      ['strategy', 'strategy.html', 'Endurance plan', 'Stints, virtual energy, tyres and drivers for an endurance race'],
      ['live', 'live.html', 'Live', 'The plan during the race: pit times on your clock, the energy target, damage']] },
    { id: 'team', label: 'Team', sub: 'Races, pace, members', pages: [['team', 'team.html', 'Team', 'Your team: its races, everyone\'s race pace, the members']] }
  ];
  function groupOf(active) { var s = { strategy: 'plan', live: 'plan' }[active]; if (s) return s; var g = GROUPS.filter(function (x) { return x.pages.some(function (p) { return p[0] === active; }); })[0]; return g ? g.id : ''; }
  var ICONS = {"drive":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><path d=\"M3.5 10.5 10 12M14 12l6.5-1.5M12 14v7\"/>","analyse":"<path d=\"M4 20V4M4 20h16\"/><path d=\"m7 15 4-4 3 3 5-6\"/>","plan":"<path d=\"M5 21V4M5 4h11l-2 4 2 4H5\"/>","team":"<circle cx=\"9\" cy=\"8\" r=\"3\"/><path d=\"M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6\"/><circle cx=\"17\" cy=\"9\" r=\"2.5\"/><path d=\"M16 14.2c2.8.4 5 2.8 5 5.8\"/>"};   // line icons (design system, 24 grid), drawn in the pill's colour
  function menuHtml(active) {
    var on = groupOf(active);
    return '<nav class="nav groups" aria-label="Menu">' + GROUPS.map(function (g) {
      var cls = 'ng' + (g.id === on ? ' on' : ''), inner = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[g.id] || '') + '</svg><b>' + g.label + '</b><small>' + g.sub + '</small>';
      return '<a class="' + cls + '" href="' + g.pages[0][1] + '">' + inner + '</a>';
    }).join('') + '</nav>';
  }
  // the pages of the group you are in, as one tab strip under the pills (a group with one page shows none)
  function subNavHtml(active) {
    var g = GROUPS.filter(function (x) { return x.id === groupOf(active); })[0]; if (!g || g.pages.length < 2) return '';
    return '<div class="hdr-sub"><span class="seg">' + g.pages.map(function (p) { return '<a class="segl' + (p[0] === active ? ' on' : '') + '" href="' + p[1] + '" title="' + esc(p[3]) + '">' + esc(p[2]) + '</a>'; }).join('') + '</span></div>';
  }

  // ---------- "?" explanations (owner 2026-11-17): a label with data-h="key" gets a small ? button; a click shows what the term means, in plain words ----------
  var HELP = {
    level: ['Your level', 'Your average clean race lap against the alien race pace of the LMU laptimes sheet, on the same track in the same class. +1.9 % means 1.9 % slower than the aliens. The steps: Alien (up to +0.5 %), Competitive (up to +1.5 %), Good (up to +3.5 %), Midpack (up to +5.5 %), Tail-ender (up to +6.5 %), Offline (more). The sheet assumes you are consistent.'],
    hot: ['Qualifying level', 'Your fastest lap against the alien hotlap of the sheet (their qualifying time), on the same track and class.'],
    ve: ['Virtual energy (VE)', 'The game\'s energy limit for Hypercars, LMP2 and GT3 in endurance races: the percentage you may use per stint. 3.85 % a lap means about 26 laps before you have to stop. Using less a lap (lifting earlier, saving) makes the stint longer but each lap a little slower.'],
    stint: ['Stint', 'The laps between two pit stops, usually with one driver. A stint ends with the in-lap and the next one begins with the out-lap.'],
    pitloss: ['Pit stop time lost', 'How much longer the in-lap and out-lap take than two normal laps: driving through the pit lane plus standing still for energy, tyres and driver swaps.'],
    push: ['Last stint push', 'In the last stint there is no next stint to save energy for: you can use more VE per lap and drive faster, as long as it lasts to the flag.'],
    clean: ['Clean laps', 'Laps that count for your pace: not the first lap, no pit lap, and not much slower than your usual (traffic, a mistake, yellow flags are left out).']
  };
  var pop = null;
  function helpClose() { if (pop) { pop.remove(); pop = null; } }
  function helpWire() {
    [].forEach.call(document.querySelectorAll('[data-h]'), function (el) {
      if (el.querySelector(':scope > .qhelp')) return; var k = el.getAttribute('data-h'); if (!HELP[k]) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'qhelp'; b.textContent = '?'; b.setAttribute('aria-label', 'What is ' + HELP[k][0] + '?'); b.setAttribute('data-help', k);
      el.appendChild(b);
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-help]');
    if (!b) { if (pop && !pop.contains(e.target)) helpClose(); return; }
    e.preventDefault(); e.stopPropagation(); helpClose();
    var t = HELP[b.getAttribute('data-help')]; if (!t) return;
    pop = document.createElement('div'); pop.className = 'qpop'; pop.setAttribute('role', 'note');
    pop.innerHTML = '<b>' + esc(t[0]) + '</b><span>' + esc(t[1]) + '</span><button type="button" class="btn">Got it</button>';
    document.body.appendChild(pop);
    var r = b.getBoundingClientRect(), w = Math.min(360, innerWidth - 24), x = Math.min(Math.max(12, r.left - 20), innerWidth - w - 12);
    pop.style.width = w + 'px'; pop.style.left = x + 'px'; pop.style.top = (r.bottom + scrollY + 8) + 'px';
    pop.querySelector('button').onclick = helpClose;
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') helpClose(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', helpWire); else setTimeout(helpWire, 0);
  // the app version and, when a newer one is out, the Update button (UpdateService.cs: download, swap, restart). A dev build says "dev" and never updates.
  // a click on the version: look for a new version now ("checking...", then the Update button or "up to date" for a few seconds)
  var updTimer = null, updAsked = 0;
  function update(post) {
    var u = document.getElementById('upd'); if (!u) return;
    json('api/update' + (post ? '?do=' + post : ''), post ? { method: 'POST' } : undefined).then(function (s) {
      var v = 'v' + s.current, html = '', soon = 60000; remember('pw-ver', v + (s.enabled ? '' : ' dev'));
      if (s.state === 'available') html = '<button class="btn lime" id="updGo" title="' + esc(s.notes || 'A new version is out') + '">Update to v' + esc(s.latest) + '</button>';
      else if (s.state === 'downloading') { html = '<span class="muted">Downloading update ' + Math.round(s.progress * 100) + '%</span>'; soon = 1000; }
      else if (s.state === 'ready') html = '<span class="muted">Restarting...</span>';
      else if (s.state === 'error') html = '<span class="upd-err" title="' + esc(s.error) + '">Update failed</span> <button class="btn" id="updRetry">Try again</button>';
      else if (s.enabled && updAsked && Date.now() - updAsked < 4000) { html = '<span class="faint">' + esc(v) + ' · checking...</span>'; soon = 1000; }
      else if (s.enabled && updAsked && Date.now() - updAsked < 9000) { html = '<span class="faint">' + esc(v) + ' · up to date</span>'; soon = 1000; }
      else html = s.enabled ? '<button class="upd-v" id="updCheck" title="Check for updates now">' + esc(v) + '</button>' : '<span class="faint" title="Dev build: does not update itself">' + esc(v) + ' dev</span>';
      if (u._h !== html) { u.innerHTML = html; u._h = html; }
      var go = document.getElementById('updGo'), re = document.getElementById('updRetry');
      if (go) go.onclick = function () { if (confirm('Update My LMU Hub to v' + s.latest + '?\n\n' + (s.notes ? 'What is new since your version (v' + s.current + '):\n\n' + s.notes + '\n\n' : '') + 'The app downloads it and restarts (your settings and layouts stay).')) update('install'); };
      if (re) re.onclick = function () { update('check'); setTimeout(function () { update(); }, 3000); };
      var ck = document.getElementById('updCheck'); if (ck) ck.onclick = function () { updAsked = Date.now(); update('check'); };
      clearTimeout(updTimer); updTimer = setTimeout(function () { update(); }, soon);
    }, function () { clearTimeout(updTimer); updTimer = setTimeout(function () { update(); }, 60000); });
  }
  // the hub's theme ('' = dark, 'light'; the old lime / teal / navy become dark, daylight becomes light): saved in this browser / the app's WebView; the page's <head> applies it before drawing (no flash)
  var HUB_THEMES = [['', 'Theme: Dark'], ['light', 'Theme: Light']];
  function hubTheme() { try { var t0 = localStorage.getItem('pw-hub-theme') || '', t = t0 === 'daylight' || t0 === 'light' ? 'light' : ''; if (t !== t0) localStorage.setItem('pw-hub-theme', t); return t; } catch (e) { return ''; } }
  function applyHubTheme() {
    var t = hubTheme(); if (t) document.documentElement.setAttribute('data-hub-theme', t); else document.documentElement.removeAttribute('data-hub-theme');
    // in the app: the window's title bar in this theme's card colour, the title and the line round the window in its accent (MainWindow.OnMessage)
    var w = root.chrome && root.chrome.webview, cs = root.getComputedStyle ? getComputedStyle(document.documentElement) : null;
    if (w && w.postMessage && cs) { try { var acc = cs.getPropertyValue('--accent-text').trim(); w.postMessage({ titleBar: cs.getPropertyValue('--card').trim(), titleText: acc, titleBorder: acc }); } catch (e) {} }
  }
  applyHubTheme();
  // the header stays put between pages (owner 2026-11-17: everything moved a little when switching tabs): your name and the version are remembered and
  // drawn at once; when they are confirmed it is the same text, so nothing shifts
  function remembered(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function remember(k, v) { try { if (v) localStorage.setItem(k, v); } catch (e) {} }
  function setWho(name) {
    var w = document.getElementById('who'); if (!w) return; if (name) remember('pw-who', name);
    w.querySelector('span').textContent = name ? name.trim().charAt(0).toUpperCase() : '?'; w.querySelector('em').textContent = name || 'Your names';
  }

  // guest mode (Guests.cs): a friend drives on your rig under YOUR game account, so only the time tells his laps from yours. While it is on, every page
  // shows only his data (and nothing of it ever goes into yours); afterwards keep it hidden, or delete it (his result files to the Recycle Bin).
  function guestState() {
    if (!inApp) return;
    json('api/guest').then(function (g) {
      var b = document.getElementById('guestBtn'); if (!b) return;
      b.hidden = !g.current; b.textContent = g.current ? 'Guest: ' + g.current : '';
      b.title = g.current ? 'Guest mode is on: these pages show ' + g.current + '\'s laps, not yours. Click to switch it off (Settings).' : '';
    }, function () {});
  }
  function guestPanel(p) {
    p.hidden = false; p.innerHTML = '<div class="muted">Loading...</div>';
    if (!inApp) { p.innerHTML = '<div class="muted">Open the hub in the app for guest mode.</div>'; return; }
    function act(q) { return fetch('api/guest?' + q, { method: 'POST' }).then(function (r) { if (!r.ok) throw new Error(r.status); }); }
    function done() { location.reload(); }
    json('api/guest').then(function (g) {
      var h = '';
      if (g.current) {
        h = '<div class="pop-h">Guest mode: ' + esc(g.current) + '</div><div class="muted" style="margin-bottom:12px">On since ' + esc(F.wallClock(g.since * 1000)) + '. Everything driven now is ' + esc(g.current) +
          '\'s: these pages show only his laps, and none of it goes into yours.<br><br>A session\'s result file is written when the session ENDS: switch off after his last session has ended (back in the game\'s menu).</div>' +
          (here ? '<div class="bar" style="flex-wrap:wrap;gap:8px"><button class="btn" id="gStop">Stop: keep his data (hidden from you)</button><button class="btn" id="gDel">Stop and delete his data</button></div>' : '<div class="faint">Switch it on the PC the app runs on.</div>');
      } else {
        h = '<div class="pop-h">Guest driver</div><div class="muted" style="margin-bottom:12px">A friend drives on your rig? He drives under your game account, so the app tells his laps from yours by the time: switch this on when he sits down.' +
          ' Until you switch it off, the app shows his laps (Race Pace, Improve, best lap ever, segments) and keeps them out of yours.</div>' +
          (here ? '<div class="bar" style="gap:8px"><input class="input" id="gName" placeholder="His name" maxlength="40" style="min-width:0;flex:1"><button class="btn lime" id="gStart">Start</button></div>' : '<div class="faint">Switch it on the PC the app runs on.</div>');
      }
      var old = (g.guests || []).filter(function (x) { return x.name !== g.current; });
      // an earlier guest keeps his profile (his result files, segments, best laps): "Drive again" switches guest mode on for him, his data carries on
      if (old.length) h += '<div class="pop-h" style="margin-top:16px">Earlier guests (hidden from you)</div><div class="pop-list">' + old.map(function (x) {
        return '<div class="pop-row" style="cursor:default"><span>' + esc(x.name) + '</span><small>' + esc(F.day(x.from)) + ' · ' + x.files + ' result files</small>' +
          (here ? '<button class="btn lime" data-again="' + esc(x.name) + '" style="padding:4px 10px">Drive again</button><button class="btn" data-del="' + esc(x.name) + '" style="padding:4px 10px">Delete</button>' : '') + '</div>';
      }).join('') + '</div>';
      p.innerHTML = h;
      function del(name) { return confirm('Delete everything of ' + name + '?\n\nHis result files (from his time at the wheel) go to the Recycle Bin, his segments are removed. Your own data stays.') ? act('do=delete&name=' + encodeURIComponent(name)) : Promise.reject(); }
      var s = document.getElementById('gStart'), st = document.getElementById('gStop'), d = document.getElementById('gDel');
      if (s) s.onclick = function () { var n = document.getElementById('gName').value.trim(); if (n) act('do=start&name=' + encodeURIComponent(n)).then(done, function () {}); };
      if (st) st.onclick = function () { act('do=stop').then(done, function () {}); };
      if (d) d.onclick = function () { var n = g.current; del(n).then(done, function () {}); };
      [].forEach.call(p.querySelectorAll('[data-again]'), function (b) { b.onclick = function () { act('do=start&name=' + encodeURIComponent(b.getAttribute('data-again'))).then(done, function () {}); }; });
      [].forEach.call(p.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { del(b.getAttribute('data-del')).then(done, function () {}); }; });
    }, function () { p.innerHTML = '<div class="muted">Could not load guest mode.</div>'; });
  }

  // the game's state every 3 s (cheap: the last message the dashboard got). cb(state or null). The header line shows LIVE + track + session.
  function live(cb) {
    function tick() {
      if (!inApp) { show(null); return; }
      json('api/state').then(show, function () { show(null); });
    }
    function show(s) {
      var on = !!(s && s.standings), r = document.getElementById('liveRule');
      if (r) { r.className = 'rule' + (on ? ' live' : ''); r.textContent = on ? 'live · ' + ((s.track && s.track.name) || '') + (s.top && s.top.session >= 0 ? ' · ' + F.sessionName(s.top.session).toLowerCase() : '') : 'game not running'; }
      if (cb) cb(on ? s : null);
    }
    tick(); setInterval(tick, 3000);
  }

  // the Race Pace data (api/pace). While the app is still reading result files: progress(info) every second, then done(info with sessions).
  // grey placeholders ([data-load], hub.css) stand in for a page's main blocks until its data is there; then body.loaded (also after 8 s at the latest)
  function loaded() { document.body.classList.add('loaded'); }
  setTimeout(loaded, 8000);
  function loadPace(progress, done) {
    var d0 = done; done = function (x) { d0(x); loaded(); };
    if (!inApp) { done({ error: 'Open this page in the app to read your result files.', sessions: [], names: [], candidates: [] }); return; }
    json('api/pace?light=1').then(function (i) {
      if (i.scanning) { progress(i); setTimeout(function () { loadPace(progress, done); }, 1000); }
      else json('api/pace').then(function (d) { done(d); shareMine(d); }, function (e) { done({ error: String(e), sessions: [], names: [], candidates: [] }); });
    }, function (e) { done({ error: String(e), sessions: [], names: [], candidates: [] }); });
  }

  // your race pace to each of your teams (owner 2026-11-16: a team showed only a team-mate's pace; it was sent only from the Team tab): per track + car (the
  // Team tab's sheet), sent when it changed, or when the team has none of yours on the server (a lost one comes back). A team with sharing off answers
  // { off: true } (TeamClient) and gets nothing.
  function teamApi(op, body) { return fetch('api/team?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(r.status); return j; }); }); }
  function shareTeams(sessions) {
    var M = P.paceMath; if (!M) return;
    var rows = M.groups(sessions.filter(function (s) { return !s.live; })).slice(0, 400).map(function (g) {
      var c = M.combine(g.sessions, 0.05, ['Race']).dry;
      return { track: g.track, car: g.car, cls: g.cls || '', best: c.best || 0, optimal: c.optimal || 0, pace: c.clean >= 3 ? c.pace : 0, sd: c.clean >= 3 && c.sd > 0 ? c.sd : 0, clean: c.clean || 0, laps: c.laps || 0, last: g.last };
    }).filter(function (r) { return r.track && r.car && r.laps > 0 && r.last > 1400000000; });
    if (!rows.length) return;
    var sig = JSON.stringify(rows), h = String(sig.length) + ':' + sig.slice(-200);
    teamApi('status').then(function (st) {
      ((st && st.member && st.me && st.me.teams) || []).forEach(function (t) {
        var k = 'pw-team-pace-' + t.id, old = null; try { old = localStorage.getItem(k); } catch (e) {}
        teamApi('pace', { team: t.id }).catch(function () { return []; }).then(function (have) {
          var mine = (have || []).some(function (p) { return p.me; });
          if (old === h && mine) return;
          return teamApi('sharePace', { team: t.id, rows: rows }).then(function (r) { if (r && !r.off) try { localStorage.setItem(k, h); } catch (e) {} });
        }).catch(function () {});
      });
    }, function () {});
  }

  // My stats on the website (2026-11-16): the Race Pace page's overview (pace.js, its default view: race sessions, all time, current game version), one row
  // per track (every layout its own track) and class, with the alien race pace and hotlap of the reference sheet; the car = your fastest car there.
  // Sent to the team server only when it changed (Settings: on by default; only you see it there).
  // Not while a guest drives (the pages then show his files). Pages without the pace maths (pace-ref.js, pace-math.js) send nothing.
  var mineBusy = false;
  function shareMine(data) {
    var R = P.paceRef, M = P.paceMath;
    if (!inApp || mineBusy || !R || !M || !data || !data.sessions || !data.sessions.length) return;
    mineBusy = true;
    Promise.all([json('api/guest').catch(function () { return {}; }), json('api/reference').catch(function () { return null; })]).then(function (a) {
      if (a[0] && a[0].current) return;
      var ref = a[1] && a[1].csv ? R.parse(a[1].csv) : {};
      var refFor = function (s, cls) { var t = ref[R.trackName(s.track, s.layout)], c = R.className(cls); return t && c ? t[c] || null : null; };
      var all = data.sessions, cur = null;
      all.forEach(function (s) { var m = R.major(s.version); if (m && (!cur || m > cur)) cur = m; });
      var list = all.filter(function (s) { var rf = refFor(s, s['class']); return !R.isOld(s.version, rf && rf.patch, cur); });
      var by = function (l, kf) { var m = {}, out = []; l.forEach(function (s) { var k = kf(s); if (!m[k]) { m[k] = { key: k, sessions: [], last: 0, laps: 0 }; out.push(m[k]); } m[k].sessions.push(s); m[k].last = Math.max(m[k].last, s.time); m[k].laps += s.laps.length; }); return out; };
      var tracks = by(list, function (s) { return R.trackKey(s.track, s.layout); }), per = {};
      tracks.forEach(function (t) { var s0 = t.sessions[t.sessions.length - 1]; t.base = R.trackName(s0.track, s0.layout) || s0.track; t.layout = s0.layout; per[t.base] = (per[t.base] || 0) + 1; });
      var rows = [];
      tracks.forEach(function (t) {
        var name = per[t.base] > 1 && t.layout ? t.base + ' · ' + R.variantLabel(t.base, t.layout) : t.base;
        by(t.sessions, function (s) { return s['class']; }).forEach(function (c) {
          var d = M.combine(c.sessions, 0.05, ['Race']).dry, rf = refFor(c.sessions[0], c.key), bc = null;
          by(c.sessions, function (s) { return s.car; }).forEach(function (k) { k.best = M.combine(k.sessions, 0.05, ['Race']).dry.best; if (k.best && (!bc || k.best < bc.best)) bc = k; });
          var nc = {}; c.sessions.forEach(function (s) { nc[s.car] = 1; });
          rows.push({ track: name.slice(0, 80), car: (bc ? bc.key : c.sessions[0].car || '?').slice(0, 80), cls: c.key || '', best: d.best || 0, optimal: d.optimal || 0, pace: d.pace || 0, sd: d.sd > 0 ? d.sd : 0,
                      clean: d.clean || 0, laps: c.laps, last: c.last, refPace: rf && rf.race && rf.race[0] > 0 ? rf.race[0] : 0, refHot: rf && rf.hot > 0 ? rf.hot : 0, sessions: c.sessions.length, cars: Object.keys(nc).length });
        });
      });
      rows = rows.filter(function (r) { return r.track && r.car && r.laps > 0 && r.last > 1400000000; }).sort(function (a, b) { return b.last - a.last; }).slice(0, 400);
      var sig = JSON.stringify(rows), h = sig.length + ':' + sig.slice(-300), old2 = null;
      try { old2 = localStorage.getItem('pw-my-pace'); } catch (e) {}
      shareTeams(data.sessions);                                                        // your race pace to your teams too (below)
      if (old2 === h) return;
      return fetch('api/team?op=myPace', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify({ rows: rows }) }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { if (r.ok && !j.off) try { localStorage.setItem('pw-my-pace', h); } catch (e) {} });
      });
    }).catch(function () {}).then(function () { mineBusy = false; });
  }

  // keeps a page's Race Pace data up to date: every 5 s a tiny check of the change number (gen: a new / changed result file, other names, a lap you just
  // drove); only when it changed is the whole data loaded again and done(info) called. Nothing while the page is hidden (minimised / another tab).
  function watchPace(gen, done) {
    if (!inApp) return;
    setInterval(function () {
      if (document.hidden) return;
      json('api/pace?light=1').then(function (i) {
        if (i.scanning || i.gen === gen) return;
        gen = i.gen; json('api/pace').then(done, function () {});
      }, function () {});
    }, 5000);
  }

  function setTheme(t) { try { localStorage.setItem('pw-hub-theme', t || ''); } catch (e) {} applyHubTheme(); }
  // ---------- charts (inline SVG at the container's width; hover = tooltip in the page's #tip; Race Pace and Sessions) ----------
  function tipEl() { return document.getElementById('tip'); }
  function showTip(e, html) { var tip = tipEl(); if (!tip) return; tip.innerHTML = html; tip.style.display = 'block'; var x = e.clientX + 14, y = e.clientY + 14; if (x + tip.offsetWidth > innerWidth - 8) x = e.clientX - tip.offsetWidth - 14; if (y + tip.offsetHeight > innerHeight - 8) y = e.clientY - tip.offsetHeight - 14; tip.style.left = x + 'px'; tip.style.top = y + 'px'; }
  function hideTip() { var tip = tipEl(); if (tip) tip.style.display = 'none'; }
  // marks: [{ x, y, r, color, tip, kind: 'dot' | 'bar' }], lines: [{ pts: [[x, y]], color }]; y0..y1 = value range (clipped), fmtY, ticksX: [[x, label]]
  function chart(el, o) {
    var W = Math.max(300, el.clientWidth || 600), Hh = o.h || 240, L = 14 + 7 * Math.max(o.fmtY(o.y0).length, o.fmtY(o.y1).length), R_ = 12, T = 10, B = 26, iw = W - L - R_, ih = Hh - T - B;   // room for the longest axis label
    function sx(x) { return L + (o.x1 > o.x0 ? (x - o.x0) / (o.x1 - o.x0) : 0.5) * iw; }
    function sy(y) { y = Math.max(o.y0, Math.min(o.y1, y)); return T + (1 - (y - o.y0) / (o.y1 - o.y0)) * ih; }
    var s = '<svg class="chart" width="' + W + '" height="' + Hh + '" viewBox="0 0 ' + W + ' ' + Hh + '">';
    for (var i = 0; i <= 4; i++) { var v = o.y0 + (o.y1 - o.y0) * i / 4, y = sy(v); s += '<line class="ax" x1="' + L + '" x2="' + (W - R_) + '" y1="' + y + '" y2="' + y + '"/><text class="axt" x="' + (L - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + esc(o.fmtY(v)) + '</text>'; }
    (o.ticksX || []).forEach(function (t) { s += '<text class="axt" x="' + sx(t[0]) + '" y="' + (Hh - 6) + '" text-anchor="middle">' + esc(t[1]) + '</text>'; });
    (o.lines || []).forEach(function (l) { if (l.pts.length > 1) s += '<polyline class="ln" style="stroke:' + l.color + '" points="' + l.pts.map(function (p) { return sx(p[0]).toFixed(1) + ',' + sy(p[1]).toFixed(1); }).join(' ') + '"/>'; });
    o.marks.forEach(function (m, k) {
      if (m.kind === 'bar') {
        var bw = Math.max(2, iw / o.marks.length - 2), x = sx(m.x) - bw / 2, y = sy(m.y), base = T + ih;
        s += '<rect data-k="' + k + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, base - y).toFixed(1) + '" rx="' + Math.min(4, bw / 2) + '" style="fill:' + m.color + '"/>';
      } else s += '<circle data-k="' + k + '" cx="' + sx(m.x).toFixed(1) + '" cy="' + sy(m.y).toFixed(1) + '" r="' + (m.r || 5) + '" style="fill:' + m.color + ';stroke:var(--card);stroke-width:2;cursor:' + (o.click ? 'pointer' : 'default') + '"/>';
    });
    el.innerHTML = s + '</svg>';
    var svg = el.firstChild;
    svg.onmousemove = function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (k === null) hideTip(); else showTip(e, o.marks[k].tip); };
    svg.onmouseleave = hideTip;
    svg.onclick = function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (k !== null && o.click) o.click(o.marks[k]); };
  }
  P.hub = { online: onlineApi, onlineState: onlineState, onlinePop: onlinePop, loaded: loaded, helpWire: helpWire, esc: esc, json: json, header: header, setWho: setWho, guestPanel: guestPanel, themes: HUB_THEMES, theme: hubTheme, setTheme: setTheme, live: live, openRaceControl: openRaceControl, inApp: inApp, loadPace: loadPace, watchPace: watchPace, chart: chart };
})(typeof window !== 'undefined' ? window : globalThis);
