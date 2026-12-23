/* 黑木村 領主帳本 介面 ui.js */
(function () {
'use strict';
var C = window.HMCore, UIVER = '2.5.0';
var AIT = (typeof window.aitai === 'object' && window.aitai) || null; /* 在「想見你」的互動面板裡 */
var BUILD = window.HM_BUILD || 'dev';
/* 想見你的存檔：每段對話一包（存檔、復原、劇情、晨報），寫進 aitai.storage，跟著玩家與卡片、換裝置也在 */
function aitStore() {
  var mem = {}, chat = '', timer = 0, K = { mode: 'aitai', onError: null, lastError: null };
  function key() { return 'hm:c:' + chat; }
  function flushNow() { timer = 0; if (!chat) return; AIT.storage.set(key(), JSON.stringify(mem)).then(function (r) { if (r && r.ok === false) { K.lastError = { msg: r.error || '存不進去' }; if (K.onError) K.onError(K.lastError); } }); }
  K.get = function (k) { return k in mem ? mem[k] : null; };
  K.set = function (k, v) { if (k.indexOf('bak.') === 0) k = 'bak'; mem[k] = String(v); if (!timer) timer = setTimeout(flushNow, 400); };
  K.del = function (k) { delete mem[k]; if (!timer) timer = setTimeout(flushNow, 400); };
  K.flush = function () { if (timer) { clearTimeout(timer); flushNow(); } };
  K.ready = AIT.ready().then(function (info) {
    K.info = info; chat = (info && info.chat && info.chat.id) || 'x';
    return AIT.storage.get(key()).then(function (raw) {
      try { if (raw) mem = JSON.parse(raw) || {}; } catch (e) { mem = {}; }
      /* 只留最近 8 段對話的存檔 */
      return AIT.storage.get('hm:idx').then(function (ix) {
        var list = []; try { list = JSON.parse(ix) || []; } catch (e) {}
        list = list.filter(function (c) { return c !== chat; }); list.push(chat);
        var drop = list.length > 8 ? list.splice(0, list.length - 8) : [];
        drop.forEach(function (c) { AIT.storage.remove('hm:c:' + c); });
        AIT.storage.set('hm:idx', JSON.stringify(list)); K.others = [];
        return Promise.all(list.filter(function (c) { return c !== chat; }).map(function (c) { return AIT.storage.get('hm:c:' + c).then(function (v) {
          try { var o = JSON.parse(v), sv = o && o.save && JSON.parse(o.save); if (sv && sv.v === 2 && sv.lord) K.others.push({ save: o.save, day: sv.day, name: sv.lord.name, cls: sv.lord.cls, tier: sv.tier }); } catch (e) {} }); })).then(function () { K.others.sort(function (x, y) { return y.day - x.day; }); return K; });
      });
    });
  });
  return K;
}
var KS = AIT ? aitStore() : LTStore.create('heimu');
var EMB = !AIT && window.parent !== window;
function IMG(name) { if (!AIT) return 'img/' + name + '.webp'; try { return AIT.assetUrl(name + '.webp') || ''; } catch (e) { return ''; } }
var pendingAttach = null, unsent = null;
function bare(block) { return String(block || '').replace('[[HMS]]\n', '').replace('\n[[/HMS]]', ''); }
var DEBUG = /[?&]debug=1/.test(location.search);
var early = []; function earlyMsg(e) { early.push(e); } window.addEventListener('message', earlyMsg);

var S = null, story = [], tab = 'map', busy = false, toastT = 0, modal = null, storeErr = '', draft = '', scrollStory = true, lastRep = null, buyN = 1, talkWho = 'lilith', nameIn = '', clsIn = 'warrior';
var app = document.getElementById('app');
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function J(k) { var v = KS.get(k); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
function R(x) { return Math.round(x); }

/* ---------- 存檔 ---------- */
function save() { if (S) KS.set('save', JSON.stringify(S)); KS.set('story', JSON.stringify(story.slice(-12))); if (lastRep) KS.set('rep', JSON.stringify(lastRep)); }
var preSnap = null;
function pushUndo() { var u = J('undo') || []; if (!(S && (S.hunt || S.card))) preSnap = JSON.stringify(S); u.push(JSON.stringify(S)); KS.set('undo', JSON.stringify(u.slice(-5))); }
function undo() { var u = J('undo') || []; if (!u.length) { toast('沒有可以復原的步驟'); return; } S = JSON.parse(u.pop()); KS.set('undo', JSON.stringify(u)); save(); toast('已復原上一步（已送給 AI 的訊息不會收回，必要時請在聊天裡重說）'); render(); arm(); }
KS.onError = function (e) { storeErr = '存檔寫入失敗（' + e.msg + '），請到「紀錄」頁匯出備份'; render(); };

/* ---------- 與載入器溝通 ---------- */
function post(m) { if (!EMB) return; try { window.parent.postMessage(Object.assign({ hm: 1 }, m), '*'); } catch (e) {} }
function arm() { if (AIT) { try { var fcb = S && C.raidForecast(S); AIT.badge(S ? { label: '第' + S.day + '天' + (fcb && fcb.known ? (fcb.in === 0 ? '・今晚來襲' : '・魔獸' + fcb.in + '天後') : ''), count: S.ap } : { label: '領主帳本', count: 0 }); } catch (e) {} return; } if (S) post({ t: 'arm', obj: '\n' + C.stateBlock(S, { digest: S.pending }), tail: '' }); else post({ t: 'arm', off: true }); post({ t: 'hint', s: S ? '第' + S.day + '天' : '開始' }); }
function sendToAI(text, shown) {
  storyPush({ k: 'me', t: shown || text.split('\n')[0] });
  if (AIT) { /* 玩家看到的只有行動句；帳本經 beforeSend 附在後面，AI 看到的是 <panel-data> */
    var cut = text.indexOf('\n[[HMS]]'), line = cut >= 0 ? text.slice(0, cut) : text, block = cut >= 0 ? bare(text.slice(cut + 1)) : null;
    var pre = preSnap; preSnap = null; aitSend(line, block, pre);
  }
  else if (EMB) { post({ t: 'fill', text: text, send: true, keep: true }); busy = true; }
  else storyPush({ k: 'sys', t: '（獨立開啟：這則訊息沒有送給 AI）' });
  if (window.innerWidth < 760 && !(AIT && autoBack() && !(S && S.tut >= 0 && S.tut < 4))) tab = 'story';
  save(); render();
}
/* 每次會送訊息的行動，把「行動前的帳本」綁在那則玩家訊息上；對話回溯時照著退回 */
function snapAdd(pre) { var a = J('snaps') || []; a = a.filter(function (x) { return x.id; }); a.push({ id: '', s: pre }); KS.set('snaps', JSON.stringify(a.slice(-12))); }
function snapDropPending() { var a = (J('snaps') || []).filter(function (x) { return x.id; }); KS.set('snaps', JSON.stringify(a)); }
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
  if (k < 0 && items.length >= 40) return;             /* 行動都在 40 則以外，無法判斷，不動 */
  var back = a[k + 1], u = J('undo') || [];
  if (S) { u.push(JSON.stringify(S)); KS.set('undo', JSON.stringify(u.slice(-5))); }
  var old = JSON.parse(back.s); S = old ? C.migrate(old) : null; story = []; lastRep = null; unsent = null; mapSel = '';
  KS.set('snaps', JSON.stringify(a.slice(0, k + 1))); if (S) save(); else { KS.del('save'); KS.set('story', '[]'); }
  toast(S ? '對話回到了前面，帳本跟著退回第 ' + S.day + ' 天（按「復原上一步」可以取消）' : '對話回到了開局之前，請重新建立角色'); arm(); render();
}
function autoBack() { var o = J('opt') || {}; return o.back == null ? !!((KS.info && KS.info.mobile) || window.innerWidth < 760) : !!o.back; }
function aitSend(line, block, pre) {
  pendingAttach = block; busy = true; unsent = null; if (pre != null) snapAdd(pre);
  AIT.send({ text: line, mode: 'send' }).then(function (r) {
    if (r && r.ok) { if (autoBack() && !(S && S.tut >= 0 && S.tut < 4)) { try { AIT.close(); } catch (e) {} } return; }
    snapDropPending();
    pendingAttach = null; busy = false; unsent = { line: line, block: block };
    toast('這則沒有送出去（' + ((r && r.error) || '平台忙碌') + '）。帳本已經記好了，到「劇情」頁按「重送」就好'); render();
  });
}
function aitInit() {
  AIT.beforeSend(function () {
    if (pendingAttach) { var b = pendingAttach; pendingAttach = null; return b; }
    if (!S) return null;
    var dg = S.pending.slice(); S.pending = []; save(); return bare(C.stateBlock(S, { digest: dg }));
  });
  AIT.on('generating', function (d) { busy = !!(d && d.on); render(); });
  AIT.on('visibility', function (d) { if (d && d.open) render(); });
  AIT.on('messages', function (d) {
    var items = (d && d.items) || [], last = items[items.length - 1];
    snapSync(items, d && d.reason);
    if (!S || !last || last.role !== 'assistant') return;
    var bl = []; String(last.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').split(/\n+/).forEach(function (l) {
      l = l.replace(/\*\*/g, '').replace(/<[^>]+>/g, '').trim(); if (!l) return;
      bl.push({ k: /^【第\s*\d+\s*天/.test(l) ? 'st' : (/^【[^】\n]{1,8}】\s*[「『]/.test(l) || /^[「『]/.test(l)) ? 'd' : 'p', t: l }); });
    onStory({ blocks: bl, busy: busy });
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
function storyPush(x) { story.push(x); if (story.length > 12) story = story.slice(-12); scrollStory = true; }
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
  storyPush({ k: 'res', t: r.result.split('過程：')[0] }); if (window.innerWidth >= 760) tab = 'map'; save(); render(); arm();
}
function bar(v, max, cls) { return '<span class="bar ' + cls + '"><i style="width:' + Math.max(0, Math.min(100, Math.round(v / max * 100))) + '%"></i></span>'; }
function pageHunt() {
  var H = S.hunt, e = H.e, h = '<div class="card hunt"><h3>' + (H.zone === 'mid' ? '森林中層' : '森林邊緣') + '・第 ' + Math.min(H.idx + 1, H.n) + '/' + H.n + ' 場</h3>';
  h += '<div class="hrow"><span class="jn">你</span>' + bar(H.hp, C.HUNT.hp, 'hp') + '<b>' + H.hp + '/' + C.HUNT.hp + '</b><span class="muted">氣力 ' + H.en + '/' + C.enMax(S) + (H.shield ? '｜護盾 ' + H.shield : '') + '</span></div>';
  if (e) h += '<div class="hrow"><span class="jn">' + esc(e.n) + '</span>' + bar(e.hp, e.max, 'ehp') + '<b>' + Math.max(0, e.hp) + '/' + e.max + '</b><span class="warn">' + C.intentText(e) + '</span></div>';
  h += '<div class="hlog">' + H.log.slice(-5).map(esc).join('<br>') + '</div>';
  if (H.done) h += '<p>這趟的收穫：糧食 ' + H.loot.food + '、毛皮 ' + H.loot.hide + '、魔獸素材 ' + H.loot.mats + (H.done.hurt === 2 ? '。<span class="warn">你受了重傷。</span>' : H.done.hurt === 1 ? '。<span class="warn">你受了輕傷。</span>' : '') + '</p><div class="row">' + btn('hback', '回村', busy, 'pri') + '</div>';
  else {
    h += '<div class="acts">' + btn('hact', '攻擊', false, '', ' data-k="attack"') + btn('hact', '防禦<small>受傷減半、氣力 +1</small>', false, '', ' data-k="defend"');
    C.SKILL[S.lord.cls].forEach(function (k) { h += btn('hact', k.n + '<small>氣力 ' + k.en + '｜' + k.d + '</small>', H.en < k.en, '', ' data-k="' + k.id + '"'); });
    h += btn('hact', '撤退<small>收穫減半</small>', false, 'warnb', ' data-k="retreat"') + '</div><p class="muted">目前收穫：糧食 ' + H.loot.food + '、毛皮 ' + H.loot.hide + '、素材 ' + H.loot.mats + '。狩獵過程不會送給 AI，回村後才演出。</p>';
  }
  return h + '</div>';
}
function pageCard() {
  var cd = C.cardById(S.card), h = '<div class="card"><h3>巡視・' + esc(cd.place) + '</h3><p>' + esc(cd.t) + '</p>';
  cd.o.forEach(function (o, i) { var e = C.cardOptionCheck(S, o); h += '<div class="bld"><div><b>' + esc(o.n) + '</b><br><span class="muted">' + esc(o.r) + '</span>' + (e ? '<br><span class="warn">' + e + '</span>' : '') + '</div>' + btn('card', '就這麼辦', !!e || busy, '', ' data-i="' + i + '"') + '</div>'; });
  return h + '</div>';
}
function endDay() {
  if (busy) { toast('AI 還在回覆，等一下'); return; }
  function go() { closeModal(); pushUndo(); var wasTut = S.tut >= 0; if (wasTut) S.tut = -1; var rep = C.endDay(S); if (wasTut) storyPush({ k: 'sys', t: '教學結束。魔獸第 7 天第一次來襲，晨報會提前預告；升格條件列在「村莊」頁。' }); lastRep = rep; sendToAI(C.dayEndMessage(S, rep), '【日結】第 ' + rep.day + ' 天結束'); storyPush({ k: 'res', t: rep.lines.concat(rep.morning).join('\n') }); tab = window.innerWidth < 760 ? 'story' : 'map'; mapSel = ''; save(); render(); arm(); }
  var warn = [];
  if (S.ap > 0) warn.push('還有 ' + S.ap + ' 個行動點沒用');
  if (C.idle(S) > 0) warn.push('有 ' + C.idle(S) + ' 人沒派工');
  if (S.q.length && S.assign.build < C.buildNeed(S)) warn.push('工地人手不足，工程會變慢或停工');
  if (C.raidIndex(S.day) >= 0 && !S.braced) warn.push('今晚有襲擊，你還沒備戰');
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
  '【教學 3/5】點地圖上的任何一個人，「找他談談」（花 1 行動點）。只有在場的人會開口。',
  '【教學 4/5】點地圖右邊的「森林邊緣」親自出獵。敵人會預告下一步：獵物會逃，要在回合內打倒；看到「蓄力」就防禦。',
  '【教學 5/5】剩下的行動點可以巡視村子，或點施工中的工地親自監工。都做完就按「結束這一天」。'];
function tutBar() { return S.tut >= 0 && TUT[S.tut] ? '<div class="tut"><span>' + TUT[S.tut] + '</span><button data-a="tutskip">跳過教學</button></div>' : ''; }
function nextBar() {
  if (S.tut >= 0 || S.hunt || S.card) return '';
  var fc = C.raidForecast(S), miss = C.gateMiss(S), idle = C.idle(S), t;
  if (S.tier >= 1) t = '黑木村已經是聚落，第一版的目標達成了。可以繼續經營。';
  else if (fc && fc.known && fc.need && C.defense(S) < fc.need) t = '魔獸' + (fc.in === 0 ? '今晚' : fc.in + ' 天後') + '來襲，防禦 ' + C.defense(S) + '，要 ' + fc.need + ' 才守得住：調人當民兵、蓋柵欄，或當天到東村口備戰。';
  else if (idle > 0) t = '還有 ' + idle + ' 個人沒有工作，到「派工」安排。';
  else if (!miss.length) t = '條件都齊了，到「村務」宣布升格。';
  else if (S.ap < 1) t = '今天的行動用完了，到「村務」結束這一天。離聚落還差：' + miss.slice(0, 2).join('、') + (miss.length > 2 ? ' 等 ' + miss.length + ' 項' : '') + '。';
  else t = '離聚落還差：' + miss.slice(0, 3).join('、') + (miss.length > 3 ? ' 等 ' + miss.length + ' 項' : '') + '。';
  return '<div class="tut next"><span><b>下一步</b>　' + esc(t) + '</span></div>';
}
function topBar() {
  var r = S.res, fc = C.raidForecast(S), ap = ''; for (var i = 0; i < C.CFG.ap; i++) ap += i < S.ap ? '●' : '○';
  return '<div class="top"><b>第 ' + S.day + ' 天</b><span class="ap" title="行動點">' + ap + '</span><span>糧 ' + R(r.food) + '</span><span>木 ' + R(r.wood) + '</span><span>石 ' + R(r.stone) + '</span><span>鐵 ' + R(r.iron) + '</span><span>素材 ' + r.mats + '</span><span>人口 ' + S.pop + '/' + C.popCap(S) + '</span><span>防禦 ' + C.defense(S, true) + '</span>' +
    (fc && fc.known ? '<span class="warn">魔獸' + (fc.in === 0 ? '今晚' : fc.in + ' 天後') + '來襲' + (fc.need ? '（要 ' + fc.need + '）' : '') + '</span>' : '') + '</div>';
}
function pageStory() {
  var h = '<div class="story" id="story">';
  if (!story.length) h += '<p class="muted">還沒有劇情。到「村莊」頁做一件事，或直接在下面打字。</p>';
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
  h += '</div><div class="say"><textarea id="say" rows="2" placeholder="想說的話或想做的描寫（數字與物資只認帳本）">' + esc(draft) + '</textarea>' + btn('say', '送出', busy, 'pri') + '</div>';
  return h;
}
function pageVillage() {
  var h = '', miss = C.gateMiss(S), fc = C.raidForecast(S), pn = C.planNet(S);
  if (lastRep && lastRep.day === S.day - 1) h += '<div class="card"><h3>晨報</h3><ul><li>' + lastRep.lines.concat(lastRep.morning).map(esc).join('</li><li>') + '</li></ul></div>';
  h += '<div class="card"><h3>今天要做什麼（行動點 ' + S.ap + '/' + C.CFG.ap + '）</h3><div class="acts">';
  h += '<span class="grp"><select id="who">' + C.FOREMEN.map(function (f) { var away = C.POSTS[S.post[f.id]].away || S.hurt[f.id] > 0; return '<option value="' + f.id + '"' + (away ? ' disabled' : '') + (f.id === talkWho ? ' selected' : '') + '>' + f.n + '（' + f.role + '｜' + C.placeOf(S, f.id) + '）</option>'; }).join('') + '</select>' + btn('talk', '找他談談<small>1 點</small>', busy || S.ap < 1) + '</span>';
  h += btn('hunt', '親自出獵・邊緣<small>1 點</small>', busy || S.ap < 1 || S.lord.hurt > 0, '', ' data-z="edge"');
  h += btn('hunt', '親自出獵・中層<small>2 點' + (S.has.hut2 ? '' : '｜要獵人小屋 Lv2') + '</small>', busy || S.ap < 2 || !S.has.hut2 || S.lord.hurt > 0, '', ' data-z="mid"');
  h += btn('patrol', '巡視村子<small>1 點｜會遇到要你決定的事</small>', busy || S.ap < 1);
  if (S.caravan) { var left = S.caravan.offer - S.caravan.bought; h += '<span class="grp">' + btn('caravan', '接待商隊' + (S.caravan.met ? '（已接待）' : '<small>1 點</small>'), busy || (!S.caravan.met && S.ap < 1)) + (left > 0 ? '<select id="buyn">' + [0, 1, 2].filter(function (n) { return n <= left; }).map(function (n) { return '<option value="' + n + '"' + (n === Math.min(buyN, left) ? ' selected' : '') + '>買 ' + n + ' 人（糧 ' + n * C.CFG.slave.food + '）</option>'; }).join('') + '</select>' : '') + '</span>'; }
  if (C.raidIndex(S.day) >= 0) h += btn('brace', S.braced ? '已在備戰' : '到東村口備戰<small>1 點｜防禦 +' + C.CFG.brace + '</small>', busy || S.braced || S.ap < 1, 'warnb');
  h += '</div><div class="row">' + btn('end', '結束這一天', busy, 'pri') + '</div></div>';
  h += '<div class="card"><h3>升格為聚落</h3>' + (S.tier >= 1 ? '<p>黑木村已經是聚落了。第一版的目標到這裡；你可以繼續經營。</p>' : (miss.length ? '<p class="muted">還缺：</p><ul class="miss"><li>' + miss.map(esc).join('</li><li>') + '</li></ul>' : '<p>條件都滿了。</p>') + btn('promote', '宣布升格', busy || miss.length > 0, 'pri')) + '</div>';
  h += '<div class="card"><h3>預估</h3><p>今晚糧食淨變化約 ' + (pn >= 0 ? '+' : '') + R(pn) + '（要連續 ' + C.CFG.gate.surplusDays + ' 天 ≥ +' + C.CFG.gate.surplus + '，目前 ' + S.run + ' 天）</p>' +
    '<p>' + (fc ? (fc.known ? '魔獸' + (fc.in === 0 ? '今晚' : fc.in + ' 天後') + '來襲' + (fc.str ? '，強度 ' + fc.str + '，防禦要 ' + fc.need + '（現在 ' + C.defense(S, true) + '）' : '，強度不明（蓋瞭望塔才看得到）') : '東邊林子目前安靜') : '') + '</p></div>';
  return h;
}
function pageWork() {
  var h = '<div class="card"><h3>派工（可派 ' + C.labor(S) + ' 人，閒置 ' + C.idle(S) + '）</h3><p class="muted">人口 ' + S.pop + ' 人中約六成五能下田上工，再扣掉民兵 ' + S.mil + ' 人。派工不花行動點。</p>', p = C.production(S);
  var rows = [['farm', '農田', '糧食（含採集、羊圈）+' + R(p.food) + '，全村每天吃 ' + R(p.eat)], ['lumber', '伐木場', '木柴 +' + R(p.wood)], ['quarry', '採石場', '石頭 +' + R(p.stone)], ['sheep', '羊圈', S.assign.sheep ? '糧食與毛皮' : '沒人顧'], ['build', '工地', S.q.length ? S.q.length + ' 件工程，要 ' + C.buildNeed(S) + ' 人' : '沒有工程']];
  rows.forEach(function (r) { var cap = r[0] === 'build' ? C.buildNeed(S) : C.slots(S, r[0]), n = S.assign[r[0]];
    h += '<div class="job"><span class="jn">' + r[1] + '</span>' + btn('dec', '−', n <= 0, 'step', ' data-j="' + r[0] + '"') + '<b>' + n + '/' + cap + '</b>' + btn('inc', '＋', n >= cap || C.idle(S) <= 0, 'step', ' data-j="' + r[0] + '"') + '<span class="muted">' + r[2] + '</span></div>'; });
  h += '<div class="row">' + btn('auto', '自動派工') + '</div></div><div class="card"><h3>領班</h3>';
  var fixed = [];
  C.FOREMEN.forEach(function (f) { var hurt = S.hurt[f.id] > 0;
    if (f.posts.length < 2 && !hurt) { fixed.push(f.n + '：' + C.POSTS[S.post[f.id]].n + '（' + C.POSTS[S.post[f.id]].eff + '）'); return; }
    h += '<div class="job"><span class="jn">' + f.n + '<small>' + f.role + '</small></span>' + (hurt ? '<span class="warn">休養中，還要 ' + S.hurt[f.id] + ' 天</span>' : '<select data-post="' + f.id + '">' + f.posts.map(function (p) { return '<option value="' + p + '"' + (S.post[f.id] === p ? ' selected' : '') + '>' + C.POSTS[p].n + '</option>'; }).join('') + '</select><span class="muted">' + C.POSTS[S.post[f.id]].eff + '</span>') + '</div>'; });
  h += '<p class="muted">固定崗位：' + fixed.join('；') + '</p>';
  return h + '</div>';
}
function pageBuild() {
  var h = '<div class="card"><h3>進行中的工程（最多 ' + C.CFG.queue + ' 件）</h3>';
  if (!S.q.length) h += '<p class="muted">沒有工程。</p>';
  S.q.forEach(function (x, i) { h += '<div class="job"><span class="jn">' + C.B[x.k].n + '</span><b>剩 ' + C.fmt(x.left) + ' 天</b>' + btn('oversee', S.overseen[x.id] ? '今天已監工' : '親自監工<small>1 點｜−1 天</small>', busy || S.overseen[x.id] || S.ap < 1, '', ' data-i="' + i + '"') + '</div>'; });
  h += '</div><div class="card"><h3>可以蓋的</h3>';
  C.buildList(S).forEach(function (b) { if (b.done) return; h += '<div class="bld"><div><b>' + b.n + '</b>' + (b.have ? '<small>已有 ' + b.have + ' 座</small>' : '') + '<br><span class="muted">' + b.cost + '｜' + b.days + ' 天｜' + b.eff + '</span>' + (b.ok ? '' : '<br><span class="warn">' + esc(b.err) + '</span>') + '</div>' + btn('build', '開工', !b.ok, '', ' data-k="' + b.k + '"') + '</div>'; });
  return h + '</div>';
}
function pageMore() {
  return '<div class="card"><h3>帳本紀錄</h3><div class="log">' + S.log.slice().reverse().map(esc).join('<br>') + '</div></div>' +
    (AIT ? '<div class="card"><h3>設定</h3><div class="row">' + btn('optback', (autoBack() ? '☑' : '☐') + ' 送出後回到對話') + '</div><p class="muted">打開時，行動送出後面板會自動收起，回對話讀劇情；右下角的按鈕會顯示天數與剩下的行動點。</p></div>' : '') +
    '<div class="card"><h3>存檔</h3><div class="row">' + btn('undo', '復原上一步') + btn('export', '匯出存檔') + btn('import', '匯入存檔') + btn('newgame', '重新開始', false, 'warnb') + '</div><p class="muted">領主帳本 ' + UIVER + '・規則 ' + C.VER + '・存檔：' + (AIT ? '平台（跟著帳號）' : KS.mode) + '・版本 ' + BUILD + '</p></div>';
}

/* ================= 村莊地圖 ================= */
var MP = window.HMMap, mapSel = '', EDIT = /[?&]edit=1/.test(location.search), editXY = '';
var UPOF = { chief: 'chief2', hut: 'hut2', well: 'well2', egate: 'fence2' };
function qPos(x, qi) { /* 施工中的工程在地圖上的位置 */
  var k = x.k, rev = { chief2: 'chief', hut2: 'hut', well2: 'well', fence2: 'egate' };
  if (rev[k]) return { key: 'f:' + rev[k], a: MP.fixed[rev[k]] };
  if (MP.unique[k]) return { key: 'u:' + k, a: MP.unique[k] };
  var L = MP.lots[k]; if (!L) return null;
  var nth = 0; for (var i = 0; i < qi; i++) if (S.q[i].k === k) nth++;
  var idx = (S.b[k] || 0) + nth, at = L.at[Math.min(idx, L.at.length - 1)];
  return { key: 'l:' + k + ':' + idx, a: { x: at[0], y: at[1], w: L.w } };
}
function anchorOf(key) {
  if (key === 'site') { var q0 = S.q.length ? qPos(S.q[0], 0) : null; return q0 ? { x: q0.a.x, y: q0.a.y, key: q0.key } : { x: MP.fixed.plaza.x, y: MP.fixed.plaza.y, key: 'f:plaza' }; }
  if (key.indexOf(':') > 0) { var t = key.split(':'), L = MP.lots[t[0]], at = L.at[Number(t[1])]; return { x: at[0], y: at[1], key: 'l:' + key }; }
  var f = MP.fixed[key]; return { x: f.x, y: f.y, key: 'f:' + key };
}
function peopleAt() { var o = {}; C.FOREMEN.forEach(function (f) { var a = anchorOf(MP.place[C.placeOf(S, f.id)] || 'plaza'); (o[a.key] = o[a.key] || { a: a, list: [] }).list.push(f); }); return o; }
function mEl(key, a, img, label, cls) {
  return '<button class="mb ' + (cls || '') + (img && !IMG(img) ? ' noimg' : '') + (mapSel === key ? ' on' : '') + '" data-a="msel" data-s="' + key + '" style="left:' + a.x + '%;top:' + a.y + '%;width:' + a.w + '%">' +
    (img && IMG(img) ? '<img src="' + IMG(img) + '" alt="" onerror="this.parentNode.classList.add(\'noimg\');this.remove()">' : '') + '<span>' + label + '</span></button>';
}
function pageMap() {
  var h = '<div class="mapwrap"><div class="map" id="map">' + (IMG(MP.base) ? '<img class="mbase" src="' + IMG(MP.base) + '" alt="" onerror="this.remove()">' : ''), fc = C.raidForecast(S), k, i;
  var qAt = {}; S.q.forEach(function (x, qi) { var p = qPos(x, qi); if (p) qAt[p.key] = { x: x, qi: qi, a: p.a }; });
  for (k in MP.fixed) { var f = MP.fixed[k], up = f.up && S.has[f.up], lab = f.n + (up ? ' Lv2' : '');
    if (k === 'egate' && fc && fc.known) lab = '⚠ ' + lab; if (k === 'mid' && !S.has.hut2) lab += '（未開放）';
    h += mEl('f:' + k, f, up ? f.img2 : f.img, lab, (k === 'plaza' ? 'spot' : '') + (qAt['f:' + k] ? ' work' : '')); }
  for (k in MP.unique) { var u = MP.unique[k], key = 'u:' + k;
    h += S.has[k] ? mEl(key, u, u.img, C.B[k].n) : qAt[key] ? mEl(key, u, 'b_scaffold', C.B[k].n + '（施工）', 'work') : mEl(key, u, '', '＋ ' + C.B[k].n, 'lot'); }
  for (k in MP.lots) { var L = MP.lots[k], n = S.b[k] || 0, qn = S.q.filter(function (x) { return x.k === k; }).length;
    for (i = 0; i < L.at.length; i++) { var a = { x: L.at[i][0], y: L.at[i][1], w: L.w }, key2 = 'l:' + k + ':' + i;
      if (i < n) h += mEl(key2, a, L.img, C.B[k].n); else if (i < n + qn) h += mEl(key2, a, 'b_scaffold', C.B[k].n + '（施工）', 'work');
      else if (i === n + qn && i < C.B[k].max) h += mEl(key2, a, '', '＋ ' + C.B[k].n, 'lot'); } }
  if (S.caravan) h += mEl('f:wgate', { x: MP.fixed.wgate.x + 7, y: MP.fixed.wgate.y + 3, w: 8 }, 'b_caravan', '商隊', 'caravan');
  var pa = peopleAt(); Object.keys(pa).forEach(function (key3) { var g = pa[key3], n2 = g.list.length;
    g.list.forEach(function (f2, j) { var away = C.POSTS[S.post[f2.id]].away && !(S.hurt[f2.id] > 0), hurt = S.hurt[f2.id] > 0;
      h += '<button class="mp' + (mapSel === 'p:' + f2.id ? ' on' : '') + (away ? ' away' : '') + (hurt ? ' hurt' : '') + '" data-a="msel" data-s="p:' + f2.id + '" style="left:' + (g.a.x + (j - (n2 - 1) / 2) * 3.4) + '%;top:' + (g.a.y + 4.5) + '%">' + (IMG('p_' + f2.id) ? '<img src="' + IMG('p_' + f2.id) + '" alt="" onerror="this.remove()">' : '') + '<i>' + f2.n + '</i></button>'; }); });
  h += '</div></div>';
  if (EDIT) h += '<div class="muted">座標：' + editXY + '</div>';
  /* 行動列 */
  var ap = ''; for (i = 0; i < C.CFG.ap; i++) ap += i < S.ap ? '●' : '○';
  h += '<div class="mbar"><span class="ap">' + ap + '</span>' + (C.idle(S) > 0 ? '<span class="warn">閒置 ' + C.idle(S) + ' 人</span>' : '<span class="muted">人手排滿</span>') +
    (fc && fc.known ? '<span class="warn">魔獸' + (fc.in === 0 ? '今晚' : fc.in + ' 天後') + '來襲' + (fc.need ? '（防禦要 ' + fc.need + '）' : '') + '</span>' : '') + (S.caravan ? '<span class="good">商隊在西村口</span>' : '') +
    btn('auto', '自動派工') + btn('patrol', '巡視村子<small>1 點</small>', busy || S.ap < 1) + (S.tier < 1 && !C.gateMiss(S).length ? btn('promote', '宣布升格', busy, 'pri') : '') + btn('end', '結束這一天', busy, 'pri') + '</div>';
  h += mapSel ? sheet() : '<div class="card"><p class="muted">點地圖上的建築、空地或人，就能派工、開工、談話。升格條件與晨報在「村務」頁。</p></div>';
  return h;
}
function stepper(job) { var cap = job === 'build' ? C.buildNeed(S) : C.slots(S, job), n = S.assign[job]; return '<div class="job"><span class="jn">人手</span>' + btn('dec', '−', n <= 0, 'step', ' data-j="' + job + '"') + '<b>' + n + '/' + cap + '</b>' + btn('inc', '＋', n >= cap || C.idle(S) <= 0, 'step', ' data-j="' + job + '"') + '<span class="muted">閒置 ' + C.idle(S) + ' 人</span></div>'; }
function buildCard(k, verb) { var c = C.buildCheck(S, k), d = C.B[k]; return '<p><b>' + (verb || '蓋') + ' ' + d.n + '</b>：' + C.costText(d.cost) + '｜' + d.cost[3] + ' 天｜' + d.eff + (c.ok ? '' : '<br><span class="warn">' + esc(c.err) + '</span>') + '</p><div class="row">' + btn('build', '開工', !c.ok, 'pri', ' data-k="' + k + '"') + '</div>'; }
function sheet() {
  var t = mapSel.split(':'), h = '<div class="card sheet">' + btn('mclose', '✕', false, 'x'), key = mapSel, p = C.production(S), i;
  if (t[0] === 'p') {
    var f = C.FOREMEN.filter(function (x) { return x.id === t[1]; })[0]; if (!f) return '';
    var away = C.POSTS[S.post[f.id]].away, hurt = S.hurt[f.id] > 0;
    h += '<h3>' + f.n + '<small>　' + f.role + '</small></h3><p>現在：' + (hurt ? '<span class="warn">休養中，還要 ' + S.hurt[f.id] + ' 天</span>' : C.POSTS[S.post[f.id]].n + '（' + C.POSTS[S.post[f.id]].eff + '）｜' + C.placeOf(S, f.id)) + '</p>';
    if (f.posts.length > 1 && !hurt) h += '<div class="job"><span class="jn">改派</span><select data-post="' + f.id + '">' + f.posts.map(function (q) { return '<option value="' + q + '"' + (S.post[f.id] === q ? ' selected' : '') + '>' + C.POSTS[q].n + '：' + C.POSTS[q].eff + '</option>'; }).join('') + '</select></div>';
    h += '<div class="row">' + btn('talkto', '找' + f.n + '談談<small>1 點</small>', busy || S.ap < 1 || hurt || (away && !hurt), 'pri', ' data-who="' + f.id + '"') + '</div>' + (away && !hurt ? '<p class="muted">出獵中，傍晚才回來；想談就先改派回村裡。</p>' : '');
    return h + '</div>';
  }
  var title = '', body = '', upk = '';
  if (t[0] === 'f') {
    var F = MP.fixed[t[1]]; title = F.n; upk = UPOF[t[1]] || '';
    if (t[1] === 'cabin') body = '<p>你的住處。一天的事都做完，就回來過夜。</p>';
    else if (t[1] === 'chief') body = '<p>村務與帳冊都在這裡。' + (S.has.chief2 ? '已升為村務廳。' : '') + '</p>';
    else if (t[1] === 'kitchen') body = '<p>全村每天吃掉糧食 ' + R(p.eat) + '。</p>';
    else if (t[1] === 'smith' || t[1] === 'leather' || t[1] === 'mill') body = '<p>有人在崗才有加成。</p>';
    else if (t[1] === 'hut') body = '<p>' + (S.has.hut2 ? '已開放中層出獵。' : '升級後才能進森林中層。') + '</p>';
    else if (t[1] === 'well') body = '<p>人口容量 ' + C.wellCap(S) + '（目前人口 ' + S.pop + '）。</p>';
    else if (t[1] === 'sheep') body = stepper('sheep') + '<p class="muted">有人顧才有糧食與毛皮。</p>';
    else if (t[1] === 'plaza') body = '<p>村子的正中央。</p><div class="row">' + btn('patrol', '巡視村子<small>1 點</small>', busy || S.ap < 1) + '</div>';
    else if (t[1] === 'egate') { var fc = C.raidForecast(S); body = '<p>防禦 ' + C.defense(S, true) + '（民兵 ' + S.mil + ' 人）。' + (fc && fc.known ? '<span class="warn">魔獸' + (fc.in === 0 ? '今晚' : fc.in + ' 天後') + '來襲' + (fc.str ? '，強度 ' + fc.str + '，防禦要 ' + fc.need : '，強度不明（蓋瞭望塔才看得到）') + '。</span>' : '東邊林子目前安靜。') + '</p>' + (C.raidIndex(S.day) >= 0 ? '<div class="row">' + btn('brace', S.braced ? '已在備戰' : '備戰<small>1 點｜防禦 +' + C.CFG.brace + '</small>', busy || S.braced || S.ap < 1, 'warnb') + '</div>' : ''); }
    else if (t[1] === 'wgate') { if (S.caravan) { var left = S.caravan.offer - S.caravan.bought; body = '<p>商隊今天在這裡，只停留一天。</p><div class="row"><span class="grp">' + btn('caravan', '接待商隊' + (S.caravan.met ? '（已接待）' : '<small>1 點</small>'), busy || (!S.caravan.met && S.ap < 1), 'pri') + (left > 0 ? '<select id="buyn">' + [0, 1, 2].filter(function (n) { return n <= left; }).map(function (n) { return '<option value="' + n + '"' + (n === Math.min(buyN, left) ? ' selected' : '') + '>買 ' + n + ' 人（糧 ' + n * C.CFG.slave.food + '）</option>'; }).join('') + '</select>' : '') + '</span></div>'; } else { var nd = S.day + 1; while (nd < S.day + 12 && !C.caravanDay(S, nd)) nd++; body = '<p>通往王都的土路。下一支商隊大約第 ' + nd + ' 天到。</p>'; } }
    else if (t[1] === 'edge') body = '<p>小型獵物，風險低。打 1 場。</p><div class="row">' + btn('hunt', '親自出獵<small>1 點</small>', busy || S.ap < 1 || S.lord.hurt > 0, 'pri', ' data-z="edge"') + '</div>';
    else if (t[1] === 'mid') body = '<p>魔獸出沒，有機會拿到魔獸素材。連打 2 場。</p><div class="row">' + btn('hunt', '親自出獵<small>2 點' + (S.has.hut2 ? '' : '｜要獵人小屋 Lv2') + '</small>', busy || S.ap < 2 || !S.has.hut2 || S.lord.hurt > 0, 'pri', ' data-z="mid"') + '</div>';
  } else if (t[0] === 'u') { title = C.B[t[1]].n; body = S.has[t[1]] ? '<p>' + C.B[t[1]].eff + '</p>' : ''; if (!S.has[t[1]]) upk = t[1]; }
  else if (t[0] === 'l') { var k = t[1], idx = Number(t[2]), have = S.b[k] || 0, L = MP.lots[k]; title = C.B[k].n;
    if (idx < have) body = L.job ? '<p>共 ' + have + ' 座。' + { farm: '今晚糧食（含採集、羊圈）+' + R(p.food), lumber: '今晚木柴 +' + R(p.wood), quarry: '今晚石頭 +' + R(p.stone) }[k] + '</p>' + stepper(k) : '<p>共 ' + have + ' 座，住房 ' + C.housing(S) + '（人口 ' + S.pop + '/' + C.popCap(S) + '）。</p>';
    else upk = k; }
  h += '<h3>' + title + '</h3>' + body;
  var here = null; S.q.forEach(function (x, qi) { var qp = qPos(x, qi); if (qp && qp.key === key) here = { x: x, qi: qi }; });
  if (here) h += '<p>施工中：' + C.B[here.x.k].n + '，剩 ' + C.fmt(here.x.left) + ' 天。</p>' + stepper('build') + '<div class="row">' + btn('oversee', S.overseen[here.x.id] ? '今天已監工' : '親自監工<small>1 點｜−1 天</small>', busy || S.overseen[here.x.id] || S.ap < 1, '', ' data-i="' + here.qi + '"') + '</div>';
  else if (upk && !S.has[upk]) h += buildCard(upk, t[0] === 'f' ? '升級' : '蓋');
  var pa = peopleAt()[key]; if (pa) h += '<p class="muted">在這裡的人：</p><div class="acts">' + pa.list.map(function (f3) { return btn('msel', f3.n + '<small>' + C.POSTS[S.post[f3.id]].n + '</small>', false, '', ' data-s="p:' + f3.id + '"'); }).join('') + '</div>';
  return h + '</div>';
}
function render() {
  var keep = document.activeElement && document.activeElement.id === 'say';
  if (keep) draft = document.activeElement.value;
  var h = storeErr ? '<div class="err">' + esc(storeErr) + '</div>' : '';
  if (!S) h += viewNew();
  else {
    var TABS = [['story', '劇情'], ['map', '地圖'], ['village', '村務'], ['work', '派工'], ['build', '建造'], ['more', '紀錄']], wide = window.innerWidth >= 760;
    if (wide && tab === 'story') tab = 'map';
    if ((S.hunt || S.card) && tab !== 'story' && tab !== 'map') tab = 'village';
    var pg = S.hunt && tab !== 'story' ? pageHunt() : S.card && tab !== 'story' ? pageCard() : { map: pageMap, village: pageVillage, work: pageWork, build: pageBuild, more: pageMore, story: pageStory }[tab]();
    h += topBar() + tutBar() + nextBar() + '<div class="tabs">' + TABS.filter(function (t) { return !(wide && t[0] === 'story'); }).map(function (t) { return '<button data-a="tab" data-k="' + t[0] + '" class="' + (tab === t[0] ? 'sel' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    h += wide ? '<div class="wide"><div class="col">' + pageStory() + '</div><div class="col pg">' + pg + '</div></div>' : '<div class="pg' + (tab === 'story' ? ' full' : '') + '">' + pg + '</div>';
  }
  if (modal) h += '<div class="mask"><div class="modal"><h3>' + esc(modal.title) + '</h3>' + modal.body + '<div class="row">' + modal.buttons.map(function (b, i) { return '<button data-a="modal" data-i="' + i + '" class="' + (i ? '' : 'pri') + '">' + esc(b[0]) + '</button>'; }).join('') + '</div></div></div>';
  var sc = document.querySelector('.pg'), top = sc ? sc.scrollTop : 0, so = document.getElementById('story'), sTop = so ? so.scrollTop : 0, atEnd = !so || so.scrollHeight - so.scrollTop - so.clientHeight < 40;
  app.innerHTML = h;
  var st = document.getElementById('story'); if (st) { if (scrollStory || atEnd) st.scrollTop = st.scrollHeight; else st.scrollTop = sTop; scrollStory = false; }
  var np = document.querySelector('.pg'); if (np) np.scrollTop = top;
  if (keep) { var s = document.getElementById('say'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
}
function say() { var el = document.getElementById('say'), t = (el ? el.value : draft).trim(); if (!t) return; if (busy) { toast('AI 還在回覆，等一下'); return; } draft = ''; preSnap = null; var dg = S.pending.slice(); S.pending = []; sendToAI(t + '\n' + C.stateBlock(S, { digest: dg }), t); }

app.addEventListener('click', function (e) {
  var b = e.target.closest('[data-a]'); if (!b || b.disabled) return; var a = b.dataset.a;
  if (a === 'cls') { var nm = document.getElementById('nm'); nameIn = nm ? nm.value : nameIn; clsIn = b.dataset.k; render(); }
  else if (a === 'start') { preSnap = 'null'; var n2 = document.getElementById('nm'); S = C.newGame(String(Date.now()), { name: (n2 && n2.value.trim()) || '領主', cls: clsIn }); story = []; lastRep = null; KS.del('undo'); KS.del('rep'); save(); render(); arm();
    sendToAI('【開局】我是' + S.lord.name + '（' + C.CLASSES[S.lord.cls].n + '），今天起接下黑木村。\n' + C.stateBlock(S, { events: ['新領主上任的第一個清晨：領主高燒三天後在領主木屋二樓醒來，侍女莉莉絲守在床邊，把一本空白的領主帳本交給領主'] }), '【開局】' + S.lord.name + '（' + C.CLASSES[S.lord.cls].n + '）接下黑木村'); }
  else if (a === 'msel') { mapSel = b.dataset.s; if (S.tut === 0 && /^l:(farm|lumber|quarry)/.test(mapSel)) S.tut = 1; save(); render(); }
  else if (a === 'mclose') { mapSel = ''; render(); }
  else if (a === 'talkto') { if (doAct({ k: 'talk', who: b.dataset.who }) && S.tut === 2) { S.tut = 3; save(); render(); } }
  else if (a === 'optback') { var oo = J('opt') || {}; oo.back = !autoBack(); KS.set('opt', JSON.stringify(oo)); render(); }
  else if (a === 'carry') { var ot = (KS.others || [])[+b.dataset.i]; if (ot) { S = C.migrate(JSON.parse(ot.save)); S.convId = KS.info.chat.id; story = []; lastRep = null; KS.del('undo'); preSnap = 'null'; save(); render(); arm(); sendToAI('【接續進度】我翻開領主帳本，接著之前的日子繼續。\n' + C.stateBlock(S, { digest: S.log.slice(-6) }), '【接續進度】'); } }
  else if (a === 'resend') { if (unsent && AIT) { var u2 = unsent; aitSend(u2.line, u2.block); render(); } }
  else if (a === 'tutskip') { S.tut = -1; save(); render(); }
  else if (a === 'tab') { if (S.tut === 0 && b.dataset.k === 'work') { S.tut = 1; save(); } if ((S.hunt || S.card) && b.dataset.k !== 'story' && b.dataset.k !== 'village' && b.dataset.k !== 'map') { toast(S.hunt ? '你還在森林裡' : '先決定眼前這件事'); return; } tab = b.dataset.k; if (tab === 'story') scrollStory = true; render(); }
  else if (a === 'talk') { var ws = document.getElementById('who'); if (ws) talkWho = ws.value; if (doAct({ k: 'talk', who: talkWho }) && S.tut === 2) { S.tut = 3; save(); render(); } }
  else if (a === 'hunt') doAct({ k: 'hunt', zone: b.dataset.z });
  else if (a === 'caravan') { var sel = document.getElementById('buyn'); doAct({ k: 'caravan', n: sel ? Number(sel.value) : 0 }); }
  else if (a === 'brace') doAct({ k: 'brace' });
  else if (a === 'patrol') doAct({ k: 'patrol' });
  else if (a === 'hact') { var hr = C.huntAct(S, b.dataset.k); if (hr.err) toast(hr.err); save(); render(); }
  else if (a === 'hback') { if (busy) { toast('AI 還在回覆，等一下'); return; } if (S.tut === 3) S.tut = 4; finishWith(C.huntFinish(S)); }
  else if (a === 'card') { if (busy) { toast('AI 還在回覆，等一下'); return; } var snapC = JSON.stringify(S), cr = C.cardChoose(S, Number(b.dataset.i)); if (!cr.err) { var uu = J('undo') || []; uu.push(snapC); KS.set('undo', JSON.stringify(uu.slice(-5))); } finishWith(cr); }
  else if (a === 'promote') doAct({ k: 'promote' });
  else if (a === 'oversee') doAct({ k: 'oversee', i: Number(b.dataset.i) });
  else if (a === 'end') endDay();
  else if (a === 'inc' || a === 'dec') free(function () { return C.setAssign(S, b.dataset.j, S.assign[b.dataset.j] + (a === 'inc' ? 1 : -1)); });
  else if (a === 'auto') free(function () { C.autoAssign(S); });
  else if (a === 'build') free(function () { var r = C.startBuild(S, b.dataset.k); if (r.ok && S.tut === 1) S.tut = 2; if (r.ok) toast(r.moved.length ? '已開工，從' + r.moved.join('、') + '調 ' + r.moved.length + ' 人到工地（可到「派工」調整）' : r.crew < 2 ? '已開工，但工地人手不足' : '已開工'); return r; });
  else if (a === 'opt') { if (!busy) { var dg = S.pending.slice(); S.pending = []; sendToAI(b.dataset.s + '\n' + C.stateBlock(S, { digest: dg }), b.dataset.s); } }
  else if (a === 'say') say();
  else if (a === 'undo') undo();
  else if (a === 'export') showModal('匯出存檔', '<p class="muted">複製下面整段文字保存。</p><textarea readonly rows="8">' + esc(JSON.stringify({ hm: 2, save: S, story: story })) + '</textarea>', [['關閉', closeModal]]);
  else if (a === 'import') showModal('匯入存檔', '<p class="muted">貼上先前匯出的文字。目前的進度會被取代（會先自動備份）。</p><textarea id="imp" rows="8"></textarea>', [['匯入', function () { try { var o = JSON.parse(document.getElementById('imp').value); if (!o || o.hm !== 2 || !o.save || o.save.v !== 2) throw 0; if (S) KS.set('bak.' + Date.now(), JSON.stringify(S)); S = C.migrate(o.save); story = o.story || []; save(); closeModal(); toast('已匯入'); arm(); } catch (x) { toast('這段文字不是領主帳本的存檔'); } }], ['取消', closeModal]]);
  else if (a === 'newgame') showModal('重新開始？', '<p>目前第 ' + S.day + ' 天的進度會清掉（會先自動備份一份）。</p>', [['重新開始', function () { KS.set('bak.' + Date.now(), JSON.stringify(S)); S = null; story = []; lastRep = null; KS.del('save'); KS.del('undo'); KS.del('story'); closeModal(); arm(); }], ['取消', closeModal]]);
  else if (a === 'modal') modal.buttons[Number(b.dataset.i)][1]();
});
app.addEventListener('click', function (e) { if (!EDIT) return; var m = document.getElementById('map'); if (!m || !m.contains(e.target)) return; var r = m.getBoundingClientRect(); editXY = Math.round((e.clientX - r.left) / r.width * 1000) / 10 + ', ' + Math.round((e.clientY - r.top) / r.height * 1000) / 10; var d = document.querySelector('.mapwrap + .muted'); if (d) d.textContent = '座標：' + editXY; }, true);
app.addEventListener('change', function (e) {
  var t = e.target; if (t.dataset.post) free(function () { return C.setPost(S, t.dataset.post, t.value); }); else if (t.id === 'buyn') buyN = Number(t.value); else if (t.id === 'who') talkWho = t.value;
});
app.addEventListener('input', function (e) { if (e.target.id === 'say') draft = e.target.value; else if (e.target.id === 'nm') nameIn = e.target.value; });
app.addEventListener('keydown', function (e) { if (e.target.id === 'say' && e.key === 'Enter' && !e.ctrlKey && !e.shiftKey && !e.isComposing) { e.preventDefault(); say(); } });
window.addEventListener('resize', function () { render(); });

KS.ready.then(function () {
  var sv = J('save'); if (sv && sv.v === 2) S = C.migrate(sv); story = J('story') || []; lastRep = J('rep');
  if (KS.mode === 'memory') storeErr = '這個瀏覽器無法存檔，關掉就會消失，請用「紀錄」頁匯出';
  window.removeEventListener('message', earlyMsg); window.addEventListener('message', onHost);
  if (AIT) { if (S && KS.info && KS.info.chat) S.convId = KS.info.chat.id; aitInit(); }
  render(); post({ t: 'hello', ver: UIVER }); arm(); early.forEach(onHost); early = [];
  window.__hm = { get S() { return S; }, C: C, KS: KS };
});
})();
