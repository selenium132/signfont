// From the photo page to the shelf page, inside this browser. The photo page cannot send anything (connect-src 'none'),
// so it leaves the font and a picture of the sign alone in IndexedDB, and the shelf page picks them up there.
// The photo itself is never an argument to put().
const store = (mode, f) => new Promise((ok, no) => { const o = indexedDB.open('signfont', 1); o.onupgradeneeded = () => o.result.createObjectStore('hand'); o.onerror = () => no(o.error); o.onsuccess = () => { const t = o.result.transaction('hand', mode), r = f(t.objectStore('hand')); t.oncomplete = () => { ok(r.result); o.result.close(); }; t.onerror = () => no(t.error); }; });
export const put = (v) => store('readwrite', (s) => s.put(v, 'last')), take = () => store('readonly', (s) => s.get('last')), drop = () => store('readwrite', (s) => s.delete('last'));

/** The repainted sign cut out along its four corners and laid flat. What stood around it in the photo is left out. */
export async function cut(whole, quad, flatten) {
  const im = whole.getContext('2d').getImageData(0, 0, whole.width, whole.height), f = flatten(im, quad, 1000), c = document.createElement('canvas'); c.width = f.width; c.height = f.height; c.getContext('2d').putImageData(new ImageData(f.data, f.width, f.height), 0, 0);
  for (const q of [0.86, 0.7, 0.5]) { const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (b.size < 200000) return new Uint8Array(await b.arrayBuffer()); } return null; // bytes, not a Blob: WebKit does not keep Blobs in a private window
}
