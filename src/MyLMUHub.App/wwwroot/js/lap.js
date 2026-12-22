// The lap viewer inside the right side of Sessions (owner 2026-12-22: direction B, step 1c, docs/DESIGN.md section 7). sessions.js calls P.lapPage.show for
// #s=<session>&lap=<lap file | best>[&b=<lap file | none | o:<folder>/<file>>][&t=<turn>]. Lap A (blue-green) against lap B (orange; without &b your fastest recorded
// lap here in the same weather). Five graphs under each other, the map beside them with tabs under it: differences (a turn is open), your laps, the online leaderboard
// (a click compares with that driver). A turn zooms the graphs and the map to it and says what B does differently. Only laps that also count in the game's result file are
// "your fastest": the recorder keeps laps the game gave no time. The old page (lapview.js) stays until the owner has tested this one.
// Also on Tracks, for Compare on the leaderboard (ctx.board, tracks.js): lap A is then your leaderboard lap, recorded here (its file) or downloaded (o:<folder>/<file>), no session.
// The example (ctx.example, sessions.js #example=1): the made-up laps of example.js; nothing is asked from the app, no leaderboard, no sharing.
// Live (ctx.live, sessions.js #live=1): the session you drive now. Lap A = your latest lap unless you picked one; the turn, the tab and lap B stay when a new lap comes.
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, U = P.potentialMath, V = P.lapView, M = P.paceMath, H = P.hub, esc = H.esc;
  function $(id) { return document.getElementById(id); }
  var box = null, c = null, heads = [], others = [], cache = {}, asked = {}, A = null, B = null, a = null, b = null, g = null, recA = null, T = [], G = null, range = null, cur = 0, facts = null, extra = [], road = null, token = 0, shownKey = '', board = null, boardErr = '';

  // ---------- laps ----------
  function other(id) { return others.filter(function (x) { return 'o:' + x.folder + '/' + x.id === id; })[0] || null; }
  function lap(id) {
    if (c.example) return Promise.resolve(P.example.lap(id));
    var o = /^o:([^/]+)\/(.+)$/.exec(id), k = o ? id : c.r.track + '/' + id;
    if (!cache[k]) { cache[k] = H.json(o ? 'api/laps?ofolder=' + encodeURIComponent(o[1]) + '&id=' + encodeURIComponent(o[2]) : 'api/laps?folder=' + encodeURIComponent(c.r.track) + '&id=' + encodeURIComponent(id)).then(V.decode); cache[k].catch(function () { delete cache[k]; }); }
    return cache[k];
  }
  // the game's own lap number, whether it counts, wet: from the result file of the session each recorded lap belongs to
  function mark(l) {
    var by = {};
    l.forEach(function (h) {
      var w = by[h.start]; if (!w) { var o = c.live && h.start === c.r.start ? c.s : M.ownerOf({ start: h.start, track: c.r.track }, c.sessions); w = by[h.start] = { s: o, laps: o ? M.session(o, 0.05).laps : [] }; }
      var q = w.laps.filter(function (x) { return M.recorded(x, [h]); })[0];
      var j = V.judge(h, q, w.s); h.n = q ? q.n : h.lap + 1; h.wet = j.wet; h.ok = j.ok;
    });
    return l;
  }
  function mine() { return heads.filter(function (h) { return h.start === c.r.start; }); }
  function last() { var l = mine(); return l[l.length - 1]; }
  function best(but) { return V.best(heads, but); }
  function pickB() { return c.b === 'none' ? null : (/^o:/.test(c.b) ? other(c.b) : heads.filter(function (h) { return h.id === c.b && h !== a; })[0]) || best(a); }
  function backName() { return c.example ? 'Home' : c.board ? 'Leaderboard' : 'Session'; }
  function idOf(x) { return x.folder ? 'o:' + x.folder + '/' + x.id : x.id; }
  function trk() { return c.track || heads[0].track; }                                    // the game's own track name
  function nameA() { return c.board ? 'Your lap' : 'Lap ' + a.n; }
  function nameB() { return b.folder ? (b.driver || 'the other driver').split(' ')[0] : 'lap ' + b.n; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function link(o) { return c.link(Object.assign({ lap: c.live && !c.a ? '' : idOf(a), b: c.b, t: c.t }, o)); }

  function keyOf() { return [c.r.track, c.r.start, idOf(a), b ? idOf(b) : '', c.t, heads.length, others.length, c.live ? c.driving + '|' + !!c.s.live + '|' + c.s.laps.length : ''].join('|'); }                                                    // the same key: nothing to draw again
  function show(el, ctx) {
    var my = ++token, same = c && !!c.live === !!ctx.live && box === el && c.r.track === ctx.r.track && !!$('lpHead');
    if (c && c.r.track !== ctx.r.track) { board = null; boardErr = ''; road = null; others = []; }
    box = el; c = ctx; if (!same) { shownKey = ''; el.innerHTML = '<p>Loading the lap...</p>'; }
    Promise.all([c.example ? P.example.heads() : H.json('api/laps?folder=' + encodeURIComponent(c.r.track)), U.ready]).then(function (x) {
      if (my !== token) return; heads = mark(x[0] || []); if (!c.board && !mine().length) throw new Error('no recorded laps in this session');
      return c.example ? [] : H.json('api/laps?others=' + encodeURIComponent(trk())).catch(function () { return []; });
    }).then(function (o) {
      if (my !== token) return; others = o || [];
      if (c.board) {
        a = other(c.a) || heads.filter(function (h) { return h.id === c.a; })[0];
        if (!a || (/^o:/.test(c.b) && !other(c.b))) throw new Error('it is no longer on this PC. Go back and press Compare again');   // never silently another lap
        if (a.folder) { a.ok = true; a.wet = false; }                                    // the leaderboard takes valid dry laps only
        c.s = { car: a.car }; c.r.start = a.folder ? -1 : a.start;
      } else if (c.live) { a = mine().filter(function (h) { return h.id === c.a; })[0]; if (!a) { c.a = ''; a = last(); } }   // a lap you picked in the session before: follow the new one
      else a = V.pick(mine(), heads, c.a);
      b = pickB();
      var rest = mine().filter(function (h) { return h !== a && h !== b && h.ok; }).sort(function (p, q) { return p.time - q.time; }).slice(0, 5);   // shortcut: the 5 fastest others as thin lines, more only slows the map down
      return Promise.all([lap(idOf(a)), b ? lap(idOf(b)) : null, Promise.all(rest.map(function (h) { return lap(h.id).catch(function () { return null; }); })), c.example ? null : H.json('api/laps?road=' + encodeURIComponent(c.r.track)).catch(function () { return null; })]);
    }).then(function (x) {
      if (my !== token || !x) return;
      var key = keyOf(); if (key === shownKey) return;   // a new result file changes nothing here
      var turn = c.t !== '' && isNaN(c.t) ? c.t : shownKey && c.t !== '' && T[+c.t] ? T[+c.t].label : '';   // Sessions / Tracks link a turn by its name
      A = x[0]; B = x[1]; extra = x[2].filter(Boolean); road = x[3] && x[3].l ? x[3] : null;
      g = B ? V.gap(A, B) : null; recA = V.rec(A); T = U.turns(recA) || [];
      if (turn && !(T[+c.t] && T[+c.t].label === turn)) { c.t = String(V.sameTurn(T, turn)); history.replaceState(null, '', link({})); key = keyOf(); }
      G = B ? V.turnGaps(T, g, A.step, A.length) : null;
      draw(); shownKey = key; if (!c.example) { team(); try { localStorage.setItem('pw-lap-opened', '1'); } catch (e) {} }   // the last step of Get started (home.js)
    }).catch(function (e) { if (my === token) { shownKey = ''; box.innerHTML = '<h2 class="view-t"><a class="lp-back" href="' + esc(c.live ? c.home : c.link({})) + '">&larr; ' + backName() + '</a></h2><p>Could not open this lap: ' + esc(e.message || e) + '.</p>'; } });
  }
  function hide() { token++; c = null; shownKey = ''; }
  // team-mates' fastest laps on this track: fetched once per track, new ones appear in the menu
  function team() {
    var tr = trk(); if (asked[tr]) return; asked[tr] = true;
    fetch('api/team?op=teamLaps', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MLH': '1' }, body: JSON.stringify({ track: tr }) }).then(function (r) { return r.json(); }).then(function (r) {
      if (r && r.got > 0) return H.json('api/laps?others=' + encodeURIComponent(tr)).then(function (o) { if (c && trk() === tr) others = o || []; });
    }).catch(function () {});
  }

  // ---------- the page ----------
  function num(t, i) { var m = /^Turns? ([\d–-]+)/.exec(t.label || ''); return m ? m[1] : String(i + 1); }
  function turnName(t) { return (t.label || '').split(' · ')[0]; }
  function many(t) { return /^Turns /.test(t.label); }
  function plus(v) { return (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2); }
  function col(v) { return v > 0.0005 ? 'var(--red)' : v < -0.0005 ? 'var(--green)' : 'var(--text)'; }
  function draw() {
    var order = G ? T.map(function (_, i) { return i; }).filter(function (i) { return G[i].gap > 0.02; }).sort(function (x, y) { return G[y].gap - G[x].gap; }) : [], tk = c.t !== '' && T[+c.t] ? +c.t : -1, t = T[tk], w = order[0], d = b ? A.time - B.time : 0, few = T.length < 9;
    facts = t && B ? V.turnFacts(A, B, t.from, t.to) : null;
    range = t ? { a: Math.max(0, t.from - 60), b: Math.min(A.length, (t.to > t.from ? t.to : A.length) + 60) } : { a: 0, b: A.length };
    if (facts) [facts.a.brakeAt, facts.b.brakeAt].forEach(function (x) { if (x !== null) range.a = Math.max(0, Math.min(range.a, x - 40)); });   // the braking zone starts before the turn
    cur = t ? (facts ? facts.a.minAt : (range.a + range.b) / 2) : w !== undefined ? T[w].from : 0;
    var next = order[t ? order.indexOf(tk) + 1 : 0], title = !B ? (t ? turnName(t) : 'The turns')
      : t ? turnName(t) + (Math.abs(G[tk].gap) < 0.005 ? (many(T[tk]) ? ' are even' : ' is even') : (G[tk].gap > 0 ? (many(T[tk]) ? ' cost' : ' costs') + ' you ' : (many(T[tk]) ? ' win' : ' wins') + ' you ') + Math.abs(G[tk].gap).toFixed(2) + ' s')
      : w !== undefined ? turnName(T[w]) + (many(T[w]) ? ' cost' : ' costs') + ' the most, ' + G[w].gap.toFixed(2) + ' s' : 'You lose nothing in the turns against ' + nameB();
    box.innerHTML = '<div class="view-hero" id="lpHead"><div class="view-t"><a class="lp-back" href="' + esc(c.live ? c.home : c.link({})) + '">&larr; ' + backName() + '</a></div><div><h2 class="lp-name">' + (c.example ? '<span class="lp-live ex">Example</span><b>Lap ' + a.n + '</b> on a made-up track. Your own laps look like this.' : (c.live && c.driving ? '<span class="lp-live">Live</span>' : '') + '<b>' + (c.board ? 'Your leaderboard lap' : 'Lap ' + a.n + (c.live && a === last() ? ', your latest' : '')) + '</b> at ' + esc(c.name) + ' in the ' + esc(c.s.car) + (c.board || c.live && c.driving ? '' : ', ' + esc(F.day(c.s.time))) + (a.ok ? '' : ' (does not count)')) + '</h2><div class="big">' + F.lap(A.time) + '</div></div>' +
      (c.live && a !== last() ? '<a class="lp-now" href="' + esc(link({ lap: '' })) + '"><small>Back to your latest</small><b>Lap ' + last().n + ', ' + F.lap(last().time) + '</b></a>' : '') +
      (a.folder || c.example ? '' : '<div class="lp-menu"><button type="button" class="lp-link" data-pop="lpShare" aria-expanded="false">Share &#9662;</button><div class="lp-pop right" id="lpShare" hidden></div></div>') +
      '<div class="lp-menu"><button type="button" class="fact lp-cmp" data-pop="lpCmp" aria-expanded="false">' + (b ? 'Compared with ' + esc(b.folder ? (b.driver || 'another driver') + (b.car !== c.s.car ? ', ' + b.car : '') : nameB() + (b.start !== c.r.start ? ' of ' + F.day(b.start) : '') + (b === best(a) ? ', your fastest' + (a.ok && a.time < b.time ? ' other' : '') + ' recorded lap here' : '')) + '<b>' + F.lap(B.time) + ' <i>&#9662;</i></b>' : 'Compare with<b>Pick a lap <i>&#9662;</i></b>') + '</button><div class="lp-pop" id="lpCmp" hidden></div></div>' +
      (b ? '<div class="fact">' + (d >= 0 ? 'Slower by' : 'Faster by') + '<b>' + Math.abs(d).toFixed(3) + ' s</b></div>' : '') +
      (next !== undefined ? '<a class="btn lime view-go" href="' + esc(link({ t: next })) + '">' + (t ? 'Next: ' : 'Look at ') + esc(turnName(T[next])) + '</a>' : '') + '</div>' +
      '<h3>' + esc(title) + '<small>' + (t ? '<a href="' + esc(link({ t: '' })) + '">Show the whole lap</a>' : T.length ? 'click a turn to look at it' : 'no turns known for this track') + '</small></h3>' +
      '<nav class="lp-turns' + (few ? '' : ' many') + '" aria-label="Turns">' + T.map(function (x, i) {
        var v = G && G[i].gap, n = num(x, i);
        return '<a href="' + esc(link({ t: i === tk ? '' : i })) + '"' + (i === tk ? ' aria-current="true"' : '') + ' class="' + (G && v > 0.05 ? 'bad' : G && v < -0.02 ? 'good' : '') + (i === tk ? ' on' : '') + '" title="' + esc(x.label) + '"><span>' + esc(/^Turn/.test(x.label) ? (few ? turnName(x) : 'T' + n) : n + '. ' + turnName(x)) + '</span>' + (G ? '<b>' + plus(v) + '</b>' : '') + '</a>';
      }).join('') + '</nav>' +
      '<div class="lp-two"><div>' + traces(t || T[w]) + '<label class="lp-scrub"><input type="range" id="lpScrub" min="0" max="1000" aria-label="Where on the lap"></label></div><div>' +
      '<div class="lp-map" id="lpMap"></div><div class="lp-key"><span><i style="background:var(--lvA)"></i>' + nameA() + '</span>' + (b ? '<span><i style="background:var(--lvB)"></i>' + esc(cap(nameB())) + '</span>' : '') + (extra.length ? '<span><i class="thin"></i>Your other laps</span>' : '') + '<span>Scroll to zoom, drag to move</span></div>' + '<div id="lpSide"></div></div></div>';
    turnGap = t && B ? G[tk].gap : null; side();
    map(t, w); cursor(cur);
  }
  // the laps of this session as small bars; the ones the game counts but the app did not record are there too, not clickable
  function strip() {
    var ses = M.session(c.s, 0.05), l = ses.laps.filter(function (x) { return x.t; }).map(function (x) { var h = M.recorded(x, mine()); return { n: x.n, t: x.t, ok: c.s.live && h ? h.ok : !x.why, h: h }; });
    mine().forEach(function (h) { if (!l.some(function (x) { return x.h === h; })) l.push({ n: h.n, t: h.time, ok: !!c.s.live && h.ok, h: h }); });
    l.sort(function (x, y) { return x.n - y.n; });
    var top = Math.min.apply(null, l.map(function (x) { return x.t; })), st = Math.min(80, 420 / l.length), gap = st > 24 ? 8 : 2, W = Math.ceil(l.length * st), every = Math.ceil(26 / st);
    return '<div class="lp-laps"><svg class="lapbars" width="' + W + '" height="76" viewBox="0 0 ' + W + ' 76">' + l.map(function (x, i) {
      var h = 14 + Math.max(0, Math.min(1, (x.t / top - 1) / 0.07)) * 40, X = (i * st).toFixed(1), m = x.h, k = m === a ? 'lvA' : m && m === b ? 'lvB' : m && x.ok ? 'faint' : 'tile2';
      var s = '<rect x="' + X + '" y="' + (56 - h).toFixed(1) + '" width="' + (st - gap).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="' + Math.min(5, st / 4).toFixed(1) + '" style="fill:var(--' + k + ')"/>' + (i % every ? '' : '<text x="' + (i * st + (st - gap) / 2).toFixed(1) + '" y="72">' + x.n + '</text>') +
        '<title>' + esc('Lap ' + x.n + ': ' + F.lap(x.t) + (x.ok ? '' : '\nDoes not count') + (m ? '\nClick to open it' : '\nNot recorded')) + '</title>';
      return m ? '<a href="' + esc(link({ lap: c.live && m === last() ? '' : m.id, b: m === b ? '' : c.b })) + '" aria-label="Open lap ' + x.n + '">' + s + '</a>' : '<g>' + s + '</g>';
    }).join('') + '</svg><p>' + (c.live && c.driving ? 'Your next lap appears by itself. ' : '') + 'Click a lap to open it. Shorter is faster, faded laps do not count or were not recorded.</p></div>';
  }

  // ---------- the graphs: each its own colour; left the name, both values at the cursor and the scale, so nothing is written over the lines ----------
  var PANELS = [{ k: 'gap', name: 'Time difference', part: 0.15, steps: [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20] }, { k: 'v', name: 'Speed', part: 0.28, steps: [10, 20, 50, 100] }, { k: 'thr', name: 'Throttle', part: 0.19, lo: 0, hi: 100, steps: [50] },
    { k: 'brk', name: 'Brake', part: 0.19, lo: 0, hi: 100, steps: [50] }, { k: 'gear', name: 'Gear', part: 0.19, steps: [1] }];
  function val(lp, k, d) { return k === 'gap' ? V.gapAt(g, A.step, d) : V.at(lp, k, d); }
  function show1(k, v) { var r = Math.round(v); return k === 'gap' ? F.plusSec(v) + ' s' : k === 'v' ? r + ' km/h' : k === 'gear' ? (r < 0 ? 'R' : r === 0 ? 'N' : String(r)) : r + ' %'; }
  function tick(k, v) { return k === 'gap' ? (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(Math.abs(v * 10 % 1) > 0.01 ? 2 : 1) : k === 'gear' && !v ? 'N' : String(Math.round(v)); }
  function px(d) { return ((d - range.a) / (range.b - range.a) * 1000).toFixed(1); }
  function line(d, color, w) { return '<path d="' + d + '" style="fill:none;stroke:' + color + ';stroke-width:' + (w || 2) + ';stroke-linejoin:round" vector-effect="non-scaling-stroke"/>'; }
  function traces(hot) {
    var to = hot && (hot.to > hot.from ? hot.to : A.length), last = -99, step = Math.max(A.step, (range.b - range.a) / 1600);
    return '<div class="lp-ruler"><span id="lpWhere"></span><div>' + T.map(function (t, i) {
      var a = Math.max(0, +px(t.from)), b = Math.min(1000, +px(t.to > t.from ? t.to : A.length)), n = num(t, i), m = (a + b) / 2; if (b <= a) return '';
      var txt = m - last > 12 + 7 * n.length; if (txt) last = m;
      return '<i' + (hot === t ? ' class="on"' : '') + ' style="left:' + a / 10 + '%;width:' + (b - a) / 10 + '%">' + (txt ? '<b>' + n + '</b>' : '') + '</i>';
    }).join('') + '</div></div>' + PANELS.filter(function (p) { return p.k !== 'gap' || g; }).map(function (p) {
      var l = p.k === 'gap' ? [A] : B ? [B, A] : [A], lo = p.lo, hi = p.hi, d, st, t, ticks = [];
      if (lo === undefined) {
        lo = Infinity; hi = -Infinity;
        for (d = range.a; d <= range.b; d += A.step) l.forEach(function (lp) { var v = val(lp, p.k, d); lo = Math.min(lo, v); hi = Math.max(hi, v); });
        if (p.k === 'gap' && hi - lo < 0.1) { hi += 0.05; lo -= 0.05; }
      }
      st = p.steps.filter(function (s) { return (hi - lo) / s <= 4.5; })[0] || p.steps[p.steps.length - 1];
      var pad = (hi - lo) * 0.09 || 1; lo -= pad; hi += pad;
      for (t = Math.ceil(lo / st); t * st <= hi; t++) if (p.lo === undefined || t * st >= p.lo && t * st <= p.hi) ticks.push(t * st);
      function y(v) { return (100 - (v - lo) / (hi - lo) * 100).toFixed(2); }
      function path(lp) {
        var o = '', was; for (var d = range.a; d <= range.b; d += step) { var Y = y(val(lp, p.k, d)); o += (o ? (p.k === 'gear' && Y !== was ? 'H' + px(d) + 'V' + Y : 'L' + px(d) + ' ' + Y) : 'M' + px(d) + ' ' + Y); was = Y; } return o;
      }
      return '<figure class="lp-tr ' + p.k + '" style="--part:' + p.part + '"><figcaption><span>' + p.name + '</span><b data-now="' + p.k + '"></b>' + (B ? '<b data-nowb="' + p.k + '"></b>' : '') + '</figcaption>' +
        '<div class="lp-scale">' + ticks.map(function (t) { return '<span style="top:' + y(t) + '%">' + tick(p.k, t) + '</span>'; }).join('') + '</div><svg viewBox="0 0 1000 100" preserveAspectRatio="none">' +
        (hot ? '<rect x="' + px(hot.from) + '" width="' + Math.max(0, px(to) - px(hot.from)).toFixed(1) + '" y="0" height="100" class="hot"/>' : '') +
        ticks.map(function (t) { return '<line x1="0" x2="1000" y1="' + y(t) + '" y2="' + y(t) + '" class="' + (t === 0 && p.k === 'gap' ? 'zero' : 'grid') + '" vector-effect="non-scaling-stroke"/>'; }).join('') +
        l.map(function (lp) { return line(path(lp), p.k === 'gap' ? 'var(--text)' : lp === A ? 'var(--lvA)' : 'var(--lvB)', lp === A ? 2.5 : 2); }).join('') + '<line class="cur" y1="0" y2="100" vector-effect="non-scaling-stroke"/></svg></figure>';
    }).join('');
  }
  function cursor(d) {
    cur = d; var X = px(d);
    [].forEach.call(box.querySelectorAll('line.cur'), function (l) { l.setAttribute('x1', X); l.setAttribute('x2', X); });
    PANELS.forEach(function (p) {
      var n = box.querySelector('[data-now="' + p.k + '"]'), nb = box.querySelector('[data-nowb="' + p.k + '"]'); if (!n) return;
      var v = val(A, p.k, d); n.textContent = show1(p.k, v); if (p.k === 'gap') n.style.color = col(v);
      if (nb) nb.textContent = p.k === 'gap' ? (v > 0.0005 ? 'behind ' : v < -0.0005 ? 'ahead of ' : 'level with ') + nameB() : show1(p.k, val(B, p.k, d));
    });
    $('lpScrub').value = Math.round((d - range.a) / (range.b - range.a) * 1000); $('lpWhere').textContent = (U.whereOnLap(recA, d) || F.km(d));
    dot('lpA', A, d); dot('lpB', B, d);
    var x = V.at(A, 'x', d), z = -V.at(A, 'z', d); if (vb && (x < vb.x || x > vb.x + vb.w || z < vb.y || z > vb.y + vb.h)) { vb.x = x - vb.w / 2; vb.y = z - vb.h / 2; applyVb(); }   // zoomed in: the car stays in view
  }

  // what B does differently in the open turn: the three biggest differences, where they happen, and one thing to try
  function spot(d) { return d === null ? '' : U.whereOnLap(recA, d) || F.km(d); }
  function both(p, q) { return 'You: ' + spot(p) + '. ' + cap(nameB()) + ': ' + spot(q) + '.'; }
  function pair(p, q, unit) { return 'You: ' + Math.round(p) + unit + '. ' + cap(nameB()) + ': ' + Math.round(q) + unit + '.'; }
  function tips(gp) {
    if (!facts) return '';
    var f = facts, o = [], r = Math.round, abs = Math.abs, bn = nameB();   // [how big, what, how much, where, what to try]
    if (f.a.brakeAt === null && f.b.brakeAt !== null) o.push([99, 'Brakes, you only lift', r(f.b.peak) + ' %', cap(spot(f.b.brakeAt)), 'a short brake instead of a lift, then back on the throttle sooner.']);
    else if (f.b.brakeAt === null && f.a.brakeAt !== null) o.push([99, 'Only lifts, you brake', 'you ' + r(f.a.peak) + ' %', cap(spot(f.a.brakeAt)), 'brake a little less here each lap, until a lift is enough.']);
    else if (f.brake !== null && abs(f.brake) >= 3) o.push([abs(f.brake) / 3, 'Brakes ' + (f.brake > 0 ? 'later' : 'earlier'), r(abs(f.brake)) + ' m', both(f.a.brakeAt, f.b.brakeAt),
      f.brake >= 5 ? 'brake ' + r(f.brake / 2) + ' m later, halfway to ' + bn + ', then the rest once it feels safe.' : '']);
    if (abs(f.minV) >= 1) o.push([abs(f.minV), (f.minV > 0 ? 'Faster' : 'Slower') + ' at the slowest point', r(abs(f.minV)) + ' km/h', pair(f.a.minV, f.b.minV, ' km/h'), f.minV >= 2 ? 'aim for ' + r(f.b.minV) + ' km/h at the slowest point, you had ' + r(f.a.minV) + '.' : '']);
    if (f.full !== null && abs(f.full) >= 5) o.push([abs(f.full) / 5, 'Full throttle ' + (f.full < 0 ? 'earlier' : 'later'), r(abs(f.full)) + ' m', both(f.a.fullAt, f.b.fullAt), f.full <= -8 ? 'get back on full throttle sooner, step by step towards ' + bn + '.' : '']);
    if (abs(f.exitV) >= 1) o.push([abs(f.exitV) * 0.8, (f.exitV > 0 ? 'Faster' : 'Slower') + ' out of the turn', r(abs(f.exitV)) + ' km/h', pair(f.a.exitV, f.b.exitV, ' km/h'), f.exitV >= 2 ? 'set up the exit for more speed onto the straight.' : '']);
    if (f.a.brakeAt !== null && f.b.brakeAt !== null && abs(f.peak) >= 10) o.push([abs(f.peak) / 10, 'Brakes ' + (f.peak < 0 ? 'less hard' : 'harder'), r(abs(f.peak)) + ' %', pair(f.a.peak, f.b.peak, ' %'), '']);
    o.sort(function (x, y) { return y[0] - x[0]; });
    var todo = gp > 0.02 && (o.filter(function (x) { return x[4]; })[0] || ['', '', '', '', 'compare both lines on the map: the time is in the line, not in the pedals.'])[4];
    return (o.slice(0, 3).map(function (x) { return '<div class="view-lose"><span>' + x[1] + '<small>' + esc(x[3]) + '</small></span><b>' + x[2] + '</b></div>'; }).join('') || '<p>Nothing worth chasing: you both drive this turn the same way.</p>') +
      (todo ? '<p class="lp-try"><b>Try next:</b> ' + esc(todo) + '</p>' : '');
  }

  // ---------- the map: x, -z; scroll = zoom, drag = move, click = jump there, double-click = back ----------
  var vb = null, home = null, svg = null;
  function pts(lp) { var o = ''; for (var i = 0; i < lp.n; i++) o += (i ? 'L' : 'M') + lp.ch.x[i].toFixed(1) + ' ' + (-lp.ch.z[i]).toFixed(1); return o; }
  function ring(p) { return p.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + (-q[1]).toFixed(1); }).join('') + 'Z'; }
  function circle(lp, d, r, style, id) { return '<circle' + (id ? ' id="' + id + '"' : '') + ' cx="' + V.at(lp, 'x', d).toFixed(1) + '" cy="' + (-V.at(lp, 'z', d)).toFixed(1) + '" data-r="' + r + '" style="' + style + '" vector-effect="non-scaling-stroke"/>'; }
  function label(lp, d, dy, size, text, color, dx) { return '<text' + (dx ? ' data-dx="' + dx + '"' : '') + ' x="' + V.at(lp, 'x', d).toFixed(1) + '" y="' + (-V.at(lp, 'z', d)).toFixed(1) + '" data-fs="' + size + '" data-dy="' + dy + '" text-anchor="' + (dx ? 'start' : 'middle') + '" style="fill:' + color + ';font-weight:700">' + esc(text) + '</text>'; }
  function map(t, w) {
    var i0 = Math.floor(range.a / A.step), i1 = Math.min(A.n - 1, Math.ceil(range.b / A.step)), x = [Infinity, -Infinity], y = [Infinity, -Infinity];
    for (var i = i0; i <= i1; i++) { x = [Math.min(x[0], A.ch.x[i]), Math.max(x[1], A.ch.x[i])]; y = [Math.min(y[0], -A.ch.z[i]), Math.max(y[1], -A.ch.z[i])]; }
    var pad = Math.max(x[1] - x[0], y[1] - y[0], 60) * 0.08; home = { x: x[0] - pad, y: y[0] - pad, w: x[1] - x[0] + 2 * pad, h: y[1] - y[0] + 2 * pad }; vb = Object.assign({}, home);
    var mid = road ? ring(road.l.map(function (p, i) { return [(p[0] + road.r[i][0]) / 2, (p[1] + road.r[i][1]) / 2]; })) : pts(A), marks = '';
    if (facts) [[facts.b.brakeAt, B, 'var(--lvB)', cap(nameB()) + ' brakes', 14], [facts.a.brakeAt, A, 'var(--lvA)', 'You brake', -6]].forEach(function (q) { if (q[0] !== null) marks += circle(q[1], q[0], 6, 'fill:' + q[2] + ';stroke:var(--side);stroke-width:2') + label(q[1], q[0], q[4], 13, q[3], q[2], 12); });
    if (!t) T.forEach(function (z, i) { var d = z.to > z.from ? (z.from + z.to) / 2 : z.from; marks += circle(A, d, 9 + 2 * num(z, i).length, 'fill:var(--' + (i === w ? 'red' : 'tile2') + ');stroke:var(--side);stroke-width:2') + label(A, d, 4, 11, num(z, i), i === w ? '#111' : 'var(--text)'); });
    $('lpMap').innerHTML = '<svg style="height:' + (t ? 300 : 340) + 'px" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The driving lines on the track">' + line(mid, 'var(--tile)', 12) + (road ? '<path d="' + ring(road.l) + ring(road.r) + '" style="fill:var(--tile);fill-rule:evenodd;stroke:var(--faint);stroke-width:1" vector-effect="non-scaling-stroke"/>' : '') +
      extra.map(function (l) { return line(pts(l), 'var(--faint)', 1); }).join('') + (B ? line(pts(B), 'var(--lvB)', 3) : '') + line(pts(A), 'var(--lvA)', 3) + marks +
      (B ? circle(B, cur, 6, 'fill:var(--lvB);stroke:var(--side);stroke-width:2', 'lpB') : '') + circle(A, cur, 7, 'fill:var(--lvA);stroke:var(--text);stroke-width:2', 'lpA') + '</svg>';
    svg = $('lpMap').firstChild; applyVb(); bind();
  }
  function per() { var r = svg.getBoundingClientRect(); return Math.max(vb.w / (r.width || 560), vb.h / (r.height || 420)); }   // metres per pixel
  function applyVb() {
    if (!svg) return; svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].map(function (v) { return v.toFixed(1); }).join(' ')); var k = per();
    [].forEach.call(svg.querySelectorAll('[data-r]'), function (e) { e.setAttribute('r', (e.getAttribute('data-r') * k).toFixed(2)); });
    [].forEach.call(svg.querySelectorAll('[data-fs]'), function (e) { e.setAttribute('font-size', (e.getAttribute('data-fs') * k).toFixed(2)); e.setAttribute('dy', (e.getAttribute('data-dy') * k).toFixed(2)); if (e.hasAttribute('data-dx')) e.setAttribute('dx', (e.getAttribute('data-dx') * k).toFixed(2)); });
  }
  function dot(id, lp, d) { var e = $(id); if (!e || !lp) return; e.setAttribute('cx', V.at(lp, 'x', d).toFixed(1)); e.setAttribute('cy', (-V.at(lp, 'z', d)).toFixed(1)); }
  function bind() {
    var drag = null;
    function at(e) { var r = svg.getBoundingClientRect(), k = per(); return [vb.x - (r.width * k - vb.w) / 2 + (e.clientX - r.left) * k, vb.y - (r.height * k - vb.h) / 2 + (e.clientY - r.top) * k]; }
    svg.onwheel = function (e) { e.preventDefault(); var p = at(e), f = e.deltaY > 0 ? 1.25 : 0.8; if (vb.w * f > home.w * 3 || vb.w * f < 30) return; vb = { x: p[0] - (p[0] - vb.x) * f, y: p[1] - (p[1] - vb.y) * f, w: vb.w * f, h: vb.h * f }; applyVb(); };
    svg.onpointerdown = function (e) { drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y, k: per(), moved: false }; svg.setPointerCapture(e.pointerId); };
    svg.onpointermove = function (e) { if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return; drag.moved = true; vb.x = drag.vx - dx * drag.k; vb.y = drag.vy - dy * drag.k; applyVb(); };
    svg.onpointercancel = function () { drag = null; };
    svg.onpointerup = function (e) {
      if (drag && !drag.moved) { var p = at(e), bi = 0, bd = Infinity; for (var i = 0; i < A.n; i++) { var dx = A.ch.x[i] - p[0], dy = -A.ch.z[i] - p[1], q = dx * dx + dy * dy; if (q < bd) { bd = q; bi = i; } } cursor(Math.max(range.a, Math.min(range.b, bi * A.step))); }
      drag = null;
    };
    svg.ondblclick = function () { vb = Object.assign({}, home); applyVb(); };
  }

  // ---------- the two menus ----------
  function item(attr, name, right, on) { return '<button type="button" ' + attr + (on ? ' class="on"' : '') + '><span>' + esc(name) + '</span><em>' + esc(right || '') + '</em></button>'; }
  function cmpMenu() {
    var f = best(a), l = others.filter(function (x) { return x !== a; }).sort(function (x, y) { return x.time - y.time; });
    return item('data-b="none"', 'Nothing', '', !b) + (f ? item('data-b=""', 'Your fastest recorded lap here', F.lap(f.time), b === f) : '') + (mine().length > 1 ? '<small>This session</small>' : '') +
      mine().filter(function (h) { return h !== a; }).map(function (h) { return item('data-b="' + esc(h.id) + '"', 'Lap ' + h.n + (h.ok ? '' : ', does not count'), F.lap(h.time), h === b && h !== f); }).join('') + (c.example ? '' :
      '<small>Other drivers</small>' + l.map(function (x) { return item('data-b="' + esc(idOf(x)) + '"', (x.driver || 'Another driver') + (x.car !== c.s.car ? ', ' + x.car : ''), F.lap(x.time), x === b); }).join('') +
      item('data-act="board"', 'Online leaderboard...', '') + item('data-act="file"', 'Open a lap file...', 'from a friend') + '<input type="file" id="lpFile" accept=".lmulap,.gz" hidden>');
  }
  // under the map: the differences (a turn is open), the laps of this session, the online leaderboard. A turn and the whole lap each remember their own choice
  var tab = { turn: 'diff', lap: 'laps' }, turnGap = null, sameCar = false;
  function side() {
    var at = turnGap === null ? 'lap' : 'turn', l = (at === 'turn' ? [['diff', 'Differences']] : []).concat(c.board ? [] : [['laps', 'My laps']], c.example ? [] : [['board', 'Leaderboard']]), now = l.filter(function (x) { return x[0] === tab[at]; })[0] || l[0];
    $('lpSide').innerHTML = '<div class="seg lp-tabs">' + l.map(function (x) { return '<button type="button" data-tab="' + x[0] + '" aria-pressed="' + (x === now) + '"' + (x === now ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>' + (now[0] === 'diff' ? tips(turnGap) : now[0] === 'laps' ? strip() : boardList());
    if (now[0] !== 'board') return;
    var list = box.querySelector('.lp-board'), row = list && (list.querySelector('.on') || list.querySelector('.me')); if (row) list.scrollTop = row.offsetTop - list.clientHeight / 2;
    if (!board && !boardErr) loadBoard();
  }
  function boardList() {
    if (boardErr) return '<p>' + esc(boardErr) + '</p>'; if (!board) return '<p>Loading...</p>';
    var rows = (board.rows || []).map(function (x, i) { return { x: x, n: i + 1 }; }).filter(function (r) { return !sameCar || r.x.car === c.s.car; });
    return '<label class="lp-same"><input type="checkbox" id="lpSame"' + (sameCar ? ' checked' : '') + '> Only the ' + esc(c.s.car) + '</label>' + (rows.length ? '<div class="lp-board">' + rows.map(function (r) {
      var x = r.x, on = b && b.folder && b.driver === x.name && Math.abs(b.time - x.time) < 0.002;
      return '<button type="button" ' + (x.me ? 'data-b="" class="me"' : 'data-ol="' + x.id + '" data-name="' + esc(x.name) + '"' + (on ? ' class="on" aria-current="true"' : '')) + '><i>' + r.n + '</i><span><b>' + esc(x.me ? 'You' : x.name) + '</b><small>' + esc(x.car) + '</small></span><em>' + F.lap(x.time) + '<small>' + F.plusSec(x.time - a.time) + '</small></em></button>';
    }).join('') + '</div>' : '<p>No online laps ' + (sameCar ? 'in this car ' : 'in this class ') + 'on this track yet.</p>');
  }
  function loadBoard() {
    var my = token, tr = trk(), want = c.cls || A.cls || '';
    function done() { if (my === token && $('lpSide')) side(); }
    H.online('status').then(function (s) { if (!s || !s.online) throw new Error('Log in with Discord (top right) to see it.'); return H.online('board', { track: tr, cls: want, ver: 0, car: '' }); }).then(function (r) { if (my === token) board = want && r.cls !== want ? { rows: [] } : r; done(); }, function (e) { if (my === token) boardErr = e.message; done(); });
  }
  function say(t, title) { P.dialog.alert(t, title ? { title: title } : undefined); }
  function go(o) { location.hash = link(o).replace(/^#/, ''); }
  function pickOnline(id, name) {
    var tr = trk();
    H.online('boardLap', { id: +id, name: name }).then(function (r) { if (!r || r.error) throw new Error(r && r.error || 'no answer'); if (r.track !== tr) throw new Error('it is for another track'); go({ b: 'o:' + r.folder + '/' + r.id }); }).catch(function (e) { if (c && $('lpSide')) side(); say('Could not open this lap: ' + e.message); });
  }
  function openFile() {
    var f = this.files && this.files[0], tr = trk(); this.value = ''; if (!f) return;
    f.arrayBuffer().then(function (buf) { return fetch('api/laps?do=import', { method: 'POST', body: buf }); }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || r.error) throw new Error(r && r.error || 'unknown');
      if (r.track !== tr) { say('Kept: ' + (r.driver || 'a lap') + ' on ' + r.track + '. It is for another track; it shows up there.'); return; }
      go({ b: 'o:' + r.folder + '/' + r.id });
    }).catch(function (e) { say('Could not open this lap file: ' + e.message); });
  }
  // valid laps only (owner 2026-12-17); a session: the fastest 60 when it has more
  function shareable() { return mine().filter(function (h) { return h.valid && h.time > 0; }).sort(function (x, y) { return x.time - y.time; }).slice(0, 60).sort(function (x, y) { return x.at - y.at; }); }
  function shareMenu() {
    var n = shareable().length;
    return (a.valid ? item('data-act="lap"', 'Link to this lap', F.lap(a.time)) : '<p>This lap is invalid: only valid laps can be shared.</p>') + (n > 1 ? item('data-act="session"', 'Link to this session', n + ' laps') : '') + item('data-act="save"', 'Save this lap as a file', 'on your desktop') +
      '<p>Anyone with a link can download the laps for 3 days, with your online name.</p>';
  }
  function share(ids) {
    var folder = c.r.track;
    H.online('status').then(function (s) {
      if (!s || !s.online) { say('Sharing needs Online: log in with Discord in Settings > Online first.', 'Share a link'); return; }
      return H.online('shareLaps', { folder: folder, ids: ids }).then(function (r) {
        return P.dialog.prompt('Anyone with this link can download ' + (ids.length === 1 ? 'the lap' : 'the ' + ids.length + ' laps') + ' for 3 days. Paste it in Discord.', r.link, { title: 'Link ready', ok: 'Copy link' }).then(function (v) { if (v != null && navigator.clipboard) navigator.clipboard.writeText(r.link).catch(function () {}); });
      });
    }).catch(function (e) { say('Could not share: ' + e.message, 'Share a link'); });
  }
  function save() {
    fetch('api/laps?do=export&folder=' + encodeURIComponent(c.r.track) + '&id=' + encodeURIComponent(a.id), { method: 'POST' }).then(function (r) { return r.json(); }).then(function (r) { if (!r || !r.file) throw new Error('unknown'); say('Saved: ' + r.file); }).catch(function (e) { say('Could not save this lap: ' + e.message); });
  }
  function closeMenus() { ['lpCmp', 'lpShare'].forEach(function (id) { var e = $(id); if (e && !e.hidden) { e.hidden = true; e.previousElementSibling.setAttribute('aria-expanded', 'false'); } }); }
  document.addEventListener('click', function (e) {
    if (!c || !$('lpHead')) return;
    var p = e.target.closest('[data-pop]'), i = e.target.closest('.lp-pop button');
    if (p) { var m = $(p.getAttribute('data-pop')), was = m.hidden; closeMenus(); if (was) { m.innerHTML = m.id === 'lpCmp' ? cmpMenu() : shareMenu(); if ($('lpFile')) $('lpFile').onchange = openFile; m.hidden = false; p.setAttribute('aria-expanded', 'true'); } return; }
    var tb = e.target.closest('[data-tab]'), ro = e.target.closest('.lp-board button');
    if (tb) { tab[turnGap === null ? 'lap' : 'turn'] = tb.getAttribute('data-tab'); boardErr = ''; side(); box.querySelector('[data-tab].on').focus(); return; }
    if (ro) { if (ro.hasAttribute('data-ol')) { ro.querySelector('small').textContent = 'Opening...'; pickOnline(ro.getAttribute('data-ol'), ro.getAttribute('data-name')); } else go({ b: '' }); return; }
    if (!i) { if (!e.target.closest('.lp-pop')) closeMenus(); return; }
    var act = i.getAttribute('data-act');
    if (act === 'board') { closeMenus(); tab[turnGap === null ? 'lap' : 'turn'] = 'board'; boardErr = ''; side(); return; }
    if (act === 'file') { $('lpFile').click(); return; }
    closeMenus();
    if (act === 'lap') share([a.id]); else if (act === 'session') share(shareable().map(function (h) { return h.id; })); else if (act === 'save') save();
    else go({ b: i.getAttribute('data-b') });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenus(); });
  document.addEventListener('pointermove', trace); document.addEventListener('pointerdown', trace);
  function trace(e) { var s = c && e.target.closest && e.target.closest('.lp-tr svg'); if (!s) return; var r = s.getBoundingClientRect(); cursor(range.a + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (range.b - range.a)); }
  document.addEventListener('change', function (e) { if (c && e.target.id === 'lpSame') { sameCar = e.target.checked; side(); } });
  document.addEventListener('input', function (e) { if (c && e.target.id === 'lpScrub') cursor(range.a + e.target.value / 1000 * (range.b - range.a)); });
  var rt; root.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (c && $('lpMap')) applyVb(); }, 150); });

  P.lapPage = { show: show, hide: hide };
})(window);
