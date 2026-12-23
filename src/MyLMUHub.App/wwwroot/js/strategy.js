// Strategy page, "Make the plan" (docs/DESIGN.md section 7, option 3): the questions in the sidebar, one open at a time; the stints that come out big on the right. Your plans
// (api/strategy, one JSON file; outside the app: this browser), the form, and the stint plan from strategy-math.js. The sessions you tick fill in the numbers (SM.learn).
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
    openDrv = -1; order = null; showAll = false; fillForm(); drivers(); render(); mode(); teamSelect(); loadTeamData();
    openQ(filled(plan) ? 'drivers' : 'races'); raceList();
  }
  function filled(p) { return !!(p && p.track && (p.drivers || []).some(function (d) { return d.lap > 0; }) && p.ve && (p.ve.laps > 0 || p.ve.perLap > 0)); }
  $('planSel').onchange = function () { choose(this.value); saveSoon(); };
  $('newBtn').onclick = function () { var p = blank(); store.plans.push(p); choose(p.id); saveSoon(); };
  $('copyBtn').onclick = function () { var p = JSON.parse(JSON.stringify(plan)); p.id = 'p' + Date.now().toString(36); p.name = plan.name + ' (copy)'; store.plans.push(p); choose(p.id); saveSoon(); };
  function remove() {
    store.plans = store.plans.filter(function (p) { return p !== plan; }); if (!store.plans.length) store.plans.push(blank());
    choose(store.plans[0].id); saveSoon(); $('moreMenu').open = false;
  }
  H.hold($('delBtn'), function () { return 'Delete the plan "' + (plan.name || 'Unnamed') + '"?'; }, 'Delete', remove);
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
    var fc = plan.from && plan.from.cost; $('costIn').value = fc > 0 || fc === 0 ? fc : '';
  }
  [].forEach.call(document.querySelectorAll('[data-k]'), function (e) {
    e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', function () {
      var k = e.getAttribute('data-k'), v = e.hasAttribute('data-num') ? (k === 've.push' && e.value.trim() === '' ? null : Number(e.value) || 0) : e.value; set(k, v);   // push empty = the default 15 %
      if (k === 'name') $('planSel').options[$('planSel').selectedIndex].textContent = v || 'Unnamed';
      if ((k === 'track' || k === 'cls' || k === 'car') && plan.team) { drivers(); teamUi(); }      // the team race pace is per track + class
      render(); saveSoon(); if (k === 'track' || k === 'cls') repick(k);
    });
  });
  $('carIn').onchange = function () { repick('car'); };
  var glide = H.glide;
  function segOn(id, v) { [].forEach.call($(id).children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); }); glide($(id)); }
  function glides() { ['segLen', 'segVe', 'segTyre'].forEach(function (id) { glide($(id)); }); }
  [].forEach.call(document.querySelectorAll('.side details'), function (d) { d.addEventListener('toggle', glides); }); window.addEventListener('resize', glides);
  function seg(id, fn) { $(id).onclick = function (e) { var b = e.target.closest('button'); if (!b) return; segOn(id, b.getAttribute('data-v')); fn(b.getAttribute('data-v')); render(); saveSoon(); }; }
  seg('segLen', function (v) { plan.length.kind = v; $('lenInput').value = v === 'laps' ? (plan.length.laps || '') : F.hm(plan.length.time); $('lenInput').placeholder = v === 'laps' ? 'laps' : 'h:mm'; lenHint(); });
  seg('segTyre', function (v) { if (v === 'wear') plan.tyres.mode = 'wear'; else { plan.tyres.mode = 'stints'; plan.tyres.every = Number(v); } tyreFields(); });
  seg('segVe', function (v) { plan.ve.mode = v; veFields(); });
  function veFields() { var l = plan.ve.mode === 'laps'; $('fVeLaps').hidden = !l; $('fVePer').hidden = l; }
  $('lenInput').oninput = function () { if (plan.length.kind === 'laps') plan.length.laps = Math.round(Number(this.value) || 0); else plan.length.time = parseDur(this.value); lenHint(); render(); saveSoon(); };
  // what the race length box was read as: "= 8 h" ("800" = 8:00)
  function lenText() { var m = Math.round(plan.length.time / 60); return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); }
  function lenHint() {
    $('lenHint').textContent = plan.length.kind === 'laps' ? '' : plan.length.time > 0 ? '= ' + lenText() : 'type hours:minutes, e.g. 8:00';
  }
  function tyreFields() {
    var w = plan.tyres.mode === 'wear', n = Math.max(0, Math.round(Number(plan.tyres.every) || 0)), v = w ? 'wear' : String(n), l = [1, 2, 3]; if (n > 3) l.push(n);
    if ($('segTyre').children.length !== l.length + 2) $('segTyre').innerHTML = l.map(function (k) { return '<button data-v="' + k + '">' + (k === 1 ? 'Every stop' : 'Every ' + nth(k)) + '</button>'; }).join('') + '<button data-v="0">Never</button><button data-v="wear">By wear</button>';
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

  // drivers: a card each; a click opens its fields (they edit the plan in place, no redraw while typing)
  var openDrv = -1;
  function drivers() {
    draw($('drvCards'), plan.drivers.map(function (d, i) {
      var open = i === openDrv, c = DRIVER_COLORS[i % DRIVER_COLORS.length];
      return '<button class="sp-ch dr" data-i="' + i + '" data-fk="d' + i + '" aria-expanded="' + open + '" style="--c:' + c + '"><b></b><span></span></button>' + (open ? '<div class="sp-frm dr-f" data-i="' + i + '">' +
        '<label class="field wide">Full name, as in the game<input class="input" data-f="name" value="' + esc(d.name) + '"' + (plan.team ? ' list="teamNames" placeholder="pick from the team or type"' : '') + '></label>' +
        '<label class="field">Lap time<input class="input" data-f="lap" value="' + (d.lap > 0 ? F.lap(d.lap) : '') + '" placeholder="1:52.400">' + teamPaceHint(d) + '</label>' +
        '<label class="field">Most stints in a row<input class="input" data-f="maxStints" value="' + (d.maxStints || '') + '" placeholder="no limit"></label>' +
        '<label class="field">Most drive time (h:mm)<input class="input" data-f="maxTime" value="' + (d.maxTime ? F.hm(d.maxTime) : '') + '" placeholder="none"></label>' +
        '<label class="field">Least drive time (h:mm)<input class="input" data-f="minTime" value="' + (d.minTime ? F.hm(d.minTime) : '') + '" placeholder="none"></label>' +
        (plan.drivers.length > 1 ? '<button class="btn grey" data-del="' + i + '">Remove</button>' : '') + '</div>' : '');
    }).join(''));
    driverText(SM.build(plan));
  }
  function driverText(r) {
    [].forEach.call($('drvCards').querySelectorAll('.dr'), function (b, i) {
      var d = plan.drivers[i], x = r.drivers[d.name];
      b.firstChild.textContent = d.name || 'Driver ' + (i + 1);
      b.lastChild.textContent = [d.lap > 0 ? F.lap(d.lap) : 'no lap time yet', d.maxStints ? many(d.maxStints, 'stint') + ' in a row' : '', x && x.time ? F.hm(x.time) + ' at the wheel' : ''].filter(Boolean).join(', ');
    });
  }
  function openDriver(i) { openDrv = i; drivers(); var n = $('drvCards').querySelector('[data-f="name"]'); if (n) n.focus(); }
  $('drvCards').oninput = function (e) {
    var f = e.target.getAttribute('data-f'); if (!f) return;
    var d = plan.drivers[openDrv], v = e.target.value;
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
  $('drvCards').onchange = function (e) { if (e.target.getAttribute('data-f') === 'name' && plan.team) { drivers(); teamUi(); } };   // a picked name: show its team pace
  $('drvCards').onclick = function (e) {
    var a = e.target.closest('[data-usepace]'), x = e.target.closest('[data-del]'), b = e.target.closest('.dr');
    if (a) { e.preventDefault(); plan.drivers[openDrv].lap = Math.round(Number(a.getAttribute('data-usepace')) * 1000) / 1000; drivers(); render(); saveSoon(); }
    else if (x) { plan.drivers.splice(openDrv, 1); openDrv = -1; drivers(); render(); saveSoon(); }
    else if (b) { var i = Number(b.getAttribute('data-i')); if (i === openDrv) { openDrv = -1; drivers(); } else openDriver(i); }
  };
  $('addDrv').onclick = function () { var last = plan.drivers[plan.drivers.length - 1]; plan.drivers.push({ name: '', lap: last ? last.lap : 0, maxStints: 0, maxTime: 0, minTime: 0 }); render(); saveSoon(); openDriver(plan.drivers.length - 1); };

  // ---------- the stint plan ----------
  function plannedMs() { var t = plan.start ? Date.parse(plan.start) : NaN; return isFinite(t) ? t : NaN; }
  // your clock when the start is known, else race time
  function at(raceSec) { var g = plannedMs(); if (!isFinite(g)) return F.hm(raceSec); var d = new Date(SM.clockAt(g, raceSec)); return F.hhmm(d.getHours(), d.getMinutes()); }
  function color(name) { for (var i = 0; i < plan.drivers.length; i++) if (plan.drivers[i].name === name) return DRIVER_COLORS[i % DRIVER_COLORS.length]; return 'var(--muted)'; }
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
  function nth(n) { return n + (n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  function sum(q, t) { $('sum-' + q).textContent = t; }
  function openQ(q) { [].forEach.call(document.querySelectorAll('.dq'), function (d) { d.open = d.getAttribute('data-q') === q; }); }
  function render() {
    if (!plan) return;
    var r = SM.build(plan), S = r.stints, z = S[S.length - 1], use = useOf(), max = Number(plan.ve.max) || 100, T = plan.tyres;
    // the sidebar: every question with its answer
    var cls = CLASSES.filter(function (c) { return c[0] === plan.cls; })[0];
    sum('race', [plan.track || 'Choose a track', plan.length.kind === 'laps' ? many(plan.length.laps || 0, 'lap') : F.hm(plan.length.time), cls ? cls[1] : ''].filter(Boolean).join(', '));
    sum('energy', (use ? F.pct(use, 2) + ' a lap' : S.length && S[0].veNeed ? F.pct(S[0].veNeed, 2) + ' a lap allowed' : 'Energy not known') + ', ' + Math.round(Number(plan.pit.base) || 0) + ' s a stop');
    sum('drivers', plan.drivers.map(function (d, i) { return d.name.split(' ')[0] || 'Driver ' + (i + 1); }).join(', '));
    sum('tyres', (T.mode === 'wear' ? 'By wear' : !(T.every > 0) ? 'Never' : T.every === 1 ? 'Every stop' : 'Every ' + nth(T.every) + ' stop') + ', ' + T.compound);
    driverText(r);
    var lc = SM.liftCost(plan.from), meas = plan.from && plan.from.measured > 0;
    $('fCost').hidden = meas; $('costSay').textContent = meas ? 'Lifting 1% costs you ' + lc.toFixed(2) + ' s a lap, measured in your sessions.' : '';
    var ends = S.filter(function (s, i) { return s.wearEnd !== null && (i === S.length - 1 || S[i + 1].newSet); }).map(function (s) { return s.wearEnd; });
    $('tyreSay').textContent = ends.length ? F.pct(Math.max(0, Math.min.apply(null, ends)), 0) + ' left when they come off.' : '';
    // the last stint: save or push, only when it is shorter than a full one
    var f = z && z.fill;
    sum('last', !S.length ? 'No plan yet' : !f ? 'Full tank' : f.mode === 'push' ? 'Push: fill ' + F.pct(f.push, 0) : 'Save: fill ' + F.pct(f.save, 0));
    draw($('lastCards'), f ? card('data-last="" data-fk="save"', f.mode !== 'push', 'Save: fill ' + F.pct(f.save, 0), [many(z.laps, 'lap') + (f.extraSave ? ' + ' + f.extraSave + ' extra' : ''), F.pct(f.rate, 2) + ' a lap, as before']) +
      card('data-last="push" data-fk="push"', f.mode === 'push', 'Push: fill ' + F.pct(f.push, 0), [many(z.laps, 'lap') + (f.extraPush ? ' + ' + f.extraPush + ' extra' : ''), F.pct(f.pushPerLap, 2) + ' a lap, ' + Math.round(f.room * 100) + '% more'])
      : '<p>' + (S.length ? 'It is about as long as the others, so it needs a full tank: nothing to choose.' : 'Shows once there is a plan.') + '</p>');
    // what comes out
    $('outBig').textContent = S.length ? many(S.length, 'stint') + ', ' + many(r.stops, 'stop') : 'No plan yet'; $('followBtn').hidden = !S.length;
    var full = S[0], left = use && full ? max - full.laps * use : null;
    $('outFacts').innerHTML = !S.length ? '<p>' + esc(r.warnings[0] || '') + '</p>' : fact('Laps', r.laps) + fact('Finish', at(r.end)) + (full.veNeed ? fact('Energy a lap', F.pct(full.veNeed, 2)) : '') +
      (left === null || full.fill ? '' : left >= 0 ? fact('Energy left at a full stop', F.pct(left, 1)) : fact('To save', F.pct(use - max / full.laps, 2) + ' a lap'));
    $('warn').innerHTML = S.length ? r.warnings.map(function (w) { return '<div class="warnbox">' + esc(w) + '</div>'; }).join('') : '';
    if (openStint >= S.length) openStint = -1;
    $('stints').classList.toggle('rows', S.length > 8);
    draw($('stints'), S.map(function (s) {
      var k = s.n - 1, open = k === openStint, any = s.changed.driver || s.changed.laps || s.changed.tyres, vl = use ? max - s.laps * use : null, e;
      if (s.fill) e = ['Fill ' + F.pct(s.fill.mode === 'push' ? s.fill.push : s.fill.save, 0), s === z ? (s.fill.mode === 'push' ? 'push, ' + s.fill.extraPush + ' extra laps' : 'save, 1 extra lap') : 'a short stint'];
      else if (vl === null) e = s.veNeed ? ['Full energy', F.pct(s.veNeed, 2) + ' a lap'] : ['', ''];
      else if (vl < -0.03 * s.laps) e = ['Full energy', 'lift ' + F.pct(-vl / s.laps, 2) + ' a lap'];
      else e = ['Full energy', vl < use ? 'runs empty' : F.pct(vl, 0) + ' left'];
      return '<button class="sp-blk' + (open ? ' sel' : '') + '" data-k="' + k + '" data-fk="s' + k + '" aria-expanded="' + open + '" title="' + esc(s.driver || 'Driver') + '" style="flex-grow:' + s.laps + ';--c:' + color(s.driver) + '"><b>' + esc((s.driver || 'Driver').split(' ')[0]) + '</b><span>' + at(s.start) + (any ? ', changed' : '') + '</span>' +
        '<span class="v"><span><b>' + (s.newSet ? 'New tyres' : 'Same tyres') + '</b>' + (s.wearEnd !== null ? '<small>' + F.pct(Math.max(0, s.wearEnd), 0) + ' left at the end</small>' : '') + '</span><span><b>' + e[0] + '</b><small>' + e[1] + '</small></span></span>' +
        '<span class="w"><b>' + many(s.laps, 'lap') + '</b><small>' + F.lap(s.lap) + '</small></span></button>';
    }).join(''));
    draw($('stintEdit'), !S.length ? '' : openStint < 0 ? '<p class="sp-hint">Click a stint to change who drives, its laps or its tyres.</p>' : editor(S[openStint], openStint));
    // the stint lengths next to each other
    var L = SM.lengths(plan), laps = plan.length.kind === 'laps';
    $('lenBox').hidden = !L.list.length;
    $('lenSay').textContent = !L.best ? 'Each one is your whole plan with that stint length.' : (L.best.laps === L.cur ? many(L.best.laps, 'lap') + ' is the best one.' : 'You chose ' + many(L.cur, 'lap') + ', ' + L.best.laps + ' is better.') +
      (lc === null ? ' Longer needs lifting, and what that costs you is not known yet.' : '');
    draw($('lenCards'), L.list.map(function (o) {
      return card('data-n="' + o.laps + '" data-fk="n' + o.laps + '"', o.laps === L.cur, many(o.laps, 'lap') + (o === L.best ? ' <i class="best">Best</i>' : ''), [many(o.stops, 'stop') + ', ' + (laps ? F.hms(o.end) : o.raceLaps + ' laps')],
        o.save === null ? F.pct(o.perLap, 2) + ' a lap' : o.save > 0.03 ? 'lift ' + F.pct(o.save, 2) + ' a lap' : 'no saving needed');
    }).join(''));
    $('resetBtn').hidden = !(plan.stints || []).some(function (o) { return o && (o.driver || o.laps || o.tyres); });
  }
  // the controls of one stint
  function editor(s, k) {
    var ov = (plan.stints || [])[k] || {}, any = s.changed.driver || s.changed.laps || s.changed.tyres;
    return '<div class="sp-edit" data-k="' + k + '" style="--c:' + color(s.driver) + '"><div class="sp-who"><b>Stint ' + s.n + '</b><span>' + at(s.start) + ' to ' + at(s.end) + (s.stop ? ', then ' + Math.round(s.stop.loss) + ' s in the pits' : ', the finish') + '</span></div>' +
      '<label class="field">Who drives<select class="sel" data-o="driver" data-fk="drv"><option value="">Automatic' + (ov.driver ? '' : ': ' + esc(s.driver)) + '</option>' +
      plan.drivers.filter(function (d) { return d.name; }).map(function (d) { return '<option' + (ov.driver === d.name ? ' selected' : '') + '>' + esc(d.name) + '</option>'; }).join('') + '</select></label>' +
      '<div class="field">How many laps<span class="sp-step"><button data-step="-1" data-fk="less" aria-label="One lap less">&minus;</button><input data-o="laps" data-fk="laps" inputmode="numeric" aria-label="Laps in this stint" value="' + s.laps + '"><button data-step="1" data-fk="more" aria-label="One lap more">+</button></span></div>' +
      (k ? '<div class="field">Tyres<span class="seg"><button data-ty="new" data-fk="new" class="' + (s.newSet ? 'on' : '') + '">New set</button><button data-ty="used" data-fk="used" class="' + (s.newSet ? '' : 'on') + '">Same set</button></span></div>' : '') +
      (any ? '<button class="btn grey" data-undo>Back to automatic</button>' : '') + '</div>';
  }
  // a change of one stint: stored by stint position; the plan is built again (the stints after it follow on)
  function setOverride(k, key, v) {
    plan.stints = plan.stints || []; while (plan.stints.length <= k) plan.stints.push({});
    if (v) plan.stints[k][key] = v; else delete plan.stints[k][key];
    while (plan.stints.length && !Object.keys(plan.stints[plan.stints.length - 1]).length) plan.stints.pop();
    render(); saveSoon();
  }
  $('stintEdit').onchange = function (e) {
    var o = e.target.getAttribute('data-o'); if (!o) return;
    setOverride(openStint, o, o === 'laps' ? Math.max(0, Math.round(Number(e.target.value) || 0)) : e.target.value);
  };
  $('stints').onclick = function (e) { var b = e.target.closest('.sp-blk'); if (!b) return; var k = Number(b.getAttribute('data-k')); openStint = openStint === k ? -1 : k; render(); };
  $('stintEdit').onclick = function (e) {
    var b = e.target.closest('button'), k = openStint; if (!b) return;
    if (b.hasAttribute('data-undo')) { plan.stints[k] = {}; setOverride(k, 'x', ''); }
    else if (b.hasAttribute('data-ty')) setOverride(k, 'tyres', b.getAttribute('data-ty'));
    else if (b.hasAttribute('data-step')) setOverride(k, 'laps', Math.max(1, Number($('stintEdit').querySelector('[data-o="laps"]').value) + Number(b.getAttribute('data-step'))));
  };
  $('lenCards').onclick = function (e) { var b = e.target.closest('[data-n]'); if (!b) return; SM.setLength(plan, Number(b.getAttribute('data-n'))); fillForm(); drivers(); render(); saveSoon(); };
  $('costIn').oninput = function () { var t = this.value.trim(), v = Number(t.replace(',', '.')); plan.from = plan.from || {}; plan.from.cost = t !== '' && v >= 0 ? v : null; render(); saveSoon(); };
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
        (tyreInfo < past.length - 1 ? ' The file has tyre wear only for the hours your game was connected; the other stops stay automatic.' : '') + ' Check the driver names and lap times.';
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

  // ---------- learn from your races (Race Pace sessions, races and practice): the ticked ones together (strategy-math combine) fill in the plan (learn).
  // plan.from = { files: { file: 'push' | 'lift' | 'mixed' }, cost (typed, used while not measured), measured }
  var races = null, raceAsked = false, allTracks = false, showAll = false, order = null, byHand = {}, seen = {};
  function raceList() {
    if (races) { racesUi(); return; }
    if (!H.inApp) { races = []; mode(); racesUi(); return; }
    if (raceAsked) return; raceAsked = true;
    H.loadPace(function () {}, function (data) {
      races = (data.sessions || []).filter(function (s) { return (s.type === 'Race' || s.type === 'Practice') && !s.live && s.laps.length >= 5; }).sort(function (a, b) { return b.time - a.time; });
      mode(); racesUi();
    });
  }
  function trackOf(s) { return R.trackName(s.track, s.layout) || s.track; }
  function files() {
    var fr = plan.from = plan.from || {};
    if (!fr.files) { fr.files = {}; if (fr.file) fr.files[fr.file] = fr.kind || 'push'; delete fr.file; delete fr.kind; }       // plans from before: their one session
    return fr.files;
  }
  function ticked() { var fs = files(); return (races || []).filter(function (s) { return fs[s.file]; }); }
  function together(list) { var fs = files(); return SM.combine(list.map(function (s) { return { s: s, kind: fs[s.file] }; }), { max: plan.ve.max || 100 }); }
  function oneTrack(list) { return list.every(function (s) { return trackOf(s) === trackOf(list[0]); }); }
  function learn(fresh) {
    var list = ticked(); if (!list.length || !oneTrack(list)) return;
    SM.learn(plan, together(list), { fresh: fresh, isMe: function (n) { return myNames.indexOf(n) >= 0; } });
    fillForm(); drivers(); render(); saveSoon();
  }
  // another track, class or car: your newest sessions there are ticked and fill in the plan; none = the numbers stay and the list says so
  function repick(what) {
    if (!races || !plan.track) return;
    var here = races.filter(function (s) { return trackOf(s) === plan.track; }), cls = here.filter(function (s) { return R.className(s['class']) === plan.cls; }), car = here.filter(function (s) { return s.car === plan.car; });
    var pool = what === 'new' ? here : what === 'car' ? (plan.car ? car : cls) : what === 'cls' || !car.length ? cls : car;
    var pick = SM.firstPick(pool, '', '', trackOf); if (!pick.length) pick = pool.filter(function (s) { return s.car === pool[0].car; }).slice(0, 3);
    var fs = files(); Object.keys(fs).forEach(function (f) { delete fs[f]; }); pick.forEach(function (s) { fs[s.file] = 'push'; });
    order = null; showAll = false;
    if (pick.length) { plan.car = pick[0].car; plan.cls = R.className(pick[0]['class']) || plan.cls; learn(true); }
    racesUi(); saveSoon(); return pick.length;
  }
  var KINDS = [['push', 'Normal'], ['lift', 'Saving'], ['mixed', 'Mixed']];
  function racesUi() {
    if (!plan) return;
    if (!races) { sum('races', 'Reading your sessions...'); $('raceBody').innerHTML = ''; return; }
    var fs = files(), list = ticked(), here = races.filter(function (s) { return trackOf(s) === plan.track; });
    $('carList').innerHTML = here.map(function (s) { return s.car; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
    sum('races', list.length ? list.length + ' of ' + many(Math.max(here.length, list.length), 'session') : here.length ? 'None of ' + many(here.length, 'session') : 'No sessions here yet');
    if (!document.querySelector('.dq[data-q="races"]').open) return;
    // the order stays while you tick (the row under your mouse does not move)
    if (!order) { var on = {}; list.forEach(function (s) { on[s.file] = 1; }); order = list.concat(races.filter(function (s) { return !on[s.file] && (allTracks || (trackOf(s) === plan.track && (!plan.car || s.car === plan.car))); })); }
    var h = order.slice(0, showAll ? 200 : Math.max(8, list.length + 5)).map(function (s) {
      var k = fs[s.file], f = esc(s.file), x = seen[s.file] = seen[s.file] || SM.fromRace(s, { veStart: 100 });
      return '<label class="side-row pr' + (k ? ' on' : '') + '" data-type="' + esc(s.type) + '"><input type="checkbox" data-f="' + f + '" data-fk="t' + f + '"' + (k ? ' checked' : '') + '><span><b>' + esc(F.day(s.time)) + '</b><small>' + esc(s.type) + ', ' + s.laps[s.laps.length - 1][0] + ' laps' + (allTracks ? ', ' + esc(trackOf(s)) + ', ' + esc(s.car) : '') + '</small></span>' +
        '<span><b>' + (x.pace ? F.lap(x.pace) : '--') + '</b><small>' + (x.vePerLap && x.veFrom === 'file' ? F.pct(x.vePerLap, 2) + ' a lap' : 'no energy') + '</small></span></label>' +
        (k ? '<div class="how" data-type="' + esc(s.type) + '">You drove it <span class="seg">' + KINDS.map(function (q) { return '<button data-f="' + f + '" data-kind="' + q[0] + '" data-fk="' + q[0] + f + '" aria-pressed="' + (q[0] === k) + '"' + (q[0] === k ? ' class="on"' : '') + '>' + q[1] + '</button>'; }).join('') + '</span></div>' : '');
    }).join('');
    if (!order.length) h = '<p>No races or practice of 5 laps or more here' + (plan.car ? ' with the ' + esc(plan.car) : '') + '. The numbers in the plan are your own.</p>';
    h += '<div class="sp-bt">' + (order.length > 8 || showAll ? '<button class="btn grey" data-all data-fk="all">' + (showAll ? 'Show fewer' : 'Show all ' + order.length) + '</button>' : '') + '<label class="chk-ok"><input type="checkbox" data-other data-fk="oth"' + (allTracks ? ' checked' : '') + '> Other tracks and cars too</label></div>';
    if (list.length && !oneTrack(list)) h += '<div class="warnbox">The ticked sessions are on different tracks, so the plan does not use them. Tick sessions of one track.</div>';
    else if (list.length) {
      var c = together(list), v = plan.ve, other = (c.rate && Math.abs(v.perLap - c.rate) > 0.006) || (c.pitLoss && plan.pit.base !== Math.round(c.pitLoss)) || (c.wear && Math.abs(plan.tyres.wearPerLap - c.wear) > 0.006);
      h += '<div class="sp-facts">' + fact('Pace', c.pace ? F.lap(c.pace) : '--') + fact('Energy a lap', c.rate ? F.pct(c.rate, 2) : '--') + fact('Pit stop', c.pitLoss ? Math.round(c.pitLoss) + ' s' : '--') + (c.wear ? fact('Tyre wear a lap', F.pct(c.wear, 2)) : '') + (c.cost !== null ? fact('Lifting 1% costs', c.cost.toFixed(2) + ' s') : '') + '</div>';
      if (other) h += '<div class="sp-bt"><button class="btn grey" data-use data-fk="use">Use these numbers</button><span class="faint">The plan has other ones now.</span></div>';
      if (!c.rate) h += '<div class="warnbox">None of them has energy recorded. Drive one with the app open, or type it under Energy and pit stop.</div>';
      if (c.vePush && c.veLift && c.veLift >= c.vePush - 0.05) h += '<div class="warnbox">Your "Saving" session used as much energy as your "Normal" one. Check how you marked them.</div>';
      else if (c.costNote === 'faster') h += '<div class="warnbox">Your "Saving" session was faster than your "Normal" one, so what lifting costs cannot be measured.</div>';
      else if (c.cost === null) h += '<p>To learn what lifting costs, also tick a session where you saved energy and mark it Saving.</p>';
      if (!c.pitLoss && plan.pit.base > 100) h += '<div class="warnbox">The pit stop of ' + Math.round(plan.pit.base) + ' s looks like a repair. A normal one is often 40 to 70 s: set it under Energy and pit stop.</div>';
    }
    draw($('raceBody'), (order.length && !list.length ? '<p class="first">Tick a session and it fills in the plan.</p>' : '') + h);
  }
  document.querySelector('.dq[data-q="races"]').addEventListener('toggle', function () { order = null; racesUi(); });
  $('raceBody').onchange = function (e) {
    var f = e.target.getAttribute('data-f'), fs = files();
    if (e.target.hasAttribute('data-other')) { allTracks = e.target.checked; order = null; racesUi(); return; }
    if (!f) return; if (e.target.checked) fs[f] = 'push'; else delete fs[f];
    delete plan.from.auto; learn(); racesUi(); saveSoon();
  };
  $('raceBody').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-all')) { showAll = !showAll; racesUi(); return; }
    if (b.hasAttribute('data-kind')) files()[b.getAttribute('data-f')] = b.getAttribute('data-kind');
    learn(); racesUi();
  };

  // ---------- a new plan: first the track, then the app fills in the rest ----------
  var LENS = [2.667, 4, 6, 8, 12, 24];
  function mode() {
    var ask = !plan.track && !byHand[plan.id];
    ['askTrack', 'newBox'].forEach(function (id) { $(id).hidden = !ask; }); ['decs', 'outBox'].forEach(function (id) { $(id).hidden = ask; }); if (ask) { $('lenBox').hidden = true; trackList(); newLen(); }
  }
  function trackList() {
    if (!races) { $('trackList').innerHTML = '<p>Reading your sessions...</p>'; return; }
    var by = {}, q = $('trackFind').value.trim().toLowerCase(), hit = function (t) { return t.toLowerCase().indexOf(q) >= 0; };
    races.forEach(function (s) { var t = trackOf(s), x = by[t] = by[t] || { n: 0, last: s.time }; x.n++; });                 // newest first, so the first one is the last time you were there
    var mine = Object.keys(by).filter(hit), rest = Object.keys(ref).sort().filter(function (t) { return !by[t] && hit(t); }), row = function (t, small) { return '<button class="side-row" data-t="' + esc(t) + '"><span><b>' + esc(t) + '</b>' + (small ? '<small>' + small + '</small>' : '') + '</span></button>'; };
    $('trackList').innerHTML = mine.map(function (t) { return row(t, many(by[t].n, 'session') + ', last ' + esc(F.day(by[t].last))); }).join('') + (rest.length ? '<div class="side-day">Not driven yet</div>' + rest.map(function (t) { return row(t); }).join('') : '') || '<p>No track with that name.</p>';
  }
  function newLen() {
    $('newLens').innerHTML = LENS.map(function (h) { var s = Math.round(h * 60) * 60; return '<button class="btn grey' + (plan.length.kind !== 'laps' && plan.length.time === s ? ' on' : '') + '" data-s="' + s + '" aria-pressed="' + (plan.length.time === s) + '">' + F.hm(s) + '</button>'; }).join('');
  }
  $('newLens').onclick = function (e) { var b = e.target.closest('[data-s]'); if (!b) return; plan.length.kind = 'time'; plan.length.time = Number(b.getAttribute('data-s')); $('newOther').value = ''; fillForm(); newLen(); saveSoon(); };
  $('newOther').oninput = function () { var t = parseDur(this.value); if (!t) return; plan.length.kind = 'time'; plan.length.time = t; fillForm(); newLen(); saveSoon(); };
  $('trackFind').oninput = trackList;
  $('trackList').onclick = function (e) {
    var b = e.target.closest('[data-t]'); if (!b) return;
    plan.track = b.getAttribute('data-t');
    if (plan.name === 'New plan') { plan.name = plan.track.replace(/ \(.*\)$/, '') + ' ' + (plan.length.kind === 'laps' ? many(plan.length.laps, 'lap') : lenText()); $('planSel').options[$('planSel').selectedIndex].textContent = plan.name; }
    var n = repick('new'); fillForm(); drivers(); render(); mode(); openQ(n ? 'races' : 'energy'); saveSoon(); window.scrollTo(0, 0);
  };
  $('byHand').onclick = function () { byHand[plan.id] = true; mode(); render(); openQ('race'); };

  // ---------- start ----------
  var refP = H.inApp ? H.json('api/reference') : fetch('data/alien-times.csv').then(function (r) { return r.text(); }).then(function (csv) { return { csv: csv }; });
  refP.then(function (r) { ref = R.parse(r.csv); if (plan) options(); }, function () {});
  if (H.inApp) H.json('api/pace?light=1').then(function (i) { myNames = i.names || []; H.setWho(myNames[0]); if (plan && plan.drivers.length === 1 && !plan.drivers[0].name && myNames[0]) { plan.drivers[0].name = myNames[0]; drivers(); render(); } }, function () {}).then(load).then(loadTeams);
  else load();
})(typeof window !== 'undefined' ? window : globalThis);
