/* 黑木村 村莊地圖資料 map.js —— 座標是地圖寬高的百分比（錨點在圖的底部中央），w 是圖寬佔地圖寬的百分比。
 * 換底圖後只要改這裡的座標；網址加 ?edit=1 可以點地圖讀座標。 */
(function (G) {
'use strict';
var M = {
  base: 'map_base',
  /* 固定建築：一開始就有 */
  /* 固定建築：一開始就有。圖檔 b_<名稱>_<等級>；up 是升到 Lv2 的工程代號；cabin 的等級跟著村子升格 */
  fixed: {
    cabin:   { n: '領主木屋',   x: 16, y: 36, w: 11, img: 'b_cabin', tier: 1 },
    chief:   { n: '村長屋',     x: 28, y: 38, w: 10, img: 'b_chief', up: 'chief2' },
    kitchen: { n: '大廚房',     x: 38, y: 40, w: 9,  img: 'b_kitchen', up: 'kitchen2' },
    smith:   { n: '鐵匠鋪',     x: 62, y: 40, w: 9,  img: 'b_smith', up: 'smith2' },
    leather: { n: '皮革工坊',   x: 71, y: 38, w: 8,  img: 'b_leather', up: 'leather2' },
    hut:     { n: '獵人小屋',   x: 81, y: 33, w: 8,  img: 'b_hut', up: 'hut2' },
    well:    { n: '水井',       x: 46, y: 68, w: 6,  img: 'b_well', up: 'well2' },
    mill:    { n: '磨坊',       x: 56, y: 72, w: 8,  img: 'b_mill', up: 'mill2' },
    sheep:   { n: '羊圈',       x: 37, y: 80, w: 9,  img: 'b_sheep', up: 'sheep2', job: 'sheep' },
    egate:   { n: '東村口',     x: 95, y: 58, w: 8,  img: 'b_fence', up: 'fence2' },
    wgate:   { n: '西村口',     x: 4,  y: 58, w: 7,  img: 'b_wgate', flat: 1 },
    plaza:   { n: '村中心',     x: 50, y: 54, w: 6,  img: '' },
    edge:    { n: '森林邊緣',   x: 92, y: 30, w: 8,  img: 'b_edge', flat: 1 },
    mid:     { n: '森林中層',   x: 96, y: 13, w: 7,  img: 'b_mid', flat: 1 }
  },
  /* 只能蓋一座的建築的預留地（第一版只有 Lv1） */
  unique: {
    market:   { x: 12, y: 78, w: 10, img: 'b_market' },
    herb:     { x: 45, y: 36, w: 8,  img: 'b_herb' },
    barracks: { x: 77, y: 52, w: 10, img: 'b_barracks' },
    tower:    { x: 88, y: 47, w: 5,  img: 'b_tower' }
  },
  /* 可以蓋多座的建築的地塊，照順序用；前面幾座先升 Lv2 */
  lots: {
    house:  { w: 7, img: 'b_house',  up: 'upHouse',  at: [[18, 17], [26, 16], [34, 16], [42, 16], [50, 17], [58, 19]] },
    farm:   { w: 10, img: 'b_farm',  up: 'upFarm',   job: 'farm',   at: [[49, 93], [60, 93], [71, 93]] },
    lumber: { w: 8, img: 'b_lumber', up: 'upLumber', job: 'lumber', at: [[68, 14], [77, 12], [86, 15]] },
    quarry: { w: 8, img: 'b_quarry', up: 'upQuarry', job: 'quarry', at: [[84, 78], [92, 72], [93, 86]] }
  },
  /* 崗位所在地 → 地圖上的錨點 */
  place: { '領主木屋': 'cabin', '村長屋': 'chief', '大廚房': 'kitchen', '鐵匠鋪': 'smith', '皮革工坊': 'leather', '南側磨坊': 'mill', '水井邊': 'well', '羊圈': 'sheep',
    '森林邊緣': 'edge', '東村口': 'egate', '南側田地': 'farm:0', '大地家': 'house:0', '伐木場': 'lumber:0', '後山採石場': 'quarry:0', '村中心工地': 'site', '森林': 'mid', '養傷中': 'chief' }
};
G.HMMap = M;
})(window);
