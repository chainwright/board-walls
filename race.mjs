// Two requests at the same moment need a real server with two connections: DATABASE_URL=... node race.mjs (an empty database)
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { HARBOR, people, seed } from './attempts.mjs'
const f = n => readFileSync(new URL(n, import.meta.url), 'utf8')
const url = process.env.DATABASE_URL, conn = async () => { const c = new pg.Client({ connectionString: url }); await c.connect(); return c }
const admin = await conn()
await admin.query(f('stub.sql').replace('nologin bypassrls', 'nologin') + f(process.argv[2] ?? 'walls.sql')); await admin.query('grant authenticated to current_user'); await admin.query(seed)
const as = async (c, who, q) => { await c.query('begin'); await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: people[who][0], aal: 'aal2' })]); await c.query('set local role authenticated'); return c.query(q).then(() => 'ok', e => e.message) }
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, Ben = people.Ben[0]
const vote = m => `insert into votes (motion_id, board_id, user_id, choice) values ('${m}', '${HARBOR}', '${Ben}', 'yes')`, aside = m => `insert into recusals (motion_id, board_id, user_id) values ('${m}', '${HARBOR}', '${Ben}')`, close = m => `update motions set closed_at = now() where id = '${m}'`
const a = await conn(), b = await conn(), wait = ms => new Promise(r => setTimeout(r, ms))
let bad = 0, n = 200
for (const [name, w1, q1, w2, q2] of [['Ben votes, and steps aside before the vote is saved', 'Ben', vote, 'Ben', aside], ['Ben steps aside, and votes before that is saved', 'Ben', aside, 'Ben', vote], ['Sam closes the motion, and Ben votes before that is saved', 'Sam', close, 'Ben', vote]]) {
  const m = id(++n); await admin.query(`insert into motions (id, board_id, meeting_id, text) values ('${m}', '${HARBOR}', '${id(101)}', 'x')`)
  const r1 = await as(a, w1, q1(m)); let done = false; const second = as(b, w2, q2(m)).then(r => (done = true, r)); await wait(400); const waited = !done
  await a.query(r1 === 'ok' ? 'commit' : 'rollback'); const r2 = await second; await b.query(r2 === 'ok' ? 'commit' : 'rollback')
  const both = r1 === 'ok' && r2 === 'ok'; bad += both || r1 !== 'ok'; console.log(`${both ? 'WRONG  ' : 'stopped'}  ${name}. First: ${r1}. Second${waited ? ', after waiting' : ''}: ${r2}`)
}
await Promise.all([a.end(), b.end(), admin.end()]); process.exit(bad ? 1 : 0)
