// Is the very first repaint already in the signs' own fonts? Loads the page afresh again and again and compares each sign's
// first painting with one made two seconds later.   node test/first_paint.mjs [times]   (WebKit)
import { serve } from './serve.mjs'; import { webkit } from 'playwright-core';
const N = +(process.argv[2] || 12), srv = await serve(new URL('../dist/', import.meta.url).pathname); let bad = 0;
for (let k = 0; k < N; k++) {
  const b = await webkit.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }); // a new browser each time, so nothing is cached
  await p.addInitScript(() => { new MutationObserver((_, o) => { if (document.documentElement.dataset.ready) { o.disconnect(); window.first = [...document.querySelectorAll('.new canvas')].map((c) => c.toDataURL()); } }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-ready'] }); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.first); await p.waitForTimeout(2000);
  const n = await p.evaluate(async () => { document.querySelector('#words').dispatchEvent(new Event('input')); await new Promise((r) => setTimeout(r, 300)); return [...document.querySelectorAll('.new canvas')].filter((c, i) => c.toDataURL() !== window.first[i]).length; }); bad += n > 0; if (n) console.log(`load ${k + 1}: ${n} signs changed`); await b.close();
} srv.close(); console.log(`first painting wrong in ${bad} of ${N} loads`);
