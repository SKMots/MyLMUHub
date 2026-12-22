// Track maps (Sessions, Tracks): a segment map coloured by time lost with the numbered weak spots, the turns that cost the most as rows, and the game's own
// outline (saved per track: api/tracks) when there is no timing yet. Maths: potential-math.js (zones, segments, turns).
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, U = P.potentialMath, SEC = ['S1', 'S2', 'S3'];
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function where(z) { return (z.label ? z.label : z.turn ? 'Turn ' + z.turn : F.km(z.from) + ' – ' + F.km(z.to)) + (z.sector >= 0 ? ' (' + SEC[z.sector] + ')' : ''); }
  // a turn / weak spot's name: the official turn(s) ('Turns 9–10', 'Turn 1 · La Source'), else 'Spot n'
  function nameOf(w) { return w.label || (w.turn ? 'Turn ' + w.turn : 'Spot ' + w.n); }
  // the turns of a track (potential-math turns(): corner by corner) and which turn each segment is in
  function turnsOf(rec, z) { var t = (z && z.turns) || U.turns(rec); if (!t) return null; var of = []; t.forEach(function (g) { for (var j = 0; j < g.len; j++) of[(g.i0 + j) % rec.n] = g; }); return { list: t, of: of }; }
  // the colour value of every segment: per turn when the track has turns (a turn is one colour), else per segment. layer: loss | sd | bestlap
  function layerVals(rec, z, a, layer) {
    var seg = layer === 'loss' && z ? z.segs.map(function (s) { return s.loss; }) : layer === 'sd' && z ? z.segs.map(function (s) { return s.sd; }) : a ? a.segs.map(function (s) { return s.lost || 0; }) : [];
    var T = turnsOf(rec, z); if (!T || !seg.length) return seg;
    return seg.map(function (v, i) {
      var g = T.of[i]; if (!g) return v;
      if (layer === 'loss' && g.loss !== undefined) return g.loss;
      if (layer === 'sd' && g.sd !== undefined) return g.sd;
      var t = 0; for (var j = 0; j < g.len; j++) t += seg[(g.i0 + j) % rec.n] || 0; return t;
    });
  }

  // ---------- the track map (small on the page, big in the map view): each segment coloured by vals (green = 0 ... red = the most) ----------
  // o: { W, H, big, plain (grey track: driving lines mode), zones (numbered weak spots), selZone, hi(i) = outline segment i, title(i), lines: [{ line, col }] (driving lines),
  //      marks: [{ x, z, col, title }] }
  // rec.shape (api/segments: your best lap's line as [d, x, z, ...]) -> [[d, x, z], ...] or null
  function shapeOf(rec) {
    var s = rec && rec.shape; if (!s || s.length < 250) return null;                            // [d, x, z, km/h, brake %] per reading
    if (s._pts) return s._pts; var o = []; for (var i = 0; i + 4 < s.length; i += 5) o.push([s[i], s[i + 1], s[i + 2]]);
    try { Object.defineProperty(s, '_pts', { value: o }); } catch (e) {}
    return o;
  }
  function drawMap(rec, vals, o) {
    o = o || {};
    var pts = rec.points || [], n = rec.n, all = [], sh = shapeOf(rec);
    pts.forEach(function (p) { if (p && (p[0] || p[1])) all.push([p[0], p[1]]); if (p && (p[2] || p[3])) all.push([p[2], p[3]]); });
    if (sh) sh.forEach(function (q) { all.push([q[1], q[2]]); });
    if (all.length < 10) return '<div class="muted">The map appears after a full lap.</div>';
    var W = o.W || 520, Hh = o.H || 340, pad = o.big ? 30 : 16, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, k = o.big ? 1.5 : 1;
    all.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, -q[1]); y1 = Math.max(y1, -q[1]); });
    var sc = Math.min((W - 2 * pad) / Math.max(1, x1 - x0), (Hh - 2 * pad) / Math.max(1, y1 - y0)), ox = (W - (x1 - x0) * sc) / 2, oy = (Hh - (y1 - y0) * sc) / 2;
    function tx(x, z) { return (ox + (x - x0) * sc).toFixed(1) + ',' + (oy + (-z - y0) * sc).toFixed(1); }
    function xy(q) { return q ? [ox + (q[0] - x0) * sc, oy + (-q[1] - y0) * sc] : null; }
    function f1(v) { return v.toFixed(1); }
    // the shape of segment i: along your best lap's line (rec.shape) when there is one, else a smooth curve (Catmull-Rom) through the segment points
    var step = rec.length / n, seq = [];
    pts.forEach(function (p) { seq.push(p && (p[0] || p[1]) ? xy([p[0], p[1]]) : null); seq.push(p && (p[2] || p[3]) ? xy([p[2], p[3]]) : null); });
    function segPath(i) {
      if (sh) {
        var a = i * step, b = (i + 1) * step, k0 = -1, k1 = -1;
        for (var j = 0; j < sh.length; j++) { if (sh[j][0] <= a) k0 = j; if (k1 < 0 && sh[j][0] >= b) k1 = j; }
        if (k0 < 0) k0 = 0; if (k1 < 0) k1 = sh.length - 1;
        if (k1 - k0 >= 1) { var d = ''; for (j = k0; j <= k1; j++) d += (j === k0 ? 'M' : ' L') + tx(sh[j][1], sh[j][2]); return d; }
      }
      var N = seq.length, out = '', s0 = 2 * i;
      for (var e = 0; e < 2; e++) {
        var P0 = seq[(s0 + e - 1 + N) % N], P1 = seq[(s0 + e) % N], P2 = seq[(s0 + e + 1) % N], P3 = seq[(s0 + e + 2) % N];
        if (!P1 || !P2) { if (e === 0 && P1 && !P2) { P2 = seq[(s0 + 2) % N]; if (!P2) return ''; out = 'M' + f1(P1[0]) + ',' + f1(P1[1]) + ' L' + f1(P2[0]) + ',' + f1(P2[1]); break; } continue; }
        if (!out) out = 'M' + f1(P1[0]) + ',' + f1(P1[1]);
        if (!P0 || !P3) { out += ' L' + f1(P2[0]) + ',' + f1(P2[1]); continue; }
        out += ' C' + f1(P1[0] + (P2[0] - P0[0]) / 6) + ',' + f1(P1[1] + (P2[1] - P0[1]) / 6) + ' ' + f1(P2[0] - (P3[0] - P1[0]) / 6) + ',' + f1(P2[1] - (P3[1] - P1[1]) / 6) + ' ' + f1(P2[0]) + ',' + f1(P2[1]);
      }
      return out;
    }
    var worst = Math.max.apply(null, vals.map(function (v, i) { return o.dim && o.dim(i) ? 0 : v || 0; }).concat([0.05])), under = '', svg = '', zs = '';
    for (var i = 0; i < n; i++) {
      var d = segPath(i); if (!d) continue;
      var dim = o.dim && o.dim(i), f = dim ? 0 : Math.max(0, Math.min(1, (vals[i] || 0) / worst)), col = o.plain || dim ? 'var(--tile2)' : 'hsl(' + Math.round(130 - 130 * f) + ',75%,52%)', w = o.plain ? 16 : dim ? 10 * k : (6 + 6 * f) * k;   // dim = greyed out (not the part being talked about)
      if (o.hi && o.hi(i)) under += '<path d="' + d + '" fill="none" stroke="' + (o.plain ? '#6B7079' : 'var(--text)') + '" stroke-width="' + (w + (o.plain ? 6 : 7)).toFixed(1) + '" stroke-linecap="round" stroke-linejoin="round"/>';   // the chosen spot (soft grey under the lines)
      svg += '<path data-i="' + i + '" d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w.toFixed(1) + '" stroke-linecap="round" stroke-linejoin="round"><title>' + esc(o.title ? o.title(i) : '') + '</title></path>';
    }
    (o.lines || []).forEach(function (l) {
      var q = l.line, d = ''; if (!q || q.length < 12) return;
      for (var j = 0; j + 5 < q.length; j += 6) d += (j && q[j] - q[j - 6] < 60 ? ' L' : 'M') + tx(q[j + 1], q[j + 2]);       // a gap (a missing piece): start again
      svg += '<path class="dl" d="' + d + '" fill="none" stroke="' + l.col + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>';
    });
    (o.marks || []).forEach(function (m) { var c = tx(m.x, m.z).split(','); svg += '<circle class="bp" cx="' + c[0] + '" cy="' + c[1] + '" r="6" fill="' + m.col + '" stroke="#000" stroke-width="1"><title>' + esc(m.title) + '</title></circle>'; });
    var st = pts[0]; if (st && (st[0] || st[1])) { var c = tx(st[0], st[1]).split(','); svg += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + 6 * k + '" fill="var(--text)" class="sf"><title>Start / finish</title></circle>'; }
    (o.zones || []).forEach(function (z) {
      var p = z.pts; if (!p) return; var at = (p[2] || p[3]) ? tx(p[2], p[3]) : tx(p[0], p[1]); if (!(p[0] || p[1] || p[2] || p[3])) return; var xy = at.split(',');
      zs += '<g class="zn' + (o.selZone === z.n ? ' on' : '') + '" data-z="' + z.n + '"><circle cx="' + xy[0] + '" cy="' + xy[1] + '" r="' + 11 * k + '"/><text x="' + xy[0] + '" y="' + xy[1] + '"' + (o.big ? ' style="font-size:18px"' : '') + '>' + z.n +
        '</text><title>Weak spot ' + z.n + ' · ' + esc(where(z)) + ' · ' + F.plusSec(z.loss) + ' s per lap</title></g>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + Hh + '"' + (o.big ? ' preserveAspectRatio="xMidYMid meet"' : ' style="width:100%;height:auto;display:block"') + '>' + under + svg + zs + '</svg>';
  }

  // the game's own outline of a track (no timing): paths = [[[x, z], ...], ...] (the first = the track, others e.g. the pit lane), drawn grey
  function outline(paths, o) {
    o = o || {}; var all = [];
    (paths || []).forEach(function (p) { (p || []).forEach(function (q) { if (q && q.length >= 2) all.push(q); }); });
    if (all.length < 10) return '';
    var W = o.W || 520, Hh = o.H || 340, pad = 16, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    all.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, -q[1]); y1 = Math.max(y1, -q[1]); });
    var sc = Math.min((W - 2 * pad) / Math.max(1, x1 - x0), (Hh - 2 * pad) / Math.max(1, y1 - y0)), ox = (W - (x1 - x0) * sc) / 2, oy = (Hh - (y1 - y0) * sc) / 2;
    function tx(q) { return (ox + (q[0] - x0) * sc).toFixed(1) + ',' + (oy + (-q[1] - y0) * sc).toFixed(1); }
    return '<svg viewBox="0 0 ' + W + ' ' + Hh + '" style="width:100%;height:auto;display:block">' + paths.map(function (p, k) {
      return p && p.length > 1 ? '<path d="M' + p.map(tx).join(' L') + (k === 0 ? ' Z' : '') + '" fill="none" stroke="' + (k === 0 ? 'var(--tile2)' : 'var(--line)') + '" stroke-width="' + (k === 0 ? 8 : 3) +
        '" stroke-linecap="round" stroke-linejoin="round"/>' : '';
    }).join('') + '</svg>';
  }

  // the turns that cost the most, as rows, and the line under them. link(label) = that turn in the lap viewer, day = whose laps it opens; no link = no recorded lap.
  // A spot without an official name opens nothing
  function lose(zones, link, day) {
    var any = false, rows = zones.map(function (w) {
      var inside = '<span>' + w.n + '. ' + esc(nameOf(w)) + '</span><b>' + w.loss.toFixed(2) + ' s</b>';
      if (!link || !w.label) return '<div class="view-lose">' + inside + '</div>';
      any = true; return '<a class="view-lose" href="' + esc(link(w.label)) + '">' + inside + '</a>';
    }).join('');
    return rows + (any ? '<p class="view-note">Click a turn to see it in the lap viewer, with your laps of ' + esc(day) + '. These are averages over your sessions; the viewer compares two laps, so its numbers differ.</p>'
      : link ? '' : '<p class="view-note">Laps record themselves while you drive with the app open. Then a turn here opens in the lap viewer.</p>');
  }

  P.trackMap = { lose: lose, draw: drawMap, where: where, name: nameOf, outline: outline, vals: layerVals };
})(window);
