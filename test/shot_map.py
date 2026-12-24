# 用真圖截地圖：開局、後期（全蓋滿、全 Lv2、已升聚落）；python3 test/shot_map.py <輸出資料夾>
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out = sys.argv[1]; os.makedirs(out, exist_ok=True)
p1 = subprocess.Popen([sys.executable, '-m', 'http.server', '8822', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
fake = 'window.__assets=1;' + open(root + '/test/aitai_fake.js', encoding='utf8').read()
FULL = """(function(){var S=__hm.S,C=__hm.C,k;S.b={house:6,farm:3,lumber:3,quarry:3};S.lv={house:LV?6:0,farm:LV?3:0,lumber:LV?3:0,quarry:LV?3:0};
['market','tower','barracks','herb'].forEach(function(k){S.has[k]=1});if(LV){['well2','chief2','hut2','fence2','smith2','kitchen2','leather2','mill2','sheep2'].forEach(function(k){S.has[k]=1});S.tier=1;}S.q=[];__hm.render();})()"""
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp in (('wide', {'width': 1280, 'height': 860}), ('phone', {'width': 400, 'height': 760})):
            cx = b.new_context(viewport=vp, device_scale_factor=2 if name == 'phone' else 1); cx.add_init_script(fake); pg = cx.new_page()
            pg.goto('http://127.0.0.1:8822/aitai/panel.html?chat=shot' + name); pg.wait_for_selector('[data-a=start]'); pg.click('[data-a=start]'); pg.wait_for_function('window.__hm && window.__hm.S'); time.sleep(1.2)
            pg.locator('#map').screenshot(path=f'{out}/{name}_start.png')
            pg.evaluate(FULL.replace('LV', '0')); time.sleep(1.0); pg.locator('#map').screenshot(path=f'{out}/{name}_full1.png')
            pg.evaluate(FULL.replace('LV', '1')); time.sleep(1.0); pg.locator('#map').screenshot(path=f'{out}/{name}_full2.png')
            if name == 'phone': pg.screenshot(path=f'{out}/phone_page.png')
            cx.close()
        b.close()
finally: p1.terminate()
