// Strategy, "During the race" (new look 2026-12-23, docs/DESIGN.md section 7: one big box with the answer and the stints, a red bar for damage, three boxes) (owner 2026-11-12): follows the race you are in with a plan you pick here; the plan itself is never changed (strategy.json is only read).
// What happened (api/race-live: StintTracker's log) + the rest planned again from now (strategy-math build(plan, live)), with the drivers' pace from this
// race (livePace) and, in 'VE per lap' plans, your VE use now. Status bar: will the VE last to the planned stop at this stint's average use (veCheck:
// push / on target / lift a little / lift; owner 2026-11-14: not red for one lap a bit over). Per stint: its average and fastest lap, its VE per lap. "Lifting: still worth it?": the rest of the race as planned against no lifting (VE per lap = your use without lifting).
// The choice (plan, options) and the VE target now go to api/strategy-live (strategy-live.json): the fuel widget takes the target as its goal.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, H = P.hub, F = P.format, SM = P.strategyMath, R = P.paceRef, esc = H.esc;
  var $ = function (id) { return document.getElementById(id); };
  H.header('live');
  if (H.inApp) H.json('api/pace?light=1').then(function (i) { H.setWho(i.names && i.names[0]); }, function () {});
  var COLORS = [0, 1, 2, 3, 4, 5].map(function (i) { return 'var(--d' + i + ')'; });
  var liveUse = -1, plans = [], opt = { plan: '', pace: 'live', natural: null }, raceLive = null, L = { status: 'off' }, lastKey = '', sentTarget = '';

  function plan() { return plans.filter(function (p) { return p.id === opt.plan; })[0] || null; }
  // the file is shared with the race alerts (accepted stint length): read it, change our part, write it
  // setPlan: only when you pick the plan here (else the choice made on the hub's Race Control page stays)
  function saveOpt(target, setPlan) {
    if (!H.inApp) return;
    H.saved('api/strategy-live').then(function (o) {
      o = o || {}; if (setPlan) o.plan = opt.plan; else opt.plan = o.plan || ''; o.pace = opt.pace; o.natural = opt.natural; o.target = target || null;
      if (o.accepted && o.accepted.plan !== opt.plan) delete o.accepted; opt.accepted = o.accepted || null;
      fetch('api/strategy-live', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
    }).catch(function () {});
  }
  function trackMatches(p) {
    if (!p || !p.track || !L.track) return true;
    var n = R.trackName(L.track, '') || L.track;
    return n === p.track || p.track.indexOf(n) === 0 || n.indexOf(p.track) === 0;
  }
  function fact(k, v, cls) { return '<div>' + esc(k) + '<b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></div>'; }
  function many(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  // drawn only when it changed: a menu or button you are on is not replaced under your hand
  var drawn = {};
  function put(id, html) { if (drawn[id] !== html) { drawn[id] = html; $(id).innerHTML = html; } }

  // the plan as it stands live: drivers' pace from this race, VE per lap from your use now ('VE per lap' plans)
  // the live plan (alerts-math livePlan): this race's pace, your VE use, the stint length you accepted from a race alert
  function livePlan(p) {
    var acc = opt.accepted && opt.accepted.plan === p.id ? opt.accepted.laps : 0;
    return { plan: P.alertsMath.livePlan(p, raceLive, { pace: opt.pace, accepted: acc }), pace: SM.livePace(raceLive), use: raceLive && raceLive.car ? raceLive.car.veUse : -1, accepted: acc };
  }

  function render() {
    var p = plan();
    put('planSel', '<option value="">Pick a plan</option>' + plans.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name || 'Unnamed') + '</option>'; }).join('')); $('planSel').value = p ? p.id : '';
    $('pick').hidden = !!p; $('raceFold').hidden = !p;
    if (!p) {
      status('idle', plans.length ? 'Which plan is this race?' : 'No plan yet', '', plans.length ? 'Pick one and this page follows it from the green flag.' : H.inApp ? 'Make a plan first, then this page follows it during the race.' : 'Open this page in the app to follow a race.');
      put('pick', plans.map(function (x) { return '<button class="btn grey" data-plan="' + esc(x.id) + '">' + esc(x.name || 'Unnamed') + '</button>'; }).join('') + '<a class="btn ' + (plans.length ? 'grey' : 'lime') + '" href="strategy.html">Make a plan</a>');
      put('line', ''); $('boxes').hidden = true; $('dmg').hidden = true; $('warn').innerHTML = ''; return;
    }
    var on = (L.status === 'live' || L.status === 'over') && trackMatches(p), lp = livePlan(p), q = on ? lp.plan : p;
    // damage worth repairing at the next stop: that stop takes longer, the stints after it move along
    var r = on ? SM.build(q, L) : SM.build(p), pure = SM.build(p), dc = damage(on, q, r);
    if (dc && dc.worth && !dc.extraStop && dc.fix > 0) { L.repair = dc.fix; r = SM.build(q, L); delete L.repair; }
    // ---- the answer ----
    var target = null; liveUse = -1;
    if (!H.inApp) status('idle', 'The plan', '', 'Open this page in the app to follow a race.');
    else if (L.status === 'off') status('idle', 'No race running', '', 'Start Le Mans Ultimate: this page follows the race from the green flag. Below is your plan.');
    else if (L.status === 'waiting') status('wait', 'Waiting for the race', esc(F.sessionName(L.session) + (L.endsIn >= 0 ? ' ends in ' + F.clock(L.endsIn) : '') + (L.track ? ', ' + L.track : '')), 'Following starts at the green flag.');
    else if (L.status === 'grid') status('wait', 'On the grid', esc(L.track || ''), 'Following starts at the green flag.');
    else if (!trackMatches(p)) status('wait', 'Another track', '', 'The race is at ' + L.track + '; the plan "' + (p.name || '') + '" is for ' + p.track + '. Pick a plan for this track (top right).');
    else {
      var now = r.stints.filter(function (s) { return s.state === 'now'; })[0], drvLap = now ? now.lap : (q.drivers[0] || {}).lap;
      var t = SM.liveTarget(q, L, drvLap), nums = [];
      // your usual VE use: this stint's average per lap once it has 2 laps, else the last 5 laps (the dashboard), else the previous stint's
      var cs = L.current ? SM.stintStats(L.current.lapLog, L.current.veStart) : null, ps = L.stints.length ? L.stints[L.stints.length - 1] : null, prevSt = ps ? SM.stintStats(ps.lapLog, ps.veStart) : null;
      var use = liveUse = cs && cs.veLaps >= 2 ? cs.ve : lp.use > 0 ? lp.use : prevSt && prevSt.ve ? prevSt.ve : -1, useLbl = cs && cs.veLaps >= 2 ? 'Use a lap, this stint' : 'Use a lap, last 5';
      var lead = '<b>' + esc(liveDriver() || '?') + '</b> is driving' + (L.entry ? ' ' + esc(L.entry) : '') + ', stint ' + (L.stints.length + (L.current ? 1 : 0)) + ' of ' + r.stints.length + ', lap ' + ((raceLive.car ? raceLive.car.laps : 0) + 1) + ', race time ' + F.clock(L.time);
      if (L.status === 'over') status('ok', 'Finished', many(r.laps, 'lap'), '');
      else if (L.inPit) {
        var next = r.stints.filter(function (s) { return s.state === 'plan'; })[0];
        status('wait', 'In the pit', 'Race time ' + F.clock(L.time), '', next ? [['Next', next.driver], ['Laps', String(next.laps)], ['Fill', F.pct(next.fill ? next.fill.mode === 'push' ? next.fill.push : next.fill.save : num(q.ve.max) || 100, 0)]] : []);
      } else if (t && t.target > 0) {
        target = t.target;
        // will it last? the VE now against the laps to go at your usual use (veCheck): push / on target / lift a little / lift
        var vc = SM.veCheck(t, use), cls = !vc ? 'live' : vc.level === 'over' ? 'over' : vc.level === 'close' ? 'close' : 'ok';
        var head = !vc ? 'Following' : vc.level === 'push' ? 'You can push' : vc.level === 'ok' ? 'On target' : vc.level === 'close' ? 'Lift a little' : 'Lift now';
        var whereTo = t.finish ? 'the flag' : 'the stop';
        var why = !vc ? 'Your VE use per lap is not known yet.' : vc.spare >= 0 ? 'At this use you reach ' + whereTo + ' with ' + F.pct(vc.spare, 1) + ' VE left' + (vc.level === 'push' ? ': ' + F.pct(vc.room, 2) + ' more a lap is there to use.' : '.')
          : vc.level === 'ok' ? 'At this use you reach ' + whereTo + ' empty.' : 'At this use you are ' + F.pct(-vc.spare, 1) + ' VE short of ' + whereTo + ': save ' + F.pct(-vc.room, 2) + ' a lap.';
        nums.push([t.finish ? 'To the finish' : 'Pit in', many(t.left, 'lap')]); if (t.pitLap) nums.push(['End of lap', String(t.pitLap)]);
        if (now && localAt(now.end)) nums.push(['Your clock', 'about ' + localAt(now.end)]);
        nums.push(['VE now', F.pct(t.veNow >= 0 ? t.veNow : t.ve, 1)], [useLbl, use > 0 ? F.pct(use, 2) : '--'], ['Allowed a lap', vc ? F.pct(vc.need, 2) : F.pct(t.target, 2)]);
        status(cls, head, lead, why + (t.finish ? ' This is the last stint.' : ''), nums);
      } else status('live', 'Following', lead, 'No VE target: set how long a stint is in the plan.', nums);
    }
    var tk = target ? target.toFixed(2) + '|' + L.track : '';
    if (tk !== sentTarget) { sentTarget = tk; saveOpt(target ? { perLap: Math.round(target * 100) / 100, track: L.track, at: Date.now() } : null); }
    // ---- the live race-pace cards and the possible changes to the plan ----
    $('boxes').hidden = !(on && stintsSoFar().length); stintCard(on, r); dmgCard(dc, r); drvCard(on, q); optCard(on, q, r, liveUse); line(on, q, r);
    // ---- the race: done (green), now (lime), the rest ----
    $('raceSub').textContent = on ? 'Live: what happened, and the rest planned again from now' + (opt.pace === 'live' && Object.keys(lp.pace).length ? ' with the lap times of this race' : '') + '.' +
      (L.raceEnd ? ' The race ends when the leader' + (L.leader && L.leader.me ? ' (you)' : L.leader ? ' (' + (L.leader.driver || '?') + (L.leader.cls ? ', ' + L.leader.cls : '') + ')' : '') + ' crosses the line after the time: about ' +
        F.clock(L.raceEnd) + ' race time at their pace now; you finish at your next line after that.' : '') : 'The plan (not live).';
    $('raceInfo').textContent = on && r.laps !== pure.laps ? (r.laps > pure.laps ? 'Ahead of the plan by ' : 'Behind the plan by ') + many(Math.abs(r.laps - pure.laps), 'lap') + ': ' + r.laps + ' expected, ' + pure.laps + ' planned.' : r.laps ? many(r.laps, 'lap') + ' expected at the finish, as planned.' : '';
    $('warn').innerHTML = r.warnings.map(function (w) { return '<div class="warnbox">' + esc(w) + '</div>'; }).join('');
    $('stintTbl').innerHTML = '<thead><tr><th class="num">#</th><th>Driver</th><th class="num">Laps</th><th class="num">Start</th><th class="num">End</th><th class="num">Your time</th><th class="num">Lap time</th><th class="num">VE / lap</th><th>Stop after</th></tr></thead><tbody>' +
      r.stints.map(function (s, i) {
        // a stint that happened / is happening: its own average (clean laps) and fastest lap, its real VE per lap
        var real = on ? (i < L.stints.length ? L.stints[i] : i === L.stints.length ? L.current : null) : null, st = real ? SM.stintStats(real.lapLog, real.veStart) : null;
        var lapCell = st && st.avg ? F.lap(st.avg) + '<span class="two">best ' + F.lap(st.best) + '</span>' : F.lap(s.lap);
        var veCell = st && st.ve ? F.pct(st.ve, 2) + '<span class="two">used a lap</span>' : s.state === 'done' ? '<span class="faint">--</span>' : s.fill ? F.pct(s.veNeed, 2) + '<span class="two">fill ' + F.pct(s.fill.mode === 'push' ? s.fill.push : s.fill.save, 0) + '</span>' : s.veNeed ? F.pct(s.veNeed, 2) : '--';
        var tag = s.state === 'done' ? '<span class="chip ok">DONE</span>' : s.state === 'now' ? '<span class="chip lime">NOW</span>' : '';
        var mine = on && s.state !== 'done' && L.status === 'live' ? localAt(s.end) : '', mineCell = mine ? '~' + mine + '<span class="two">' + (s.stop ? 'pit in' : 'finish') + '</span>' : '<span class="faint">--</span>';
        var laps = s.state === 'now' && L.current ? L.current.laps + ' / ' + s.laps : String(s.laps);
        return '<tr class="ls-' + (s.state || 'plan') + '"><td class="num">' + s.n + '</td><td><span class="dot" style="background:' + COLORS[q.drivers.map(function (d) { return d.name; }).indexOf(s.driver) % COLORS.length] + '"></span>' + esc(s.driver) + ' ' + tag + '</td>' +
          '<td class="num">' + laps + '<span class="two">' + s.fromLap + '-' + s.toLap + '</span></td><td class="num">' + F.clock(s.start) + '</td><td class="num">' + F.clock(s.end) + '</td><td class="num">' + mineCell + '</td><td class="num">' + lapCell + '</td>' +
          '<td class="num">' + veCell + '</td>' +
          '<td>' + (s.stop ? Math.round(s.stop.loss) + ' s' + (s.stop.real ? ' (real)' : '') + (s.stop.repair ? ' · with repair' : '') + (s.stop.tyres ? ' · ' + tyreWord(s.stop.which) : '') + (s.stop.swap ? ' · swap to ' + esc(s.stop.next) : '') : '<span class="faint">finish</span>') + '</td></tr>';
      }).join('') + '</tbody>';
  }
  // the race as one line of stints: driven (its own average), now (filled as far as you are), still to drive
  function line(on, q, r) {
    var S = r.stints, names = q.drivers.map(function (d) { return d.name; }), g = q.start ? Date.parse(q.start) : NaN, rows = S.length > 12 ? 2 : 1, half = Math.ceil(S.length / rows), h = '';
    var when = function (t) { if (on) { var ms = Date.now() + (t - L.time) * 1000, d = new Date(ms); return F.hhmm(d.getHours(), d.getMinutes()); } if (!isFinite(g)) return F.hm(t); d = new Date(SM.clockAt(g, t)); return F.hhmm(d.getHours(), d.getMinutes()); };
    for (var i = 0; i < S.length; i += half) h += '<div class="sp-line' + (S.length > 8 ? ' many' : '') + '">' + S.slice(i, i + half).map(function (s) {
      var real = on ? s.n <= L.stints.length ? L.stints[s.n - 1] : s.state === 'now' ? L.current : null : null, st = real ? SM.stintStats(real.lapLog, real.veStart) : null, ci = names.indexOf(s.driver), first = String(s.driver).split(' ')[0];
      var rep = s.stop && s.stop.repair ? '<small class="rep">+' + Math.round(s.stop.repair) + ' s repair</small>' : '', ve = st && st.ve ? st.ve : s.veNeed;
      return '<div class="sp-blk ' + (s.state || 'plan') + (rep ? ' hit' : '') + '" style="flex-grow:' + Math.max(1, Math.round(s.end - s.start)) + ';--c:' + COLORS[(ci < 0 ? 0 : ci) % COLORS.length] + (s.state === 'now' && s.laps ? ';--p:' + Math.min(100, L.current.laps / s.laps * 100).toFixed(1) + '%' : '') + '"><em>' + s.n + '</em><b>' + esc(S.length > 8 ? first : s.driver) + '</b>' +
        '<span>' + (s.state === 'now' && L.current ? L.current.laps + ' of ' : '') + many(s.laps, 'lap') + (s.newSet ? ', new tyres' : ', same tyres') + '</span>' +
        '<div class="v"><span>Lap time<b>' + F.lap(st && st.avg ? st.avg : s.lap) + '</b></span>' + (ve ? '<span>VE a lap<b>' + F.pct(ve, 2) + '</b></span>' : '') + '</div>' +
        '<div class="w"><b>' + when(s.start) + ' to ' + when(s.end) + '</b><small>' + (s.stop ? 'then a stop' + (s.stop.tyres ? ' with new tyres' : s.stop.swap ? ', swap only' : '') : 'finish') + '</small>' + rep + '</div></div>';
    }).join('') + '</div>';
    put('line', h);
  }
  // your local clock at a race time still to come (owner 2026-11-15: when to be at the computer for a stop); a time on another day gets the day
  function localAt(raceT) {
    if (!(raceT >= 0) || !(L.time >= 0)) return '';
    var ms = Date.now() + (raceT - L.time) * 1000, d = new Date(ms), t = F.hhmm(d.getHours(), d.getMinutes());
    return new Date().toDateString() === d.toDateString() ? t : F.wallClock(ms);
  }
  // which tyres were changed at a stop: all four, the fronts, the rears, or the wheels by name
  function tyreWord(w) {
    if (typeof w !== 'string' || !w) return 'tyres';
    return w === 'FL FR RL RR' ? 'all 4 tyres' : w === 'FL FR' ? 'front tyres' : w === 'RL RR' ? 'rear tyres' : 'tyres ' + w;
  }
  // a driver's fastest clean lap in this race (all his stints)
  function driverBest(name) {
    var b = null;
    (L.stints || []).concat(L.current ? [L.current] : []).forEach(function (x) { if (!SM.sameDriver(x.driver, name)) return; var st = SM.stintStats(x.lapLog, x.veStart); if (st.best && (!b || st.best < b)) b = st.best; });
    return b;
  }
  function liveDriver() { return L.driver || (L.current && L.current.driver) || ''; }
  // lead = html (names escaped by the caller), the rest is text
  function status(cls, big, lead, sub, nums) {
    $('stat').className = 'sp-box sp-live ' + cls; $('statBig').textContent = big; $('statLead').innerHTML = lead || ''; $('statLead').hidden = !lead; $('statSub').textContent = sub || '';
    put('statNums', (nums || []).map(function (n) { return fact(n[0], esc(n[1])); }).join(''));
  }

  // ---- the live race-pace screen (owner 2026-11-14: "a live race pace screen + the possible changes to the plan") ----
  function stintsSoFar() { return (L.stints || []).concat(L.current ? [L.current] : []); }
  // VE used on each lap of a stint's lap log (from the VE at the line before it; the stint's start VE for its first lap), null = not known
  function lapUse(x) {
    var prev = x.veStart >= 0 ? x.veStart : null;
    return (x.lapLog || []).map(function (l) { var u = l[2] >= 0 && prev !== null && prev - l[2] > 0 && prev - l[2] < 50 ? prev - l[2] : null; if (l[2] >= 0) prev = l[2]; return u; });
  }
  function signed(v) { return (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(3); }

  // THIS STINT: last lap, the stint's average and fastest lap, the driver's best in this race, VE per lap, and every lap of the stint
  function stintCard(on, r) {
    var list = stintsSoFar(), x = L.current || list[list.length - 1];
    if (!on || !x) return;
    var k = list.indexOf(x), st = SM.stintStats(x.lapLog, x.veStart), uses = lapUse(x), log = x.lapLog || [], planned = r.stints[k] ? r.stints[k].laps : null;
    var bestI = -1, last = null; log.forEach(function (l, i) { if (l[1] > 0) last = l[1]; if (!l[3] && l[1] > 0 && l[1] === st.best) bestI = i; });
    var dBest = driverBest(x.driver);
    $('stintHead').textContent = st.avg ? (x === L.current ? 'This stint: ' : 'The last stint: ') + F.lap(st.avg) + ' on average' : 'This stint';
    $('stintInfo').textContent = st.best ? 'Last lap ' + F.lap(last) + ', fastest ' + F.lap(st.best) + (dBest && dBest < st.best ? ', best in this race ' + F.lap(dBest) : '') + '. Shorter is faster; dark = in or out lap.' : 'Lap times come in from the first lap the app sees.';
    // bars: the last 24 laps; a lap over 107 % of the average is cut at the top
    var show = log.filter(function (l) { return l[1] > 0; }).slice(-24), ok = show.filter(function (l) { return !l[3] && !(st.avg && l[1] > st.avg * 1.07); }).map(function (l) { return l[1]; }), mn = Math.min.apply(null, ok), mx = Math.max.apply(null, ok);
    put('lapBars', show.map(function (l) { var out = l[3] || ok.indexOf(l[1]) < 0; return '<div class="' + (out ? 'x' : l[1] === st.best ? 'b' : '') + '" style="height:' + (out ? 100 : Math.round(18 + (mx > mn ? (l[1] - mn) / (mx - mn) : 0) * 60)) + '%" title="Lap ' + l[0] + ': ' + F.lap(l[1]) + '"><i>' + l[0] + '</i></div>'; }).join(''));
    // every lap of the stint, the newest on top: time, against the stint average, VE used; the fastest in purple
    var rows = log.map(function (l, i) {
      var t = l[1], d = t > 0 && st.avg && !l[3] ? t - st.avg : null, note = l[3] ? (i === 0 && k > 0 ? 'out lap' : 'in / out lap') : t > 0 && st.avg && t > st.avg * 1.07 ? 'slow (left out)' : '';
      return '<tr><td class="num">' + l[0] + '</td><td class="num"' + (i === bestI ? ' style="color:var(--purple);font-weight:700"' : '') + '>' + (t > 0 ? F.lap(t) : '--') + '</td>' +
        '<td class="num"' + (d !== null ? ' style="color:var(' + (d <= 0 ? '--green' : '--red') + ')"' : '') + '>' + (d !== null && !note ? signed(d) : '') + '</td>' +
        '<td class="num">' + (uses[i] !== null ? F.pct(uses[i], 2) : '--') + '</td><td class="num">' + (l[4] > 0 ? Math.round(l[4]) : '--') + '</td><td class="faint">' + note + '</td></tr>';
    }).reverse();
    $('lapTbl').innerHTML = '<thead><tr><th class="num">Lap</th><th class="num">Time</th><th class="num">vs average</th><th class="num">VE used</th><th class="num" title="km/h on the longest straight, flat out (learned point)">Top speed</th><th></th></tr></thead><tbody>' +
      (rows.join('') || '<tr><td colspan="6" class="faint">No laps yet.</td></tr>') + '</tbody>';
  }

  // DAMAGE: top speed now against the car's healthy speed in this race (the game freezes a team-mate's aero damage while you spectate), the lap time it costs,
  // and whether a repair at the next stop (or an extra stop in the last stint) earns its time back (strategy-math damageCheck)
  function damage(on, q, r) {
    var all = stintsSoFar(), now = r.stints.filter(function (s) { return s.state === 'now'; })[0], idx = now ? r.stints.indexOf(now) : -1, last = !!now && idx === r.stints.length - 1;
    var lapNow = L.current ? num(L.current.startLap) + L.current.laps : 0;
    var real = r.stints.filter(function (s) { return s.stop && s.stop.real; }).map(function (s) { return s.stop.loss; });
    var pitLoss = real.length ? P.paceMath.median(real) : num(q.pit && q.pit.base);
    var dc = on && L.status === 'live' && now ? SM.damageCheck(all, { deg: q.tyreDeg, damage: raceLive && raceLive.damage, lapsAfterStop: r.laps - now.toLap, lapsLeft: r.laps - lapNow, lastStint: last, pitLoss: pitLoss }) : null;
    return dc && ((dc.drop !== null && dc.drop >= 3) || (dc.aero !== null && dc.aeroLive && dc.aero < 0.97)) ? dc : null;
  }
  // the bar: solid red when a repair is worth it (owner 2026-12-23), grey when not, yellow while that is not known yet
  function dmgCard(dc, r) {
    $('dmg').hidden = !dc; if (!dc) return;
    var now = r.stints.filter(function (s) { return s.state === 'now'; })[0], left = dc.extraStop ? 'the laps left' : 'the ' + (r.laps - now.toLap) + ' laps after the stop', gain = Math.round(dc.gain), cost = Math.round(dc.cost);
    $('dmg').className = 'sp-box sp-dmg ' + (dc.worth === true ? 'yes' : dc.worth === false ? 'no' : 'wait');
    var d = raceLive && raceLive.damage, fixTxt = d && d.fixAero > 0 ? d.fixAero + ' s' + (d.fixRandom > 0 ? ' plus 0 to ' + d.fixRandom + ' s at random' : '') + ', from the game' : '30 s plus 0 to 5 s at random, not read from the game yet';
    put('dmg', '<div><p class="al">Damage' + (dc.since ? ' since about lap ' + dc.since : '') + '</p><div class="dt">' + (dc.worth === true ? dc.extraStop ? 'Pit now to repair' : 'Repair at the next stop' : dc.worth === false ? 'Do not repair' : 'Watch it') + '</div><p>' +
      (dc.lapLoss > 0.05 ? dc.worth ? 'It costs ' + cost + ' s in the pits and wins back ' + gain + ' s: ' + (gain - cost) + ' s faster at the finish.' : 'A repair costs ' + cost + ' s and wins back only ' + gain + ' s in ' + left + '.'
        : dc.drop >= 3 ? 'What it costs a lap is not known yet: it needs 3 clean laps after the drop.' : 'No lap time lost so far.') + '</p></div><div class="sp-facts">' +
      (dc.now ? fact('Top speed', Math.round(dc.now) + ' km/h') : '') + (dc.healthy ? fact('Was', Math.round(dc.healthy) + ' km/h') : '') + (dc.aero !== null && dc.aeroLive ? fact('Aero', Math.round(dc.aero * 100) + '%') : '') +
      (dc.lapLoss !== null ? fact('You lose', (dc.lapHow === 'guess' ? 'about ' : '') + dc.lapLoss.toFixed(2) + ' s a lap', 'loss') : '') + '<div title="Repair time: ' + esc(fixTxt) + '">' + (dc.extraStop ? 'Extra stop + repair' : 'Extra pit time') + '<b>+' + cost + ' s</b></div>' + (dc.breakEven ? fact('Pays back after', many(dc.breakEven, 'lap')) : '') + '</div>');
  }

  // DRIVERS: per driver in this race: stints, laps, drive time, average and fastest lap, VE per lap
  function drvCard(on, q) {
    var list = stintsSoFar(), names = [];
    q.drivers.forEach(function (d) { names.push(d.name); });
    list.forEach(function (x) { if (x.driver && x.driver !== SM.BEFORE && !names.some(function (n) { return SM.sameDriver(n, x.driver); })) names.push(x.driver); });
    if (!on || !list.length) return;
    var rows = names.map(function (n) {
      var mine = list.filter(function (x) { return SM.sameDriver(x.driver, n); }), laps = 0, time = 0, sum = 0, cnt = 0, best = null, ve = 0, veN = 0;
      mine.forEach(function (x) {
        laps += x.laps; time += (x.end >= 0 ? x.end : L.time) - x.start;
        var st = SM.stintStats(x.lapLog, x.veStart);
        if (st.avg) { sum += st.avg * st.clean; cnt += st.clean; }
        if (st.best && (!best || st.best < best)) best = st.best;
        if (st.ve) { ve += st.ve * st.veLaps; veN += st.veLaps; }
      });
      var ci = q.drivers.map(function (d) { return d.name; }).indexOf(n);
      return '<tr><td><i class="sw2" style="--c:' + (ci < 0 ? 'var(--faint)' : COLORS[ci % COLORS.length]) + '"></i>' + esc(n) + '</td><td class="num">' + laps + '</td><td class="num">' + (time > 0 ? F.hm(time) : '--') + '</td>' +
        '<td class="num">' + (cnt ? F.lap(sum / cnt) : '--') + '</td><td class="num best">' + (best ? F.lap(best) : '--') + '</td><td class="num">' + (veN ? F.pct(ve / veN, 2) : '--') + '</td></tr>';
    });
    $('drvTbl').innerHTML = '<thead><tr><th>Driver</th><th class="num">Laps</th><th class="num">Driven</th><th class="num">Average</th><th class="num">Fastest</th><th class="num">VE a lap</th></tr></thead><tbody>' + rows.join('') + '</tbody>';
  }

  // CHANGES TO THE PLAN: the rest of the race from now for stint lengths around the one you follow (alerts-math restOptions): the VE per lap each allows
  // against your use now (push / lift), stops left, laps at the finish; the best marked. Your VE without lifting: typed, else the highest stint average of
  // this race (5+ laps), else your use now. What lifting costs per lap: the plan's (Strategy, from your sessions), else not known (then: the best without extra lifting).
  function optCard(on, q, r, use) {
    var can = on && L.status === 'live'; $('optMore').hidden = !can; $('optTbl').hidden = !can;
    if (!can) { $('optHead').textContent = 'The plan'; $('optSub').textContent = many(r.laps, 'lap') + ' at the finish.'; return; }
    if (document.activeElement !== $('naturalIn')) $('naturalIn').value = opt.natural > 0 ? opt.natural : '';
    $('paceSel').value = opt.pace;
    var hi = 0; stintsSoFar().forEach(function (x) { var st = SM.stintStats(x.lapLog, x.veStart); if (st.ve && st.veLaps >= 5 && st.ve > hi) hi = st.ve; });
    var nat = opt.natural > 0 ? opt.natural : hi > 0 ? hi : use > 0 ? use : 0, natWhy = opt.natural > 0 ? 'typed' : hi > 0 ? 'your highest stint average in this race' : 'your use now';
    var p0 = plan(), cost = SM.liftCost(p0 && p0.from);
    var ro = SM.stintLaps(q.ve) < Infinity ? P.alertsMath.restOptions(q, L, { natural: nat, cost: cost }) : null;
    if (!ro) { $('optHead').textContent = 'The plan'; $('optWhy').textContent = ''; $('optSub').textContent = 'Needs a plan with a stint length or a VE per lap.'; $('optTbl').innerHTML = ''; return; }
    // the best: what lifting costs known = restOptions' pick (laps, then the earliest finish). Not known: the most laps at the finish, then the fewest stops,
    // then the least change from your use now (owner 2026-11-14: 'no lifting at all' as best gave a lap less and a stop more)
    var now = ro.now, b = ro.best, done = L.stints.length, chosen = !!(opt.accepted && p0 && opt.accepted.plan === p0.id);
    if (cost === null) b = ro.options.slice().sort(function (x, y) { return y.raceLaps - x.raceLaps || x.stops - y.stops || (use > 0 ? Math.abs(x.perLap - use) - Math.abs(y.perLap - use) : 0); })[0];
    var keep = !now || !b || b.laps === now.laps;
    $('optHead').textContent = keep ? (chosen ? 'Keep your choice' : 'Keep the plan') + (now ? ': ' + now.laps + ' laps a stint is best' : '') : 'Better: ' + b.laps + ' laps a stint';
    $('optSub').textContent = keep ? r.laps + ' laps at the finish' + (localAt(r.end) ? ', about ' + localAt(r.end) : '') + '.' : (b.perLap > now.perLap ? 'Push: ' : 'Lift: ') + F.pct(b.perLap, 2) + ' a lap instead of ' + F.pct(now.perLap, 2) + ', ' +
      (b.stops < now.stops ? many(now.stops - b.stops, 'stop') + ' less' : b.stops > now.stops ? many(b.stops - now.stops, 'stop') + ' more' : 'same stops') + (b.raceLaps !== now.raceLaps ? ', ' + (b.raceLaps > now.raceLaps ? '+' : '−') + many(Math.abs(b.raceLaps - now.raceLaps), 'lap') + ' at the finish' : '') + '.';
    $('optWhy').textContent = cost === null
      ? 'Best = the most laps, then the fewest stops, then the least change from your use now' + (use > 0 ? ' (' + F.pct(use, 2) + ' a lap)' : '') + '. What lifting costs you is not known yet: work the plan out from a normal and a saving session.'
      : 'Best = the most laps, then the earliest finish. Lifting costs ' + cost.toFixed(2) + ' s a lap for 1% less VE (from your plan); your use without lifting: ' + (nat > 0 ? F.pct(nat, 2) + ' (' + natWhy + ')' : 'not known') + '.';
    $('natField').hidden = cost === null;
    // the best, yours and the ones around them; all of them with "All options"
    var all = $('optMore').open, mid = now ? now.laps : 0;
    put('optTbl', '<thead><tr><th class="num">Laps a stint</th><th class="num">VE a lap</th><th class="num">Against your use</th><th class="num">Stops left</th><th class="num">Laps</th><th></th></tr></thead><tbody>' +
      ro.options.filter(function (o) { return all || o === b || Math.abs(o.laps - mid) <= 1; }).map(function (o) {
        var diff = use > 0 ? o.perLap - use : null, mine = now && o.laps === now.laps;
        return '<tr' + (mine ? ' class="mine"' : '') + '><td class="num"><b>' + o.laps + '</b>' + (o === b ? ' <small>best</small>' : '') + '</td><td class="num">' + F.pct(o.perLap, 2) + '</td>' +
          '<td class="num ' + (diff === null || Math.abs(diff) < 0.02 ? '' : diff > 0 ? 'good' : 'loss') + '">' + (diff === null ? '--' : Math.abs(diff) < 0.02 ? 'on target' : diff > 0 ? 'push ' + F.pct(diff, 2) : 'lift ' + F.pct(-diff, 2)) + '</td>' +
          '<td class="num">' + Math.max(0, o.stops - done) + '</td><td class="num">' + o.raceLaps + '</td><td class="num">' +
          (!mine ? '<button class="btn grey" data-laps="' + o.laps + '">Use this</button>' : chosen ? '<button class="btn grey" data-laps="0">Back to the plan</button>' : '<small>your plan</small>') + '</td></tr>';
      }).join('') + '</tbody>');
  }
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  // pick a stint length from CHANGES TO THE PLAN (owner 2026-11-15): the live plan, the status bar and the fuel widget follow it; null = back to the plan
  function choose(laps) {
    var p = plan(); if (!p || !H.inApp) return;
    opt.accepted = laps > 0 ? { plan: p.id, laps: laps, at: Date.now() } : null; sentTarget = ''; lastKey = '';
    H.saved('api/strategy-live').then(function (o) {
      o = o || {}; if (opt.accepted) o.accepted = opt.accepted; else delete o.accepted;
      return fetch('api/strategy-live', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
    }).then(render, render);
  }
  $('optTbl').onclick = function (e) { var b = e.target.closest && e.target.closest('[data-laps]'); if (b) choose(Number(b.getAttribute('data-laps'))); };

  function pickPlan(id) { opt.plan = id; saveOpt(null, true); sentTarget = ''; render(); }
  $('planSel').onchange = function () { pickPlan(this.value); };
  $('pick').onclick = function (e) { var b = e.target.closest('[data-plan]'); if (b) pickPlan(b.getAttribute('data-plan')); };
  $('optMore').addEventListener('toggle', render);
  $('naturalIn').onchange = function () { var v = Number(String(this.value).replace(',', '.')); opt.natural = v > 0 ? v : null; saveOpt(null); sentTarget = ''; render(); };
  $('paceSel').onchange = function () { opt.pace = this.value; saveOpt(null); sentTarget = ''; render(); };

  var polls = 0;
  function poll() {
    if (++polls % 5 === 0) H.json('api/strategy-live').then(function (o) {                              // the plan may be picked on the hub page meanwhile
      o = o || {}; var acc = o.accepted || null;
      if ((o.plan || '') !== opt.plan || JSON.stringify(acc) !== JSON.stringify(opt.accepted)) { opt.plan = o.plan || ''; opt.accepted = acc; sentTarget = ''; lastKey = ''; render(); }
    }, function () {});
    H.json('api/race-live').then(function (x) {
      raceLive = x; var p = plan(); L = SM.fromLive(x, p ? p.length : null);
      var key = JSON.stringify([L.status, L.track, x.log && x.log.stints, x.car && [x.car.laps, x.car.inPits, x.car.driver, Math.round((x.car.ve || 0) * 10), Math.round((x.car.veUse || 0) * 100)], Math.floor((L.time || 0) / 30)]);
      if (key !== lastKey) { lastKey = key; render(); }
    }, function () { L = { status: 'off' }; render(); });
  }
  var plansP = H.inApp ? H.json('api/strategy') : Promise.reject();
  plansP.then(function (st) {
    plans = (st && st.plans) || [];
    return H.json('api/strategy-live').catch(function () { return {}; }).then(function (o) {
      opt.plan = o && plans.some(function (p) { return p.id === o.plan; }) ? o.plan : '';                // only a plan you picked (hub Race Control or here)
      opt.pace = o && o.pace === 'plan' ? 'plan' : 'live'; opt.natural = o && o.natural > 0 ? o.natural : null; opt.accepted = o && o.accepted ? o.accepted : null;
      render(); poll(); setInterval(function () { if (!document.hidden) poll(); }, 3000);
    });
  }, function () { render(); });
})(typeof window !== 'undefined' ? window : globalThis);
