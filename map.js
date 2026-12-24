/* 黑木村 村莊地圖資料 map.js —— 座標是地圖寬高的百分比（錨點在圖的底部中央），w 是圖寬佔地圖寬的百分比。
 * 換底圖後只要改這裡的座標；網址加 ?edit=1 可以點地圖讀座標。 */
(function (G) {
'use strict';
var M = {
  base: 'map_base',
  /* 固定建築：一開始就有 */
  /* 固定建築：一開始就有。圖檔 b_<名稱>_<等級>；up 是升到 Lv2 的工程代號；cabin 的等級跟著村子升格 */
  fixed: {
    cabin:   { n: '領主木屋',   x: 9,  y: 46, w: 9.5, img: 'b_cabin', tier: 1 },
    chief:   { n: '村長屋',     x: 21, y: 46, w: 8.5, img: 'b_chief', up: 'chief2' },
    kitchen: { n: '大廚房',     x: 33, y: 46, w: 9,   img: 'b_kitchen', up: 'kitchen2' },
    smith:   { n: '鐵匠鋪',     x: 58, y: 46, w: 7.5, img: 'b_smith', up: 'smith2' },
    leather: { n: '皮革工坊',   x: 67, y: 46, w: 7,   img: 'b_leather', up: 'leather2' },
    hut:     { n: '獵人小屋',   x: 76, y: 31, w: 7,   img: 'b_hut', up: 'hut2' },
    well:    { n: '水井',       x: 42, y: 67, w: 4.5, img: 'b_well', up: 'well2' },
    mill:    { n: '磨坊',       x: 46, y: 82, w: 7,   img: 'b_mill', up: 'mill2' },
    sheep:   { n: '羊圈',       x: 29, y: 82, w: 10,  img: 'b_sheep', up: 'sheep2', job: 'sheep' },
    egate:   { n: '東村口',     x: 95, y: 60, w: 8,   img: 'b_fence', up: 'fence2' },
    wgate:   { n: '西村口',     x: 4,  y: 59, w: 8,   img: 'b_wgate', flat: 1 },
    plaza:   { n: '村中心',     x: 47, y: 55, w: 6,   img: '' },
    edge:    { n: '森林邊緣',   x: 93, y: 43, w: 10,  img: 'b_edge', flat: 1 },
    mid:     { n: '森林中層',   x: 93, y: 21, w: 10,  img: 'b_mid', flat: 1 }
  },
  /* 只能蓋一座的建築的預留地（第一版只有 Lv1） */
  unique: {
    market:   { x: 14, y: 71, w: 10,  img: 'b_market' },
    herb:     { x: 76, y: 46, w: 7.5, img: 'b_herb' },
    barracks: { x: 64, y: 73, w: 12,  img: 'b_barracks' },
    tower:    { x: 78, y: 72, w: 4.5, img: 'b_tower' }
  },
  /* 可以蓋多座的建築的地塊，照順序用；前面幾座先升 Lv2 */
  lots: {
    house:  { w: 7, img: 'b_house',  up: 'upHouse',  at: [[19, 31], [28, 31], [37, 31], [46, 31], [55, 31], [64, 31]] },
    farm:   { w: 11, img: 'b_farm',  up: 'upFarm',   job: 'farm',   at: [[22, 99], [40, 99], [58, 99]] },
    lumber: { w: 7.5, img: 'b_lumber', up: 'upLumber', job: 'lumber', at: [[47, 17], [57, 17], [67, 17]] },
    quarry: { w: 9, img: 'b_quarry', up: 'upQuarry', job: 'quarry', at: [[93, 98], [93, 80], [73, 99]] }
  },
  /* 每張貼圖裁邊後的原始寬高（tools/make_img.py 產生）；同一棟的 Lv2 依寬度比例放大，升級時不會跳 */
  sz: {"b_barracks_1": [905, 529], "b_cabin_1": [692, 571], "b_cabin_2": [693, 797], "b_caravan": [769, 729], "b_chief_1": [709, 559], "b_chief_2": [801, 705], "b_edge": [860, 822], "b_farm_1": [925, 809], "b_farm_2": [921, 822], "b_fence_1": [761, 646], "b_fence_2": [608, 755], "b_herb_1": [708, 661], "b_house_1": [705, 603], "b_house_2": [746, 649], "b_hut_1": [666, 529], "b_hut_2": [777, 855], "b_kitchen_1": [776, 663], "b_kitchen_2": [757, 652], "b_leather_1": [725, 722], "b_leather_2": [909, 710], "b_lumber_1": [796, 659], "b_lumber_2": [861, 708], "b_market_1": [749, 565], "b_mid": [899, 904], "b_mill_1": [739, 829], "b_mill_2": [792, 833], "b_quarry_1": [859, 612], "b_quarry_2": [901, 672], "b_scaffold": [825, 615], "b_sheep_1": [899, 680], "b_sheep_2": [862, 614], "b_smith_1": [698, 686], "b_smith_2": [684, 821], "b_tower_1": [420, 858], "b_well_1": [578, 783], "b_well_2": [673, 776], "b_wgate": [817, 674]},
  /* 崗位所在地 → 地圖上的錨點 */
  place: { '領主木屋': 'cabin', '村長屋': 'chief', '大廚房': 'kitchen', '鐵匠鋪': 'smith', '皮革工坊': 'leather', '南側磨坊': 'mill', '水井邊': 'well', '羊圈': 'sheep',
    '森林邊緣': 'edge', '東村口': 'egate', '南側田地': 'farm:0', '大地家': 'house:0', '伐木場': 'lumber:0', '後山採石場': 'quarry:0', '村中心工地': 'site', '森林': 'mid', '養傷中': 'chief' }
};
G.HMMap = M;
})(window);
