# 把 aitai/panel.html 切成幾段（給寫卡工具的 upload_panel_part 用）：python tools/split_aitai.py
import hashlib, os
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'aitai')
t = open(os.path.join(root, 'panel.html'), encoding='utf8').read(); N = 27500
os.makedirs(os.path.join(root, 'parts'), exist_ok=True)
for f in os.listdir(os.path.join(root, 'parts')): os.remove(os.path.join(root, 'parts', f))
parts = [t[i:i + N] for i in range(0, len(t), N)]
for i, p in enumerate(parts, 1):
    b = p.encode('utf8'); fn = os.path.join(root, 'parts', 'p%d.txt' % i); open(fn, 'wb').write(b)
    print(i, len(parts), len(b), 'sha256:' + hashlib.sha256(b).hexdigest() + ':' + fn)
print('whole', len(t.encode('utf8')), hashlib.sha256(t.encode('utf8')).hexdigest())
