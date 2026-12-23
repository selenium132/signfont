"""Draws the twelve sample signs. No typeface, stock photo or image model is involved: every letter
is a path written below, and walls, dirt, light and lens are noise and arithmetic.

    python3 tools/make_signs.py [name ...]      -> samples/<name>.jpg and samples/truth.json
"""
import json, re, sys, zlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

OUT = Path(__file__).resolve().parent.parent / 'samples'

# --------------------------------------------------------------------------------------- paths
def path(d):
    """M, L, C, Q, Z (absolute) -> list of (points, closed)."""
    out, pts, cur = [], [], (0, 0)
    for op, args in re.findall(r'([MLCQZ])([^MLCQZ]*)', d):
        v = [float(x) for x in re.findall(r'-?[\d.]+', args)]
        if op == 'M':
            if pts: out.append((pts, False))
            pts = [(v[0], v[1])]; v = v[2:]; op = 'L'
        if op == 'L': pts += list(zip(v[::2], v[1::2]))
        if op == 'C':
            for i in range(0, len(v), 6):
                p0 = pts[-1]; a, b, c, d2, e, f = v[i:i + 6]
                for t in np.linspace(0, 1, 25)[1:]:
                    s = 1 - t
                    pts.append((s**3*p0[0]+3*s*s*t*a+3*s*t*t*c+t**3*e, s**3*p0[1]+3*s*s*t*b+3*s*t*t*d2+t**3*f))
        if op == 'Q':
            for i in range(0, len(v), 4):
                p0 = pts[-1]; a, b, c, d2 = v[i:i + 4]
                for t in np.linspace(0, 1, 19)[1:]:
                    s = 1 - t
                    pts.append((s*s*p0[0]+2*s*t*a+t*t*c, s*s*p0[1]+2*s*t*b+t*t*d2))
        if op == 'Z': out.append((pts, True)); pts = []
    if pts: out.append((pts, False))
    return out

class Letters:
    """Each glyph: (width, drawing) on a 100-high body, y down, baseline at 100."""
    def __init__(self, glyphs, mode='fill', pen=None, gap=14):
        self.g, self.mode, self.pen, self.gap = glyphs, mode, pen, gap
    def mask(self, text, H, rng=None, wobble=0):
        S = 3; k = H * S / 100
        tot = sum((self.g[c][0] if c != ' ' else 34) + self.gap for c in text) - self.gap
        W = int((tot + 60) * k); im = Image.new('L', (W, int(190 * k)), 0); x = 30.0; boxes = []
        for c in text:
            if c == ' ': x += 34 + self.gap; continue
            w, d = self.g[c]
            layer = Image.new('L', im.size, 0); dr = ImageDraw.Draw(layer)
            dy = rng.uniform(-wobble, wobble) if wobble else 0
            for sub in (d if isinstance(d, list) else [d]):
                ink = 255
                if sub[0] == '-': ink, sub = 0, sub[1:]
                pen = self.pen
                if sub[0] == '@': n, sub = sub[1:].split('|', 1); pen = float(n)
                for pts, closed in path(sub):
                    q = [((x + a) * k, (40 + dy + b) * k) for a, b in pts]
                    if closed: dr.polygon(q, fill=ink)
                    else: self.stroke(dr, q, pen, k, ink)
            box = layer.getbbox(); boxes.append([c, box[0] / S, box[1] / S, box[2] / S, box[3] / S])
            im = Image.fromarray(np.maximum(np.asarray(im), np.asarray(layer)))
            x += w + self.gap
        im = im.resize((W // S, im.size[1] // S), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32) / 255
        ys, xs = np.where(a > .3); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        return a[y0:y1, x0:x1], [[c, l - x0, t - y0, r - x0, b - y0] for c, l, t, r, b in boxes]
    @staticmethod
    def stroke(dr, q, pen, k, ink):
        n = len(q); D = np.r_[0, np.cumsum([np.hypot(q[i+1][0]-q[i][0], q[i+1][1]-q[i][1]) for i in range(n-1)])]
        L = D[-1] or 1; m = max(2, int(L / 1.6)); X = np.interp(np.linspace(0, L, m), D, [p[0] for p in q]); Y = np.interp(np.linspace(0, L, m), D, [p[1] for p in q])
        for i in range(m):
            t = i / (m - 1)
            if callable(pen):
                j = min(m - 2, i); ang = np.arctan2(Y[j+1]-Y[j], X[j+1]-X[j])
                poly = pen(t, ang)
                if isinstance(poly, (int, float)): r = poly * k / 2; dr.ellipse((X[i]-r, Y[i]-r, X[i]+r, Y[i]+r), fill=ink)
                else: dr.polygon([(X[i] + a * k, Y[i] + b * k) for a, b in poly], fill=ink)
            else: r = pen * k / 2; dr.ellipse((X[i]-r, Y[i]-r, X[i]+r, Y[i]+r), fill=ink)

# 1. fat rounded gothic -------------------------------------------------------------------------
FAT = Letters({
 'B': (72, ['M0 0L40 0C60 0 68 10 68 25C68 37 62 45 52 48C65 51 72 60 72 73C72 91 61 100 42 100L0 100Z', '-M27 20L38 20C43 20 45 24 45 29C45 35 42 38 37 38L27 38Z', '-M27 58L39 58C45 58 48 62 48 69C48 76 45 80 39 80L27 80Z']),
 'R': (74, ['M0 0L42 0C62 0 72 12 72 31C72 45 66 54 56 58L76 100L46 100L31 62L27 62L27 100L0 100Z', '-M27 21L38 21C43 21 46 25 46 31C46 37 43 41 38 41L27 41Z']),
 'E': (60, 'M0 0L59 0L59 23L27 23L27 38L54 38L54 60L27 60L27 77L60 77L60 100L0 100Z'),
 'A': (84, ['M28 0L57 0L85 100L56 100L52 82L32 82L28 100L0 100Z', '-M42 32L48 62L36 62Z']),
 'D': (74, ['M0 0L36 0C62 0 75 18 75 50C75 82 62 100 36 100L0 100Z', '-M27 23L35 23C45 23 48 32 48 50C48 68 45 77 35 77L27 77Z']),
}, gap=8)
# 2. hairline, wide round letters with a low waist ------------------------------------------------
THIN = Letters({
 'R': (54, 'M3 97L3 3L26 3C44 3 52 13 52 29C52 45 43 56 26 56L3 56M27 56L53 97'),
 'A': (72, 'M3 97L36 3L69 97M14 67L58 67'),
 'D': (72, 'M3 3L3 97L22 97C50 97 69 79 69 50C69 21 50 3 22 3L3 3'),
 'I': (6, 'M3 3L3 97'),
 'O': (92, 'M46 3C20 3 3 23 3 50C3 77 20 97 46 97C72 97 89 77 89 50C89 23 72 3 46 3'),
}, pen=6.4, gap=24)
# 3. squared-off heavy block, leaned later --------------------------------------------------------
BLOCK = Letters({
 'G': (60, 'M14 0L46 0L60 14L60 33L39 33L39 20L21 20L21 80L39 80L39 63L31 63L31 45L60 45L60 86L46 100L14 100L0 86L0 14Z'),
 'A': (60, ['M14 0L46 0L60 14L60 100L39 100L39 72L21 72L21 100L0 100L0 14Z', '-M21 20L39 20L39 53L21 53Z']),
 'R': (60, ['M0 0L46 0L60 14L60 46L50 56L60 66L60 100L39 100L39 66L21 66L21 100L0 100Z', '-M21 20L39 20L39 47L21 47Z']),
 'E': (52, 'M0 0L52 0L52 20L21 20L21 40L46 40L46 59L21 59L21 80L52 80L52 100L0 100Z'),
}, gap=10)
# 4. sign-painter's one-stroke: flat brush, soft corners -------------------------------------------
def flat(w, h, a=0.0):
    c, s = np.cos(a), np.sin(a)
    return lambda t, ang: [(x*c - y*s, x*s + y*c) for x, y in ((-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2))]
PAINT = Letters({
 'F': (52, 'M8 8L8 92M8 8L48 7M8 49L42 48'),
 'I': (16, 'M8 8L8 92'),
 'S': (56, 'M49 21C46 11 38 7 28 7C15 7 8 15 8 26C8 40 18 45 29 50C41 55 49 61 49 73C49 86 40 93 28 93C16 93 9 87 7 76'),
 'H': (62, 'M8 8L8 92M54 8L54 92M8 50L54 49'),
}, pen=flat(17, 13, -.12), gap=13)
# 5. neon tube: single line with real tube breaks ---------------------------------------------------
NEON = Letters({
 'H': (56, 'M4 4L4 96M52 4L52 96M4 50L52 50'),
 'O': (66, 'M33 4C14 4 4 20 4 50C4 80 14 96 33 96C52 96 62 80 62 50C62 20 52 4 33 4'),
 'T': (54, 'M3 4L51 4M27 4L27 96'),
 'E': (48, 'M46 4L4 4L4 96L46 96M4 50L38 50'),
 'L': (46, 'M4 4L4 96L44 96'),
}, pen=8, gap=20)
# 6. condensed grotesque -----------------------------------------------------------------------------
COND = Letters({
 'R': (43, ['M0 0L24 0C38 0 44 8 44 24L44 30C44 42 40 49 33 52L46 100L30 100L19 56L15 56L15 100L0 100Z', '-M15 13L22 13C27 13 29 16 29 23L29 32C29 39 27 43 22 43L15 43Z']),
 'O': (45, ['M22.5 -1C38 -1 45 8 45 26L45 74C45 92 38 101 22.5 101C7 101 0 92 0 74L0 26C0 8 7 -1 22.5 -1Z', '-M22.5 12C17 12 15 16 15 24L15 76C15 84 17 88 22.5 88C28 88 30 84 30 76L30 24C30 16 28 12 22.5 12Z']),
 'M': (60, 'M0 0L20 0L30 58L40 0L60 0L60 100L46 100L46 36L35 100L25 100L14 36L14 100L0 100Z'),
 'S': (42, 'M42 30L27 30L27 23C27 15 25 12 21 12C17 12 15 15 15 21C15 29 18 33 27 40C38 49 43 56 43 72C43 91 36 101 21 101C7 101 0 92 0 74L0 66L15 66L15 76C15 84 17 88 21.500 88C26 88 28 84 28 75C28 66 25 61 15 53C4 44 0 37 0 23C0 7 7 -1 21 -1C35 -1 42 7 42 23Z'),
}, gap=10)
# 7. chalk hand, all lower case ------------------------------------------------------------------------
def chalk(t, a): return 8.2 + 1.6*np.sin(9*t + a*2) - 2.5*(t > .93)
CHALK = Letters({
 'h': (44, 'M6 -2C5 30 5 65 7 98M7 66C12 47 34 42 37 60C39 72 37 86 40 99'),
 'o': (46, 'M27 46C10 43 2 60 4 77C6 95 22 101 34 95C47 88 46 62 37 52C33 47 27 45 21 48'),
 't': (36, 'M17 12C15 40 15 65 17 82C19 96 28 99 36 93M1 42C12 40 24 39 35 39'),
 's': (36, 'M33 52C26 42 7 44 7 57C7 71 34 68 34 84C34 99 11 101 3 90'),
 'u': (44, 'M5 46C3 66 4 82 9 91C16 101 33 97 37 76M38 45C36 65 37 85 42 98'),
 'p': (46, 'M6 46C8 75 7 105 5 133M7 62C12 46 33 40 40 56C47 75 38 95 23 97C16 98 10 94 7 87'),
}, pen=chalk, gap=11)
# 8. slab serif ------------------------------------------------------------------------------------------
SLAB = Letters({
 'M': (96, 'M0 0L30 0L48 55L66 0L96 0L96 15L88 15L88 85L96 85L96 100L60 100L60 85L68 85L68 38L53 85L43 85L28 38L28 85L36 85L36 100L0 100L0 85L9 85L9 15L0 15Z'),
 'O': (80, ['M40 -1C66 -1 80 18 80 50C80 82 66 101 40 101C14 101 0 82 0 50C0 18 14 -1 40 -1Z', '-M40 14C27 14 21 26 21 50C21 74 27 86 40 86C53 86 59 74 59 50C59 26 53 14 40 14Z']),
 'T': (74, 'M0 0L74 0L74 32L60 32L57 15L47 15L47 85L58 85L58 100L16 100L16 85L27 85L27 15L17 15L14 32L0 32Z'),
 'R': (84, ['M0 0L46 0C67 0 76 10 76 28C76 42 70 51 58 55L72 85L84 85L84 100L58 100L38 58L30 58L30 85L40 85L40 100L0 100L0 85L10 85L10 15L0 15Z', '-M30 15L43 15C51 15 55 19 55 29C55 39 51 44 43 44L30 44Z']),
}, gap=10)
# 9. enamel numerals, strong contrast ----------------------------------------------------------------------
NUM = Letters({
 '1': (34, 'M0 16C10 14 15 8 17 0L29 0L29 100L10 100L10 24L0 24Z'),
 '9': (62, ['M30 -1C51 -1 62 14 62 44C62 80 48 101 22 101C14 101 7 99 3 95L7 82C11 85 16 87 22 87C34 87 41 78 43 62C39 66 33 68 27 68C10 68 0 56 0 35C0 13 11 -1 30 -1Z', '-M31 12C23 12 19 20 19 34C19 47 23 55 31 55C39 55 43 47 43 34C43 20 39 12 31 12Z']),
 '2': (60, 'M3 30C4 11 14 -1 32 -1C49 -1 59 10 59 27C59 44 46 56 27 82L60 82L60 100L0 100L0 86C24 55 40 43 40 27C40 18 37 13 31 13C25 13 21 19 21 30Z'),
 '7': (56, 'M0 0L56 0L56 14C41 40 33 66 32 100L12 100C14 68 24 42 40 18L14 18L13 30L0 30Z'),
}, gap=12)
# 10. stencil ------------------------------------------------------------------------------------------------
STEN = Letters({
 'D': (62, ['M0 0L28 0L28 100L0 100Z', '-M20 -5L34 -5L34 105L20 105Z', 'M27 0L34 0C54 0 62 16 62 50C62 84 54 100 34 100L27 100L27 81L33 81C40 81 42 73 42 50C42 27 40 19 33 19L27 19Z']),
 'O': (62, ['M27 0L27 20C22 22 20 31 20 50C20 69 22 78 27 80L27 100C8 98 0 82 0 50C0 18 8 2 27 0Z', 'M35 0L35 20C40 22 42 31 42 50C42 69 40 78 35 80L35 100C54 98 62 82 62 50C62 18 54 2 35 0Z']),
 'C': (58, ['M27 0L27 20C22 22 20 31 20 50C20 69 22 78 27 80L27 100C8 98 0 82 0 50C0 18 8 2 27 0Z', 'M35 0C50 2 57 13 58 34L38 34C38 26 38 22 35 20Z', 'M35 100C50 98 57 87 58 66L38 66C38 74 38 78 35 80Z']),
 'K': (62, ['M0 0L20 0L20 100L0 100Z', 'M40 0L62 0L45 46L62 100L41 100L27 54L27 42Z']),
 '6': (60, ['M27 0L27 20C22 22 20 31 20 50C20 69 22 78 27 80L27 100C8 98 0 82 0 50C0 18 8 2 27 0Z', 'M35 0C49 2 56 10 58 26L39 28C38 23 37 21 35 20Z', 'M31 40C50 36 60 48 60 68C60 88 52 98 35 100L35 81C39 79 40 75 40 69C40 60 38 55 31 56Z']),
 '3': (58, ['M25 0L25 19C21 20 20 24 20 31L1 30C2 11 9 2 25 0Z', 'M33 0C50 2 57 12 57 27C57 38 53 45 45 49C54 53 59 61 59 73C59 89 51 98 33 100L33 82C38 80 40 77 40 71C40 62 36 58 24 58L24 41C35 41 38 37 38 29C38 23 37 20 33 18Z', 'M25 100C9 98 1 89 0 69L20 68C20 77 21 80 25 82Z']),
}, gap=11)
# 11. shopfront kana with matching capitals --------------------------------------------------------------------
KANA = Letters({
 'コ': (84, 'M6 14L78 14L78 88M4 86L80 86'),
 'ー': (86, 'M5 50L82 50'),
 'ヒ': (80, 'M12 6L12 74C12 90 20 93 40 93C58 93 68 92 76 90M70 24C56 36 36 44 12 48'),
}, pen=flat(17, 15), gap=16)
KLAT = Letters({
 'C': (68, 'M62 26C56 14 47 8 36 8C19 8 8 25 8 50C8 75 19 92 36 92C47 92 56 86 62 74'),
 'O': (76, 'M38 8C20 8 8 24 8 50C8 76 20 92 38 92C56 92 68 76 68 50C68 24 56 8 38 8'),
 'F': (52, 'M8 0L8 100M8 8L52 8M8 50L46 50'),
 'E': (54, 'M8 0L8 100M8 8L54 8M8 50L47 50M8 92L54 92'),
}, pen=flat(16, 15), gap=20)
# 12. loose brush script; some letters touch --------------------------------------------------------------------
def brush(t, ang): return 9 + 6.5*abs(np.sin(ang - .5)) * (1 - .35*t) - 4*max(0, t - .88)/.12*.9
BRUSH = Letters({
 'p': (48, 'M12 42C11 75 9 105 4 136M11 58C18 42 40 40 44 58C48 78 34 97 20 97C14 97 11 93 10 88'),
 'e': (44, 'M6 74C22 74 40 66 38 52C36 40 17 42 9 58C1 76 7 97 23 98C33 98 41 92 46 84'),
 'a': (48, 'M38 52C30 38 10 46 5 66C1 84 9 99 20 97C31 94 38 74 40 48C38 70 38 90 50 95'),
 'c': (40, 'M38 55C32 40 14 46 7 62C1 78 5 97 20 98C30 98 37 93 43 86'),
 'h': (48, 'M20 -6C14 25 9 65 6 98M8 78C16 56 32 44 37 54C42 66 32 88 38 96C41 99 47 96 51 92'),
 's': (38, 'M34 48C24 44 14 48 14 57C14 68 33 72 30 86C28 99 9 101 1 93'),
}, pen=brush, gap=4)

# --------------------------------------------------------------------------------------- materials
def fbm(shape, rng, base=8, octs=5, gain=.55, stretch=(1, 1)):
    h, w = shape; a = np.zeros(shape, np.float32); amp = 1.; tot = 0
    for o in range(octs):
        gh, gw = max(2, int(base * stretch[0] * 2**o * h / max(h, w))) + 2, max(2, int(base * stretch[1] * 2**o * w / max(h, w))) + 2
        g = Image.fromarray(rng.standard_normal((gh, gw)).astype(np.float32)).resize((w, h), Image.BICUBIC)
        a += amp * np.asarray(g); tot += amp * amp; amp *= gain
    return a / np.sqrt(tot)
col = lambda s: np.array([int(s[i:i+2], 16) for i in (0, 2, 4)], np.float32) / 255
lin = lambda c: np.power(np.clip(c, 0, 1), 2.2)
def tint(base, n, amt): return base * (1 + amt * n[..., None])
def lit(height, sun=(-.6, -.75), k=1.0):
    gy, gx = np.gradient(height); return np.clip(1 + k * (gx * sun[0] * -1 + gy * sun[1] * -1) * -1, .3, 1.9)

def brick(h, w, rng, c='8d4a36', mortar='b5aa9a', bh=44, bw=128):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); n = fbm((h, w), rng, 30, 3)
    y2, x2 = y + n * 1.6, x + np.roll(n, 99, 1) * 1.6; r = np.floor(y2 / bh).astype(int); x3 = x2 + (r % 2) * bw / 2; q = np.floor(x3 / bw).astype(int)
    d = np.minimum(np.minimum(y2 % bh, bh - y2 % bh), np.minimum(x3 % bw, bw - x3 % bw)); face = np.clip((d - 3.2) / 2.5, 0, 1)
    tone = rng.standard_normal((r.max() + 2, q.max() + 3))[r, q + 1]; hue = rng.standard_normal((r.max() + 2, q.max() + 3))[r, q + 1]
    f = fbm((h, w), rng, 60, 5, .75); a = lin(col(c)) * (1 + .2 * tone[..., None] + .16 * f[..., None]); a[..., 0] *= 1 + .07 * hue
    a = a * face[..., None] + lin(col(mortar)) * (1 + .12 * f[..., None]) * (1 - face[..., None]); return a, face * 3.0 + f * .55
def plaster(h, w, rng, c='cfc6b4'):
    f, g = fbm((h, w), rng, 5, 6, .6), fbm((h, w), rng, 90, 4, .8); st = fbm((h, w), rng, 26, 3, .6, (.08, 1))
    a = lin(col(c)) * (1 + .07 * f + .05 * g - .10 * np.clip(st - .4, 0, 3) * np.linspace(1, .1, h)[:, None])[..., None]; crack = np.abs(fbm((h, w), rng, 4, 5, .6)); a *= (1 - .45 * np.exp(-(crack / .008) ** 2))[..., None]; return a, g * .7 + f
def planks(h, w, rng, c='6a5442', n=9, vert=False):
    if vert: a, b = planks(w, h, rng, c, n); return a.transpose(1, 0, 2), b.T
    y = np.arange(h); p = h / n; r = (y / p).astype(int); d = np.minimum(y % p, p - y % p); g = fbm((h, w), rng, 5, 6, .72, (14, 1)); tone = rng.standard_normal(n + 2)[r]
    a = lin(col(c)) * (1 + .2 * g + .13 * tone[:, None])[..., None]; a *= np.clip(.18 + d / 5, 0, 1)[:, None, None]; return a, g * .9 + np.clip(d / 4, 0, 1)[:, None] * 2
def tiles(h, w, rng, c='dfe3df', s=74):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = np.minimum(np.minimum(y % s, s - y % s), np.minimum(x % s, s - x % s)); face = np.clip((d - 1.5) / 3, 0, 1)
    r, q = (y // s).astype(int), (x // s).astype(int); t = rng.standard_normal((r.max() + 1, q.max() + 1))[r, q]; f = fbm((h, w), rng, 6, 5)
    a = lin(col(c)) * (1 + .055 * t + .03 * f)[..., None]; a = a * face[..., None] + lin(col('8b8d86')) * (1 - face[..., None]); return a, face * 2.2 + t * (x % s) * .006 + f * .2
def corrugated(h, w, rng, c='9aa5a5', p=46):
    x = np.arange(w); s = np.sin(2 * np.pi * x / p); f = fbm((h, w), rng, 5, 6, .6); st = fbm((h, w), rng, 30, 4, .6, (.06, 1)); a = np.broadcast_to(lin(col(c)), (h, w, 3)) * (1 + .1 * f)[..., None]
    ru = np.clip(st - .5 + np.linspace(-.3, .5, h)[:, None], 0, 1)[..., None]; a = a * (1 - ru * .7) + lin(col('7a4326')) * ru * .7; return a * (1 + .33 * s)[None, :, None], f * .5
def concrete(h, w, rng, c='8e8f8b'):
    a, b = plaster(h, w, rng, c); g = fbm((h, w), rng, 120, 3, .9); a *= (1 + .08 * g)[..., None]; return a, b + g * .5
WALLS = dict(brick=brick, plaster=plaster, planks=planks, tiles=tiles, corrugated=corrugated, concrete=concrete)

def leaves(h, w, rng, density=.5, size=60, blur=9):
    im = Image.new('L', (w // 2, h // 2), 0); d = ImageDraw.Draw(im)
    for _ in range(int(density * w * h / size**2 * 1.3)):
        x, y = rng.uniform(-50, w/2+50), rng.uniform(-50, h/2+50)
        if fbm_pt(x / w * 2, y / h * 2, rng) < rng.uniform(0, 1): continue
        a, l = rng.uniform(0, 6.3), size / 2 * rng.uniform(.5, 1.1); c, s = np.cos(a), np.sin(a)
        d.polygon([(x + c*u*l - s*v*l*.42, y + s*u*l + c*v*l*.42) for u, v in ((-1, 0), (-.3, 1), (.5, .7), (1, 0), (.5, -.7), (-.3, -1))], fill=255)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(blur / 2)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
def fbm_pt(x, y, rng): return .5 + .5 * np.sin(5.1*x + 2.3) * np.cos(3.7*y + 1.1*x)

# --------------------------------------------------------------------------------------- one photo
def solve(src, dst):
    A, b = [], []
    for (x, y), (u, v) in zip(src, dst):
        A += [[x, y, 1, 0, 0, 0, -u*x, -u*y], [0, 0, 0, x, y, 1, -v*x, -v*y]]; b += [u, v]
    return np.r_[np.linalg.solve(np.array(A, float), np.array(b, float)), 1].reshape(3, 3)

def shoot(name, *, text, wall, board, ink, rows, size=(1200, 900), at=(.5, .46), bw=.72, bh=None, view=(0, 0, 0), lean=0, seed=None,
          sun=.95, frame=None, shadow=None, dirt=.3, wear=.2, neon=None, wall_args=None, extras=None, light=(1.0, .98, .93), sky=(.93, .97, 1.05), pad=.24, band=None, direct=False):
    rng = np.random.default_rng(seed or zlib.crc32(name.encode())); PW, PH = int(size[0] * 1.55), int(size[1] * 1.55)
    alb, hgt = WALLS[wall](PH, PW, rng, **(wall_args or {}))
    # lettering, one row at a time
    BW = int(PW * bw); lines = []
    for L, t, share in rows:
        m, bx = L.mask(t, 100, rng, wobble=2.2 if L in (CHALK, BRUSH) else 0); k = BW * share / m.shape[1]
        L2 = L.mask(t, 100 * k, np.random.default_rng(1), wobble=2.2 if L in (CHALK, BRUSH) else 0); lines.append(L2)
    gaps = int(.16 * BW * .3); H = sum(m.shape[0] for m, _ in lines) + gaps * (len(lines) - 1); BH = int(bh * PH) if bh else int(H + 2 * pad * min(H, BW * .5)); y = (BH - H) // 2
    M = np.zeros((BH, BW), np.float32); boxes = []
    for m, bx in lines:
        x = (BW - m.shape[1]) // 2; M[y:y+m.shape[0], x:x+m.shape[1]] = np.maximum(M[y:y+m.shape[0], x:x+m.shape[1]], m[:BH-y]); boxes += [[c, a+x, b+y, d+x, e+y] for c, a, b, d, e in bx]; y += m.shape[0] + gaps
    if lean:
        off = np.arange(BH)[::-1] * lean; off -= off.mean(); M = np.stack([np.interp(np.arange(BW) - o, np.arange(BW), r, 0, 0) for o, r in zip(off, M)])
        boxes = [[c, a + lean*(BH - e) - lean*BH/2, b, d + lean*(BH - b) - lean*BH/2, e] for c, a, b, d, e in boxes]
    f, fine = fbm((BH, BW), rng, 5, 6, .62), fbm((BH, BW), rng, 110, 4, .85); drip = fbm((BH, BW), rng, 40, 4, .6, (.07, 1))
    B = lin(col(board)) * (1 + .05 * f + .03 * fine)[..., None] if not direct else None
    X, Y = int(PW * at[0] - BW / 2), int(PH * at[1] - BH / 2)
    if direct: B = alb[Y:Y+BH, X:X+BW].copy()
    if band: # painted border line
        t = max(4, BW // 130); g = t * 3; rim = np.zeros((BH, BW), bool); rim[g:BH-g, g:BW-g] = True; rim[g+t:BH-g-t, g+t:BW-g-t] = False; B[rim] = lin(col(band)) * .97
    chips = np.clip((fbm((BH, BW), rng, 24, 5, .7) - (2.3 - 1.7 * wear)) * 5, 0, 1); bru = fbm((BH, BW), rng, 14, 5, .7, (1, 6)); a = np.clip(M * 1.04, 0, 1) * (1 - chips * min(1, wear * 3))
    paint = lin(col(ink)) * (1 + .06 * bru + .03 * fine)[..., None]
    if neon: paint = lin(col('b9b6ae')) * np.ones((BH, BW, 1))
    B = B * (1 - a[..., None]) + paint * a[..., None]
    d = np.clip(drip * .7 + f * .35 - .75 + np.linspace(.5, -.1, BH)[:, None], 0, 1.2) * dirt; e = np.minimum.reduce([np.arange(BH)[:, None] * np.ones(BW), (BH - 1 - np.arange(BH))[:, None] * np.ones(BW), np.arange(BW)[None] * np.ones((BH, 1)), (BW - 1 - np.arange(BW))[None] * np.ones((BH, 1))])
    d = np.clip(d + dirt * .7 * np.exp(-e / (BW * .02)) * (1 + .6 * f), 0, .92)[..., None] if not direct else 0
    B = B * (1 - d) + lin(col('4a3524')) * d * (1 + .3 * fine[..., None])
    bh_ = (f * .6 + fine * .3) if not direct else hgt[Y:Y+BH, X:X+BW]
    BL = B * lit(bh_, k=.10)[..., None]
    if frame and not direct:
        t, fc = frame; fr = int(BW * t); rim = np.ones((BH + 2*fr, BW + 2*fr, 3), np.float32) * lin(col(fc)); g = fbm(rim.shape[:2], rng, 8, 5, .7, (1, 4)); rim *= (1 + .12 * g)[..., None]
        rim[:max(2, fr//4)] *= 1.5; rim[-max(2, fr//4):] *= .45; rim[:, :max(2, fr//5)] *= 1.2; rim[:, -max(2, fr//5):] *= .6; rim[fr:-fr, fr:-fr] = BL; inner = np.ones((BH, BW)); s = max(3, fr // 2); inner[:s] *= np.linspace(.5, 1, s)[:, None]; inner[:, :s] *= np.linspace(.72, 1, s)[None]; rim[fr:-fr, fr:-fr] *= inner[..., None]; BL = rim; X -= fr; Y -= fr
    P = alb * lit(hgt, k=.17)[..., None]; h2, w2 = BL.shape[:2]
    if extras: extras(P, rng, (X, Y, w2, h2))
    if direct: P[Y:Y+BH, X:X+BW] = BL
    if not direct:
        sh = np.zeros((PH, PW), np.float32); o = int(BW * .020); sh[Y+o:Y+h2+o*2, X+o//2:X+w2+int(o*1.3)] = 1; sh = nd.gaussian_filter(sh, o * .28) * .62 + nd.gaussian_filter(sh, o * 1.6) * .25; P *= (1 - np.clip(sh, 0, .85))[..., None]
        P[Y:Y+h2, X:X+w2] = BL[:PH-Y]
        for sx, sy in ((.03, .1), (.97, .1), (.03, .9), (.97, .9)): # screws
            cx, cy, r = int(X + sx*w2), int(Y + sy*h2), max(3, BW // 190)
            if frame or neon: continue
            yy, xx = np.mgrid[-r*2:r*2+1, -r*2:r*2+1]; q = np.hypot(xx, yy); a_ = np.clip(r - q + .5, 0, 1)[..., None]; P[cy-2*r:cy+2*r+1, cx-2*r:cx+2*r+1] = P[cy-2*r:cy+2*r+1, cx-2*r:cx+2*r+1] * (1 - a_) + (.28 - .02 * (xx + yy)[..., None] / r * 3) * a_
    bx0, by0 = (X + (frame and int(BW * frame[0]) or 0), Y + (frame and int(BW * frame[0]) or 0)) if not direct else (X, Y)
    S = np.ones((PH, PW), np.float32)
    if shadow == 'leaves': S -= .66 * np.clip(leaves(PH, PW, rng, 2.0, 120, 15) * 1.1, 0, 1)
    if shadow == 'edge': yy, xx = np.mgrid[0:PH, 0:PW]; S -= .7 * nd.gaussian_filter((yy * 1.15 + xx * .62 < PH * .5 + PW * .30).astype(np.float32), 3)
    if shadow == 'pole': yy, xx = np.mgrid[0:PH, 0:PW]; u = xx + yy * .55; S -= .66 * nd.gaussian_filter(((np.abs(u - PW * .80) < PW * .035) | (np.abs(yy - xx * .16 - PH * .32) < 5) | (np.abs(yy - xx * .12 - PH * .40) < 4)).astype(np.float32), 2.5)
    P = P * (S[..., None] * np.array(light) * sun + np.array(sky) * .22)
    if neon:
        c = lin(col(neon)); full = np.zeros((PH, PW), np.float32); full[by0:by0+BH, bx0:bx0+BW] = M; core = nd.gaussian_filter(full, 2.0); near, mid, far = nd.gaussian_filter(full, 9), nd.gaussian_filter(full, 34), nd.gaussian_filter(full, 130)
        P = P * (.16 + 2.6 * mid[..., None] * c + 2.2 * far[..., None] * c) + c * (near * .85 + mid * .5 + far * .16)[..., None] + np.clip(core * 1.35 - .25, 0, 1)[..., None] * (c * .9 + .75)
    # camera
    W, Hh = size; yaw, pitch, roll = np.radians(view); fpx = 1.5 * W
    Ry = np.array([[np.cos(yaw), 0, np.sin(yaw)], [0, 1, 0], [-np.sin(yaw), 0, np.cos(yaw)]]); Rx = np.array([[1, 0, 0], [0, np.cos(pitch), -np.sin(pitch)], [0, np.sin(pitch), np.cos(pitch)]]); Rz = np.array([[np.cos(roll), -np.sin(roll), 0], [np.sin(roll), np.cos(roll), 0], [0, 0, 1]]); Rm = Rz @ Rx @ Ry
    cx, cy = bx0 + BW / 2, by0 + BH / 2; scale = 1.33
    def cam(p): q = Rm @ np.array([(p[0] - cx) / scale, (p[1] - cy) / scale, 0]); z = q[2] + fpx; return (q[0] * fpx / z + W * at[0], q[1] * fpx / z + Hh * at[1])
    src = [(0, 0), (PW, 0), (PW, PH), (0, PH)]; Hinv = solve([cam(p) for p in src], src); yy, xx = np.mgrid[0:Hh, 0:W].astype(np.float64); z = Hinv[2, 0]*xx + Hinv[2, 1]*yy + 1; u, v = (Hinv[0, 0]*xx + Hinv[0, 1]*yy + Hinv[0, 2]) / z, (Hinv[1, 0]*xx + Hinv[1, 1]*yy + Hinv[1, 2]) / z
    P = nd.gaussian_filter(P, (.45, .45, 0)); I = np.stack([nd.map_coordinates(P[..., i], [v, u], order=1, mode='reflect') for i in range(3)], -1)
    # lens and film
    I += .05 * nd.gaussian_filter(np.clip(I - .55, 0, 4), (18, 18, 0)); r2 = ((xx - W/2) / W) ** 2 + ((yy - Hh/2) / Hh) ** 2; I *= (1 - .5 * r2)[..., None]
    I = I * (1 + .12 * I) / (1 + .42 * I) * 1.22; I = np.clip(I, 0, 1) ** (1 / 2.2); I = I + .06 * (I - .5) * (1 - np.abs(2 * I - 1)) * 2
    I += nd.gaussian_filter(rng.standard_normal(I.shape), (.6, .6, 0)) * (.016 + .02 * (1 - I)); OUT.mkdir(exist_ok=True)
    Image.fromarray((np.clip(I, 0, 1) * 255).astype(np.uint8)).save(OUT / f'{name}.jpg', quality=86)
    corners = [cam(p) for p in ((bx0, by0), (bx0 + BW, by0), (bx0 + BW, by0 + BH), (bx0, by0 + BH))]
    return dict(text=text, quad=[[round(a, 1), round(b, 1)] for a, b in corners], size=list(size), letters=[dict(ch=c, quad=[[round(v, 1) for v in cam((bx0 + p, by0 + q))] for p, q in ((a, b), (d, b), (d, e), (a, e))]) for c, a, b, d, e in boxes])

# ---------------------------------------------------------------------------------------- street furniture
def awning(P, rng, box, c1='b8322a', c2='e8e0d0'):
    X, Y, w, h = box; H, W = P.shape[:2]; y0 = min(H - 60, Y + h + 46); y, x = np.mgrid[0:H - y0, 0:W]; s = ((x + y * .12) // 74 % 2).astype(bool); f = fbm((H - y0, W), rng, 6, 5); a = np.where(s[..., None], lin(col(c1)), lin(col(c2))) * (1 + .08 * f)[..., None]
    a *= (1.15 - .5 * y / max(1, H - y0))[..., None]; P[y0-14:y0] *= .5; P[y0:] = a; P[y0:y0+7] = lin(col('3a3a38'))
def window(P, rng, box):
    X, Y, w, h = box; H, W = P.shape[:2]; y0 = min(H - 30, Y + h + 60); x0, x1 = int(W * .16), int(W * .84); t = 20; P[y0-22:y0-6, x0-34:x1+34] = lin(col('9c9688')); P[y0-6:y0+4, x0-20:x1+20] *= .4; P[y0:, x0:x1] = lin(col('d9d2c2')) * .85
    n = 3; ww = (x1 - x0 - t) // n; g = fbm((H - y0, W), rng, 4, 4)
    for i in range(n):
        a, b = x0 + t + i * ww, x0 + i * ww + ww; q = P[y0+t:, a:b]; yy = np.linspace(0, 1, q.shape[0])[:, None] if q.shape[0] else 0; q[:] = (lin(col('23302f')) * (1 + .8 * np.clip(g[t:, a:b], -1, 1) * .5)[..., None] + (.10 * (1 - yy) * np.ones(b - a))[..., None] * np.array((.8, .95, 1.1))); q[:9] *= .35
def pipe(P, rng, box):
    H, W = P.shape[:2]; x = int(W * .945); r = 17; u = np.arange(-r, r + 1) / r; P[:, x+r:x+r+26] *= np.linspace(.45, 1, 26)[None, :, None]; P[:, x-r:x+r+1] = (lin(col('6d736e')) * (1.15 - .75 * np.abs(u + .35))[:, None])[None] * (1 + .1 * fbm((H, 2*r+1), rng, 5, 5))[..., None]
    for y in range(120, H, 420): P[y:y+16, x-r-5:x+r+6] *= .55
def ledge(P, rng, box):
    X, Y, w, h = box; H, W = P.shape[:2]; y = max(8, Y - 70); P[:y] *= .55; P[y-26:y] = lin(col('c8bfae')) * (1 + .1 * fbm((26, W), rng, 8, 4))[..., None]; P[y:y+34] *= np.linspace(.35, 1, 34)[:, None, None]

SIGNS = {
 'bread':  dict(text='BREAD', rows=[(FAT, 'BREAD', .82)], wall='brick', board='17452f', ink='f1e3bd', view=(-13, 5, -1), extras=awning, frame=(.018, '0f2c1f'), band='d9b45a', dirt=.18, wear=.12),
 'radio':  dict(text='RADIO', rows=[(THIN, 'RADIO', .8)], wall='tiles', board='e9e4d6', ink='1c2a4a', view=(9, -3, 1), wall_args=dict(c='6f9c97'), frame=(.012, 'b9b7b0'), dirt=.12, wear=.0, size=(1200, 800), sun=.9),
 'garage': dict(text='GARAGE', rows=[(BLOCK, 'GARAGE', .8)], wall='corrugated', board='efece2', ink='c22a1c', lean=.24, view=(-21, 3, 1.5), wall_args=dict(c='7f8f94'), dirt=.4, wear=.18, size=(1200, 760)),
 'fish':   dict(text='FISH', rows=[(PAINT, 'FISH', .7)], wall='planks', board='f3f1ea', ink='14508c', view=(12, 6, -2), shadow='edge', wall_args=dict(c='5b7680'), frame=(.02, '35525e'), dirt=.15, wear=.1, size=(1100, 900)),
 'hotel':  dict(text='HOTEL', rows=[(NEON, 'HOTEL', .8)], wall='brick', board='15181c', ink='ffffff', neon='ff3b30', view=(-8, 10, -1), wall_args=dict(c='6b3a30'), frame=(.015, '26292c'), dirt=.05, wear=0, size=(1200, 860), extras=pipe),
 'rooms':  dict(text='ROOMS', rows=[(COND, 'ROOMS', .74)], wall='plaster', board='d9c79a', ink='2a2622', view=(6, 7, 2), dirt=1.0, wear=.7, wall_args=dict(c='a7b0a2'), size=(1000, 1000), bw=.7, extras=window),
 'soup':   dict(text='hot soup', rows=[(CHALK, 'hot', .42), (CHALK, 'soup', .62)], wall='planks', board='23292a', ink='ece9e0', view=(5, -6, -3), frame=(.045, '8a5f3a'), wall_args=dict(c='b9a88c', n=7, vert=True), dirt=.05, wear=.42, size=(900, 1100), bw=.76, pad=.34),
 'motor':  dict(text='MOTOR', rows=[(SLAB, 'MOTOR', .8)], wall='concrete', board='e2a51e', ink='20201e', view=(15, 4, 0), shadow='pole', dirt=.35, wear=.25, size=(1200, 820), band='20201e', extras=pipe),
 '1927':   dict(text='1927', rows=[(NUM, '1927', .7)], wall='plaster', board='173f8a', ink='f4f4ee', view=(-10, -4, 1), band='f4f4ee', dirt=.3, wear=.12, wall_args=dict(c='d8a77a'), size=(1000, 800), bw=.6, shadow='leaves'),
 'dock':   dict(text='DOCK 63', rows=[(STEN, 'DOCK', .78), (STEN, '63', .40)], wall='corrugated', board='000000', ink='f2efe6', direct=True, view=(10, 3, 1), wall_args=dict(c='35586b', p=64), wear=.3, size=(1000, 1000), bw=.8),
 'coffee': dict(text='コーヒー COFFEE', rows=[(KANA, 'コーヒー', .72), (KLAT, 'COFFEE', .6)], wall='tiles', board='7b2d1e', ink='f6ead2', view=(-15, 6, 1), wall_args=dict(c='c9b18e', s=52), frame=(.014, '3c1a12'), dirt=.2, wear=.1, size=(1100, 900), extras=ledge),
 'peaches': dict(text='peaches', rows=[(BRUSH, 'peaches', .8)], wall='planks', board='f5ecd6', ink='b0361f', view=(8, -8, -4), wall_args=dict(c='7a5b3c', n=6), dirt=.12, wear=.16, size=(1200, 860), shadow='leaves', pad=.2),
}
if __name__ == '__main__':
    names = sys.argv[1:] or list(SIGNS); f = OUT / 'truth.json'
    for n in names:
        t = shoot(n, **SIGNS[n]); (OUT / f'{n}.json').write_text(json.dumps(t, ensure_ascii=False)); print(n, 'ok', flush=True)
    f.write_text(json.dumps({n: json.loads((OUT / f'{n}.json').read_text()) for n in SIGNS if (OUT / f'{n}.json').exists()}, ensure_ascii=False, indent=1))
