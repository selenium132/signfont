// From the moment a photo is chosen, this page may load nothing more, not even from its own site: a picture's or a script's
// address could carry something out. A second policy is added to the first, and a policy that was added cannot be taken off.
// What no policy closes: moving to another page, opening a window, and the connection browsers open for video calls. This code
// does none of them with a photo (test/leaks_ui.mjs tries every way, and names the three that are open).
let done = false; export const sealed = () => done;
export function seal() {
  if (done) return; done = true;
  const m = document.createElement('meta'); m.httpEquiv = 'Content-Security-Policy';
  m.content = "default-src 'none'; script-src 'wasm-unsafe-eval'; worker-src blob:; img-src blob:; font-src blob:; form-action 'none'"; document.head.append(m);
}
