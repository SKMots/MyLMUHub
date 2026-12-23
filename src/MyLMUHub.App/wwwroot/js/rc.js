// Hub page "Race Control": the dashboard's settings (owner picked BIG PREVIEW, 2026-12-23, docs/DESIGN.md section 7): five questions left, a still drawing of the view the
// dashboard shows on the right (dash-picture.js). Look, view and hotkeys are in layout.json: saving it tells an open dashboard, which takes them over (DashServer 'layout' message,
// app.js fromFile). Laps a stint per track (stintlaps.json, the fuel widget's live VE goal reads it), whose car to follow (api/spectate), other screens (api/net).
(function (root) {
  'use strict';
  var P = root.MyLMUHub, H = P.hub, R = P.paceRef, esc = H.esc, say = H.say, D = P.dashPicture;
  var $ = function (id) { return document.getElementById(id); };
  var put = function (id, html) { var e = $(id); if (e._h !== html) { e.innerHTML = html; e._h = html; } };   // drawn again only when something changed
  H.header('rc');
  if (H.inApp) H.json('api/pace?light=1').then(function (i) { H.setWho(i.names && i.names[0]); }, function () {});   // your name top right, as on the other pages
  var pageId = 'hub' + Math.random().toString(36).slice(2, 8);

  $('openBtn').onclick = function () { H.openRaceControl(); if (H.inApp) say('Opening...'); };
  if (!H.inApp) {
    $('side').hidden = true; $('page').classList.add('alone'); put('pic', D.draw(D.START, {})); $('picSay').textContent = 'Open this page in the app to change your dashboard.';
    return;
  }
  function row(b, small, ctl) { return '<div class="st-r"><span class="f"><b>' + b + '</b>' + (small ? '<small>' + small + '</small>' : '') + '</span>' + ctl + '</div>'; }
  function count(n, one, more) { return n + ' ' + (n === 1 ? one : more); }

  // which question is open: the look; in a session your laps, or the car you chose to follow (once, and only if you did not click yet)
  var touched = false; $('side').addEventListener('click', function () { touched = true; });
  function openQ(q) { if (touched) return; touched = true; [].forEach.call(document.querySelectorAll('.dq'), function (d) { d.open = d.getAttribute('data-q') === q; }); }
  function glides() { [].forEach.call(document.querySelectorAll('.rc .seg'), H.glide); }
  [].forEach.call(document.querySelectorAll('.dq'), function (d) { d.addEventListener('toggle', glides); }); root.addEventListener('resize', glides);

  // ---------- laps a stint per track ----------
  var goals = {}, goalsRead = false, tracks = [], goalTimer = null, gameTrack = '';
  function saveGoals() { if (!goalsRead) return; clearTimeout(goalTimer); goalTimer = setTimeout(putGoals, 400); }
  function putGoals() {
    clearTimeout(goalTimer); goalTimer = null;
    var out = {}; Object.keys(goals).forEach(function (k) { if (k && goals[k] > 0) out[k] = goals[k]; });
    fetch('api/stintlaps', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(out), keepalive: true }).then(H.ok).then(function () { say('Saved'); }, function () { say('Not saved. Try again.', true); });
  }
  root.addEventListener('pagehide', function () { if (goalTimer) putGoals(); });
  function sumLaps() {
    var n = Object.keys(goals).filter(function (k) { return goals[k] > 0; }).length;
    put('sum-laps', !goalsRead ? '&nbsp;' : gameTrack ? (goals[gameTrack] > 0 ? goals[gameTrack] + ' here, now' : 'Not set for this track') : n ? count(n, 'track', 'tracks') + ' set' : 'Not set yet');
  }
  function renderGoals() {
    sumLaps(); if (!goalsRead) return;
    var keys = Object.keys(goals); if (gameTrack) keys = [gameTrack].concat(keys.filter(function (k) { return k !== gameTrack; }));
    put('goalList', keys.map(function (k) {
      var g = goals[k] > 0 ? goals[k] : 0, off = g ? '' : ' disabled';
      return '<div data-track="' + esc(k) + '">' + row(esc(k), k === gameTrack ? '<span class="good">you are here now</span>' : '', '<span class="rc-step"><button type="button" data-d="-1" aria-label="One lap less"' + off + '>&minus;</button><input inputmode="numeric" maxlength="3" value="' + (g || '') + '" placeholder="laps" aria-label="Laps a stint, ' + esc(k) + '"><button type="button" data-d="1" aria-label="One lap more"' + off + '>+</button></span>' +
        '<button type="button" class="btn grey rc-x" data-del title="Remove" aria-label="Remove ' + esc(k) + '"' + (k in goals ? '' : ' disabled') + '>&times;</button>') + '</div>';
    }).join('') || '<p>No tracks yet. Set your laps and the fuel widget says PUSH, ON TARGET or LIFT.</p>');
    put('goalAdd', '<option value="">Add a track</option>' + tracks.filter(function (t) { return !(t in goals) && t !== gameTrack; }).map(function (t) { return '<option>' + esc(t) + '</option>'; }).join(''));
  }
  function goalRow(e) { var r = e.target.closest('[data-track]'); return r && r.getAttribute('data-track'); }
  function goalIn(k) { return [].filter.call($('goalList').children, function (r) { return r.getAttribute('data-track') === k; }).map(function (r) { return r.querySelector('input'); })[0]; }
  function setGoal(k, v) { goals[k] = v > 0 ? Math.min(999, Math.round(v)) : 0; $('goalList')._h = ''; renderGoals(); saveGoals(); }
  $('goalList').onchange = function (e) { var k = goalRow(e); if (k) setGoal(k, Number(e.target.value.replace(',', '.'))); };
  $('goalList').onclick = function (e) {
    var k = goalRow(e), b = e.target.closest('button'); if (!k || !b) return;
    if (b.hasAttribute('data-del')) { delete goals[k]; renderGoals(); saveGoals(); return; }
    var d = b.getAttribute('data-d'); setGoal(k, Math.max(1, goals[k] + Number(d)));
    var i = goalIn(k), again = i && i.parentNode.querySelector('[data-d="' + d + '"]'); if (again) again.focus();             // the row was drawn again
  };
  $('goalAdd').onchange = function () { var t = this.value; if (!t) return; goals[t] = 0; renderGoals(); this.value = ''; var i = goalIn(t); if (i) i.focus(); };
  function gameNow() {
    H.json('api/race-live').then(function (x) {
      var raw = x && x.session ? x.session.track : '', n = raw ? (R.trackName(raw, '') || raw) : '';
      if (n === gameTrack || $('goalList').contains(document.activeElement)) return;                                          // not while you type
      gameTrack = n; renderGoals();
    }, function () {});
  }
  function loadGoals() {
    if (goalTimer || $('goalList').contains(document.activeElement)) return;
    H.saved('api/stintlaps').then(function (j) { if (goalTimer) return; goalsRead = true; goals = j && typeof j === 'object' ? j : {}; renderGoals(); }, function () { setTimeout(loadGoals, 2000); });
  }
  loadGoals(); gameNow();
  H.json('api/reference').then(function (r) { tracks = Object.keys(R.parse(r.csv)).sort(); renderGoals(); }, function () {});

  // ---------- the layout file: look, views, hotkeys ----------
  var ws = null, broken = false, saving = Promise.resolve();
  function load() {
    return fetch('api/layout').then(function (r) { if (!r.ok && r.status !== 404) throw 0; return r.ok ? r.json() : null; }).then(function (raw) {
      broken = false; if (!raw || !(raw.views || raw.widgets)) { ws = null; return; }
      ws = new P.Workspace({ save: function (file) { return fetch('api/layout', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Page': pageId }, body: JSON.stringify(file) }).then(H.ok); } }, function () { return { widgets: [] }; });
      ws.load(raw);
    }).catch(function () { ws = null; broken = true; });
  }
  // change the file: read it fresh (the dashboard may have saved meanwhile), change, save; the open dashboard takes it over
  function change(fn) {
    return (saving = saving.then(load).then(function () { if (!ws) throw new Error('no layout file'); fn(ws); return ws.save(); }).then(function () { renderLayout(); say('Saved'); return true; })
      .catch(function () { say('Not saved. Try again.', true); return load().then(function () { renderLayout(); return false; }); }));   // caught: the next change starts fresh, the page shows what is really saved
  }
  function short(t) { return t.replace(/ \(.*/, ''); }
  var LABEL = { textSize: 'Text size (%)', radius: 'Corner rounding', logos: 'Car logos', icons: 'Icons', look: 'Details', texture: 'Panel texture', backdrop: 'Page background', strips: 'Coloured strip on top of panels' };   // in this order
  var TABS = { logos: 1, look: 1, backdrop: 1 }, UNIT = { textSize: 5, radius: 1 }, opt = {};
  // the look: the same choices as the dashboard's Theme panel (theme.js themeOptions), built once, then only the values change
  function buildLook(opts) {
    var by = {}; opts.forEach(function (o) { by[o.key] = o; });
    $('lookBody').innerHTML = '<div class="rc-looks" id="looks">' + by.preset.choices.map(function (c) { return '<button type="button" data-v="' + c[0] + '" title="' + esc(c[1]) + '">' + D.draw(D.MINI, { preset: c[0] }) + '<span>' + esc(short(c[1])) + '</span></button>'; }).join('') + '</div>' +
      Object.keys(LABEL).map(function (k) {
        var o = by[k], a = ' aria-label="' + LABEL[k] + '"';
        return row(LABEL[k], '', TABS[k] ? '<span class="seg" data-t="' + k + '" role="group"' + a + '>' + o.choices.map(function (c) { return '<button type="button" data-v="' + c[0] + '" title="' + esc(c[1]) + '">' + esc(short(c[1])) + '</button>'; }).join('') + '</span>'
          : o.type === 'select' ? '<select class="sel" data-t="' + k + '"' + a + '>' + o.choices.map(function (c) { return '<option value="' + c[0] + '">' + esc(c[1]) + '</option>'; }).join('') + '</select>'
          : o.type === 'bool' ? '<input type="checkbox" role="switch" class="st-sw" data-t="' + k + '"' + a + '>'
          : '<span class="rc-step" data-min="' + o.min + '" data-max="' + o.max + '"><button type="button" data-d="-1" aria-label="Less">&minus;</button><input inputmode="numeric" maxlength="3" data-t="' + k + '"' + a + '><button type="button" data-d="1" aria-label="More">+</button></span>');
      }).join('') + '<p>One colour or another font: in the dashboard, press E, then Theme.</p>';
  }
  function showLook() {
    var opts = P.theme.themeOptions(ws.theme()); if (!$('looks')) buildLook(opts);
    opts.forEach(function (o) {
      var v = opt[o.key] = o.type === 'bool' ? o.on : o.value, e = o.key === 'preset' ? $('looks') : $('lookBody').querySelector('[data-t="' + o.key + '"]');
      if (o.type === 'bool') e.checked = v; else if (e.value !== undefined) { if (e !== document.activeElement && !numT[o.key]) e.value = v; }
      else { [].forEach.call(e.children, function (b) { var on = b.getAttribute('data-v') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); if (e.className.indexOf('seg') === 0) H.glide(e); }
    });
    put('sum-look', esc(short(P.theme.PRESETS[opt.preset].name)));
  }
  function setOpt(k, v) { return change(function (w) { P.theme.setThemeOption(w.theme(), k, v); }); }
  // a number: shown at once, saved when you stop clicking
  var numT = {};
  function setNum(i, wait) {
    var k = i.getAttribute('data-t'), box = i.parentNode, v = Math.round(Number(i.value.replace(',', '.'))); if (!i.value.trim() || !isFinite(v)) v = opt[k];
    v = Math.max(Number(box.getAttribute('data-min')), Math.min(Number(box.getAttribute('data-max')), v)); i.value = v; clearTimeout(numT[k]);
    numT[k] = setTimeout(function () { numT[k] = 0; if (v !== opt[k]) setOpt(k, v); }, wait);
  }
  $('lookBody').onchange = function (e) { var k = e.target.getAttribute('data-t'); if (!k) return; if (UNIT[k]) setNum(e.target, 0); else setOpt(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value); };
  $('lookBody').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-d')) { var i = b.parentNode.querySelector('input'); i.value = Number(i.value) + Number(b.getAttribute('data-d')) * UNIT[i.getAttribute('data-t')]; setNum(i, 300); return; }
    var v = b.getAttribute('data-v'), k = b.parentNode.getAttribute('data-t') || 'preset'; if (v === opt[k]) return;
    if (k !== 'preset') { setOpt(k, v); return; }
    // another theme starts fresh (theme.js): say so when you changed colours or the font yourself
    var th = ws.theme(), own = Object.keys(th.colors || {}).length || th.font;
    (own ? P.dialog.confirm('You changed colours or the font of this look yourself. Another look starts fresh: your own changes are gone.', { title: 'Change the look', ok: 'Change it' }) : Promise.resolve(true)).then(function (y) { if (y) setOpt('preset', v); });
  };

  function renderLayout() {
    var none = broken ? '<p class="loss">Could not read the layout. Close and open this page to try again.</p>' : '<p>Open the dashboard once: then you can change this here.</p>', names = ws ? ws.names() : [];
    $('fileBtns').hidden = !ws;
    $('picSay').textContent = ws ? 'A drawing, with made-up numbers. Move, resize or add widgets, or make a view: in the dashboard, press E.' : broken ? '' : 'This is how it starts. Open it once, then you can change everything here.';
    if (ws) { var kind = ws.baseKind(); put('pic', D.draw(ws.current().widgets, ws.theme(), P.canvasFor(kind))); showLook(); }
    else { put('pic', broken ? none : D.draw(D.START, {})); $('lookBody').innerHTML = none; put('sum-look', broken ? 'Not available' : 'Lime'); }
    // few short names = tabs, else a list
    if (names.length < 2) put('viewPick', ''); else {
      var tabs = names.length <= 4 && names.join('').length <= 48, sig = JSON.stringify([tabs, names]), box = $('viewPick');
      if (box._h !== sig) { box._h = sig; box.innerHTML = tabs ? '<span class="seg" role="group" aria-label="The dashboard shows">' + names.map(function (n) { return '<button type="button" data-v="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</span>' : '<select class="sel" aria-label="The dashboard shows">' + names.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select>'; }
      if (tabs) { [].forEach.call(box.firstChild.children, function (b) { var on = b.getAttribute('data-v') === ws.file.current; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); H.glide(box.firstChild); } else box.firstChild.value = ws.file.current;
    }
    renderKeys(none); renderNet();
  }
  function pickView(v) { if (ws && v && v !== ws.file.current) change(function (w) { w.select(v); }); }
  $('viewPick').onclick = function (e) { var b = e.target.closest('button'); if (b) pickView(b.getAttribute('data-v')); };
  $('viewPick').onchange = function (e) { pickView(e.target.value); };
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
      var data; try { data = JSON.parse(rd.result); } catch (e) { P.dialog.alert('That is not a layout file.'); return; }
      if (!data || !data.views) { P.dialog.alert('That is not a layout file.'); return; }
      (data.theme ? P.dialog.confirm('Its views are added next to yours. Also use its look (colours, fonts)?', { title: 'Import a layout', ok: 'Views and look', cancel: 'Only the views' }) : Promise.resolve(false)).then(function (theme) {
        var added = [];
        change(function (w) { added = w.importData(data, !!theme); }).then(function (saved) { P.dialog.alert(!saved ? 'Not saved: try again.' : added.length ? 'Added: ' + added.join(', ') : 'No views in that file.'); });
      });
    };
    rd.readAsText(file);
  };

  // ---------- hotkeys (layout.json keys; the dashboard window registers them with Windows) ----------
  var webview = root.chrome && root.chrome.webview, capture = null, refused = [], keyRows = [];
  function keyStatus() { H.json('api/hotkey-status').then(function (o) { var f = (o && o.failed) || []; if (JSON.stringify(f) !== JSON.stringify(refused)) { refused = f; renderKeys(); } }, function () {}); }
  function renderKeys(none) {
    if (!ws) { if (none) { put('keyList', none); put('sum-keys', broken ? 'Not available' : 'None'); } return; }
    var k = ws.file.keys, act = k.act || {}, wrong = 0;
    keyRows = [['>', 'Next view', k.next, 'goes round'], ['<', 'Previous view', k.prev || '', 'goes round']].concat(ws.names().map(function (n) { return [n, n, k.views[n] || '', '']; }))
      .concat([['!lapsUp', 'One lap more in the stint', act.lapsUp || '', 'fuel widget'], ['!lapsDown', 'One lap less in the stint', act.lapsDown || '', 'fuel widget']]);
    put('keyList', keyRows.map(function (r, i) {
      var bad = r[2] && refused.indexOf(r[2]) >= 0; if (bad) wrong++;                                       // Windows refused it: another program uses it
      if (capture === r[0]) return row(esc(r[1]), 'Esc = cancel', '<span class="rc-key cap">Press a key or a button…</span><button type="button" class="btn grey" data-stop>Cancel</button>');
      return row(esc(r[1]), bad ? '<span class="loss">another program uses this key</span>' : r[3], '<span class="rc-key' + (bad ? ' bad' : r[2] ? '' : ' none') + '">' + (esc(ws.keyLabel(r[2])) || 'none') + '</span><button type="button" class="btn grey" data-set="' + i + '">' + (r[2] ? 'Change' : 'Set') + '</button>' +
        (r[2] ? '<button type="button" class="btn grey rc-x" data-clear="' + i + '" title="Remove" aria-label="Remove the key for ' + esc(r[1]) + '">&times;</button>' : ''));
    }).join(''));
    var set = keyRows.filter(function (r) { return r[2]; }).length;
    put('sum-keys', wrong ? '<span class="loss">' + count(wrong, 'key does not work', 'keys do not work') + '</span>' : set ? count(set, 'key', 'keys') + ' set' : 'None');
  }
  function learn(on) { if (webview && webview.postMessage) try { webview.postMessage({ padLearn: on }); } catch (e) {} renderKeys(); }
  function startCapture(t) { capture = t; learn(true); }
  function stopCapture() { capture = null; learn(false); }
  function setKey(target, combo, label) { stopCapture(); change(function (w) { w.setKey(target, combo, label); }); }
  $('keyList').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-stop')) stopCapture(); else if (b.hasAttribute('data-set')) startCapture(keyRows[+b.getAttribute('data-set')][0]); else if (b.hasAttribute('data-clear')) setKey(keyRows[+b.getAttribute('data-clear')][0], '');
  };
  document.querySelector('.dq[data-q="keys"]').addEventListener('toggle', function () { if (!this.open && capture !== null) stopCapture(); });   // folded away: no key is caught unseen
  document.addEventListener('keydown', function (ev) {
    if (capture === null) return;
    if (ev.key === 'Escape') { stopCapture(); ev.preventDefault(); return; }
    var combo = P.comboOf(ev); if (!combo) return;
    setKey(capture, combo); ev.preventDefault(); ev.stopPropagation();
  }, true);
  if (webview && webview.addEventListener) webview.addEventListener('message', function (ev) { var d = ev.data || {}; if (d.padLearned && capture !== null) setKey(capture, d.padLearned, d.padName); });
  root.addEventListener('beforeunload', function () { if (capture !== null) stopCapture(); });

  // ---------- other screens ----------
  var net = null, netBusy = false;
  function netLoad() { return H.json('api/net').then(function (n) { net = n; renderNet(); }, function () { net = false; renderNet(); }); }
  function renderNet() {
    if (net === null) return;
    if (!net) { put('netBody', '<p>Not available.</p>'); put('sum-net', 'Not available'); return; }
    var copy = function (u) { return '<button type="button" class="btn grey" data-copy="' + esc(u) + '">Copy</button>'; }, url = net.on && net.urls[0];
    put('sum-net', net.on ? 'Yes' : net.error ? '<span class="loss">Did not start</span>' : 'No');
    put('netBody', '<label class="st-r"><span class="f"><b>Show it on other screens</b><small>A tablet, laptop or phone at home. This PC has to be on.</small></span><input type="checkbox" role="switch" class="st-sw" id="netSw"' + (net.on ? ' checked' : '') + (netBusy ? ' disabled' : '') + '></label>' +
      (!net.on ? (net.error ? '<p class="loss">' + esc(net.error) + '</p>' : '') : !url ? '<p class="loss">No network address found. Is this PC on a network?</p>'
        : net.urls.map(function (u, i) { return row('<span class="rc-adr">' + esc(u) + '</span>', i ? 'another network of this PC' : 'follows the view you choose here', copy(u)); }).join('') +
          (ws ? ws.names().map(function (v) { var q = 'index.html?view=' + encodeURIComponent(v); return row(esc(v), '<span class="rc-adr">&hellip;/' + esc(q) + '</span>', copy(url + q)); }).join('') : '')));
  }
  function netDo(what) {
    return H.json('api/net?do=' + what, { method: 'POST' }).then(function (x) {
      if (x.result === 'setup') return P.dialog.confirm('Click Yes in the next window. It lets My LMU Hub use port ' + x.info.port + ' and opens the firewall for it on private networks only (home or work, not public Wi-Fi).', { title: 'Windows asks you once', ok: 'Continue' }).then(function (y) { if (y) return netDo('setup'); });
      if (x.result) P.dialog.alert('It did not start: ' + x.result);
    });
  }
  $('netBody').addEventListener('change', function (e) {
    if (e.target.id !== 'netSw') return;
    var on = e.target.checked; netBusy = true; e.target.disabled = true;
    netDo(on ? 'on' : 'off').catch(function () { say('That did not work. Try again.', true); }).then(function () { netBusy = false; $('netBody')._h = ''; netLoad(); });
  });
  $('netBody').addEventListener('click', function (e) { var c = e.target.getAttribute('data-copy'); if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { say('Copied'); }, function () { say('Could not copy. Select the address yourself.', true); }); });

  // ---------- which car it follows ----------
  var spec = null, cars = [];
  function specLoad() { return H.json('api/spectate').then(function (i) { spec = i || { target: null, cars: [] }; specRender(); }, function () { spec = null; put('specAuto', '<p class="loss">Cannot read the cars right now. It tries again by itself.</p>'); put('specList', ''); $('specFind').hidden = true; put('sum-follow', 'Not available'); }); }
  function carRow(i, on, place, name, small) { return '<button type="button" class="rc-car' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-i="' + i + '"><span>' + place + '</span><b>' + name + '</b><small>' + small + '</small></button>'; }
  function specRender() {
    if (!spec) return;
    var t = spec.target, q = $('specFind').value.trim().toLowerCase(), order = {}, cls = null, n = 0, h = '', here = false, had = document.activeElement, back = $('specList').contains(had) ? had.getAttribute('data-i') : null;
    cars = (spec.cars || []).slice();
    cars.forEach(function (c) { if (!(c.cls in order)) order[c.cls] = Object.keys(order).length; if (t && t.driver === c.driver) here = true; });
    cars.sort(function (a, b) { return order[a.cls] - order[b.cls] || a.place - b.place; });
    cars.forEach(function (c, i) {
      if (c.cls !== cls) { cls = c.cls; n = 0; if (!q) h += '<h4>' + esc(cls || '-') + '</h4>'; }
      n++;
      if (q && (c.driver + ' ' + c.entry).toLowerCase().indexOf(q) < 0) return;
      h += carRow(i, !!t && t.driver === c.driver, 'P' + n, esc(c.driver) + (c.player ? ' (you)' : ''), esc(c.entry));
    });
    put('specAuto', carRow(-1, !t, '', 'Automatic', 'your car, or a driver with your name') + (t && !here ? carRow(-2, true, '', esc(t.driver), cars.length ? 'not in this session' : 'chosen earlier') : '') + (t ? '<p>Your own car always comes first while you drive it.</p>' : ''));
    $('specFind').hidden = !cars.length;
    put('specList', cars.length ? h || '<p>Nobody with that name.</p>' : '<p>Another car? The list shows here once you are in a session.</p>');
    put('sum-follow', t ? esc(t.driver) : 'Automatic');
    if (back !== null && !had.isConnected) { var b = $('specList').querySelector('[data-i="' + back + '"]'); if (b) b.focus({ preventScroll: true }); }
    if (cars.length && t && !seen) { seen = true; toCar(); }
    if (cars.length) openQ(t ? 'follow' : 'laps');
  }
  // a long list opens at the car you chose
  var seen = false;
  function toCar() { var on = $('specList').querySelector('.on'); if (on) $('specList').scrollTop = on.offsetTop - $('specList').offsetTop - 80; }
  document.querySelector('.dq[data-q="follow"]').addEventListener('toggle', function () { if (this.open) toCar(); });
  function pickCar(e) {
    var r = e.target.closest('[data-i]'); if (!r) return; var i = Number(r.getAttribute('data-i')), c = cars[i]; if (i === -2 || (i >= 0 && !c)) return;
    fetch('api/spectate', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(i < 0 ? {} : { driver: c.driver, entry: c.entry }) }).then(H.ok).then(function () { say('Saved'); return specLoad(); }).catch(function () { say('Not saved. Try again.', true); });
  }
  $('specAuto').onclick = $('specList').onclick = pickCar;
  $('specFind').oninput = specRender;

  saving = saving.then(load).then(renderLayout); netLoad(); specLoad(); keyStatus();
  setInterval(function () { if (document.hidden) return; gameNow(); keyStatus(); specLoad(); }, 10000);
  // back on this page (the dashboard may have changed or made its layout, a hotkey your laps): read them again
  root.addEventListener('focus', function () { if (capture !== null) return; saving = saving.then(load).then(renderLayout); loadGoals(); });
})(typeof window !== 'undefined' ? window : globalThis);
