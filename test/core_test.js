// node test/core_test.js —— 規則核心測試：不變量 + 機器人走到聚落
'use strict';
var C = require('../core.js'), pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('✗ ' + m); } }
function inv(S, tag) {
  ok(C.used(S) <= C.labor(S), tag + ' 派工超過人手 ' + C.used(S) + '>' + C.labor(S));
  ['food', 'wood', 'stone', 'iron', 'hide', 'mats'].forEach(function (k) { ok(S.res[k] >= 0, tag + ' ' + k + ' 變負'); });
  ok(S.pop <= Math.max(18, C.popCap(S)), tag + ' 人口超過容量');
  ok(S.ap >= 0 && S.ap <= 3, tag + ' 行動點異常');
  ok(S.q.length <= C.CFG.queue, tag + ' 佇列超過');
}
function huntBot(S, zone) { return C.act(S, { k: 'hunt', zone: zone }); }
// 0. 出獵校準
['warrior', 'mage', 'priest'].forEach(function (cls) { ['edge', 'mid'].forEach(function (z) {
  var food = 0, mats = 0, hurt = 0, down = 0, N = 400;
  for (var i = 0; i < N; i++) { var T = C.newGame('h' + cls + z + i, { cls: cls }); T.has.hut2 = 1; T.tut = -1; var f0 = T.res.food; var r = huntBot(T, z); ok(r.ok && r.text.indexOf('【出獵】') === 0 && r.result.indexOf('過程：') > 0, '出獵直接出結果'); food += T.res.food - f0; mats += T.res.mats; if (T.lord.hurt) hurt++; if (T.lord.hurt === 2) down++; inv(T, 'hunt'); }
  console.log(' 出獵 ' + cls + ' ' + z + '：糧食 ' + (food / N).toFixed(1) + '、素材 ' + (mats / N).toFixed(2) + '、受傷 ' + Math.round(hurt / N * 100) + '%（重傷 ' + Math.round(down / N * 100) + '%）');
}); });
// 1. 開局
var S = C.newGame('t1', { name: '測試', cls: 'warrior' });
ok(C.labor(S) === 9, '開局可派 9 人，實際 ' + C.labor(S));
ok(C.used(S) === 9, '開局自動派滿');
ok(C.defense(S) === 25, '開局防禦 25，實際 ' + C.defense(S));
ok(C.gateMiss(S).length > 5, '開局升格條件未滿');
inv(S, '開局');
// 2. 派工上限
C.autoAssign(S); var before = S.assign.farm; C.setAssign(S, 'farm', 99); ok(S.assign.farm <= C.slots(S, 'farm'), '農田不超過工位'); ok(C.used(S) <= C.labor(S), '加人不超過人手');
C.setAssign(S, 'farm', before);
// 3. 建造扣款與錯誤
var w0 = S.res.wood; var r = C.startBuild(S, 'house'); ok(r.ok && S.res.wood === w0 - 40, '房屋扣木 40'); ok(S.q.length === 1, '進佇列');
ok(C.buildCheck(S, 'market').err, '資源不足要擋');
ok(C.act(S, { k: 'promote' }).err, '條件未滿不能升格');
// 4. 行動點
ok(C.act(S, { k: 'talk', who: 'hans' }).ok && S.ap === 2, '談話花 1 點');
ok(C.act(S, { k: 'talk', who: 'alicia' }).err, '艾莉西亞出獵中不能談');
ok(C.act(S, { k: 'oversee', i: 0 }).ok && S.ap === 1, '監工花 1 點');
ok(C.act(S, { k: 'oversee', i: 0 }).err, '同一件一天只能監一次');
ok(C.act(S, { k: 'patrol' }).ok && S.ap === 0 && S.card, '巡視花 1 點並抽到事件');
ok(C.act(S, { k: 'talk', who: 'hans' }).err, '事件沒決定前不能做別的');
var cd = C.cardById(S.card), oi = C.cardOptionCheck(S, cd.o[0]) ? 1 : 0, pc = C.cardChoose(S, oi); ok(pc.ok && !S.card && pc.text.indexOf('【巡視】') === 0, '事件選擇後結算');
ok(C.act(S, { k: 'hunt' }).err, '沒有行動點');
ok(C.act(S, { k: 'brace' }).err, '非襲擊日不能備戰');
var msg = C.actionMessage(S, { text: 'x', result: 'y' }); ok(msg.indexOf('[[HMS]]') > 0 && msg.indexOf('【結果】y') > 0 && msg.indexOf('【不在場】') > 0, '狀態區塊格式');
// 5. 日結
var rep = C.endDay(S); ok(S.day === 2 && S.ap === 3, '換日'); ok(rep.lines.length > 0, '有日結'); inv(S, '第2天');
ok(C.dayEndMessage(S, rep).indexOf('【日結】') === 0, '日結訊息');
// 5b. 等級與新升級
(function () {
  var T = C.newGame('lv', { cls: 'warrior' }); T.res = { food: 500, wood: 900, stone: 900, iron: 90, hide: 6, mats: 0 };
  ok(C.housing(T) === 20, '開局住房 20'); ok(C.startBuild(T, 'house').ok && C.buildCheck(T, 'house').err, '房屋只剩一塊地，蓋了就滿');
  ok(C.startBuild(T, 'upHouse').ok, '可以升級房屋'); C.autoAssign(T); C.endDay(T); C.endDay(T); C.endDay(T);
  ok(T.b.house === 6 && T.lv.house === 1 && C.housing(T) === 26, '6 座其中 1 座 Lv2 → 住房 26，實際 ' + C.housing(T));
  T.q = []; var p0 = C.production(T); T.lv.farm = 1; var p1 = C.production(T); ok(p1.food > p0.food, '農田 Lv2 產量變多');
  T.has.mill2 = 1; ok(C.production(T).food > p1.food, '磨坊 Lv2 加糧'); T.has.kitchen2 = 1; ok(C.production(T).eat < p1.eat, '大廚房 Lv2 省糧');
  ok(C.slots(T, 'sheep') === 1, '羊圈 1 工位'); T.has.sheep2 = 1; ok(C.slots(T, 'sheep') === 2, '羊圈 Lv2 2 工位');
  T.has.smith2 = 1; C.startBuild(T, 'market'); ok(T.q[T.q.length - 1].left === 2, '鐵匠鋪 Lv2 工期 −1');
  T.lv = { house: 6, farm: 0, lumber: 0, quarry: 0 }; ok(C.buildCheck(T, 'upHouse').err, '全部 Lv2 後不能再升');
  ok(C.migrate({ v: 2, b: { house: 5, farm: 2, lumber: 2, quarry: 2 }, has: {}, q: [], assign: { farm: 0, lumber: 0, quarry: 0, sheep: 0, build: 0 }, pop: 18, mil: 3, res: {}, post: {}, hurt: {} }).lv.house === 0, '舊存檔補等級欄位');
})();
var maxCode = 0;
// 6. 確定性：同種子同操作結果相同
function play(seed, verbose, smart) {
  var S = C.newGame(seed, { cls: 'warrior' }), done = 0;
  for (var d = 1; d <= 60 && !done; d++) {
    var want = [];
    if (!S.has.well2 && S.pop >= C.wellCap(S) - 4) want.push('well2');
    var hk = C.buildCheck(S, 'house').err && /用完/.test(C.buildCheck(S, 'house').err) ? 'upHouse' : 'house';
    if (C.housing(S) < 28 && S.pop >= C.housing(S) - 2) want.push(hk);
    ['market', 'barracks', 'tower', 'chief2', 'well2', 'hut2'].forEach(function (k) { want.push(k); });
    if (C.housing(S) < 28) want.push(hk);
    if (C.planNet(S) < 6 && S.assign.farm >= C.slots(S, 'farm')) want.unshift(/用完/.test(C.buildCheck(S, 'farm').err || '') ? 'upFarm' : 'farm');
    if (smart) { if (S.day > 4) want.push('upLumber'); if (S.day > 8) want.push('mill2', 'kitchen2', 'smith2'); }
    want.forEach(function (k) { if (C.buildCheck(S, k).ok) C.startBuild(S, k); });
    C.autoAssign(S);
    if (C.raidIndex(S.day) >= 0) C.act(S, { k: 'brace' });
    if (S.caravan) C.act(S, { k: 'caravan', n: S.net >= 3 ? 2 : 0 });
    if (S.q.length && S.ap) C.act(S, { k: 'oversee', i: 0 });
    while (S.ap > 0) { var z = S.has.hut2 && S.ap >= 2 && S.res.mats < 4 ? 'mid' : 'edge'; if (huntBot(S, z).err) break; }
    inv(S, seed + ' d' + d);
    var code = C.packSave(S), T2 = C.unpackSave(code); maxCode = Math.max(maxCode, code.length);
    ok(T2 && C.packSave(T2) === code, '存檔碼來回一致 ' + seed + ' d' + d); if (T2 && C.packSave(T2) !== code && !global.__shown) { global.__shown = 1; console.log(code); console.log(C.packSave(T2)); }
    if (T2) { var e1 = C.clone(S), e2 = C.clone(T2); C.endDay(e1); C.endDay(e2); ok(['food', 'wood', 'stone', 'iron', 'hide', 'mats'].every(function (k) { return Math.abs(e1.res[k] - e2.res[k]) < 0.2; }) && e1.pop === e2.pop && e1.day === e2.day && e1.mil === e2.mil && C.defense(e1) === C.defense(e2) && e1.q.length === e2.q.length, '重建後跑一天結果相同 ' + seed + ' d' + d); }
    if (!C.gateMiss(S).length) { var pr = C.act(S, { k: 'promote' }); ok(pr.ok, '升格應成功'); done = d; break; }
    C.endDay(S);
    if (verbose && d % 5 === 0) console.log(' d' + d, 'pop', S.pop + '/' + C.popCap(S), 'res', JSON.stringify(S.res, function (k, v) { return typeof v === 'number' ? Math.round(v) : v; }), 'def', C.defense(S), 'miss', C.gateMiss(S).join(' '));
  }
  return { day: done, S: S };
}
var a = play('same'), b = play('same'); ok(a.day === b.day && JSON.stringify(a.S.res) === JSON.stringify(b.S.res), '同種子結果相同');
var days = [], lost = 0;
for (var i = 0; i < 100; i++) { var g = play('s' + i); days.push(g.day || 99); lost += g.S.stats.lost; }
days.sort(function (x, y) { return x - y; });
console.log('機器人升聚落：中位 ' + days[50] + '、最早 ' + days[0] + '、最晚 ' + days[99] + '、未達 ' + days.filter(function (d) { return d === 99; }).length + '；襲擊失守合計 ' + lost);
ok(days[50] >= 16 && days[50] <= 26, '中位數應在 16～26 天，實際 ' + days[50]);
ok(days[99] < 99, '全部都要能升格');
var d2 = []; for (var i3 = 0; i3 < 100; i3++) d2.push(play('s' + i3, false, true).day || 99); d2.sort(function (x, y) { return x - y; });
console.log('會用升級的機器人：中位 ' + d2[50] + '、最早 ' + d2[0] + '、最晚 ' + d2[99]);
console.log('存檔碼最長 ' + maxCode + ' 字'); ok(maxCode < 420, '存檔碼要短');
ok(C.unpackSave('壞掉') === null && C.unpackSave('[2,1]') === null, '壞的存檔碼不會當掉');
if (process.argv[2]) play(process.argv[2], true);
// 5c 完工後調去的人自己回去；收留上限
(function () {
  var S = C.newGame('back', { cls: 'warrior' }); S.tut = 0; C.autoAssign(S); S.res.wood = 200; S.res.stone = 200;
  var l0 = S.assign.lumber, q0 = S.assign.quarry, r = C.startBuild(S, 'house');
  ok(r.ok && r.moved.length === 2 && S.assign.lumber + S.assign.quarry === l0 + q0 - 2, '開工從伐木場、採石場調 2 人');
  var T = C.unpackSave(C.packSave(S)); ok(T.q[0].from.lumber + T.q[0].from.quarry === 2, '存檔碼記得調了幾個人');
  for (var i = 0; i < 4 && S.q.length; i++) C.endDay(S);
  ok(!S.q.length && S.assign.lumber === l0 && S.assign.quarry === q0, '完工後人回到原崗位 ' + S.assign.lumber + '/' + l0 + ' ' + S.assign.quarry + '/' + q0);
  S.caravan = { offer: 2, bought: 0, met: false }; S.res.food = 80; var bm = C.buyMax(S);
  ok(bm.n === 0 && /糧食不夠/.test(bm.why), '糧食不夠時收留上限 0 並說明原因');
  S.res.food = 60 + S.pop * 4; ok(C.buyMax(S).n >= 1 || /住房/.test(C.buyMax(S).why), '糧食夠就能收留');
})();
// 5d 市集交易要接待商隊才算；升格前民兵練到門檻就停
(function () {
  var S = C.newGame('trade', { cls: 'warrior' }); S.tut = 0; S.has.market = 1; S.caravan = { offer: 2, bought: 0, met: false };
  ok(S.trades === 0 && C.gateMiss(S).some(function (t) { return /市集交易/.test(t); }), '商隊只是來了不算市集交易');
  C.act(S, { k: 'caravan', n: 0 }); ok(S.trades === 1, '接待商隊算一次市集交易'); C.act(S, { k: 'caravan', n: 0 }); ok(S.trades === 1, '同一天再按不重複算');
  var T = C.newGame('mil', { cls: 'warrior' }); T.tut = 0; T.has.barracks = 1; T.pop = 40; T.res.food = 9999; C.autoAssign(T);
  for (var i = 0; i < 12; i++) C.endDay(T); ok(T.mil === C.CFG.gate.mil, '升格前民兵停在門檻 ' + T.mil);
  T.tier = 1; for (i = 0; i < 6; i++) C.endDay(T); ok(T.mil > C.CFG.gate.mil, '升格後繼續訓練 ' + T.mil);
})();
console.log(pass + ' 通過，' + fail + ' 失敗'); process.exit(fail ? 1 : 0);
