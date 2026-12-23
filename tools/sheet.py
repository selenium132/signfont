import sys
from PIL import Image
fs, out, cols, w = sys.argv[3:], sys.argv[1], int(sys.argv[2]), 520
ims = [Image.open(f).convert('RGB') for f in fs]; ims = [i.resize((w, int(i.height * w / i.width))) for i in ims]
rows = [ims[i:i+cols] for i in range(0, len(ims), cols)]; H = [max(i.height for i in r) for r in rows]
s = Image.new('RGB', (w * cols, sum(H)), 'white'); y = 0
for r, h in zip(rows, H):
    for k, i in enumerate(r): s.paste(i, (k * w, y))
    y += h
s.save(out)
