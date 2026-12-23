import subprocess, time, sys, os, re
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(root + '/loader/host_v1.0.js', encoding='utf8').read().replace("https://yenshijeng.github.io/heimu-panel/", "http://127.0.0.1:8811/index.html")
open(root + '/test/loader_local.js', 'w', encoding='utf8').write(src)
p1 = subprocess.Popen([sys.executable, '-m', 'http.server', '8811', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
p2 = subprocess.Popen([sys.executable, '-m', 'http.server', '8812', '--bind', '127.0.0.1'], cwd=root + '/test', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)
ok = 0; bad = 0
def chk(c, m):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print('✗', m)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        # ---- A. 獨立開啟（手機寬度）----
        pg = b.new_page(viewport={'width': 420, 'height': 800}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        pg.goto('http://127.0.0.1:8811/index.html'); pg.wait_for_selector('[data-a=start]')
        pg.fill('#nm', '阿測'); pg.click('[data-a=cls][data-k=mage]'); pg.click('[data-a=start]')
        pg.wait_for_function('window.__hm && window.__hm.S && window.__hm.S.day===1')
        chk(pg.evaluate('__hm.S.lord.name') == '阿測' and pg.evaluate('__hm.S.lord.cls') == 'mage', 'A1 建角')
        chk('教學 1/5' in pg.locator('.tut').inner_text(), 'A1b 教學橫幅'); pg.click('[data-a=tab][data-k=work]'); pg.click('[data-a=tab][data-k=build]'); pg.click('[data-a=build][data-k=house]')
        chk(pg.evaluate('__hm.S.q.length') == 1 and pg.evaluate('__hm.S.res.wood') == 10, 'A2 開工扣木')
        chk(pg.evaluate('__hm.S.tut') == 2 and '教學 3/5' in pg.locator('.tut').inner_text(), 'A2b 教學跟著前進')
        pg.click('[data-a=tab][data-k=work]'); pg.click('[data-a=auto]')
        chk(pg.evaluate('__hm.C.used(__hm.S) <= __hm.C.labor(__hm.S)'), 'A3 派工不超額')
        pg.click('[data-a=auto]'); pg.click('[data-a=dec][data-j=farm]'); idle = pg.evaluate('__hm.C.idle(__hm.S)'); chk(idle >= 1, 'A4 減人後有閒置')
        pg.select_option('select[data-post=alicia]', 'guard'); chk(pg.evaluate('__hm.C.defense(__hm.S)') == 29, 'A5 艾莉西亞守門防禦 29')
        pg.click('[data-a=tab][data-k=village]'); pg.select_option('#who', 'hans'); pg.click('[data-a=talk]')
        chk(pg.evaluate('__hm.S.ap') == 2 and pg.evaluate('__hm.S.tut') == 3, 'A6 談話花行動點、教學前進')
        pg.click('[data-a=tab][data-k=village]'); pg.click('[data-a=hunt][data-z=edge]'); pg.wait_for_selector('.hunt')
        chk(pg.evaluate('!!__hm.S.hunt') and pg.evaluate('__hm.S.ap') == 1, 'A6b 進入狩獵畫面')
        pg.click('[data-a=tab][data-k=build]'); chk(pg.locator('.hunt').count() == 1, 'A6c 狩獵中不能切去別頁')
        pg.screenshot(path='/tmp/hunt.png')
        for i in range(30):
            if pg.locator('[data-a=hback]').count(): break
            pg.click('[data-a=hact][data-k=attack]')
        chk(pg.locator('[data-a=hback]').count() == 1, 'A6d 狩獵打完'); f0 = pg.evaluate('__hm.S.res.food'); loot = pg.evaluate('__hm.S.hunt.loot.food')
        pg.click('[data-a=hback]'); chk(pg.evaluate('__hm.S.hunt') is None and pg.evaluate('__hm.S.res.food') == f0 + loot, 'A6e 回村入帳')
        pg.click('[data-a=tab][data-k=village]'); pg.click('[data-a=patrol]'); pg.wait_for_selector('[data-a=card]')
        chk(pg.evaluate('!!__hm.S.card') and pg.evaluate('__hm.S.ap') == 0, 'A6f 巡視抽到事件'); pg.screenshot(path='/tmp/card.png')
        pg.locator('[data-a=card]:not([disabled])').first.click(); chk(pg.evaluate('__hm.S.card') is None, 'A6g 事件決定後結算')
        pg.click('[data-a=tab][data-k=village]'); pg.click('[data-a=end]')
        if pg.locator('.modal').count(): pg.click('[data-a=modal][data-i="0"]')
        pg.wait_for_function('window.__hm.S.day===2'); chk(pg.evaluate('__hm.S.tut') == -1 and pg.locator('.tut:not(.next)').count() == 0, 'A7 日結後教學結束')
        pg.click('[data-a=tab][data-k=more]'); pg.click('[data-a=undo]'); chk(pg.evaluate('__hm.S.day') == 1, 'A8 復原回第 1 天')
        pg.click('[data-a=tab][data-k=village]'); pg.click('[data-a=end]')
        if pg.locator('.modal').count(): pg.click('[data-a=modal][data-i="0"]')
        pg.wait_for_function('window.__hm.S.day===2')
        time.sleep(0.3); pg.reload(); pg.wait_for_function('window.__hm && window.__hm.S'); chk(pg.evaluate('__hm.S.day') == 2, 'A9 重新整理後進度還在')
        chk(pg.evaluate('__hm.KS.mode') == 'idb', 'A10 存檔在 IndexedDB')
        chk(not errs, 'A 無錯誤：' + '|'.join(errs[:3])); pg.close()
        # ---- C. 地圖頁（桌機寬度，獨立開啟）----
        mp = b.new_page(viewport={'width': 1200, 'height': 860}); merr = []
        mp.on('pageerror', lambda e: merr.append(str(e)))
        mp.goto('http://127.0.0.1:8811/index.html'); mp.wait_for_selector('[data-a=start]'); mp.click('[data-a=newgame]') if mp.locator('[data-a=newgame]').count() else None
        mp.evaluate("indexedDB.deleteDatabase('yenshijeng-lt-store')"); mp.reload(); mp.wait_for_selector('[data-a=start]'); mp.click('[data-a=start]'); mp.wait_for_selector('#map')
        chk(mp.locator('.mb').count() >= 25 and mp.locator('.mp').count() == 18, 'C1 地圖有建築與 18 位領班')
        mp.click('[data-s="l:farm:0"]'); chk('人手' in mp.locator('.sheet').inner_text() and mp.evaluate('__hm.S.tut') == 1, 'C2 點農田開人手面板、教學前進')
        n0 = mp.evaluate('__hm.S.assign.farm'); mp.click('.sheet [data-a=dec][data-j=farm]'); chk(mp.evaluate('__hm.S.assign.farm') == n0 - 1, 'C3 地圖上減人')
        mp.click('[data-s="l:house:5"]'); mp.click('.sheet [data-a=build][data-k=house]'); chk(mp.evaluate('__hm.S.q.length') == 1 and mp.evaluate('__hm.S.tut') == 2, 'C4 點空地開工')
        chk(mp.locator('[data-s="l:house:5"].work').count() == 1 and mp.locator('[data-s="l:house:6"].lot').count() == 1, 'C5 空地變工地、下一塊空地出現')
        mp.click('[data-s="l:house:5"]'); mp.click('.sheet [data-a=oversee]'); chk(mp.evaluate('__hm.S.ap') == 2, 'C6 在工地監工')
        mp.click('[data-s="p:sam"]'); mp.select_option('.sheet select[data-post=sam]', 'guard'); chk(mp.evaluate('__hm.C.defense(__hm.S)') == 29, 'C7 點人改派，防禦 29')
        mp.click('[data-s="p:hans"]'); mp.click('.sheet [data-a=talkto]'); chk(mp.evaluate('__hm.S.ap') == 1 and mp.evaluate('__hm.S.tut') == 3, 'C8 點人談話')
        mp.click('[data-s="f:edge"]'); mp.click('.sheet [data-a=hunt]'); mp.wait_for_selector('.hunt'); chk(True, 'C9 從森林邊緣出獵')
        for i in range(30):
            if mp.locator('[data-a=hback]').count(): break
            mp.click('[data-a=hact][data-k=attack]')
        mp.click('[data-a=hback]'); mp.wait_for_selector('#map'); chk(mp.evaluate('__hm.S.hunt') is None, 'C10 回村後回到地圖')
        mp.click('[data-s="f:egate"]'); chk('防禦' in mp.locator('.sheet').inner_text(), 'C11 東村口面板')
        mp.click('[data-s="u:market"]'); chk('資源不足' in mp.locator('.sheet').inner_text(), 'C12 市集預留地顯示缺料')
        mp.screenshot(path='/tmp/map.png'); mp.set_viewport_size({'width': 420, 'height': 820}); time.sleep(.3); mp.click('[data-a=tab][data-k=map]'); mp.screenshot(path='/tmp/map_m.png')
        chk(not merr, 'C 無錯誤：' + '|'.join(merr[:3])); mp.close()
        # ---- B. 嵌入假聊天頁（桌機寬度）----
        ctx = b.new_context(viewport={'width': 1280, 'height': 800}); hp = ctx.new_page(); herr = []
        hp.on('pageerror', lambda e: herr.append(str(e)))
        hp.goto('http://127.0.0.1:8812/fake_host.html'); hp.wait_for_selector('#hm2-root iframe')
        fr = hp.frame_locator('#hm2-root iframe'); fr.locator('[data-a=start]').wait_for()
        fr.locator('#nm').fill('嵌入'); fr.locator('[data-a=start]').click()
        hp.wait_for_function('window.sent.length>=1', timeout=8000)
        s0 = hp.evaluate('window.sent[0]'); chk(s0.startswith('【開局】') and '【在場】莉莉絲' in s0 and '[[HMS]]' in s0 and '【帳本】第1天' in s0 and '[[/HMS]]' in s0, 'B1 開局訊息含帳本')
        chk(s0.count('[[HMS]]') == 1, 'B2 不重複附帳本')
        hp.evaluate("aiSay(['【第1天｜清晨｜領主木屋】','霧還沒散。','【漢斯】「領主，早。」'])")
        fr.locator('.story .d').first.wait_for(timeout=8000); chk('領主，早' in fr.locator('.story').inner_text(), 'B3 劇情頁顯示 AI 回覆')
        time.sleep(4.5)
        fr.locator('[data-s="p:hans"]').click(); fr.locator('.sheet [data-a=talkto]').click(); hp.wait_for_function('window.sent.length>=2', timeout=8000)
        s1 = hp.evaluate('window.sent[1]'); chk(s1.startswith('【談話】') and '【在場】漢斯、格蕾特' in s1 and '艾莉西亞（森林）' in s1 and '莉莉絲（領主木屋）' in s1, 'B4 談話訊息與在場名單')
        hp.evaluate("aiSay(['漢斯放下帳冊。'])"); time.sleep(5)
        hp.evaluate("aiSay(['109 chars','【第1天｜上午｜村中心工地】'].concat(Array(30).fill('很長的一段旁白。')))"); time.sleep(2.5)
        txt = fr.locator('.story').inner_text(); chk('109 chars' not in txt and fr.locator('.story .st').count() >= 1, 'B4b 濾掉思考片段、時空列有樣式')
        chk(fr.locator('#story').evaluate('e => e.scrollHeight - e.scrollTop - e.clientHeight < 60'), 'B4c 劇情停在最底')
        chk(hp.evaluate("document.querySelector('#hm2-root').className.indexOf('hm2-min')<0"), 'B5 送出後面板維持開啟')
        hp.click('.hm2-x'); chk(hp.evaluate("document.querySelector('#hm2-root').className.indexOf('hm2-min')>=0"), 'B6 回聊天會縮成圓鈕')
        hp.fill('#lunatalk-input textarea', '我看看窗外'); hp.click('#send')
        s2 = hp.evaluate('window.sent[window.sent.length-1]'); chk(s2.startswith('我看看窗外') and '[[HMS]]' in s2, 'B7 自己打字也會附帳本')
        hp.click('.hm2-fab'); chk(hp.evaluate("document.querySelector('#hm2-root').className.indexOf('hm2-min')<0"), 'B8 圓鈕可重新打開')
        chk(not herr, 'B 宿主無錯誤：' + '|'.join(herr[:3]))
        b.close()
finally:
    p1.terminate(); p2.terminate()
print(ok, '通過，', bad, '失敗'); sys.exit(1 if bad else 0)
