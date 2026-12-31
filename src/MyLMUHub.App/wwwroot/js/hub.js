// My LMU Hub pages: the shared header (logo, live line, menu, your name) and small helpers.
// Race Control opens as its own app window (POST api/open) so it can sit full screen on another monitor; outside the app (index.html opened from disk) it is a link.
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {}, F = P.format;
  var inApp = /^https?:/.test(location.protocol);

  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function json(url, opt) { return fetch(url, opt).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function ok(r) { if (!r.ok) throw new Error(r.status); return r; }                       // a refused save is not "Saved"
  // a saved file of yours: null = nothing saved yet (404); any other problem rejects, so a page never saves an empty start over your data
  function saved(url) { return json(url).catch(function (e) { if (e.message === '404') return null; throw e; }); }
  var here = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);              // false = opened from another PC on the network
  function openRaceControl() { if (inApp && here) fetch('api/open?what=racecontrol', { method: 'POST' }); else location.href = 'index.html'; }

  function header(active) {
    var h = document.getElementById('hdr');
    h.className = 'hdr';
    h.innerHTML = '<div class="hdr-main"><a class="brand" href="home.html"><img src="assets/logo.svg" alt=""><b><i>my</i>lmu<i>hub</i></b></a>' +
      menuHtml(active) + '<span class="hdr-gap"></span>' +
      '<div class="rule" id="liveRule">&hellip;</div>' + GAME +
      '<span class="upd" id="upd">' + (remembered('pw-ver') ? '<span class="faint">' + esc(remembered('pw-ver')) + '</span>' : '') + '</span>' +
      '<button class="dsc" id="dsc" type="button" title="Help and community on Discord" aria-label="Help and community on Discord"><svg viewBox="0 0 24 24" aria-hidden="true">' + DISCORD + '</svg></button>' +
      // guest mode: switched on Settings; here only a badge while it is on (owner 2026-11-16: a cleaner header)
      '<a class="btn lime" id="guestBtn" href="settings.html#guest" hidden></a>' +
      // your name: the Settings page (driver names, team server, phone, theme; owner 2026-11-16: one place instead of popups and lists in the header)
      // Online (B3): dot + Offline / Online; a click opens the small pop-up (onlinePop). Only on the PC the app runs on.
      (inApp && here ? '<button class="onl' + (remembered('pw-online') ? ' on' : '') + '" id="onl" type="button">' + (remembered('pw-online') ? 'Online' : 'Offline') + '</button>' : '') +
      '<a class="who' + (active === 'settings' ? ' on' : '') + '" id="who" href="settings.html" title="Settings: your names, online, theme"><span>' + esc(remembered('pw-who') ? remembered('pw-who').trim().charAt(0).toUpperCase() : '?') + '</span><em>' + esc(remembered('pw-who') || 'Your names') + '</em><u><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>Settings</u></a></div>';
    gameWire(active); guestState(); live();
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
    onlinePopEl.style.position = 'fixed';                                                          // its button is in the header, which stays while the page scrolls
    onlinePopEl.style.width = w + 'px'; onlinePopEl.style.left = Math.max(12, Math.min(r.right - w, innerWidth - w - 12)) + 'px'; onlinePopEl.style.top = (r.bottom + 8) + 'px';
    onlinePopEl.onclick = function (ev) {
      var o = ev.target.closest('[data-o]'); if (!o) return; ev.stopPropagation();
      var op = o.getAttribute('data-o');
      var run = function () { onlineApi(op).then(function (s) { onlineState(s); if (op === 'logout') onlinePopClose(); }, function (err) { MyLMUHub.dialog.alert(err.message); }); };
      if (op === 'logout') MyLMUHub.dialog.confirm('Log out? This PC goes offline and sends nothing until you log in again.', { title: 'Log out', ok: 'Log out', danger: true }).then(function (y) { if (y) run(); }); else run();
    };
    onlineState();
  }
  document.addEventListener('click', function (e) { if (onlinePopEl && !onlinePopEl.contains(e.target) && e.target.id !== 'onl') onlinePopClose(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') onlinePopClose(); });
  root.addEventListener('focus', function () { if (inApp && here && document.getElementById('onl')) onlineState(); });   // back from the browser (Discord)
  // ---------- the menu (owner 2026-12-22, DESIGN.md section 7, version A): one row, every place its own word, an orange line under where you are. Settings = your name (top right).
  var MENU = [
    ['home', 'home.html', 'Home', 'Your last week, recent sessions and what is new'],
    ['rc', 'racecontrol.html', 'Race Control', 'The dashboard for your second screen: open it, views, theme, spectate, hotkeys'],
    ['sessions', 'sessions.html', 'Sessions', 'Every session you drove: pick one for its laps and where you lost time'],
    ['tracks', 'tracks.html', 'Tracks', 'Your level, pace and place on every track, most to gain first'],
    ['strategy', 'strategy.html', 'Strategy', 'Plan an endurance race, and follow the plan during it'],
    ['team', 'team.html', 'Team', 'Your team: its races, everyone\'s race pace, the members']
  ];
  var UNDER = { live: 'strategy' };   // pages without a word of their own
  function menuHtml(active) {
    var on = UNDER[active] || active;
    return '<nav class="nav" aria-label="Menu">' + MENU.map(function (p) {
      return '<a data-page="' + p[0] + '"' + (p[0] === on ? ' class="on" aria-current="page"' : '') + ' href="' + p[1] + '" title="' + esc(p[3]) + '">' + p[2] + '</a>';
    }).join('') + '</nav>';
  }
  // while the game is in a session the game line is a small menu, and while it is YOUR car the live laps button lights up next to it (live() below shows them)
  var GAME = '<details class="gm" id="gameMenu" hidden><summary><span id="gameText"></span></summary><div class="gm-pop"><button type="button" id="gameRc"><b>Race Control</b><small>the dashboard on your second screen</small></button>' +
    '<a href="live.html"><b>Strategy during the race</b><small>pit times, energy target, damage</small></a></div></details>' +
    '<a class="live-laps" id="liveBtn" href="sessions.html#live=1" title="Every lap you finish, against your fastest" hidden>Live laps</a>';
  function gameWire(active) {
    var m = document.getElementById('gameMenu');
    document.getElementById('gameRc').onclick = function () { m.open = false; openRaceControl(); };
    document.addEventListener('click', function (e) { if (m.open && !m.contains(e.target)) m.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') m.open = false; });
  }

  // ---------- "?" explanations (owner 2026-11-17): a label with data-h="key" gets a small ? button; a click shows what the term means, in plain words ----------
  var HELP = {
    level: ['Your level', 'Your average clean race lap against the alien race pace of the LMU laptimes sheet, on the same track in the same class. +1.9 % means 1.9 % slower than the aliens. The steps: Alien (up to +0.5 %), Competitive (up to +1.5 %), Good (up to +3.5 %), Midpack (up to +5.5 %), Tail-ender (up to +6.5 %), Offline (more). The sheet assumes you are consistent.'],
    hot: ['Qualifying level', 'Your fastest lap against the alien hotlap of the sheet (their qualifying time), on the same track and class.'],
    ve: ['Virtual energy (VE)', 'The game\'s energy limit for Hypercars, LMP2 and GT3 in endurance races: the percentage you may use per stint. 3.85 % a lap means about 26 laps before you have to stop. Using less a lap (lifting earlier, saving) makes the stint longer but each lap a little slower.'],
    stint: ['Stint', 'The laps between two pit stops, usually with one driver. A stint ends with the in-lap and the next one begins with the out-lap.'],
    pitloss: ['Pit stop time lost', 'How much longer the in-lap and out-lap take than two normal laps: driving through the pit lane plus standing still for energy, tyres and driver swaps.'],
    push: ['Last stint push', 'In the last stint there is no next stint to save energy for: you can use more VE per lap and drive faster, as long as it lasts to the flag.'],
    names: ['Names you race under', 'Tick every name you race under, online and offline. Your sessions, your tracks and your team\'s race pace count only the laps of these names. A tick is saved at once.'],
    folder: ['Results folder', 'Where the game writes a file after every session. The app finds it through Steam; only type it yourself when that goes wrong. Empty = find it again.'],
    livesend: ['Live sessions', 'While you drive, a short summary (track, car, lap, position) goes to your teams every 30 s. Only while a team-mate watches you do your car\'s own numbers (tyres, fuel, VE, damage, lap times) go every 2 s. Kept on the server only while you drive. Team events = only sessions of an event with a race of 2 h or more.'],
    links: ['Shared laps', 'Share on an open lap makes a link that anyone can open for 3 days, without a login. Stop sharing deletes it at once.'],
    guestmode: ['Guest driver', 'A friend on your rig drives under your game account, so the app tells those laps from yours by the time. Until you stop it, the app shows only your guest\'s laps and keeps them out of yours. Stop it after the last session has ended.'],
    recorder: ['Lap recorder', 'While you drive, every lap is saved with its line, speed, throttle, brake, steering, gear and RPM, about 30 readings a second. It stays on this PC.'],
    files: ['Result files', 'Every result file with laps under your names. Did someone else drive on your rig without guest mode? Tick those files, then hide them, give them to a guest or delete them (they go to the Recycle Bin). Sessions, Tracks and Home follow at once.'],
    stintlaps: ['Laps a stint', 'The fuel widget (VE goal: Live) works out from it whether your energy lasts at your average use, and says PUSH, ON TARGET or LIFT. With two hotkeys you change it by a lap while you drive.'],
    hotkeys: ['Hotkeys', 'Click Set, then press a key (letters, digits, F1 to F24 or the number pad, with Ctrl, Alt or Shift) or a button on your wheel, button box or gamepad. The game still gets that key too, so pick one that does nothing there, such as Ctrl+Alt+1. They work while the dashboard is open.'],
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
    e.preventDefault(); e.stopPropagation(); var again = pop && pop._of === b; helpClose(); onlinePopClose(); if (again) return;   // the same "?" once more: closed
    var t = HELP[b.getAttribute('data-help')]; if (!t) return;
    pop = document.createElement('div'); pop.className = 'qpop'; pop.setAttribute('role', 'note'); pop._of = b;
    pop.innerHTML = '<b>' + esc(t[0]) + '</b><span>' + esc(t[1]) + '</span><button type="button" class="btn">Got it</button>';
    document.body.appendChild(pop);
    var r = b.getBoundingClientRect(), w = Math.min(360, innerWidth - 24), x = Math.min(Math.max(12, r.left - 20), innerWidth - w - 12);
    pop.style.width = w + 'px'; pop.style.left = x + 'px';
    // under the "?", above it when there is no room below
    var h = pop.offsetHeight, y = r.bottom + 8, free = headerEnd() + 8; if (y + h > innerHeight - 8) { y = r.top - 8 - h; pop.style.transformOrigin = 'bottom left'; }
    pop.style.top = Math.max(free, Math.min(y, innerHeight - 8 - h)) + scrollY + 'px';
    pop.querySelector('button').onclick = helpClose;
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') helpClose(); });
  // ---------- keyboard: rows, cards and links that only have a click handler. Tab reaches them (a list = one stop, then arrow up / down), Enter / Space = a click ----------
  var CLICKS = '.click, .back, a:not([href])';
  function keyable() {
    document.querySelectorAll('body :is(' + CLICKS + '):not([tabindex])').forEach(function (e) {
      var row = e.tagName === 'TR', p = e.previousElementSibling;
      e.tabIndex = row && p && p.matches('tr.click') ? -1 : 0; if (!row) e.setAttribute('role', 'button');
    });
  }
  new MutationObserver(keyable).observe(document.documentElement, { childList: true, subtree: true }); keyable();
  document.addEventListener('keydown', function (e) {
    var t = e.target; if (e.ctrlKey || e.altKey || e.metaKey || !t.matches || !t.matches(CLICKS)) return;
    var step = t.tagName === 'TR' && { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key];
    if (step) { e.preventDefault(); do t = t[step]; while (t && !t.matches('tr.click')); if (t) t.focus(); return; }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    // a click often draws the list again: the same row keeps the focus (found by its data- value)
    var host = t.closest('[id]:not(tr)'), a = Array.prototype.filter.call(t.attributes, function (x) { return /^data-/.test(x.name); })[0];
    t.click(); keyable();
    if (!t.isConnected && host && a) { var n = document.querySelector('#' + host.id + ' [' + a.name + '="' + CSS.escape(a.value) + '"]'); if (n) n.focus(); }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', helpWire); else setTimeout(helpWire, 0);
  // the app version and, when a newer one is out, the Update button (UpdateService.cs: download, swap, restart). The DEV app (Channel.cs) shows a DEV pill; it updates only from dev pre-releases.
  // a click on the version: look for a new version now ("checking...", then the Update button or "up to date" for a few seconds)
  var updTimer = null, updAsked = 0;
  function checkNow() { updAsked = Date.now(); update('check'); }
  function update(post) {
    var u = document.getElementById('upd'); if (!u) return;
    json('api/update' + (post ? '?do=' + post : ''), post ? { method: 'POST' } : undefined).then(function (s) {
      var v = 'v' + s.current, html = '', soon = 60000; remember('pw-ver', v + (s.dev ? ' DEV' : ''));
      if (s.state === 'available') html = '<button class="btn lime" id="updGo" title="' + esc(s.notes || 'A new version is out') + '">Update to v' + esc(s.latest) + '</button>';
      else if (s.state === 'downloading') { html = '<span class="muted">Downloading update ' + Math.round(s.progress * 100) + '%</span>'; soon = 1000; }
      else if (s.state === 'ready') html = '<span class="muted">Restarting...</span>';
      else if (s.state === 'installed') html = '<span class="muted">v' + esc(s.latest) + ' is used at the next start</span>';
      else if (s.state === 'error') html = '<span class="upd-err" title="' + esc(s.error) + '">Update failed</span> <button class="btn" id="updRetry">Try again</button>';
      else if (s.enabled && updAsked && Date.now() - updAsked < 4000) { html = '<span class="faint">' + esc(v) + ' · checking...</span>'; soon = 1000; }
      else if (s.enabled && updAsked && Date.now() - updAsked < 9000) { html = '<span class="faint">' + esc(v) + ' · up to date</span>'; soon = 1000; }
      else html = s.enabled ? '<button class="upd-v" id="updCheck" title="Check for updates now">' + esc(v) + '</button>' : '<span class="faint" title="Built on this PC: does not update itself">' + esc(v) + '</span>';
      if (s.state === 'idle' || s.state === 'checking') soon = Math.min(soon, 3000);       // the check at start may install: show its progress
      if (s.dev) html = '<span class="dev-pill" title="The DEV app: its own data, port and the staging server">DEV</span> ' + html;
      if (u._h !== html) { u.innerHTML = html; u._h = html; }
      var line = document.getElementById('setVer');                                       // Settings: the same words at the bottom, at every window width
      if (line) { var now = document.getElementById('setVerNow'), t = u.textContent; now.textContent = t.indexOf(v) < 0 ? v + ' · ' + t : t; line.hidden = false; var cb = document.getElementById('setVerCheck'); cb.hidden = !s.enabled; cb.onclick = checkNow; }
      var go = document.getElementById('updGo'), re = document.getElementById('updRetry');
      if (go) go.onclick = function () { MyLMUHub.dialog.confirm((s.notes ? 'What is new since your version (v' + s.current + '):\n\n' + s.notes + '\n\n' : '') + 'The app downloads it and restarts (your settings and layouts stay).', { title: 'Update My LMU Hub to v' + s.latest + '?', ok: 'Update' }).then(function (y) { if (y) update('install'); }); };
      if (re) re.onclick = function () { update('check'); setTimeout(function () { update(); }, 3000); };
      var ck = document.getElementById('updCheck'); if (ck) ck.onclick = checkNow;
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

  // guest mode (Guests.cs, switched on Settings): the badge in the header while it is on
  function guestState() {
    if (!inApp) return;
    json('api/guest').then(function (g) {
      var b = document.getElementById('guestBtn'); if (!b) return;
      b.hidden = !g.current; b.textContent = g.current ? 'Guest: ' + g.current : '';
      b.title = g.current ? 'Guest mode is on: these pages show ' + g.current + '\'s laps, not yours. Click to switch it off (Settings).' : '';
    }, function () {});
  }
  // the game's state every 3 s (cheap: the last message the dashboard got). cb(state or null). The header line shows LIVE + track + session.
  // ONE timer for the page, started by the header (every hub page shows the game line); a page may ask for the state too: cb(state or null), at once with the last one
  var liveTimer = null, liveCbs = [], liveLast;
  function live(cb) {
    function tick() {
      if (!inApp) { show(null); return; }
      json('api/state').then(show, function () { show(null); });
    }
    function show(s) {
      var on = !!(s && s.standings), r = document.getElementById('liveRule');
      if (r) {
        r.hidden = on; document.getElementById('gameMenu').hidden = !on; document.getElementById('liveBtn').hidden = !(on && s.standings.driving);
        var x = document.getElementById(on ? 'gameText' : 'liveRule'), t = on ? 'Live: ' + [s.track && s.track.name, s.top && s.top.session >= 0 && F.sessionName(s.top.session).toLowerCase()].filter(Boolean).join(', ') : 'game not running';
        if (x.textContent !== t) x.textContent = t;
      }
      liveLast = on ? s : null; liveCbs.forEach(function (f) { f(liveLast); });
    }
    if (cb) { liveCbs.push(cb); if (liveTimer) cb(liveLast); }
    if (!liveTimer) { tick(); liveTimer = setInterval(tick, 3000); }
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

  // your race pace to your teams (owner 2026-11-16: it was sent only from the Team tab; v2 B5: ONE sheet for all your teams): per track + car (the Team tab's
  // sheet), sent when it changed. "Race pace" in Settings decides if your teams see it (the app sends the flag with it).
  function teamApi(op, body) { return fetch('api/team?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(r.status); return j; }); }); }
  // B6: each row also carries the alien race pace of its track + class (the portal's level bars); shortcut: sessions on an older game version are not left out here
  function shareTeams(sessions) {
    var R = P.paceRef; (R ? json('api/reference').then(function (r) { return R.parse(r.csv); }).catch(function () { return {}; }) : Promise.resolve({})).then(function (ref) { shareTeamsWith(sessions, ref, R); });
  }
  function shareTeamsWith(sessions, ref, R) {
    var M = P.paceMath; if (!M) return;
    var rows = M.groups(sessions.filter(function (s) { return !s.live; })).slice(0, 400).map(function (g) {
      var c = M.combine(g.sessions, 0.05, ['Race']).dry, s0 = g.sessions[0], t = R && ref[R.trackName(s0.track, s0.layout)], rf = t && R.className(g.cls) ? t[R.className(g.cls)] : null;
      return { track: g.track, car: g.car, cls: g.cls || '', best: c.best || 0, optimal: c.optimal || 0, pace: c.clean >= 3 ? c.pace : 0, sd: c.clean >= 3 && c.sd > 0 ? c.sd : 0, clean: c.clean || 0, laps: c.laps || 0, last: g.last,
        refPace: rf && rf.race && rf.race[0] > 0 ? rf.race[0] : 0, refHot: rf && rf.hot > 0 ? rf.hot : 0 };
    }).filter(function (r) { return r.track && r.car && r.laps > 0 && r.last > 1400000000; });
    if (!rows.length) return;
    var sig = JSON.stringify(rows), old = null;          // all of it: a part of it misses changes in the newest rows
    try { old = localStorage.getItem('pw-team-pace'); } catch (e) {}
    if (old === sig) return;
    teamApi('status').then(function (st) {
      if (!(st && st.connected && st.reachable)) return;                                // online: the sheet goes up even with no team (the portal's Me page shows it); share = what your teams see
      return teamApi('sharePace', { rows: rows }).then(function () { try { localStorage.setItem('pw-team-pace', sig); } catch (e) {} document.dispatchEvent(new CustomEvent('pw-shared')); });
    }).catch(function () {});
  }
  // not while a guest drives (the pages then show his files)
  var mineBusy = false;
  function shareMine(data) {
    if (!inApp || mineBusy || !data || !data.sessions || !data.sessions.length) return;
    mineBusy = true;
    json('api/guest').catch(function () { return {}; }).then(function (g) { if (!(g && g.current)) shareTeams(data.sessions); }).then(function () { mineBusy = false; });
  }

  // keeps a page's Race Pace data up to date: every 5 s a tiny check of the change number (gen: a new / changed result file, other names, a lap you just
  // drove); only when it changed is the whole data loaded again and done(info) called. Nothing while the page is hidden (minimised / another tab).
  function watchPace(gen, done) {
    if (!inApp) return;
    setInterval(function () {
      if (document.hidden) return;
      json('api/pace?light=1').then(function (i) {
        if (i.scanning || i.gen === gen) return;
        gen = i.gen; json('api/pace').then(function (d) { done(d); shareMine(d); }, function () {});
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
  // the raised pill of a .seg slides to the chosen tab (docs/DESIGN.md section 4): one layer cut to size (clip-path); not measured while it is folded away
  function glide(el) {
    var b = el.querySelector('.on'), w = el.offsetWidth; el.classList.toggle('glide', !!b && w > 0); if (!b || !w) return;
    el.style.setProperty('--l', b.offsetLeft + 'px'); el.style.setProperty('--r', (w - b.offsetLeft - b.offsetWidth) + 'px');
  }
  // where a panel opens (Settings): ON the card it belongs to, its side on the card's side; a = that card, v = the free part of the window; under = it hangs under a button
  function spot(a, w, h, v, under) {
    var l = a.left + w <= v.right ? a.left : a.right - w >= v.left ? a.right - w : (a.left + a.right - w) / 2, t = under ? a.bottom + 8 : a.top;
    return { left: Math.max(v.left, Math.min(l, v.right - w)), top: Math.max(v.top, Math.min(t, v.bottom - h)) };
  }
  function middle(e) { var r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
  // a short answer next to what you just used ("Saved"): above it, or below it when the header is in the way; where it was when its row was drawn again. In window
  // coordinates (.st-say is fixed), so it does not matter what the page puts around it. Settings and Race Control, pages with #say
  var last = null, lastAt = null, sayT = null;
  function used(e) {
    var t = e.target, b = t.closest && !t.closest('.dlg-back, .qpop') && t.closest('button, label, input, select, textarea, a');   // a question in between ("Delete?") is not the place
    if (b) { last = b; lastAt = b.getBoundingClientRect(); }
  }
  document.addEventListener('click', used, true); document.addEventListener('change', used, true);     // change: a list, or a number you typed
  function headerEnd() { var e = document.getElementById('hdr'); return e ? Math.max(0, e.getBoundingClientRect().bottom) : 0; }
  function say(t, bad) {
    var s = document.getElementById('say'), at = last && last.isConnected && last.getClientRects().length ? last.getBoundingClientRect() : lastAt || { left: innerWidth / 2, width: 0, top: 120, bottom: 120 }, free = headerEnd() + 8;
    s.textContent = t; s.classList.toggle('bad', !!bad);
    var w = s.offsetWidth, h = s.offsetHeight, x = Math.max(8, Math.min(at.left + at.width / 2 - w / 2, document.documentElement.clientWidth - w - 8)) + 'px', up = at.top - h - 8;
    var y = Math.max(free, Math.min(up < free ? at.bottom + 8 : up, innerHeight - h - 8)) + 'px';
    if (s.style.left !== x || s.style.top !== y) { s.style.transition = 'none'; s.classList.remove('on'); s.style.left = x; s.style.top = y; void s.offsetWidth; s.style.transition = ''; }   // another place: it shows there anew, it never jumps
    s.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(function () { s.classList.remove('on'); }, bad ? 6000 : 2500);
  }
  // a page change inside one page (docs/DESIGN.md section 4): the new part grows from what you clicked, one fade + scale (hub.css .grow-in). at = middle(what you clicked), taken
  // before the page changes. The class goes away after it, so nothing stays on its own layer
  function grow(el, at) {
    if (!at || root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var r = el.getBoundingClientRect(); el.style.transformOrigin = (at[0] - r.left) + 'px ' + (at[1] - r.top) + 'px'; el.classList.add('grow-in');
  }
  document.addEventListener('animationend', function (e) { if (e.animationName === 'grow-in') e.target.classList.remove('grow-in'); });
  // hold to delete (docs/DESIGN.md section 4): 0.8 s with the mouse; a short click says so; with the keyboard the normal question (a text, or a function that gives it)
  function hold(b, ask, ok, done) {
    var t = null, word = b.firstElementChild, old = word.textContent;
    function letGo() { clearTimeout(t); t = null; b.classList.remove('holding'); }
    b.onpointerdown = function (e) { if (e.button) return; b.classList.add('holding'); t = setTimeout(function () { letGo(); done(); }, 800); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = function () { if (t) { letGo(); word.textContent = 'Hold to ' + ok.toLowerCase(); setTimeout(function () { word.textContent = old; }, 2000); } };
    b.onclick = function (e) { if (!e.detail) P.dialog.confirm(typeof ask === 'function' ? ask() : ask, { ok: ok, danger: true }).then(function (y) { if (y) done(); }); };
  }
  P.hub = { shareMine: shareMine, grow: grow, spot: spot, say: say, middle: middle, glide: glide, hold: hold, online: onlineApi, onlineState: onlineState, onlinePop: onlinePop, loaded: loaded, helpWire: helpWire, esc: esc, json: json, saved: saved, ok: ok, header: header, setWho: setWho, themes: HUB_THEMES, theme: hubTheme, setTheme: setTheme, live: live, openRaceControl: openRaceControl, inApp: inApp, loadPace: loadPace, watchPace: watchPace, chart: chart };
})(typeof window !== 'undefined' ? window : globalThis);
