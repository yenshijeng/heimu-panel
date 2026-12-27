# 檢查報告（2026-12-26）第 4、7、9、10 點的回歸測試
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ok = bad = 0
def chk(c, m):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print('✗', m)
p1 = subprocess.Popen([sys.executable, '-m', 'http.server', '8829', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
fake = 'window.__assets=1;' + open(root + '/test/aitai_fake.js', encoding='utf8').read()
def start(cx, chat):
    pg = cx.new_page(); pg.goto('http://127.0.0.1:8829/aitai/panel.html?chat=' + chat); pg.wait_for_selector('[data-a=start]'); pg.click('[data-a=start]'); pg.wait_for_function('window.__hm && window.__hm.S'); time.sleep(0.3)
    pg.evaluate("__fake.reply('開場')"); time.sleep(0.4); pg.evaluate("__hm.S.tut=-1;__hm.render()"); return pg
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        cx = b.new_context(viewport={'width': 1200, 'height': 900}); cx.add_init_script(fake); pg = start(cx, 'fx1')
        # 4 改寫最後一則行動：帳本不退
        pg.click('[data-s="f:smith"]'); pg.click('.pg.side [data-a=talkto]'); time.sleep(0.3); pg.evaluate("__fake.reply('巴隆哼了一聲')"); time.sleep(0.4)
        ap = pg.evaluate('__hm.S.ap'); chk(ap == 2, 'F1 談話扣 1 點')
        pg.evaluate("__fake.editLast('【談話】我換個說法找巴隆。')"); time.sleep(0.4); chk(pg.evaluate('__hm.S.ap') == 2, 'F2 改寫後行動點不退回，ap=%s' % pg.evaluate('__hm.S.ap'))
        pg.evaluate("__fake.reply('巴隆又哼了一聲')"); time.sleep(0.3)
        pg.evaluate("__fake.rollbackTo(__fake.count() - 2)"); time.sleep(0.4); chk(pg.evaluate('__hm.S.ap') == 3, 'F3 改寫過的行動之後仍然能回溯，ap=%s' % pg.evaluate('__hm.S.ap'))
        # 9 重送的行動能跟著回溯
        pg.evaluate('__fake.failNext = true'); pg.click('[data-s="f:smith"]'); pg.click('.pg.side [data-a=talkto]'); time.sleep(0.3)
        pg.click('.pg.side [data-a=mclose] >> nth=0') if pg.locator('.pg.side').count() else None; time.sleep(0.2)
        chk(pg.locator('[data-a=resend]').count() == 1 and pg.evaluate('__hm.S.ap') == 2, 'F4 送出失敗有重送'); pg.click('[data-a=resend]'); time.sleep(0.3); pg.evaluate("__fake.reply('巴隆點頭')"); time.sleep(0.3)
        pg.evaluate("__fake.rollbackTo(__fake.count() - 2)"); time.sleep(0.4); chk(pg.evaluate('__hm.S.ap') == 3, 'F5 重送的行動回溯後退回，ap=%s' % pg.evaluate('__hm.S.ap'))
        # 7、8 升格後仍提醒魔獸，且沒有開發用語
        pg.evaluate("__hm.S.tier=1;__hm.S.day=30;__hm.S.has.tower=true;__hm.S.mil=0;__hm.C.clampAssign && __hm.C.clampAssign(__hm.S);__hm.render()"); t = pg.locator('.tut.next').inner_text(); chk('魔獸' in t and '第一版' not in t, 'F6 升格後提醒魔獸：' + t[:40])
        chk('買' not in pg.content() and '第一版' not in pg.content() and 'slave' not in pg.content(), 'F7 面板沒有買人字眼與開發用語'); cx.close()
        # 10 手機地圖捲動位置
        cx = b.new_context(viewport={'width': 390, 'height': 800}); cx.add_init_script(fake); pg = start(cx, 'fx2')
        mx = pg.evaluate("(function(){var m=document.querySelector('.mapwrap');m.scrollLeft=9999;return m.scrollLeft})()"); chk(mx > 20, 'F8 手機地圖可橫捲 %s' % mx)
        pg.evaluate("document.querySelector('[data-s=\"f:egate\"]').click()"); time.sleep(0.3); chk(abs(pg.evaluate("document.querySelector('.mapwrap').scrollLeft") - mx) < 2, 'F9 點建築後地圖留在原位')
        pg.evaluate("__hm.S.tut=3;__hm.render()"); time.sleep(0.2); chk(pg.evaluate("document.querySelector('.mapwrap').scrollLeft") > 20, 'F10 教學第 4 步自動捲到右邊')
        b.close()
finally: p1.terminate()
print('%d 通過， %d 失敗' % (ok, bad))
