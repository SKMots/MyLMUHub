// In-app dialogs instead of the browser's pop-ups (owner 2026-12-16), the look of the "What's new" window. Every one returns a Promise:
//   MyLMUHub.dialog.confirm(text, { title, ok, cancel, danger })    -> true / false
//   MyLMUHub.dialog.prompt(text, value, { title, ok })              -> the text, or null (cancelled)
//   MyLMUHub.dialog.alert(text, { title })                          -> resolves when closed
// Text is shown as text (never HTML); "\n" = a new line. Enter = OK, Esc = cancel. Draws its own style so it works on the hub pages and on the dashboard page.
(function (root) {
  'use strict';
  var P = root.MyLMUHub = root.MyLMUHub || {};
  var CSS = '.dlg-back{position:fixed;inset:0;z-index:100002;background:rgba(8,11,18,.6);display:flex;align-items:center;justify-content:center;padding:20px}' +
    '.dlg{background:var(--card,var(--panel,#232A3A));color:var(--text,#EDF1F7);border:1px solid var(--line,var(--border,#364056));border-radius:12px;width:min(480px,100%);box-shadow:0 12px 40px rgba(0,0,0,.45);font:14px/1.5 system-ui,sans-serif}' +
    '.dlg-h{padding:18px 22px 6px;font-size:18px;font-weight:700}.dlg-t{padding:4px 22px 6px;white-space:pre-wrap;color:var(--text,#EDF1F7);max-height:50vh;overflow:auto}' +
    '.dlg-i{display:block;box-sizing:border-box;width:calc(100% - 44px);margin:8px 22px 4px;padding:8px 12px;background:var(--tile,#2D3548);border:1px solid var(--line,var(--border,#364056));border-radius:8px;color:inherit;font:inherit}' +
    '.dlg-f{padding:14px 22px 18px;display:flex;justify-content:flex-end;gap:8px}.dlg-f button{font:inherit;font-weight:600;padding:8px 18px;border-radius:999px;border:1px solid var(--line,var(--border,#364056));background:var(--tile,#2D3548);color:inherit;cursor:pointer}' +
    '.dlg-f button.ok{background:var(--accent,#FF9F43);border-color:transparent;color:#1B2130}.dlg-f button.bad{background:var(--red,#E5484D);border-color:transparent;color:#fff}';
  function open(o) {
    return new Promise(function (resolve) {
      if (!document.getElementById('dlgCss')) { var st = document.createElement('style'); st.id = 'dlgCss'; st.textContent = CSS; document.head.appendChild(st); }
      var prev = document.activeElement, back = document.createElement('div'), box = document.createElement('div');
      back.className = 'dlg-back'; box.className = 'dlg'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
      var h = document.createElement('div'); h.className = 'dlg-h'; h.textContent = o.title || ''; if (o.title) box.appendChild(h);
      var t = document.createElement('div'); t.className = 'dlg-t'; t.textContent = o.text || ''; box.appendChild(t);
      var inp = null; if (o.input) { inp = document.createElement('input'); inp.className = 'dlg-i'; inp.value = o.value || ''; box.appendChild(inp); }
      var f = document.createElement('div'); f.className = 'dlg-f';
      var no = null; if (!o.noCancel) { no = document.createElement('button'); no.type = 'button'; no.textContent = o.cancel || 'Cancel'; f.appendChild(no); }
      var ok = document.createElement('button'); ok.type = 'button'; ok.className = o.danger ? 'bad' : 'ok'; ok.textContent = o.ok || 'OK'; f.appendChild(ok);
      box.appendChild(f); back.appendChild(box); document.body.appendChild(back);
      function done(v) { document.removeEventListener('keydown', key, true); back.remove(); try { prev && prev.focus && prev.focus(); } catch (e) {} resolve(v); }
      function key(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(o.input ? null : false); }
        else if (e.key === 'Enter' && e.target !== no) { e.preventDefault(); e.stopPropagation(); ok.click(); }
      }
      ok.onclick = function () { done(o.input ? inp.value : true); };
      if (no) no.onclick = function () { done(o.input ? null : false); };
      back.onmousedown = function (e) { if (e.target === back && no) no.click(); };
      document.addEventListener('keydown', key, true);
      (inp || ok).focus(); if (inp) inp.select();
    });
  }
  P.dialog = {
    confirm: function (text, o) { o = o || {}; return open({ title: o.title, text: text, ok: o.ok, cancel: o.cancel, danger: o.danger }); },
    prompt: function (text, value, o) { o = o || {}; return open({ title: o.title, text: text, input: true, value: value, ok: o.ok }); },
    alert: function (text, o) { o = o || {}; return open({ title: o.title, text: text, noCancel: true }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
