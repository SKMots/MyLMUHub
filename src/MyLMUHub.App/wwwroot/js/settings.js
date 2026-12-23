// Hub page "Settings" (opened from your name in the header; owner picked option 3, 2026-12-23, docs/DESIGN.md section 7): you and what you share on top, a card per
// subject under it. A click unfolds a panel from that card (openPanel); what works at once is a switch, nothing needs a Save.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, H = P.hub, F = P.format, esc = H.esc;
  var $ = function (id) { return document.getElementById(id); };
  var here = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);   // not here = another PC on the network: look, but change nothing of this PC
  var calm = root.matchMedia('(prefers-reduced-motion: reduce)');
  H.header('settings');
  function api(op, body) {
    return fetch('api/team?op=' + encodeURIComponent(op), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j && j.error) || ('error ' + r.status)); return j; }); });
  }
  function post(url) { return fetch(url, { method: 'POST' }).then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(t || r.status); }); return r.json(); }); }
  function row(b, small, ctl) { return '<div class="st-r"><span class="f"><b>' + b + '</b>' + (small ? '<small>' + small + '</small>' : '') + '</span>' + (ctl || '') + '</div>'; }
  function put(id, html) { var e = $(id); if (e._h !== html) { e.innerHTML = html; e._h = html; } }   // the page is drawn again only when something changed

  // ---------- a short answer next to what you just used ("Saved") ----------
  var last = null, sayT = null;
  document.addEventListener('click', function (e) { if (e.target.closest) last = e.target.closest('button, label, input, a') || last; }, true);
  function say(t, bad) {
    var s = $('say'), at = last && last.isConnected && last.getClientRects().length ? last.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: 120 }, p = $('page').getBoundingClientRect();
    s.textContent = t; s.classList.toggle('bad', !!bad); s.classList.add('on');
    s.style.left = Math.max(0, Math.min(at.left + at.width / 2 - s.offsetWidth / 2, p.right - s.offsetWidth) - p.left) + 'px'; s.style.top = (at.top - p.top - s.offsetHeight - 8) + 'px';
    clearTimeout(sayT); sayT = setTimeout(function () { s.classList.remove('on'); }, bad ? 6000 : 2500);
  }
  function oops(e) { say(e.message || 'That did not work.', true); }

  // ---------- the panels: a card opens where it is (H.spot), the panel unfolds from it and folds back into it ----------
  var panel = null, from = null, watch = root.ResizeObserver ? new ResizeObserver(function () { place(); }) : null;
  function anchor() { return from.closest('.st-c') || from; }
  function place() {
    if (!panel) return;
    var p = $('page').getBoundingClientRect(), top = $('hdr').getBoundingClientRect().bottom + 8, a = anchor(); panel.style.maxHeight = (innerHeight - top - 12) + 'px';
    var s = H.spot(a.getBoundingClientRect(), panel.offsetWidth, panel.offsetHeight, { left: p.left, right: p.right, top: top, bottom: innerHeight - 12 }, a === from);
    panel.style.left = (s.left - p.left) + 'px'; panel.style.top = (s.top - p.top) + 'px';
  }
  // cut to the card (or button) it comes from; opened = not cut, with room for the shadow
  function fold() {
    var a = anchor().getBoundingClientRect(), r = panel.getBoundingClientRect(), c = function (v, m) { return Math.max(0, Math.min(v, m)) + 'px'; };
    return 'inset(' + c(a.top - r.top, r.height) + ' ' + c(r.right - a.right, r.width) + ' ' + c(r.bottom - a.bottom, r.height) + ' ' + c(a.left - r.left, r.width) + ' round 12px)';
  }
  var OPEN = 'inset(-70px -70px -70px -70px round 12px)';
  function openPanel(name, btn) {
    var p = $('p-' + name); if (!p || !btn || p === panel) return; if (panel) closed();
    $('say').classList.remove('on'); panel = p; from = btn; p.hidden = $('back').hidden = false; $('setFront').inert = true; btn.setAttribute('aria-expanded', 'true'); place(); if (watch) watch.observe(p);
    [].forEach.call(p.querySelectorAll('.seg'), H.glide);
    if (!calm.matches) { p.animate([{ clipPath: fold(), opacity: .4 }, { clipPath: OPEN, opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.2,.7,.3,1)' }); $('back').animate([{ opacity: 0 }, { opacity: 1 }], 180); }
    p.focus({ preventScroll: true }); p.dispatchEvent(new CustomEvent('opened'));
  }
  function closed() {
    if (!panel) return; if (watch) watch.disconnect();
    panel.getAnimations().concat($('back').getAnimations()).forEach(function (a) { a.onfinish = null; a.cancel(); });
    panel.hidden = $('back').hidden = true; $('setFront').inert = false; from.removeAttribute('aria-expanded'); from.focus({ preventScroll: true }); panel = null;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);   // so the same link opens it again
  }
  function closePanel() {
    $('say').classList.remove('on');
    if (!panel) return; if (calm.matches) { closed(); return; }
    var o = { duration: 130, easing: 'ease-in', fill: 'forwards' };
    $('back').animate([{ opacity: 1 }, { opacity: 0 }], o); panel.animate([{ clipPath: OPEN, opacity: 1 }, { clipPath: fold(), opacity: .2 }], o).onfinish = closed;
  }
  [].forEach.call(document.querySelectorAll('.st-p'), function (p) {
    var h = p.querySelector('h3'), x = document.createElement('button'); h.id = p.id + '-h'; x.type = 'button'; x.className = 'btn grey st-x'; x.textContent = 'Close'; x.onclick = closePanel; p.insertBefore(x, h.nextSibling);
    p.tabIndex = -1; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-labelledby', h.id);
  });
  $('back').onclick = closePanel;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !document.querySelector('.qpop')) closePanel(); }, true);
  $('page').addEventListener('click', function (e) { var b = e.target.closest('[data-open]'); if (b) openPanel(b.getAttribute('data-open'), b); });
  root.addEventListener('resize', place);
  var LINKS = { '#guest': 'guest', '#manage': 'files', '#names': 'names' };   // from the header, Sessions and Home
  function byHash() { var n = LINKS[location.hash]; if (n) openPanel(n, document.querySelector('.st-cards [data-open="' + n + '"]')); }
  root.addEventListener('hashchange', byHash);

  // ---------- your driver names + results folder ----------
  var paceInfo = null;
  function loadNames() {
    if (!H.inApp) { put('nameList', '<p>Open the hub in the app to set your names.</p>'); return; }
    H.json('api/pace?light=1').then(function (i) {
      paceInfo = i; H.setWho(i.names && i.names[0]);
      var mine = {}, names = i.names || [], all = (i.candidates || []).slice();
      names.forEach(function (n) { mine[n.toLowerCase()] = 1; if (!all.some(function (c) { return c.name.toLowerCase() === n.toLowerCase(); })) all.unshift({ name: n, files: 0 }); });
      put('nameList', all.map(function (c) {
        return '<label class="st-n"><input type="checkbox" value="' + esc(c.name) + '"' + (mine[c.name.toLowerCase()] ? ' checked' : '') + '><b>' + esc(c.name) + '</b><small>' + (c.files ? c.files + (c.files === 1 ? ' file' : ' files') : '') + '</small></label>';
      }).join('') || '<p>' + (i.scanning ? 'Reading your result files...' : 'No result files yet. The app finds your name by itself after your first session.') + '</p>');
      put('cNames', names.length ? names.length + (names.length === 1 ? ' name' : ' names') : 'Not known yet');
      put('cNamesSub', names.length ? esc(names.join(', ')) : 'The app finds your name after your first session.');
      if (document.activeElement !== $('folder')) { $('folder').value = i.folder || ''; $('folderBtn').disabled = true; }
      put('folderSay', i.folder ? 'The game writes a file here after every session.' : i.scanning ? 'Looking for it...' : '<span class="warn">Not found yet.</span> Start Le Mans Ultimate once, or type the folder here.');
      if (i.scanning) setTimeout(loadNames, 1500);
    }, function () { put('nameList', '<p>Could not load your names.</p>'); });
  }
  function save(names, folder) {
    return fetch('api/pace', { method: 'PUT', body: JSON.stringify({ names: names, folder: folder }) }).then(H.ok).then(function () {
      if (names) { try { localStorage.setItem('pw-names-ok', '1'); } catch (e) {} H.setWho(names[0]); }
      say('Saved'); $('nameList')._h = ''; document.dispatchEvent(new CustomEvent('pw-names')); loadNames();
    }).catch(function () { say('Not saved. Try again.', true); $('nameList')._h = ''; loadNames(); });
  }
  function ticked() { return [].map.call($('nameList').querySelectorAll('input:checked'), function (x) { return x.value; }); }
  $('nameList').onchange = function (e) {
    var l = ticked(); if (!l.length) { e.target.checked = true; say('Keep at least one name', true); return; }
    save(l, null);
  };
  $('addForm').onsubmit = function (e) { e.preventDefault(); var n = $('addName').value.trim(); if (!n || !paceInfo) return; $('addName').value = ''; save(ticked().concat(n), null); };
  $('folder').oninput = function () { $('folderBtn').disabled = !paceInfo || this.value.trim() === (paceInfo.folder || ''); };
  $('folderForm').onsubmit = function (e) { e.preventDefault(); if ($('folderBtn').disabled) return; $('folderBtn').disabled = true; save(null, $('folder').value.trim()); };
  if (!here) $('folder').disabled = true;

  // ---------- Online (OnlineClient.cs, hub.js onlineState): log in / out, your name, what you share, your links and devices ----------
  put('sendsList', [['Your name and this PC\'s name', 'For your own list of devices.'], ['Your race pace per track and car', 'To your teams. You can switch it off.'],
    ['Your fastest valid laps', 'To your teams and the public leaderboard. You can switch it off.'], ['Your car\'s numbers while you drive', 'Live to your teams. You can switch it off.']].map(function (s) { return row(s[0], s[1]); }).join(''));
  var wasOnline = null, nLinks = null, nDevs = null, on = false;
  function plural(n, word) { return n == null ? word + 's' : n + ' ' + word + (n === 1 ? '' : 's'); }
  function hero(s) {
    put('hero', s.online ? '<h1>' + esc(s.name || '?') + '</h1><p class="st-live">Online. This is what others see of you.</p><div class="sp-bt"><button type="button" class="btn grey go" data-open="account">Account</button><button type="button" class="btn grey go" data-open="links" id="linksBtn">Shared laps</button><button type="button" class="btn grey go" data-open="devices" id="devsBtn">Devices</button></div>'
      : s.waiting ? '<h1>Waiting for Discord</h1><p>Your browser is open: log in there and confirm this PC. This page goes on by itself.</p><div class="sp-bt"><button type="button" class="btn grey" data-do="cancel">Cancel</button></div>'
      : '<h1>You are offline</h1><p>' + (s.note ? '<span class="red">' + esc(s.note === 'expired' ? 'The last login timed out: try again.' : s.note) + '</span>' : 'The app sends nothing. Everything on this PC works.') + '</p><div class="sp-bt"><button type="button" class="btn lime" data-do="login">Log in with Discord</button><button type="button" class="btn grey go" data-open="sends">What it sends</button></div>');
    counts();
  }
  function counts() { if ($('linksBtn')) { $('linksBtn').textContent = nLinks == null ? 'Shared laps' : plural(nLinks, 'shared lap'); $('devsBtn').textContent = nDevs == null ? 'Devices' : plural(nDevs, 'device'); } }
  function word(c) { c.nextElementSibling.textContent = c.checked ? 'On' : 'Off'; c.closest('.st-t').classList.toggle('yes', on && c.checked); }
  function live(v) {
    [].forEach.call($('liveSeg').children, function (b) { var y = b.getAttribute('data-v') === v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    H.glide($('liveSeg')); $('liveSeg').closest('.st-t').classList.toggle('yes', on && v !== 'off');
  }
  function onlineShow(s) {
    on = !!s.online; if (s.server) $('srvName').textContent = s.server;   // the DEV app: staging
    if (!on && panel && /^p-(account|links|devices)$/.test(panel.id)) closed();   // logged out: these are gone
    hero(s); H.loaded();
    [].forEach.call(document.querySelectorAll('.st-on'), function (e) { e.hidden = !on; }); [].forEach.call(document.querySelectorAll('.st-off'), function (e) { e.hidden = on; });
    $('sharePaceChk').checked = s.sharePace !== false; $('sharePublicChk').checked = s.sharePublic !== false; word($('sharePaceChk')); word($('sharePublicChk'));
    if (on && document.activeElement !== $('nameIn')) $('nameIn').value = s.name || '';
    if (!on) $('liveSeg').closest('.st-t').classList.remove('yes');
    if (on && wasOnline !== true) { devices(); shares(); H.online('me').then(function () { H.onlineState(); }, function () {}); api('status').then(function (t) { live(t.liveShare || 'all'); }, function () { live('all'); }); }
    wasOnline = on;
  }
  document.addEventListener('pw-online', function (e) { onlineShow(e.detail); });
  if (!H.inApp || !here) { put('hero', '<h1>Settings</h1><p>' + (H.inApp ? 'Online settings: only on the PC the app runs on.' : 'Open the hub in the app.') + '</p>'); $('tiles').hidden = true; H.loaded(); }
  function devices() {
    H.online('devices').then(function (list) {
      nDevs = (list || []).length; counts();
      put('devList', (list || []).map(function (d) { return row(esc(d.label || d.kind), d.current ? 'this PC' : 'last seen ' + esc(String(d.lastSeen || '').slice(0, 10)), d.current ? '' : '<button type="button" class="btn grey" data-dev="' + d.id + '">Sign out</button>'); }).join('') || '<p>None.</p>');
    }, function (e) { put('devList', '<p>' + esc(e.message) + '</p>'); H.onlineState(); });
  }
  // my share links (the link only where this PC made it: the server keeps only a hash of the code)
  function shares() {
    H.online('shares').then(function (list) {
      nLinks = (list || []).length; counts();
      put('shareList', (list || []).map(function (s) {
        var best = Math.min.apply(null, (s.laps || []).map(function (l) { return l.time; })), hrs = Math.max(0, Math.round((s.expires - Date.now() / 1000) / 3600));
        return row(esc(s.track), esc(s.car) + ' · ' + (s.laps.length === 1 ? '1 lap ' : s.laps.length + ' laps, best ') + esc(F.lap(best)) + ' · ends in ' + (hrs < 48 ? hrs + ' h' : Math.round(hrs / 24) + ' days'),
          (s.link ? '<button type="button" class="btn grey" data-copy="' + esc(s.link) + '">Copy link</button>' : '') + '<button type="button" class="btn grey" data-unshare="' + s.id + '">Stop sharing</button>');
      }).join('') || '<p>None. Open a lap in Sessions and choose Share: anyone with the link can see it for 3 days.</p>');
    }, function (e) { put('shareList', '<p>' + esc(e.message) + '</p>'); });
  }
  $('shareList').onclick = function (e) {
    var c = e.target.closest('[data-copy]'), u = e.target.closest('[data-unshare]');
    if (c) navigator.clipboard.writeText(c.getAttribute('data-copy')).then(function () { say('Link copied'); }, function () { P.dialog.prompt('Copy this link:', c.getAttribute('data-copy'), { ok: 'Close' }); });
    if (u) P.dialog.confirm('Stop sharing? The link stops working at once.', { ok: 'Stop sharing', danger: true }).then(function (y) { if (y) H.online('unshare', { id: +u.getAttribute('data-unshare') }).then(shares, oops); });
  };
  $('devList').onclick = function (e) {
    var b = e.target.closest('[data-dev]'); if (!b) return; var did = +b.getAttribute('data-dev');
    P.dialog.confirm('Sign out this device? It goes offline and needs a new Discord login.', { ok: 'Sign out', danger: true }).then(function (y) { if (y) H.online('deviceOut', { id: did }).then(devices, oops); });
  };
  $('hero').addEventListener('click', function (e) { var b = e.target.closest('[data-do]'); if (b) { b.disabled = true; H.online(b.getAttribute('data-do')).then(H.onlineState, function (x) { b.disabled = false; oops(x); }); } });
  $('logoutBtn').onclick = function () { P.dialog.confirm('Log out? This PC goes offline and sends nothing until you log in again.', { title: 'Log out', ok: 'Log out', danger: true }).then(function (y) { if (y) H.online('logout').then(H.onlineState, oops); }); };
  $('nameForm').onsubmit = function (e) { e.preventDefault(); H.online('name', { name: $('nameIn').value }).then(function () { say('Saved'); H.onlineState(); }, oops); };
  $('sharePaceChk').onchange = $('sharePublicChk').onchange = function () {
    var c = this; word(c);
    H.online('share', { pace: $('sharePaceChk').checked, public: $('sharePublicChk').checked }).then(function () { say('Saved'); }, function (e) { c.checked = !c.checked; word(c); oops(e); });
  };
  $('liveSeg').onclick = function (e) {
    var b = e.target.closest('[data-v]'), was = $('liveSeg').querySelector('.on'); if (!b) return; live(b.getAttribute('data-v'));
    api('liveShare', { value: b.getAttribute('data-v') }).then(function () { say('Saved'); }, function (x) { if (was) live(was.getAttribute('data-v')); oops(x); });
  };

  // ---------- the look of the hub pages, what is new ----------
  function themes() {
    var cur = H.theme();
    $('themeSeg').innerHTML = H.themes.map(function (t) { return '<button type="button" data-v="' + t[0] + '"></button>'; }).join('');
    H.themes.forEach(function (t, i) { $('themeSeg').children[i].textContent = t[1].replace('Theme: ', ''); }); mark(cur);
  }
  function mark(cur) { [].forEach.call($('themeSeg').children, function (b) { var y = b.getAttribute('data-v') === cur; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); if (y) put('cLook', b.textContent); }); H.glide($('themeSeg')); }
  $('themeSeg').onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; H.setTheme(b.getAttribute('data-v')); mark(b.getAttribute('data-v')); };
  if (H.inApp) H.json('api/update').then(function (u) { if (u.dev) $('welAgain').hidden = false; }, function () {});   // the first start can only be seen once: the DEV app shows it again

  // ---------- Windows: start with it, keep running next to the clock ----------
  function winShow(r) {
    var s = r.startWithWindows !== false, t = !!r.closeToTray; $('startChk').checked = s; $('trayChk').checked = t;
    put('cWin', s ? 'Starts by itself' : 'You start it'); put('cWinSub', t ? 'And keeps running when you close the window.' : 'And stops when you close the window.');
  }
  function win(key) { return function () { var c = this; post('api/app?' + key + '=' + (c.checked ? 1 : 0)).then(function (r) { winShow(r); say('Saved'); }, function (e) { c.checked = !c.checked; oops(e); }); }; }
  $('startChk').onchange = win('startWithWindows'); $('trayChk').onchange = win('closeToTray');
  if (!here) $('startChk').disabled = $('trayChk').disabled = true;
  H.json('api/app').then(winShow, function () { put('cWin', '-'); });

  // ---------- lap recorder (LapRecorder.cs): its numbers every 5 s, the test package ----------
  function laps() {
    H.json('api/laps').then(function (d) {
      if (!d) { put('cLaps', 'Not recording'); put('cLapsSub', 'The app plays a replay.'); put('lapsBox', '<p>Not recording: the app plays a replay.</p>'); return; }
      var m = d.minute || {}, l = d.last, n = d.files || 0, mb = d.mb >= 1024 ? (d.mb / 1024).toFixed(1) + ' GB' : (d.mb || 0) + ' MB', num = n.toLocaleString('en-US');
      put('cLaps', d.driving ? '<span class="green">Recording</span>' : n ? num + (n === 1 ? ' lap' : ' laps') : 'No laps yet'); put('cLapsSub', d.driving ? (d.saved || 0) + ' laps since the app started' : n ? mb + ' on this PC' : 'Records by itself while you drive.');
      put('lapsBox', '<p>' + (d.driving ? '<span class="green">Recording: you are driving.</span>' : 'Waiting: it records by itself when you drive.') + '</p><div class="sp-facts"><span><b>' + num + '</b>laps on this PC</span><span><b>' + mb + '</b>of your disk</span><span><b>' + (d.saved || 0) + '</b>since the app started</span></div>' +
        '<p class="st-small">' + (l ? 'Last lap: ' + esc(l.track) + ', ' + F.lap(l.time) + (l.valid ? '' : ', invalid') + (l.pit ? ', pit' : '') + (l.wet >= 0 ? (l.wet > d.dryMax ? ', wet' : ', dry') : '') + ', ' + l.points + ' points, ' + l.kb + ' KB<br>' : '') +
        // check line: the game version (newest results file), the track's wetness now (also while spectating), fastest laps sent online this run
        'Game version ' + (d.gameVersion > 0 ? d.gameVersion.toFixed(2) : 'not known yet') + ' &middot; track wetness ' + (d.wetNow >= 0 ? d.wetNow.toFixed(2) + (d.wetNow > d.dryMax ? ' (wet)' : ' (dry)') : 'no game') + ' &middot; fastest laps sent online: ' + (d.lapsSent || 0) +
        (m.readsPerSec != null ? '<br>Last minute: ' + m.readsPerSec + ' readings/s, game updates ' + m.gameUpdatesPerSec + '/s, recorder CPU ' + m.recorderCpuPct + ' %, whole app ' + m.appCpuPct + ' %' : '') + '</p>');
    }, function () {});
  }
  $('lapsPkg').onclick = function () {
    var b = this; b.disabled = true; b.textContent = 'Making it...';
    post('api/laps?do=package').then(function (r) { b.textContent = '✓ On your desktop'; b.title = r.zip || ''; }, function (e) { b.textContent = 'Make test package'; say('Could not make it: ' + e.message, true); })
      .then(function () { b.disabled = false; setTimeout(function () { b.textContent = 'Make test package'; }, 4000); });
  };
  if (!here) $('lapsPkg').disabled = true;
  laps(); setInterval(laps, 5000);

  // ---------- guest mode (Guests.cs): a friend drives on your rig under YOUR game account, so only the time tells those laps from yours. While it is on, every page shows only
  // the guest's laps; afterwards keep them hidden, or delete them (the result files go to the Recycle Bin) ----------
  function guest(q) { return post('api/guest?' + q).then(function () { history.replaceState(null, '', location.pathname); location.reload(); }, oops); }
  function delGuest(name) { P.dialog.confirm('The result files from this guest\'s time at the wheel go to the Recycle Bin, the turn times are removed. Your own data stays.', { title: 'Delete everything of ' + name + '?', ok: 'Delete', danger: true }).then(function (y) { if (y) guest('do=delete&name=' + encodeURIComponent(name)); }); }
  function guests() {
    H.json('api/guest').then(function (g) {
      var cur = g.current, old = (g.guests || []).filter(function (x) { return x.name !== cur; }), only = '<p>Only on the PC the app runs on.</p>';
      var stop = here ? '<div class="sp-bt"><button type="button" class="btn lime" data-g="stop">Stop, keep these laps</button><button type="button" class="btn grey st-bad" data-del="' + esc(cur || '') + '">Stop and delete them</button></div>' : only;
      put('cGuest', cur ? esc(cur) : 'Nobody'); put('cGuestSub', cur ? 'Is driving now.' : 'A friend on your rig? Keep those laps out of yours.');
      $('guestBar').hidden = !cur;
      if (cur) put('guestBar', '<div><h2>' + esc(cur) + ' is driving</h2><p>Since ' + esc(F.wallClock(g.since * 1000)) + '. These pages show only those laps, and none go into yours. Stop after the last session has ended (back in the game\'s menu).</p></div>' + stop);
      put('guestBox', (cur ? '<p><b>' + esc(cur) + '</b> is driving. Stop after the last session has ended.</p>' + stop
        : '<p>Switch it on when your friend sits down: those laps stay out of yours.</p>' + (here ? '<form class="st-line"><input class="input" id="gName" placeholder="Name of your guest" aria-label="Name of your guest" maxlength="40"><button class="btn lime">Start</button></form>' : only)) +
        // an earlier guest keeps everything: "Drives again" carries on with it
        (old.length ? '<h4>Earlier guests</h4>' + old.map(function (x) { return row(esc(x.name), esc(F.day(x.from)) + ' · ' + x.files + ' result file' + (x.files === 1 ? '' : 's'), here ? '<button type="button" class="btn grey" data-again="' + esc(x.name) + '">Drives again</button><button type="button" class="btn grey st-bad" data-del="' + esc(x.name) + '">Delete</button>' : ''); }).join('') : ''));
    }, function () { put('guestBox', '<p>' + (H.inApp ? 'Could not load guest mode.' : 'Open the hub in the app.') + '</p>'); put('cGuest', '-'); });
  }
  $('page').addEventListener('click', function (e) {
    var b = e.target.closest('[data-g], [data-again], [data-del]'); if (!b) return;
    if (b.hasAttribute('data-del')) delGuest(b.getAttribute('data-del')); else guest(b.hasAttribute('data-g') ? 'do=stop' : 'do=start&name=' + encodeURIComponent(b.getAttribute('data-again')));
  });
  $('guestBox').addEventListener('submit', function (e) { e.preventDefault(); var n = $('gName').value.trim(); if (n) guest('do=start&name=' + encodeURIComponent(n)); });

  P.settings = { say: say };
  loadNames(); themes(); guests(); setTimeout(byHash, 0);   // after manage-files.js
})(typeof window !== 'undefined' ? window : globalThis);
