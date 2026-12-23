// .ttf -> .woff2. The container is written here; only the Brotli step is borrowed, because the ready-made
// WOFF2 encoders need eval, and this page's security policy forbids it.
import init, { compress } from '../../node_modules/brotli-wasm/pkg.web/brotli_wasm.js';
import data from 'virtual:brotli-wasm';
import { wrap } from './wrap.js';
let up;
export async function toWOFF2(ttf) {
  await (up ||= init(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))));
  return wrap(ttf, (b) => compress(b, { quality: 11 }));
}
