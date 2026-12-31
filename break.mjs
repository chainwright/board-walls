// Take out one wall at a time. If the attempts still pass, they are missing something.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { attempts, quiet, run, seed, sweep } from './attempts.mjs'
const f = n => readFileSync(new URL(n, import.meta.url), 'utf8'), walls = f('walls.sql'), show = process.argv[2]
const fresh = async (extra = '') => { const db = new PGlite(); await db.exec(f('stub.sql') + walls + extra + seed); return db }
const base = await fresh(), rows = async q => (await base.query(q)).rows
const tables = (await rows(`select tablename t from pg_tables where schemaname = 'public'`)).map(r => r.t), cuts = []
const openReads = t => `alter table ${t} disable row level security;`
for (const { t, p, qual, with_check } of await rows(`select tablename t, policyname p, qual, with_check from pg_policies where schemaname = 'public'`)) {
  if (p === 'two_factor') { cuts.push([`${t}: no two-factor rule`, `drop policy two_factor on ${t};`]); continue }
  // the wall in front of a policy: the other half of it, the read rule on the same table, and the column grants
  const read = (await rows(`select policyname p from pg_policies where tablename = '${t}' and cmd = 'SELECT'`)).map(r => `alter policy ${r.p} on ${t} using (true);`).join('') + `grant all on ${t} to authenticated;`
  if (qual) cuts.push([`${t}.${p}: using (true)`, `alter policy ${p} on ${t} using (true);`, read + (with_check ? `alter policy ${p} on ${t} with check (true);` : '')])
  if (with_check) cuts.push([`${t}.${p}: with check (true)`, `alter policy ${p} on ${t} with check (true);`, read + (qual ? `alter policy ${p} on ${t} using (true);` : '')])
}
for (const t of tables) cuts.push([`${t}: row level security off`, openReads(t)], [`${t}: all rights granted back`, `grant all on ${t} to authenticated, anon;`, openReads(t)])
for (const { t, g } of await rows(`select tgrelid::regclass::text t, tgname g from pg_trigger where not tgisinternal`)) cuts.push([`${t}: no ${g} trigger`, `drop trigger ${g} on ${t};`])
const fn = name => walls.match(new RegExp(`create function ${name.replace('.', '\\.')}\\([\\s\\S]*?\\$\\$[\\s\\S]*?\\$\\$( language.*)?;?`))[0].replace('create function', 'create or replace function') + ';'
const edit = (name, from, to, front) => { const a = fn(name), b = a.replaceAll(from, to); if (a === b) throw Error(`${name}: nothing to cut`); cuts.push([`${name}: without ${String(from).slice(0, 60)}`, b, front]) }
edit('partner_summary', /case when '\w+' = any \(a\.shares\) then/g, 'case when true then'); edit('partner_summary', " and a.shares <> '{}'", ''); edit('partner_summary', ' and private.two_factor()', ''); edit('partner_summary', 'a.partner_id = auth.uid()', 'true')
edit('approve_minutes', ' and n.body = text_i_read', ''); edit('approve_minutes', "private.role_on(n.board_id) = 'chair'", 'true'); edit('approve_minutes', 'private.two_factor() and ', ''); edit('approve_minutes', ' and n.approved_at is null', '')
edit('private.one_at_a_time', ' and m.closed_at is null', ''); edit('private.one_at_a_time', /if auth.uid\(\) is not null and private.role_on.*\n/g, '\n')
for (const r of await rows(`select conrelid::regclass::text t, conname c from pg_constraint where contype = 'f' and array_length(conkey, 1) = 2 and conrelid <> 'voters'::regclass`)) cuts.push([`${r.t}: ${r.c} gone`, `alter table ${r.t} drop constraint ${r.c};`, { votes: 'drop trigger one_at_a_time on votes; alter policy own_vote on votes with check (true);', recusals: 'drop trigger one_at_a_time on recusals; alter policy own_recusal on recusals with check (true);' }[r.t]])
cuts.push(['one set of minutes per meeting', 'alter table minutes drop constraint minutes_meeting_id_board_id_key;'], ['votes open to the service key', 'grant all on votes, audit_log to service_role;'], ['a new table without rules', 'create table notes (board_id uuid, body text); insert into notes values (null, 1);'])
await base.close()
const wrong = async sql => { const db = await fresh(sql); let n = 0; for (const a of attempts) if (!(await run(db, a)).ok) n++; const rest = (await sweep(db)).bad.length + (await quiet(db)).length; await db.close(); return [n, rest] }
const tally = { alone: 0, second: 0, missed: 0 }, q = [...cuts]
const one = async ([name, cut, front]) => {
  if ((await wrong(cut)).some(Boolean)) return tally.alone++
  const both = front && await wrong(front + cut), only = front && await wrong(front)
  if (front && both.some((n, i) => n > only[i])) { tally.second++; if (show) console.log('behind another wall:', name) } else { tally.missed++; console.log('MISSED ', name) } }
await Promise.all([1, 2, 3, 4].map(async () => { while (q.length) await one(q.shift()) }))
console.log(`${cuts.length} walls: ${tally.alone} noticed at once, ${tally.second} once the wall in front is gone too, ${tally.missed} missed`)
process.exit(tally.missed ? 1 : 0)
