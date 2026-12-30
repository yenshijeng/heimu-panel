# python test/e2e_save.py —— 想見你版：換對話不混檔、行動後馬上切走不漏存（假平台 test/aitai_fake.js，每段對話一個面板框）
import subprocess, time, sys, os
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if '--nobuild' not in sys.argv: subprocess.check_call([sys.executable, root + '/tools/build_aitai.py'], stdout=subprocess.DEVNULL)
p1 = subprocess.Popen([sys.executable, '-m', 'http.server', '8831', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2); ok = 0; bad = 0
def chk(c, m):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print('✗', m)
HOST = '''<!DOCTYPE html><body><script>
/* 伺服器存檔：在外層頁，面板框被移除也不影響；寫入時間不一，用來抓先後顛倒 */
var DB = {}, LOG = [], run = 0, maxRun = 0, delay = [150, 10], di = 0, hang = 0;
function srvSet(k, v) { if (hang) { hang--; return new Promise(function () {}); } run++; maxRun = Math.max(maxRun, run); LOG.push(k); var d = delay[di++ % delay.length]; return new Promise(function (r) { setTimeout(function () { DB[k] = String(v); run--; r({ ok: true }); }, d); }); }
function srvGet(k) { return new Promise(function (r) { setTimeout(function () { r(k in DB ? DB[k] : null); }, 60); }); }
function go(c) { var o = document.getElementById('f'); if (o) o.remove(); var f = document.createElement('iframe'); f.id = 'f'; f.width = 1100; f.height = 800; f.src = '/aitai/panel.html?chat=' + c; document.body.appendChild(f); }
function sv(c) { var m = JSON.parse(DB['hm:c:' + c] || '{}'); return m.save ? JSON.parse(m.save) : null; }
</script></body>'''
fake = open(root + '/test/aitai_fake.js', encoding='utf8').read()
a = fake.index("storage: { get:"); z = fake.index("keys: function () { return P(Object.keys(st)); } }")
fake = fake[:a] + "storage: { get: function (k) { return parent.srvGet(k); }, set: function (k, v) { return parent.srvSet(k, v); }, remove: function (k) { delete parent.DB[k]; return P({ ok: true }); }, " + fake[z:]
fake = "if (location.pathname.indexOf('panel.html') >= 0) {" + fake + "}"
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        cx = b.new_context(viewport={'width': 1200, 'height': 860}); cx.add_init_script(fake); pg = cx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/host_save.html', lambda r: r.fulfill(content_type='text/html', body=HOST)); pg.goto('http://127.0.0.1:8831/host_save.html')
        W = pg.wait_for_timeout
        def go(c):
            pg.evaluate("c => go(c)", c)
            for i in range(60):
                W(100); f = [f for f in pg.frames if f.url.endswith('chat=' + c) and not f.is_detached()]
                if f: break
            f = f[0]; f.wait_for_function('window.__hm'); W(300); return f
        def end(f):
            f.click('[data-a=tab][data-k=village]'); f.click('[data-a=end]')
            if f.locator('.modal').count(): f.click('[data-a=modal][data-i="0"]')
        def new(c, name, days):
            f = go(c); f.wait_for_selector('[data-a=start]'); f.fill('#nm', name); f.click('[data-a=start]'); W(200); f.evaluate("__fake.reply('【第1天】開局')"); W(200)
            for i in range(days): end(f); W(200); f.evaluate("__fake.reply('劇情')"); W(200)
            W(900)
        day = lambda c: pg.evaluate("c => { var s = sv(c); return s && [s.lord.name, s.day]; }", c)
        raw = lambda c: pg.evaluate("c => DB['hm:c:' + c]", c)
        new('A', '甲', 2); new('B', '乙', 1); chk(day('A') == ['甲', 3] and day('B') == ['乙', 2], 'S1 兩局各自存檔 %s %s' % (day('A'), day('B')))
        a0, b0 = raw('A'), raw('B')
        for i in range(4): f = go('AB'[i % 2]); W(500); chk(f.evaluate('__hm.S.day') == [3, 2][i % 2], 'S2 切換後讀到自己那局')
        go('N'); W(500); chk(raw('A') == a0 and raw('B') == b0, 'S3 來回切換與開新對話後，兩局存檔一字未變')
        # 日結後同一瞬間切走
        f = go('A'); f.click('[data-a=tab][data-k=village]')
        f.evaluate("""() => { document.querySelector('[data-a=end]').click(); var m = document.querySelector('[data-a=modal][data-i="0"]'); if (m) m.click(); Promise.resolve().then(function () { Promise.resolve().then(function () { setTimeout(function () { parent.go('B'); }, 0); }); }); }"""); W(1500)
        chk(day('A') == ['甲', 4], 'S4 日結後馬上切走，存檔是第 4 天：%s' % day('A')); chk(raw('B') == b0, 'S5 乙局不變')
        f = go('A'); chk(f.evaluate('__hm.S.day') == 4, 'S6 切回來是第 4 天')
        # 連續多次變動：一次只寫一筆，最後存到的是最新的
        pg.evaluate('maxRun = 0; LOG = []'); f.evaluate("() => { for (var i = 0; i < 20; i++) { __hm.S.res.wood = 1000 + i; __hm.KS.set('save', JSON.stringify(__hm.S)); } }"); W(20)
        f.evaluate("() => { __hm.S.res.wood = 2222; __hm.KS.set('save', JSON.stringify(__hm.S)); }"); W(900)
        chk(pg.evaluate("sv('A').res.wood") == 2222, 'S7 最後存到的是最新的'); chk(pg.evaluate('maxRun') == 1, 'S8 不會兩筆同時寫：%s' % pg.evaluate('maxRun')); chk(pg.evaluate('LOG.length') <= 3, 'S9 同一瞬間的變動合成一筆：%s' % pg.evaluate('LOG.length'))
        # 平台一直沒回應：不會從此不存
        pg.evaluate('hang = 1'); f.evaluate("() => { __hm.S.res.wood = 3000; __hm.KS.set('save', JSON.stringify(__hm.S)); }"); W(50); f.evaluate("() => { __hm.S.res.wood = 3333; __hm.KS.set('save', JSON.stringify(__hm.S)); }"); W(6000)
        chk(pg.evaluate("sv('A').res.wood") == 3333, 'S10 有一筆沒回應，後面仍會存')
        chk(not errs, 'S11 無錯誤：' + '|'.join(errs[:3])); b.close()
finally: p1.terminate()
print('%d 通過， %d 失敗' % (ok, bad)); sys.exit(1 if bad else 0)
