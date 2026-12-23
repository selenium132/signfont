"""Candidates for the wall: photos of real signs on Wikimedia Commons, CC0 or public domain only.
   python3 tools/fetch_wall.py look B "query" "query" ...   -> out/wall/B.json and a contact sheet out/wall/B.png (small copies)
   python3 tools/fetch_wall.py take B 003 017 ...           -> out/wall/pool/B003.jpg at 1600 px"""
import json, os, re, sys, time, urllib.parse, urllib.request, io
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw
D = Path(__file__).resolve().parent.parent / 'out/wall'; (D / 'pool').mkdir(parents=True, exist_ok=True)
UA = {'User-Agent': 'signfont-test/0.1 (local research script)'}
def get(u, tries=4):
    for k in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30).read()
        except Exception as e:
            if k == tries - 1: raise
            time.sleep(4 * (k + 1))
mode, batch, *args = sys.argv[1:]
if mode == 'look':
    pool, seen = [], set()
    for q in args:
        # a query, or CAT:name for the files of a category
        how = dict(generator='categorymembers', gcmtitle='Category:' + q[4:], gcmtype='file', gcmlimit=60) if q.startswith('CAT:') else dict(generator='search', gsrnamespace=6, gsrlimit=30, gsrsearch=f'{q} filetype:bitmap haslicense:unrestricted')
        u = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=330, **how))
        try: pages = json.loads(get(u, 1)).get('query', {}).get('pages', {}).values()
        except Exception as e: print(q, e); continue
        k = 0
        for p in sorted(pages, key=lambda p: p.get('index', 0)):
            i = (p.get('imageinfo') or [{}])[0]
            if 'extmetadata' not in i: continue
            m = i['extmetadata']; g = lambda n: re.sub('<[^>]+>', '', m.get(n, {}).get('value', '')).strip()[:120]
            if p['title'] in seen or not re.search(r'CC0|Public domain', g('LicenseShortName')) or i['width'] < 1000 or k >= 12: continue
            seen.add(p['title']); k += 1
            pool.append(dict(id=f'{len(pool):03d}', title=p['title'], page=i['descriptionurl'], licence=g('LicenseShortName'), author=g('Artist'), date=g('DateTimeOriginal'), url=i['url'], thumb=i['thumburl'], query=q))
        time.sleep(float(os.environ.get("GAP", .6)))
    pool = pool[:84]
    def small(p):
        try: return Image.open(io.BytesIO(get(p['thumb'], 2))).convert('RGB')
        except Exception as e: return None
    with ThreadPoolExecutor(3) as ex: ims = list(ex.map(small, pool))
    S = Image.new('RGB', (12 * 160, 7 * 140), 'white'); d = ImageDraw.Draw(S)
    for j, (p, im) in enumerate(zip(pool, ims)):
        if im: im.thumbnail((156, 124)); S.paste(im, (j % 12 * 160, j // 12 * 140))
        d.text((j % 12 * 160 + 2, j // 12 * 140 + 126), p['id'] + ' ' + p['title'][5:27].encode('ascii', 'replace').decode(), fill='black')
    S.save(D / f'{batch}.png'); (D / f'{batch}.json').write_text(json.dumps(pool, ensure_ascii=False, indent=1))
    print(len(pool), 'found,', sum(i is None for i in ims), 'thumbnails failed')
else:
    pool = {p['id']: p for p in json.loads((D / f'{batch}.json').read_text())}
    for n in args:
        p = pool[n]; name = urllib.parse.quote(p['title'][5:].replace(' ', '_'))
        j = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', titles=p['title'], prop='imageinfo', iiprop='url', iiurlwidth=1920))))
        u = next(iter(j['query']['pages'].values()))['imageinfo'][0]
        im = Image.open(io.BytesIO(get(u.get('thumburl') or u['url']))).convert('RGB'); im.thumbnail((1920, 1920)); im.save(D / 'pool' / f'{batch}{n}.jpg', quality=94); print(batch + n, im.size, p['licence'], p['title'][5:80]); time.sleep(.5)
