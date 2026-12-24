# 把原圖（透明 PNG、底圖 JPG）裁掉透明邊、縮小、轉 webp，並輸出每張圖的寬度比例給 map.js 用
# 用法：python tools/make_img.py <原圖資料夾> ；輸出到 img/ 與 img_meta.js
import sys, os, glob, json
from PIL import Image
src = sys.argv[1]; out = os.path.join(os.path.dirname(__file__), '..', 'img'); os.makedirs(out, exist_ok=True)
W = 288  # 建築貼圖最長邊對應的基準：原圖 1024 縮成 0.36 倍左右
meta = {}; total = 0
for p in sorted(glob.glob(os.path.join(src, 'b_*.png'))):
    n = os.path.basename(p)[:-4]; im = Image.open(p).convert('RGBA')
    bb = im.getchannel('A').point(lambda v: 255 if v > 16 else 0).getbbox(); im = im.crop(bb)
    k = 0.36; im2 = im.resize((round(im.size[0]*k), round(im.size[1]*k)), Image.LANCZOS)
    f = os.path.join(out, n + '.webp'); im2.save(f, 'WEBP', quality=86, method=6); total += os.path.getsize(f)
    meta[n] = [bb[2]-bb[0], bb[3]-bb[1]]
for p in sorted(glob.glob(os.path.join(src, 'map_base_*.jpg'))):
    n = os.path.basename(p)[:-4]; im = Image.open(p).convert('RGB'); im = im.resize((1600, round(1600*im.size[1]/im.size[0])), Image.LANCZOS)
    f = os.path.join(out, n + '.webp'); im.save(f, 'WEBP', quality=80, method=6); total += os.path.getsize(f)
for p in sorted(glob.glob(os.path.join(src, 'p_*.jpg'))):  # 人物頭像：方形，縮到 192
    n = os.path.basename(p)[:-4]; im = Image.open(p).convert('RGB').resize((192, 192), Image.LANCZOS)
    f = os.path.join(out, n + '.webp'); im.save(f, 'WEBP', quality=84, method=6); total += os.path.getsize(f)
open(os.path.join(out, '..', 'img_meta.json'), 'w').write(json.dumps(meta))
print(len(meta), 'sprites; total', total, 'bytes'); print(json.dumps(meta))
