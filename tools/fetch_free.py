"""Photos of real signs for a local test only: Wikimedia Commons, CC0 or public domain. Nothing here is shipped.
   python3 tools/fetch_free.py        -> out/real/pool/*.jpg and out/real/pool.json (page, author, licence)"""
import json, re, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
D = Path(__file__).resolve().parent.parent / 'out/real/pool'; D.mkdir(parents=True, exist_ok=True)
UA = {'User-Agent': 'signfont-test/0.1 (local research script)'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=20).read()
Q = ['shop sign lettering', 'painted sign wall lettering', 'neon sign', 'street name sign', 'motel sign', 'hotel sign', 'cafe sign', 'station name sign', 'enamel sign', 'warning sign text', 'bakery sign', 'garage sign', 'no parking sign', 'welcome sign town', 'restaurant sign', 'railway station sign name']
pool, seen = [], set()
for q in Q:
    u = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', generator='search', gsrnamespace=6, gsrlimit=12, gsrsearch=f'{q} filetype:bitmap haslicense:unrestricted', prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=1280))
    try: pages = json.loads(get(u)).get('query', {}).get('pages', {}).values()
    except Exception as e: print(q, e); continue
    k = 0
    for p in pages:
        i = (p.get('imageinfo') or [{}])[0]
        if 'extmetadata' not in i: continue
        m = i['extmetadata']; lic = m.get('LicenseShortName', {}).get('value', '')
        if p['title'] in seen or not re.search(r'CC0|Public domain', lic) or i['width'] < 900 or k >= 3: continue
        seen.add(p['title']); k += 1
        pool.append(dict(title=p['title'], page=i['descriptionurl'], licence=lic, author=re.sub('<[^>]+>', '', m.get('Artist', {}).get('value', ''))[:80], url=i.get('thumburl') or i['url'], query=q))
    time.sleep(1.5)
def save(t):
    n, p = t; p['file'] = f'{n:02d}.jpg'
    for wait in (0, 3, 8):
        time.sleep(wait)
        try: (D / p['file']).write_bytes(get(p['url'])); return p
        except Exception as e: err = e
    print(p['title'], err)
with ThreadPoolExecutor(2) as ex: ok = [p for p in ex.map(save, enumerate(pool)) if p]
(D.parent / 'pool.json').write_text(json.dumps(ok, indent=1, ensure_ascii=False)); print(len(ok))
