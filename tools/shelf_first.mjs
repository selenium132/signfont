// The five sample pages as the public list gives them, kept with the site so that the shelf opens at once while the
// database wakes up: node tools/shelf_first.mjs <address>   Writes src/ui/shelf_first.json. Run it again after tools/seed_shelf.mjs.
import fs from 'node:fs';
const site = process.argv[2].replace(/\/?$/, '/'), text = async (u) => (await fetch(u)).text(), html = await text(`${site}shelf.html`), back = html.match(/connect-src (https:\/\/[^\s;"]+)/)[1];
let key; for (const m of html.matchAll(/assets\/[\w-]+\.js/g)) key ||= (await text(site + m[0])).match(/`(eyJ[\w.-]+|hpk_[\w.-]+)`/)?.[1];
const ask = async (path) => { const r = await fetch(`${back}${path}shelf?select=id,shop,town,words,picture,published_at&order=published_at.desc&limit=12`, { headers: { apikey: key } }); return r.ok ? r.json() : null; };
const rows = (await ask('/rest/')).filter((r) => r.shop.startsWith('Sample: ') && r.picture);
fs.writeFileSync(new URL('../src/ui/shelf_first.json', import.meta.url), JSON.stringify(rows)); console.log(rows.length, 'pages,', JSON.stringify(rows).length, 'bytes');
