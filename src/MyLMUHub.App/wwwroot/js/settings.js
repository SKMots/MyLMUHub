// Hub page "Settings" (owner 2026-11-16: "move it to user settings, the app is getting cluttered"): opened from your name in the header. Your driver names and
// results folder, Online (B3: Discord login, your name, sharing switches, your devices; replaced the old team server + phone cards) and the hub theme.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, H = P.hub, esc = H.esc;
  var $ = function (id) { return document.getElementById(id); };
  H.header('settings');
  function info(t, bad) { $('info').textContent = t || ''; $('info').style.color = bad ? 'var(--red)' : ''; }
  function show(id, on) { $(id).hidden = !on; }
  function api(op, body) {
    return fetch('api/team?op=' + encodeURIComponent(op), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j && j.error) || ('error ' + r.status)); return j; }); });
  }

  if (H.inApp) H.json('api/update').then(function (u) { if (u.dev) $('welAgain').style.display = ''; }, function () {});   // the first start can only be seen once: the DEV app shows it again

  // ---------- your driver names + results folder ----------
  var paceInfo = null;
  function loadNames() {
    if (!H.inApp) { $('nameList').innerHTML = '<span class="faint">Open the hub in the app to set your names.</span>'; return; }
    H.json('api/pace?light=1').then(function (i) {
      paceInfo = i; H.setWho(i.names && i.names[0]);
      var mine = {}, all = (i.candidates || []).slice();
      (i.names || []).forEach(function (n) { mine[n.toLowerCase()] = 1; if (!all.some(function (c) { return c.name.toLowerCase() === n.toLowerCase(); })) all.unshift({ name: n, files: 0 }); });
      $('nameList').innerHTML = all.map(function (c) {
        return '<label><input type="checkbox" value="' + esc(c.name) + '"' + (mine[c.name.toLowerCase()] ? ' checked' : '') + '><span>' + esc(c.name) + '</span>' + (c.files ? '<small>' + c.files + ' files</small>' : '') + '</label>';
      }).join('') || '<span class="faint">No result files found yet.</span>';
      if (document.activeElement !== $('folder')) $('folder').value = i.folder || '';
    }, function () { $('nameList').innerHTML = '<span class="faint">Could not load your names.</span>'; });
  }
  $('saveNames').onclick = function () {
    var list = [].slice.call(document.querySelectorAll('#nameList input:checked')).map(function (x) { return x.value; }), add = $('addName').value.trim();
    if (add) list.push(add);
    var folder = $('folder').value.trim();
    fetch('api/pace', { method: 'PUT', body: JSON.stringify({ names: list, folder: paceInfo && folder === (paceInfo.folder || '') ? null : folder }) }).then(H.ok)
      .then(function () { $('addName').value = ''; info('Saved.'); try { localStorage.setItem('pw-names-ok', '1'); } catch (e) {} H.setWho(list[0]); document.dispatchEvent(new CustomEvent('pw-names')); loadNames(); }, function () { info('Not saved.', true); });
  };

  // ---------- Online (OnlineClient.cs, hub.js onlineState): log in / out, your name, sharing switches, your devices ----------
  var SENDS = ['Your display name and this PC\'s name (your list of devices)', 'Your race pace per track and car, to your teams (switch below)', 'Your fastest valid laps, to your teams and the public leaderboard (switch below)', 'While you drive: your car\'s numbers, live to your teams (switch below)'];
  $('sendsList').innerHTML = SENDS.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
  var wasOnline = null;
  function onlineShow(s) {
    show('offBox', !s.online); show('onBox', s.online); if (s.server) $('srvName').textContent = s.server;   // the DEV app: staging
    $('onState').innerHTML = s.online ? '<span class="state ok">Online</span> as ' + esc(s.name || '?')
      : s.waiting ? 'Waiting for Discord: log in in your browser and confirm this PC.'
      : 'Offline: the app sends nothing to the online service.' + (s.note ? ' <span class="state bad">' + esc(s.note === 'expired' ? 'The last login timed out: try again.' : s.note) + '</span>' : '');
    $('loginBtn').disabled = !!s.waiting; $('cancelBtn').style.display = s.waiting ? '' : 'none';   // .btn's display beats [hidden]
    $('sharePaceChk').checked = s.sharePace !== false; $('sharePublicChk').checked = s.sharePublic !== false;
    if (s.online && document.activeElement !== $('nameIn')) $('nameIn').value = s.name || '';
    if (s.online && wasOnline !== true) { devices(); shares(); H.online('me').then(function () { H.onlineState(); }, function () {}); api('status').then(function (t) { $('liveSel').value = t.liveShare || 'all'; }, function () {}); }
    wasOnline = !!s.online;
  }
  document.addEventListener('pw-online', function (e) { onlineShow(e.detail); });
  function devices() {
    H.online('devices').then(function (list) {
      $('devList').innerHTML = (list || []).map(function (d) {
        return '<div class="row" style="align-items:center;margin-top:4px"><span style="flex:1">' + esc(d.label || d.kind) + (d.current ? ' <b>(this PC)</b>' : '') +
          ' <span class="faint">· last seen ' + esc(String(d.lastSeen || '').slice(0, 10)) + '</span></span>' + (d.current ? '' : '<button class="btn" data-dev="' + d.id + '">Sign out</button>') + '</div>';
      }).join('') || 'None.';
    }, function (e) { $('devList').textContent = e.message; H.onlineState(); });
  }
  // B8b: my share links (the link only where this PC made it: the server keeps only a hash of the code)
  function shares() {
    H.online('shares').then(function (list) {
      $('shareList').innerHTML = (list || []).map(function (s) {
        var best = Math.min.apply(null, (s.laps || []).map(function (l) { return l.time; })), hrs = Math.max(0, Math.round((s.expires - Date.now() / 1000) / 3600));
        return '<div class="row" style="align-items:center;margin-top:4px"><span style="flex:1">' + esc(s.track) + ' <span class="faint">· ' + esc(s.car) + ' · ' +
          (s.laps.length === 1 ? '1 lap ' : s.laps.length + ' laps, best ') + esc(P.format.lap(best)) + ' · ends in ' + (hrs < 48 ? hrs + ' h' : Math.round(hrs / 24) + ' days') + '</span></span>' +
          (s.link ? '<button class="btn" data-copy="' + esc(s.link) + '">Copy link</button>' : '') + '<button class="btn" data-unshare="' + s.id + '">Stop sharing</button></div>';
      }).join('') || 'None.';
    }, function (e) { $('shareList').textContent = e.message; });
  }
  $('shareList').onclick = function (e) {
    var c = e.target.closest('[data-copy]'), u = e.target.closest('[data-unshare]');
    if (c) navigator.clipboard.writeText(c.getAttribute('data-copy')).then(function () { info('Link copied.'); }, function () { MyLMUHub.dialog.prompt('Copy this link:', c.getAttribute('data-copy'), { ok: 'Close' }); });
    if (u) MyLMUHub.dialog.confirm('Stop sharing? The link stops working at once.', { ok: 'Stop sharing', danger: true }).then(function (y) {
      if (y) H.online('unshare', { id: +u.getAttribute('data-unshare') }).then(shares, function (err) { info(err.message, true); });
    });
  };
  $('devList').onclick = function (e) {
    var b = e.target.closest('[data-dev]'); if (!b) return; var did = +b.getAttribute('data-dev');
    MyLMUHub.dialog.confirm('Sign out this device? It goes offline and needs a new Discord login.', { ok: 'Sign out', danger: true }).then(function (y) { if (y) H.online('deviceOut', { id: did }).then(devices, function (err) { info(err.message, true); }); });
  };
  $('loginBtn').onclick = function () { H.online('login').then(H.onlineState, function (e) { info(e.message, true); }); };
  $('cancelBtn').onclick = function () { H.online('cancel').then(H.onlineState); };
  $('logoutBtn').onclick = function () { MyLMUHub.dialog.confirm('Log out? This PC goes offline and sends nothing until you log in again.', { title: 'Log out', ok: 'Log out', danger: true }).then(function (y) { if (y) H.online('logout').then(H.onlineState, function (e) { info(e.message, true); }); }); };
  $('nameBtn').onclick = function () { H.online('name', { name: $('nameIn').value }).then(function () { info('Saved.'); H.onlineState(); }, function (e) { info(e.message, true); }); };
  $('sharePaceChk').onchange = $('sharePublicChk').onchange = function () { H.online('share', { pace: $('sharePaceChk').checked, public: $('sharePublicChk').checked }).then(function () { info('Saved.'); }, function (e) { info(e.message, true); }); };
  $('liveSel').onchange = function () { api('liveShare', { value: this.value }).then(function (r) { info(r.value === 'off' ? 'Your live sessions are not shared.' : 'Saved.'); }, function (e) { info(e.message, true); }); };
  if (!H.inApp) $('onState').textContent = 'Open the hub in the app.';

  // ---------- hub theme ----------
  function themes() {
    var cur = H.theme();
    $('themeSeg').innerHTML = H.themes.map(function (t) { return '<button data-v="' + t[0] + '"' + (t[0] === cur ? ' class="on"' : '') + '>' + esc(t[1].replace('Theme: ', '')) + '</button>'; }).join('');
  }
  $('themeSeg').onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; H.setTheme(b.getAttribute('data-v')); themes(); };

  // ---------- closing the window: quit, or keep running in the tray ----------
  function closeShow(r) { [].forEach.call($('closeSeg').children, function (b) { b.classList.toggle('on', (b.getAttribute('data-v') === '1') === !!r.closeToTray); }); $('startChk').checked = r.startWithWindows !== false; }
  $('startChk').onchange = function () {
    var on = this.checked;
    fetch('api/app?startWithWindows=' + (on ? 1 : 0), { method: 'POST' }).then(function (r) { return r.json(); }).then(function (r) { closeShow(r); info(on ? 'My LMU Hub starts with Windows (in the tray).' : 'My LMU Hub no longer starts with Windows.'); }, function (e) { info(e.message, true); });
  };
  fetch('api/app').then(function (r) { return r.json(); }).then(closeShow, function () {});
  $('closeSeg').onclick = function (e) {
    var b = e.target.closest('[data-v]'); if (!b) return;
    fetch('api/app?closeToTray=' + b.getAttribute('data-v'), { method: 'POST' }).then(function (r) { return r.json(); }).then(function (r) { closeShow(r); info('Saved.'); }, function (e) { info(e.message, true); });
  };

  // ---------- V4 lap recorder (LapRecorder.cs): its numbers every 5 s, the test package ----------
  function laps() {
    fetch('api/laps').then(function (r) { return r.json(); }).then(function (d) {
      if (!d) { $('lapsBox').textContent = 'Not recording (the app plays a replay).'; return; }
      var m = d.minute || {}, l = d.last;
      $('lapsBox').innerHTML = '<b>' + (d.driving ? 'Recording: you are driving' : 'Waiting: records when you drive') + '</b><br>' +
        'Laps saved: ' + d.saved + ' this run, ' + d.files + ' in all (' + d.mb + ' MB)' +
        (l ? '<br>Last lap: ' + esc(l.track) + ' &middot; ' + P.format.lap(l.time) + (l.valid ? '' : ' (invalid)') + (l.pit ? ' (pit)' : '') + (l.wet >= 0 ? (l.wet > d.dryMax ? ' (wet)' : ' (dry)') : '') + ' &middot; ' + l.points + ' points &middot; ' + l.kb + ' KB' : '') +
        // B7 check line: the game version (newest results file), the track's wetness now (also while spectating), fastest laps sent online this run
        '<br>Game version ' + (d.gameVersion > 0 ? d.gameVersion.toFixed(2) : 'not known yet') + ' &middot; track wetness ' + (d.wetNow >= 0 ? d.wetNow.toFixed(2) + (d.wetNow > d.dryMax ? ' (wet)' : ' (dry)') : 'no game') +
        ' &middot; fastest laps sent online: ' + (d.lapsSent || 0) +
        (m.readsPerSec != null ? '<br>Last minute: ' + m.readsPerSec + ' readings/s, game updates ' + m.gameUpdatesPerSec + '/s, recorder CPU ' + m.recorderCpuPct + ' %, whole app ' + m.appCpuPct + ' %' : '');
    }, function () {});
  }
  $('lapsPkg').onclick = function () {
    fetch('api/laps?do=package', { method: 'POST' }).then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(t); }); return r.json(); })
      .then(function (r) { info('Saved on your desktop: ' + r.zip); }, function (e) { info('Could not make the package: ' + e.message, true); });
  };
  laps(); setInterval(laps, 5000);

  // ---------- guest mode (hub.js: the same panel the header had) ----------
  H.guestPanel($('guestBox'));

  loadNames(); themes();
})(typeof window !== 'undefined' ? window : globalThis);
