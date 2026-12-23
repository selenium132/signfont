// Does a deployed address hold the policies the article describes? Asked of the browser, not only read from the page.
//   node test/live_policy.mjs https://signfont.amplify.app [chrome|webkit]
import fs from 'node:fs'; import { chromium, webkit } from 'playwright-core';
const [site, who = 'chrome'] = process.argv.slice(2), base = site.replace(/\/?$/, '/'), cache = `${process.env.HOME}/Library/Caches/ms-playwright`;
const b = who === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: `${cache}/${fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless')).sort().pop()}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
let bad = 0; const ok = (what, yes, got = '') => { if (!yes) bad++; console.log(`${who} ${yes ? 'ok  ' : 'FAIL'} ${what}${yes ? '' : `  got: ${JSON.stringify(got)}`}`); };
const policy = (p) => p.evaluate(() => [...document.querySelectorAll('meta[http-equiv="Content-Security-Policy" i]')].map((m) => m.content.match(/connect-src[^;]*/)?.[0]).filter(Boolean));
// each address is asked for in four ways; the answer is which directive the browser says it refused
const ask = (p, urls) => p.evaluate(async (urls) => { const no = []; addEventListener('securitypolicyviolation', (e) => no.push(`${e.effectiveDirective} ${new URL(e.blockedURI, location).origin}`)); const got = {};
  for (const u of urls) { got[u] = await fetch(u, { mode: 'no-cors' }).then(() => 'reached', () => 'refused'); try { const x = new XMLHttpRequest(); x.open('GET', u); x.send(); } catch { /* refused */ } try { navigator.sendBeacon(u, 'x'); } catch { /* refused */ } try { new WebSocket(u.replace(/^http/, 'ws')); } catch { /* refused */ } }
  await new Promise((r) => setTimeout(r, 500)); return { got, no }; }, urls);
try {
  const own = new URL('icon.svg', base).href, far = 'https://example.com/', p = await b.newPage(); p.setDefaultTimeout(30000);
  await p.goto(`${base}#photo`); await p.waitForSelector('.tries button'); ok('photo page: connect-src is none', (await policy(p)).join() === "connect-src 'none'", await policy(p));
  const a = await ask(p, [own, far]); ok('photo page: the browser refuses its own site and a stranger', Object.values(a.got).every((x) => x === 'refused') && a.no.filter((x) => x.startsWith('connect-src')).length >= 4, a);
  await p.click('.tries button >> nth=0'); await p.waitForSelector('.corner'); const img = await p.evaluate((u) => new Promise((r) => { const i = new Image(); i.onload = () => r('loaded'); i.onerror = () => r('refused'); i.src = u; }), `${own}?after`); ok('with a photo open, not even a picture is loaded', img === 'refused', img);
  const s = await b.newPage(), hosts = new Set(); s.on('request', (r) => /^http/.test(r.url()) && hosts.add(new URL(r.url()).origin)); await s.goto(`${base}shelf.html`); await s.waitForFunction(() => document.querySelector('#view')?.dataset.at && !document.querySelector('#view').textContent.startsWith('Opening')); const [c] = await policy(s), back = c?.split(' ').slice(1) || [];
  ok('shelf page: connect-src names one address, on amplify.app or amazonaws.com or on.aws', back.length === 1 && /^https:\/\/[^*]+\.(amplify\.app|amazonaws\.com|on\.aws|amplifygen3[^/]*)(\/|$)/.test(back[0]), c); console.log(`${who} note the backend: ${back}`);
  ok('shelf page: only the site and that address were asked', [...hosts].every((h) => h === new URL(base).origin || h === new URL(back[0]).origin), [...hosts]);
  const e = await ask(s, [far, own]); ok('shelf page: the browser refuses a stranger and its own site', Object.values(e.got).every((x) => x === 'refused'), e.got);
} catch (e) { bad++; console.log(who, 'STOPPED', String(e).slice(0, 500)); }
await b.close(); console.log(`${who}: ${bad ? `${bad} failed` : 'all ok'}`); process.exit(bad ? 1 : 0);
