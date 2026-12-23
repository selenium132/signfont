"""The photographs the tests use, from Wikimedia Commons (test/photos_used.json: page, author, licence).
   python3 tools/fetch_test_photos.py [id ...]      files that are already there are left alone"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path
R = Path(__file__).resolve().parent.parent; P = json.loads((R / 'test/photos_used.json').read_text()); UA = {'User-Agent': 'signfont-test/0.1 (local research script)'}
def get(u):
    for wait in (5, 30, 90, 0):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except Exception as e:
            if not wait: sys.exit(f'Commons does not answer now ({e}). Run this again in a few minutes: what is already here is kept.')
            later = getattr(e, 'headers', None) and e.headers.get('Retry-After') or ''
            time.sleep(min(300, max(wait, int(later) if later.isdigit() else 0)))
for k in sys.argv[1:] or P:
    p = P[k]; f = R / p['file']
    if f.exists(): print(k, 'is there'); continue
    q = urllib.parse.urlencode(dict(action='query', format='json', titles=p['title'], prop='imageinfo', iiprop='url', iiurlwidth=p['width']))
    i = next(iter(json.loads(get('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'].values()))['imageinfo'][0]
    f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(get(i.get('thumburl') or i['url'])); print(k, p['licence'], p['title'][5:]); time.sleep(3)
