/* 測試用的假 aitai：行為照 get_format_guide 的 panel 說明 */
(function () {
  var st = JSON.parse(localStorage.getItem('__fake') || '{}'), h = {}, bs = null, items = [], n = 0;
  function emit(e, d) { (h[e] || []).forEach(function (f) { f(d); }); }
  function P(v) { return Promise.resolve(v); }
  var chat = new URLSearchParams(location.search).get('chat') || 'chatA';
  var IK = '__fake_items_' + chat; try { items = JSON.parse(localStorage.getItem(IK) || '[]'); n = items.length * 2 + 100; } catch (e) {}
  setInterval(function () { localStorage.setItem(IK, JSON.stringify(items)); }, 100);
  window.__fake = { sent: [], st: st, failNext: false,
    reply: function (t, reason) { items.push({ id: 'a' + (++n), role: 'assistant', content: t }); emit('generating', { on: false }); emit('messages', { items: items.slice(-40), reason: reason || 'append' }); },
    editLast: function (t) { var i = items.length - 1; while (i >= 0 && items[i].role !== 'user') i--; if (i < 0) return; items = items.slice(0, i); items.push({ id: 'u' + (++n), role: 'user', content: t }); emit('messages', { items: items.slice(-40), reason: 'edit' }); },
    rollbackTo: function (n) { items = items.slice(0, n); emit('messages', { items: items.slice(-40), reason: 'rollback' }); }, count: function () { return items.length; },
    userType: function (t) { return window.aitai.send({ text: t, mode: 'send' }); }, emit: emit };
  window.aitai = {
    ready: function () { return P({ api: 1, card: { id: 'c1', name: 'x' }, chat: { id: chat }, user: { name: '測' }, theme: 'dark', mobile: /[?&]m=1/.test(location.search) }); },
    on: function (e, f) { (h[e] = h[e] || []).push(f); if (e === 'messages') setTimeout(function () { f({ items: items, reason: 'init' }); }, 0); },
    send: function (o) { if (window.__fake.failNext) { window.__fake.failNext = false; return P({ ok: false, error: 'busy' }); }
      return P(bs ? bs(o.text) : null).then(function (att) { window.__fake.sent.push({ text: o.text, att: att }); items.push({ id: 'u' + (++n), role: 'user', content: o.text + (att ? '\n<panel-data>\n' + att + '\n</panel-data>' : '') }); emit('generating', { on: true }); if (att) emit('attached'); return { ok: true }; }); },
    attach: function () {}, beforeSend: function (f) { bs = f; }, open: function () {}, close: function () { window.__fake.closed = (window.__fake.closed || 0) + 1; }, badge: function (b) { window.__fake.badge = b; },
    assetUrl: function (nm) { return window.__assets ? '../img/' + nm : ''; },
    /* chatStorage：每段對話自己的存檔 */
    chatStorage: (function () { var CK = '__fake_cs_' + chat, all = function () { return JSON.parse(localStorage.getItem(CK) || '{}'); }, put = function (o) { localStorage.setItem(CK, JSON.stringify(o)); };
      return { get: function (k) { var o = all(); return P(k in o ? o[k] : null); }, set: function (k, v) { var o = all(); o[k] = String(v); put(o); return P({ ok: true }); }, remove: function (k) { var o = all(); delete o[k]; put(o); return P({ ok: true }); }, keys: function () { return P(Object.keys(all())); } }; })(),
    storage: { get: function (k) { return P(k in st ? st[k] : null); }, set: function (k, v) { st[k] = String(v); localStorage.setItem('__fake', JSON.stringify(st)); return P({ ok: true }); },
      remove: function (k) { delete st[k]; localStorage.setItem('__fake', JSON.stringify(st)); return P({ ok: true }); }, keys: function () { return P(Object.keys(st)); } }
  };
})();
