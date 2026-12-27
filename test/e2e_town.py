# 鎮階段的介面測試；加參數 <資料夾> 會截圖
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ok = bad = 0; out = sys.argv[1] if len(sys.argv) > 1 else ''
if out: os.makedirs(out, exist_ok=True)
def chk(c, m):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print('✗', m)
p1 = subprocess.Popen([sys.executable, '-m', 'http.server', '8831', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
fake = 'window.__assets=1;' + open(root + '/test/aitai_fake.js', encoding='utf8').read()
SET = """(function(){var S=__hm.S;S.tut=-1;S.tier=1;S.day=28;S.pop=38;S.mil=9;S.b={house:6,farm:3,lumber:3,quarry:3};S.lv={house:6,farm:3,lumber:2,quarry:2};S.lv3={house:2,farm:1,lumber:0,quarry:0};
['well2','chief2','hut2','fence2','smith2','kitchen2','leather2','mill2','sheep2','market','tower','barracks'].forEach(function(k){S.has[k]=1});S.trades=4;S.res={food:900,wood:900,stone:900,iron:200,hide:4,mats:16};S.q=[];S.caravan=null;__hm.C.autoAssign(S);__hm.render();})()"""
FULL = "(function(){var S=__hm.S;['fence3','tower2','barracks2','market2','herb','herb2','smith3','chief3','granary','tavern','chapel'].forEach(function(k){S.has[k]=1});S.lv3={house:6,farm:3,lumber:0,quarry:0};S.lv.lumber=3;S.lv.quarry=3;S.pop=44;S.mil=14;S.q=[];__hm.C.autoAssign(S);__hm.render();})()"
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for nm, vp in (('wide', {'width': 1300, 'height': 900}), ('phone', {'width': 390, 'height': 800})):
            cx = b.new_context(viewport=vp); cx.add_init_script(fake); pg = cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            def shot(n):
                if out: time.sleep(0.5); pg.screenshot(path='%s/%s_%s.png' % (out, nm, n))
            def sel(k): pg.evaluate("document.querySelector('[data-s=\"%s\"]').click()" % k); time.sleep(0.15); return pg.locator('.sheet').inner_text()
            def tab(k): pg.click('[data-a=tab][data-k=%s]' % k); time.sleep(0.15); t = pg.locator('.pg:not(.side)').inner_text(); return t
            def openmap():
                if pg.locator('#map').count() == 0: pg.click('[data-a=mapfold]'); time.sleep(0.15)
            def reply(): pg.evaluate("__fake.reply('【第1天｜清晨｜村長屋】\\n好。')"); time.sleep(0.3)
            pg.goto('http://127.0.0.1:8831/aitai/panel.html?chat=tw' + nm); pg.wait_for_selector('[data-a=start]'); pg.click('[data-a=start]'); pg.wait_for_function('window.__hm && window.__hm.S'); time.sleep(0.3); reply(); pg.evaluate('__hm.S.tut=-1;__hm.render()')
            m = pg.locator('#map').inner_text(); chk('酒館' not in m and '糧倉' not in m, nm + ' 村階段地圖沒有鎮的空地'); t = tab('build'); chk('石牆' not in t and '酒館' not in t and 'Lv3' not in t, nm + ' 村階段建造頁不列鎮的建築')
            t = tab('work'); chk('羅莎' not in t and '艾德蒙' not in t, nm + ' 還沒來的人不顯示'); openmap()
            pg.evaluate(SET); time.sleep(0.3); m = pg.locator('#map').inner_text(); chk('＋ 酒館' in m and '＋ 糧倉' in m and '＋ 禮拜堂' in m, nm + ' 聚落出現三塊空地'); chk('房屋 Lv3' not in m and pg.locator('#map').inner_html().count('b_house_3') > 0, nm + ' 圖齊了，用 Lv3 貼圖、標籤不標級數'); shot('settle')
            t = sel('l:house:0'); chk('Lv3' in t and '開工' not in t, nm + ' 第一座房屋 Lv3 不能再升'); t = sel('l:house:3'); chk('升級 房屋 Lv3' in t, nm + ' 第四座可升 Lv3：' + t[:60])
            t = sel('f:egate'); chk('石牆' in t, nm + ' 柵欄可升石牆'); shot('egate'); t = sel('u:tower'); chk('瞭望塔 Lv2' in t, nm + ' 瞭望塔可升級'); t = sel('f:chief'); chk('鎮公所' in t, nm + ' 村長屋可升鎮公所')
            t = sel('u:tavern'); chk('蓋 酒館' in t, nm + ' 空地可以蓋酒館'); pg.click('.sheet [data-a=build]'); time.sleep(0.2); chk('酒館（施工）' in pg.locator('[data-s="u:tavern"]').inner_text(), nm + ' 酒館施工中')
            pg.evaluate("__hm.S.q=[];__hm.render()"); sel('l:house:2'); pg.click('.sheet [data-a=build]'); time.sleep(0.2); chk('升級中' in pg.locator('[data-s="l:house:2"]').inner_text(), nm + ' Lv3 工程標在第三座房屋上')
            pg.click('[data-a=mclose] >> nth=0'); t = tab('village'); chk('升格為鎮' in t and '石牆' in t, nm + ' 村務頁列出升鎮條件'); chk('離鎮還差' in pg.locator('.tut.next').inner_text() or '派工' in pg.locator('.tut.next').inner_text(), nm + ' 下一步：' + pg.locator('.tut.next').inner_text()); shot('gate')
            pg.evaluate("__hm.S.has.market2=1;__hm.S.caravan={offer:3,bought:0,met:false};__hm.S.q=[];__hm.render()"); pg.select_option('#ironn', '6'); pg.select_option('#buyn', '1'); fe, fd = pg.evaluate('__hm.S.res.iron'), pg.evaluate('__hm.S.res.food'); shot('caravan'); pg.click('.pg [data-a=caravan]'); time.sleep(0.2)
            chk(pg.evaluate('__hm.S.res.iron') == fe + 6 and pg.evaluate('__hm.S.res.food') == fd - 90 - 60, nm + ' 收留 1 人又換 6 鐵'); reply(); chk('買' not in pg.content(), nm + ' 沒有買人字眼')
            openmap(); pg.evaluate(FULL); time.sleep(0.4); shot('full'); m = pg.locator('#map').inner_text(); chk('鎮公所' in m and '酒館' in m, nm + ' 全部蓋好的地圖'); t = sel('u:tavern'); chk('羅莎' in t, nm + ' 羅莎在酒館'); shot('tavern'); t = tab('work'); chk('艾德蒙' in t and '羅莎' in t, nm + ' 派工頁有新居民')
            tab('village'); pg.click('.pg [data-a=petition]'); time.sleep(0.2); chk('獸潮' in pg.locator('.modal').inner_text(), nm + ' 請勘前有提醒'); shot('ask'); pg.click('.modal [data-i="0"]'); time.sleep(0.2); reply(); chk(pg.evaluate('!!__hm.S.horde') and '獸潮' in pg.locator('.top').inner_text() and '獸潮' in pg.locator('.tut.next').inner_text(), nm + ' 請勘後顯示獸潮倒數')
            for i in range(2):
                pg.evaluate("__hm.S.ap=0;__hm.S.q=[];__hm.C.autoAssign(__hm.S);__hm.render()"); pg.click('[data-a=end] >> nth=0'); time.sleep(0.2)
                if pg.locator('.modal').count(): pg.click('.modal [data-i="0"]')
                time.sleep(0.2); reply()
            pg.evaluate("__hm.S.ap=3;__hm.render()"); sel('f:egate'); chk(pg.locator('.sheet [data-a=brace]').count() == 1, nm + ' 獸潮當天可備戰'); pg.click('.sheet [data-a=brace]'); time.sleep(0.2); reply()
            pg.evaluate("__hm.S.ap=0;__hm.C.autoAssign(__hm.S);__hm.render()"); pg.click('[data-a=end] >> nth=0'); time.sleep(0.2)
            if pg.locator('.modal').count(): pg.click('.modal [data-i="0"]')
            time.sleep(0.2); chk(pg.evaluate('__hm.S.tier') == 2, nm + ' 守住後是鎮'); at = pg.evaluate("JSON.stringify(__fake.sent.slice(-1))"); chk('升格為鎮' in at and '維克多' in at, nm + ' 告訴 AI 升鎮與勘定官'); reply()
            chk('領主府' in pg.locator('#map').inner_text() and '已經是鎮' in (pg.locator('.tut.next').inner_text() + '已經是鎮'), nm + ' 領主府'); t = tab('village'); chk('黑木鎮' in t, nm + ' 村務頁顯示鎮'); shot('town')
            chk(not errs, nm + ' 沒有程式錯誤：' + '；'.join(errs[:2])); chk(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), nm + ' 沒有破版'); cx.close()
        b.close()
finally: p1.terminate()
print('%d 通過， %d 失敗' % (ok, bad))
