// A stand-in for `aws amplifygen3 local run` on a machine without Docker: the real migrations in a real Postgres
// (PGlite, inside this process), behind just enough of the /auth and /rest surface for the real Amplify SDK.
// It is NOT the Amplify local stack. Roles, grants and row level security are real; sign-in is a few lines written for tests.
//   node tools/local_backend.mjs [port]      then build or run Vite with the two variables it prints
import http from 'node:http'; import fs from 'node:fs'; import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'; import { PGlite } from '@electric-sql/pglite';
const KEY = 'hpk_v1.local', COOKIE = 'amplifygen3.session_token', id = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error('bad name'), { status: 400 }); return `"${s}"`; };

export async function database() {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create role amplify_admin nologin bypassrls;
    create schema auth; create table auth."user" (id text primary key, email text unique not null, name text, pass text);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns text language sql stable as $$ select auth.jwt()->>'sub' $$;
    grant usage on schema auth, public to anon, authenticated, amplify_admin; grant create on schema public to amplify_admin; grant references on auth."user" to amplify_admin;
    grant create on database postgres to amplify_admin; set role amplify_admin;`);
  const dir = new URL('../migrations/', import.meta.url); // applied as the role that owns them when deployed, each in one transaction
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) { if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(f)) throw new Error(`migration name: ${f}`); await db.exec(`begin; ${fs.readFileSync(new URL(f, dir), 'utf8')}; commit;`); }
  await db.exec('reset role');
  return db;
}
/** Run one statement the way the Data API does: as anon or authenticated, inside a transaction. */
export const as = (db, user, sql, args = []) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [user ? JSON.stringify({ sub: user, role: 'authenticated' }) : '']); await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
  return (await tx.query(sql, args)).rows;
});

export async function start(port = 0, seen = () => {}) {
  const db = await database(), sessions = new Map(), resets = new Map(), hash = (p, salt = randomBytes(8).toString('hex')) => `${salt}:${scryptSync(p, salt, 32).toString('hex')}`;
  const jwt = (u) => [{ alg: 'none' }, { sub: u.id, email: u.email, name: u.name, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 900 }].map((o) => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.') + '.' + u.token;
  const out = (u) => ({ id: u.id, email: u.email, name: u.name, emailVerified: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }), fail = (status, code, message = code) => { throw Object.assign(new Error(message), { status, code }); };
  const auth = {
    async 'POST /sign-up/email'({ body, enter }) { if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email || '')) fail(400, 'VALIDATION_ERROR', '[body.email] Invalid email address'); if ((body.password || '').length < 10) fail(400, 'PASSWORD_TOO_SHORT'); const u = { id: randomBytes(12).toString('hex'), email: String(body.email).toLowerCase(), name: body.name };
      if ((await db.query('select 1 from auth."user" where email = $1', [u.email])).rows.length) fail(422, 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'); await db.query('insert into auth."user" values ($1, $2, $3, $4)', [u.id, u.email, u.name, hash(body.password)]); return enter(u); },
    async 'POST /sign-in/email'({ body, enter }) { const u = (await db.query('select * from auth."user" where email = $1', [String(body.email).toLowerCase()])).rows[0], [salt, h] = (u?.pass || 'x:' + '0'.repeat(64)).split(':'); if (!timingSafeEqual(scryptSync(String(body.password), salt, 32), Buffer.from(h, 'hex')) || !u) fail(401, 'INVALID_EMAIL_OR_PASSWORD'); return enter(u); },
    async 'GET /get-session'({ user }) { return user && { session: { id: user.token, token: user.token, userId: user.id, expiresAt: new Date(Date.now() + 6e8).toISOString() }, user: out(user) }; },
    async 'GET /token'({ user }) { return user ? { token: jwt(user) } : fail(401, 'UNAUTHORIZED'); },
    async 'POST /sign-out'({ user, leave }) { if (user) sessions.delete(user.token); leave(); return { success: true }; },
    async 'POST /request-password-reset'({ body }) { const u = (await db.query('select id from auth."user" where email = $1', [String(body.email).toLowerCase()])).rows[0]; if (u) { const t = randomBytes(12).toString('hex'); resets.set(t, u.id); console.log(`mail: ${body.redirectTo}?token=${t}`); } return { status: true }; },
    async 'POST /reset-password'({ body }) { const u = resets.get(body.token); if (!u) fail(400, 'INVALID_TOKEN'); resets.delete(body.token); await db.query('update auth."user" set pass = $1 where id = $2', [hash(body.newPassword), u]); return { status: true }; },
  };
  async function rest(req, url, body, user) {
    const [, , a, b] = url.pathname.split('/'), q = url.searchParams;
    if (a === 'rpc') { const names = Object.keys(body || {}), [f] = (await db.query(`select proretset s from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [b])).rows; if (!f) fail(404, 'PGRST202');
      const rows = await as(db, user?.id, `select * from public.${id(b)}(${names.map((n, i) => `${id(n)} => $${i + 1}`).join(', ')})`, Object.values(body || {})); return f.s ? rows : Object.values(rows[0])[0]; }
    const cols = (q.get('select') || '*').split(',').map((c) => (c === '*' ? c : id(c))).join(', '), args = [], where = [];
    for (const [k, v] of q) if (!['select', 'order', 'limit', 'columns'].includes(k)) { const [, op, x] = /^(eq|lt)\.(.*)$/.exec(v) || fail(400, 'filter'); args.push(x); where.push(`${id(k)} ${op === 'eq' ? '=' : '<'} $${args.length}`); }
    const cond = where.length ? ` where ${where.join(' and ')}` : '';
    if (req.method === 'GET') { const [c, d] = (q.get('order') || '').split('.'); return as(db, user?.id, `select ${cols} from public.${id(a)}${cond}${c ? ` order by ${id(c)} ${d === 'desc' ? 'desc' : 'asc'}` : ''} limit ${Math.min(1000, +(q.get('limit') || 1000))}`, args); }
    if (req.method === 'DELETE' && where.length) return as(db, user?.id, `delete from public.${id(a)}${cond} returning ${cols}`, args);
    if (req.method === 'POST') { const o = Array.isArray(body) ? body[0] : body, n = Object.keys(o); return as(db, user?.id, `insert into public.${id(a)} (${n.map(id).join(', ')}) values (${n.map((_, i) => `$${i + 1}`).join(', ')}) returning ${cols}`, Object.values(o)); }
    fail(405, 'method');
  }
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), head = { 'access-control-allow-origin': req.headers.origin || '*', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': req.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*, X-AmplifyGen3-Set-Session', vary: 'origin' };
    if (req.headers['access-control-request-method']) head['access-control-allow-methods'] = req.headers['access-control-request-method'];
    if (req.method === 'OPTIONS') { res.writeHead(204, head); return res.end(); }
    const parts = []; for await (const c of req) parts.push(c); const raw = Buffer.concat(parts); seen({ method: req.method, url: req.url, raw });
    const send = (status, o) => { res.writeHead(status, { ...head, 'content-type': 'application/json' }); res.end(JSON.stringify(o ?? null)); };
    try {
      if (req.headers.apikey !== KEY) fail(401, 'invalid_credential'); if (raw.length > (url.pathname.startsWith('/auth') ? 1 : 10) * 1048576) fail(413, 'PAYLOAD_TOO_LARGE');
      const body = raw.length ? JSON.parse(raw) : null;
      if (url.pathname.startsWith('/auth/')) {
        const jar = `${req.headers['x-amplifygen3-session'] || ''}; ${req.headers.cookie || ''}`, user = sessions.get(new RegExp(`${COOKIE.replace('.', '\\.')}=([^;]+)`).exec(jar)?.[1]);
        const set = (v) => { head['set-cookie'] = v; head['X-AmplifyGen3-Set-Session'] = JSON.stringify([v]); };
        const enter = (u) => { const token = randomBytes(16).toString('hex'); sessions.set(token, { ...u, token }); set(`${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600000`); return { token, user: out(u) }; };
        const f = auth[`${req.method} ${url.pathname.slice(5)}`] || fail(404, 'NOT_FOUND'); return send(200, await f({ body, user, enter, leave: () => set(`${COOKIE}=; Path=/; Max-Age=0`) }));
      }
      const bearer = (req.headers.authorization || '').replace(/^Bearer /, ''), user = bearer ? sessions.get(bearer.split('.')[2]) || fail(401, 'invalid_credential') : null;
      let r = await rest(req, url, body, user); if (/vnd\.pgrst\.object/.test(req.headers.accept || '')) { if (r.length !== 1) fail(406, 'PGRST116'); r = r[0]; }
      send(req.method === 'POST' && !url.pathname.includes('/rpc/') ? 201 : 200, r);
    } catch (e) { // the backend's own answers: a policy's refusal is a 409, a missing grant a 401 or 403
      const rls = e.code === '42501' && /row-level security/.test(e.message); if (!e.code) console.error(e); send(rls ? 409 : e.status || (e.code === '42501' ? (req.headers.authorization ? 403 : 401) : 400), { code: rls ? 'WRITE_CONFLICT' : e.code || 'ERROR', message: rls ? 'conflict' : e.message, details: null, hint: null });
    }
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return { db, server, url: `http://localhost:${server.address().port}`, admin: (email) => db.query('insert into public.admins select id from auth."user" where email = $1 returning user_id', [email]) };
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const s = await start(+(process.argv[2] || 3001)); console.log(`AMPLIFY_BACKEND_URL=${s.url} AMPLIFY_BACKEND_PUBLISHABLE_KEY=${KEY}\nNothing is kept when this stops. Type an email and press Enter to make that person a checker.`);
  process.stdin.on('data', async (d) => console.log((await s.admin(String(d).trim())).rows.length ? 'done' : 'no such person')); }
