// Turns a private word list into a migration of hashes.   node tools/blocked.mjs < words.txt > migrations/<timestamp>_blocked_words.sql
// One word a line. A leading "?" marks a word that is also a name or a trade ("held", not "refused").
import { createHash } from 'node:crypto'; import fs from 'node:fs';
const rows = new Map(); for (const l of fs.readFileSync(0, 'utf8').split('\n')) { const w = l.trim().toLowerCase().normalize('NFKC'); if (!w) continue; const soft = w[0] === '?'; rows.set(createHash('md5').update(soft ? w.slice(1) : w).digest('hex'), !soft); }
console.log(`-- Hashes of ${rows.size} words, made by tools/blocked.mjs. true = refused, false = a person looks first.\ninsert into private.blocked (hash, hard) values\n${[...rows].sort().map(([h, x]) => `  ('${h}', ${x})`).join(',\n')}\non conflict (hash) do update set hard = excluded.hard;`);
