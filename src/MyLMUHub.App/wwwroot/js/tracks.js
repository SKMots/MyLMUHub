// Tracks page (Analyse; owner 2026-12-22: direction B, docs/DESIGN.md section 7). Replaces Race Pace + Improve once the owner has tested it.
// Left: your level in one class and its tracks (one row per track, every layout its own), most to gain first. Right: the chosen track (#t=key&k=class, one car: &c=car;
// without it the one you drove last): your level there, a bar per session (opens it on Sessions), your cars, the turns that cost the most. #level: level + progress.
// The online leaderboard: a short list on the track, &board=1 = everyone (board.js); Compare opens lap.js here: &board=1&lap=<yours>&b=<theirs>.
// Level = races only, all time, current game version, the mean over the tracks (potential-math.js classTracks / levelOver).
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, M = P.paceMath, R = P.paceRef, U = P.potentialMath, TM = P.trackMap, H = P.hub, esc = H.esc;
  function $(id) { return document.getElementById(id); }
  var data = null, ref = null, segs = [], laps = [], cls = '', find = '', slow = 0.05, period = 0, old = true, all = null, shown = null, cur = null, token = 0, again = null, moreOpen = false;
  try { cls = localStorage.getItem('pw-pace-class') || ''; } catch (e) {}
  H.header('tracks');

  function clsOf(c) { return R.className(c) || String(c || ''); }
  function clsName(c) { return R.CLASS_LABEL[c] || c; }
  function col(k) { return 'color:var(--cat' + k.index + ')'; }
  function many(n, w) { return F.count(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function link(t, car) { return '#t=' + encodeURIComponent(t.key) + '&k=' + encodeURIComponent(cls) + (car ? '&c=' + encodeURIComponent(car) : ''); }
  function sesLink(s) { return 'sessions.html#s=' + encodeURIComponent(s.file + '|' + s.car); }
  function hash() { return new URLSearchParams(location.hash.slice(1)); }
  function setClass(c) { cls = c; try { localStorage.setItem('pw-pace-class', c); } catch (e) {} }

  // ---------- left ----------
  $('find').oninput = function () { find = this.value.trim().toLowerCase(); list(); };
  $('selCls').onchange = function () { setClass(this.value); if (location.hash && location.hash !== '#level') location.hash = ''; else route(true); };
  $('filt').onclick = function () { var b = $('filtBox'); b.hidden = !b.hidden; this.setAttribute('aria-expanded', String(!b.hidden)); };
  $('selPeriod').onchange = function () { period = Number(this.value); filtered(); };
  $('selSlow').onchange = function () { slow = Number(this.value); filtered(); };
  $('chkOld').onchange = function () { old = this.checked; filtered(); };
  function filtered() { var n = (period ? 1 : 0) + (slow !== 0.05 ? 1 : 0) + (old ? 0 : 1); $('filt').textContent = 'Filter' + (n ? ' (' + n + ')' : ''); route(); }

  function classes() {
    var laps = {}; data.sessions.forEach(function (s) { var c = clsOf(s['class']); if (c) laps[c] = (laps[c] || 0) + (s.old ? 0 : s.laps.length); });
    var l = Object.keys(laps).sort(function (a, b) { return laps[b] - laps[a]; });
    if (l.indexOf(cls) < 0) cls = l[0] || '';                                            // default: the class you drove most
    $('selCls').innerHTML = l.map(function (c) { return '<option value="' + esc(c) + '"' + (c === cls ? ' selected' : '') + '>' + esc(clsName(c)) + '</option>'; }).join('');
  }
  function row(t) {
    var k = R.category(t.pace), b = t.c.dry.best || t.c.wet.best, on = t === cur;
    return '<a class="side-row' + (on ? ' on' : '') + (t.old ? ' old' : '') + '"' + (on ? ' aria-current="true"' : '') + ' href="' + esc(link(t)) + '"><span><b>' + esc(t.name) + '</b><small>' + many(t.sessions.length, 'session') + ', last ' + esc(F.day(t.last)) + '</small></span><span>' +
      (k ? '<b style="' + col(k) + '">' + k.name + '</b><small>' + F.pctOver(t.pace) + '</small>' : b ? F.lap(b) : '<span class="muted">no time</span>') + '</span></a>';
  }
  function list() {
    if (!shown) return;
    var hit = function (t) { return !find || (t.name + ' ' + t.course + ' ' + t.cars.join(' ')).toLowerCase().indexOf(find) >= 0; };
    var part = function (title, l) { l = l.filter(hit); n += l.length; return l.length ? '<div class="side-day">' + title + '</div>' + l.map(row).join('') : ''; }, n = 0;
    var h = part('Most to gain first', shown.now.filter(function (t) { return t.pace; })) + part('No race pace yet, last driven first', shown.now.filter(function (t) { return !t.pace; })) + (old ? part('Older game version, does not count', shown.old) : '');
    $('list').innerHTML = h || '<div class="empty">' + (find ? 'No tracks match.' : period ? 'Nothing driven in this period.' : 'No tracks yet.') + '</div>';
    $('count').textContent = many(n, 'track') + (find ? ' found' : ', ' + shown.now.length + ' on the current game version');
    var v = U.levelOver(all.now), k = R.category(v.pace), q = R.category(v.hot), el = $('lvl'), on = cur === 'level';
    el.hidden = !k && !q; el.className = 'side-lvl' + (on ? ' on' : ''); if (on) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
    el.innerHTML = 'Your ' + esc(clsName(cls)) + ' level<br>' + (k ? '<b style="' + col(k) + '">' + k.name + '</b>' + F.pctOver(v.pace) + ' from the fastest' : 'After 5 clean laps in a dry race') +
      (q ? '<br>Qualifying <span style="' + col(q) + '">' + q.name + '</span> ' + F.pctOver(v.hot) : '');
  }
  function showRow() {                                                                  // scroll the list (not the page) to the chosen row
    var box = $('list'), r = box.querySelector('.on'); if (!r) return;
    if (r.offsetTop < box.scrollTop || r.offsetTop + r.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = r.offsetTop - box.clientHeight / 3;
  }

  // ---------- which one ----------
  function route(fresh) {
    if (!data || !ref) return;
    var h = hash(), k = h.get('k'), t = h.get('t');
    if (k && k !== cls && data.sessions.some(function (s) { return clsOf(s['class']) === k; })) setClass(k);
    U.markOld(data.sessions, ref); classes();
    var mine = data.sessions.filter(function (s) { return clsOf(s['class']) === cls; }), from = period ? Date.now() / 1000 - period * 86400 : 0;
    all = U.classTracks(mine, ref, slow);                                               // your level: always all time
    shown = period ? U.classTracks(mine.filter(function (s) { return s.time >= from; }), ref, slow) : all;
    var l = shown.now.concat(old ? shown.old : []), last = l.reduce(function (m, x) { return !m || x.last > m.last ? x : m; }, null);
    cur = location.hash === '#level' ? 'level' : l.filter(function (x) { return x.key === t; })[0] || last;
    var lapId = cur && cur !== 'level' && h.get('board') && h.get('lap'), was = $('detail').classList.contains('lp');
    list(); if (fresh) { showRow(); if (!(was && lapId)) root.scrollTo(0, 0); }           // another turn of the same lap: the page stays where you scrolled
    again = null; token++; $('detail').classList.toggle('lp', !!lapId);
    if (lapId) { lapView(cur, h, lapId); return; }
    P.lapPage.hide();
    if (cur && cur !== 'level' && h.get('board')) { P.board.everyone($('detail'), cur, cls, h, function (o) { return boardLink(cur, o); }, link(cur)); return; }
    if (cur === 'level') level(); else if (cur) track(cur, h.get('c')); else nothing();
  }
  root.addEventListener('hashchange', function () { route(true); });
  var rt; root.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (again) again(); }, 150); });

  // the leaderboard's address: o = { bc: class, bv: version, bcar: car as the board writes them; lap, live, car, b, t: the lap viewer on top of it }
  function boardLink(t, o) { return link(t) + '&board=1' + Object.keys(o).map(function (k) { return o[k] || o[k] === 0 ? '&' + k + '=' + encodeURIComponent(o[k]) : ''; }).join(''); }
  function lapView(t, h, id) {
    var keep = { bc: h.get('bc'), bv: h.get('bv'), bcar: h.get('bcar') }, live = h.get('live') || '', car = h.get('car') || '';
    P.lapPage.show($('detail'), { board: true, track: live, cls: keep.bc || '', r: { track: P.board.folder(live, car), start: -1 }, s: { car: car }, name: t.name, sessions: data.sessions, a: id, b: h.get('b') || '', t: h.get('x') || '',
      link: function (o) { return boardLink(t, o.lap ? Object.assign({}, keep, { lap: o.lap, live: live, car: car, b: o.b, x: o.t }) : keep); } });
  }

  // ---------- right: one track ----------
  function fact(k, v, tip) { return '<div class="fact"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + esc(k) + '<b>' + v + '</b></div>'; }
  function quali(r) { var q = R.category(r); return q ? fact('Qualifying pace', '<span style="' + col(q) + '">' + q.name + '</span> <small>' + F.pctOver(r) + '</small>', 'Your best dry lap against the qualifying lap of the fastest drivers') : ''; }
  function nothing() {
    $('detail').innerHTML = data.sessions.length ? '<h2 class="view-t"><b>Nothing driven in this period</b></h2><p>Choose a longer period under Filter.</p>'
      : '<h2 class="view-t"><b>' + (data.error ? 'Your sessions could not be read' : 'No tracks yet') + '</b></h2><p>' + esc(data.error || 'Drive a session, or tick the driver names you race under.') + '</p><div class="view-do"><a class="btn lime" href="settings.html">Set your driver names</a></div>';
  }
  function track(t, car) {
    if (t.cars.indexOf(car) < 0) car = null;
    var l = car ? t.sessions.filter(function (s) { return s.car === car; }) : t.sessions, x = car ? U.paceOf(l, t.ref, slow, t.old) : t, d = x.c.dry, w = x.c.wet, k = R.category(x.pace), last = l[l.length - 1], mine = token, best = d.best || w.best;
    var why = t.old ? 'Driven on an older game version, so it does not count for your level.' : !t.ref ? 'This track is not in the lap time sheet, so there is no level here.' : 'Your level here appears after 5 laps that count in a dry race.';
    $('detail').innerHTML = '<h2 class="view-t"><b>' + esc(t.name) + '</b> in ' + (car ? 'the ' + esc(car) : esc(clsName(cls))) + ', ' + many(l.length, 'session') + ', last on ' + esc(F.day(last.time)) + (car ? ' <a href="' + esc(link(t)) + '">Show all cars</a>' : '') + '</h2><div class="view-hero">' +
      (k ? '<div class="big" style="' + col(k) + '">' + k.name + '</div>' + fact('Behind the fastest', (d.pace - t.ref.race[0]).toFixed(2) + ' s a lap', 'Your race pace against theirs') + fact('Your race pace', F.lap(d.pace), 'The average of your ' + d.clean + ' race laps that count') + fact('Your best lap', F.lap(d.best))
         : '<div class="big" title="Your best lap">' + (best ? F.lap(best) : 'No time') + '</div>' + (d.clean >= 5 ? fact('Your race pace', F.lap(d.pace)) : '')) + quali(x.hot) + '<div class="fact" id="place" hidden></div><a class="btn lime view-go" href="' + esc(sesLink(last)) + '">Open my last session here</a></div>' +
      (k ? '' : '<p style="margin-top:16px">' + (d.best ? 'Your best lap. ' : w.best ? 'Your best lap, in the wet. ' : '') + why + '</p>') +
      '<div class="view-cars"><div id="bars"></div>' + (P.board.on() ? '<div id="short"><h3>Leaderboard</h3><p>Loading...</p></div></div><div id="turns"></div><div class="view-low">' + cars(t, car) + '</div>'
        : '<div>' + cars(t, car) + (P.board.offline() ? '<div class="view-do"><button type="button" class="btn" data-online>Go online to see your place</button></div>' : '') + '</div></div><div id="turns"></div>') + more(t);
    again = function () { bars(l, t); }; again();
    if (P.board.on()) P.board.short($('short'), $('place'), t, cls, car, function (o) { return boardLink(t, o); }, function () { return mine === token; });
    turns(t, car, mine);
  }

  // seconds a lap behind the fastest per session (5+ laps that count), the last ones that fit
  function bars(l, t) {
    var el = $('bars'), w = el.clientWidth || 800, p = t.ref && !t.old ? l.map(function (s) { var d = M.session(s, slow).dry; return d.clean >= 5 ? { s: s, v: d.pace - t.ref.race[0] } : null; }).filter(Boolean) : [];
    if (!p.length) { el.innerHTML = '<h3>No pace per session</h3><p>' + (t.old ? 'The fastest times are for a newer game version, so your laps cannot be compared.' : !t.ref ? 'There are no fastest times for this track to compare with.' : 'A session shows here once it has 5 dry laps that count.') + '</p>'; return; }
    var r = p.filter(function (q) { return q.s.type === 'Race'; }), n = r.length, dif = n >= 4 ? (r[n - 1].v + r[n - 2].v - r[0].v - r[1].v) / 2 : null;   // over ALL races here, not only the bars that fit
    p = p.slice(-Math.min(16, Math.max(3, Math.floor(w / 54))));
    var step = Math.min(110, w / p.length), top = Math.max.apply(null, p.map(function (q) { return q.v; }).concat(0.1));
    el.innerHTML = '<h3>' + (dif === null ? 'Your pace per session' : Math.abs(dif) < 0.1 ? 'Your race pace here is steady' : 'Your last 2 races were ' + Math.abs(dif).toFixed(1) + ' s a lap ' + (dif < 0 ? 'faster' : 'slower') + ' than the first 2') + '<small>seconds a lap behind the fastest, shorter is faster</small></h3>' +
      '<svg class="lapbars" preserveAspectRatio="xMinYMin" height="210" viewBox="0 0 ' + w + ' 210">' + p.map(function (q, i) {
        var h = Math.max(4, q.v / top * 150), x = i * step, mid = (x + (step - 10) / 2).toFixed(1), day = F.day(q.s.time), v = (q.v < 0 ? '−' : '+') + Math.abs(q.v).toFixed(1);
        return '<a href="' + esc(sesLink(q.s)) + '" aria-label="' + esc('Open ' + q.s.type + ' on ' + day + ', ' + v + ' s') + '"><rect x="' + x.toFixed(1) + '" y="' + (182 - h).toFixed(1) + '" width="' + (step - 10).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="5" style="fill:var(--' + (q.s.type === 'Race' ? 'yellow' : q.s.type === 'Qualify' ? 'purple' : 'faint') + ')"/>' +
          '<text class="v" x="' + mid + '" y="' + (174 - h).toFixed(1) + '">' + v + '</text><text x="' + mid + '" y="202">' + esc(day.split(',')[0]) + '</text><title>' + esc(q.s.type + ' on ' + day + ', ' + q.s.car + '\nClick to open it') + '</title></a>';
      }).join('') + '</svg><p class="view-key"><b style="color:var(--yellow)">Race</b> (these make your level), <b style="color:var(--purple)">qualifying</b>, <b>practice</b>. Click a bar to open that session.</p>';
  }

  function byCar(t) { return t.cars.map(function (c) { var l = t.sessions.filter(function (s) { return s.car === c; }); return { car: c, x: U.paceOf(l, t.ref, slow, t.old), n: l.reduce(function (a, s) { return a + s.laps.length; }, 0) }; }).sort(function (a, b) { return b.n - a.n; }); }
  function cars(t, car) {
    return '<h3>Your cars here</h3><table class="view-tbl"><thead><tr><th>Car</th><th>Best lap</th><th>Race pace</th><th>Laps</th></tr></thead><tbody>' + byCar(t).map(function (c) {
      var d = c.x.c.dry, b = d.best || c.x.c.wet.best, on = c.car === car;
      return '<tr data-href="' + esc(link(t, on ? '' : c.car)) + '"' + (on ? ' class="on"' : '') + '><td><a href="' + esc(link(t, on ? '' : c.car)) + '"' + (on ? ' aria-current="true"' : '') + ' title="' + (on ? 'Show all cars' : 'Show only this car') + '">' + esc(c.car) + '</a></td><td>' + (b ? F.lap(b) + (d.best ? '' : ' <small>wet</small>') : '<small>no time</small>') + '</td><td>' + (d.clean >= 5 ? F.lap(d.pace) : '<small>no race</small>') + '</td><td>' + F.count(c.n) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  $('detail').addEventListener('click', function (e) { var r = e.target.closest('tr[data-href]'); if (r && !e.target.closest('a')) location.hash = r.getAttribute('data-href').slice(1); });

  // folded: what Race Pace showed per car, and the sheet's times
  function more(t) {
    var h = '<details id="more"' + (moreOpen ? ' open' : '') + '><summary>More numbers per car</summary><table class="tbl"><thead><tr><th>Car</th><th class="num">Best lap</th><th class="num">Best sectors together</th><th class="num">Laps differ by</th><th class="num">Best in the wet</th><th class="num">Pace in the wet</th></tr></thead><tbody>' + byCar(t).map(function (c) {
      var d = c.x.c.dry, w = c.x.c.wet;
      return '<tr><td>' + esc(c.car) + '</td><td class="num">' + F.lap(d.best) + '</td><td class="num">' + F.lap(d.optimal) + '</td><td class="num">' + F.spread(d.sd) + '</td><td class="num">' + F.lap(w.best) + '</td><td class="num">' + F.lap(w.pace) + '</td></tr>';
    }).join('') + '</tbody></table>';
    if (t.ref) h += '<p style="margin-top:24px">Race pace of the lap time sheet' + (t.ref.patch ? ', game version ' + t.ref.patch.toFixed(1) + ' and later' : '') + (t.ref.hot ? '. Fastest qualifying lap ' + F.lap(t.ref.hot) : '') + '.</p><table class="tbl"><thead><tr>' + t.ref.race.map(function (v, i) { return '<th class="num">' + (100 + i) + ' %</th>'; }).join('') +
      '</tr></thead><tbody><tr>' + t.ref.race.map(function (v) { return '<td class="num">' + F.lap(v) + '</td>'; }).join('') + '</tr></tbody></table>';
    return h + '</details>';
  }
  $('detail').addEventListener('toggle', function (e) { if (e.target.id === 'more') moreOpen = e.target.open; }, true);

  // the turns that cost the most, in the car with turn times you drove here last. The live track name has no layout (shortcut: Spa and Spa ELMS share them)
  function turns(t, car, my) {
    var base = R.trackName(t.course, t.layout) || t.course;
    var g = segs.filter(function (s) { return (R.trackName(s.track, '') || s.track) === base && clsOf(s.cls) === cls && (car ? s.car === car : t.cars.indexOf(s.car) >= 0); }).sort(function (a, b) { return b.updated - a.updated; });
    Promise.all([U.ready].concat(g.map(function (s) { return H.json('api/segments?key=' + encodeURIComponent(s.key)); }))).then(function (x) {
      if (my !== token) return;
      var q = null, z = null; x.slice(1).some(function (r) { var y = M.wetOnly(r, data.sessions) ? null : U.zones(r, 5); if (y && y.zones.length) { q = r; z = y; } return !!q; });
      if (!z) return none();
      var n = TM.name(z.zones[0]);
      var s = t.sessions.filter(function (s) { return s.car === q.car && M.recordingOf(s, data.sessions, laps); }).sort(function (a, b) { return b.time - a.time; })[0];
      $('turns').innerHTML = '<div class="view-two"><div><h3>' + esc(n.split(' · ')[0]) + (/^Turns/.test(n) ? ' cost' : ' costs') + ' you the most</h3><p>Time lost per lap against your own best, in the ' + esc(q.car) + '.</p>' +
        TM.lose(z.zones, s && function (label) { return sesLink(s) + '&lap=best&t=' + encodeURIComponent(label); }, s && F.day(s.time)) + '</div>' +
        '<div class="map">' + TM.draw(q, TM.vals(q, z, U.segments(q), 'loss'), { zones: z.zones, W: 820, H: 460, title: function (i) { return 'Segment ' + (i + 1); } }) + '</div></div>';
    }).catch(function () { if (my === token) none(); });
    function none() {
      $('turns').innerHTML = '<div class="view-two"><div><h3>No turn by turn yet</h3><p>That needs a few dry laps here in ' + (car ? 'this car' : 'this class') + ', driven with the app open.</p></div><div class="map" id="plain"></div></div>';
      H.json('api/tracks?name=' + encodeURIComponent(t.course)).then(function (o) { if (my === token) $('plain').innerHTML = TM.outline(o && o.paths, { W: 820, H: 460 }); }, function () {});
    }
  }

  // ---------- right: your level ----------
  function level() {
    var v = U.levelOver(all.now), k = R.category(v.pace), p = U.raceLine(all.now, slow);
    var range = function (i) { var lo = i ? ((R.BANDS[i - 1][1] - 1) * 100).toFixed(1) : 0, up = ((R.BANDS[i][1] - 1) * 100).toFixed(1); return !i ? 'up to ' + up + ' %' : R.BANDS[i][1] === Infinity ? 'over ' + lo + ' %' : lo + ' to ' + up + ' %'; };
    $('detail').innerHTML = '<h2 class="view-t"><b>Your ' + esc(clsName(cls)) + ' level</b>, all your races on the current game version</h2><div class="view-hero"><div class="big"' + (k ? ' style="' + col(k) + '">' + k.name : '>No level yet') + '</div>' + (k ? fact('Behind the fastest', F.pctOver(v.pace), 'The average over your tracks') : '') + quali(v.hot) + (k ? fact('Based on', many(v.paceN, 'track'), 'Tracks with 5 or more race laps that count') : '') + '</div>' +
      (k ? '' : '<p style="margin-top:16px">It appears after 5 laps that count in a dry race, on a track of the lap time sheet.</p>') +
      '<h3>From the fastest to the slowest</h3><div class="view-bands">' + R.BANDS.map(function (b, i) { return '<div style="--c:var(--cat' + i + ')"' + (k && k.index === i ? ' class="on"' : '') + '><b>' + esc(b[0]) + '</b>' + range(i) + '</div>'; }).join('') + '</div><h3 id="lineT"></h3><div id="line"></div>';
    if (p.length < 2) { $('lineT').textContent = 'Your progress shows here after a few races'; return; }
    var a = p[0], b = p[p.length - 1], d = a[1] - b[1];
    $('lineT').innerHTML = (Math.abs(d) < 0.1 ? 'Your race pace is steady' : 'Your race pace is ' + Math.abs(d).toFixed(1) + ' % ' + (d > 0 ? 'closer to' : 'further from') + ' the fastest than on ' + esc(F.day(a[0]))) + '<small>average of your last 5 races, lower is faster</small>';
    again = function () {
      H.chart($('line'), { h: 280, x0: a[0], x1: b[0], y0: Math.min(0, Math.floor(Math.min.apply(null, p.map(function (q) { return q[1]; })))), y1: Math.ceil(Math.max.apply(null, p.map(function (q) { return q[1]; })) + 0.5), fmtY: function (y) { return (y < 0 ? '−' : '+') + Math.abs(y).toFixed(1) + '%'; },
        ticksX: [0.05, 0.95].map(function (f) { var x = a[0] + (b[0] - a[0]) * f; return [x, F.day(f < 0.5 ? a[0] : b[0])]; }), lines: [{ pts: p, color: 'var(--text)' }], marks: [{ x: b[0], y: b[1], r: 6, color: 'var(--text)', tip: '<b>Now</b>: ' + b[1].toFixed(1) + ' % behind the fastest' }] });
    }; again();
  }

  // ---------- data ----------
  function load() {
    H.loadPace(function (i) { $('count').textContent = 'Reading result files: ' + i.done + ' / ' + i.total; }, function (i) {
      data = i; H.setWho(i.names && i.names[0]); route(true); segLoad();
      if (!watching) { watching = true; H.watchPace(i.gen, function (n) { data = n; route(); segLoad(); }); }                       // new laps / files: the turn times too
    });
  }
  function segLoad() {
    if (H.inApp) Promise.all([H.json('api/segments'), H.json('api/laps?list=1').catch(function () { return []; })]).then(function (x) { segs = x[0].list || []; laps = Array.isArray(x[1]) ? x[1] : []; route(); }, function () {});
  }
  var watching = false;
  (H.inApp ? H.json('api/reference').then(function (r) { return r.csv; }) : Promise.resolve('')).catch(function () { return ''; }).then(function (csv) { ref = R.parse(csv); route(true); });
  P.board.change = function () { route(); };                                              // logged in or out
  document.addEventListener('pw-names', function () { setTimeout(load, 300); });
  load();
})(window);
