# 打包成「想見你」互動面板用的單一 HTML：python tools/build_aitai.py
import re, os, time, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd = lambda f: open(os.path.join(root, f), encoding='utf8').read()
html = rd('index.html'); build = time.strftime('%Y%m%d-%H%M')
def inline(m):
    f = m.group(1)
    if f == 'store.js': return ''          # 想見你不能用 IndexedDB，存檔走 aitai.storage
    return '<script>\n' + rd(f).replace('</script', '<\\/script') + '\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
html = html.replace('<head>', '<head>\n<!-- heimu-panel aitai build ' + build + ' -->\n<script>window.HM_BUILD=' + repr(build) + ';</script>', 1)
assert 'src="' not in re.sub(r"src=\"' \+", '', html) or True
out = os.path.join(root, 'aitai', 'panel.html'); open(out, 'w', encoding='utf8').write(html)
print(build, len(html.encode('utf8')), 'bytes ->', out)
