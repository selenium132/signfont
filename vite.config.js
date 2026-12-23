import { defineConfig } from 'vite'; import fs from 'node:fs';
// The Brotli wasm travels inside the worker as text: the page's policy lets no script fetch anything.
const inlineWasm = () => ({ name: 'brotli-inline', resolveId: (id) => (id === 'virtual:brotli-wasm' ? '\0brotli-wasm' : null), load: (id) => (id === '\0brotli-wasm' ? `export default "${fs.readFileSync(new URL('./node_modules/brotli-wasm/pkg.web/brotli_wasm_bg.wasm', import.meta.url)).toString('base64')}"` : null),
  transform: (code, id) => (/pkg\.web\/brotli_wasm\.js/.test(id) ? code.replace("new URL('brotli_wasm_bg.wasm', import.meta.url)", 'undefined') : null) });
// The shelf's address goes into the one page that may use it. index.html keeps connect-src 'none'.
const { AMPLIFY_BACKEND_URL: BACK = '', AMPLIFY_BACKEND_PUBLISHABLE_KEY: KEY = '' } = process.env;
const shelf = { name: 'shelf-policy', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('%SHELF%', BACK ? new URL(BACK).origin : "'none'") } };
export default defineConfig({ define: { 'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(BACK), 'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(KEY) }, base: './', plugins: [inlineWasm(), shelf], worker: { format: 'iife', plugins: () => [inlineWasm()] }, build: { rolldownOptions: { input: ['index.html', 'shelf.html'] }, target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 2500 } });
