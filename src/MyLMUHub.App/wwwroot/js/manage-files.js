// Settings > Result files: hide / give to a guest / take back / restore / delete files (api/sessions), and the numbers on its card. #manage opens it (settings.js).
(function (root) {
  'use strict';
  var P = root.MyLMUHub, F = P.format, R = P.paceRef, H = P.hub, esc = H.esc, say = P.settings.say;
  function $(id) { return document.getElementById(id); }

  var files = null, show = '', mFind = '', ticked = {}, rows = 40;   // rows drawn: more when you scroll down (400 files at once took 0.3 s)
  function who(f) { return f.hidden ? 'hidden' : f.owner ? 'guest' : 'mine'; }
  function text(f) { return f.sessions.map(function (s) { return [s.track, R.trackName(s.track, s.layout) || '', s.car, s.cls, R.classLabel(s.cls), s.type].join(' '); }).join(' ') + ' ' + (f.owner || ''); }
  function fileList() {
    return (files ? files.files : []).filter(function (f) { return (!show || who(f) === show) && (!mFind || text(f).toLowerCase().indexOf(mFind) >= 0); });
  }
  function card() {
    var n = files.files.length, h = files.files.filter(function (f) { return f.hidden; }).length, g = files.files.filter(function (f) { return !f.hidden && f.owner; }).length;
    $('cFiles').textContent = files.scanning ? 'Reading...' : n ? n + (n === 1 ? ' file' : ' files') : 'None yet';
    $('cFilesSub').textContent = !n ? 'They come by themselves after your first session.' : h || g ? [h && h + ' hidden', g && g + ' of a guest'].filter(Boolean).join(', ') : 'All yours';
  }
  function render() {
    if (!files) return;
    var l = fileList(), all = files.files.length;
    $('mCount').textContent = files.scanning ? 'Reading your result files...' : l.length + (l.length === all ? '' : ' of ' + all) + ' files';
    if (!l.length) { $('tbl').innerHTML = '<tbody><tr><td>' + (all ? 'Nothing here.' : 'No result files with your laps yet. They come by themselves after your first session.') + '</td></tr></tbody>'; sel(); return; }
    var h = '<thead><tr><th><input type="checkbox" id="all" aria-label="Tick all"></th><th>Track and car</th><th>Session</th><th>Date</th><th class="n">Laps</th><th class="n">Best</th><th>Whose</th></tr></thead><tbody>';
    l.slice(0, rows).forEach(function (f) {
      var s0 = f.sessions[0], laps = 0, best = null, types = [], w = who(f), name = R.trackName(s0.track, s0.layout) || s0.track;
      f.sessions.forEach(function (s) { laps += s.laps; if (s.best && (!best || s.best < best)) best = s.best; if (types.indexOf(s.type) < 0) types.push(s.type); });
      h += '<tr' + (ticked[f.file] ? ' class="on"' : '') + ' data-f="' + esc(f.file) + '"><td><input type="checkbox"' + (ticked[f.file] ? ' checked' : '') + ' aria-label="' + esc(name) + '"></td><td>' + esc(name) + '<small>' + esc(s0.car) + ', ' + esc(R.classLabel(s0.cls)) +
        '</small></td><td>' + esc(types.join(' + ')) + '</td><td>' + esc(F.day(f.time)) + ', ' + esc(F.wallClock(f.time * 1000).split(' ').pop()) + '</td><td class="n">' + laps + '</td><td class="n">' + F.lap(best) + '</td><td' + (w === 'mine' ? '>You' : ' class="warn">' + (w === 'hidden' ? 'Hidden' : esc(f.owner))) + '</td></tr>';
    });
    $('tbl').innerHTML = h + '</tbody>'; sel();
  }
  function top() { rows = 40; $('tbl').parentNode.scrollTop = 0; render(); }
  $('tbl').parentNode.onscroll = function () { if (this.scrollTop + this.clientHeight > this.scrollHeight - 600 && rows < fileList().length) { rows += 100; render(); } };
  // ticking changes only the ticks, not the whole list
  $('tbl').onclick = function (e) {
    if (e.target.id === 'all') { var on = e.target.checked; fileList().forEach(function (f) { if (on) ticked[f.file] = 1; else delete ticked[f.file]; }); }
    else { var r = e.target.closest('tr[data-f]'); if (!r) return; var f = r.getAttribute('data-f'); if (ticked[f]) delete ticked[f]; else ticked[f] = 1; }
    [].forEach.call($('tbl').querySelectorAll('tr[data-f]'), function (r) { var y = !!ticked[r.getAttribute('data-f')]; r.classList.toggle('on', y); r.querySelector('input').checked = y; }); sel();
  };
  function picked() { return Object.keys(ticked).filter(function (f) { return files && files.files.some(function (x) { return x.file === f; }); }); }
  function sel() {
    var p = picked(), fs = files ? files.files.filter(function (f) { return ticked[f.file]; }) : [], all = $('all');
    if (all) all.checked = fileList().every(function (f) { return ticked[f.file]; });
    $('acts').hidden = !p.length; $('mCount').hidden = !!p.length; $('selInfo').textContent = p.length + ' ticked';
    $('bHide').hidden = !fs.some(function (f) { return !f.hidden; }); $('bRestore').hidden = !fs.some(function (f) { return f.hidden; }); $('bMine').hidden = !fs.some(function (f) { return f.owner; });
    var here = H.inApp && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    ['bHide', 'bRestore', 'bGuest', 'bMine', 'bDelete'].forEach(function (b) { $(b).disabled = !here; });
  }
  function act(what, name) {
    var fs = picked(); if (!fs.length) return;
    fetch('api/sessions', { method: 'POST', body: JSON.stringify({ do: what, files: fs, name: name || null }) }).then(function (r) { return r.json(); }).then(function (r) {
      say(r.changed + ' file' + (r.changed === 1 ? '' : 's') + ' changed'); ticked = {}; setTimeout(loadFiles, what === 'delete' ? 1500 : 0);
    }, function () { say('That did not work.', true); });
  }
  $('bHide').onclick = function () { act('hide'); };
  $('bRestore').onclick = function () { act('restore'); };
  $('bMine').onclick = function () { act('mine'); };
  $('bGuest').onclick = function () {
    var g = (files.guests || []);
    MyLMUHub.dialog.prompt('Give the ticked sessions to which guest?' + (g.length ? '\n\nYour guests: ' + g.join(', ') : '') + '\n\nThey show when that guest drives (guest mode); they are no longer in your data.', g[0] || '', { title: 'Give to a guest', ok: 'Give' }).then(function (n) { if (n && n.trim()) act('guest', n.trim()); });
  };
  $('bDelete').onclick = function () {
    var n = picked().length;
    MyLMUHub.dialog.confirm('They go to the Windows Recycle Bin (you can still get them back from there) and leave your data and any guest\'s.', { title: 'Delete ' + n + ' result file' + (n === 1 ? '' : 's') + '?', ok: 'Delete', danger: true }).then(function (y) { if (y) act('delete'); });
  };
  $('segShow').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); H.glide(this); show = b.getAttribute('data-v'); top();
  };
  $('mFind').oninput = function () { mFind = this.value.trim().toLowerCase(); top(); };
  function loadFiles() {
    if (!H.inApp) { $('cFiles').textContent = '-'; $('tbl').innerHTML = '<tbody><tr><td>Open this page in the app.</td></tr></tbody>'; return; }
    H.json('api/sessions').then(function (d) { files = d; card(); if (!$('p-files').hidden) render(); if (d.scanning) setTimeout(loadFiles, 1500); }, function () { $('tbl').innerHTML = '<tbody><tr><td>Could not read your sessions.</td></tr></tbody>'; $('cFiles').textContent = '-'; });
  }
  $('p-files').addEventListener('opened', top);   // the list is drawn only when you open it
  document.addEventListener('pw-names', function () { setTimeout(loadFiles, 300); });
  loadFiles();
})(window);
