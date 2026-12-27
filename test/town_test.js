// node test/town_test.js [種子] —— 聚落 → 鎮：規則檢查＋機器人從第 1 天玩到升鎮
'use strict';
var path = require('path'), C = require(path.join(__dirname, '../core.js')), pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; if (fail < 25) console.log('✗ ' + m); } }
function rich(tier) { var S = C.newGame('town', { cls: 'warrior' }); S.tut = -1; S.tier = tier; S.res = { food: 5000, wood: 5000, stone: 5000, iron: 500, hide: 0, mats: 20 }; return S; }
function full(tier) { var S = rich(tier); S.b = { house: 6, farm: 3, lumber: 3, quarry: 3 }; S.lv = { house: 6, farm: 3, lumber: 3, quarry: 3 }; S.lv3 = { house: 6, farm: 3, lumber: 3, quarry: 3 }; Object.keys(C.B).forEach(function (k) { if (!C.B[k].multi && !C.B[k].up) S.has[k] = 1; }); S.pop = 48; S.mil = C.milGoal(S); S.trades = 9; return S; }
// 建築的階段、前置、等級
var S = rich(0); ok(/升聚落之後/.test(C.buildCheck(S, 'granary').err), '村階段不能蓋糧倉');
S = rich(1); ok(/要先有/.test(C.buildCheck(S, 'fence3').err), '石牆要先有柵欄 Lv2'); ok(/要先有 Lv2/.test(C.buildCheck(S, 'upHouse3').err), '房屋要先 Lv2 才能 Lv3');
S.lv.house = 2; ok(C.startBuild(S, 'upHouse3').ok, '有 Lv2 就能升 Lv3'); for (var i = 0; i < 6; i++) C.endDay(S); ok(C.lv3(S, 'house') === 1 && C.lv2(S, 'house') === 2 && C.housing(S) === 8 + 6 + 3 * 4, '住房算法 ' + C.housing(S));
ok(C.lvAt(S, 'house', 0) === 3 && C.lvAt(S, 'house', 1) === 2 && C.lvAt(S, 'house', 2) === 1, '第幾座是幾級');
// 新居民
S = rich(1); ok(C.foremen(S).length === 18 && C.act(S, { k: 'talk', who: 'rosa' }).err, '酒館蓋好前沒有羅莎'); C.startBuild(S, 'tavern'); C.setAssign(S, 'build', 2); for (i = 0; i < 6 && !S.has.tavern; i++) C.endDay(S);
ok(S.has.tavern && C.foremen(S).length === 19 && C.act(S, { k: 'talk', who: 'rosa' }).ok, '酒館蓋好後羅莎在'); ok(C.presence(S, '酒館').here.join() === '羅莎', '羅莎在酒館');
var d0 = C.defense(S); S.has.chapel = 1; ok(C.defense(S) === d0 + 10, '禮拜堂防禦 +10');
S = rich(1); C.startBuild(S, 'tavern'); C.setAssign(S, 'build', 2); var rp; for (i = 0; i < 6 && !S.has.tavern; i++) rp = C.endDay(S); var dm = C.dayEndMessage(S, rp); ok(/【在場】莉莉絲、羅莎/.test(dm) && !/【不在場】[^\n]*羅莎/.test(dm) && dm.indexOf('明天') < 0, '羅莎第一個清晨在場'); C.endDay(S); ok(!/【在場】[^\n]*羅莎/.test(C.stateBlock(S)), '第二天起回到酒館');
ok(C.stateBlock(full(2)).indexOf('領主府') > 0 && C.stateBlock(full(2)).indexOf('領主木屋') < 0 && C.stateBlock(full(2)).indexOf('奧爾托（鎮公所）') > 0 && C.packSave(full(2)).indexOf('領主木屋') > 0, '升鎮後地名跟著改，存檔不變');
// 糧食換鐵
S = rich(1); S.has.market = 1; S.caravan = { offer: 2, bought: 0, met: false }; C.act(S, { k: 'caravan', n: 0, iron: 3 }); ok(S.res.iron === 500, '市集 Lv1 不能換鐵');
S.has.market2 = 1; var f0 = S.res.food, r = C.act(S, { k: 'caravan', n: 0, iron: 99 }); ok(S.res.iron === 500 + C.CFG.barter.max && S.res.food === f0 - C.CFG.barter.max * C.CFG.barter.food && /換到鐵/.test(r.result), '換鐵有上限'); C.act(S, { k: 'caravan', n: 0, iron: 5 }); ok(S.res.iron === 500 + C.CFG.barter.max, '同一次商隊不能超過上限');
// 請勘與獸潮
S = full(1); ok(!C.gateMiss(S).length, '全滿時條件齊：' + C.gateMiss(S).join('、')); S.day = 40; ok(C.act(S, { k: 'promote' }).err, '聚落不能再按升格為聚落');
var iron = S.res.iron; r = C.act(S, { k: 'petition' }); ok(r.ok && S.horde.day === 42 && S.res.iron === iron - C.CFG.town.iron, '請勘後兩天獸潮'); ok(C.act(S, { k: 'petition' }).err, '不能重複請勘');
ok(C.raidOn(S, 42).horde && C.raidForecast(S).horde, '看得到獸潮預告'); C.endDay(S); C.endDay(S); ok(S.day === 42 && C.act(S, { k: 'brace' }).ok, '獸潮當天能備戰');
var T = C.clone(S), rep = C.endDay(S); ok(S.tier === 2 && !S.horde && S.tierDay === 43 && rep.narrate.join().indexOf('升格為鎮') > 0, '守住就升鎮'); ok(C.stateBlock(S).indexOf('維克多') > 0 && C.stateBlock(S).indexOf('鎮') > 0, '勘定官在場'); C.endDay(S); ok(C.stateBlock(S).indexOf('維克多') < 0, '隔天勘定官離開');
T.mil = 0; T.has.fence3 = 0; T.has.granary = 0; T.res = { food: 1000, wood: 1000, stone: 1000, iron: 0, hide: 0, mats: 10 }; T.assign = { farm: 0, lumber: 0, quarry: 0, sheep: 0, build: 0 }; Object.keys(T.post).forEach(function (k) { if (T.post[k] !== 'home') T.hurt[k] = 5; });
rep = C.endDay(T); ok(T.tier === 1 && T.horde && T.horde.day === 47 && T.horde.n === 2, '守不住：五天後再來'); ok(Math.abs(T.res.wood - 800) < 1, '守不住損失兩成 ' + T.res.wood);
// 每個階段的最高強度都守得住
[[1, 60], [1, 80], [2, 90]].forEach(function (x) { var F = full(x[0]); F.braced = true; ok(C.defense(F, true) >= x[1] * 1.2, '階段 ' + x[0] + ' 強度 ' + x[1] + ' 要守得住，最高防禦 ' + C.defense(F, true)); });
var V = full(0); ['fence3', 'tower2', 'barracks2', 'market2', 'herb2', 'smith3', 'chief3', 'granary', 'tavern', 'chapel'].forEach(function (k) { delete V.has[k]; }); V.pop = 36; V.tier = 1; V.mil = C.milGoal(V); V.post.alicia = 'guard'; V.braced = true; ok(C.defense(V, true) >= 72, '沒蓋鎮的建築也守得住強度 60：' + C.defense(V, true));
S = full(2); S.tierDay = 43; var ss = []; for (var d = 43; d < 80; d++) { var q = C.raidOn(S, d); if (q) ss.push(q.str); } ok(ss.join() .indexOf('70,80,90,90') === 0, '升鎮後強度 ' + ss.join());
// 舊存檔碼
var old = '[1,3,"abc",19,2,1,28,9,"領主",0,0,[2000,410,90,370,0,60],[6,2,3,2],[4,1,0,0],2047,[],[4,6,2,1,0],"000000000000000000","000000000000000000",3,2,40,0,0,0,[3,0,2,5],-1,0,"",[0,0],"村長屋"]', O = C.unpackSave(old);
ok(O && O.tier === 1 && O.pop === 28 && O.horde === null && C.lv3(O, 'house') === 0 && O.lv.house === 4, '舊存檔碼讀得進來');
var M = C.clone(O); delete M.lv3; delete M.horde; delete M.tierDay; C.migrate(M); C.endDay(M); ok(M.day === 20, '舊存檔補欄位後能繼續玩');
// 機器人
var maxCode = 0;
function play(seed, opt) {
  opt = opt || {}; var S = C.newGame(seed, { cls: opt.cls || 'warrior' }), out = { t1: 0, ask: 0, t2: 0, built: [], lost1: 0, minFood: 1e9, first: {} };
  for (var day = 1; day <= 120; day++) {
    var want = [], hk = /用完/.test(C.buildCheck(S, 'house').err || '') ? 'upHouse' : 'house';
    if (S.tier < 1) {
      if (!S.has.well2 && S.pop >= C.wellCap(S) - 4) want.push('well2'); if (C.housing(S) < 28 && S.pop >= C.housing(S) - 2) want.push(hk);
      want.push('market', 'barracks', 'tower', 'chief2', 'well2', 'hut2'); if (C.housing(S) < 28) want.push(hk);
      if (C.planNet(S) < 6 && S.assign.farm >= C.slots(S, 'farm')) want.unshift(/用完/.test(C.buildCheck(S, 'farm').err || '') ? 'upFarm' : 'farm');
    } else if (S.tier < 2) {
      if (S.pop >= C.housing(S) - 2 && C.housing(S) < 44) want.push(hk === 'house' ? 'house' : C.lv2(S, 'house') < 6 ? 'upHouse' : 'upHouse3');
      if (C.planNet(S) < 12 && S.assign.farm >= C.slots(S, 'farm') - 1) want.push(/用完/.test(C.buildCheck(S, 'farm').err || '') ? (C.lv2(S, 'farm') < 3 ? 'upFarm' : 'upFarm3') : 'farm', 'mill2', 'kitchen2');
      want.push('fence2', 'market2'); if (opt.extra) want.push('tavern'); want.push('barracks2'); if (opt.extra) want.push('chapel'); want.push('chief3', 'fence3', 'tower2', 'granary'); if (C.housing(S) < 44) want.push(C.lv2(S, 'house') < 6 ? 'upHouse' : 'upHouse3'); want.push('upFarm', 'upFarm3', 'mill2');
    }
    // 照優先順序存錢：排最前面、還沒蓋的那件買不起就等，不先花在後面的
    for (var w = 0; w < want.length; w++) { var c = C.buildCheck(S, want[w]); if (c.ok) { C.startBuild(S, want[w]); out.built.push(day + ':' + C.B[want[w]].n); } else if (S.tier === 1 && /資源不足/.test(c.err)) break; }
    C.autoAssign(S);
    if (S.tier === 1) { while (C.planNet(S) < 14 && S.assign.farm < C.slots(S, 'farm')) { var from = S.assign.lumber >= S.assign.quarry ? 'lumber' : 'quarry'; if (!S.assign[from]) break; S.assign[from]--; S.assign.farm++; } }
    var tr = C.raidOn(S, S.day); C.setPost(S, 'alicia', tr && C.defense(S, true) + C.CFG.brace < tr.str * 1.2 ? 'guard' : 'hunt'); if (tr) C.act(S, { k: 'brace' });
    if (S.caravan) C.act(S, { k: 'caravan', n: S.net >= 3 ? 3 : 0, iron: S.tier === 1 && S.res.iron < 40 && S.res.food > 250 ? Math.floor((S.res.food - 250) / C.CFG.barter.food) : 0 });
    if (S.q.length && S.ap) C.act(S, { k: 'oversee', i: 0 });
    while (S.ap > 0) { var z = S.has.hut2 && S.ap >= 2 && S.res.mats < (S.tier ? C.CFG.town.mats : 4) ? 'mid' : 'edge'; if (C.act(S, { k: 'hunt', zone: z }).err) break; }
    ok(C.used(S) <= C.labor(S) && S.pop <= Math.max(18, C.popCap(S)) && ['food', 'wood', 'stone', 'iron', 'hide', 'mats'].every(function (k) { return S.res[k] >= 0; }), seed + ' d' + day + ' 不變量');
    var code = C.packSave(S), U = C.unpackSave(code); maxCode = Math.max(maxCode, code.length); ok(U && C.packSave(U) === code, seed + ' d' + day + ' 存檔碼來回');
    if (U) { var e1 = C.clone(S), e2 = U; C.endDay(e1); C.endDay(e2); ok(e1.pop === e2.pop && e1.tier === e2.tier && e1.mil === e2.mil && C.defense(e1) === C.defense(e2) && Math.abs(e1.res.food - e2.res.food) < 0.3 && JSON.stringify(e1.horde) === JSON.stringify(e2.horde), seed + ' d' + day + ' 重建後跑一天相同'); }
    if (!C.gateMiss(S).length) { if (S.tier === 0) { C.act(S, { k: 'promote' }); out.t1 = day; } else if (S.tier === 1) { var p = C.act(S, { k: 'petition' }); ok(p.ok, '請勘應成功'); out.ask = day; } }
    if (S.tier === 1) { out.minFood = Math.min(out.minFood, S.res.food); C.gateMiss(S).forEach(function (t) { out.first[t.split(' ')[0]] = day; }); }
    C.endDay(S); if (opt.v && day % 3 === 0) console.log(' d' + day, 'T' + S.tier, '人' + S.pop + '/' + C.popCap(S), '兵' + S.mil, '防' + C.defense(S), Object.keys(S.res).map(function (k) { return k + Math.round(S.res[k]); }).join(' '), '淨' + Math.round(S.net), S.q.map(function (x) { return C.B[x.k].n; }).join('+'), '｜缺', S.tier === 1 ? C.gateMiss(S).join('、') : '');
    if (S.tier === 2 && !out.t2) { out.t2 = S.day; out.at = C.clone(S); if (!opt.more) break; }
  }
  out.S = S; return out;
}
function med(a) { a = a.slice().sort(function (x, y) { return x - y; }); return { m: a[Math.floor(a.length / 2)], lo: a[0], hi: a[a.length - 1] }; }
module.exports = { play: play, C: C };
if (process.argv[2]) { var g1 = play(process.argv[2], { v: 1, extra: process.argv[3] === 'extra' }); console.log(g1.built.join(' ')); process.exit(0); }
[['只蓋必要的', {}], ['加蓋酒館、禮拜堂', { extra: 1 }], ['法師', { cls: 'mage' }]].forEach(function (x) {
  var N = 100, t1 = [], t2 = [], span = [], lost = 0, miss = 0, last = {}, food = [], iron = [];
  for (var i = 0; i < N; i++) { var g = play('t' + i, x[1]); if (!g.t2) { miss++; continue; } t1.push(g.t1); t2.push(g.t2); span.push(g.t2 - g.t1); lost += g.S.stats.lost; iron.push(Math.round(g.S.res.iron)); food.push(Math.round(g.S.res.food)); Object.keys(g.first).forEach(function (k) { if (g.first[k] === g.ask - 1 || g.first[k] === g.ask) last[k] = (last[k] || 0) + 1; }); }
  var a = med(t2), b = med(span); console.log(x[0] + '：升鎮中位第 ' + a.m + ' 天（' + a.lo + '～' + a.hi + '），聚落到鎮 ' + b.m + ' 天（' + b.lo + '～' + b.hi + '），未達 ' + miss + '，失守 ' + lost + '，升鎮時存糧中位 ' + med(food).m + '、鐵 ' + med(iron).m + '；最後才齊的：' + JSON.stringify(last));
  ok(!miss, x[0] + ' 全部要能升鎮');
});
console.log('存檔碼最長 ' + maxCode); ok(maxCode <= 300, '存檔碼 300 字內');
console.log(pass + ' 通過，' + fail + ' 失敗'); process.exit(fail ? 1 : 0);
