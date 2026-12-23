// Strategy page, "Make the plan" (new look 2026-12-23, docs/DESIGN.md section 7): five questions on the left, the stints that come out on the right. Your plans (api/strategy, one JSON file; outside the app: this browser), the form, and the stint plan
// from strategy-math.js. "Fill from my result files" takes pace, VE per lap, tyre wear per lap and the pit stop loss from your Race Pace sessions on that track + class.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, R = P.paceRef, SM = P.strategyMath, H = P.hub, esc = H.esc;
  function $(id) { return document.getElementById(id); }
  var CLASSES = [['LMH', 'Hypercar'], ['LMP2wec', 'LMP2'], ['LMP2elms', 'LMP2 ELMS'], ['LMP3', 'LMP3'], ['LMGT3', 'GT3'], ['GTE', 'GTE'], ['Innovative', 'Innovative']];
  var DRIVER_COLORS = [0, 1, 2, 3, 4, 5].map(function (i) { return 'var(--d' + i + ')'; });
  var store = { current: '', plans: [] }, plan = null, ref = {}, myNames = [];
  H.header('strategy');

  // ---------- plans: load / save ----------
  function blank() {
    return { id: 'p' + Date.now().toString(36), name: 'New plan', track: '', cls: 'LMGT3', car: '', length: { kind: 'time', time: 6 * 3600, laps: 0 }, start: '',
      ve: { mode: 'laps', laps: 0, perLap: 0, max: 100 }, pit: { base: 30, tyres: 0, swap: 0 },
      tyres: { mode: 'stints', every: 2, wearPerLap: 0, minLeft: 30, compound: 'Medium', sets: 0 },
      drivers: [{ name: myNames[0] || '', lap: 0, maxStints: 0, maxTime: 0, minTime: 0 }], stints: [] };
  }
  var loaded = false;                                                                  // nothing is saved before your plans were read
  function load() {
    var p = H.inApp ? H.saved('api/strategy')
      : Promise.resolve((function () { try { return JSON.parse(localStorage.getItem('pw-strategy')); } catch (e) { return null; } })());
    p.then(function (s) {
      if (s && Array.isArray(s.plans)) store = s;
      if (!store.plans.length) store.plans.push(blank());
      loaded = true; $('saved').textContent = ''; choose(store.current);
    }, function () { $('saved').textContent = 'Your plans cannot be read right now, trying again...'; setTimeout(load, 2000); });
  }
  var timer = null;
  function saveSoon() {
    if (!loaded) return;
    $('saved').textContent = '';
    clearTimeout(timer); timer = setTimeout(save, 400);
  }
  function save() {
    clearTimeout(timer); timer = null;
    store.current = plan.id; var body = JSON.stringify(store);
    if (H.inApp) return fetch('api/strategy', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: body.length < 60000 }).then(function (r) { $('saved').textContent = r.ok ? 'Saved' : 'Not saved'; }, function () { $('saved').textContent = 'Not saved'; });
    else { try { localStorage.setItem('pw-strategy', body); $('saved').textContent = 'Saved in this browser'; } catch (e) { $('saved').textContent = 'Not saved'; } }
  }
  window.addEventListener('pagehide', function () { if (timer) save(); });                             // a change just before you leave the page (keepalive: the browser takes up to 64 KB)
  var openStint = -1;                                                                  // the stint whose controls are open
  function choose(id) {
    openStint = -1;
    plan = store.plans.filter(function (p) { return p.id === id; })[0] || store.plans[0];
    if (plan.length && plan.length.time >= 100 * 3600) plan.length.time = parseDur(String(Math.round(plan.length.time / 3600)));   // "800" was read as 800 h: it meant 8:00
    $('planSel').innerHTML = store.plans.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p === plan ? ' selected' : '') + '>' + esc(p.name || 'Unnamed') + '</option>'; }).join('');
    fillForm(); drivers(); render(); fromRace(); teamSelect(); loadTeamData(); fromFold();
  }
  // "Start from sessions you drove": open by itself until the plan is filled (track, a lap time, a stint length); opened or closed by hand = kept for that plan
  var fromOpen = {}; try { fromOpen = JSON.parse(localStorage.getItem('pw-strat-from-open') || '{}') || {}; } catch (e) {}
  function filled(p) { return !!(p && p.track && (p.drivers || []).some(function (d) { return d.lap > 0; }) && p.ve && (p.ve.laps > 0 || p.ve.perLap > 0)); }
  function fromFold() { if (plan) $('fromCard').hidden = !(fromOpen[plan.id] !== undefined ? fromOpen[plan.id] : !filled(plan)); }
  function setFrom(open) { fromOpen[plan.id] = open; try { localStorage.setItem('pw-strat-from-open', JSON.stringify(fromOpen)); } catch (e) {} fromFold(); if (open) $('fromCard').scrollIntoView({ block: 'nearest' }); }
  $('fromOpen').onclick = function () { setFrom(true); }; $('fromClose').onclick = function () { setFrom(false); };
  $('planSel').onchange = function () { choose(this.value); saveSoon(); };
  $('newBtn').onclick = function () { var p = blank(); store.plans.push(p); choose(p.id); saveSoon(); };
  $('copyBtn').onclick = function () { var p = JSON.parse(JSON.stringify(plan)); p.id = 'p' + Date.now().toString(36); p.name = plan.name + ' (copy)'; store.plans.push(p); choose(p.id); saveSoon(); };
  function remove() {
    store.plans = store.plans.filter(function (p) { return p !== plan; }); if (!store.plans.length) store.plans.push(blank());
    choose(store.plans[0].id); saveSoon(); $('moreMenu').open = false;
  }
  // hold to delete (docs/DESIGN.md section 4): 0.8 s with the mouse; a short click says so; with the keyboard the normal question
  var held = null, delWord = $('delBtn').firstElementChild;
  function letGo() { clearTimeout(held); held = null; $('delBtn').classList.remove('holding'); }
  $('delBtn').onpointerdown = function (e) { if (e.button) return; $('delBtn').classList.add('holding'); held = setTimeout(function () { letGo(); remove(); }, 800); };
  $('delBtn').onpointerup = $('delBtn').onpointerleave = $('delBtn').onpointercancel = function () { if (held) { letGo(); delWord.textContent = 'Hold to delete'; setTimeout(function () { delWord.textContent = 'Delete this plan'; }, 2000); } };
  $('delBtn').onclick = function (e) {
    if (e.detail) return;
    MyLMUHub.dialog.confirm('Delete the plan "' + (plan.name || 'Unnamed') + '"?', { ok: 'Delete', danger: true }).then(function (y) { if (y) remove(); });
  };
  $('moreMenu').onclick = function (e) { if (e.target.closest('.sp-pop button') && !e.target.closest('#delBtn')) this.open = false; };
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('#moreMenu')) $('moreMenu').open = false; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('moreMenu').open) { $('moreMenu').open = false; $('moreMenu').firstElementChild.focus(); } });
  // the race follows this plan: the same choice as "Plan" on During the race
  $('followBtn').onclick = function () {
    var id = plan.id; if (!H.inApp) { location.href = 'live.html'; return; }
    Promise.resolve(save()).then(function () { return H.saved('api/strategy-live'); }).then(function (o) {
      o = o || {}; o.plan = id; if (o.accepted && o.accepted.plan !== id) delete o.accepted;
      return fetch('api/strategy-live', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
    }).then(function (r) { if (!r.ok) throw new Error(r.status); location.href = 'live.html'; }).catch(function () { $('saved').textContent = 'Could not follow this plan, try again'; });
  };

  // ---------- the form (data-k = the plan field: "ve.perLap") ----------
  function get(path) { return path.split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, plan); }
  function set(path, v) { var ks = path.split('.'), o = plan; for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; }
  var parseDur = SM.parseDur;                                                        // "8:00" / "8" / "800" -> s
  function fillForm() {
    [].forEach.call(document.querySelectorAll('[data-k]'), function (e) { var v = get(e.getAttribute('data-k')); e.value = v === undefined || v === null ? '' : v; });
    if (!plan.ve.mode) plan.ve.mode = 'perLap';                                       // plans made before the choice existed
    segOn('segLen', plan.length.kind); segOn('segVe', plan.ve.mode); veFields();
    $('lenInput').value = plan.length.kind === 'laps' ? (plan.length.laps || '') : F.hm(plan.length.time);
    $('lenInput').placeholder = plan.length.kind === 'laps' ? 'laps' : 'h:mm'; lenHint();
    tyreFields(); options(); $('fillInfo').textContent = '';
  }
  [].forEach.call(document.querySelectorAll('[data-k]'), function (e) {
    e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', function () {
      var k = e.getAttribute('data-k'), v = e.hasAttribute('data-num') ? (k === 've.push' && e.value.trim() === '' ? null : Number(e.value) || 0) : e.value; set(k, v);   // push empty = the default 15 %
      if (k === 'name') $('planSel').options[$('planSel').selectedIndex].textContent = v || 'Unnamed';
      if ((k === 'track' || k === 'cls' || k === 'car') && plan.team) { drivers(); teamUi(); }      // the team race pace is per track + class
      render(); saveSoon(); if (k === 'track' || k === 'car') fromRace();
    });
  });
  // the raised pill slides to the chosen tab (docs/DESIGN.md section 4): one layer cut to size (clip-path); not measured while it is folded away
  function glide(el) {
    var b = el.querySelector('.on'), w = el.offsetWidth; el.classList.toggle('glide', !!b && w > 0); if (!b || !w) return;
    el.style.setProperty('--l', b.offsetLeft + 'px'); el.style.setProperty('--r', (w - b.offsetLeft - b.offsetWidth) + 'px');
  }
  function segOn(id, v) { [].forEach.call($(id).children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); }); glide($(id)); }
  function glides() { ['segLen', 'segVe', 'segTyre'].forEach(function (id) { glide($(id)); }); }
  [].forEach.call(document.querySelectorAll('.sp-fold'), function (d) { d.addEventListener('toggle', glides); }); window.addEventListener('resize', glides);
  function seg(id, fn) { $(id).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; segOn(id, b.getAttribute('data-v')); fn(b.getAttribute('data-v')); render(); saveSoon(); }; }
  seg('segLen', function (v) { plan.length.kind = v; $('lenInput').value = v === 'laps' ? (plan.length.laps || '') : F.hm(plan.length.time); $('lenInput').placeholder = v === 'laps' ? 'laps' : 'h:mm'; lenHint(); fromRace(); });
  seg('segTyre', function (v) { if (v === 'wear') plan.tyres.mode = 'wear'; else { plan.tyres.mode = 'stints'; plan.tyres.every = Number(v); } tyreFields(); });
  seg('segVe', function (v) { plan.ve.mode = v; veFields(); });
  function veFields() { var l = plan.ve.mode === 'laps'; $('fVeLaps').hidden = !l; $('fVePer').hidden = l; }
  $('lenInput').oninput = function () { if (plan.length.kind === 'laps') plan.length.laps = Math.round(Number(this.value) || 0); else plan.length.time = parseDur(this.value); lenHint(); render(); fromRace(); saveSoon(); };
  // what the race length box was read as: "= 8 h" ("800" = 8:00)
  function lenText() { var m = Math.round(plan.length.time / 60); return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); }
  function lenHint() {
    $('lenHint').textContent = plan.length.kind === 'laps' ? '' : plan.length.time > 0 ? '= ' + lenText() : 'type hours:minutes, e.g. 8:00';
  }
  function tyreFields() {
    var w = plan.tyres.mode === 'wear', n = Math.max(0, Math.round(Number(plan.tyres.every) || 0)), v = w ? 'wear' : String(n), l = [1, 2, 3]; if (n > 3) l.push(n);
    if ($('segTyre').children.length !== l.length + 2) $('segTyre').innerHTML = l.map(function (k) { return '<button data-v="' + k + '">' + (k === 1 ? 'Every stint' : 'Every ' + k) + '</button>'; }).join('') + '<button data-v="0">Never</button><button data-v="wear">By wear</button>';
    $('fMin').hidden = !w; segOn('segTyre', v);
  }
  // track (the sheet's tracks) and class lists
  function options() {
    var tracks = Object.keys(ref).sort(); if (plan.track && tracks.indexOf(plan.track) < 0) tracks.unshift(plan.track);
    $('trackSel').innerHTML = '<option value="">Choose a track</option>' + tracks.map(function (t) { return '<option' + (t === plan.track ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
    $('clsSel').innerHTML = CLASSES.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === plan.cls ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('');
  }

  // ---------- the team this event is for (owner 2026-11-16): its members to pick as drivers (typing any name still works: someone without the app), and their
  // race pace on the plan's track + class (team server: everyone shares all their sessions) for the lap times ----------
  var teamList = [], teamMembers = [], teamPace = [], teamResults = [];
  function teamApi(op, body) {
    return fetch('api/team?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function nameKey(n) { return String(n || '').toLowerCase().split(/[\s._-]+/).filter(Boolean).sort().join(' '); }
  function loadTeams() {
    if (!H.inApp) return;
    teamApi('status').then(function (s) {
      teamList = s && s.member && s.me ? s.me.teams || [] : [];
      $('teamField').hidden = !teamList.length; teamSelect(); loadTeamData();
    }, function () {});
  }
  function teamSelect() {
    if (!plan) return;
    var id = plan.team && plan.team.id;
    $('teamSel').innerHTML = '<option value="">No team</option>' + teamList.map(function (t) { return '<option value="' + t.id + '"' + (t.id === id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') +
      (id && !teamList.some(function (t) { return t.id === id; }) ? '<option value="' + id + '" selected>' + esc(plan.team.name || 'team') + ' (not yours now)</option>' : '');
  }
  function loadTeamData() {
    if (!plan) return;                                                                 // the plans are still loading: choose() asks again
    teamMembers = []; teamPace = []; teamResults = [];
    var id = plan && plan.team && plan.team.id;
    if (!id || !teamList.some(function (t) { return t.id === id; })) { teamUi(); drivers(); return; }
    Promise.all([teamApi('members', { team: id }), teamApi('pace', { team: id }).catch(function () { return []; }), teamApi('results', { team: id }).catch(function () { return []; })]).then(function (a) {
      if (!plan.team || plan.team.id !== id) return;
      teamMembers = a[0] || []; teamPace = a[1] || []; teamResults = a[2] || []; teamUi(); drivers();
    }, function () { teamUi(); });
  }
  // which team member a typed name is (owner 2026-11-16: "Sam Partner" from the race results, the member is called "Sam"): the same name; else the one member
  // whose name's words are all in it (or the other way round: "Sam" typed, member "Sam Partner"); none or several = nobody
  function memberFor(name) {
    var k = nameKey(name); if (!k) return null;
    var exact = teamMembers.filter(function (m) { return nameKey(m.name) === k; }); if (exact.length) return exact[0];
    var w = k.split(' '), part = teamMembers.filter(function (m) {
      var mw = nameKey(m.name).split(' '); if (!mw[0]) return false;
      return mw.every(function (x) { return w.indexOf(x) >= 0; }) || w.every(function (x) { return mw.indexOf(x) >= 0; });
    });
    return part.length === 1 ? part[0] : null;
  }
  // a driver's team race pace on this plan's track + class (same car first, else the fastest car of the class there)
  function paceFor(name) {
    if (!plan.track || !name) return null;
    var m = memberFor(name), k = m ? null : nameKey(name);
    var rows = teamPace.filter(function (p) { return (m ? p.user === m.id : nameKey(p.name) === k) && p.pace > 0 && (R.trackName(p.track, '') || p.track) === plan.track && R.className(p.cls) === plan.cls; });
    if (!rows.length) return null;
    var car = plan.car ? rows.filter(function (p) { return p.car === plan.car; }) : []; if (car.length) rows = car;
    return rows.sort(function (a, b) { return a.pace - b.pace; })[0];
  }
  function teamUi() {
    var on = !!(plan && plan.team && teamMembers.length);
    $('addTeamDrv').hidden = !on; $('fillTeamPace').hidden = !on;
    // names to pick: the members, and the drivers of the team's races (someone without the app)
    var names = {}; teamMembers.forEach(function (m) { names[m.name] = 1; });
    teamResults.forEach(function (x) { ((x.result && x.result.drivers) || []).forEach(function (d) { names[d.name] = 1; }); });
    $('teamNames').innerHTML = Object.keys(names).sort().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
    var withPace = plan && plan.track ? teamMembers.filter(function (m) { return paceFor(m.name); }).length : 0;
    $('teamInfo').textContent = !on ? '' : !plan.track ? 'Choose the track: then the team race pace shows here.' : withPace + ' of ' + teamMembers.length + ' team members have race pace on ' + plan.track + ' in this class.';
  }
  $('teamSel').onchange = function () {
    var id = +this.value, t = teamList.filter(function (x) { return x.id === id; })[0];
    plan.team = t ? { id: t.id, name: t.name } : null; loadTeamData(); saveSoon();
  };
  $('addTeamDrv').onclick = function () {
    var have = plan.drivers.map(function (d) { var m = memberFor(d.name); return m ? m.id : null; });
    teamMembers.filter(function (m) { return m.roles.indexOf('engineer') < 0 && have.indexOf(m.id) < 0; }).forEach(function (m) {
      var p = paceFor(m.name), first = plan.drivers[0];
      if (plan.drivers.length === 1 && first && !first.name) { first.name = m.name; if (p) first.lap = Math.round(p.pace * 1000) / 1000; }
      else plan.drivers.push({ name: m.name, lap: p ? Math.round(p.pace * 1000) / 1000 : (first ? first.lap : 0), maxStints: 0, maxTime: 0, minTime: 0 });
    });
    drivers(); render(); saveSoon();
  };
  $('fillTeamPace').onclick = function () {
    var n = 0; plan.drivers.forEach(function (d) { var p = paceFor(d.name); if (p) { d.lap = Math.round(p.pace * 1000) / 1000; n++; } });
    $('teamInfo').textContent = n ? n + ' lap ' + (n === 1 ? 'time' : 'times') + ' from the team race pace.' : 'No team race pace for these drivers on ' + (plan.track || 'this track') + '.';
    drivers(); render(); saveSoon();
  };

  // drivers table: inputs edit the plan in place (no redraw while typing)
  function drivers() {
    var h = '<thead><tr><th></th><th>Full name (as in the game)</th><th>Lap time</th><th>Most stints in a row</th><th>Most drive time (h:mm)</th><th>Least drive time (h:mm)</th><th></th></tr></thead><tbody>';
    plan.drivers.forEach(function (d, i) {
      h += '<tr data-i="' + i + '"><td><span class="dot" style="background:' + DRIVER_COLORS[i % DRIVER_COLORS.length] + '"></span></td>' +
        '<td><input class="input" data-f="name" value="' + esc(d.name) + '" style="min-width:220px"' + (plan.team ? ' list="teamNames" placeholder="pick from the team or type"' : '') + '></td>' +
        '<td><input class="input short mono" data-f="lap" value="' + (d.lap > 0 ? F.lap(d.lap) : '') + '" placeholder="1:52.400">' + teamPaceHint(d) + '</td>' +
        '<td><input class="input short" data-f="maxStints" value="' + (d.maxStints || '') + '" placeholder="no limit"></td>' +
        '<td><input class="input short" data-f="maxTime" value="' + (d.maxTime ? F.hm(d.maxTime) : '') + '" placeholder="none"></td>' +
        '<td><input class="input short" data-f="minTime" value="' + (d.minTime ? F.hm(d.minTime) : '') + '" placeholder="none"></td>' +
        '<td>' + (plan.drivers.length > 1 ? '<button class="xbtn" data-del="' + i + '" title="Remove" aria-label="Remove ' + esc(d.name || 'driver') + '">&times;</button>' : '') + '</td></tr>';
    });
    $('drvTbl').innerHTML = h + '</tbody>';
  }
  $('drvTbl').oninput = function (e) {
    var f = e.target.getAttribute('data-f'), tr = e.target.closest('tr[data-i]'); if (!f || !tr) return;
    var d = plan.drivers[Number(tr.getAttribute('data-i'))], v = e.target.value;
    if (f === 'name') d.name = v.trim();
    else if (f === 'lap') d.lap = R.secs(v) || 0;
    else if (f === 'maxStints') d.maxStints = Math.round(Number(v) || 0);
    else d[f] = parseDur(v);
    render(); saveSoon();
  };
  // under the lap time: the driver's team race pace here (click to use it)
  function teamPaceHint(d) {
    var p = plan.team ? paceFor(d.name) : null; if (!p) return '';
    var same = Math.abs((d.lap || 0) - p.pace) < 0.0005;
    return '<span class="two">team: ' + F.lap(p.pace) + (p.car !== plan.car && plan.car ? ' (' + esc(p.car) + ')' : '') + (same ? '' : ' <a href="#" data-usepace="' + p.pace + '">use</a>') + '</span>';
  }
  $('drvTbl').addEventListener('click', function (e) {
    var a = e.target.closest('[data-usepace]'); if (!a) return; e.preventDefault();
    var d = plan.drivers[Number(a.closest('tr[data-i]').getAttribute('data-i'))]; d.lap = Math.round(Number(a.getAttribute('data-usepace')) * 1000) / 1000; drivers(); render(); saveSoon();
  });
  $('drvTbl').addEventListener('change', function (e) { if (e.target.getAttribute('data-f') === 'name' && plan.team) { drivers(); teamUi(); } });   // a picked name: show its team pace
  $('drvTbl').onclick = function (e) { var i = e.target.getAttribute('data-del'); if (i === null) return; plan.drivers.splice(Number(i), 1); drivers(); render(); saveSoon(); };
  $('addDrv').onclick = function () { var last = plan.drivers[plan.drivers.length - 1]; plan.drivers.push({ name: '', lap: last ? last.lap : 0, maxStints: 0, maxTime: 0, minTime: 0 }); drivers(); render(); saveSoon();
    $('drvFold').open = true; var n = $('drvTbl').querySelectorAll('[data-f="name"]'); n[n.length - 1].focus(); };
  $('drvCards').onclick = function (e) {
    var b = e.target.closest('[data-i]'); if (!b) return;
    $('drvFold').open = true; var n = $('drvTbl').querySelectorAll('[data-f="name"]')[Number(b.getAttribute('data-i'))]; if (n) n.focus();
  };

  // ---------- the stint plan ----------
  function plannedMs() { var t = plan.start ? Date.parse(plan.start) : NaN; return isFinite(t) ? t : NaN; }
  // your clock when the start is known, else race time
  function at(raceSec) { var g = plannedMs(); if (!isFinite(g)) return F.hm(raceSec); var d = new Date(SM.clockAt(g, raceSec)); return F.hhmm(d.getHours(), d.getMinutes()); }
  function color(name) { for (var i = 0; i < plan.drivers.length; i++) if (plan.drivers[i].name === name) return DRIVER_COLORS[i % DRIVER_COLORS.length]; return 'var(--muted)'; }
  function tile(k, v, n, cls) { return '<div class="tile"><div class="k">' + esc(k) + '</div><div class="v ' + (cls || '') + '">' + v + '</div><div class="n">' + (n || '') + '</div></div>'; }
  function fact(k, v) { return '<div>' + esc(k) + '<b>' + v + '</b></div>'; }
  function many(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function card(attr, on, title, lines, last) {
    return '<button class="sp-ch' + (on ? ' on' : '') + '" aria-pressed="' + !!on + '" ' + attr + '><b>' + title + '</b>' + lines.filter(Boolean).map(function (x) { return '<span>' + x + '</span>'; }).join('') + (last ? '<em>' + last + '</em>' : '') + '</button>';
  }
  // drawn again after every change: the button you were on keeps the focus (data-fk)
  function draw(el, html) {
    var a = document.activeElement, k = a && el.contains(a) ? a.getAttribute('data-fk') : null; el.innerHTML = html;
    if (k) { var n = el.querySelector('[data-fk="' + k + '"]'); if (n) n.focus({ preventScroll: true }); }
  }
  function useOf() { return Number(plan.ve.perLap) > 0 ? Number(plan.ve.perLap) : 0; }
  // what a stint of n laps asks of your VE use: 'push' more, 'lift', or as you drive
  function ask(per) { var u = useOf(), d = u ? per - u : 0; return !u ? '' : d > 0.03 ? 'push ' + F.pct(d, 2) + ' a lap' : d < -0.03 ? 'lift ' + F.pct(-d, 2) + ' a lap' : 'as you drive now'; }
  function render() {
    if (!plan) return;
    var r = SM.build(plan), S = r.stints, z = S[S.length - 1], use = useOf(), max = Number(plan.ve.max) || 100, cur = SM.stintLaps(plan.ve);
    // 2: one lap less / this length / one lap more
    $('stintSay').textContent = !isFinite(cur) ? 'Not known yet: work it out from your sessions, or type the laps below.' : 'Every stint runs empty.' + (use ? ' Your use: ' + F.pct(use, 2) + ' VE a lap.' : '');
    draw($('lenCards'), !isFinite(cur) ? '' : [cur - 1, cur, cur + 1].filter(function (n) { return n > 0; }).map(function (n) {
      var c = JSON.parse(JSON.stringify(plan)); if (n !== cur) { c.ve.mode = 'laps'; c.ve.laps = n; } var b = n === cur ? r : SM.build(c), per = max / n;
      return card('data-n="' + n + '" data-fk="n' + n + '"', n === cur, many(n, 'lap'), [F.pct(per, 2) + ' VE a lap', b.laps ? many(b.stops, 'stop') + ', ' + b.laps + ' laps' : ''], ask(per));
    }).join(''));
    // 3
    draw($('drvCards'), plan.drivers.map(function (d, i) {
      var lim = [d.maxStints ? many(d.maxStints, 'stint') + ' in a row' : '', d.maxTime ? 'at most ' + F.hm(d.maxTime) : '', d.minTime ? 'at least ' + F.hm(d.minTime) : ''].filter(Boolean).join(', '), x = r.drivers[d.name];
      return '<button class="sp-ch dr" data-i="' + i + '" data-fk="d' + i + '" style="--c:' + DRIVER_COLORS[i % DRIVER_COLORS.length] + '"><b>' + esc(d.name || 'Driver ' + (i + 1)) + '</b><span>' + (d.lap > 0 ? F.lap(d.lap) : 'no lap time yet') + (lim ? ', ' + lim : '') + '</span>' + (x && x.time ? '<span>' + F.hm(x.time) + ' at the wheel</span>' : '') + '</button>';
    }).join(''));
    // 4
    var ends = S.filter(function (s, i) { return s.wearEnd !== null && (i === S.length - 1 || S[i + 1].newSet); }).map(function (s) { return s.wearEnd; });
    $('tyreSay').textContent = plan.tyres.compound + (ends.length ? ', ' + F.pct(Math.max(0, Math.min.apply(null, ends)), 0) + ' left when they come off' : '');
    // 5: save or push, only when the last stint is shorter than a full one
    var f = z && z.fill;
    draw($('lastCards'), f ? card('data-last="" data-fk="save"', f.mode !== 'push', 'Save: fill ' + F.pct(f.save, 0), [many(z.laps, 'lap') + (f.extraSave ? ' + ' + f.extraSave + ' extra' : ''), F.pct(f.rate, 2) + ' VE a lap, as before']) +
      card('data-last="push" data-fk="push"', f.mode === 'push', 'Push: fill ' + F.pct(f.push, 0), [many(z.laps, 'lap') + (f.extraPush ? ' + ' + f.extraPush + ' extra' : ''), F.pct(f.pushPerLap, 2) + ' VE a lap, ' + Math.round(f.room * 100) + '% more'])
      : '<p>' + (S.length ? 'It is about as long as the others, so it needs a full tank: nothing to choose.' : 'Shows once there is a plan.') + '</p>');
    // what comes out
    $('outBig').textContent = S.length ? many(S.length, 'stint') + ', ' + many(r.stops, 'stop') : 'No plan yet'; $('followBtn').hidden = !S.length;
    var full = S[0], left = use && full ? max - full.laps * use : null;
    $('outFacts').innerHTML = !S.length ? '<p>' + esc(r.warnings[0] || '') + '</p>' : fact('Laps', r.laps) + fact('Finish', at(r.end)) + (full.veNeed ? fact('VE a lap', F.pct(full.veNeed, 2)) : '') +
      (left === null || full.fill ? '' : left >= 0 ? fact('VE left at a full stop', F.pct(left, 1)) : fact('To save', F.pct(use - max / full.laps, 2) + ' a lap'));
    $('warn').innerHTML = S.length ? r.warnings.map(function (w) { return '<div class="warnbox">' + esc(w) + '</div>'; }).join('') : '';
    $('stints').classList.toggle('many', S.length > 8);
    draw($('stints'), S.map(function (s) {
      var k = s.n - 1, open = k === openStint, any = s.changed.driver || s.changed.laps || s.changed.tyres, vl = use ? max - s.laps * use : null, e;
      if (s.fill) e = ['Fill ' + F.pct(s.fill.mode === 'push' ? s.fill.push : s.fill.save, 0), s === z ? (s.fill.mode === 'push' ? 'push, ' + s.fill.extraPush + ' extra laps' : 'save, 1 extra lap') : 'a short stint'];
      else if (vl === null) e = s.veNeed ? ['Runs empty', F.pct(s.veNeed, 2) + ' VE a lap'] : ['', ''];
      else if (vl < -0.03 * s.laps) e = ['Runs empty', 'lift ' + F.pct(-vl / s.laps, 2) + ' a lap'];
      else e = [vl < use ? 'Runs empty' : 'Not empty', F.pct(Math.max(0, vl), 1) + ' VE left'];
      var stop = s.stop ? Math.round(s.stop.loss) + ' s' + (s.stop.tyres ? ', new tyres' : '') + (s.stop.swap ? ', ' + esc(s.stop.next || 'next driver') + ' gets in' : '') : '';
      return '<button class="sp-st' + (open ? ' on' : '') + '" data-k="' + k + '" data-fk="s' + k + '" aria-expanded="' + open + '" style="--c:' + color(s.driver) + '"><b class="tm">' + at(s.start) + '</b><span><b>' + esc(s.driver || 'Driver') + (any ? ' <small class="chg">changed</small>' : '') + '</b><small>' + many(s.laps, 'lap') + ' at ' + F.lap(s.lap) + '</small></span>' +
        '<span><b>' + (s.newSet ? 'New tyres' : 'Same tyres') + '</b>' + (s.wearEnd !== null ? '<small>' + F.pct(Math.max(0, s.wearEnd), 0) + ' left at the end</small>' : '') + '</span><span><b>' + e[0] + '</b><small>' + e[1] + '</small></span></button>' + (open ? editor(s, k, any) : '') +
        '<div class="sp-stop">' + at(s.end) + (s.stop ? ' pit stop, ' + stop : ' finish') + '</div>';
    }).join(''));
    $('resetBtn').hidden = !(plan.stints || []).some(function (o) { return o && (o.driver || o.laps || o.tyres); });
  }
  // the controls of one stint
  function editor(s, k, any) {
    var ov = (plan.stints || [])[k] || {};
    return '<div class="sp-edit" data-k="' + k + '" style="--c:' + color(s.driver) + '"><label class="field">Who drives<select class="sel" data-o="driver" data-fk="drv"><option value="">Automatic' + (ov.driver ? '' : ': ' + esc(s.driver)) + '</option>' +
      plan.drivers.filter(function (d) { return d.name; }).map(function (d) { return '<option' + (ov.driver === d.name ? ' selected' : '') + '>' + esc(d.name) + '</option>'; }).join('') + '</select></label>' +
      '<div class="field">How many laps<span class="sp-step"><button data-step="-1" data-fk="less" aria-label="One lap less">&minus;</button><input data-o="laps" data-fk="laps" inputmode="numeric" aria-label="Laps in this stint" value="' + s.laps + '"><button data-step="1" data-fk="more" aria-label="One lap more">+</button></span></div>' +
      (k ? '<div class="field">Tyres<span class="seg"><button data-ty="new" data-fk="new" class="' + (s.newSet ? 'on' : '') + '">New set</button><button data-ty="used" data-fk="used" class="' + (s.newSet ? '' : 'on') + '">Same set</button></span></div>' : '') +
      (any ? '<button class="btn grey" data-undo>Back to automatic</button>' : '') + '<button class="btn grey" data-close>Done</button></div>';
  }
  // a change of one stint: stored by stint position; the plan is built again (the stints after it follow on)
  function setOverride(k, key, v) {
    plan.stints = plan.stints || []; while (plan.stints.length <= k) plan.stints.push({});
    if (v) plan.stints[k][key] = v; else delete plan.stints[k][key];
    while (plan.stints.length && !Object.keys(plan.stints[plan.stints.length - 1]).length) plan.stints.pop();
    render(); saveSoon();
  }
  $('stints').onchange = function (e) {
    var o = e.target.getAttribute('data-o'), ed = e.target.closest('.sp-edit'); if (!o || !ed) return;
    setOverride(Number(ed.getAttribute('data-k')), o, o === 'laps' ? Math.max(0, Math.round(Number(e.target.value) || 0)) : e.target.value);
  };
  $('stints').onclick = function (e) {
    var st = e.target.closest('.sp-st'), ed = e.target.closest('.sp-edit'), b = e.target.closest('button'), k;
    if (st) { k = Number(st.getAttribute('data-k')); openStint = openStint === k ? -1 : k; render(); return; }
    if (!ed || !b) return; k = Number(ed.getAttribute('data-k'));
    if (b.hasAttribute('data-close')) { openStint = -1; render(); var row = $('stints').querySelector('.sp-st[data-k="' + k + '"]'); if (row) row.focus({ preventScroll: true }); }
    else if (b.hasAttribute('data-undo')) { plan.stints[k] = {}; setOverride(k, 'x', ''); }
    else if (b.hasAttribute('data-ty')) setOverride(k, 'tyres', b.getAttribute('data-ty'));
    else if (b.hasAttribute('data-step')) setOverride(k, 'laps', Math.max(1, Number(ed.querySelector('[data-o="laps"]').value) + Number(b.getAttribute('data-step'))));
  };
  $('lenCards').onclick = function (e) { var b = e.target.closest('[data-n]'); if (!b) return; plan.ve.mode = 'laps'; plan.ve.laps = Number(b.getAttribute('data-n')); fillForm(); render(); saveSoon(); };
  $('lastCards').onclick = function (e) {
    var b = e.target.closest('[data-last]'); if (!b) return;
    plan.ve.last = b.getAttribute('data-last'); (plan.stints || []).forEach(function (o) { if (o) delete o.fill; }); render(); saveSoon();     // plans from before kept it per stint
  };
  $('resetBtn').onclick = function () { plan.stints = []; openStint = -1; render(); saveSoon(); };

  // the race live: the Live tab (live.html, live.js) follows it with a plan you pick there; this page is the plan only (owner 2026-11-12: the plan must not change
  // while you drive other races)

  // ---------- copy the stint pattern of a past race (your car, every driver: api/stints) ----------
  var pastList = null;
  $('pastOpen').onclick = function () { $('pastBox').hidden = false; if (!pastList) $('pastBtn').onclick(); };
  $('pastClose').onclick = function () { $('pastBox').hidden = true; };
  $('pastBtn').onclick = function () {
    if (!H.inApp) { $('pastInfo').textContent = 'Open this page in the app to read your result files.'; return; }
    if (!pastList) {
      $('pastInfo').textContent = 'Reading your result files...';
      H.loadPace(function () {}, function (data) {
        var seen = {}; pastList = data.sessions.filter(function (s) { var last = s.laps.length ? s.laps[s.laps.length - 1][0] : 0; if (s.type !== 'Race' || s.live || last < 20 || seen[s.file]) return false; s.last = last; return (seen[s.file] = true); })
          .sort(function (a, b) { return b.time - a.time; });
        $('pastSel').innerHTML = '<option value="">Choose a race</option>' + pastList.map(function (s) { return '<option value="' + esc(s.file) + '">' + esc(F.day(s.time) + ' · ' + (R.trackName(s.track, s.layout) || s.track) + ' · ' + s.car + ' · ' + s.last + ' laps') + '</option>'; }).join('');
        $('pastSel').hidden = false;
        $('pastInfo').textContent = pastList.length ? 'Choose a race, then Copy: its drivers, stint lengths and tyre changes become your stint changes.' : 'No races of 20+ laps found.';
      });
      return;
    }
    var file = $('pastSel').value; if (!file) return;
    var s0 = pastList.filter(function (s) { return s.file === file; })[0];
    $('pastInfo').textContent = 'Reading ' + file + '...';
    H.json('api/stints?file=' + encodeURIComponent(file)).then(function (race) {
      var past = SM.pastStints(race.laps), sameTrack = R.trackName(race.track, race.layout) === plan.track, tyreInfo = past.filter(function (p) { return p.newTyres !== null; }).length;
      past.forEach(function (p) {
        if (p.driver && !plan.drivers.some(function (d) { return d.name === p.driver; })) {
          var first = plan.drivers[0]; if (first && !first.name) first.name = p.driver; else plan.drivers.push({ name: p.driver, lap: first ? first.lap : 0, maxStints: 0, maxTime: 0, minTime: 0 });
        }
      });
      // the last stint of a race is cut short by the finish: its laps are not copied
      plan.stints = past.map(function (p, i) { return { driver: p.driver || '', laps: sameTrack && i < past.length - 1 ? p.laps : 0, tyres: i === 0 || p.newTyres === null ? '' : (p.newTyres ? 'new' : 'used') }; });
      drivers(); render(); saveSoon();
      $('pastInfo').textContent = 'Copied ' + past.length + ' stints from ' + F.day(s0.time) + ' (' + (R.trackName(s0.track, s0.layout) || s0.track) + '): drivers' + (sameTrack ? ', stint lengths' : '') +
        (tyreInfo ? ', tyre changes (' + tyreInfo + ' stops with tyre data)' : '') + '.' + (sameTrack ? '' : ' Another track: stint lengths not copied.') +
        (tyreInfo < past.length - 1 ? ' The file has tyre wear only for the hours your game was connected; the other stops stay automatic.' : '') + ' Check the driver names and lap times above.';
    }, function () { $('pastInfo').textContent = 'Your car was not found in that race.'; });
  };

  // ---------- fill from the result files ----------
  $('fillBtn').onclick = function () {
    if (!plan.track) { $('fillInfo').textContent = 'Choose a track first.'; return; }
    $('fillInfo').textContent = 'Reading your result files...';
    H.loadPace(function (i) { $('fillInfo').textContent = 'Reading result files: ' + i.done + ' / ' + i.total; }, function (data) {
      if (data.error) { $('fillInfo').textContent = data.error; return; }
      var current = 0; data.sessions.forEach(function (s) { var m = R.major(s.version); if (m > current) current = m; });
      var mine = data.sessions.filter(function (s) {
        var rf = ref[R.trackName(s.track, s.layout)], c = rf && rf[R.className(s['class'])];
        return R.trackName(s.track, s.layout) === plan.track && R.className(s['class']) === plan.cls && !R.isOld(s.version, c && c.patch, current);
      });
      $('carList').innerHTML = mine.map(function (s) { return s.car; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
      if (plan.car) { var byCar = mine.filter(function (s) { return s.car === plan.car; }); if (byCar.length) mine = byCar; }
      var races = mine.filter(function (s) { return s.type === 'Race'; }), src = SM.fromSessions(races, 0.05);
      if (src.laps < 5) { races = mine; src = SM.fromSessions(mine, 0.05); }
      if (!mine.length) { $('fillInfo').textContent = 'No sessions of yours on ' + plan.track + ' in this class on the current game version.'; return; }
      var done = [];
      if (src.lap) { plan.drivers.forEach(function (d) { if (myNames.indexOf(d.name) >= 0 || !(d.lap > 0)) d.lap = Math.round(src.lap * 1000) / 1000; }); done.push('lap time'); }
      if (src.vePerLap) {
        plan.ve.perLap = Math.round(src.vePerLap * 100) / 100; done.push('VE per lap');
        if (!(plan.ve.laps > 0)) { plan.ve.laps = SM.stintLaps({ perLap: plan.ve.perLap, max: plan.ve.max }); done.push('laps per stint'); }
      }
      if (src.wearPerLap) { plan.tyres.wearPerLap = Math.round(src.wearPerLap * 100) / 100; done.push('tyre wear'); }
      if (src.pitLoss) { plan.pit.base = Math.round(src.pitLoss); done.push('pit stop loss'); }
      fillForm(); drivers(); render(); saveSoon();
      $('fillInfo').textContent = (done.length ? 'Filled ' + done.join(', ') : 'Nothing to fill') + ' from ' + src.laps + ' counted laps in ' + races.length + ' sessions' +
        (src.veLaps ? ', VE from ' + src.veLaps + ' laps' : '') + (src.stops ? ', ' + src.stops + ' pit stops' : '') + '. Pit loss includes what was done in those stops.';
    });
  };

  // ---------- start from sessions you drove (Race Pace sessions, races and practice): the ticked ones together (strategy-math combine) -> the suggested
  // stint lengths (stintOptions) -> the plan. plan.from = { files: { file: 'push' | 'lift' | 'mixed' }, veStart, cost (typed, used while not measured) }
  var races = null, raceAsked = false, allTracks = false, showMore = false;
  function raceList() {
    if (!H.inApp || raceAsked) return; raceAsked = true;
    $('fromBody').innerHTML = '<div class="faint">Reading your sessions...</div>';
    H.loadPace(function () {}, function (data) {
      races = (data.sessions || []).filter(function (s) { return (s.type === 'Race' || s.type === 'Practice') && !s.live && s.laps.length >= 5; }).sort(function (a, b) { return b.time - a.time; });
      fromRace();
    });
  }
  function trackOf(s) { return R.trackName(s.track, s.layout) || s.track; }
  function fromState() {
    var fr = plan.from = plan.from || {};
    if (!fr.files) { fr.files = {}; if (fr.file) fr.files[fr.file] = fr.kind || 'push'; }                     // plans from before: their one session
    delete fr.file; delete fr.kind; delete fr.veLeft;
    if (!(fr.veStart > 0)) fr.veStart = plan.ve.max || 100;
    var key = plan.track + '|' + plan.car;
    if (fr.auto !== undefined && fr.auto !== key) fr.files = {};                                          // ticked by the app for another track or car: pick again
    if (!Object.keys(fr.files).length && races) {
      fr.auto = key; SM.firstPick(races, plan.track, plan.car, trackOf).forEach(function (s) { fr.files[s.file] = 'push'; });
    }
    return fr;
  }
  var KINDS = [['push', 'Normal'], ['lift', 'Saving VE'], ['mixed', 'Mixed']];
  function fromRace() {
    if (!plan) return;
    if (!H.inApp) { $('fromBody').innerHTML = '<div class="faint">Open this page in the app: it reads your sessions from the result files.</div>'; return; }
    if (!races) { raceList(); return; }
    // the list: this plan's track and car (and any ticked session), newest first, 12 (Show more: 60); 'Other tracks and cars too': all
    var fr = fromState(), match = races.filter(function (s) { return allTracks || fr.files[s.file] || ((!plan.track || trackOf(s) === plan.track) && (!plan.car || s.car === plan.car)); });
    var here = match.slice(0, showMore ? 60 : 12), more = match.length - here.length;
    if (!here.length) { $('fromBody').innerHTML = '<div class="faint">No races or practice sessions' + (plan.track ? ' on ' + esc(plan.track) + (plan.car ? ' with the ' + esc(plan.car) : '') + ' yet: tick "Other tracks and cars too".' : ' found.') + '</div>'; return; }
    var picked = races.filter(function (s) { return fr.files[s.file]; }), c = SM.combine(picked.map(function (s) { return { s: s, kind: fr.files[s.file] }; }), { max: fr.veStart });
    var rowOf = {}; c.rows.forEach(function (r) { rowOf[r.s.file] = r; });
    // the sessions: tick, how you drove it, and its own numbers (so one that does not fit, e.g. other VE settings, stands out)
    var h = '<div class="scroll"><table class="tbl" id="sesTbl"><thead><tr><th></th><th>Session</th><th>Car</th><th class="num">Laps</th><th class="num">Pace</th><th class="num">VE / lap</th><th class="num">Tyre wear / lap</th><th>How you drove it</th></tr></thead><tbody>' +
      here.map(function (s) {
        var on = !!fr.files[s.file], x = on ? rowOf[s.file].x : SM.fromRace(s, { veStart: fr.veStart }), early = x.stops.some(function (p) { return p.early; });
        return '<tr data-f="' + esc(s.file) + '"' + (on ? '' : ' class="off"') + '><td><input type="checkbox" data-pick' + (on ? ' checked' : '') + ' style="accent-color:var(--lime);width:16px;height:16px"></td>' +
          '<td>' + esc(F.day(s.time) + ' · ' + s.type) + '<span class="two">' + esc(trackOf(s)) + (early ? ' · early stop left out' : '') + '</span></td><td>' + esc(s.car) + '</td><td class="num">' + s.laps[s.laps.length - 1][0] + '</td>' +
          '<td class="num">' + (x.pace ? F.lap(x.pace) : '--') + '</td><td class="num">' + (x.vePerLap && x.veFrom === 'file' ? F.pct(x.vePerLap, 2) : '<span class="faint">not recorded</span>') + '</td>' +
          '<td class="num">' + (x.wearPerLap ? F.pct(x.wearPerLap, 2) : '--') + '</td>' +
          '<td><select class="sel cell" data-kind' + (on ? '' : ' disabled') + '>' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + ((fr.files[s.file] || 'push') === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></td></tr>';
      }).join('') + '</tbody></table></div>' + (more > 0 || showMore ? '<div style="margin-top:6px"><button class="btn grey" id="moreBtn">' + (showMore ? 'Show fewer' : 'Show ' + Math.min(more, 48) + ' more') + '</button></div>' : '');
    if (!picked.length) { $('fromBody').innerHTML = h + '<div class="faint" style="margin-top:10px">Tick one or more sessions.</div>'; $('fromBody')._c = null; return; }
    var on = {}; picked.forEach(function (s) { on[trackOf(s)] = 1; }); on = Object.keys(on);
    if (on.length > 1) {
      if (fr.measured) { delete fr.measured; saveSoon(); }
      $('fromBody').innerHTML = h + '<div class="warnbox">The ticked sessions are on different tracks (' + esc(on.join(', ')) + '), so there is no suggestion. Tick sessions of one track.</div>'; $('fromBody')._c = null; return;
    }
    // together
    var costTxt = c.costFrom === 'laps' ? 'measured from your laps' : c.costFrom === 'pair' ? 'from your normal vs saving sessions' :
      c.costNote === 'faster' ? 'not measured: your saving session was faster (other conditions or VE settings?)' : 'not measured yet';
    h += '<div class="tiles" style="margin-top:12px">' +
      tile('Pace', c.pace ? F.lap(c.pace) : '--', c.kind === 'lift' ? 'your saving sessions (no normal one ticked)' : 'median of your normal sessions (races first)') +
      tile('VE per lap, normal', c.vePush ? F.pct(c.vePush, 2) : '--', c.vePush ? 'no saving' : 'tick a session driven normally') +
      tile('VE per lap, saving', c.veLift ? F.pct(c.veLift, 2) : '--', c.veLift ? (c.paceLift ? 'at ' + F.lap(c.paceLift) : '') : 'tick a session where you lifted') +
      tile('Lifting costs', c.cost !== null ? F.plusSec(c.cost) + ' s' : '--', c.cost !== null ? 'per lap for 1 % less VE per lap · ' + costTxt : costTxt) +
      tile('Tyre wear per lap', c.wear ? F.pct(c.wear, 2) : '--', c.wear ? 'average of the ticked sessions' : 'not recorded') +
      tile('Pit stop', c.pitLoss ? Math.round(c.pitLoss) + ' s' : '--', c.pitLoss ? 'median of the normal stops in the ticked races' : 'no normal stop in the ticked races') + '</div>';
    var useCost = c.cost !== null ? c.cost : (fr.cost !== null && fr.cost !== undefined && fr.cost !== '' ? Number(fr.cost) : null);
    h += '<div class="form" style="margin-top:12px;max-width:620px"><label class="field">VE a stint starts with (%)<input class="input" id="veStartIn" data-num value="' + (fr.veStart || 100) + '"></label>' +
      (c.cost === null ? '<label class="field">Lifting 1 % VE per lap costs (s per lap, until measured)<input class="input" id="costIn" data-num value="' + (fr.cost !== null && fr.cost !== undefined ? fr.cost : '') + '" placeholder="e.g. 0.8"></label>' : '') + '</div>';
    if (c.cost === null) h += '<div class="faint" style="margin-top:4px">To measure it: tick a session you drove normally and one where you lifted (same track, car and VE settings).</div>';
    var meas = c.cost !== null ? Math.round(c.cost * 1000) / 1000 : null;                                  // kept with the plan: the race alerts use it
    if ((fr.measured || null) !== meas) { if (meas === null) delete fr.measured; else fr.measured = meas; saveSoon(); }
    // the suggestion
    // warnings: a pit stop that looks like a repair, a 'saving' session that used as much VE as a normal one
    var stopLoss = c.pitLoss || plan.pit.base, warn = '';
    if (!c.pitLoss && stopLoss > 100) warn += '<div class="warnbox">No normal pit stop in the ticked races, so the plan\'s pit stop time is used: <b>' + Math.round(stopLoss) + ' s</b>. That looks like a repair stop; a normal one is often 40-70 s. Set it under Energy and pit stop numbers, or tick a race with a normal stop.</div>';
    if (c.vePush && c.veLift && c.veLift >= c.vePush - 0.05) warn += '<div class="warnbox">Your "Saving VE" session used ' + F.pct(c.veLift, 2) + ' a lap, your "Normal" one ' + F.pct(c.vePush, 2) + ': no saving to learn from. Check how you marked them.</div>';
    var sg = SM.stintOptions({ pace: c.pace, rate: c.rate, cost: useCost }, { max: fr.veStart || 100, pitLoss: stopLoss, length: plan.length });
    if (sg.options.length) {
      var kd = c.kind;
      h += '<h3 style="margin:18px 0 4px 0">Suggested strategy</h3><div class="sub" style="margin:0 0 8px 0">Pace ' + F.lap(c.pace) + ', VE ' + F.pct(c.rate, 2) + ' per lap (' + (kd === 'lift' ? 'saving' : 'no saving') + '), stops at ' + Math.round(stopLoss) + ' s. ' +
        (sg.cost !== null ? 'Lifting costs ' + sg.cost.toFixed(2) + ' s per lap for 1 % less: BEST = the most laps, then the earliest finish.' :
          'What lifting costs is not known yet, so BEST is the best without extra lifting. A lifting option is only worth it if 1 % less VE per lap costs you less than the time in its last column.') + '</div>' + warn;
      h += '<div class="scroll" style="max-width:1200px"><table class="tbl"><thead><tr><th class="num">Stint</th><th class="num">VE per lap allowed</th><th class="num">' + (kd === 'lift' ? 'Save more than you did' : 'Save per lap') + '</th><th class="num">Lap time</th><th class="num">Stops</th><th class="num">' + (plan.length.kind === 'laps' ? 'Finish' : 'Laps in ' + esc(lenText())) + '</th>' + (sg.cost === null ? '<th class="num">Worth it if lifting costs under</th>' : '') + '<th></th></tr></thead><tbody>' +
        sg.options.map(function (o) {
          var best = sg.best === o, be = sg.cost !== null ? '' : '<td class="num">' + (o.breakEven === undefined ? '<span class="faint">--</span>' : o.breakEven === null ? '<span class="faint">never: saves nothing</span>' : o.breakEven.toFixed(2) + ' s / lap') + '</td>';
          return '<tr' + (best ? ' class="now"' : '') + '><td class="num"><b>' + o.laps + ' laps</b>' + (best ? ' <span class="chip lime">BEST</span>' : '') + '</td><td class="num">' + F.pct(o.perLap, 2) + '</td><td class="num">' + (o.save > 0 ? F.pct(o.save, 2) : '<span class="faint">none</span>') +
            '</td><td class="num">' + F.lap(o.lap) + '</td><td class="num">' + o.stops + '</td><td class="num">' + (plan.length.kind === 'laps' ? F.hms(o.end) : o.raceLaps) + '</td>' + be + '<td><button class="btn grey" data-use="' + o.laps + '" data-pace="' + o.lap.toFixed(3) + '">Plan this</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    } else if (c.rate) h += '<div class="sub" style="margin:14px 0 0 0">Set the race length to see the stint options.</div>';
    else h += '<div class="sub" style="margin:14px 0 0 0">None of the ticked sessions has VE per lap recorded: drive one with the app open.</div>';
    h += '<div class="go" style="margin-top:14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center"><span class="faint" id="fromInfo"></span></div>';
    $('fromBody').innerHTML = h; $('fromBody')._c = c;
  }
  $('allTracks').onchange = function () { allTracks = this.checked; fromRace(); };
  $('fromBody').onchange = function (e) {
    var tr = e.target.closest('tr[data-f]'); if (!tr) return;
    var f = tr.getAttribute('data-f'), files = plan.from.files; delete plan.from.auto;                    // your own choice from now on
    if (e.target.hasAttribute('data-pick')) { if (e.target.checked) files[f] = files[f] || 'push'; else delete files[f]; }
    else if (e.target.hasAttribute('data-kind')) files[f] = e.target.value;
    fromRace(); saveSoon();
  };
  $('fromBody').oninput = function (e) {
    if (e.target.id !== 'veStartIn' && e.target.id !== 'costIn') return;
    var v = e.target.value.trim() === '' ? null : Number(e.target.value.replace(',', '.'));
    if (e.target.id === 'costIn') plan.from.cost = isFinite(v) && v !== null && v >= 0 ? v : null; else plan.from.veStart = v > 0 ? v : 100;
    var id = e.target.id, pos = e.target.selectionStart; fromRace(); var el = $(id); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (er) {} }
    saveSoon();
  };
  // fill the plan from a suggested row: track, class, car (the newest ticked session), your lap time (with that row's saving), the pit stop, the VE a stint
  // starts with, your VE per lap, tyre wear and the stint length (VE per lap allowed follows from it)
  $('fromBody').onclick = function (e) {
    if (e.target.id === 'moreBtn') { showMore = !showMore; fromRace(); return; }
    var b = e.target.closest('[data-use]'), c = $('fromBody')._c; if (!b || !c || !c.rows.length) return;
    var s = c.rows.map(function (r) { return r.s; }).sort(function (a, b2) { return b2.time - a.time; })[0], fr = plan.from, laps = Number(b.getAttribute('data-use')), pace = Number(b.getAttribute('data-pace')), done = [];
    var tr = R.trackName(s.track, s.layout); if (tr) { plan.track = tr; done.push('track'); }
    var cl = R.className(s['class']); if (cl) plan.cls = cl;
    plan.car = s.car; done.push('car');
    if (pace > 0) {
      var mine = plan.drivers.filter(function (d) { return myNames.indexOf(d.name) >= 0; });
      (mine.length ? mine : plan.drivers.slice(0, 1)).forEach(function (d) { d.lap = Math.round(pace * 1000) / 1000; });
      plan.drivers.forEach(function (d) { if (!(d.lap > 0)) d.lap = Math.round(pace * 1000) / 1000; });
      done.push('your lap time ' + F.lap(pace));
    }
    if (c.pitLoss) { plan.pit.base = Math.round(c.pitLoss); done.push('pit stop ' + plan.pit.base + ' s'); }
    plan.ve.max = fr.veStart || 100;
    if (c.rate) plan.ve.perLap = Math.round(c.rate * 100) / 100;
    if (c.wear) { plan.tyres.wearPerLap = Math.round(c.wear * 100) / 100; done.push('tyre wear ' + F.pct(plan.tyres.wearPerLap, 2) + ' per lap'); }
    if (laps > 0) { plan.ve.mode = 'laps'; plan.ve.laps = laps; done.push(laps + ' laps a stint (' + F.pct(SM.veNeeded(plan.ve, laps), 2) + ' VE per lap allowed)'); }
    var had = (plan.stints || []).length > 0; plan.stints = [];
    fillForm(); drivers(); render(); fromRace(); saveSoon();
    $('fromInfo').textContent = 'Filled: ' + done.join(', ') + '.' + (had ? ' Your stint changes were cleared.' : '') + ' Tyre change time and driver swaps: under Energy and pit stop numbers.';
  };

  // ---------- start ----------
  var refP = H.inApp ? H.json('api/reference') : fetch('data/alien-times.csv').then(function (r) { return r.text(); }).then(function (csv) { return { csv: csv }; });
  refP.then(function (r) { ref = R.parse(r.csv); if (plan) options(); }, function () {});
  if (H.inApp) H.json('api/pace?light=1').then(function (i) { myNames = i.names || []; H.setWho(myNames[0]); if (plan && plan.drivers.length === 1 && !plan.drivers[0].name && myNames[0]) { plan.drivers[0].name = myNames[0]; drivers(); render(); } }, function () {}).then(load).then(loadTeams);
  else load();
})(typeof window !== 'undefined' ? window : globalThis);
