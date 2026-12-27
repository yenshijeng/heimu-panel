/* 黑木村 v2 規則核心 core.js —— 一天一回合。瀏覽器掛 window.HMCore，Node 用 module.exports。
 * 所有數字只在這裡；介面與 AI 都不自己算。 */
(function (G) {
'use strict';
var VER = '3.1.1';
var CFG = {
  laborRate: 0.65, ap: 3, queue: 2, buildCrew: 2,
  jobs: {
    farm:   { n: '農田',   slots: 2, per: 7,  res: 'food'  },
    lumber: { n: '伐木場', slots: 2, per: 16, res: 'wood'  },
    quarry: { n: '採石場', slots: 2, per: 8,  res: 'stone' },
    sheep:  { n: '羊圈',   slots: 1, per: 2,  res: 'food'  }
  },
  gate: { pop: 26, housing: 28, def: 38, mil: 6, surplusDays: 3, surplus: 5, mats: 4, lump: { wood: 130, stone: 80 } },
  /* 聚落 → 鎮：條件齊了請王都勘定，兩天後的夜裡獸潮來襲，守住才升鎮 */
  town: { pop: 40, housing: 44, def: 85, mil: 14, food: 400, mats: 14, iron: 40, trades: 4, need: ['fence3', 'tower2', 'barracks2', 'market2', 'chief3', 'granary'] },
  horde: { str: 80, wait: 2, again: 5, loss: 0.2 }, barter: { food: 15, max: 10 },
  immig: 0.5, settle: { food: 60, keep: 4 }, hideRate: 3,
  raidFirst: 7, raidEvery: 5, raidStr: [14, 22, 30, 40, 50], raidCap: 60, raidCapTown: 90, raidWarn: 2, brace: 8
};
/* cost: [木, 石, 鐵, 工期(滿編天數)]；multi=可蓋多座；up=升級(只有一次) */
var B = {
  house:    { n: '房屋',         cost: [40, 10, 0, 2], multi: 1, max: 6, eff: '住房 +4' },
  farm:     { n: '農田',         cost: [20, 0, 0, 1],  multi: 1, max: 3, eff: '工位 +2' },
  lumber:   { n: '伐木場',       cost: [30, 10, 0, 1], multi: 1, max: 3, eff: '工位 +2' },
  quarry:   { n: '採石場',       cost: [30, 0, 0, 1],  multi: 1, max: 3, eff: '工位 +2' },
  upHouse:  { n: '房屋 Lv2',     cost: [25, 15, 0, 1], up: 'house',  eff: '一座房屋住 4→6 人' },
  upFarm:   { n: '農田 Lv2',     cost: [20, 5, 0, 1],  up: 'farm',   eff: '一座農田每天糧 7→9' },
  upLumber: { n: '伐木場 Lv2',   cost: [15, 10, 2, 1], up: 'lumber', eff: '一座伐木場每天木 16→20' },
  upQuarry: { n: '採石場 Lv2',   cost: [30, 0, 2, 1],  up: 'quarry', eff: '一座採石場每天石 8→10' },
  well2:    { n: '水井 Lv2',     cost: [40, 30, 0, 2], eff: '人口容量 24→60' },
  chief2:   { n: '村長屋 Lv2',   cost: [70, 40, 4, 3], eff: '流民來訪機率提高' },
  hut2:     { n: '獵人小屋 Lv2', cost: [40, 10, 5, 2], eff: '開放中層出獵、毛皮 +2' },
  fence2:   { n: '柵欄 Lv2',     cost: [50, 10, 6, 2], eff: '防禦 10→18' },
  smith2:   { n: '鐵匠鋪 Lv2',   cost: [40, 20, 6, 2], eff: '之後開工的工期 −1 天（最少 1 天）' },
  kitchen2: { n: '大廚房 Lv2',   cost: [40, 15, 0, 2], eff: '每天口糧消耗 −10%' },
  leather2: { n: '皮革工坊 Lv2', cost: [30, 10, 2, 2], eff: '毛皮 2 張就能跟商隊換鐵 1（原本 3 張）' },
  mill2:    { n: '磨坊 Lv2',     cost: [50, 20, 2, 2], eff: '每座有人的農田每天多 2 糧' },
  sheep2:   { n: '羊圈 Lv2',     cost: [30, 0, 0, 1],  eff: '羊圈工位 1→2' },
  market:   { n: '市集',         cost: [70, 30, 5, 3], eff: '商隊每 3 天來、可收留 2 人' },
  tower:    { n: '瞭望塔',       cost: [60, 30, 0, 3], eff: '防禦 +10、提前 3 天預警並看得到強度' },
  barracks: { n: '兵營',         cost: [60, 40, 5, 3], eff: '民兵上限 3→10' },
  herb:     { n: '草藥屋',       cost: [50, 20, 0, 2], eff: '受傷休養 −1 天' },
  /* 以下要升聚落之後才能蓋（tier: 1）；req 是要先有的建築。只能往後加，存檔碼靠順序認 */
  upHouse3:  { n: '房屋 Lv3',     cost: [40, 20, 5, 2], up: 'house',  to: 3, tier: 1, eff: '一座房屋住 6→8 人' },
  upFarm3:   { n: '農田 Lv3',     cost: [30, 10, 4, 1], up: 'farm',   to: 3, tier: 1, eff: '一座農田每天糧 9→11' },
  upLumber3: { n: '伐木場 Lv3',   cost: [20, 15, 6, 1], up: 'lumber', to: 3, tier: 1, eff: '一座伐木場每天木 20→24' },
  upQuarry3: { n: '採石場 Lv3',   cost: [35, 0, 6, 1],  up: 'quarry', to: 3, tier: 1, eff: '一座採石場每天石 10→12' },
  fence3:    { n: '石牆',         cost: [50, 80, 30, 4], tier: 1, req: 'fence2', eff: '防禦 18→30' },
  tower2:    { n: '瞭望塔 Lv2',   cost: [50, 40, 15, 3], tier: 1, req: 'tower', eff: '防禦 +10→+15、提前 4 天預警' },
  barracks2: { n: '兵營 Lv2',     cost: [70, 40, 25, 3], tier: 1, req: 'barracks', eff: '民兵上限 10→20（最多佔人口三成五）' },
  market2:   { n: '市集 Lv2',     cost: [60, 30, 10, 3], tier: 1, req: 'market', eff: '商隊可收留 3 人、可以用糧食換鐵' },
  herb2:     { n: '草藥屋 Lv2',   cost: [50, 20, 6, 2], tier: 1, req: 'herb', eff: '受傷休養再 −1 天' },
  smith3:    { n: '鐵匠鋪 Lv3',   cost: [50, 30, 40, 3], tier: 1, req: 'smith2', eff: '每個民兵防禦 3→4' },
  chief3:    { n: '鎮公所',       cost: [80, 50, 15, 3], tier: 1, req: 'chief2', eff: '流民來訪機率再提高' },
  granary:   { n: '糧倉',         cost: [70, 30, 5, 3], tier: 1, eff: '襲擊失守時糧食不損失；升鎮要存糧 400' },
  tavern:    { n: '酒館',         cost: [70, 30, 10, 3], tier: 1, eff: '羅莎來開店：流民來訪機率 +40%，每天多用糧 5' },
  chapel:    { n: '禮拜堂',       cost: [50, 50, 10, 3], tier: 1, eff: '艾德蒙來主持：防禦 +10、民兵一次練 2 人' }
};
var PER2 = { farm: 9, lumber: 20, quarry: 10 }, PER3 = { farm: 11, lumber: 24, quarry: 12 }, HOUSE = [4, 6, 8];
/* 領班（全部成年）：posts[0] 是預設崗位；need 是那棟建築蓋好才會來的人。只能往後加，存檔碼靠順序認 */
var FOREMEN = [
  { id: 'otto',    n: '奧爾托',   role: '村長兼會計',     posts: ['office'] },
  { id: 'lilith',  n: '莉莉絲',   role: '鐵匠學徒、侍女', posts: ['maid', 'build'] },
  { id: 'alicia',  n: '艾莉西亞', role: '獵人',           posts: ['hunt', 'guard'] },
  { id: 'baron',   n: '巴隆',     role: '鐵匠',           posts: ['smith', 'build'] },
  { id: 'martha',  n: '瑪莎',     role: '廚娘',           posts: ['kitchen'] },
  { id: 'pierre',  n: '皮埃爾',   role: '皮革匠',         posts: ['leather'] },
  { id: 'huey',    n: '修伊',     role: '木匠',           posts: ['build', 'mill'] },
  { id: 'lucy',    n: '露西',     role: '編織工',         posts: ['weave'] },
  { id: 'toby',    n: '托比',     role: '牧羊人',         posts: ['sheep'] },
  { id: 'anna',    n: '安娜',     role: '採集女工',       posts: ['gather', 'farm'] },
  { id: 'hans',    n: '漢斯',     role: '老農夫',         posts: ['farm'] },
  { id: 'grete',   n: '格蕾特',   role: '農婦',           posts: ['farm', 'pickle'] },
  { id: 'dick',    n: '迪克',     role: '民兵隊長',       posts: ['captain', 'farm'] },
  { id: 'jenny',   n: '珍妮',     role: '農婦（有孕）',   posts: ['home'] },
  { id: 'sam',     n: '山姆',     role: '樵夫、民兵',     posts: ['lumber', 'guard'] },
  { id: 'franz',   n: '弗朗茨',   role: '採石匠',         posts: ['quarry', 'build'] },
  { id: 'kath',    n: '凱瑟琳',   role: '洗衣婦、雜工',   posts: ['chores'] },
  { id: 'franz2',  n: '小弗朗茨', role: '採石學徒',       posts: ['quarry', 'build'] },
  { id: 'rosa',    n: '羅莎',     role: '酒館老闆',       posts: ['tavern'], need: 'tavern' },
  { id: 'edmund',  n: '艾德蒙',   role: '神官',           posts: ['chapel'], need: 'chapel' }
];
var GUEST = '維克多'; /* 王都勘定官：只在升鎮那天早上出場，沒有崗位 */
var POSTS = {
  office:  { n: '處理村務',   place: '村長屋',     eff: '流民來訪機率 +20%' },
  maid:    { n: '照料領主',   place: '領主木屋',   eff: '領主受傷多恢復 1 天' },
  build:   { n: '工地領班',   place: '村中心工地', eff: '一件工程每天多推進半天' },
  kitchen: { n: '掌廚',       place: '大廚房',     eff: '糧食消耗 −5%' },
  pickle:  { n: '醃菜存糧',   place: '大廚房',     eff: '糧食消耗 −3%' },
  smith:   { n: '打鐵修具',   place: '鐵匠鋪',     eff: '木柴、石頭產出 +10%' },
  leather: { n: '鞣皮縫甲',   place: '皮革工坊',   eff: '防禦 +2' },
  mill:    { n: '維護磨坊',   place: '南側磨坊',   eff: '農田總產出 +5%' },
  weave:   { n: '編織器皿',   place: '水井邊',     eff: '商隊來時多換到鐵 2' },
  sheep:   { n: '顧羊圈',     place: '羊圈',       eff: '羊圈產出加倍' },
  gather:  { n: '採集野菜',   place: '森林邊緣',   eff: '每天糧食 +3' },
  farm:    { n: '農田領班',   place: '南側田地',   eff: '一座農田產出 +25%' },
  captain: { n: '帶民兵巡守', place: '東村口',     eff: '防禦 +4' },
  guard:   { n: '守東村口',   place: '東村口',     eff: '防禦 +4' },
  home:    { n: '在家休養',   place: '大地家',     eff: '沒有加成' },
  lumber:  { n: '伐木場領班', place: '伐木場',     eff: '一座伐木場產出 +25%' },
  quarry:  { n: '採石場領班', place: '後山採石場', eff: '一座採石場產出 +25%' },
  chores:  { n: '後勤雜務',   place: '水井邊',     eff: '可派人手 +1' },
  hunt:    { n: '帶隊出獵',   place: '森林',       eff: '每天自動出獵（平均糧食 +7）', away: 1 },
  tavern:  { n: '顧酒館',     place: '酒館',       eff: '流民來訪機率 +40%' },
  chapel:  { n: '主持禮拜堂', place: '禮拜堂',     eff: '防禦 +10、民兵一次練 2 人' }
};
var CLASSES = { warrior: { n: '戰士', d: '出獵每打到一隻糧食 +2，最不容易受傷' }, mage: { n: '法師', d: '出獵比較容易帶回魔獸素材，但也比較容易受傷' }, priest: { n: '牧師', d: '輕傷有一半機會自己治好；艾莉西亞休養少 1 天' } };
var TIER = ['村', '聚落', '鎮'];
/* ---------- 出獵資料 ---------- */
var HUNT = { encounters: { edge: 1, mid: 2 }, ap: { edge: 1, mid: 2 } };
var ENEMY = {
  edge: [
    { id: 'deer', n: '鹿',     hp: 10, atk: 0, flee: 3, food: 10, hide: 1 },
    { id: 'hare', n: '野兔群', hp: 6,  atk: 0, flee: 2, food: 6,  hide: 0 },
    { id: 'boar', n: '野豬',   hp: 14, atk: 3, food: 11, hide: 0 },
    { id: 'wolf', n: '灰狼',   hp: 11, atk: 4, food: 5,  hide: 2 }
  ],
  mid: [
    { id: 'iboar', n: '鐵鬃野豬', hp: 20, atk: 4, food: 11, hide: 1, mat: 0.25 },
    { id: 'swolf', n: '影狼',     hp: 15, atk: 5, food: 6,  hide: 2, mat: 0.5 },
    { id: 'bear',  n: '角熊',     hp: 26, atk: 7, food: 15, hide: 2, mat: 0.6 }
  ]
};
/* ---------- 巡視事件卡 ---------- */
var CARDS = [
  { id: 'tree', place: '森林邊緣', t: '夜裡的風吹倒了一棵老橡樹，橫在獵徑上。', o: [
    { n: '拖回村裡當建材', r: '木柴 +18', fx: { wood: 18 } },
    { n: '請巴隆挑硬木做成矛桿', r: '接下來 5 天防禦 +3', fx: { buff: [3, 5] } }] },
  { id: 'rats', place: '南側田地', t: '糧倉角落被田鼠啃出一個洞，幾袋麥子撒了一地。', o: [
    { n: '花木柴做捕鼠籠，把糧搶救回來', r: '木柴 −8，糧食 +10', fx: { wood: -8, food: 10 } },
    { n: '把被啃過的挑出來餵羊', r: '糧食 −4，毛皮 +2', fx: { food: -4, hide: 2 } }] },
  { id: 'mason', place: '西村口', t: '一個背著鑿子的流浪石匠在村口歇腳，問能不能換頓飯。', o: [
    { n: '請他吃飯，換他指點採石的門道', r: '糧食 −6，石頭 +15', fx: { food: -6, stone: 15 } },
    { n: '勸他留下來', r: '糧食 −10，人口 +1（要有住房空位）', fx: { food: -10, pop: 1 } }] },
  { id: 'fence', place: '東村口', t: '柵欄有一段樁腳鬆了，用手一推就晃。', o: [
    { n: '拿木柴當場補牢', r: '木柴 −15，接下來 5 天防禦 +4', fx: { wood: -15, buff: [4, 5] } },
    { n: '先記著，料留給工地', r: '接下來 5 天防禦 −3', fx: { buff: [-3, 5] } }] },
  { id: 'well', place: '南側田地', t: '水井打上來的水有點混，井底大概積了泥。', o: [
    { n: '用石頭重砌井壁、把泥淘乾淨', r: '石頭 −8', fx: { stone: -8 } },
    { n: '先撐著，大家把水煮開再喝', r: '明天安娜鬧肚子，休養 1 天', fx: { sick: ['anna', 1] } }] },
  { id: 'cellar', place: '大廚房', t: '瑪莎搬開一堆舊木桶，發現底下有個沒人記得的地窖。', o: [
    { n: '清出來收進公倉', r: '糧食 +8，鐵 +2', fx: { food: 8, iron: 2 } },
    { n: '分給各家，讓大家記得領主的好', r: '糧食 +2；有住房空位的話，消息傳出去會多來一個人', fx: { food: 2, pop: 1 } }] }
];

function clone(o) { return JSON.parse(JSON.stringify(o)); }
function hash(str) { var h = 5381; for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return h >>> 0; }
function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function roll(S, tag) { return rng(hash(S.seed + '|' + S.day + '|' + tag + '|' + S.ap))(); }
function R(x) { return Math.round(x); }

function newGame(seed, lord) {
  var S = {
    v: 2, ver: VER, seed: String(seed || Date.now()), day: 1, ap: CFG.ap, tier: 0, pop: 18, mil: 3,
    lord: { name: (lord && lord.name) || '領主', cls: (lord && lord.cls) || 'warrior', hurt: 0 },
    res: { food: 60, wood: 50, stone: 20, iron: 0, hide: 0, mats: 0 },
    b: { house: 5, farm: 2, lumber: 2, quarry: 2 }, lv: { house: 0, farm: 0, lumber: 0, quarry: 0 }, lv3: { house: 0, farm: 0, lumber: 0, quarry: 0 }, has: {}, horde: null, tierDay: 0, q: [],
    assign: { farm: 0, lumber: 0, quarry: 0, sheep: 0, build: 0 },
    post: {}, hurt: {}, run: 0, trades: 0, net: 0, caravan: null, braced: false, overseen: {}, hunted: 0,
    stats: { raids: 0, lost: 0, bought: 0, hunts: 0 }, tut: 0, hunt: null, card: null, deck: [], buff: { def: 0, days: 0 }, log: [], pending: [], place: '領主木屋', ended: false, convId: ''
  };
  FOREMEN.forEach(function (f) { S.post[f.id] = f.posts[0]; });
  autoAssign(S);
  S.log.push('第 1 天：你接下黑木村。人口 18，其中可派工 ' + labor(S) + ' 人。');
  return S;
}

/* ---------- 衍生數值 ---------- */
function migrate(S) { /* 舊存檔補欄位；崗位不合新名單的改回預設 */
  S.post = S.post || {}; S.hurt = S.hurt || {}; S.buff = S.buff || { def: 0, days: 0 }; S.deck = S.deck || []; if (S.tut === undefined) S.tut = -1;
  FOREMEN.forEach(function (f) { if (f.posts.indexOf(S.post[f.id]) < 0) S.post[f.id] = f.posts[0]; });
  Object.keys(S.post).forEach(function (k) { if (!FOREMEN.some(function (f) { return f.id === k; })) delete S.post[k]; });
  S.stats = S.stats || {}; S.lv = S.lv || { house: 0, farm: 0, lumber: 0, quarry: 0 }; S.lv3 = S.lv3 || { house: 0, farm: 0, lumber: 0, quarry: 0 }; S.horde = S.horde || null; S.tierDay = S.tierDay || 0; S.hunt = null; clampAssign(S); return S;
}
function lv2(S, k) { return Math.min((S.lv && S.lv[k]) || 0, S.b[k] || 0); }  /* Lv2 以上有幾座 */
function lv3(S, k) { return Math.min((S.lv3 && S.lv3[k]) || 0, lv2(S, k)); }  /* 其中 Lv3 有幾座，排在最前面 */
function lvAt(S, k, i) { return i < lv3(S, k) ? 3 : i < lv2(S, k) ? 2 : 1; }  /* 第 i 座的等級 */
function housing(S) { var n3 = lv3(S, 'house'), n2 = lv2(S, 'house') - n3; return n3 * HOUSE[2] + n2 * HOUSE[1] + (S.b.house - n3 - n2) * HOUSE[0]; }
function wellCap(S) { return S.has.well2 ? 60 : 24; }
function popCap(S) { return Math.min(housing(S), wellCap(S)); }
function milCap(S) { return S.has.barracks2 ? 20 : S.has.barracks ? 10 : 3; }
function milRate(S) { return S.has.barracks2 ? 0.35 : 0.25; }
function milGoal(S) { return Math.min(milCap(S), Math.floor(S.pop * milRate(S)), S.tier < 1 ? CFG.gate.mil : S.tier < 2 ? CFG.town.mil : 99); } /* 升格前練到門檻人數就停，免得人手都被抽去當兵 */
function isHere(S, f) { return !f.need || !!S.has[f.need]; }
function foremen(S) { return FOREMEN.filter(function (f) { return isHere(S, f); }); }
function labor(S) { return Math.max(0, Math.floor(S.pop * CFG.laborRate) - S.mil + nPost(S, 'chores')); }
function onPost(S, id, p) { return S.post[id] === p && !(S.hurt[id] > 0); }
function nPost(S, p) { return foremen(S).filter(function (f) { return onPost(S, f.id, p); }).length; }
function anyPost(S, p) { return nPost(S, p) > 0; }
function defense(S, withBrace) {
  return (S.has.fence3 ? 30 : S.has.fence2 ? 18 : 10) + (S.has.tower2 ? 15 : S.has.tower ? 10 : 0) + S.mil * (S.has.smith3 ? 4 : 3) + nPost(S, 'chapel') * 10 + nPost(S, 'guard') * 4 + nPost(S, 'captain') * 4 + nPost(S, 'leather') * 2 + (withBrace && S.braced ? CFG.brace : 0) + (S.buff && S.buff.days > 0 ? S.buff.def : 0);
}
function slots(S, job) { return job === 'sheep' ? (S.has.sheep2 ? 2 : 1) : S.b[job] * CFG.jobs[job].slots; }
function used(S) { var a = S.assign; return a.farm + a.lumber + a.quarry + a.sheep + a.build; }
function idle(S) { return labor(S) - used(S); }
function buildNeed(S) { return S.q.length * CFG.buildCrew; }
function production(S) {
  var a = S.assign, J = CFG.jobs, tool = anyPost(S, 'smith') ? 1.1 : 1;
  function job(k) { var bl = a[k] / 2, h3 = Math.min(bl, lv3(S, k)), hi = Math.min(bl, lv2(S, k)) - h3, full = h3 * PER3[k] + hi * PER2[k] + (bl - h3 - hi) * J[k].per, staffed = Math.floor(bl); return full + Math.min(nPost(S, k), staffed) * J[k].per * 0.25; } /* 人先排進等級高的那幾座 */
  var farm = job('farm') * (1.1 + nPost(S, 'mill') * 0.05) + (S.has.mill2 ? Math.ceil(a.farm / 2) * 2 : 0); /* 磨坊 Lv1 +10%，有人維護再 +5%；Lv2 每座有人的農田 +2 */
  var sheep = a.sheep * J.sheep.per * (anyPost(S, 'sheep') ? 2 : 1), gather = nPost(S, 'gather') * 3;
  var eat = S.pop * (1 - nPost(S, 'kitchen') * 0.05 - nPost(S, 'pickle') * 0.03) * (S.has.kitchen2 ? 0.9 : 1) + (S.has.tavern ? 5 : 0);
  return { food: farm + sheep + gather, eat: eat, wood: job('lumber') * tool, stone: job('quarry') * tool,
    hide: (a.sheep ? 1 : 0) + (S.has.hut2 && anyPost(S, 'hunt') ? 2 : 0), huntAvg: anyPost(S, 'hunt') ? 7 : 0 };
}
function planNet(S) { var p = production(S); return p.food + p.huntAvg - p.eat; }
function raidIndex(day) { if (day < CFG.raidFirst || (day - CFG.raidFirst) % CFG.raidEvery) return -1; return (day - CFG.raidFirst) / CFG.raidEvery; }
function raidStrength(i) { var t = CFG.raidStr; return i < t.length ? t[i] : Math.min(CFG.raidCap, t[t.length - 1] + (i - t.length + 1) * 10); }
function raidOn(S, day) { /* 那天夜裡的襲擊：沒有就回 null。等獸潮的期間，平常的襲擊不來 */
  if (S.horde) return S.horde.day === day ? { day: day, str: CFG.horde.str, horde: true } : null;
  var i = raidIndex(day); if (i < 0) return null; if (S.tier < 2) return { day: day, str: raidStrength(i) };
  var k = 0; for (var d = S.tierDay; d <= day; d++) if (raidIndex(d) >= 0) k++; /* 升鎮後從 70 起，每次 +10，到 90 為止 */
  return { day: day, str: Math.min(CFG.raidCapTown, CFG.raidCap + k * 10) };
}
function nextRaid(S) { for (var d = S.day; d < S.day + 40; d++) { var r = raidOn(S, d); if (r) { r.in = d - S.day; return r; } } return null; }
function raidForecast(S) {
  var r = nextRaid(S); if (!r) return null; var warn = r.horde ? 99 : S.has.tower2 ? 4 : S.has.tower ? 3 : CFG.raidWarn;
  if (r.in > warn) return { known: false };
  return { known: true, day: r.day, in: r.in, horde: !!r.horde, str: S.has.tower ? r.str : null, need: S.has.tower ? Math.ceil(r.str * 1.2) : null };
}
function caravanDay(S, day) { return S.has.market ? day % 3 === 0 : day % 5 === 3; }

/* ---------- 派工 ---------- */
function clampAssign(S) {
  var a = S.assign, order = ['build', 'quarry', 'lumber', 'sheep', 'farm'];
  ['farm', 'lumber', 'quarry', 'sheep'].forEach(function (j) { a[j] = Math.max(0, Math.min(a[j], slots(S, j))); });
  a.build = Math.max(0, Math.min(a.build, buildNeed(S)));
  var over = used(S) - labor(S), i = 0;
  while (over > 0 && i < order.length) { var t = Math.min(a[order[i]], over); a[order[i]] -= t; over -= t; i++; }
}
function setAssign(S, job, n) {
  if (!(job in S.assign)) return { err: '沒有這個崗位' };
  var cap = job === 'build' ? buildNeed(S) : slots(S, job), cur = S.assign[job];
  n = Math.max(0, Math.min(n, cap));
  if (n > cur && n - cur > idle(S)) n = cur + Math.max(0, idle(S));
  S.assign[job] = n; return { ok: true, n: n };
}
function autoAssign(S) {
  var a = S.assign, L = labor(S); a.farm = a.lumber = a.quarry = a.sheep = a.build = 0;
  while (a.farm < Math.min(slots(S, 'farm'), L) && planNet(S) < CFG.gate.surplus + 1) a.farm++;
  L -= a.farm;
  a.build = Math.min(buildNeed(S), L); L -= a.build;
  while (L > 0) {
    var lf = slots(S, 'lumber') - a.lumber, qf = slots(S, 'quarry') - a.quarry;
    if (lf <= 0 && qf <= 0) break;
    if ((S.res.wood / 16 <= S.res.stone / 8 && lf > 0) || qf <= 0) a.lumber++; else a.quarry++; L--;
  }
  if (L > 0 && !a.sheep) { a.sheep = 1; L--; }
}
function setPost(S, id, p) {
  var f = FOREMEN.filter(function (x) { return x.id === id; })[0];
  if (!f || f.posts.indexOf(p) < 0) return { err: '這個人不能派去那裡' };
  S.post[id] = p; return { ok: true };
}

/* ---------- 建造 ---------- */
function count(S, k) { return (S.b[k] || 0) + S.q.filter(function (x) { return x.k === k; }).length; }
function buildCheck(S, k) {
  var d = B[k]; if (!d) return { err: '沒有這種建築' };
  if (d.tier && S.tier < d.tier) return { err: '升聚落之後才能開工' };
  if (d.req && !S.has[d.req]) return { err: '要先有' + B[d.req].n };
  if (d.multi) { if (count(S, k) >= d.max) return { err: d.n + '的地已經用完（最多 ' + d.max + ' 座），改用升級' }; }
  else if (d.up) {
    var to = d.to || 2, doing = S.q.filter(function (x) { return x.k === k; }).length;
    if (to === 3 && lv3(S, d.up) + doing >= lv2(S, d.up)) return { err: lv2(S, d.up) >= (S.b[d.up] || 0) ? '每一座' + B[d.up].n + '都已經是 Lv3 或正在升級' : '要先有 Lv2 的' + B[d.up].n };
    if (to === 2 && lv2(S, d.up) + doing >= (S.b[d.up] || 0)) return { err: '每一座' + B[d.up].n + '都已經是 Lv2 或正在升級' };
  }
  else if (S.has[k] || S.q.some(function (x) { return x.k === k; })) return { err: d.n + (S.has[k] ? '已經有了' : '正在蓋') };
  if (S.q.length >= CFG.queue) return { err: '同時只能進行 ' + CFG.queue + ' 件工程' };
  var c = d.cost, r = S.res;
  if (r.wood < c[0] || r.stone < c[1] || r.iron < c[2]) return { err: '資源不足（需要 ' + costText(c) + '）' };
  return { ok: true };
}
function startBuild(S, k) {
  var c = buildCheck(S, k); if (!c.ok) return c; var d = B[k];
  S.res.wood -= d.cost[0]; S.res.stone -= d.cost[1]; S.res.iron -= d.cost[2];
  var item = { k: k, left: Math.max(1, d.cost[3] - (S.has.smith2 ? 1 : 0)), id: S.day + '-' + S.q.length + '-' + k, from: { lumber: 0, quarry: 0 } }; S.q.push(item);
  var free = Math.min(CFG.buildCrew, idle(S)), moved = [];
  while (free + moved.length < CFG.buildCrew) { /* 人手都排滿了：從伐木場、採石場人多的那邊調人到工地 */
    var from = S.assign.lumber >= S.assign.quarry ? 'lumber' : 'quarry'; if (S.assign[from] <= 0) break; S.assign[from]--; item.from[from]++; moved.push(CFG.jobs[from].n);
  }
  var crew = free + moved.length; S.assign.build += crew;
  note(S, '開工：' + d.n + (crew < CFG.buildCrew ? '（工地只有 ' + crew + ' 人）' : ''));
  return { ok: true, crew: crew, moved: moved };
}
function buyMax(S) { /* 今天最多能收留幾個人，以及收不了的原因 */
  if (!S.caravan) return { n: 0, why: '' };
  var left = S.caravan.offer - S.caravan.bought, room = popCap(S) - S.pop, n = 0, food = S.res.food, pop = S.pop;
  while (n < left && n < room && food >= CFG.settle.food + pop * CFG.settle.keep) { food -= CFG.settle.food; pop++; n++; }
  var why = n >= left ? '' : n >= room ? '住房或水井容量已滿' : '糧食不夠：每人 ' + CFG.settle.food + '，之後還要留 ' + (S.pop + n) * CFG.settle.keep + ' 給全村（現有 ' + Math.floor(S.res.food) + '）';
  return { n: n, why: why };
}
function barterMax(S, want) { /* 今天還能換幾個鐵；want 省略時回上限 */
  if (!S.caravan || !S.has.market2) return 0;
  var m = Math.max(0, Math.min(CFG.barter.max - (S.caravan.iron || 0), Math.floor(S.res.food / CFG.barter.food)));
  return want === undefined ? m : Math.max(0, Math.min(m, want | 0));
}
function costText(c) { return '木' + c[0] + (c[1] ? ' 石' + c[1] : '') + (c[2] ? ' 鐵' + c[2] : ''); }
function buildList(S) {
  return Object.keys(B).map(function (k) { var c = buildCheck(S, k), d = B[k];
    return { k: k, n: d.n, cost: costText(d.cost), days: d.cost[3], eff: d.eff, ok: !!c.ok, err: c.err || '', have: d.multi ? S.b[k] || 0 : d.up ? upN(d) : (S.has[k] ? 1 : 0), of: d.up ? S.b[d.up] || 0 : 0, up: d.up || '', to: d.to || (d.up ? 2 : 0), tier: d.tier || 0, req: d.req || '', done: d.up ? upN(d) >= (S.b[d.up] || 0) : !d.multi && !!S.has[k] }; });
  function upN(d) { return d.to === 3 ? lv3(S, d.up) : lv2(S, d.up); }
}

/* ---------- 在場 ---------- */
function placeOf(S, id) { if (S.hurt[id] > 0) return '養傷中'; return POSTS[S.post[id]].place; }
function presence(S, place) {
  var here = [], away = [];
  foremen(S).forEach(function (f) { var p = placeOf(S, f.id); if (p === place && !(S.hurt[f.id] > 0)) here.push(f.n); else away.push(f.n + '（' + p + '）'); });
  if (S.tier === 2 && S.tierDay === S.day) here.push(GUEST);
  return { here: here, away: away };
}

/* ---------- 領主行動 ---------- */
function note(S, t) { S.log.push('第 ' + S.day + ' 天：' + t); if (S.log.length > 80) S.log = S.log.slice(-80); S.pending.push(t); if (S.pending.length > 12) S.pending = S.pending.slice(-12); }
function spend(S, n) { if (S.ended) return '這一天已經結束'; if (S.ap < n) return '行動點不夠（需要 ' + n + '，剩 ' + S.ap + '）'; S.ap -= n; return ''; }
function act(S, a) {
  var e, f, r;
  if (S.card) return { err: '巡視遇到的事還沒決定' };
  if (a.k === 'talk') {
    f = foremen(S).filter(function (x) { return x.id === a.who; })[0]; if (!f) return { err: '找不到這個人' };
    if (S.hurt[f.id] > 0) return { err: f.n + '在養傷，今天先讓他休息' };
    if (POSTS[S.post[f.id]].away) return { err: f.n + '帶隊出獵去了，傍晚才回來。想談就先把他調回村裡' };
    if ((e = spend(S, 1))) return { err: e };
    S.place = placeOf(S, f.id);
    return { ok: true, text: '【談話】我到' + S.place + '找' + f.n + '談' + (a.topic ? '：' + a.topic : '談今天的事') + '。', result: f.n + '今天的崗位：' + POSTS[S.post[f.id]].n };
  }
  if (a.k === 'oversee') {
    var x = S.q[a.i]; if (!x) return { err: '沒有這件工程' };
    if (S.overseen[x.id]) return { err: '這件工程今天已經監過工了' };
    if ((e = spend(S, 1))) return { err: e };
    S.overseen[x.id] = 1; x.left = Math.max(0, x.left - 1); S.place = '村中心工地';
    note(S, '領主親自監工：' + B[x.k].n + '（剩 ' + fmt(x.left) + ' 天）');
    return { ok: true, text: '【監工】我到工地盯' + B[x.k].n + '的進度，自己也下去搬料。', result: B[x.k].n + '工期 −1 天，還剩 ' + fmt(x.left) + ' 天' };
  }
  if (a.k === 'hunt') return huntRoll(S, a.zone === 'mid' ? 'mid' : 'edge');
  if (a.k === 'patrol') {
    if (S.card) return { err: '還有一件事等你決定' };
    if ((e = spend(S, 1))) return { err: e };
    if (!S.deck || !S.deck.length) { S.deck = CARDS.map(function (c) { return c.id; }); var rd = rng(hash(S.seed + '|deck|' + S.day)); for (var i2 = S.deck.length - 1; i2 > 0; i2--) { var j2 = Math.floor(rd() * (i2 + 1)), t2 = S.deck[i2]; S.deck[i2] = S.deck[j2]; S.deck[j2] = t2; } }
    S.card = S.deck.shift(); var cd = cardById(S.card); S.place = cd.place;
    return { ok: true, card: cd, silent: true };
  }
  if (a.k === 'caravan') {
    if (!S.caravan) return { err: '商隊今天不在村裡' };
    var n = Math.max(0, Math.min(a.n || 0, S.caravan.offer - S.caravan.bought));
    if (!S.caravan.met && (e = spend(S, 1))) return { err: e };
    if (!S.caravan.met && S.has.market) { S.trades++; if (S.trades === 1) note(S, '第一次在市集接待商隊，往後商隊會把黑木村排進固定路線'); } /* 有市集後接待商隊才算一次市集交易 */
    S.caravan.met = true; S.place = '西村口';
    var got = 0;
    for (var i = 0; i < n; i++) { if (S.pop >= popCap(S) || S.res.food < CFG.settle.food + S.pop * CFG.settle.keep) break; S.res.food -= CFG.settle.food; S.pop++; got++; }
    S.caravan.bought += got; S.stats.bought += got;
    var bn = barterMax(S, a.iron || 0), bt = ''; /* 市集 Lv2：糧食換鐵，和接待同一個行動 */
    if (bn) { S.res.food -= bn * CFG.barter.food; S.res.iron += bn; S.caravan.iron = (S.caravan.iron || 0) + bn; bt = '；用糧食 ' + bn * CFG.barter.food + ' 換到鐵 ' + bn; note(S, '在市集用糧食 ' + bn * CFG.barter.food + ' 換到鐵 ' + bn); }
    if (n && !got) return { ok: true, text: '【商隊】我到西村口接待商隊。', result: '想收留人但辦不到：' + (S.pop >= popCap(S) ? '住房或水井容量已滿' : '糧食不夠（每人 ' + CFG.settle.food + '，之後要留 ' + S.pop * CFG.settle.keep + '）') + bt };
    if (got) note(S, '收留商隊帶來的 ' + got + ' 人，成為村民');
    return { ok: true, text: '【商隊】我到西村口接待商隊' + (got ? '，談妥帶 ' + got + ' 個人留下' : '，看看他們帶了什麼') + '。', result: (got ? '安家糧 −' + got * CFG.settle.food + '，人口 +' + got + '；他們從今天起就是黑木村的村民' : '今天沒有收留人') + bt };
  }
  if (a.k === 'brace') {
    if (!raidOn(S, S.day)) return { err: '今天沒有襲擊預警' };
    if (S.braced) return { err: '已經在備戰了' };
    if ((e = spend(S, 1))) return { err: e };
    S.braced = true; S.place = '東村口'; note(S, '領主到東村口備戰（今晚防禦 +' + CFG.brace + '）');
    return { ok: true, text: '【備戰】我到東村口，和民兵一起檢查' + (S.has.fence3 ? '石牆' : '柵欄') + '、分配位置。', result: '今晚防禦 +' + CFG.brace + '，目前 ' + defense(S, true) };
  }
  if (a.k === 'petition') { /* 聚落 → 鎮：請王都派人勘定，引來獸潮 */
    if (S.tier !== 1) return { err: S.tier < 1 ? '要先升格為聚落' : '已經是鎮了' };
    if (S.horde) return { err: '勘定官已經在路上' };
    var tm = gateMiss(S); if (tm.length) return { err: '條件未滿：' + tm.join('、') };
    S.res.iron -= CFG.town.iron; S.horde = { day: S.day + CFG.horde.wait, n: 1 }; S.place = '村長屋';
    note(S, '送信請王都派勘定官來，同時發現黑森林的魔獸正在聚集');
    return { ok: true, text: '【請勘】我在村長屋寫了信，請王都派人來勘定，讓黑木村升格為鎮。', result: '信送出去了，用掉鐵 ' + CFG.town.iron + '。勘定官維克多正好在鄰近領地巡視，今天就用信鴿回了話：三天後到。同一天獵人回報：東邊的森林有大批魔獸聚集，' + CFG.horde.wait + ' 天後的夜裡會有獸潮（強度 ' + CFG.horde.str + '，防禦要 ' + Math.ceil(CFG.horde.str * 1.2) + '）。守住才能升鎮' };
  }
  if (a.k === 'promote') {
    if (S.tier >= 1) return { err: S.tier === 1 ? '已經是聚落；升鎮要請王都派人勘定' : '已經是鎮了' };
    var m = gateMiss(S); if (m.length) return { err: '條件未滿：' + m.join('、') };
    S.res.wood -= CFG.gate.lump.wood; S.res.stone -= CFG.gate.lump.stone; S.tier = 1; S.place = '村長屋';
    note(S, '黑木村升格為聚落');
    return { ok: true, text: '【升格】我召集全村，宣布黑木村從今天起是聚落。', result: '村子升格為聚落（第 ' + S.day + ' 天）。扣除木柴 ' + CFG.gate.lump.wood + '、石頭 ' + CFG.gate.lump.stone };
  }
  return { err: '未知行動' };
}
function fmt(x) { return x % 1 ? x.toFixed(1) : String(x); }

/* ---------- 巡視事件卡 ---------- */
function cardById(id) { return CARDS.filter(function (c) { return c.id === id; })[0]; }
function cardOptionCheck(S, o) {
  var fx = o.fx, r = S.res;
  if (fx.wood < 0 && r.wood < -fx.wood) return '木柴不夠'; if (fx.stone < 0 && r.stone < -fx.stone) return '石頭不夠'; if (fx.food < 0 && r.food < -fx.food) return '糧食不夠';
  return '';
}
function cardChoose(S, i) {
  var cd = cardById(S.card); if (!cd) return { err: '沒有待決定的事' };
  var o = cd.o[i]; if (!o) return { err: '沒有這個選項' }; var e = cardOptionCheck(S, o); if (e) return { err: e };
  var fx = o.fx, extra = '';
  ['food', 'wood', 'stone', 'iron', 'hide'].forEach(function (k) { if (fx[k]) S.res[k] = Math.max(0, S.res[k] + fx[k]); });
  if (fx.buff) S.buff = { def: fx.buff[0], days: fx.buff[1] };
  if (fx.sick) S.hurt[fx.sick[0]] = fx.sick[1] + 1;
  if (fx.pop) { if (S.pop < popCap(S)) { S.pop += fx.pop; extra = '（人口 ' + S.pop + '）'; } else extra = '（沒有住房空位，人沒留下）'; }
  S.card = null; clampAssign(S);
  note(S, '巡視' + cd.place + '：' + o.n + '（' + o.r + '）' + extra);
  return { ok: true, text: '【巡視】我到' + cd.place + '走了一圈。' + cd.t + '我決定：' + o.n + '。', result: o.r + extra };
}

/* ---------- 出獵（擲骰直接出結果） ---------- */
var HUNTCFG = { catch: 0.8, win: 0.88, hurt: { warrior: 0.02, mage: 0.04, priest: 0.022 }, mat: { warrior: 0, mage: 0.25, priest: 0 }, food: { warrior: 2, mage: 0, priest: 0 } };
function enMax() { return 0; }
function huntRoll(S, zone) {
  if (zone === 'mid' && !S.has.hut2) return { err: '要先把獵人小屋升到 Lv2 才能進中層' };
  if (S.lord.hurt > 0) return { err: '你的傷還沒好，今天不能出獵' };
  var e = spend(S, HUNT.ap[zone]); if (e) return { err: e };
  S.stats.hunts = (S.stats.hunts || 0) + 1;
  var cls = S.lord.cls, rd = rng(hash(S.seed + '|hunt|' + S.day + '|' + S.stats.hunts)), pool = ENEMY[zone], L = { food: 0, hide: 0, mats: 0 }, sum = [], kills = [], hurt = 0, where = zone === 'mid' ? '森林中層' : '森林邊緣';
  for (var i = 0; i < HUNT.encounters[zone] && hurt < 2; i++) {
    var d = pool[Math.floor(rd() * pool.length)], tut = S.tut === 3;
    if (tut) d = ENEMY.edge[0];
    if (!d.atk) { if (tut || rd() < HUNTCFG.catch) { got(d); sum.push('追上' + d.n + '，一擊放倒'); } else sum.push(d.n + '太機警，鑽進樹叢跑了'); continue; }
    var hc = d.atk * HUNTCFG.hurt[cls], h = rd(), w = rd();
    if (h < hc / 4) { hurt = 2; L = { food: 0, hide: 0, mats: 0 }; kills = []; sum.push('被' + d.n + '撞倒，丟下獵物逃出森林'); break; }
    if (w < HUNTCFG.win) { got(d); sum.push((h < hc ? '挨了' + d.n + '一下，還是' : '') + '打倒' + d.n); } else sum.push(d.n + '太兇，打了幾回合只能退開');
    if (h < hc) hurt = Math.max(hurt, 1);
  }
  function got(d) { L.food += d.food + HUNTCFG.food[cls]; L.hide += d.hide || 0; if (d.mat && rd() < d.mat + HUNTCFG.mat[cls]) L.mats += d.id === 'bear' && rd() < 0.4 ? 2 : 1; kills.push(d.n); }
  if (hurt === 1 && cls === 'priest' && rd() < 0.5) { hurt = 0; sum.push('回程用治療術把傷口收了'); }
  S.res.food += L.food; S.res.hide += L.hide; S.res.mats += L.mats; if (hurt) S.lord.hurt = Math.max(S.lord.hurt, hurt);
  var head = hurt === 2 ? '被打倒、空手逃回' : (kills.length ? '打到' + kills.join('、') : '空手而回');
  var res = '出獵結果：' + head + '。糧食 +' + L.food + (L.hide ? '、毛皮 +' + L.hide : '') + (L.mats ? '、魔獸素材 +' + L.mats : '') + '。' +
    (hurt === 2 ? (anyPost(S, 'maid') ? '領主本人受了重傷，有人照料，明天少一個行動點、後天就能恢復。' : '領主本人受了重傷，接下來兩天各少一個行動點。') : hurt === 1 ? '領主本人受了輕傷，明天少一個行動點。' : '領主沒有受傷。') + '過程：' + sum.join('；') + '。';
  note(S, '領主到' + where + '出獵：' + head + '，糧食 +' + L.food + (L.mats ? '、素材 +' + L.mats : '') + (hurt ? '，受傷' : ''));
  S.place = '東村口';
  return { ok: true, text: '【出獵】我帶著武器進' + where + '打獵，傍晚前從東村口回到村裡。', result: res, loot: L, hurt: hurt };
}

/* ---------- 升格 ---------- */
function gateMiss(S) {
  var g = CFG.gate, m = []; if (S.tier >= 2) return ['已經是鎮']; if (S.tier === 1) return townMiss(S);
  if (S.pop < g.pop) m.push('人口 ' + S.pop + '/' + g.pop + (S.pop >= popCap(S) && popCap(S) < g.pop ? '（被' + (wellCap(S) < housing(S) ? '水井' : '住房') + '卡在 ' + popCap(S) + '）' : ''));
  if (housing(S) < g.housing) m.push('住房可住 ' + housing(S) + '/' + g.housing + ' 人');
  if (defense(S) < g.def) m.push('防禦 ' + defense(S) + '/' + g.def);
  if (S.mil < g.mil) m.push('民兵 ' + S.mil + '/' + g.mil);
  if (S.run < g.surplusDays) m.push('糧食每天淨增 ' + g.surplus + ' 以上，連續 ' + S.run + '/' + g.surplusDays + ' 天');
  if (S.res.mats < g.mats) m.push('魔獸素材 ' + S.res.mats + '/' + g.mats);
  ['market', 'tower', 'barracks', 'chief2', 'well2'].forEach(function (k) { if (!S.has[k]) m.push(B[k].n); });
  if (S.trades < 1) m.push(S.has.market ? '市集交易 0/1（商隊來時到西村口接待一次）' : '市集交易 0/1');
  if (S.res.wood < g.lump.wood || S.res.stone < g.lump.stone) m.push('升格費用 木' + g.lump.wood + ' 石' + g.lump.stone);
  return m;
}

function townMiss(S) {
  var g = CFG.town, m = []; if (S.horde) return ['等獸潮過去'];
  if (S.pop < g.pop) m.push('人口 ' + S.pop + '/' + g.pop + (S.pop >= popCap(S) && popCap(S) < g.pop ? '（被' + (wellCap(S) < housing(S) ? '水井' : '住房') + '卡在 ' + popCap(S) + '）' : ''));
  if (housing(S) < g.housing) m.push('住房可住 ' + housing(S) + '/' + g.housing + ' 人');
  if (defense(S) < g.def) m.push('防禦 ' + defense(S) + '/' + g.def);
  if (S.mil < g.mil) m.push('民兵 ' + S.mil + '/' + g.mil);
  if (S.res.food < g.food) m.push('存糧 ' + Math.floor(S.res.food) + '/' + g.food);
  if (S.res.mats < g.mats) m.push('魔獸素材 ' + S.res.mats + '/' + g.mats);
  g.need.forEach(function (k) { if (!S.has[k]) m.push(B[k].n); });
  if (S.trades < g.trades) m.push('接待商隊 ' + S.trades + '/' + g.trades + ' 次');
  if (S.res.iron < g.iron) m.push('升格費用 鐵 ' + Math.floor(S.res.iron) + '/' + g.iron);
  return m;
}

/* ---------- 結束一天 ---------- */
function endDay(S) {
  var rep = { day: S.day, lines: [], narrate: [] }, p = production(S), rnd = rng(hash(S.seed + '|night|' + S.day));
  function L(t, nar) { rep.lines.push(t); if (nar) rep.narrate.push(t); }
  /* 自動出獵 */
  var huntFood = 0;
  if (anyPost(S, 'hunt')) {
    var h = rnd();
    if (h < 0.1) huntFood = 12; else if (h < 0.7) huntFood = 8; else if (h < 0.9) huntFood = 0; else if (h < 0.99) { huntFood = 4; var hd = Math.max(0, (S.has.herb || S.lord.cls === 'priest' ? 1 : 2) - (S.has.herb2 ? 1 : 0)); S.hurt.alicia = hd + 1; L('艾莉西亞出獵受了輕傷，' + (hd ? '要休養 ' + hd + ' 天' : '敷過藥，明天照常'), true); }
    else { huntFood = 0; var hd2 = (S.has.herb || S.lord.cls === 'priest' ? 4 : 5) - (S.has.herb2 ? 1 : 0); S.hurt.alicia = hd2 + 1; L('艾莉西亞出獵受了重傷，要休養 ' + hd2 + ' 天', true); }
  }
  var net = p.food + huntFood - p.eat;
  S.res.food += net; S.res.wood += p.wood; S.res.stone += p.stone; S.res.hide += p.hide; S.net = net;
  S.run = planNet(S) >= CFG.gate.surplus ? S.run + 1 : 0;
  L('產出：糧食 ' + (net >= 0 ? '+' : '') + R(net) + '（收 ' + R(p.food + huntFood) + '、吃 ' + R(p.eat) + '）、木柴 +' + R(p.wood) + '、石頭 +' + R(p.stone));
  if (S.res.food < 0) { S.res.food = 0; S.pop = Math.max(10, S.pop - 1); L('糧倉見底，一名村民離開了村子（沒有人死亡）', true); }
  /* 工程 */
  var crew = S.assign.build, bonus = foremen(S).filter(function (f) { return onPost(S, f.id, 'build'); }).length;
  S.q.forEach(function (x) { var pr = Math.min(1, crew / CFG.buildCrew); crew = Math.max(0, crew - CFG.buildCrew); if (pr > 0 && bonus > 0) { pr += 0.5; bonus--; } x.left = Math.max(0, x.left - pr); if (pr === 0) L(B[x.k].n + '工地沒有人，今天停工'); });
  var back = { lumber: 0, quarry: 0 };
  S.q = S.q.filter(function (x) { if (x.left > 0) return true; var bd = B[x.k]; if (bd.multi) S.b[x.k] = (S.b[x.k] || 0) + 1; else if (bd.up && bd.to === 3) S.lv3[bd.up] = lv3(S, bd.up) + 1; else if (bd.up) S.lv[bd.up] = lv2(S, bd.up) + 1; else S.has[x.k] = 1; L(bd.n + '完工', true);
    FOREMEN.forEach(function (f) { if (f.need === x.k) { if (S.pop < popCap(S)) S.pop++; L(f.n + '（' + f.role + '）今天一早到了村裡，先來見領主，之後負責' + B[x.k].n, true); } }); if (x.from) { back.lumber += x.from.lumber || 0; back.quarry += x.from.quarry || 0; } return false; });
  if (back.lumber || back.quarry) { /* 當初從伐木場、採石場調來的人，完工後自己回去上工 */
    clampAssign(S); var went = [];
    ['lumber', 'quarry'].forEach(function (j) { var n = Math.max(0, Math.min(back[j], slots(S, j) - S.assign[j], idle(S))); if (n > 0) { S.assign[j] += n; went.push(CFG.jobs[j].n + ' ' + n + ' 人'); } });
    if (went.length) L('工地的人回去上工：' + went.join('、'));
  }
  /* 民兵 */
  if (S.mil < milGoal(S)) { var tn = Math.min(milGoal(S) - S.mil, anyPost(S, 'chapel') ? 2 : 1); S.mil += tn; L((tn > 1 ? '兩' : '一') + '名村民完成訓練，加入民兵（共 ' + S.mil + ' 人）'); }
  /* 襲擊 */
  var rd = raidOn(S, S.day);
  if (rd) {
    var str = rd.str, d = defense(S, true), lost = d < str * 1.2, who = rd.horde ? '入夜後獸潮湧向東村口' : '入夜後魔獸襲擊東村口', head = who + '：強度 ' + str + '，防禦 ' + d + '，'; S.stats.raids++;
    if (lost) {
      var keep = 1 - (rd.horde ? CFG.horde.loss : 0.1); S.stats.lost++; if (!S.has.granary) S.res.food *= keep; S.res.wood *= keep; S.res.stone *= keep;
      L(head + '失守。' + (S.has.granary ? '木柴、石頭' : '糧食、木柴、石頭') + '各損失' + (rd.horde ? '兩成' : '一成') + (S.has.granary ? '，糧倉守住了' : '') + '，沒有人死亡', true);
      if (rd.horde) { S.horde = { day: S.day + CFG.horde.again, n: S.horde.n + 1 }; L('獸潮退回森林，' + CFG.horde.again + ' 天後的夜裡會再來；勘定官在路上等消息', true); }
    } else if (rd.horde) { S.res.mats += 5; S.horde = null; S.tier = 2; S.tierDay = S.day + 1; L(head + '守住了。取得魔獸素材 5', true); L('天亮後王都勘定官' + GUEST + '從西村口進村，走到東村口看過石牆與戰場，當場宣布黑木村升格為鎮', true); }
    else { S.res.mats += 2; L(head + '守住了。從屍體上取得魔獸素材 2', true); }
  }
  /* 換日 */
  rep.lines.forEach(function (t) { S.log.push('第 ' + S.day + ' 天夜：' + t); });
  if (S.buff && S.buff.days > 0) { S.buff.days--; if (!S.buff.days) S.buff.def = 0; }
  S.card = null;
  S.day++; S.ap = CFG.ap; S.braced = false; S.overseen = {}; S.hunted = 0; S.caravan = null; S.ended = false; S.place = '領主木屋';
  if (S.lord.hurt > 0) { S.ap = Math.max(1, S.ap - 1); S.lord.hurt--; if (S.lord.hurt > 0 && anyPost(S, 'maid')) S.lord.hurt--; }
  Object.keys(S.hurt).forEach(function (k) { if (S.hurt[k] > 0) S.hurt[k]--; });
  var morning = [];
  if (S.pop < popCap(S) && rnd() < CFG.immig * (S.has.chief3 ? 1.5 : S.has.chief2 ? 1.2 : 1) * (1 + nPost(S, 'office') * 0.2 + nPost(S, 'tavern') * 0.4) * (net < 0 ? 0.3 : 1)) { S.pop++; morning.push('一名流民在村裡落腳（人口 ' + S.pop + '）'); }
  if (caravanDay(S, S.day)) {
    var iron = 8 + nPost(S, 'weave') * 2, hr = S.has.leather2 ? 2 : CFG.hideRate, sw = Math.floor(S.res.hide / hr); S.res.iron += iron + sw; S.res.hide -= sw * hr;
    S.caravan = { offer: S.has.market2 ? 3 : S.has.market ? 2 : 1, bought: 0, met: false };
    var cv = '商隊抵達西村口，只停留今天：帶來鐵 ' + iron + (sw ? '，毛皮另換到鐵 ' + sw : '') + '；跟著商隊來的有 ' + S.caravan.offer + ' 人想留下，可以收留';
    morning.push(cv); rep.narrate.push(cv);
  }
  var fc = raidForecast(S);
  if (fc && fc.known) morning.push(fc.in === 0 ? (fc.horde ? '今晚獸潮會來' : '今晚魔獸會來襲') + (fc.str ? '（強度 ' + fc.str + '，防禦要 ' + fc.need + '）' : '') : '東邊林子有動靜：' + fc.in + ' 天後會有' + (fc.horde ? '獸潮' : '魔獸來襲') + (fc.str ? '（強度 ' + fc.str + '，防禦要 ' + fc.need + '）' : ''));
  clampAssign(S);
  if (idle(S) > 0) morning.push('有 ' + idle(S) + ' 人還沒派工');
  rep.morning = morning; morning.forEach(function (t) { S.log.push('第 ' + S.day + ' 天晨：' + t); });
  if (S.log.length > 80) S.log = S.log.slice(-80);
  S.pending = [];
  return rep;
}

/* ---------- 存檔碼：很短的一行，附在每則玩家訊息後面；面板的存檔不見時可以從對話讀回來 ---------- */
var HASKEYS = ['well2', 'chief2', 'hut2', 'fence2', 'smith2', 'kitchen2', 'leather2', 'mill2', 'sheep2', 'market', 'tower', 'barracks', 'herb', 'fence3', 'tower2', 'barracks2', 'market2', 'herb2', 'smith3', 'chief3', 'granary', 'tavern', 'chapel'], RESKEYS = ['food', 'wood', 'stone', 'iron', 'hide', 'mats'], MULTI = ['house', 'farm', 'lumber', 'quarry'], JOBS = ['farm', 'lumber', 'quarry', 'sheep', 'build'], CLS = ['warrior', 'mage', 'priest'], BKEYS = Object.keys(B);
function packSave(S) {
  var mask = 0; HASKEYS.forEach(function (k, i) { if (S.has[k]) mask |= 1 << i; });
  return JSON.stringify([1, S.seq || 0, S.seed, S.day, S.ap, S.tier, S.pop, S.mil, S.lord.name, CLS.indexOf(S.lord.cls), S.lord.hurt,
    RESKEYS.map(function (k) { return Math.round(S.res[k] * 10); }), MULTI.map(function (k) { return S.b[k] || 0; }), MULTI.map(function (k) { return lv2(S, k); }), mask,
    S.q.map(function (x) { return [BKEYS.indexOf(x.k), Math.round(x.left * 2), x.id, S.overseen[x.id] ? 1 : 0, ((x.from && x.from.lumber) || 0) * 10 + ((x.from && x.from.quarry) || 0)]; }), JOBS.map(function (k) { return S.assign[k] || 0; }),
    FOREMEN.map(function (f) { return Math.max(0, f.posts.indexOf(S.post[f.id])); }).join(''), FOREMEN.map(function (f) { return Math.min(9, S.hurt[f.id] || 0); }).join(''),
    S.run, S.trades, Math.round((S.net || 0) * 10), S.caravan ? [S.caravan.offer, S.caravan.bought, S.caravan.met ? 1 : 0, S.caravan.iron || 0] : 0, S.braced ? 1 : 0, S.hunted || 0,
    [S.stats.raids || 0, S.stats.lost || 0, S.stats.bought || 0, S.stats.hunts || 0], S.tut, S.card || 0, (S.deck || []).join(','), [S.buff.def || 0, S.buff.days || 0], S.place,
    MULTI.map(function (k) { return lv3(S, k); }), S.horde ? [S.horde.day, S.horde.n] : 0, S.tierDay || 0]); /* 新欄位只能加在最後面；舊的存檔碼沒有就用預設值 */
}
function unpackSave(code) {
  var a; try { a = typeof code === 'string' ? JSON.parse(code) : code; } catch (e) { return null; }
  if (!Array.isArray(a) || a[0] !== 1 || a.length < 31) return null;
  var S = newGame(a[2], { name: String(a[8]).slice(0, 12), cls: CLS[a[9]] || 'warrior' }), i = 0;
  S.seq = a[1] | 0; S.day = a[3] | 0; S.ap = a[4] | 0; S.tier = Math.max(0, Math.min(2, a[5] | 0)); S.pop = a[6] | 0; S.mil = a[7] | 0; S.lord.hurt = a[10] | 0;
  RESKEYS.forEach(function (k, j) { S.res[k] = Math.max(0, (a[11][j] || 0) / 10); }); S.res.mats = Math.round(S.res.mats); S.res.hide = Math.round(S.res.hide);
  MULTI.forEach(function (k, j) { S.b[k] = Math.max(0, Math.min(B[k].max, a[12][j] | 0)); S.lv[k] = Math.max(0, Math.min(S.b[k], a[13][j] | 0)); S.lv3[k] = Math.max(0, Math.min(S.lv[k], (a[31] && a[31][j]) | 0)); });
  S.horde = a[32] ? { day: a[32][0] | 0, n: a[32][1] | 0 } : null; S.tierDay = a[33] | 0;
  S.has = {}; HASKEYS.forEach(function (k, j) { if (a[14] & (1 << j)) S.has[k] = 1; });
  S.q = []; S.overseen = {}; (a[15] || []).slice(0, CFG.queue).forEach(function (x) { var k = BKEYS[x[0]]; if (!k) return; S.q.push({ k: k, left: Math.max(0, x[1] / 2), id: String(x[2]), from: { lumber: Math.floor((x[4] || 0) / 10), quarry: (x[4] || 0) % 10 } }); if (x[3]) S.overseen[String(x[2])] = 1; });
  JOBS.forEach(function (k, j) { S.assign[k] = Math.max(0, a[16][j] | 0); });
  FOREMEN.forEach(function (f, j) { S.post[f.id] = f.posts[+String(a[17]).charAt(j)] || f.posts[0]; var h = +String(a[18]).charAt(j) || 0; if (h) S.hurt[f.id] = h; else delete S.hurt[f.id]; });
  S.run = a[19] | 0; S.trades = a[20] | 0; S.net = (a[21] || 0) / 10; S.caravan = a[22] ? { offer: a[22][0] | 0, bought: a[22][1] | 0, met: !!a[22][2], iron: a[22][3] | 0 } : null; S.braced = !!a[23]; S.hunted = a[24] | 0;
  S.stats = { raids: a[25][0] | 0, lost: a[25][1] | 0, bought: a[25][2] | 0, hunts: a[25][3] | 0 }; S.tut = a[26] | 0; S.card = a[27] && cardById(a[27]) ? a[27] : null;
  S.deck = a[28] ? String(a[28]).split(',').filter(function (c) { return cardById(c); }) : []; S.buff = { def: a[29][0] | 0, days: a[29][1] | 0 }; S.place = String(a[30]).slice(0, 12);
  S.log = ['第 ' + S.day + ' 天：帳本從對話紀錄重建。']; S.pending = []; clampAssign(S); return S;
}

/* ---------- 給 AI 的狀態區塊 ---------- */
/* 建築改名後，送給 AI 的地名跟著改（存檔裡仍用原名）*/
function naming(S, t) { if (S.tier >= 2) t = t.split('領主木屋').join('領主府'); if (S.has.chief3) t = t.split('村長屋').join('鎮公所'); return t; }
/* 這一天蓋好建築才來的人：第一個清晨先來見領主，算在場 */
function arrivals(ev) { return FOREMEN.filter(function (f) { return f.need && ev.some(function (t) { return t.indexOf(f.n + '（' + f.role + '）今天一早到了村裡') === 0; }); }).map(function (f) { return f.n; }); }
function stateBlock(S, opt) {
  opt = opt || {}; var r = S.res, pr = presence(S, S.place), nw = arrivals(opt.events || []); if (nw.length) pr = { here: pr.here.concat(nw), away: pr.away.filter(function (a) { return !nw.some(function (n) { return a.indexOf(n) === 0; }); }) }; var fc = raidForecast(S), out = [];
  out.push('[[HMS]]');
  out.push('【帳本】第' + S.day + '天｜' + TIER[S.tier] + '｜領主在' + S.place + '｜糧食' + R(r.food) + ' 木柴' + R(r.wood) + ' 石頭' + R(r.stone) + ' 鐵' + R(r.iron) + (r.mats ? ' 魔獸素材' + r.mats : ''));
  out.push('【村況】人口' + S.pop + '/' + popCap(S) + '｜民兵' + S.mil + '｜防禦' + defense(S, true) + '｜東村口是' + (S.has.fence3 ? '石牆與城門' : S.has.fence2 ? '加固的木柵欄' : '木柵欄') + (fc && fc.known ? (fc.horde ? '｜獸潮' : '｜魔獸') + (fc.in === 0 ? '今晚' : fc.in + '天後') + '來襲' : ''));
  if (S.q.length) out.push('【工程】' + S.q.map(function (x) { return B[x.k].n + '剩' + fmt(x.left) + '天'; }).join('、'));
  if (S.caravan) out.push('【商隊】今天在西村口');
  out.push('【在場】' + (pr.here.length ? pr.here.join('、') + '（只有在場者能開口）' : '沒有領班在這裡（可以有無名村民，但不要讓不在場的人出現）'));
  if (pr.away.length) out.push('【不在場】' + pr.away.join('、') + '（只能被提起，不能出現在眼前）');
  out.push('【約定】數字與結果以這份帳本為準，照著寫，不要增減物資、人口或另外安排戰鬥結果；結尾不要替領主做決定。');
  if (opt.digest && opt.digest.length) out.push('【這段期間】' + opt.digest.join('；'));
  if (opt.result) out.push('【結果】' + opt.result);
  /* 最後一段一定是「這回合要演什麼」，不停在純資料 */
  if (opt.events && opt.events.length) out.push('【要演出】' + opt.events.join('；'));
  else if (opt.result) out.push('【要演出】把上面的結果寫成這一回合的劇情。');
  else out.push('【要演出】回應領主剛才那句話：只寫過程與在場者的反應。');
  out.push('[[/HMS]]');
  return naming(S, out.join('\n'));
}
function dayEndMessage(S, rep) {
  var ev = rep.narrate.slice(), dg = rep.lines.filter(function (t) { return ev.indexOf(t) < 0; }).concat((rep.morning || []).filter(function (t) { return ev.indexOf(t) < 0; }));
  return naming(S, '【日結】第 ' + rep.day + ' 天結束，我回到領主木屋過夜；現在是第 ' + S.day + ' 天清晨。\n') + stateBlock(S, { events: ev, digest: dg });
}
function actionMessage(S, res) { var dg = S.pending.slice(0, -1); return naming(S, res.text) + '\n' + stateBlock(S, { result: res.result, digest: [] }); }

var API = { VER: VER, CFG: CFG, B: B, FOREMEN: FOREMEN, POSTS: POSTS, CLASSES: CLASSES, TIER: TIER, clone: clone, newGame: newGame,
  housing: housing, wellCap: wellCap, popCap: popCap, milCap: milCap, labor: labor, defense: defense, slots: slots, used: used, idle: idle, buildNeed: buildNeed,
  production: production, planNet: planNet, nextRaid: nextRaid, raidForecast: raidForecast, raidIndex: raidIndex, raidStrength: raidStrength, caravanDay: caravanDay,
  setAssign: setAssign, autoAssign: autoAssign, clampAssign: clampAssign, setPost: setPost, buildCheck: buildCheck, startBuild: startBuild, buildList: buildList, costText: costText,
  HUNT: HUNT, ENEMY: ENEMY, CARDS: CARDS, cardById: cardById, cardChoose: cardChoose, cardOptionCheck: cardOptionCheck, lv2: lv2, lv3: lv3, lvAt: lvAt, foremen: foremen, barterMax: barterMax, raidOn: raidOn, milGoal: milGoal, PER3: PER3, GUEST: GUEST, buyMax: buyMax, packSave: packSave, unpackSave: unpackSave, PER2: PER2, HOUSE: HOUSE, HUNTCFG: HUNTCFG, enMax: enMax,
  presence: presence, placeOf: placeOf, act: act, migrate: migrate, nPost: nPost, gateMiss: gateMiss, endDay: endDay, stateBlock: stateBlock, dayEndMessage: dayEndMessage, actionMessage: actionMessage, fmt: fmt };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else G.HMCore = API;
})(typeof window !== 'undefined' ? window : globalThis);
