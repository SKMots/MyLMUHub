// The online leaderboard on Tracks (owner 2026-12-22, docs/DESIGN.md section 7). short: the fastest, the drivers around you and your place; everyone: the whole list with
// class / car / game version, what it takes, Report. Compare puts YOUR LEADERBOARD LAP (the row with me) next to the chosen driver's in the lap viewer (lap.js on this page):
// your own recording when it is on this PC, else downloaded like theirs. The server knows a track by the game's own name (op boardTracks).
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {}, R = P.paceRef || (typeof require !== 'undefined' ? require('./pace-ref.js') : null);

  // ---------- numbers (tested in tests/js/board.test.js) ----------
  // the server's name of this track: the same name, else the same track + layout. shortcut: layouts the game gives one name (Spa, Spa ELMS) share one board; needs the layout in the lap files
  function liveName(tracks, course, layout) {
    var want = R.trackName(course, layout), l = tracks.map(function (x) { return x.track; });
    return l.filter(function (n) { return n === course; })[0] || (want && l.filter(function (n) { return R.trackName(n, '') === want; })[0]) || null;
  }
  // where you are: i = your row (-1 = none), n = drivers, exact = false when the server cut the list and only added your row at the end
  function place(r) {
    var i = r.rows.map(function (x) { return !!x.me; }).indexOf(true), g = (r.car ? r.cars : r.classes).filter(function (x) { return x.name === (r.car || r.cls); })[0], n = Math.max(r.rows.length, g ? g.drivers : 0);
    var exact = i >= 0 && (i < r.rows.length - 1 || r.rows.length >= n);
    return { i: i, n: n, exact: exact, text: i < 0 ? '' : exact ? String(i + 1) : 'over ' + i };
  }
  // the rows of the short list: the fastest + two above you, you, one below; near the top (or without you) the first five
  function near(n, i) {
    var s = Math.min(i - 2, n - 4), o = []; if (i < 0 || s < 2) { for (var k = 0; k < Math.min(5, n); k++) o.push(k); return o; }
    return [0, s, s + 1, s + 2, s + 3];
  }
  // the places above you worth aiming for: [name, row]
  function goals(p) {
    if (p.i < 1) return [];
    var seen = {}; return [p.exact ? ['One place up', p.i - 1] : null, p.i > 9 ? ['The top 10', 9] : ['The top 3', 2], ['The fastest', 0]].filter(function (g) { if (!g || g[1] >= p.i || seen[g[1]]) return false; return (seen[g[1]] = true); });
  }
  function folder(track, car) { return (track + '__' + car).replace(/[^\p{L}\p{Nd}_]/gu, '-'); }   // LapRecorder.Safe
  // your leaderboard lap among your recorded laps of that track + car (heads of api/laps)
  function own(heads, time) { return (heads || []).filter(function (h) { return h.valid && Math.abs(h.time - time) < 0.002; })[0] || null; }

  P.board = { liveName: liveName, place: place, near: near, goals: goals, folder: folder, own: own };
  if (typeof module !== 'undefined') module.exports = P.board;
  if (!P.hub) return;

  // ---------- the server ----------
  var F = P.format, H = P.hub, esc = H.esc, state = null, kept = {}, now = null, rep = false, KEEP = 5 * 60000;
  var REASONS = ['impossible time', 'wrong car or class', 'rude name', 'other'];
  function $(id) { return document.getElementById(id); }
  function on() { if (state !== null) return state; try { return !!localStorage.getItem('pw-online'); } catch (e) { return false; } }   // until the app has said so: as it was last time
  document.addEventListener('pw-online', function (e) { var was = state, v = !!(e.detail && e.detail.online), had = on(); state = v; if (was === null ? !v || !had : was !== v) { kept = {}; if (P.board.change) P.board.change(); } });
  function ask(op, body) {                                                              // the page asks again at every new lap: the same answer for 5 minutes
    var k = op + JSON.stringify(body || {}), x = kept[k]; if (x && Date.now() - x.at < KEEP) return x.p;
    var p = H.online(op, body); kept[k] = { at: Date.now(), p: p }; p.catch(function () { delete kept[k]; }); return p;
  }
  // sel: { bc, bv, bcar } as the server writes them; without bc: this page's class. -> { live, r } (r.rows empty = nobody in this class yet), live null = no laps on this track
  function get(t, cls, sel) {
    return ask('boardTracks').then(function (l) {
      var live = liveName(Array.isArray(l) ? l : [], t.course, t.layout); if (!live) return { live: null };
      var body = function (c) { return { track: live, cls: c, ver: Number(sel.bv) || 0, car: sel.bcar || '' }; }, first = sel.bc || String(t.sessions[t.sessions.length - 1]['class'] || '');
      return ask('board', body(first)).then(function (r) {
        if (sel.bc || R.className(r.cls) === cls || r.cls === cls) return r;
        var m = (r.classes || []).filter(function (x) { return R.className(x.name) === cls; })[0];
        return m ? ask('board', body(m.name)) : Object.assign({}, r, { cls: '', cars: [], rows: [] });
      }).then(function (r) {
        var car = (r.cars || []).some(function (x) { return x.name === sel.bcar; }) ? sel.bcar : '';   // nobody in that car: the server shows them all
        return { live: live, raw: r, r: Object.assign({}, r, { rows: r.rows || [], cars: r.cars || [], classes: r.classes || [], vers: r.vers || [], car: car }) };
      });
    });
  }

  // ---------- both lists ----------
  function clsName(c) { return R.classLabel(c); }
  function pick(r) { return { bc: r.cls, bv: r.ver, bcar: r.car }; }
  function cmp(x, cls) { return '<button type="button" class="' + (cls || 'btn') + '" data-cmp="' + x.id + '" aria-label="' + esc('Compare your lap with ' + x.name) + '">Compare</button>'; }
  function table(r, idx, p) {
    var me = r.rows[p.i], last = -1;
    return '<table class="view-tbl lb-tbl"><thead><tr><th></th><th>Driver</th><th>Best lap</th><th>' + (me ? 'To you' : 'Behind') + '</th><th></th></tr></thead><tbody>' + idx.map(function (i) {
      var x = r.rows[i], gap = i > last + 1 ? '<tr class="gap"><td colspan="5">&middot;&middot;&middot;</td></tr>' : ''; last = i;
      return gap + '<tr' + (x === me ? ' class="on" aria-current="true"' : '') + '><td>' + (x === me ? p.text : i + 1) + '</td><td><b>' + esc(x === me ? 'You' : x.name) + '</b><small>' + esc(x.car) + '</small></td><td>' + F.lap(x.time) + '</td><td>' + (x === me || (!me && !i) ? '' : F.plusSec(x.time - (me || r.rows[0]).time)) + '</td><td>' + (me && x !== me ? cmp(x) : '') + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  var NOLAP = 'You have no lap on this leaderboard yet, so there is nothing to compare. Your fastest dry lap goes up by itself while you are online.';
  function failed(e) { return 'Could not reach the online leaderboard (' + esc(e.message || e) + ').'; }

  // on the track page: el = the list, fact = your place among the numbers at the top
  function short(el, fact, t, cls, car, link, still) {
    get(t, cls, { bcar: car || '' }).then(function (x) {
      if (!still()) return; var r = x.r, p = r && place(r);
      if (!r || !r.rows.length) { el.innerHTML = '<h3>Leaderboard</h3><p>No online laps ' + (r ? 'in ' + esc(clsName(cls)) + ' ' : '') + 'on this track yet.</p>' + (r ? '<div class="view-do"><a href="' + esc(link({})) + '">Show the other classes</a></div>' : ''); return; }
      now = { r: r, live: x.live, link: link };
      el.innerHTML = '<h3>Leaderboard<small>fastest dry laps in ' + (r.car ? 'the ' + esc(r.car) : esc(clsName(r.cls))) + '</small></h3>' + table(r, near(r.rows.length, p.i), p) + (p.i < 0 ? '<p class="view-key">' + NOLAP + '</p>' : '') + '<div class="view-do"><a href="' + esc(link(pick(r))) + '">Show everyone</a></div>';
      if (p.i >= 0) { fact.innerHTML = 'Your place online<b>' + p.text + ' <small>of ' + p.n + '</small></b>'; fact.hidden = false; }
    }).catch(function (e) { if (still()) el.innerHTML = '<h3>Leaderboard</h3><p>' + failed(e) + '</p>'; });
  }

  // everyone, on the whole right side
  var ticket = 0, drawn = '';
  function everyone(el, t, cls, h, link, back) {
    var my = ++ticket, at = location.hash, top = '<h2 class="view-t"><a class="lp-back" href="' + esc(back) + '">&larr; Track</a><b>' + esc(t.name) + '</b> leaderboard, fastest dry laps</h2>';
    if (!on()) { el.innerHTML = top + '<p>Log in with Discord to see it.</p>' + (P.board.offline() ? '<div class="view-do"><button type="button" class="btn lime" data-online>Go online</button></div>' : ''); return; }
    if (!$('lbAll') || drawn !== at) { rep = false; el.innerHTML = top + '<p>Loading...</p>'; }
    get(t, cls, { bc: h.get('bc'), bv: h.get('bv'), bcar: h.get('bcar') }).then(function (x) {
      if (my !== ticket || location.hash !== at) return;
      if (!x.live) { el.innerHTML = top + '<p>No online laps on this track yet. Your fastest dry lap goes up by itself while you are online.</p>'; return; }
      var r = x.r, had = $('lbAll'); if (had && drawn === at && now.raw === x.raw) return;                 // nothing new
      now = { r: r, raw: x.raw, live: x.live, link: link, el: el, top: top }; drawn = at; draw(had ? had.scrollTop : -1);
    }).catch(function (e) { if (my === ticket && location.hash === at) el.innerHTML = top + '<p>' + failed(e) + '</p>'; });
  }
  function select(id, label, list, v) { return '<select class="sel" data-pick="' + id + '" aria-label="' + label + '">' + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; }
  function draw(scroll) {
    var r = now.r, p = place(r), me = r.rows[p.i], up = me && p.exact && r.rows[p.i ? p.i - 1 : 1], g = goals(p);
    now.el.innerHTML = now.top + '<div class="view-hero"><div class="big">' + (me ? (p.exact ? p.text : '<small>over</small> ' + p.i) + '<small> of ' + p.n + '</small>' : 'No lap yet') + '</div>' +
      (me ? '<div class="fact">Your lap<b>' + F.lap(me.time) + '</b></div><div class="fact">Behind the fastest<b>' + (me.time - r.rows[0].time).toFixed(3) + ' s</b></div>' : '') +
      (up ? '<button type="button" class="btn lime view-go" data-cmp="' + up.id + '">Compare with place ' + (p.i ? p.i : 2) + '</button>' : '') + '</div>' + (me ? '' : '<p style="margin-top:16px">' + NOLAP + '</p>') +
      '<div class="lb-two"><div><div class="lb-pick">' + select('bc', 'Class', (r.cls ? [] : [['', 'Pick a class']]).concat(r.classes.map(function (c) { return [c.name, clsName(c.name) + ' (' + c.drivers + ')']; })), r.cls) +
      (r.cls ? select('bcar', 'Car', [['', 'All cars']].concat(r.cars.map(function (c) { return [c.name, c.name + ' (' + c.drivers + ')']; })), r.car) : '') + select('bv', 'Game version', r.vers.map(function (v) { return [v, 'Game ' + v]; }), r.ver) + '</div>' +
      '<div class="lb-all" id="lbAll" tabindex="0" role="region" aria-label="Leaderboard">' + (r.rows.length ? table(r, r.rows.map(function (_, i) { return i; }), p) : '<p>No online laps in this class yet.</p>') + '</div></div>' +
      '<div>' + (g.length ? '<h3>What it takes</h3>' + g.map(function (q) { var x = r.rows[q[1]]; return '<div class="lb-goal"><span>' + q[0] + '<small>' + esc(x.name + ', ' + x.car) + '</small></span><b>' + (me.time - x.time).toFixed(3) + ' s</b>' + cmp(x) + '</div>'; }).join('') : p.i === 0 ? '<h3>You are the fastest</h3>' : '') +
      (me ? '<p class="lb-note">Compare puts your leaderboard lap next to theirs: speed, throttle, brake and line, turn by turn.</p>' : '') + '<div id="lbRep"></div></div></div>';
    report(); var box = $('lbAll'), row = box.querySelector('.on'); box.scrollTop = scroll >= 0 ? scroll : row ? row.offsetTop - box.clientHeight / 2 : 0;
  }
  // a lap that cannot be right: who and why
  function report() {
    var l = now.r.rows.filter(function (x) { return !x.me; }), el = $('lbRep'); if (!l.length) return;
    el.innerHTML = rep ? '<h3>Report a lap</h3><div class="lb-pick">' + select('who', 'Whose lap', l.map(function (x) { return [x.id, x.name + ', ' + F.lap(x.time)]; }), '') + select('why', 'What is wrong', REASONS.map(function (x) { return [x, x.charAt(0).toUpperCase() + x.slice(1)]; }), '') +
      '</div><button type="button" class="btn" data-rep="send">Send the report</button> <button type="button" class="btn" data-rep="no">Cancel</button>' : '<button type="button" class="btn" data-rep="open">Report a lap that cannot be right</button>';
  }
  function sendReport(b) {
    var v = function (k) { return document.querySelector('#lbRep [data-pick="' + k + '"]').value; }; b.disabled = true;
    H.online('report', { id: Number(v('who')), reason: v('why') }).then(function (r) { rep = false; if ($('lbRep')) report(); P.dialog.alert(r && r.result === 'dup' ? 'You reported this lap before.' : 'Thank you. The report is sent and will be looked at.'); },
      function (e) { b.disabled = false; P.dialog.alert('Could not send the report: ' + e.message); });
  }

  // ---------- compare ----------
  function download(x, name, live) {
    return H.online('boardLap', { id: x.id, name: name }).then(function (r) { if (!r || r.error) throw new Error(r && r.error || 'no answer'); if (r.track !== live) throw new Error('it is for another track'); return 'o:' + r.folder + '/' + r.id; });
  }
  function compare(b) {
    var w = now, id = Number(b.getAttribute('data-cmp')), me = w.r.rows.filter(function (x) { return x.me; })[0], x = w.r.rows.filter(function (q) { return q.id === id; })[0], at = location.hash, text = b.textContent; if (!me || !x) return;
    b.disabled = true; b.textContent = 'Opening...';
    Promise.all([H.json('api/laps?folder=' + encodeURIComponent(folder(w.live, me.car))).catch(function () { return []; }).then(function (l) { var h = own(l, me.time); return h ? h.id : download(me, 'You', w.live); }), download(x, x.name, w.live)]).then(function (l) {
      if (location.hash === at) location.hash = w.link(Object.assign(pick(w.r), { lap: l[0], live: w.live, car: me.car, b: l[1] })).slice(1);
    }).catch(function (e) { b.disabled = false; b.textContent = text; P.dialog.alert('Could not open the laps: ' + (e.message || e)); });
  }
  $('detail').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cmp]'), q = e.target.closest('[data-rep]'); if (b) compare(b); if (e.target.closest('[data-online]')) { root.scrollTo(0, 0); H.onlinePop(e); }
    if (!q) return; var k = q.getAttribute('data-rep'); if (k === 'send') sendReport(q); else { rep = k === 'open'; report(); }
  });
  $('detail').addEventListener('change', function (e) {
    var k = e.target.getAttribute('data-pick'), v = e.target.value; if (!/^b/.test(k || '')) return;
    var o = pick(now.r); o[k] = v; if (k === 'bc') o.bcar = ''; location.hash = now.link(o).slice(1);
  });

  Object.assign(P.board, { on: on, offline: function () { return state === false; }, short: short, everyone: everyone });
})(typeof window !== 'undefined' ? window : globalThis);
