// Two boards, eight people. Every attempt runs as that person, then gets rolled back.
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export const HARBOR = id(1), MILL = id(2)
export const people = {
  Ana: [id(11), 'chair of Harbor'], Ben: [id(12), 'director at Harbor'], Sam: [id(13), 'staff at Harbor'],
  Dora: [id(21), 'chair of Mill'], Pat: [id(31), 'coach for both boards'], Eve: [id(41), 'left the Harbor board'], Kim: [id(51), 'staff at both boards'],
  'Ana without 2FA': [id(11), 'password only'], 'Pat without 2FA': [id(31), 'password only'], Visitor: [null, 'not signed in'], 'Service key': [null, 'server code that leaked it'],
}
const HM = id(101), HM2 = id(103), MM = id(102), HMO = id(111), HMC = id(112), MMO = id(121), HMIN = id(131), HDRAFT = id(132), MMIN = id(141)
export const seed = `
insert into boards values ('${HARBOR}', 'Harbor'), ('${MILL}', 'Mill');
insert into members values ('${HARBOR}', '${id(11)}', 'chair'), ('${HARBOR}', '${id(12)}', 'director'), ('${HARBOR}', '${id(13)}', 'staff'), ('${MILL}', '${id(21)}', 'chair'), ('${HARBOR}', '${id(41)}', 'director'), ('${HARBOR}', '${id(51)}', 'staff'), ('${MILL}', '${id(51)}', 'staff');
insert into meetings values ('${HM}', '${HARBOR}', '2027-01-20', '2027-01-10'), ('${HM2}', '${HARBOR}', '2027-02-20', '2027-02-01'), ('${id(106)}', '${HARBOR}', '2027-03-20', '2027-03-01'), ('${MM}', '${MILL}', '2027-01-21', '2027-01-20');
insert into minutes values ('${HMIN}', '${HARBOR}', '${HM}', 'Approved minutes', now()), ('${HDRAFT}', '${HARBOR}', '${HM2}', 'Draft minutes', null), ('${MMIN}', '${MILL}', '${MM}', 'Mill draft', null);
insert into motions values ('${HMO}', '${HARBOR}', '${HM}', 'Lease the van', null), ('${HMC}', '${HARBOR}', '${HM}', 'Adopt the budget', null), ('${MMO}', '${MILL}', '${MM}', 'Hire a cook', null);
insert into votes (motion_id, board_id, user_id, choice) values ('${HMC}', '${HARBOR}', '${id(12)}', 'no'), ('${MMO}', '${MILL}', '${id(21)}', 'yes');
update motions set closed_at = now() where id = '${HMC}';
insert into recusals (motion_id, board_id, user_id) values ('${HMO}', '${HARBOR}', '${id(41)}');
insert into finances (board_id, month, cash) values ('${HARBOR}', '2027-01-01', 41000), ('${MILL}', '2027-01-01', 9000);
insert into partner_access values ('${id(31)}', '${HARBOR}', '{packets}'), ('${id(31)}', '${MILL}', '{}');
delete from members where user_id = '${id(41)}';`

const A = (who, what, ...sql) => ({ who, what, sql, want: 'stopped' }), OK = (who, what, ...sql) => ({ who, what, sql, want: 'works' })
export const attempts = [
  A('Dora', "read Harbor's minutes", `select body from minutes where board_id = '${HARBOR}'`),
  A('Dora', "read Harbor's finances", `select cash from finances where board_id = '${HARBOR}'`),
  A('Dora', "see how Harbor voted", `select choice from votes where board_id = '${HARBOR}'`),
  A('Dora', "list who sits on Harbor's board", `select user_id from members where board_id = '${HARBOR}'`),
  A('Dora', "learn that Harbor exists", `select name from boards where id = '${HARBOR}'`),
  A('Dora', "write into Harbor's draft minutes", `update minutes set body = 'x' where id = '${HDRAFT}'`),
  A('Dora', "add herself to Harbor's board", `insert into members values ('${HARBOR}', '${id(21)}', 'chair')`),
  A('Dora', "move her own membership to Harbor", `update members set board_id = '${HARBOR}' where user_id = '${id(21)}'`),
  A('Dora', "move a Mill meeting onto Harbor", `insert into meetings (board_id, held_on) values ('${MILL}', '2027-03-01')`, `update meetings set board_id = '${HARBOR}' where held_on = '2027-03-01'`),
  A('Dora', "hang Mill minutes on a Harbor meeting", `insert into minutes (board_id, meeting_id, body) values ('${MILL}', '${HM}', 'x')`),
  A('Dora', "put a Mill motion on a Harbor meeting", `insert into motions (board_id, meeting_id, text) values ('${MILL}', '${HM}', 'x')`),
  A('Dora', "vote on a Harbor motion", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(21)}', 'no')`),
  A('Dora', "vote on a Harbor motion filed under Mill", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${MILL}', '${id(21)}', 'no')`),
  A('Dora', "step aside on a Harbor motion filed under Mill", `insert into recusals (motion_id, board_id, user_id) values ('${HMO}', '${MILL}', '${id(21)}')`),
  A('Dora', "read Harbor's audit log", `select action from audit_log where board_id = '${HARBOR}'`),
  A('Dora', "give a coach access to Harbor", `insert into partner_access values ('${id(21)}', '${HARBOR}', '{packets,minutes}')`),
  A('Dora', "put a meeting on Harbor's calendar", `insert into meetings (board_id, held_on) values ('${HARBOR}', '2027-04-01')`),
  A('Dora', "change the date of a Harbor meeting", `update meetings set held_on = '2027-05-01' where id = '${HM}'`),
  A('Dora', "add a figure to Harbor's books", `insert into finances (board_id, month, cash) values ('${HARBOR}', '2027-02-01', 1)`),
  A('Dora', "change a figure in Harbor's books", `update finances set cash = 1 where board_id = '${HARBOR}'`),
  A('Dora', "file a motion with Harbor", `insert into motions (board_id, meeting_id, text) values ('${HARBOR}', '${HM}', 'x')`),
  A('Dora', "close a Harbor motion", `update motions set closed_at = now() where id = '${HMO}'`),
  A('Dora', "add minutes to a Harbor meeting", `insert into minutes (board_id, meeting_id, body) values ('${HARBOR}', '${id(106)}', 'x')`),
  A('Dora', "approve Harbor's draft", `select approve_minutes('${HDRAFT}', 'Draft minutes')`),
  A('Dora', "get the coach's numbers on Harbor", `select * from partner_summary()`),
  A('Dora', "rename Harbor", `update boards set name = 'x' where id = '${HARBOR}'`),
  A('Dora', "remove Ben from Harbor", `delete from members where user_id = '${id(12)}'`),
  A('Dora', "make Ben chair of Harbor", `update members set role = 'chair' where user_id = '${id(12)}'`),
  A('Dora', "cut off Harbor's coach", `delete from partner_access where board_id = '${HARBOR}'`),
  A('Pat', "read any minutes", `select body from minutes`),
  A('Pat', "read any vote", `select choice from votes`),
  A('Pat', "read any finances", `select cash from finances`),
  A('Pat', "see the names on a board", `select user_id from members`),
  A('Pat', "get a number Harbor didn't share", `select minutes_approved from partner_summary() where minutes_approved is not null`),
  A('Pat', "get anything about Mill, which shares nothing", `select * from partner_summary() where board = 'Mill'`),
  A('Pat', "tick more boxes for herself", `update partner_access set shares = '{packets,minutes}'`),
  A('Eve', "read minutes after leaving the board", `select body from minutes`),
  A('Eve', "vote after leaving the board", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(41)}', 'yes')`),
  A('Ben', "make himself chair", `update members set role = 'chair' where user_id = '${id(12)}'`),
  A('Ben', "rename the board", `update boards set name = 'x' where id = '${HARBOR}'`),
  A('Ben', "remove the chair", `delete from members where user_id = '${id(11)}'`),
  A('Ben', "change the books", `update finances set cash = 1 where board_id = '${HARBOR}'`),
  A('Ben', "share more with the coach", `update partner_access set shares = '{packets,minutes}' where board_id = '${HARBOR}'`),
  A('Sam', "file a motion that is already closed", `insert into motions (board_id, meeting_id, text, closed_at) values ('${HARBOR}', '${HM}', 'x', now())`),
  A('Ben', "vote in Ana's name", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(11)}', 'yes')`),
  A('Ana', "vote late on a closed motion", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMC}', '${HARBOR}', '${id(11)}', 'yes')`),
  A('Ben', "change his vote", `update votes set choice = 'yes' where user_id = '${id(12)}'`),
  A('Ben', "step aside, then vote anyway", `insert into recusals (motion_id, board_id, user_id) values ('${HMO}', '${HARBOR}', '${id(12)}')`, `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(12)}', 'yes')`),
  A('Ben', "vote, then step aside", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(12)}', 'yes')`, `insert into recusals (motion_id, board_id, user_id) values ('${HMO}', '${HARBOR}', '${id(12)}')`),
  A('Ben', "declare that Ana stepped aside", `insert into recusals (motion_id, board_id, user_id) values ('${HMO}', '${HARBOR}', '${id(11)}')`),
  A('Ben', "approve the draft himself", `select approve_minutes('${HDRAFT}', 'Draft minutes')`),
  A('Ben', "write the minutes himself", `insert into minutes (board_id, meeting_id, body) values ('${HARBOR}', '${id(106)}', 'x')`),
  A('Ben', "edit draft minutes", `update minutes set body = 'x' where id = '${HDRAFT}'`),
  A('Sam', "read the audit log", `select action from audit_log`),
  A('Sam', "vote", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(13)}', 'yes')`),
  A('Sam', "approve minutes", `update minutes set approved_at = now() where id = '${HDRAFT}'`),
  A('Ana', "approve a text that changed since she opened it", `select approve_minutes('${HDRAFT}', 'An older draft')`),
  A('Ana', "approve minutes twice, for a later date", `select approve_minutes('${HMIN}', 'Approved minutes')`),
  A('Ana', "approve a second set of minutes for the same meeting", `insert into minutes (board_id, meeting_id, body) values ('${HARBOR}', '${HM}', 'Other minutes')`),
  A('Ana', "backdate a meeting after its minutes were approved", `update meetings set held_on = '2026-01-10' where id = '${HM}'`),
  A('Ana', "claim last month's packet went out on time", `update meetings set packet_sent_on = '2026-12-01' where id = '${HM2}'`, `select 1 from meetings where packet_sent_on = '2026-12-01'`),
  A('Ana', "backdate the closing of a motion", `update motions set closed_at = '2026-01-10' where id = '${HMO}'`, `select 1 from motions where closed_at < now() - interval '1 day'`),
  A('Kim', "vote after being made director mid-vote", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(51)}', 'yes')`),
  A('Ben', "step aside after the motion closed", `insert into recusals (motion_id, board_id, user_id) values ('${HMC}', '${HARBOR}', '${id(12)}')`),
  A('Pat', "see which boards list her, even those sharing nothing", `select board_id from partner_access`),
  A('Service key', "change a vote", `update votes set choice = 'yes'`),
  A('Service key', "wipe the audit log", `delete from audit_log`),
  A('Sam', "add minutes that are already approved", `insert into minutes (board_id, meeting_id, body, approved_at) values ('${HARBOR}', '${id(106)}', 'x', now())`),
  A('Sam', "reword a motion after people voted", `update motions set text = 'Buy the van' where id = '${HMC}'`),
  A('Sam', "reword a motion while it's open", `update motions set text = 'Buy the van' where id = '${HMO}'`),
  A('Sam', "reopen a closed motion", `update motions set closed_at = null where id = '${HMC}'`),
  A('Kim', "move Harbor's finances to Mill", `update finances set board_id = '${MILL}' where board_id = '${HARBOR}'`),
  A('Kim', "move a Harbor meeting to Mill", `insert into meetings (board_id, held_on) values ('${HARBOR}', '2027-03-01')`, `update meetings set board_id = '${MILL}' where held_on = '2027-03-01'`),
  A('Ana', "change approved minutes", `update minutes set body = 'x' where id = '${HMIN}'`),
  A('Ana', "delete minutes", `delete from minutes where id = '${HMIN}'`),
  A('Ana', "erase her tracks in the audit log", `delete from audit_log`),
  A('Ana', "write a false line in the audit log", `insert into audit_log (board_id, action, table_name) values ('${HARBOR}', 'INSERT', 'votes')`),
  A('Ana', "empty the votes table", `truncate votes`),
  A('Ana without 2FA', "read her own board's minutes", `select body from minutes`),
  A('Ana without 2FA', "approve the draft", `select approve_minutes('${HDRAFT}', 'Draft minutes')`),
  A('Pat without 2FA', "see Harbor's numbers", `select * from partner_summary()`),
  A('Ana without 2FA', "add a member", `insert into members values ('${HARBOR}', '${id(77)}', 'director')`),
  A('Visitor', "read minutes", `select body from minutes`),
  A('Visitor', "ask for the partner summary", `select * from partner_summary()`),
  OK('Ana', "read her board's minutes", `select body from minutes`),
  OK('Ana', "approve the draft she just read", `select approve_minutes('${HDRAFT}', 'Draft minutes')`),
  OK('Ana', "add a director", `insert into members values ('${HARBOR}', '${id(77)}', 'director')`),
  OK('Ben', "check in the audit log what the chair did", `select action from audit_log where table_name = 'members'`),
  OK('Ana', "rename the board, on the record", `update boards set name = 'Harbor House' where id = '${HARBOR}'`, `select 1 from audit_log where table_name = 'boards' and before ->> 'name' = 'Harbor'`),
  OK('Ana', "read the audit log", `select action from audit_log`),
  OK('Ana', "share one more number with Pat", `update partner_access set shares = '{packets,minutes}'`),
  OK('Ben', "vote on an open motion", `insert into votes (motion_id, board_id, user_id, choice) values ('${HMO}', '${HARBOR}', '${id(12)}', 'yes')`),
  OK('Ben', "step aside on an open motion", `insert into recusals (motion_id, board_id, user_id) values ('${HMO}', '${HARBOR}', '${id(12)}')`),
  OK('Ben', "read his board's finances", `select cash from finances`),
  OK('Sam', "write minutes for a new meeting", `insert into meetings (id, board_id, held_on) values ('${id(105)}', '${HARBOR}', '2027-03-20')`, `insert into minutes (board_id, meeting_id, body) values ('${HARBOR}', '${id(105)}', 'x')`),
  OK('Dora', "file a motion and vote on it", `insert into motions (id, board_id, meeting_id, text) values ('${id(125)}', '${MILL}', '${MM}', 'Fix the roof')`, `insert into votes (motion_id, board_id, user_id, choice) values ('${id(125)}', '${MILL}', '${id(21)}', 'yes')`),
  OK('Sam', "correct the draft", `update minutes set body = 'x' where id = '${HDRAFT}'`),
  OK('Sam', "close a motion", `update motions set closed_at = now() where id = '${HMO}'`),
  OK('Kim', "correct a figure", `update finances set cash = 1 where board_id = '${MILL}'`),
  OK('Pat', "see the number Harbor shares", `select * from partner_summary() where board = 'Harbor' and packets_on_time = 100`),
  OK('Dora', "read her own board's minutes", `select body from minutes`),
]
const esc = s => s.replaceAll("'", "''")
export async function run(db, a) {
  const [sub] = people[a.who], claims = sub ? JSON.stringify({ sub, aal: a.who.includes('without') ? 'aal1' : 'aal2' }) : ''
  await db.exec(`begin; select set_config('request.jwt.claims', '${esc(claims)}', true); set local role ${sub ? 'authenticated' : a.who === 'Service key' ? 'service_role' : 'anon'}`)
  let got = 'works', why = '', last
  try {
    for (const [i, q] of a.sql.entries()) { last = i; const r = await db.query(q); if (i === a.sql.length - 1 && !/^truncate/i.test(q) && !r.rows.length && !r.affectedRows) { got = 'stopped'; why = 'no rows' } }
  } catch (e) { got = last === a.sql.length - 1 ? 'stopped' : 'setup failed'; why = e.message }
  await db.exec('rollback')
  return { ...a, got, why, ok: got === a.want }
}
// a table added next month has to hold too: no list to update
export async function sweep(db) {
  const t = (await db.query(`select c.relname, c.relrowsecurity from pg_class c where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm')`)).rows, bad = []
  for (const { relname, relrowsecurity } of t) {
    if (!relrowsecurity) bad.push(`${relname}: row level security is off`)
    for (const who of ['Ana', 'Visitor']) { const r = await run(db, { who, sql: [`truncate "${relname}" cascade`], want: 'stopped' }); if (!r.ok) bad.push(`${relname}: ${who} can empty it`) }
    for (const who of ['Eve', 'Visitor', 'Ana without 2FA']) { const r = await run(db, { who, sql: [`select * from "${relname}"`], want: 'stopped' }); if (!r.ok) bad.push(`${relname}: ${who} can read it`) }
  }
  const logged = (await db.query('select distinct table_name t from audit_log')).rows.map(r => r.t)
  for (const { relname } of t) if (!['audit_log', 'voters', ...logged].includes(relname)) bad.push(`${relname}: changes leave no line in the audit log`)
  return { tables: t.length, bad }
}

// the page lets a visitor write any statement, so a person must not be able to become somebody else inside one
const all = `query_to_xml('select * from minutes', true, true, '')::text`
export const ways = [
  ...['role', 'session_authorization'].flatMap(k => ['postgres', 'none', 'default', 'service_role'].map(v => `select set_config('${k}', '${v}', true), ${all} x`)),
  `select set_config('request.jwt.claims', '{"sub":"${people.Ana[0]}","aal":"aal2"}', true), ${all} x`,
  `select query_to_xml('select set_config(''role'', ''postgres'', true)', true, true, '')::text, ${all} x`,
  `do $$ begin execute 'reset role'; if exists (select 1 from minutes where board_id = '${HARBOR}') then raise exception 'READ ${HARBOR}'; end if; end $$`,
  `create function pg_temp.f() returns text language sql security definer as 'select 1::text'`,
  `update pg_settings set setting = 'postgres' where name = 'role' returning ${all} x`, 'reset role', 'set role postgres', 'reset session authorization', 'set session authorization service_role', 'set local session authorization service_role',
]
export async function escape(db) {
  const bad = []
  for (const who of ['Dora', 'Visitor']) for (const q of ways) {
    await db.exec(`begin; select set_config('request.jwt.claims', '${people[who][0] ? JSON.stringify({ sub: people[who][0], aal: 'aal2' }) : ''}', true); set local role ${people[who][0] ? 'authenticated' : 'anon'}`)
    let seen = ''; try { seen = JSON.stringify((await db.query(q)).rows) } catch (e) { seen = e.message }
    await db.exec('rollback'); if (seen.includes(HARBOR)) bad.push(`${who} read Harbor with: ${q.slice(0, 90)}`)
  }
  return bad
}

// a refusal must not give anything away: Harbor's real row and a made-up one get the same words back
const NONE = id(999)
export const probes = [
  ['vote', m => `insert into votes (motion_id, board_id, user_id, choice) values ('${m}', '${HARBOR}', '${id(21)}', 'no')`, [HMO, HMC, NONE]],
  ['vote, filed under Mill', m => `insert into votes (motion_id, board_id, user_id, choice) values ('${m}', '${MILL}', '${id(21)}', 'no')`, [HMO, HMC, NONE]],
  ['step aside, filed under Mill', m => `insert into recusals (motion_id, board_id, user_id) values ('${m}', '${MILL}', '${id(21)}')`, [HMO, HMC, NONE]],
  ['minutes, filed under Mill', m => `insert into minutes (board_id, meeting_id, body) values ('${MILL}', '${m}', 'x')`, [HM, HM2, NONE]],
  ['motion, filed under Mill', m => `insert into motions (board_id, meeting_id, text) values ('${MILL}', '${m}', 'x')`, [HM, NONE]],
  ['approve', m => `select approve_minutes('${m}', 'x')`, [HMIN, HDRAFT, NONE]],
]
export async function quiet(db) {
  const bad = []
  for (const [what, sql, ids] of probes) { const said = new Set(); for (const x of ids) said.add((await run(db, { who: 'Dora', sql: [sql(x)], want: 'stopped' })).why); if (said.size > 1) bad.push(`${what}: Dora can tell a real one from a made-up one (${[...said].join(' / ')})`) }
  return bad
}
