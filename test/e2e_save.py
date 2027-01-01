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
var CDB = {}, W = [], ITEMS = {};
function csGet(c, k) { return new Promise(function (r) { setTimeout(function () { var o = CDB[c] || {}; r(k in o ? o[k] : null); }, 60); }); }
function csSet(c, k, v) { if (hang) { hang--; return new Promise(function () {}); } W.push(performance.now()); if (window.failN > 0) { failN--; return Promise.resolve({ ok: false, error: 'rate' }); } run++; maxRun = Math.max(maxRun, run); LOG.push(k); var d = delay[di++ % delay.length]; return new Promise(function (r) { setTimeout(function () { (CDB[c] = CDB[c] || {})[k] = String(v); run--; r({ ok: true }); }, d); }); }
var bn = 0;
function branch(c, n) { /* 平台的「從這裡開新對話」：整包複製，鍵與內容裡的對話 id、訊息 id 換成新的 */
  bn++; var its = JSON.parse(localStorage.getItem('__fake_items_' + c) || '[]'), s = JSON.stringify(CDB[c] || {}), map = {}; map[c] = n;
  its = its.map(function (m, i) { map[m.id] = 'b' + bn + 'm' + (100 + i); return { id: map[m.id], role: m.role, content: m.content }; });
  Object.keys(map).sort(function (x, y) { return y.length - x.length; }).forEach(function (o) { s = s.split(o).join(map[o]); });
  CDB[n] = JSON.parse(s); localStorage.setItem('__fake_items_' + n, JSON.stringify(its)); }
function srvGet(k) { return new Promise(function (r) { setTimeout(function () { r(k in DB ? DB[k] : null); }, 60); }); }
function go(c) { var o = document.getElementById('f'); if (o) o.remove(); var f = document.createElement('iframe'); f.id = 'f'; f.width = 1100; f.height = 800; f.src = '/aitai/panel.html?chat=' + c; document.body.appendChild(f); }
function sv(c) { var m = JSON.parse((CDB[c] || {})['hm:c:' + c] || '{}'); return m.save ? JSON.parse(m.save) : null; }
</script></body>'''
fake = open(root + '/test/aitai_fake.js', encoding='utf8').read()
a = fake.index("    /* chatStorage"); z = fake.index("keys: function () { return P(Object.keys(st)); } }")
fake = fake[:a] + "chatStorage: { get: function (k) { return parent.csGet(chat, k); }, set: function (k, v) { return parent.csSet(chat, k, v); }, remove: function (k) { delete (parent.CDB[chat] || {})[k]; return P({ ok: true }); }, keys: function () { return P(Object.keys(parent.CDB[chat] || {})); } }, storage: { get: function (k) { return parent.srvGet(k); }, set: function (k, v) { return parent.srvSet(k, v); }, remove: function (k) { delete parent.DB[k]; return P({ ok: true }); }, " + fake[z:]
fake = fake.replace("items.length * 2 + 100", "items.length * 2 + 100 + Math.floor(Math.random() * 9e6) * 1000"); fake = "if (location.pathname.indexOf('panel.html') >= 0) {" + fake + "}"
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
        raw = lambda c: pg.evaluate("c => (CDB[c] || {})['hm:c:' + c]", c)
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
        chk(pg.evaluate("sv('A').res.wood") == 2222, 'S7 最後存到的是最新的'); chk(pg.evaluate('maxRun') == 1, 'S8 不會兩筆同時寫：%s' % pg.evaluate('maxRun')); chk(pg.evaluate("LOG.filter(k => k !== 'hm:idx').length") <= 3, 'S9 同一瞬間的變動合成一筆：%s' % pg.evaluate('LOG.length'))
        # 平台一直沒回應：不會從此不存
        pg.evaluate('hang = 1'); f.evaluate("() => { __hm.S.res.wood = 3000; __hm.KS.set('save', JSON.stringify(__hm.S)); }"); W(50); f.evaluate("() => { __hm.S.res.wood = 3333; __hm.KS.set('save', JSON.stringify(__hm.S)); }"); W(9500)
        chk(pg.evaluate("sv('A').res.wood") == 3333, 'S10 有一筆沒回應，後面仍會存')
        # ---- 共用空間只放清單；平台上限每分鐘 120 次 ----
        W(1000); chk(pg.evaluate("Object.keys(DB).join()") == 'hm:idx', 'C1 共用空間沒有進度檔：' + pg.evaluate("Object.keys(DB).join()"))
        pg.evaluate('W.length = 0'); f.evaluate("() => { window.__t = setInterval(function () { __hm.S.res.wood++; __hm.KS.set('save', JSON.stringify(__hm.S)); }, 60); }"); W(10000); f.evaluate('() => clearInterval(window.__t)'); W(1200); n = pg.evaluate('W.length'); chk(5 <= n <= 18, 'C2 連點 10 秒只寫 %s 次（上限換算 20）' % n)
        chk(pg.evaluate("sv('A').res.wood") == f.evaluate('__hm.S.res.wood'), 'C3 連點後最後的數字有存到')
        pg.evaluate('failN = 2'); f.evaluate("() => { __hm.S.res.wood = 4444; __hm.KS.set('save', JSON.stringify(__hm.S)); }"); W(5000); mid = '存檔寫入失敗' in f.locator('#app').inner_text(); W(4500)
        chk(mid and pg.evaluate("sv('A').res.wood") == 4444 and '存檔寫入失敗' not in f.locator('#app').inner_text(), 'C4 被拒絕會告訴玩家並自動重試，成功後提示消失')
        # ---- 開新對話：進度相同、互不影響、各自能退回 ----
        f = go('A'); end(f); W(300); f.evaluate("__fake.reply('新的一天')"); W(1500); da = f.evaluate('__hm.S.day'); a1 = raw('A')
        pg.evaluate("branch('A', 'A2')"); f = go('A2'); W(600); chk(f.evaluate('__hm.S.day') == da and f.evaluate('__hm.S.res.wood') == pg.evaluate("sv('A').res.wood"), 'C5 開新對話，進度相同')
        cnt = f.evaluate('__fake.count()'); w0 = f.evaluate('__hm.S.res.wood'); end(f); W(300); f.evaluate("__fake.reply('分支的一天')"); W(1500)
        chk(f.evaluate('__hm.S.day') == da + 1 and raw('A') == a1, 'C6 新的那段再玩一天，原本那段一字未變')
        f.evaluate("n => __fake.rollbackTo(n)", cnt); W(1200); chk(f.evaluate('__hm.S.day') == da and f.evaluate('__hm.S.res.wood') == w0, 'C7 新的那段退回一輪，數值退回')
        f.evaluate("n => __fake.rollbackTo(n)", cnt - 2); W(1200); chk(f.evaluate('__hm.S.day') == da - 1, 'C8 再退到開新對話之前的那一輪，快照仍對得上：第 %s 天' % f.evaluate('__hm.S.day')); chk(raw('A') == a1, 'C9 原本那段仍未變')
        f = go('A'); chk(f.evaluate('__hm.S.day') == da, 'C10 回到原本那段')
        # ---- 3.0.1 的舊進度：抄過來、數字不變、舊的留著、只抄一次；舊清單換成新清單 ----
        pg.evaluate('''() => { var v = CDB.A['hm:c:A']; var mk = function (c, d) { var m = JSON.parse(v), s = JSON.parse(m.save); s.day = d; s.convId = c; s.lord.name = '舊' + c; m.save = JSON.stringify(s); return JSON.stringify(m); }; CDB = {}; DB = {}; var l = []; for (var i = 1; i <= 10; i++) { DB['hm:c:O' + i] = mk('O' + i, 10 + i); if (i > 2) l.push('O' + i); } DB['hm:idx'] = JSON.stringify(l); window.OLD = JSON.stringify(DB, function (k, x) { return k === 'hm:idx' ? undefined : x; }); }''')
        f = go('O5'); W(1200); chk(f.evaluate('__hm.S.day') == 15 and raw('O5') is not None and pg.evaluate("CDB.O5.moved") == '1', 'M1 舊進度抄過來'); chk(pg.evaluate("sv('O5').res.wood === JSON.parse(JSON.parse(DB['hm:c:O5']).save).res.wood"), 'M2 數字不變')
        f = go('N2'); W(900); chk(f.locator('[data-a=carry]').count() == 5 and f.evaluate('__hm.KS.others.length') == 8 and f.evaluate('__hm.KS.others[0].day') == 20, 'M3 舊對話仍列在「帶著別段對話的進度繼續」')
        f.click('[data-a=carry] >> nth=0'); W(1200); chk(f.evaluate('[__hm.S.day, __hm.S.lord.name, __hm.S.convId].join()') == '20,舊O10,N2' and f.evaluate('__hm.S.res.wood') == pg.evaluate("JSON.parse(JSON.parse(DB['hm:c:O10']).save).res.wood"), 'M4 接續進度，數字帶過來')
        f = go('O1'); W(900); chk(f.evaluate('__hm.S.day') == 11, 'M5 不在清單裡的最舊對話，進度也沒丟')
        chk(pg.evaluate("JSON.stringify(DB, function (k, x) { return k === 'hm:idx' ? undefined : x; }) === OLD"), 'M6 舊的進度檔全都留著、一字未動')
        f = go('O5'); f.click('[data-a=tab][data-k=more]'); f.click('[data-a=newgame]'); f.click('[data-a=modal][data-i="0"]'); W(1200); f = go('O5'); W(600); chk(f.evaluate('!__hm.S'), 'M7 重新開始後不會又把舊進度抄回來')
        chk(len(pg.evaluate("JSON.parse(DB['hm:idx'])")) <= 8 and len(pg.evaluate("DB['hm:idx']")) < 4000, 'M8 清單最多 8 段、很小')
        chk(not errs, 'S11 無錯誤：' + '|'.join(errs[:3])); b.close()
finally: p1.terminate()
print('%d 通過， %d 失敗' % (ok, bad)); sys.exit(1 if bad else 0)
