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
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        cx = b.new_context(viewport={'width': 1200, 'height': 860}); cx.add_init_script(fake)
        pg = cx.new_page(); errs = []; reqs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('request', lambda r: reqs.append(r.url) if 'panel.html' not in r.url else None)
        pg.goto(U); pg.wait_for_selector('[data-a=start]'); pg.fill('#nm', '阿測'); pg.click('[data-a=start]')
        pg.wait_for_function('window.__hm && window.__hm.S && window.__hm.S.day===1'); time.sleep(0.3)
        s = pg.evaluate('__fake.sent'); chk(len(s) == 1 and s[0]['text'].startswith('【開局】') and '[[HMS]]' not in s[0]['text'], 'T1 開局只送行動句')
        chk(s[0]['att'] and '【帳本】' in s[0]['att'] and '[[HMS]]' not in s[0]['att'], 'T2 帳本走附加資料')
        chk(pg.evaluate('__fake.badge.label') == '第1天', 'T3 浮動按鈕文字')
        pg.evaluate("__fake.reply('<think>想一下</think>【第1天｜清晨｜領主木屋】\\n\\n晨霧還沒散。\\n\\n「大人，您醒了。」莉莉絲放下水盆。')"); time.sleep(0.2)
        pg.click('[data-a=tab][data-k=story]') if pg.locator('[data-a=tab][data-k=story]').count() else None
        t = pg.locator('#app').inner_text(); chk('晨霧還沒散' in t and '想一下' not in t, 'T4 AI 回覆進劇情頁、濾掉思考')
        pg.click('[data-a=tab][data-k=build]'); pg.click('[data-a=build][data-k=house]'); chk(pg.evaluate('__hm.S.q.length') == 1, 'T5 開工')
        n0 = pg.evaluate('__fake.sent.length'); pg.evaluate("__fake.userType('我去看看工地。')"); time.sleep(0.2)
        s = pg.evaluate('__fake.sent'); chk(len(s) == n0 + 1 and s[-1]['att'] and '【工程】' in s[-1]['att'], 'T6 玩家自己打字也附帳本')
        pg.evaluate("__fake.reply('工地上已經立起了木樁。')")
        pg.evaluate('__fake.failNext = true'); pg.click('[data-a=tab][data-k=village]'); pg.select_option('#who', 'hans'); pg.click('[data-a=talk]'); time.sleep(0.3)
        chk(pg.evaluate('__hm.S.ap') == 2, 'T7 談話已記帳'); pg.click('[data-a=tab][data-k=story]') if pg.locator('[data-a=tab][data-k=story]').count() else None
        chk(pg.locator('[data-a=resend]').count() == 1, 'T8 送不出去時有重送'); n1 = pg.evaluate('__fake.sent.length'); pg.click('[data-a=resend]'); time.sleep(0.3)
        s = pg.evaluate('__fake.sent'); chk(len(s) == n1 + 1 and s[-1]['text'].startswith('【談話】') and '【帳本】' in (s[-1]['att'] or ''), 'T9 重送帶著原本的帳本')
        pg.evaluate("__fake.reply('漢斯擦了擦手。')"); time.sleep(0.8)
        ks = pg.evaluate('Object.keys(__fake.st)'); chk('hm:c:chatA' in ks and 'hm:idx' in ks and len(ks) == 2, 'T10 存檔鍵：' + ','.join(ks))
        pg.reload(); pg.wait_for_function('window.__hm && window.__hm.S'); chk(pg.evaluate('__hm.S.ap') == 2 and pg.evaluate('__hm.S.q.length') == 1, 'T11 重新整理後進度還在')
        pg.goto(U + '?chat=chatB'); pg.wait_for_selector('[data-a=start]'); chk(pg.evaluate('!__hm.S'), 'T12 另一段對話是新的一局')
        pg.goto(U); pg.wait_for_function('window.__hm && window.__hm.S'); chk(pg.evaluate('__hm.S.lord.name') == '阿測', 'T13 回原對話進度還在')
        chk(pg.locator('.mb').count() >= 25, 'T14 沒圖時地圖用色塊'); pg.screenshot(path='/tmp/aitai.png')
        # 回溯：談話那則之後砍掉 → 帳本退回談話前
        chk('下一步' not in pg.locator('#app').inner_text(), 'T16 教學中不顯示下一步'); pg.click('[data-a=tutskip]'); chk(pg.locator('.tut.next').count() == 1, 'T17 教學後顯示下一步')
        pg.evaluate("__fake.reply('早安。')"); time.sleep(0.2); n = pg.evaluate('__fake.count()'); ap0 = pg.evaluate('__hm.S.ap')
        pg.click('[data-a=tab][data-k=village]'); pg.select_option('#who', 'otto'); pg.click('[data-a=talk]'); time.sleep(0.3); pg.evaluate("__fake.reply('村長翻著帳冊。')"); time.sleep(0.3)
        chk(pg.evaluate('__hm.S.ap') == ap0 - 1, 'T18 談話扣行動點'); pg.evaluate("__fake.userType('我點點頭。')"); time.sleep(0.2); pg.evaluate("__fake.reply('他笑了。')"); time.sleep(0.2)
        pg.evaluate('__fake.rollbackTo(%d)' % (n + 2)); time.sleep(0.2); chk(pg.evaluate('__hm.S.ap') == ap0 - 1, 'T19 只回溯閒聊，帳本不動')
        pg.evaluate('__fake.rollbackTo(%d)' % n); time.sleep(0.3); chk(pg.evaluate('__hm.S.ap') == ap0, 'T20 回溯掉談話，行動點退回')
        pg.click('[data-a=tab][data-k=more]'); pg.click('[data-a=undo]'); chk(pg.evaluate('__hm.S.ap') == ap0 - 1, 'T21 復原上一步可取消退回')
        chk(pg.evaluate('__fake.badge.count') == pg.evaluate('__hm.S.ap'), 'T22 按鈕數字是行動點'); chk(not pg.evaluate('__fake.closed || 0'), 'T23 電腦不自動收起')
        time.sleep(0.6); pg.goto(U + '?chat=chatC&m=1'); pg.wait_for_selector('[data-a=carry]'); pg.click('[data-a=carry]'); pg.wait_for_function('window.__hm && window.__hm.S'); time.sleep(0.3)
        s = pg.evaluate('__fake.sent'); chk(pg.evaluate('__hm.S.lord.name') == '阿測' and s[-1]['text'].startswith('【接續進度】'), 'T24 帶別段對話的進度')
        chk(pg.evaluate('__fake.closed || 0') == 1, 'T25 手機送出後收起面板'); att = s[-1]['att']; chk(att.strip().split('\n')[-1].startswith('【要演出】'), 'T26 帳本最後一段是要演出')
        chk(not reqs, 'T15 不對外連線：' + '|'.join(reqs[:3])); chk(not errs, 'T 無錯誤：' + '|'.join(errs[:3]))
        b.close()
finally:
    p1.terminate()
print(ok, '通過，', bad, '失敗'); sys.exit(1 if bad else 0)
