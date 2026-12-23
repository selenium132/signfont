// Build a copy of the site that talks to the backend given. Vite builds one at a time, so wait for our turn.
import { execFileSync } from 'node:child_process';
export async function build(root, dist, url) {
  const env = { ...process.env, AMPLIFY_BACKEND_URL: url, AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'hpk_v1.local' };
  for (let i = 0; ; i++) try { return execFileSync('npx', ['vite', 'build', '--outDir', dist, '--logLevel', 'error'], { cwd: root, stdio: 'pipe', env }); }
  catch (e) { if (i > 240 || !/another Vite build/.test(e.stderr)) throw e; await new Promise((r) => setTimeout(r, 500)); }
}
