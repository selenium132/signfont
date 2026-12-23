"""Photos with a grid over them, for reading off corners.  python3 tools/grid.py out.png A024 [B003@.2,.3,.6,.7 to zoom] ..."""
import sys; from PIL import Image, ImageDraw; from pathlib import Path
P = Path(__file__).resolve().parent.parent / 'out/wall/pool'; W, N = 620, 3; ims = []
for a in sys.argv[2:]:
    n, _, z = a.partition('@'); im = Image.open(P / f'{n}.jpg'); x0, y0, x1, y1 = map(float, z.split(',')) if z else (0, 0, 1, 1); w, h = im.size
    im = im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h))); im = im.resize((W, round(im.height * W / im.width)) if im.width > im.height else (round(im.width * W / im.height), W)); d = ImageDraw.Draw(im)
    for k in range(1, 20):
        t = k / 20; c = 'yellow' if k % 2 else 'red'; X, Y = t * im.width, t * im.height; d.line((X, 0, X, im.height), fill=c); d.line((0, Y, im.width, Y), fill=c)
        if k % 2 == 0: d.text((X + 1, 0), f'{x0 + t * (x1 - x0):.3f}'[1:], fill='white', stroke_fill='black', stroke_width=2); d.text((1, Y), f'{y0 + t * (y1 - y0):.3f}'[1:], fill='white', stroke_fill='black', stroke_width=2)
    d.text((im.width // 2, 14), n, fill='cyan', stroke_fill='black', stroke_width=2); ims.append(im)
rows = [ims[i:i + N] for i in range(0, len(ims), N)]; S = Image.new('RGB', (N * W, sum(max(i.height for i in r) for r in rows)), 'white'); y = 0
for r in rows:
    for j, i in enumerate(r): S.paste(i, (j * W, y))
    y += max(i.height for i in r)
S.save(sys.argv[1])
