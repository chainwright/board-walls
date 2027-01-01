import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { attempts, escape, probes, quiet, run, seed, sweep, ways } from './attempts.mjs'
const f = n => readFileSync(new URL(n, import.meta.url), 'utf8')
const db = new PGlite(); await db.exec(f('stub.sql') + f('walls.sql') + seed)
let bad = 0
for (const a of attempts) { const r = await run(db, a); if (!r.ok) { bad++; console.log(`WRONG  ${r.who} tried to ${r.what}: ${r.got}, wanted ${r.want} (${r.why})`) } else if (process.argv[2]) console.log(`${r.got.padEnd(8)} ${r.who}: ${r.what} [${r.why.slice(0, 80)}]`) }
const s = await sweep(db); s.bad.push(...await quiet(db), ...await escape(db)); s.bad.forEach(b => console.log('WRONG ', b))
const stop = attempts.filter(a => a.want === 'stopped').length
console.log(`${attempts.length - bad} of ${attempts.length} as expected (${stop} must be stopped, ${attempts.length - stop} must work), ${s.tables} tables swept, ${probes.length} refusals compared, ${ways.length} ways to become somebody else tried, ${s.bad.length} open`)
process.exit(bad || s.bad.length ? 1 : 0)
