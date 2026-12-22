// Hub page "Race Control": the dashboard's settings in one place (owner 2026-11-11: quicker than the dashboard's edit mode). Open the dashboard; laps a stint
// per track (stintlaps.json, the fuel widget's live VE goal reads it; was the VE goal per track until 2026-11-15); theme + text size, which view the dashboard shows, export / import, hotkeys (all in layout.json: saving it
// tells an open dashboard, which takes them over: DashServer 'layout' message, app.js fromFile); network access (api/net); whose car to follow (api/spectate).
(function (root) {
  'use strict';
  var P = root.MyLMUHub, H = P.hub, R = P.paceRef, F = P.format, esc = H.esc;
  var $ = function (id) { return document.getElementById(id); };
  H.header('rc');
  if (H.inApp) H.json('api/pace?light=1').then(function (i) { H.setWho(i.names && i.names[0]); }, function () {});   // your name top right, as on the other pages
  var pageId = 'hub' + Math.random().toString(36).slice(2, 8);

  $('openBtn').onclick = function () { H.openRaceControl(); $('openInfo').textContent = H.inApp ? 'Opening...' : ''; setTimeout(function () { $('openInfo').textContent = ''; }, 2500); };
  if (!H.inApp) {
    document.querySelectorAll('.grid .card').forEach(function (c) { c.querySelector('.sub').insertAdjacentHTML('afterend', '<div class="faint">Open this page in the app to change this.</div>'); });
    return;
  }

  // ---------- laps a stint per track ----------
  var goals = {}, goalsRead = false, tracks = [], goalTimer = null;
  function saveGoals() {
    if (!goalsRead) return;
    clearTimeout(goalTimer);
    goalTimer = setTimeout(putGoals, 400);
  }
  function putGoals() {
    clearTimeout(goalTimer); goalTimer = null;
    var out = {}; Object.keys(goals).forEach(function (k) { if (k && goals[k] > 0) out[k] = goals[k]; });
    fetch('api/stintlaps', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(out), keepalive: true }).then(H.ok).then(function () { $('goalInfo').textContent = 'Saved.'; setTimeout(function () { $('goalInfo').textContent = ''; }, 1500); }, function () { $('goalInfo').textContent = 'Not saved.'; });
  }
  window.addEventListener('pagehide', function () { if (goalTimer) putGoals(); });
  function trackOptions(sel) {
    var list = tracks.slice(); if (sel && list.indexOf(sel) < 0) list.unshift(sel);
    return '<option value="">Pick a track</option>' + list.map(function (t) { return '<option' + (t === sel ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
  }
  function renderGoals() {
    var keys = Object.keys(goals);
    $('goalTbl').innerHTML = '<thead><tr><th>Track</th><th class="num">Laps a stint</th><th></th></tr></thead><tbody>' + (keys.length ? keys.map(function (k, i) {
      return '<tr data-i="' + i + '"><td><select class="sel cell" data-f="track">' + trackOptions(k) + '</select></td><td class="num"><input class="input cell mono" data-f="goal" value="' + (goals[k] > 0 ? goals[k] : '') + '" placeholder="e.g. 26" style="width:90px"></td>' +
        '<td><button class="xbtn" data-del="' + i + '" title="Remove">×</button></td></tr>';
    }).join('') : '<tr><td colspan="3" class="empty">No tracks yet.</td></tr>') + '</tbody>';
    if ($('goalNowIn') && document.activeElement !== $('goalNowIn')) renderNow();
  }
  $('goalTbl').onchange = function (e) {
    var tr = e.target.closest('tr[data-i]'); if (!tr) return;
    var keys = Object.keys(goals), k = keys[Number(tr.getAttribute('data-i'))], f = e.target.getAttribute('data-f');
    if (f === 'track') {
      var v = e.target.value, n = {}; keys.forEach(function (x) { if (x === k) { if (v && !(v in goals && v !== k)) n[v] = goals[k]; else n[x] = goals[x]; } else n[x] = goals[x]; });
      goals = n; renderGoals();
    } else if (f === 'goal') { var g = Math.round(Number(String(e.target.value).replace(',', '.'))); goals[k] = g > 0 ? g : 0; }
    saveGoals();
  };
  $('goalTbl').onclick = function (e) { var d = e.target.getAttribute('data-del'); if (d === null) return; delete goals[Object.keys(goals)[Number(d)]]; renderGoals(); saveGoals(); };
  $('goalAdd').onclick = function () { if (!('' in goals)) goals[''] = 0; renderGoals(); };
  // the track you are on (the game, every 10 s) with its goal; not in the game: a track you pick (kept in this browser)
  var gameTrack = '', pickTrack = (function () { try { return localStorage.getItem('pw-goal-track') || ''; } catch (e) { return ''; } })();
  function renderNow() {
    var t = gameTrack || pickTrack, g = t && goals[t] > 0 ? goals[t] : '';
    $('goalNow').innerHTML = '<div class="form" style="max-width:520px"><label class="field">' + (gameTrack ? 'Current track (from the game)' : 'Track (not in the game: pick one)') +
      (gameTrack ? '<div class="input" style="min-width:0">' + esc(gameTrack) + '</div>' : '<select class="sel" id="goalPick">' + trackOptions(pickTrack) + '</select>') + '</label>' +
      '<label class="field">Laps a stint<input class="input" id="goalNowIn" value="' + g + '" placeholder="' + (t ? 'none: e.g. 26' : 'pick a track first') + '"' + (t ? '' : ' disabled') + '></label></div>';
  }
  $('goalNow').onchange = function (e) {
    if (e.target.id === 'goalPick') { pickTrack = e.target.value; try { localStorage.setItem('pw-goal-track', pickTrack); } catch (er) {} renderNow(); return; }
    if (e.target.id === 'goalNowIn') {
      var t = gameTrack || pickTrack, v = Number(String(e.target.value).replace(',', '.')); if (!t) return;
      if (v > 0) goals[t] = Math.round(v); else delete goals[t];
      renderGoals(); saveGoals();
    }
  };
  function gameNow() {
    H.json('api/race-live').then(function (x) {
      var raw = x && x.session ? x.session.track : '', n = raw ? (R.trackName(raw, '') || raw) : '';
      if (n !== gameTrack) { gameTrack = n; if (document.activeElement && document.activeElement.id === 'goalNowIn') return; renderNow(); }
    }, function () {});
  }
  gameNow(); setInterval(function () { if (!document.hidden) gameNow(); }, 10000);
  (function loadGoals() {
    H.saved('api/stintlaps').then(function (j) { goalsRead = true; goals = j && typeof j === 'object' ? j : {}; renderGoals(); renderNow(); }, function () { setTimeout(loadGoals, 2000); });
  })();
  H.json('api/reference').then(function (r) { tracks = Object.keys(R.parse(r.csv)).sort(); renderGoals(); renderNow(); }, function () {});

  // ---------- the layout file: theme, views, hotkeys ----------
  var ws = null, saving = Promise.resolve();
  function load() {
    return fetch('api/layout').then(function (r) { return r.ok ? r.json() : null; }).then(function (raw) {
      if (!raw || !(raw.views || raw.widgets)) { ws = null; return; }
      ws = new P.Workspace({ save: function (file) { return fetch('api/layout', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Page': pageId }, body: JSON.stringify(file) }).then(H.ok); } }, function () { return { widgets: [] }; });
      ws.load(raw);
    }, function () { ws = null; });
  }
  // change the file: read it fresh (the dashboard may have saved meanwhile), change, save; the open dashboard takes it over
  function change(fn, info) {
    saving = saving.then(load).then(function () { if (!ws) throw new Error('no layout file'); fn(ws); return ws.save(); }).then(function () { renderLayout(); if (info) { $(info).textContent = 'Saved: the dashboard follows.'; setTimeout(function () { $(info).textContent = ''; }, 2000); } return true; })
      .catch(function () { if (info) $(info).textContent = 'Not saved: try again.'; return false; });                       // caught: the next change starts fresh
  }
  function renderLayout() {
    var none = '<div class="faint">Open the dashboard once first: it makes its layout file.</div>';
    if (!ws) { $('themeForm').innerHTML = none; $('viewSel').innerHTML = ''; $('keyList').innerHTML = none; return; }
    // theme: the same choices as the dashboard's Theme panel (theme.js themeOptions)
    $('themeForm').innerHTML = P.theme.themeOptions(ws.theme()).map(function (o) {
      var input = o.type === 'select' ? '<select class="sel" data-t="' + o.key + '">' + o.choices.map(function (c) { return '<option value="' + esc(c[0]) + '"' + (c[0] === o.value ? ' selected' : '') + '>' + esc(c[1]) + '</option>'; }).join('') + '</select>'
        : o.type === 'bool' ? '<select class="sel" data-t="' + o.key + '"><option value="1"' + (o.on ? ' selected' : '') + '>On</option><option value="0"' + (o.on ? '' : ' selected') + '>Off</option></select>'
        : '<input class="input short" data-t="' + o.key + '" value="' + esc(o.value) + '">';
      return '<label class="field">' + esc(o.label) + input + '</label>';
    }).join('');
    $('viewSel').innerHTML = ws.names().map(function (n) { return '<option' + (n === ws.file.current ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
    renderKeys();
  }
  $('themeForm').onchange = function (e) {
    var k = e.target.getAttribute('data-t'); if (!k) return;
    var v = e.target.value; if (k === 'strips') v = v === '1';
    change(function (w) { P.theme.setThemeOption(w.theme(), k, v); }, 'themeInfo');
  };
  $('viewSel').onchange = function () { var v = this.value; change(function (w) { w.select(v); }, 'viewInfo'); };
  $('exportBtn').onclick = function () {
    if (!ws) return;
    var blob = new Blob([JSON.stringify(ws.exportData(), null, 1)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'My LMU Hub layout.json'; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  $('importBtn').onclick = function () { $('importFile').value = ''; $('importFile').click(); };
  $('importFile').onchange = function () {
    var file = this.files && this.files[0]; if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      var data; try { data = JSON.parse(rd.result); } catch (e) { MyLMUHub.dialog.alert('That is not a layout file.'); return; }
      if (!data || !data.views) { MyLMUHub.dialog.alert('That is not a layout file.'); return; }
      (data.theme ? MyLMUHub.dialog.confirm('Also use the theme (colours, fonts) of this layout?', { title: 'Import a layout', ok: 'Use the theme' }) : Promise.resolve(false)).then(function (theme) {
        var added = [];
        change(function (w) { added = w.importData(data, !!theme); }, 'viewInfo');
        saving.then(function (saved) { MyLMUHub.dialog.alert(!saved ? 'Not saved: try again.' : added.length ? 'Added: ' + added.join(', ') : 'No views in that file.'); });
      });
    };
    rd.readAsText(file);
  };

  // ---------- hotkeys (layout.json keys; the dashboard window registers them with Windows) ----------
  var webview = root.chrome && root.chrome.webview, capture = null, refused = [];
  function keyStatus() { H.json('api/hotkey-status').then(function (o) { var f = (o && o.failed) || []; if (JSON.stringify(f) !== JSON.stringify(refused)) { refused = f; renderKeys(); } }, function () {}); }
  keyStatus(); setInterval(function () { if (!document.hidden) keyStatus(); }, 10000);
  function renderKeys() {
    if (!ws) return;
    var k = ws.file.keys, act = k.act || {}, rows = [['>', 'Next view (goes round)', k.next], ['<', 'Previous view (goes round)', k.prev || '']].concat(ws.names().map(function (n) { return [n, n, k.views[n] || '']; }))
      .concat([['!lapsUp', 'Fuel widget: stint laps + 1', act.lapsUp || ''], ['!lapsDown', 'Fuel widget: stint laps − 1', act.lapsDown || '']]);
    $('keyList').innerHTML = '<table class="tbl"><tbody>' + rows.map(function (r, i) {
      var bad = r[2] && refused.indexOf(r[2]) >= 0;                                                     // Windows refused it: another program uses it
      return '<tr><td>' + esc(r[1]) + '</td><td class="num mono"' + (bad ? ' style="color:var(--red)" title="This key cannot be used as a hotkey. Pick another one."' : '') + '>' +
        (capture === r[0] ? '<span style="color:var(--lime)">press a key or button…</span>' : esc(ws.keyLabel(r[2]) || '-') + (bad ? ' (not usable)' : '')) + '</td>' +
        '<td style="text-align:right"><button class="btn" data-set="' + i + '">Set</button> <button class="btn" data-clear="' + i + '"' + (r[2] ? '' : ' disabled') + '>×</button></td></tr>';
    }).join('') + '</tbody></table>';
    $('keyList')._rows = rows;
    var set = rows.filter(function (r) { return r[2]; }).length; $('advInfo').textContent = set ? set + (set === 1 ? ' hotkey set' : ' hotkeys set') : 'no hotkeys set';
  }
  function startCapture(t) { capture = t; if (webview && webview.postMessage) try { webview.postMessage({ padLearn: true }); } catch (e) {} renderKeys(); }
  function stopCapture() { capture = null; if (webview && webview.postMessage) try { webview.postMessage({ padLearn: false }); } catch (e) {} renderKeys(); }
  function setKey(target, combo, label) { stopCapture(); change(function (w) { w.setKey(target, combo, label); }); }
  $('keyList').onclick = function (e) {
    var rows = $('keyList')._rows, s = e.target.getAttribute('data-set'), c = e.target.getAttribute('data-clear');
    if (s !== null) startCapture(rows[+s][0]);
    if (c !== null) setKey(rows[+c][0], '');
  };
  document.addEventListener('keydown', function (ev) {
    if (capture === null) return;
    if (ev.key === 'Escape') { stopCapture(); ev.preventDefault(); return; }
    var combo = P.comboOf(ev); if (!combo) return;
    setKey(capture, combo); ev.preventDefault(); ev.stopPropagation();
  }, true);
  if (webview && webview.addEventListener) webview.addEventListener('message', function (ev) { var d = ev.data || {}; if (d.padLearned && capture !== null) setKey(capture, d.padLearned, d.padName); });
  window.addEventListener('beforeunload', function () { if (capture !== null) stopCapture(); });

  // ---------- Advanced (hotkeys, network): folded by default, the choice kept ----------
  var advOpen = false; try { advOpen = localStorage.getItem('pw-rc-advanced-open') === '1'; } catch (e) {}
  function foldAdv() { $('advBody').hidden = !advOpen; $('advArrow').innerHTML = advOpen ? '&#9662;' : '&#9656;'; }
  $('advHead').onclick = function () { advOpen = !advOpen; try { localStorage.setItem('pw-rc-advanced-open', advOpen ? '1' : '0'); } catch (e) {} foldAdv(); };
  foldAdv();

  load().then(renderLayout);

  // ---------- network ----------
  function netLoad() {
    H.json('api/net').then(function (n) {
      var h = n.on ? (n.urls.length ? n.urls.map(function (u) { return '<div style="display:flex;gap:10px;align-items:center;margin:4px 0"><span class="mono" style="user-select:all">' + esc(u) + '</span><button class="btn" data-copy="' + esc(u) + '">Copy</button></div>'; }).join('')
          : '<div class="faint">No network address found (is this PC on a network?).</div>') + '<div style="margin-top:10px"><button class="btn" data-net="off">Turn off</button></div>'
        : (n.error ? '<div style="color:var(--red)">' + esc(n.error) + '</div>' : '') + '<div>Off.</div><div style="margin-top:10px"><button class="btn lime" data-net="on">Turn on</button></div>';
      if (n.on && ws) h += '<div class="sub" style="margin:12px 0 4px 0">A view per device: each view has its own address.</div>' + ws.names().map(function (v) {
        var a = n.urls[0] + 'index.html?view=' + encodeURIComponent(v); return '<div style="display:flex;gap:10px;align-items:center;margin:4px 0"><b>' + esc(v) + '</b><span class="mono faint" style="user-select:all">' + esc(a) + '</span><button class="btn" data-copy="' + esc(a) + '">Copy</button></div>';
      }).join('');
      $('netBody').innerHTML = h; $('netBody').className = '';
    }, function () { $('netBody').textContent = 'Not available.'; });
  }
  function netDo(what) {
    return H.json('api/net?do=' + what, { method: 'POST' }).then(function (x) {
      if (x.result === 'setup') return MyLMUHub.dialog.confirm('Windows has to allow this once: an admin prompt follows.\n\nIt lets My LMU Hub use port ' + x.info.port + ' for your home network and opens the firewall for it on PRIVATE networks only (home / work, not public Wi-Fi).', { title: 'Home network access', ok: 'Continue' }).then(function (y) { if (y) return netDo('setup'); netLoad(); });
      if (x.result) MyLMUHub.dialog.alert('Network access did not start: ' + x.result);
      netLoad();
    });
  }
  $('netBody').onclick = function (e) {
    var t = e.target, d = t.getAttribute('data-net'), c = t.getAttribute('data-copy');
    if (d) { t.disabled = true; t.textContent = 'one moment...'; netDo(d); }
    if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { var was = t.textContent; t.textContent = 'Copied'; setTimeout(function () { t.textContent = was; }, 1500); });
  };
  netLoad();

  // ---------- spectate ----------
  var spec = null;
  function specLoad() { H.json('api/spectate').then(function (i) { spec = i || { target: null, cars: [] }; specRender(); }, function () { $('specList').textContent = 'Not available.'; }); }
  function specRender() {
    if (!spec) return;
    var t = spec.target, q = $('specFind').value.trim().toLowerCase(), order = {}, cars = (spec.cars || []).slice(), cls = null, n = 0, h = '';
    cars.forEach(function (c) { if (!(c.cls in order)) order[c.cls] = Object.keys(order).length; });
    cars.sort(function (a, b) { return order[a.cls] - order[b.cls] || a.place - b.place; });
    h += '<div class="spec-row' + (t ? '' : ' on') + '" data-i="-1">Automatic: my car / my names</div>';
    cars.forEach(function (c, i) {
      if (c.cls !== cls) { cls = c.cls; n = 0; if (!q) h += '<div class="faint" style="margin:10px 0 4px 0;font-weight:700">' + esc(cls || '-') + '</div>'; }
      n++;
      if (q && (c.driver + ' ' + c.entry).toLowerCase().indexOf(q) < 0) return;
      h += '<div class="spec-row' + (t && t.driver === c.driver ? ' on' : '') + '" data-i="' + i + '"><span class="faint">P' + n + '</span> <b>' + esc(c.driver) + (c.player ? ' (you)' : '') + '</b> <span class="faint">' + esc(c.entry) + '</span></div>';
    });
    if (!cars.length) h += '<div class="faint" style="margin-top:8px">No session: start Le Mans Ultimate and join one.</div>';
    $('specList').innerHTML = h; $('specList').className = ''; $('specList')._cars = cars;
  }
  $('specList').onclick = function (e) {
    var r = e.target.closest('[data-i]'); if (!r) return;
    var i = Number(r.getAttribute('data-i')), c = $('specList')._cars[i], body = i < 0 ? {} : { driver: c.driver, entry: c.entry };
    fetch('api/spectate', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(specLoad);
  };
  $('specFind').oninput = specRender; $('specRefresh').onclick = specLoad;
  specLoad(); setInterval(function () { if (!document.hidden) specLoad(); }, 10000);
})(typeof window !== 'undefined' ? window : globalThis);
