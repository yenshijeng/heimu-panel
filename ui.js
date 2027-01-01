/* 黑木村 領主帳本 介面 ui.js */
(function () {
'use strict';
var C = window.HMCore, UIVER = '3.1.0';
var AIT = (typeof window.aitai === 'object' && window.aitai) || null; /* 在「想見你」的互動面板裡 */
var BUILD = window.HM_BUILD || 'dev';
/* 想見你的存檔：
 * 進度（存檔、復原、退回快照、劇情、晨報）整包放 aitai.chatStorage 的 hm:c:<對話 id>，只屬於這段對話；開新對話時平台會整包複製並換掉對話與訊息 id，所以 id 一律原樣存。
 * aitai.storage 只放 hm:idx：各段對話的精簡進度（存檔碼），給「帶著別段對話的進度繼續」用。3.0.1 以前的 hm:c:* 舊進度留著不刪。 */
function aitStore() {
  var CS = AIT.chatStorage || AIT.storage, GAP = 700, KEEP = 8; /* 平台每分鐘最多寫 120 次 */
  var mem = {}, chat = '', timer = 0, last = 0, hurry = false, writing = false, again = 0, fails = 0, K = { mode: 'aitai', onError: null, lastError: null, others: [] };
  function key() { return 'hm:c:' + chat; }
  /* 平常一有變動就寫，連點時每 0.7 秒合成一筆；會送訊息的行動用 K.now() 立刻寫。一次只寫一筆，途中又有變動就接著寫最新的 */
  function flushNow() {
    if (timer) { clearTimeout(timer); timer = 0; } var h = hurry; hurry = false; if (!chat) return; if (writing) { again = again === 2 || h ? 2 : 1; return; }
    writing = true; last = Date.now(); var over = false, guard = setTimeout(function () { fail('平台沒有回應'); next(); }, 5000); /* 沒回應當成沒存到，不卡住後面的存檔 */
    function next() { if (over) return; over = true; clearTimeout(guard); writing = false; var g = again; again = 0; if (g === 2) K.now(); else if (g) soon(); }
    function fail(m) { /* 存不進去就再試，連續兩次才告訴玩家 */
      fails++; K.lastError = { msg: m || '存不進去' }; if (fails >= 2 && K.onError) K.onError(K.lastError); setTimeout(soon, fails > 3 ? 30000 : 3000);
    }
    CS.set(key(), JSON.stringify(mem)).then(function (r) { if (r && r.ok === false) fail(r.error); else { if (fails >= 2 && K.onError) K.onError(null); fails = 0; } next(); }, function (e) { fail(e && e.message); next(); });
  }
  function soon() {
    if (hurry) return; if (writing) { again = again || 1; return; } var w = last + GAP - Date.now();
    if (w <= 0) { if (timer) clearTimeout(timer); timer = 0; K.now(); } else if (!timer) timer = setTimeout(flushNow, w);
  }
  K.now = function () { if (!hurry) { hurry = true; Promise.resolve().then(flushNow); } };
  K.get = function (k) { return k in mem ? mem[k] : null; };
  K.set = function (k, v) { if (k.indexOf('bak.') === 0) k = 'bak'; mem[k] = String(v); soon(); };
  K.del = function (k) { delete mem[k]; if (k === 'save') K.note(null); soon(); };
  window.addEventListener('pagehide', function () { if (timer) flushNow(); });

  /* ---- 各段對話的精簡進度 ---- */
  function entry(id, s) { return { id: id, n: s.lord.name, c: s.lord.cls, d: s.day, t: s.tier, s: C.packSave(s) }; }
  function parseList(ix) { var l = []; try { l = JSON.parse(ix) || []; } catch (e) {} return Array.isArray(l) ? l : []; }
  function idOf(x) { return typeof x === 'string' ? x : x && x.id; }
  function lim(p) { return Promise.race([p, new Promise(function (ok, no) { setTimeout(no, 5000); })]); }
  var chain = Promise.resolve(), noteT = 0, noteS = null, noteCode = '', noteDay = -1;
  function writeNote() {
    noteT = 0; var e = noteS; chain = chain.then(function () { return lim(AIT.storage.get('hm:idx')); }).then(function (ix) { /* 先讀最新的再改，不蓋掉別段對話剛寫的 */
      var l = parseList(ix).filter(function (x) { return idOf(x) !== chat; }); if (e) l.push(e); return lim(AIT.storage.set('hm:idx', JSON.stringify(l.slice(-KEEP))));
    }).then(null, function () {});
  }
  K.note = function (s) {
    if (!chat) return; var e = s && s.lord ? entry(chat, s) : null, code = e ? e.s.replace(/^\[1,\d+,/, '') : ''; if (code === noteCode) return;
    var day = e ? e.d : -1; noteCode = code; noteS = e; if (noteT) clearTimeout(noteT);
    if (day !== noteDay) { noteDay = day; writeNote(); } else noteT = setTimeout(writeNote, 5000);
  };

  /* 這段對話在共用空間的舊進度，第一次打開時抄過來；抄過就記 moved，重開一局後不會又抄回來 */
  function load() {
    return CS.get(key()).then(function (raw) {
      if (raw !== null && raw !== undefined || CS === AIT.storage) return raw;
      return CS.get('moved').then(function (mv) {
        if (mv) return null;
        return AIT.storage.get(key()).then(function (old) {
          if (old === null || old === undefined) return CS.set('moved', '1').then(function () { return null; });
          return CS.set(key(), old).then(function (r) { if (r && r.ok === false) return old; return CS.set('moved', '1').then(function () { return old; }); });
        });
      });
    });
  }
  K.ready = AIT.ready().then(function (info) {
    K.info = info; chat = (info && info.chat && info.chat.id) || 'x';
    return load().then(function (raw) {
      try { if (raw) mem = JSON.parse(raw) || {}; } catch (e) { mem = {}; }
      return AIT.storage.get('hm:idx');
    }).then(function (ix) {
      var l = parseList(ix), conv = false;
      return Promise.all(l.map(function (x) { /* 舊版清單只有對話 id：從舊進度換算成精簡進度 */
        if (typeof x !== 'string') return x; conv = true;
        return AIT.storage.get('hm:c:' + x).then(function (v) { try { var sv = JSON.parse(JSON.parse(v).save); return sv.v === 2 && sv.lord ? entry(x, C.migrate(sv)) : null; } catch (e) { return null; } });
      })).then(function (l2) {
        l2 = l2.filter(function (x) { return x && x.id && x.s; });
        K.others = l2.filter(function (x) { return x.id !== chat; }).map(function (x) { return { code: x.s, day: x.d, name: x.n, cls: x.c, tier: x.t }; }).sort(function (x, y) { return y.day - x.day; });
        if (conv) return AIT.storage.set('hm:idx', JSON.stringify(l2.slice(-KEEP)));
      });
    }).then(function () { return K; });
  });
  return K;
}
var KS = AIT ? aitStore() : LTStore.create('heimu');
var EMB = !AIT && window.parent !== window;
function IMG(name) { if (!AIT) return 'img/' + name + '.webp'; try { return AIT.assetUrl(name + '.webp') || ''; } catch (e) { return ''; } }
var pendingAttach = null, unsent = null, diag = { items: 0, attach: false, hms: false };
function bare(block) { return String(block || '').replace('[[HMS]]\n', '').replace('\n[[/HMS]]', ''); }
var DEBUG = /[?&]debug=1/.test(location.search);
var early = []; function earlyMsg(e) { early.push(e); } window.addEventListener('message', earlyMsg);

var S = null, story = [], tab = 'story', busy = false, toastT = 0, modal = null, storeErr = '', draft = '', scrollStory = true, lastRep = null, buyN = 1, talkWho = 'lilith', nameIn = '', clsIn = 'warrior';
var app = document.getElementById('app');
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function J(k) { var v = KS.get(k); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
function R(x) { return Math.round(x); }

/* ---------- 存檔 ---------- */
function save() { if (S) { KS.set('save', JSON.stringify(S)); if (AIT) KS.note(S); } KS.set('story', JSON.stringify(story.slice(-12))); if (lastRep) KS.set('rep', JSON.stringify(lastRep)); }
var preSnap = null;
function pushUndo() { var u = J('undo') || []; if (!(S && S.card)) preSnap = JSON.stringify(S); u.push(JSON.stringify(S)); KS.set('undo', JSON.stringify(u.slice(-5))); }
function undo() { var u = J('undo') || []; if (!u.length) { toast('沒有可以復原的步驟'); return; } S = JSON.parse(u.pop()); KS.set('undo', JSON.stringify(u)); save(); toast('已復原上一步（已送給 AI 的訊息不會收回，必要時請在聊天裡重說）'); render(); arm(); }
KS.onError = function (e) { storeErr = !e ? '' : '存檔寫入失敗（' + e.msg + '），請到「紀錄」頁匯出備份'; render(); };

/* ---------- 與載入器溝通 ---------- */
function post(m) { if (!EMB) return; try { window.parent.postMessage(Object.assign({ hm: 1 }, m), '*'); } catch (e) {} }
function arm() { if (AIT) { try { var fcb = S && C.raidForecast(S); AIT.badge(S ? { label: '第' + S.day + '天' + (fcb && fcb.known ? (fcb.in === 0 ? '・今晚來襲' : (fcb.horde ? '・獸潮' : '・魔獸') + fcb.in + '天後') : ''), count: S.ap } : { label: '領主帳本', count: 0 }); } catch (e) {} return; } if (S) post({ t: 'arm', obj: '\n' + C.stateBlock(S, { digest: S.pending }), tail: '' }); else post({ t: 'arm', off: true }); post({ t: 'hint', s: S ? '第' + S.day + '天' : '開始' }); }
function sendToAI(text, shown) {
  storyPush({ k: 'me', t: shown || text.split('\n')[0] });
  if (AIT) { /* 玩家看到的只有行動句；帳本經 beforeSend 附在後面，AI 看到的是 <panel-data> */
    var cut = text.indexOf('\n[[HMS]]'), line = cut >= 0 ? text.slice(0, cut) : text, block = cut >= 0 ? bare(text.slice(cut + 1)) : null;
    var pre = preSnap; preSnap = null; aitSend(line, block, pre);
  }
  else if (EMB) { post({ t: 'fill', text: text, send: true, keep: true }); busy = true; }
  else storyPush({ k: 'sys', t: '（獨立開啟：這則訊息沒有送給 AI）' });
  if (window.innerWidth < 900) tab = 'story'; mapSel = '';
  save(); render();
}
/* 每次會送訊息的行動，把「行動前的帳本」綁在那則玩家訊息上；對話回溯時照著退回 */
function snapAdd(pre) { var a = J('snaps') || []; a = a.filter(function (x) { return x.id; }); a.push({ id: '', s: pre }); KS.set('snaps', JSON.stringify(a.slice(-12))); }
function snapDropPending() { var a = (J('snaps') || []).filter(function (x) { return x.id; }); KS.set('snaps', JSON.stringify(a)); }
var lastItems = [];
function codeIn(items) { for (var i = items.length - 1; i >= 0; i--) { if (items[i].role !== 'user') continue; var m = /【存檔】(\[[^\n]*\])/.exec(items[i].content || ''); if (m) return C.unpackSave(m[1]); } return null; }
function snapSync(items, reason) {
  var a = J('snaps') || []; if (!a.length || !items.length) return;   /* 一則訊息都沒有時不判斷，免得一打開就退回起點 */
  var ids = {}, lastUser = null; items.forEach(function (m) { ids[m.id] = 1; if (m.role === 'user') lastUser = m; });
  var pend = a[a.length - 1].id ? null : a[a.length - 1];
  if (pend) { /* 剛送出的那則：綁上訊息編號 */
    if (lastUser && !a.some(function (x) { return x.id === lastUser.id; }) && (reason === 'append' || reason === 'init')) { pend.id = lastUser.id; KS.set('snaps', JSON.stringify(a)); }
    return;
  }
  var k = -1; for (var i = a.length - 1; i >= 0; i--) if (ids[a[i].id]) { k = i; break; }
  if (k === a.length - 1) return;                      /* 最新的行動還在，沒有回溯 */
  if (reason === 'edit' && k === a.length - 2 && lastUser && !a.some(function (x) { return x.id === lastUser.id; })) {
    a[a.length - 1].id = lastUser.id; KS.set('snaps', JSON.stringify(a)); return; /* 玩家改寫了最後一則行動：訊息換了編號，帳本不退 */
  }
  if (k < 0 && items.length >= 40) return;             /* 行動都在 40 則以外，無法判斷，不動 */
  var back = a[k + 1], u = J('undo') || [], fromChat = k < 0 ? codeIn(items) : null; /* 回溯得比快照還深：改用對話裡最後一則的存檔碼 */
  if (fromChat) back = { s: JSON.stringify(fromChat) };
  if (S) { u.push(JSON.stringify(S)); KS.set('undo', JSON.stringify(u.slice(-5))); }
  var old = JSON.parse(back.s); S = old ? C.migrate(old) : null; story = []; lastRep = null; unsent = null; mapSel = '';
  KS.set('snaps', JSON.stringify(a.slice(0, k + 1))); if (S) save(); else { KS.del('save'); KS.set('story', '[]'); }
  toast(S ? '對話回到了前面，帳本跟著退回第 ' + S.day + ' 天（按「復原上一步」可以取消）' : '對話回到了開局之前，請重新建立角色'); arm(); render();
}
function aitSend(line, block, pre) {
  pendingAttach = block; busy = true; unsent = null; if (pre != null) snapAdd(pre); KS.now();
  var pre0 = pre;
  AIT.send({ text: line, mode: 'send' }).then(function (r) {
    if (r && r.ok) return;
    snapDropPending();
    pendingAttach = null; busy = false; unsent = { line: line, block: block, pre: pre0 };
    toast('這則沒有送出去（' + ((r && r.error) || '平台忙碌') + '）。帳本已經記好了，到「劇情」頁按「重送」就好'); render();
  });
}
function aitInit() {
  AIT.beforeSend(function () {
    if (!S) { pendingAttach = null; return null; }
    KS.now(); S.seq = (S.seq || 0) + 1; var code = '【存檔】' + C.packSave(S) + '\n'; /* 很短的存檔碼跟著每則訊息走，面板存檔不見時可以從對話讀回來 */
    if (pendingAttach) { var b = pendingAttach; pendingAttach = null; save(); return code + b; }
    var dg = S.pending.slice(); S.pending = []; save(); return code + bare(C.stateBlock(S, { digest: dg }));
  });
  AIT.on('generating', function (d) { busy = !!(d && d.on); render(); });
  AIT.on('visibility', function (d) { if (d && d.open) render(); });
  AIT.on('messages', function (d) {
    var items = (d && d.items) || [], last = items[items.length - 1];
    diag.items = items.length; diag.attach = items.some(function (m) { return m.role === 'user' && /panel-data|【帳本】/.test(m.content || ''); });
    diag.hms = items.some(function (m) { return m.role === 'user' && /【帳本】/.test(m.content || ''); });
    lastItems = items; snapSync(items, d && d.reason);
    if (!S && !KS.get('fresh')) { var rb = codeIn(items); if (rb) { S = rb; if (KS.info && KS.info.chat) S.convId = KS.info.chat.id; save(); arm(); toast('面板的存檔不在，已從對話紀錄重建到第 ' + S.day + ' 天'); } }
    if (!S) return;
    /* 劇情欄直接照對話最近幾則重建：回溯、重新生成、換裝置都不會對不上 */
    var st2 = []; items.slice(-8).forEach(function (m) {
      var txt = String(m.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<panel-data>[\s\S]*?<\/panel-data>/g, '').replace(/<state>[\s\S]*?<\/state>/g, '');
      if (m.role === 'user') { var u1 = txt.trim().split('\n')[0]; if (u1) st2.push({ k: 'me', t: u1.slice(0, 200) }); return; }
      var bl = []; txt.split(/\n+/).forEach(function (l) {
        l = l.replace(/\*\*/g, '').replace(/<[^>]+>/g, '').trim(); if (!l) return;
        bl.push({ k: /^【第\s*\d+\s*天/.test(l) ? 'st' : (/^【[^】\n]{1,8}】\s*[「『]/.test(l) || /^[「『]/.test(l)) ? 'd' : 'p', t: l }); });
      if (bl.length) st2.push({ k: 'ai', blocks: bl });
    });
    if (JSON.stringify(st2) !== JSON.stringify(story)) { story = st2; scrollStory = true; save(); }
    render();
  });
}
function onHost(e) {
  var d = e.data; if (!d || d.hm !== 1) return;
  if (d.t === 'busy') { busy = !!d.on; render(); }
  else if (d.t === 'fillres') { if (d.s && d.s.indexOf('已送出') < 0) toast(d.s); }
  else if (d.t === 'consumed') { if (S) { S.pending = []; save(); } }
  else if (d.t === 'conv') onConv(d.id, d.u);
  else if (d.t === 'story') onStory(d);
  else if (DEBUG && d.t === 'tap') { var el = document.querySelectorAll(d.sel)[d.i || 0]; if (el) el.click(); post({ t: 'dbg', ok: !!el, sel: d.sel }); }
  else if (DEBUG && d.t === 'peek') post({ t: 'dbg', text: app.innerText.slice(0, d.n || 4000), state: S });
}
function onConv(id, u) {
  if (AIT || !S || !id) return;
  if (!S.convId) { S.convId = id; save(); return; }
  if (S.convId === id) return;
  if (u > 0) { S.convId = id; save(); return; }
  showModal('這是一段新的對話', '<p>帳本裡有第 ' + S.day + ' 天的進度。要帶著進度繼續，還是重新開始？</p>', [
    ['接續進度', function () { S.convId = id; save(); closeModal(); sendToAI('【接續進度】我翻開領主帳本，接著之前的日子繼續。\n' + C.stateBlock(S, { digest: S.log.slice(-6) }), '【接續進度】'); }],
    ['重新開始', function () { KS.set('bak.' + Date.now(), JSON.stringify(S)); S = null; story = []; KS.del('save'); KS.del('undo'); closeModal(); render(); arm(); }]
  ]);
}

/* ---------- 劇情 ---------- */
function storyPush(e0) { if (AIT) { if (e0 && e0.k === 'me') { story.push(e0); scrollStory = true; } return; } return storyPush0.apply(null, arguments); }
function storyPush0(x) { story.push(x); if (story.length > 12) story = story.slice(-12); scrollStory = true; }
function blocksText(bl) { return bl.map(function (b) { return (b.k === 'btn' ? b.s : b.t || '') + '\u0001'; }).join(''); }
function onStory(d) {
  var bl = (d.blocks || []).filter(function (b) { var t = (b.t || '').trim(); if (b.k === 'btn') return true;
    return !(/^(正在回覆|思考中|思考過程)[.…]*/.test(t) || /^\d+\s*chars$/i.test(t) || t.indexOf('已附領主帳本') >= 0 || (t.length <= 2 && !/[\u4e00-\u9fffA-Za-z0-9]/.test(t)) || b.k === 'col'); });
  bl.forEach(function (b) { if (b.k === 'p' && /^【第\s*\d+\s*天[｜|]/.test(b.t)) b.k = 'st'; });
  if (!bl.length) return;
  var last = story[story.length - 1];
  /* 兩則 AI 回覆之間一定隔著玩家的行動；所以最後一筆已經是 AI 時，新的內容就是同一則（串流中或重新生成），原地更新 */
  if (last && last.k === 'ai') { if (blocksText(last.blocks) !== blocksText(bl)) { last.blocks = bl; scrollStory = true; save(); } if (!d.busy) busy = false; render(); return; }
  if (!story.some(function (x) { return x.k === 'me'; })) return; /* 還沒有任何行動：聊天頁上的是開場白或別局的舊回覆，不收 */
  var prev = story.filter(function (x) { return x.k === 'ai'; }).pop();
  if (prev && blocksText(prev.blocks) === blocksText(bl)) return; /* 重新整理時載入器重送的舊回覆 */
  storyPush({ k: 'ai', blocks: bl }); if (!d.busy) busy = false; save(); render();
}

/* ---------- 操作 ---------- */
function doAct(a) {
  if (busy) { toast('AI 還在回覆，等一下'); return false; }
  var snap = JSON.stringify(S), pre = S.pending.slice(), r = C.act(S, a);
  if (r.err) { toast(r.err); return false; }
  var u = J('undo') || []; u.push(snap); KS.set('undo', JSON.stringify(u.slice(-5))); preSnap = snap;
  if (r.silent) { tab = 'village'; save(); render(); arm(); return true; }
  S.pending = [];
  sendToAI(r.text + '\n' + C.stateBlock(S, { result: r.result, digest: pre }), r.text);
  storyPush({ k: 'res', t: r.result }); save(); render(); arm(); return true;
}
function finishWith(r) { /* 出獵回村、巡視決定：結果已入帳，交給 AI 演出 */
  if (r.err) { toast(r.err); return; }
  var pre = S.pending.slice(0, -1); S.pending = [];
  sendToAI(r.text + '\n' + C.stateBlock(S, { result: r.result, digest: pre }), r.text);
  storyPush({ k: 'res', t: r.result.split('過程：')[0] }); if (window.innerWidth >= 900) tab = 'village'; save(); render(); arm();
}
function pageCard() {
  var cd = C.cardById(S.card), h = '<div class="card"><h3>巡視・' + esc(cd.place) + '</h3><p>' + esc(cd.t) + '</p>';
  cd.o.forEach(function (o, i) { var e = C.cardOptionCheck(S, o); h += '<div class="bld"><div><b>' + esc(o.n) + '</b><br><span class="muted">' + esc(o.r) + '</span>' + (e ? '<br><span class="warn">' + e + '</span>' : '') + '</div>' + btn('card', '就這麼辦', !!e || busy, '', ' data-i="' + i + '"') + '</div>'; });
  return h + '</div>';
}
function doPetition() { /* 請勘前先提醒：獸潮會跟著來 */
  var need = Math.ceil(C.CFG.horde.str * 1.2), d = C.defense(S) + C.CFG.brace;
  showModal('請王都派人勘定？', '<p>用掉鐵 ' + C.CFG.town.iron + '。' + C.CFG.horde.wait + ' 天後的夜裡獸潮會來，防禦要 ' + need + '。</p><p class="' + (d < need ? 'warn' : 'muted') + '">現在的防禦加上備戰是 ' + d + (d < need ? '，還不夠。守不住會損失兩成物資，' + C.CFG.horde.again + ' 天後再來一次。' : '，守得住。') + '</p>', [['送出請勘的信', function () { closeModal(); doAct({ k: 'petition' }); }], ['再準備一下', closeModal]]);
}
function endDay() {
  if (busy) { toast('AI 還在回覆，等一下'); return; }
  function go() { closeModal(); pushUndo(); var wasTut = S.tut >= 0; if (wasTut) S.tut = -1; var rep = C.endDay(S); if (wasTut) storyPush({ k: 'sys', t: '教學結束。魔獸第 7 天第一次來襲，晨報會提前預告；升格條件列在「村莊」頁。' }); lastRep = rep; sendToAI(C.dayEndMessage(S, rep), '【日結】第 ' + rep.day + ' 天結束'); storyPush({ k: 'res', t: rep.lines.concat(rep.morning).join('\n') }); tab = window.innerWidth < 760 ? 'story' : 'map'; mapSel = ''; mapFold = false; save(); render(); arm(); }
  var warn = [];
  if (S.ap > 0) warn.push('還有 ' + S.ap + ' 個行動點沒用');
  if (C.idle(S) > 0) warn.push('有 ' + C.idle(S) + ' 人沒派工');
  if (S.q.length && S.assign.build < C.buildNeed(S)) warn.push('工地人手不足，工程會變慢或停工');
  if (C.raidOn(S, S.day) && !S.braced) warn.push(S.horde ? '今晚獸潮會來，你還沒備戰' : '今晚有襲擊，你還沒備戰');
  if (warn.length) showModal('要結束這一天嗎？', '<ul><li>' + warn.map(esc).join('</li><li>') + '</li></ul>', [['結束這一天', go], ['再想想', closeModal]]); else go();
}
function free(fn) { pushUndo(); var r = fn(); if (r && r.err) { toast(r.err); var u = J('undo') || []; u.pop(); KS.set('undo', JSON.stringify(u)); } save(); render(); arm(); }

/* ---------- 畫面 ---------- */
function toast(t) { var el = document.getElementById('toast'); el.textContent = t; el.className = 'on'; clearTimeout(toastT); toastT = setTimeout(function () { el.className = ''; }, 3200); }
function showModal(title, body, buttons) { modal = { title: title, body: body, buttons: buttons }; render(); }
function closeModal() { modal = null; render(); }
function btn(a, label, dis, cls, extra) { return '<button data-a="' + a + '"' + (extra || '') + (dis ? ' disabled' : '') + ' class="' + (cls || '') + '">' + label + '</button>'; }

function viewNew() {
  return '<div class="card"><h2>黑木村・領主帳本</h2><p class="muted">你是新上任的領主。每天決定誰去做什麼，在魔獸潮之前把村子撐成聚落。</p>' +
    '<label>領主的名字<input id="nm" maxlength="12" value="' + esc(nameIn) + '" placeholder="領主"></label>' +
    '<div class="cls">' + Object.keys(C.CLASSES).map(function (k) { var c = C.CLASSES[k]; return '<button data-a="cls" data-k="' + k + '" class="' + (clsIn === k ? 'sel' : '') + '"><b>' + c.n + '</b><small>' + c.d + '</small></button>'; }).join('') + '</div>' +
    btn('start', '開始第一天', false, 'pri') + '</div>' +
    (AIT && KS.others && KS.others.length ? '<div class="card"><h3>帶著別段對話的進度繼續</h3><p class="muted">會把那段對話的帳本複製到這裡，原本那段不受影響。</p><div class="row">' + KS.others.slice(0, 5).map(function (o, i) { return '<button data-a="carry" data-i="' + i + '">' + esc(o.name) + '（' + C.CLASSES[o.cls].n + '）<small>第 ' + o.day + ' 天・' + C.TIER[o.tier] + '</small></button>'; }).join('') + '</div></div>' : '');
}
var TUT = ['【教學 1/5】點地圖上的農田、伐木場或採石場，看看人手：人不夠分，這是每天最重要的決定。派工不花行動點。',
  '【教學 2/5】點地圖上寫著「＋ 房屋」的空地，開工蓋一座房屋。住房滿了就不會有新的人來。',
  '【教學 3/5】點村長屋、鐵匠鋪這些建築，裡面會列出在那裡的人；「找他談談」花 1 行動點。',
  '【教學 4/5】點地圖右邊的「森林邊緣」親自出獵（1 行動點）。結果當場擲骰決定，再由劇情演出來。',
  '【教學 5/5】剩下的行動點可以到「村務」巡視村子，或點施工中的工地親自監工。都做完就按「結束這一天」。'];
function tutBar() { return S.tut >= 0 && TUT[S.tut] ? '<div class="tut"><span>' + TUT[S.tut] + '</span><button data-a="tutskip">跳過教學</button></div>' : ''; }
function nextBar() {
  if (S.tut >= 0 || S.hunt || S.card) return '';
  var fc = C.raidForecast(S), miss = C.gateMiss(S), idle = C.idle(S), t;
  if (fc && fc.known && fc.need && C.defense(S) < fc.need) t = raidTxt(fc) + '，防禦 ' + C.defense(S) + '，要 ' + fc.need + ' 才守得住：' + (S.tier < 1 ? '把民兵練滿、升級柵欄' : '升級防禦建築、派艾莉西亞或山姆守東村口') + '，當天記得到東村口備戰。';
  else if (idle > 0) t = '還有 ' + idle + ' 個人沒有工作，到「派工」安排。';
  else if (C.slots(S, 'sheep') > 0 && !S.assign.sheep && C.production(S).food < C.production(S).eat) t = '糧食入不敷出，而羊圈沒人顧：到「派工」調人過去。';
  else if (S.caravan && S.has.market && S.trades < 1 && !S.caravan.met && S.tier < 1) t = '商隊在西村口：有市集了，去接待一次就算完成「市集交易」。';
  else if (S.tier >= 2) t = '黑木村已經是鎮了。日子照常過：顧好糧食，守住每一次魔獸來襲。';
  else if (S.horde) t = raidTxt(fc) + '，守住就升格為鎮。趁現在把防禦補高，當天到東村口備戰。';
  else if (!miss.length) t = S.tier ? '條件都齊了，到「村務」請王都派人勘定。先確定防禦夠高，獸潮會跟著來。' : '條件都齊了，到「村務」宣布升格。';
  else if (S.ap < 1) t = '今天的行動用完了，到「村務」結束這一天。離' + C.TIER[S.tier + 1] + '還差：' + miss.slice(0, 2).join('、') + (miss.length > 2 ? ' 等 ' + miss.length + ' 項' : '') + '。';
  else t = '離' + C.TIER[S.tier + 1] + '還差：' + miss.slice(0, 3).join('、') + (miss.length > 3 ? ' 等 ' + miss.length + ' 項' : '') + '。';
  return '<div class="tut next"><span><b>下一步</b>　' + esc(t) + '</span></div>';
}
function raidTxt(fc) { return (fc.horde ? '獸潮' : '魔獸') + (fc.in === 0 ? '今晚' : fc.in + ' 天後') + '來襲'; }
function face(id) { return IMG('p_' + id) ? '<img class="fmini" src="' + IMG('p_' + id) + '" alt="" onerror="this.remove()">' : ''; } /* 人名旁的小頭像 */
function capWhy() { var h = C.housing(S), w = C.wellCap(S); return w < h ? '水井' : '住房'; } /* 人口上限現在是被誰卡住 */
function topBar() {
  var r = S.res, fc = C.raidForecast(S), ap = ''; for (var i = 0; i < C.CFG.ap; i++) ap += i < S.ap ? '●' : '○';
  return '<div class="top"><b>第 ' + S.day + ' 天</b><span class="ap" title="行動點">' + ap + '</span><span>糧 ' + R(r.food) + '</span><span>木 ' + R(r.wood) + '</span><span>石 ' + R(r.stone) + '</span><span>鐵 ' + R(r.iron) + '</span><span>素材 ' + r.mats + '</span><span>人口 ' + S.pop + '/' + C.popCap(S) + (S.pop >= C.popCap(S) - 2 ? '<small class="' + (S.pop >= C.popCap(S) ? 'warn' : 'muted') + '"> ' + capWhy() + '上限</small>' : '') + '</span><span>防禦 ' + C.defense(S, true) + '</span>' +
    (fc && fc.known ? '<span class="warn">' + raidTxt(fc) + (fc.need ? '（要 ' + fc.need + '）' : '') + '</span>' : '') + '</div>';
}
function pageStory() {
  var h = '<div class="story" id="story">';
  if (!story.length) h += '<p class="muted">還沒有劇情。點地圖上的建築做一件事，或直接在下面的輸入框打字。</p>';
  story.forEach(function (x) {
    if (x.k === 'me') h += '<div class="me">' + esc(x.t) + '</div>';
    else if (x.k === 'res') h += '<div class="res">' + esc(x.t).replace(/\n/g, '<br>') + '</div>';
    else if (x.k === 'sys') h += '<div class="muted">' + esc(x.t) + '</div>';
    else x.blocks.forEach(function (b) {
      if (b.k === 'st') h += '<div class="st">' + esc(b.t) + '</div>'; else if (b.k === 'd') h += '<p class="d">' + esc(b.t).replace(/\n/g, '<br>') + '</p>';
      else if (b.k === 'btn') h += '<button class="opt" data-a="opt" data-s="' + esc(b.s) + '"' + (busy ? ' disabled' : '') + '>' + esc(b.t) + '</button>';
      else if (b.k === 'hr') h += '<hr>'; else if (b.k === 'p') h += '<p>' + esc(b.t).replace(/\n/g, '<br>') + '</p>';
    });
  });
  if (unsent && !busy) h += '<div class="row">' + btn('resend', '重送上一則', false, 'pri') + '</div>';
  if (busy) h += '<p class="muted">AI 回覆中…</p>';
  h += '</div>'; if (AIT) return h;
  h += '<div class="say"><textarea id="say" rows="2" placeholder="想說的話或想做的描寫（數字與物資只認帳本）">' + esc(draft) + '</textarea>' + btn('say', '送出', busy, 'pri') + '</div>';
  return h;
}
var ironN = 0;
function caravanUI(cls) { /* 接待商隊：收留幾個人、用糧食換幾個鐵，一次送出 */
  var left = S.caravan.offer - S.caravan.bought, bm = C.buyMax(S), im = C.barterMax(S), i, ns = [], is = [0], bf = C.CFG.barter.food;
  for (i = 0; i <= left; i++) ns.push(i); for (i = 2; i <= C.CFG.barter.max - (S.caravan.iron || 0); i += 2) is.push(i);
  return '<span class="grp cv">' + btn('caravan', '接待商隊' + (S.caravan.met ? '（已接待）' : '<small>1 點</small>'), busy || (!S.caravan.met && S.ap < 1), cls) +
    (left > 0 ? '<select id="buyn">' + ns.map(function (n) { return '<option value="' + n + '"' + (n === Math.min(buyN, left, bm.n) ? ' selected' : '') + (n > bm.n ? ' disabled' : '') + '>' + (n ? '收留 ' + n + ' 人（安家糧 ' + n * C.CFG.settle.food + '）' + (n > bm.n ? '辦不到' : '') : '只接待，不收留') + '</option>'; }).join('') + '</select>' : '') +
    (S.has.market2 && is.length > 1 ? '<select id="ironn">' + is.map(function (n) { return '<option value="' + n + '"' + (n === Math.min(ironN, im - im % 2) ? ' selected' : '') + (n > im ? ' disabled' : '') + '>' + (n ? '用糧 ' + n * bf + ' 換鐵 ' + n + (n > im ? '（糧不夠）' : '') : '不換鐵') + '</option>'; }).join('') + '</select>' : '') +
    (left > 0 && bm.why ? '<small class="warn" style="display:block;margin-top:4px">' + bm.why + '</small>' : '') + '</span>';
}
function pageVillage() {
  var h = '', miss = C.gateMiss(S), fc = C.raidForecast(S), pn = C.planNet(S);
  if (lastRep && lastRep.day === S.day - 1) h += '<div class="card"><h3>晨報</h3><ul><li>' + lastRep.lines.concat(lastRep.morning).map(esc).join('</li><li>') + '</li></ul></div>';
  h += '<div class="card"><h3>今天要做什麼（行動點 ' + S.ap + '/' + C.CFG.ap + '）</h3><div class="acts">';
  h += '<span class="grp"><select id="who">' + C.foremen(S).map(function (f) { var away = C.POSTS[S.post[f.id]].away || S.hurt[f.id] > 0; return '<option value="' + f.id + '"' + (away ? ' disabled' : '') + (f.id === talkWho ? ' selected' : '') + '>' + f.n + '（' + f.role + '｜' + C.placeOf(S, f.id) + '）</option>'; }).join('') + '</select>' + btn('talk', '找他談談<small>1 點</small>', busy || S.ap < 1) + '</span>';
  h += btn('hunt', '親自出獵・邊緣<small>1 點</small>', busy || S.ap < 1 || S.lord.hurt > 0, '', ' data-z="edge"');
  h += btn('hunt', '親自出獵・中層<small>2 點' + (S.has.hut2 ? '' : '｜要獵人小屋 Lv2') + '</small>', busy || S.ap < 2 || !S.has.hut2 || S.lord.hurt > 0, '', ' data-z="mid"');
  h += btn('patrol', '巡視村子<small>1 點｜會遇到要你決定的事</small>', busy || S.ap < 1);
  if (S.caravan) h += caravanUI('');
  if (C.raidOn(S, S.day)) h += btn('brace', S.braced ? '已在備戰' : '到東村口備戰<small>1 點｜防禦 +' + C.CFG.brace + '</small>', busy || S.braced || S.ap < 1, 'warnb');
  h += '</div><div class="row">' + btn('end', '結束這一天', busy, 'pri') + '</div></div>';
  var lack = miss.length ? '<p class="muted">還缺：</p><ul class="miss"><li>' + miss.map(esc).join('</li><li>') + '</li></ul>' : '<p>條件都滿了。</p>';
  if (S.tier < 1) h += '<div class="card"><h3>升格為聚落</h3>' + lack + btn('promote', '宣布升格', busy || miss.length > 0, 'pri') + '</div>';
  else if (S.tier < 2) h += '<div class="card"><h3>升格為鎮</h3>' + (S.horde ? '<p>勘定官在路上。<span class="warn">' + raidTxt(fc) + '</span>，守住就升格為鎮' + (S.horde.n > 1 ? '（第 ' + S.horde.n + ' 次）' : '') + '。</p>' : lack + '<p class="muted">請勘後第 ' + C.CFG.horde.wait + ' 天夜裡會有獸潮（強度 ' + C.CFG.horde.str + '，防禦要 ' + Math.ceil(C.CFG.horde.str * 1.2) + '），守住才升格。</p>' + btn('petition', '請王都派人勘定', busy || miss.length > 0, 'pri')) + '</div>';
  else h += '<div class="card"><h3>黑木鎮</h3><p>王都的文書寫著：黑木鎮。往後的日子還是要自己守。</p></div>';
  h += '<div class="card"><h3>預估</h3><p>今晚糧食淨變化約 ' + (pn >= 0 ? '+' : '') + R(pn) + (S.tier < 1 ? '（要連續 ' + C.CFG.gate.surplusDays + ' 天 ≥ +' + C.CFG.gate.surplus + '，目前 ' + S.run + ' 天）' : '') + '</p>' +
    '<p>' + (fc ? (fc.known ? raidTxt(fc) + (fc.str ? '，強度 ' + fc.str + '，防禦要 ' + fc.need + '（現在 ' + C.defense(S, true) + '）' : '，強度不明（蓋瞭望塔才看得到）') : '東邊林子目前安靜') : '') + '</p></div>';
  return h;
}
function pageWork() {
  var h = '<div class="card"><h3>派工（可派 ' + C.labor(S) + ' 人，閒置 ' + C.idle(S) + '）</h3>', p = C.production(S);
  var rows = [['farm', '農田', '糧食（含採集、羊圈）+' + R(p.food) + '，全村每天吃 ' + R(p.eat)], ['lumber', '伐木場', '木柴 +' + R(p.wood)], ['quarry', '採石場', '石頭 +' + R(p.stone)], ['sheep', '羊圈', S.assign.sheep ? '糧食與毛皮' : '沒人顧'], ['build', '工地', S.q.length ? S.q.length + ' 件工程，要 ' + C.buildNeed(S) + ' 人' : '沒有工程']];
  rows.forEach(function (r) { var cap = r[0] === 'build' ? C.buildNeed(S) : C.slots(S, r[0]), n = S.assign[r[0]];
    h += '<div class="job"><span class="jn">' + r[1] + '</span>' + btn('dec', '−', n <= 0, 'step', ' data-j="' + r[0] + '"') + '<b>' + n + '/' + cap + '</b>' + btn('inc', '＋', n >= cap || C.idle(S) <= 0, 'step', ' data-j="' + r[0] + '"') + '<span class="muted">' + r[2] + '</span></div>'; });
  h += '<div class="row">' + btn('auto', '自動派工') + '</div><p class="muted">人口 ' + S.pop + ' 人中約六成五能下田上工，再扣掉民兵 ' + S.mil + ' 人（會自動練到 ' + C.milGoal(S) + ' 人）。派工不花行動點。</p></div><div class="card"><h3>領班</h3>';
  var fixed = [];
  C.foremen(S).forEach(function (f) { var hurt = S.hurt[f.id] > 0;
    if (f.posts.length < 2 && !hurt) { fixed.push(f.n + '：' + C.POSTS[S.post[f.id]].n + '（' + C.POSTS[S.post[f.id]].eff + '）'); return; }
    h += '<div class="job"><span class="jn hf">' + face(f.id) + '<span>' + f.n + '<small>' + f.role + '</small></span></span>' + (hurt ? '<span class="warn">休養中，還要 ' + S.hurt[f.id] + ' 天</span>' : '<select data-post="' + f.id + '">' + f.posts.map(function (p) { return '<option value="' + p + '"' + (S.post[f.id] === p ? ' selected' : '') + '>' + C.POSTS[p].n + '</option>'; }).join('') + '</select><span class="muted">' + C.POSTS[S.post[f.id]].eff + '</span>') + '</div>'; });
  h += '<p class="muted">固定崗位：' + fixed.join('；') + '</p>';
  return h + '</div>';
}
function pageBuild() {
  var h = '<div class="card"><h3>進行中的工程（最多 ' + C.CFG.queue + ' 件）</h3>';
  if (!S.q.length) h += '<p class="muted">沒有工程。</p>';
  S.q.forEach(function (x, i) { h += '<div class="job"><span class="jn">' + C.B[x.k].n + '</span><b>剩 ' + C.fmt(x.left) + ' 天</b>' + btn('oversee', S.overseen[x.id] ? '今天已監工' : '親自監工<small>1 點｜−1 天</small>', busy || S.overseen[x.id] || S.ap < 1, '', ' data-i="' + i + '"') + '</div>'; });
  h += '</div><div class="card"><h3>可以蓋的</h3>';
  C.buildList(S).forEach(function (b) { if (b.done || b.tier > S.tier || /^要先有/.test(b.err)) return; h += '<div class="bld"><div><b>' + b.n + '</b>' + (b.have ? '<small>已有 ' + b.have + ' 座</small>' : '') + '<br><span class="muted">' + b.cost + '｜' + b.days + ' 天｜' + b.eff + '</span>' + (b.ok ? '' : '<br><span class="warn">' + esc(b.err) + '</span>') + '</div>' + btn('build', '開工', !b.ok, '', ' data-k="' + b.k + '"') + '</div>'; });
  return h + '</div>';
}
function pageMore() {
  return '<div class="card"><h3>帳本紀錄</h3><div class="log">' + S.log.slice().reverse().map(esc).join('<br>') + '</div></div>' +
    '<div class="card"><h3>存檔</h3><div class="row">' + btn('undo', '復原上一步') + btn('export', '匯出存檔') + btn('import', '匯入存檔') + (AIT ? btn('chkcode', '檢查對話裡的存檔') : '') + btn('newgame', '重新開始', false, 'warnb') + '</div><p class="muted">領主帳本 ' + UIVER + '・規則 ' + C.VER + '・存檔：' + (AIT ? '平台（跟著帳號）' : KS.mode) + '・版本 ' + BUILD + (AIT ? '・診斷：訊息 ' + diag.items + ' 則，玩家訊息' + (diag.attach ? '含' : '不含') + '附加資料' : '') + '</p></div>';
}

/* ================= 村莊地圖 ================= */
var MP = window.HMMap, mapSel = '', EDIT = /[?&]edit=1/.test(location.search), editXY = '';
var mapFold = false;
function has(img) { return !!(MP.sz || {})[img] || (MP.bases || []).indexOf(img) >= 0; } /* 這張貼圖畫好了沒；沒有就退回低一級的圖 */
function pic(base, lv) { for (var i = lv; i > 1; i--) if (has(base + '_' + i)) return base + '_' + i; return base + '_1'; }
function upRev() { var o = {}, k; ['fixed', 'unique'].forEach(function (g) { for (k in MP[g]) (MP[g][k].ups || []).forEach(function (u) { o[u] = (g === 'fixed' ? 'f:' : 'u:') + k; }); }); return o; }
function defOf(key) { var t = key.split(':'); return t[0] === 'f' ? MP.fixed[t[1]] : t[0] === 'u' ? MP.unique[t[1]] : MP.lots[t[1]]; }
function qPos(x, qi) { /* 施工中的工程在地圖上的位置 */
  var k = x.k, rev = upRev(), nth = 0, i, d = C.B[k];
  if (rev[k]) return { key: rev[k], a: defOf(rev[k]) };
  if (MP.unique[k]) return { key: 'u:' + k, a: MP.unique[k] };
  for (i = 0; i < qi; i++) if (S.q[i].k === k) nth++;
  var lk = d.up || k, L = MP.lots[lk]; if (!L) return null;
  var idx = (d.up ? (d.to === 3 ? C.lv3(S, lk) : C.lv2(S, lk)) : (S.b[lk] || 0)) + nth, at = L.at[Math.min(idx, L.at.length - 1)];
  return { key: 'l:' + lk + ':' + idx, a: { x: at[0], y: at[1], w: L.w } };
}
function placeKey(place) { var a = MP.place[place]; if (!a) return ''; if (a === 'site' || a.indexOf('u:') === 0) return a; return a.indexOf(':') > 0 ? 'l:' + a.split(':')[0] : 'f:' + a; }
function peopleFor(key) { /* 這棟建築裡的人：照崗位所在地；多座型的領班算在同一種建築上 */
  var base = key.split(':').slice(0, 2).join(':'), site = S.q.some(function (x, qi) { var p = qPos(x, qi); return p && p.key === key; });
  return C.foremen(S).filter(function (f) { var pk = placeKey(C.placeOf(S, f.id)); return pk === base || (pk === 'site' && (site || (!S.q.length && key === 'f:plaza'))); });
}
function lvOf(key) { /* 這棟現在幾級 */
  var t = key.split(':'), F = defOf(key); if (!F) return 1;
  if (t[0] === 'l') return C.lvAt(S, t[1], Number(t[2]));
  if (F.tier) return S.tier + 1; var n = 1; (F.ups || []).forEach(function (u) { if (S.has[u]) n++; }); return n;
}
function nextUp(key) { /* 這棟下一級的工程代號；沒有就空字串 */ var F = defOf(key); return (F && F.ups && F.ups[lvOf(key) - 1]) || ''; }
function imgOf(key) { var d = defOf(key); if (!d || !d.img) return ''; return d.flat ? d.img : pic(d.img, lvOf(key)); }
function nameOf(key) { var t = key.split(':'), d = defOf(key); return (d.names && d.names[lvOf(key)]) || (t[0] === 'f' ? d.n : C.B[t[1]].n); }
function lvTag(key) { var d = defOf(key), lv = lvOf(key); return lv > 1 && !d.tier && !d.flat && !(d.names && d.names[lv]) && !(IMG(imgOf(key)) && has(d.img + '_' + lv)) ? ' Lv' + lv : ''; } /* 有那一級的貼圖時看圖就知道，標籤不加等級 */
function imgW(w, img) { var z = MP.sz || {}, m = /^(.*)_[23]$/.exec(img || ''); if (m && z[img] && z[m[1] + '_1']) return Math.round(w * z[img][0] / z[m[1] + '_1'][0] * 10) / 10; return w; }
function mEl(key, a, img, label, cls) {
  return '<button class="mb ' + (cls || '') + (a.x > 88 ? ' rt' : a.x < 8 ? ' lt' : '') + (img && !IMG(img) ? ' noimg' : '') + (mapSel === key ? ' on' : '') + '" data-a="msel" data-s="' + key + '" style="left:' + a.x + '%;top:' + a.y + '%;width:' + (img === 'b_scaffold' ? Math.round(a.w * 13.5) / 10 : imgW(a.w, img)) + '%;z-index:' + Math.round(a.y) + '">' +
    (img && IMG(img) ? '<img src="' + IMG(img) + '" alt="" onerror="this.parentNode.classList.add(\'noimg\');this.remove()">' : '') + '<span>' + label + '</span></button>';
}
function mapBlock() {
  var fc = C.raidForecast(S), k, i, ap = ''; for (i = 0; i < C.CFG.ap; i++) ap += i < S.ap ? '●' : '○';
  var bar = '<div class="mbar"><span class="ap">' + ap + '</span>' + (C.idle(S) > 0 ? '<span class="warn">閒置 ' + C.idle(S) + ' 人</span>' : '') +
    (fc && fc.known ? '<span class="warn">' + raidTxt(fc) + '</span>' : '') + (S.caravan ? '<span class="good">商隊在西村口</span>' : '') +
    '<span class="mend">' + btn('mapfold', mapFold ? '展開地圖' : '收起地圖') + (S.tier < 2 && !C.gateMiss(S).length ? (S.tier ? btn('petition', '請王都勘定', busy, 'pri') : btn('promote', '宣布升格', busy, 'pri')) : '') + btn('end', '結束這一天', busy, 'pri') + '</span></div>'; /* 按鈕固定靠右，不會跟著左邊的提示文字跑 */
  if (mapFold) return bar;
  var h = '<div class="mapwrap"><div class="map' + (S.tier >= 1 ? ' t2' : '') + '" id="map">' + (IMG(pic(MP.base, S.tier + 1)) ? '<img class="mbase" src="' + IMG(pic(MP.base, S.tier + 1)) + '" alt="" onerror="this.remove()">' : '');
  var qAt = {}; S.q.forEach(function (x, qi) { var p = qPos(x, qi); if (p) qAt[p.key] = { x: x, qi: qi, a: p.a }; });
  for (k in MP.fixed) { var f = MP.fixed[k], fk = 'f:' + k, lab = nameOf(fk) + lvTag(fk);
    if (k === 'egate' && fc && fc.known) lab = '⚠ ' + lab; if (k === 'mid' && !S.has.hut2) lab += '（未開放）'; if (qAt[fk]) lab += '（升級中）';
    h += mEl(fk, f, imgOf(fk), lab, (k === 'plaza' ? 'spot' : '') + (qAt[fk] ? ' work' : '')); }
  for (k in MP.unique) { var u = MP.unique[k], key = 'u:' + k; if ((C.B[k].tier || 0) > S.tier) continue;
    h += S.has[k] ? mEl(key, u, imgOf(key), nameOf(key) + lvTag(key) + (qAt[key] ? '（升級中）' : ''), qAt[key] ? 'work' : '') : qAt[key] ? mEl(key, u, 'b_scaffold', C.B[k].n + '（施工）', 'work') : mEl(key, u, '', '＋ ' + C.B[k].n, 'lot'); }
  for (k in MP.lots) { var L = MP.lots[k], n = S.b[k] || 0, qn = S.q.filter(function (x) { return x.k === k; }).length;
    for (i = 0; i < L.at.length; i++) { var a = { x: L.at[i][0], y: L.at[i][1], w: L.w }, key2 = 'l:' + k + ':' + i;
      if (i < n) h += mEl(key2, a, imgOf(key2), C.B[k].n + lvTag(key2) + (qAt[key2] ? '（升級中）' : ''), qAt[key2] ? 'work' : '');
      else if (i < n + qn) h += mEl(key2, a, 'b_scaffold', C.B[k].n + '（施工）', 'work');
      else if (i === n + qn && i < C.B[k].max) h += mEl(key2, a, '', '＋ ' + C.B[k].n, 'lot'); } }
  if (S.caravan) h += mEl('f:wgate', { x: MP.fixed.wgate.x + 7, y: MP.fixed.wgate.y + 3, w: 8 }, 'b_caravan', '商隊', 'caravan');
  h += '</div></div>';
  if (EDIT) h += '<div class="muted">座標：' + editXY + '</div>';
  return h + bar;
}
function stepper(job) { var cap = job === 'build' ? C.buildNeed(S) : C.slots(S, job), n = S.assign[job]; return '<div class="job"><span class="jn">人手</span>' + btn('dec', '−', n <= 0, 'step', ' data-j="' + job + '"') + '<b>' + n + '/' + cap + '</b>' + btn('inc', '＋', n >= cap || C.idle(S) <= 0, 'step', ' data-j="' + job + '"') + '<span class="muted">閒置 ' + C.idle(S) + ' 人</span></div>'; }
function buildCard(k, verb) { var c = C.buildCheck(S, k), d = C.B[k]; return '<p><b>' + (verb || '蓋') + ' ' + d.n + '</b>：' + C.costText(d.cost) + '｜' + d.cost[3] + ' 天｜' + d.eff + (c.ok ? '' : '<br><span class="warn">' + esc(c.err) + '</span>') + '</p><div class="row">' + btn('build', '開工', !c.ok, 'pri', ' data-k="' + k + '"') + '</div>'; }
function sheet() {
  var t = mapSel.split(':'), h = '<div class="card sheet">' + btn('mclose', '✕', false, 'x'), key = mapSel, p = C.production(S);
  if (t[0] === 'p') {
    var f = C.foremen(S).filter(function (x) { return x.id === t[1]; })[0]; if (!f) return '';
    var away = C.POSTS[S.post[f.id]].away, hurt = S.hurt[f.id] > 0;
    h += '<div class="shead">' + (IMG('p_' + f.id) ? '<img class="simg face" src="' + IMG('p_' + f.id) + '" alt="" onerror="this.remove()">' : '') + '<div><h3>' + f.n + '<small>　' + f.role + '</small></h3><p>現在：' + (hurt ? '<span class="warn">休養中，還要 ' + S.hurt[f.id] + ' 天</span>' : C.POSTS[S.post[f.id]].n + '（' + C.POSTS[S.post[f.id]].eff + '）｜' + C.placeOf(S, f.id)) + '</p></div></div>';
    if (f.posts.length > 1 && !hurt) h += '<div class="job"><span class="jn">改派</span><select data-post="' + f.id + '">' + f.posts.map(function (q) { return '<option value="' + q + '"' + (S.post[f.id] === q ? ' selected' : '') + '>' + C.POSTS[q].n + '：' + C.POSTS[q].eff + '</option>'; }).join('') + '</select></div>';
    h += '<div class="row">' + btn('talkto', '找' + f.n + '談談<small>1 點</small>', busy || S.ap < 1 || hurt || (away && !hurt), 'pri', ' data-who="' + f.id + '"') + '</div>' + (away && !hurt ? '<p class="muted">出獵中，傍晚才回來；想談就先改派回村裡。</p>' : '');
    return h + '</div>';
  }
  var title = '', body = '', upk = '', lv = lvOf(key), img = imgOf(key);
  if (t[0] === 'f') {
    var F = MP.fixed[t[1]]; title = nameOf(key) + ((F.ups || F.tier) && !(F.names && F.names[lv]) ? ' Lv' + lv : ''); upk = nextUp(key);
    if (t[1] === 'cabin') body = '<p>你的住處。一天的事都做完，就回來過夜。' + (S.tier > 1 ? '' : '升格為' + C.TIER[S.tier + 1] + '時會一起翻新。') + '</p>';
    else if (t[1] === 'chief') body = '<p>村務與帳冊都在這裡。' + (lv > 1 ? '流民比較願意來。' : '') + '</p>';
    else if (t[1] === 'kitchen') body = '<p>全村每天吃掉糧食 ' + R(p.eat) + (lv > 1 ? '（已省一成）' : '') + '。</p>';
    else if (t[1] === 'smith') body = '<p>' + (lv > 2 ? '新開工的工程都少 1 天；民兵都換上鐵矛，每人防禦 4。' : lv > 1 ? '新開工的工程都少 1 天。' : '修工具的地方；有人打鐵時木柴、石頭產出 +10%。') + '</p>';
    else if (t[1] === 'leather') body = '<p>毛皮 ' + (lv > 1 ? 2 : 3) + ' 張可以跟商隊換鐵 1（現在有毛皮 ' + S.res.hide + '）。</p>';
    else if (t[1] === 'mill') body = '<p>' + (lv > 1 ? '每座有人的農田每天多 2 糧。' : '磨麥的地方，農田產出 +10%。') + '</p>';
    else if (t[1] === 'hut') body = '<p>' + (lv > 1 ? '已開放中層出獵。' : '升級後才能進森林中層。') + '</p>';
    else if (t[1] === 'well') body = '<p>人口容量 ' + C.wellCap(S) + '（目前人口 ' + S.pop + '）。</p>';
    else if (t[1] === 'sheep') body = stepper('sheep') + '<p class="muted">有人顧才有糧食與毛皮。</p>';
    else if (t[1] === 'plaza') body = '<p>村子的正中央。</p><div class="row">' + btn('patrol', '巡視村子<small>1 點</small>', busy || S.ap < 1) + '</div>';
    else if (t[1] === 'egate') { var fc = C.raidForecast(S); body = '<p>' + (S.has.fence3 ? '石牆' : '柵欄') + '與東村口。防禦 ' + C.defense(S, true) + '（民兵 ' + S.mil + ' 人）。' + (fc && fc.known ? '<span class="warn">' + raidTxt(fc) + (fc.str ? '，強度 ' + fc.str + '，防禦要 ' + fc.need : '，強度不明（蓋瞭望塔才看得到）') + '。</span>' : '東邊林子目前安靜。') + '</p>' + (C.raidOn(S, S.day) ? '<div class="row">' + btn('brace', S.braced ? '已在備戰' : '備戰<small>1 點｜防禦 +' + C.CFG.brace + '</small>', busy || S.braced || S.ap < 1, 'warnb') + '</div>' : ''); }
    else if (t[1] === 'wgate') { if (S.caravan) { body = '<p>商隊今天在這裡，只停留一天。</p><div class="row">' + caravanUI('pri') + '</div>'; } else { var nd = S.day + 1; while (nd < S.day + 12 && !C.caravanDay(S, nd)) nd++; body = '<p>通往王都的土路。下一支商隊大約第 ' + nd + ' 天到。</p>'; } }
    else if (t[1] === 'edge') body = '<p>小型獵物，風險低。結果當場擲骰決定。</p><div class="row">' + btn('hunt', '親自出獵<small>1 點</small>', busy || S.ap < 1 || S.lord.hurt > 0, 'pri', ' data-z="edge"') + '</div>' + (S.lord.hurt > 0 ? '<p class="warn">你的傷還沒好。</p>' : '');
    else if (t[1] === 'mid') body = '<p>魔獸出沒，有機會帶回魔獸素材，也比較容易受傷。結果當場擲骰決定。</p><div class="row">' + btn('hunt', '親自出獵<small>2 點' + (S.has.hut2 ? '' : '｜要獵人小屋 Lv2') + '</small>', busy || S.ap < 2 || !S.has.hut2 || S.lord.hurt > 0, 'pri', ' data-z="mid"') + '</div>';
  } else if (t[0] === 'u') { title = C.B[t[1]].n; body = S.has[t[1]] ? '<p>' + C.B[lv > 1 ? MP.unique[t[1]].ups[lv - 2] : t[1]].eff + '</p>' : ''; if (!S.has[t[1]]) { upk = t[1]; img = ''; } else { if (MP.unique[t[1]].ups) title += ' Lv' + lv; upk = nextUp(key); if (t[1] === 'granary') body += '<p>現在存糧 ' + R(S.res.food) + '。</p>'; } }
  else if (t[0] === 'l') { var k = t[1], idx = Number(t[2]), have = S.b[k] || 0, L = MP.lots[k], n3 = C.lv3(S, k), n2 = C.lv2(S, k) - n3;
    if (idx < have) { title = C.B[k].n + ' Lv' + lv;
      body = '<p>共 ' + have + ' 座，其中 ' + n2 + ' 座 Lv2' + (n3 ? '、' + n3 + ' 座 Lv3' : '') + '。' + (L.job ? { farm: '今晚糧食（含採集、羊圈）+' + R(p.food), lumber: '今晚木柴 +' + R(p.wood), quarry: '今晚石頭 +' + R(p.stone) }[k] : '住房可住 ' + C.housing(S) + ' 人、水井供得起 ' + C.wellCap(S) + ' 人，人口上限取較小的 ' + C.popCap(S) + '（現有 ' + S.pop + '）' + (C.wellCap(S) < C.housing(S) ? '。<span class="warn">現在是水井不夠，升級水井才住得進更多人</span>' : '')) + '。</p>' + (L.job ? stepper(k) : '');
      upk = nextUp(key); }
    else { title = '空地'; upk = k; img = ''; } }
  h += '<div class="shead">' + (img && IMG(img) ? '<img class="simg" src="' + IMG(img) + '" alt="" onerror="this.remove()">' : '') + '<div><h3>' + title + '</h3>' + body + '</div></div>';
  var here = null; S.q.forEach(function (x, qi) { var qp = qPos(x, qi); if (qp && qp.key === key) here = { x: x, qi: qi }; });
  if (here) h += '<p>施工中：' + C.B[here.x.k].n + '，剩 ' + C.fmt(here.x.left) + ' 天。</p>' + stepper('build') + '<div class="row">' + btn('oversee', S.overseen[here.x.id] ? '今天已監工' : '親自監工<small>1 點｜−1 天</small>', busy || S.overseen[here.x.id] || S.ap < 1, '', ' data-i="' + here.qi + '"') + '</div>';
  else if (upk && (C.B[upk].tier || 0) > S.tier) h += '<p class="muted">升格為聚落之後還能再升一級。</p>';
  else if (upk) h += buildCard(upk, C.B[upk].multi || MP.unique[upk] ? '蓋' : '升級');
  var pa = peopleFor(key); if (pa.length) h += '<p class="muted">在這裡的人：</p><div class="acts">' + pa.map(function (f3) { var hu = S.hurt[f3.id] > 0; return '<span class="grp">' + btn('msel', '<span class="pf">' + face(f3.id) + '<span>' + f3.n + '<small>' + (hu ? '休養中' : C.POSTS[S.post[f3.id]].n) + '</small></span></span>', false, '', ' data-s="p:' + f3.id + '"') + btn('talkto', '談談<small>1 點</small>', busy || S.ap < 1 || hu || !!C.POSTS[S.post[f3.id]].away, '', ' data-who="' + f3.id + '"') + '</span>'; }).join('') + '</div>';
  return h + '</div>';
}
var tutScrolled = -1;
function render() {
  var keep = document.activeElement && document.activeElement.id === 'say';
  if (keep) draft = document.activeElement.value;
  var h = storeErr ? '<div class="err">' + esc(storeErr) + '</div>' : '';
  if (!S) h += viewNew();
  else {
    var wide = window.innerWidth >= 900, TABS = (wide ? [] : [['story', '劇情']]).concat([['village', '村務'], ['work', '派工'], ['build', '建造'], ['more', '紀錄']]);
    if (tab === 'map' || (wide && tab === 'story')) tab = wide ? 'village' : 'story';
    if (S.card) { tab = 'village'; mapSel = ''; }
    var side = wide && mapSel && !S.card; /* 寬版：建築卡片放左欄，蓋住劇情 */
    var pg = mapSel && !side ? sheet() : S.card ? pageCard() : { village: pageVillage, work: pageWork, build: pageBuild, more: pageMore, story: pageStory }[tab]();
    var tabs = '<div class="tabs">' + TABS.map(function (t) { return '<button data-a="tab" data-k="' + t[0] + '" class="' + ((side || !mapSel) && tab === t[0] ? 'sel' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    h += topBar() + tutBar() + nextBar();
    h += wide ? '<div class="wide"><div class="col">' + (side ? '<div class="pg side">' + sheet() + '<p class="muted sback">' + btn('mclose', '← 回到劇情') + '</p></div>' : pageStory()) + '</div><div class="col right">' + mapBlock() + tabs + '<div class="pg">' + pg + '</div></div></div>'
      : mapBlock() + tabs + '<div class="pg' + (!mapSel && tab === 'story' ? ' full' : '') + '">' + pg + '</div>';
  }
  if (modal) h += '<div class="mask"><div class="modal"><h3>' + esc(modal.title) + '</h3>' + modal.body + '<div class="row">' + modal.buttons.map(function (b, i) { return '<button data-a="modal" data-i="' + i + '" class="' + (i ? '' : 'pri') + '">' + esc(b[0]) + '</button>'; }).join('') + '</div></div></div>';
  var mw0 = document.querySelector('.mapwrap'), mLeft = mw0 ? mw0.scrollLeft : 0;
  var sc = document.querySelector('.pg'), top = sc ? sc.scrollTop : 0, so = document.getElementById('story'), sTop = so ? so.scrollTop : 0, atEnd = !so || so.scrollHeight - so.scrollTop - so.clientHeight < 40;
  app.innerHTML = h;
  var mw1 = document.querySelector('.mapwrap'); if (mw1) { if (S && S.tut === 3 && tutScrolled !== 3) { tutScrolled = 3; mLeft = mw1.scrollWidth; } mw1.scrollLeft = mLeft; } /* 手機地圖：重畫後留在原本捲到的位置；教學第 4 步帶到右邊的森林 */
  var st = document.getElementById('story'); if (st) { if (scrollStory || atEnd) st.scrollTop = st.scrollHeight; else st.scrollTop = sTop; scrollStory = false; }
  var np = document.querySelector('.pg'); if (np) np.scrollTop = top;
  if (keep) { var s = document.getElementById('say'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
}
function say() { var el = document.getElementById('say'), t = (el ? el.value : draft).trim(); if (!t) return; if (busy) { toast('AI 還在回覆，等一下'); return; } draft = ''; preSnap = null; var dg = S.pending.slice(); S.pending = []; sendToAI(t + '\n' + C.stateBlock(S, { digest: dg }), t); }

app.addEventListener('click', function (e) {
  var b = e.target.closest('[data-a]'); if (!b || b.disabled) return; var a = b.dataset.a;
  if (a === 'cls') { var nm = document.getElementById('nm'); nameIn = nm ? nm.value : nameIn; clsIn = b.dataset.k; render(); }
  else if (a === 'start') { KS.del('fresh'); preSnap = 'null'; var n2 = document.getElementById('nm'); S = C.newGame(String(Date.now()), { name: (n2 && n2.value.trim()) || '領主', cls: clsIn }); story = []; lastRep = null; KS.del('undo'); KS.del('rep'); save(); render(); arm();
    sendToAI('【開局】我是' + S.lord.name + '（' + C.CLASSES[S.lord.cls].n + '），今天起接下黑木村。\n' + C.stateBlock(S, { events: ['新領主上任的第一個清晨：領主高燒三天後在領主木屋二樓醒來，侍女莉莉絲守在床邊，把一本空白的領主帳本交給領主'] }), '【開局】' + S.lord.name + '（' + C.CLASSES[S.lord.cls].n + '）接下黑木村'); }
  else if (a === 'msel') { mapSel = b.dataset.s; if (S.tut === 0 && /^l:(farm|lumber|quarry)/.test(mapSel)) S.tut = 1; save(); render(); }
  else if (a === 'mclose') { mapSel = ''; render(); }
  else if (a === 'mapfold') { mapFold = !mapFold; render(); }
  else if (a === 'talkto') { if (doAct({ k: 'talk', who: b.dataset.who }) && S.tut === 2) { S.tut = 3; save(); render(); } }
  else if (a === 'carry') { var ot = (KS.others || [])[+b.dataset.i]; if (ot) { KS.del('fresh'); S = C.unpackSave(ot.code); S.convId = KS.info.chat.id; story = []; lastRep = null; KS.del('undo'); preSnap = 'null'; save(); render(); arm(); sendToAI('【接續進度】我翻開領主帳本，接著之前的日子繼續。\n' + C.stateBlock(S, { digest: S.log.slice(-6) }), '【接續進度】'); } }
  else if (a === 'resend') { if (unsent && AIT) { var u2 = unsent; aitSend(u2.line, u2.block, u2.pre); render(); } }
  else if (a === 'tutskip') { S.tut = -1; save(); render(); }
  else if (a === 'tab') { if (S.tut === 0 && b.dataset.k === 'work') { S.tut = 1; save(); } if (S.card) { toast('先決定眼前這件事'); return; } mapSel = ''; tab = b.dataset.k; mapFold = true; /* 點下方分頁時自動收起地圖，把空間讓給內容；要看地圖按「展開地圖」，每天早上也會自動展開 */ if (tab === 'story') scrollStory = true; render(); }
  else if (a === 'talk') { var ws = document.getElementById('who'); if (ws) talkWho = ws.value; if (doAct({ k: 'talk', who: talkWho }) && S.tut === 2) { S.tut = 3; save(); render(); } }
  else if (a === 'hunt') { var wasT = S.tut === 3; if (doAct({ k: 'hunt', zone: b.dataset.z }) && wasT) { S.tut = 4; save(); render(); } }
  else if (a === 'caravan') { var sel = document.getElementById('buyn'), isel = document.getElementById('ironn'); doAct({ k: 'caravan', n: sel ? Math.min(Number(sel.value), C.buyMax(S).n) : 0, iron: isel ? Number(isel.value) : 0 }); ironN = 0; }
  else if (a === 'petition') doPetition();
  else if (a === 'brace') doAct({ k: 'brace' });
  else if (a === 'patrol') doAct({ k: 'patrol' });
  else if (a === 'card') { if (busy) { toast('AI 還在回覆，等一下'); return; } var snapC = JSON.stringify(S), cr = C.cardChoose(S, Number(b.dataset.i)); if (!cr.err) { var uu = J('undo') || []; uu.push(snapC); KS.set('undo', JSON.stringify(uu.slice(-5))); } finishWith(cr); }
  else if (a === 'promote') doAct({ k: 'promote' });
  else if (a === 'oversee') doAct({ k: 'oversee', i: Number(b.dataset.i) });
  else if (a === 'end') endDay();
  else if (a === 'inc' || a === 'dec') free(function () { return C.setAssign(S, b.dataset.j, S.assign[b.dataset.j] + (a === 'inc' ? 1 : -1)); });
  else if (a === 'auto') free(function () { C.autoAssign(S); });
  else if (a === 'build') free(function () { var r = C.startBuild(S, b.dataset.k); if (r.ok && S.tut === 1) S.tut = 2; if (r.ok) toast(r.moved.length ? '已開工，從' + r.moved.join('、') + '調 ' + r.moved.length + ' 人到工地，完工後會自己回去' : r.crew < 2 ? '已開工，但工地人手不足' : '已開工'); return r; });
  else if (a === 'opt') { if (!busy) { var dg = S.pending.slice(); S.pending = []; sendToAI(b.dataset.s + '\n' + C.stateBlock(S, { digest: dg }), b.dataset.s); } }
  else if (a === 'say') say();
  else if (a === 'undo') undo();
  else if (a === 'chkcode') { /* 把對話最後一則的存檔碼解開，跟面板現在的進度比 */
    var rb2 = codeIn(lastItems);
    if (!rb2) showModal('對話裡的存檔', '<p>在最近 ' + lastItems.length + ' 則訊息裡找不到存檔碼。送出過至少一個行動之後才會有。</p>', [['關閉', closeModal]]);
    else { var same = C.packSave(rb2) === C.packSave(S), line = function (x) { return '第 ' + x.day + ' 天・人口 ' + x.pop + '・糧 ' + Math.floor(x.res.food) + ' 木 ' + Math.floor(x.res.wood) + ' 石 ' + Math.floor(x.res.stone); };
      showModal('對話裡的存檔', '<p>對話最後一則：' + line(rb2) + '</p><p>面板現在：' + line(S) + '</p><p class="' + (same ? 'muted' : 'warn') + '">' + (same ? '兩邊完全一致。面板的存檔不見時，會從對話重建回這個狀態。' : '兩邊不同。上一則訊息送出之後你在面板上又做了事（開工、派工等）就會這樣，屬於正常；那些還沒送出的操作不會被對話記住。') + '</p>',
        same ? [['關閉', closeModal]] : [['關閉', closeModal], ['改用對話裡的進度', function () { pushUndo(); S = rb2; if (KS.info && KS.info.chat) S.convId = KS.info.chat.id; save(); closeModal(); toast('已改用對話裡的進度（可按「復原上一步」取消）'); render(); arm(); }]]); }
  }
  else if (a === 'export') showModal('匯出存檔', '<p class="muted">複製下面整段文字保存。</p><textarea readonly rows="8">' + esc(JSON.stringify({ hm: 2, save: S, story: story })) + '</textarea>', [['關閉', closeModal]]);
  else if (a === 'import') showModal('匯入存檔', '<p class="muted">貼上先前匯出的文字。目前的進度會被取代（會先自動備份）。</p><textarea id="imp" rows="8"></textarea>', [['匯入', function () { try { var o = JSON.parse(document.getElementById('imp').value); if (!o || o.hm !== 2 || !o.save || o.save.v !== 2) throw 0; if (S) KS.set('bak.' + Date.now(), JSON.stringify(S)); S = C.migrate(o.save); story = o.story || []; save(); closeModal(); toast('已匯入'); arm(); } catch (x) { toast('這段文字不是領主帳本的存檔'); } }], ['取消', closeModal]]);
  else if (a === 'newgame') showModal('重新開始？', '<p>目前第 ' + S.day + ' 天的進度會清掉（會先自動備份一份）。</p>', [['重新開始', function () { KS.set('bak.' + Date.now(), JSON.stringify(S)); KS.set('fresh', '1'); KS.del('snaps'); S = null; story = []; lastRep = null; KS.del('save'); KS.del('undo'); KS.del('story'); closeModal(); arm(); }], ['取消', closeModal]]);
  else if (a === 'modal') modal.buttons[Number(b.dataset.i)][1]();
});
app.addEventListener('click', function (e) { if (!EDIT) return; var m = document.getElementById('map'); if (!m || !m.contains(e.target)) return; var r = m.getBoundingClientRect(); editXY = Math.round((e.clientX - r.left) / r.width * 1000) / 10 + ', ' + Math.round((e.clientY - r.top) / r.height * 1000) / 10; var d = document.querySelector('.mapwrap + .muted'); if (d) d.textContent = '座標：' + editXY; }, true);
app.addEventListener('change', function (e) {
  var t = e.target; if (t.dataset.post) free(function () { return C.setPost(S, t.dataset.post, t.value); }); else if (t.id === 'buyn') buyN = Number(t.value); else if (t.id === 'ironn') ironN = Number(t.value); else if (t.id === 'who') talkWho = t.value;
});
app.addEventListener('input', function (e) { if (e.target.id === 'say') draft = e.target.value; else if (e.target.id === 'nm') nameIn = e.target.value; });
app.addEventListener('keydown', function (e) { if (e.target.id === 'say' && e.key === 'Enter' && !e.ctrlKey && !e.shiftKey && !e.isComposing) { e.preventDefault(); say(); } });
window.addEventListener('resize', function () { render(); });

KS.ready.then(function () {
  var sv = J('save'); if (sv && sv.v === 2) S = C.migrate(sv); story = J('story') || []; lastRep = J('rep');
  if (KS.mode === 'memory') storeErr = '這個瀏覽器無法存檔，關掉就會消失，請用「紀錄」頁匯出';
  window.removeEventListener('message', earlyMsg); window.addEventListener('message', onHost);
  if (AIT) { if (S && KS.info && KS.info.chat) S.convId = KS.info.chat.id; if (S) KS.note(S); aitInit(); }
  render(); post({ t: 'hello', ver: UIVER }); arm(); early.forEach(onHost); early = [];
  window.__hm = { get S() { return S; }, C: C, KS: KS, render: render };
});
})();
