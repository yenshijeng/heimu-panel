import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
root='/home/claude/heimu'
p1 = subprocess.Popen([sys.executable, '-m', 'http.server', '8823', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
fake = 'window.__assets=1;' + open(root + '/test/aitai_fake.js', encoding='utf8').read()
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); cx = b.new_context(viewport={'width':1280,'height':860}); cx.add_init_script(fake); pg = cx.new_page()
        pg.goto('http://127.0.0.1:8823/aitai/panel.html?chat=q1'); pg.wait_for_selector('[data-a=start]'); pg.click('[data-a=start]'); pg.wait_for_function('window.__hm && window.__hm.S'); time.sleep(0.5)
        pg.evaluate("(function(){var S=__hm.S,C=__hm.C;S.res.wood=999;S.res.stone=999;S.res.food=999;S.res.iron=99;S.tut=0;console.log(JSON.stringify(C.startBuild(S,'house')));C.startBuild(S,'smith2');S.caravan={offer:2,bought:0,met:false};__hm.S.res.food=80;__hm.render();})()"); time.sleep(1)
        print(pg.evaluate("JSON.stringify(__hm.S.q)")); print(pg.evaluate("Array.from(document.querySelectorAll('.mb.work')).map(function(e){return e.outerHTML.slice(0,330)}).join('\\n')"))
        pg.locator('#map').screenshot(path='/home/claude/imgchk/q.png'); pg.click('[data-s="f:wgate"]'); time.sleep(0.4); pg.screenshot(path='/home/claude/imgchk/q2.png'); b.close()
finally: p1.terminate()
