# python test/e2e_aitai.py —— 想見你版面板端對端測試（假平台 test/aitai_fake.js）
import subprocess, time, sys, os
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
subprocess.check_call([sys.executable, root + '/tools/build_aitai.py'], stdout=subprocess.DEVNULL)
p1 = subprocess.Popen([sys.executable, '-m', 'http.server', '8821', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2); ok = 0; bad = 0
def chk(c, m):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print('✗', m)
fake = open(root + '/test/aitai_fake.js', encoding='utf8').read(); U = 'http://127.0.0.1:8821/aitai/panel.html'
def reply(pg, t): pg.evaluate("t => __fake.reply(t)", t); time.sleep(0.25)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        cx = b.new_context(viewport={'width': 400, 'height': 640}); cx.add_init_script(fake)
        pg = cx.new_page(); errs = []; reqs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('request', lambda r: reqs.append(r.url) if 'panel.html' not in r.url else None)
        # ---- 開局 ----
        pg.goto(U); pg.wait_for_selector('[data-a=start]'); pg.fill('#nm', '阿測'); pg.click('[data-a=start]')
        pg.wait_for_function('window.__hm && window.__hm.S && window.__hm.S.day===1'); time.sleep(0.3)
        s = pg.evaluate('__fake.sent'); chk(len(s) == 1 and s[0]['text'].startswith('【開局】') and '[[HMS]]' not in s[0]['text'], 'T1 開局只送行動句')
        chk(s[0]['att'] and '【帳本】' in s[0]['att'] and s[0]['att'].strip().split('\n')[-1].startswith('【要演出】'), 'T2 帳本走附加資料、最後一段是要演出')
        chk(pg.evaluate('__fake.badge.label') == '第1天' and pg.evaluate('__fake.badge.count') == 3, 'T3 浮動按鈕')
        reply(pg, '<think>想一下</think>【第1天｜清晨｜領主木屋】\n\n晨霧還沒散。\n\n【莉莉絲】「大人，您醒了。」')
        t = pg.locator('#app').inner_text(); chk('晨霧還沒散' in t and '想一下' not in t, 'T4 劇情在地圖下方')
        chk(pg.locator('#map').count() == 1 and pg.locator('#story').count() == 1 and pg.locator('#say').count() == 0, 'T5 同一頁有地圖與劇情、沒有自己的輸入框')
        chk(pg.locator('.mp').count() == 0 and pg.locator('.mb').count() >= 24, 'T6 地圖上沒有人物、有建築')
        pg.screenshot(path='/tmp/a_phone.png')
        # ---- 教學：派工 → 開工 → 談話 → 出獵 → 日結 ----
        pg.click('[data-s="l:farm:0"]'); chk(pg.evaluate('__hm.S.tut') == 1 and '農田 Lv1' in pg.locator('.sheet').inner_text(), 'T7 點農田看到等級與人手')
        chk('升級 農田 Lv2' in pg.locator('.sheet').inner_text(), 'T8 Lv1 的農田可以升級')
        pg.click('[data-s="l:house:5"]'); chk('空地' in pg.locator('.sheet').inner_text(), 'T9 最後一塊房屋空地'); pg.click('.sheet [data-a=build]')
        chk(pg.evaluate('__hm.S.q.length') == 1 and pg.evaluate('__hm.S.tut') == 2 and pg.locator('.mb.work').count() == 1, 'T10 開工後地圖出現施工')
        chk(len(pg.evaluate('__fake.sent')) == 1, 'T11 開工不送訊息')
        pg.click('[data-s="f:chief"]'); chk('奧爾托' in pg.locator('.sheet').inner_text(), 'T12 村長屋卡片列出奧爾托'); pg.click('.sheet [data-a=talkto]'); time.sleep(0.3)
        s = pg.evaluate('__fake.sent'); chk(len(s) == 2 and s[-1]['text'].startswith('【談話】') and pg.evaluate('__hm.S.ap') == 2 and pg.evaluate('__hm.S.tut') == 3, 'T13 從建築卡片談話')
        chk(pg.locator('.sheet').count() == 0, 'T14 送出後卡片收起、回到劇情'); reply(pg, '奧爾托翻著帳冊。')
        pg.click('[data-s="f:edge"]'); f0 = pg.evaluate('__hm.S.res.food'); pg.click('.sheet [data-a=hunt]'); time.sleep(0.3)
        s = pg.evaluate('__fake.sent'); chk(s[-1]['text'].startswith('【出獵】') and '出獵結果' in s[-1]['att'] and pg.evaluate('__hm.S.res.food') > f0 and pg.evaluate('__hm.S.ap') == 1, 'T15 出獵直接擲骰出結果')
        chk(pg.evaluate('__hm.S.tut') == 4 and pg.evaluate('!__hm.S.hunt'), 'T16 沒有狩獵畫面'); reply(pg, '你扛著鹿回到東村口。')
        # 玩家在平台輸入框打字
        n0 = len(pg.evaluate('__fake.sent')); pg.evaluate("__fake.userType('我去看看工地。')"); time.sleep(0.25)
        s = pg.evaluate('__fake.sent'); chk(len(s) == n0 + 1 and '【工程】' in (s[-1]['att'] or ''), 'T17 玩家自己打字也附帳本'); reply(pg, '工地上立起了木樁。')
        # 回溯
        n = pg.evaluate('__fake.count()'); ap0 = pg.evaluate('__hm.S.ap'); pg.click('[data-s="f:smith"]'); pg.click('.sheet [data-a=talkto]'); time.sleep(0.3); reply(pg, '巴隆放下鐵鎚。')
        chk(pg.evaluate('__hm.S.ap') == ap0 - 1, 'T18 再談一次'); pg.evaluate('__fake.rollbackTo(%d)' % n); time.sleep(0.3); chk(pg.evaluate('__hm.S.ap') == ap0, 'T19 回溯掉那次談話，行動點退回')
        t = pg.locator('#story').inner_text(); chk('巴隆放下鐵鎚' not in t and '工地上立起了木樁' in t, 'T20 劇情跟著對話')
        # 送不出去
        pg.evaluate('__fake.failNext = true'); pg.click('[data-s="f:smith"]'); pg.click('.sheet [data-a=talkto]'); time.sleep(0.3)
        chk(pg.locator('[data-a=resend]').count() == 1, 'T21 送不出去有重送'); pg.click('[data-a=resend]'); time.sleep(0.3); reply(pg, '巴隆哼了一聲。')
        # 日結
        pg.click('[data-a=end]')
        if pg.locator('.modal').count(): pg.click('[data-a=modal][data-i="0"]')
        pg.wait_for_function('window.__hm.S.day===2'); time.sleep(0.3); reply(pg, '【第2天｜清晨｜領主木屋】\n\n天亮了。')
        chk(pg.evaluate('__hm.S.tut') == -1 and pg.locator('.tut.next').count() == 1, 'T22 日結後教學結束、顯示下一步')
        # 等級換圖：直接給資源升一座房屋
        pg.evaluate("__hm.S.res.wood=500;__hm.S.res.stone=500;__hm.S.res.iron=50"); pg.click('[data-s="l:house:0"]'); chk('房屋 Lv1' in pg.locator('.sheet').inner_text(), 'T23 房屋 Lv1')
        pg.click('.sheet [data-a=build]'); chk(pg.evaluate("__hm.S.q.some(x=>x.k==='upHouse')") and '升級中' in pg.locator('[data-s="l:house:0"]').inner_text(), 'T24 房屋升級中')
        pg.click('[data-a=mapfold]'); chk(pg.locator('#map').count() == 0, 'T25 地圖可以收起'); pg.click('[data-a=mapfold]')
        for d in (3, 4):
            pg.click('[data-a=end]')
            if pg.locator('.modal').count(): pg.click('[data-a=modal][data-i="0"]')
            pg.wait_for_function('window.__hm.S.day===%d' % d); time.sleep(0.3); reply(pg, '【第%d天｜清晨｜領主木屋】\n\n又一天。' % d)
        chk(pg.evaluate('__hm.S.lv.house') == 1 and '房屋 Lv2' in pg.locator('[data-s="l:house:0"]').inner_text() and pg.evaluate('__hm.C.housing(__hm.S)') == 26, 'T26 完工後第一座變 Lv2、住房 26')
        pg.click('[data-a=tab][data-k=build]'); chk('鐵匠鋪 Lv2' in pg.locator('.pg').inner_text() and '磨坊 Lv2' in pg.locator('.pg').inner_text(), 'T27 建造頁列出新升級')
        pg.click('[data-a=tab][data-k=more]'); chk('送出後回到對話' not in pg.locator('.pg').inner_text() and '含附加資料' in pg.locator('.pg').inner_text(), 'T28 紀錄頁')
        lastAtt = pg.evaluate('__fake.sent')[-1]['att']
        time.sleep(0.6); ks = pg.evaluate('Object.keys(__fake.st)'); cs = pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('__fake_cs_chatA')))"); chk(ks == ['hm:idx'] and sorted(cs) == ['hm:c:chatA', 'moved'], 'T29 進度在對話空間、共用空間只有清單：%s %s' % (ks, cs))
        pg.reload(); pg.wait_for_function('window.__hm && window.__hm.S'); chk(pg.evaluate('__hm.S.day') == 4 and pg.evaluate('__hm.S.lv.house') == 1, 'T30 重新整理後進度還在')
        # 面板存檔不見：從對話裡的存檔碼重建
        chk('【存檔】[1,' in lastAtt and len(lastAtt.split('\n')[0]) < 300, 'T30b 每則訊息帶一行短存檔碼')
        pg.evaluate("localStorage.removeItem('__fake_cs_chatA')"); pg.reload(); pg.wait_for_function('window.__hm && window.__hm.S', timeout=8000)
        chk(pg.evaluate('__hm.S.day') == 4 and pg.evaluate('__hm.S.lv.house') == 1 and pg.evaluate('__hm.S.lord.name') == '阿測', 'T30c 存檔不見時從對話重建')
        pg.click('[data-a=tab][data-k=more]'); pg.click('[data-a=newgame]'); pg.click('[data-a=modal][data-i="0"]'); time.sleep(0.3); pg.evaluate("__fake.reply('（旁白）')"); time.sleep(0.3)
        chk(pg.evaluate('!__hm.S') and pg.locator('[data-a=start]').count() == 1, 'T30d 自己按重新開始不會被對話拉回來')
        pg.evaluate("__hm.KS.del('fresh'); __hm.KS.flush && __hm.KS.flush()"); time.sleep(0.6); pg.reload(); pg.wait_for_function('window.__hm && window.__hm.S', timeout=8000); time.sleep(0.6)
        pg.goto(U + '?chat=chatB'); pg.wait_for_selector('[data-a=carry]'); chk(pg.evaluate('!__hm.S'), 'T31 另一段對話是新的一局'); pg.click('[data-a=carry]'); pg.wait_for_function('window.__hm && window.__hm.S'); time.sleep(0.3)
        chk(pg.evaluate('__hm.S.lord.name') == '阿測' and pg.evaluate('__fake.sent')[-1]['text'].startswith('【接續進度】') and not pg.evaluate('__fake.closed || 0'), 'T32 帶別段對話的進度、面板不自動收起')
        chk(not reqs, 'T33 不對外連線：' + '|'.join(reqs[:3])); chk(not errs, 'T 無錯誤：' + '|'.join(errs[:3]))
        # ---- 寬螢幕 ----
        cw = b.new_context(viewport={'width': 1200, 'height': 800}); cw.add_init_script(fake); pw2 = cw.new_page(); e2 = []; pw2.on('pageerror', lambda e: e2.append(str(e)))
        pw2.goto(U + '?chat=chatW'); pw2.wait_for_selector('[data-a=start]'); pw2.click('[data-a=start]'); pw2.wait_for_function('window.__hm && window.__hm.S'); time.sleep(0.3)
        pw2.evaluate("__fake.reply('【第1天｜清晨｜領主木屋】\\n\\n晨霧還沒散。')"); time.sleep(0.3)
        chk(pw2.locator('.wide #story').count() == 1 and pw2.locator('.wide #map').count() == 1 and pw2.locator('[data-a=tab][data-k=story]').count() == 0, 'W1 左劇情右地圖')
        pw2.click('[data-s="f:well"]'); chk('水井 Lv1' in pw2.locator('.sheet').inner_text(), 'W2 建築卡片'); pw2.screenshot(path='/tmp/a_wide.png'); chk(not e2, 'W 無錯誤：' + '|'.join(e2[:2]))
        b.close()
finally:
    p1.terminate()
print(ok, '通過，', bad, '失敗'); sys.exit(1 if bad else 0)
