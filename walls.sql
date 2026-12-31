-- Many boards in one database. Every row carries its board, and Postgres itself keeps boards apart.
create schema private;

create table boards (id uuid primary key default gen_random_uuid(), name text not null);
create table members (
  board_id uuid not null references boards, user_id uuid not null,
  role text not null check (role in ('chair', 'director', 'staff')), primary key (board_id, user_id));
create table meetings (
  id uuid primary key default gen_random_uuid(), board_id uuid not null references boards,
  held_on date not null, packet_sent_on date, unique (id, board_id));
-- (meeting_id, board_id) points at the pair, so minutes can't hang on another board's meeting
create table minutes (
  id uuid primary key default gen_random_uuid(), board_id uuid not null, meeting_id uuid not null,
  body text not null, approved_at timestamptz, unique (meeting_id, board_id), foreign key (meeting_id, board_id) references meetings (id, board_id));
create table motions (
  id uuid primary key default gen_random_uuid(), board_id uuid not null, meeting_id uuid not null,
  text text not null, closed_at timestamptz, unique (id, board_id),
  foreign key (meeting_id, board_id) references meetings (id, board_id));
-- who may vote is settled when the motion is filed, so nobody is added or demoted to swing it
create table voters (
  motion_id uuid not null, board_id uuid not null, user_id uuid not null, primary key (motion_id, user_id),
  foreign key (motion_id, board_id) references motions (id, board_id));
create table recusals (
  motion_id uuid not null, board_id uuid not null, user_id uuid not null, at timestamptz not null default now(), primary key (motion_id, user_id),
  foreign key (motion_id, board_id) references motions (id, board_id));
create table votes (
  motion_id uuid not null, board_id uuid not null, user_id uuid not null, choice text not null check (choice in ('yes', 'no', 'abstain')),
  primary key (motion_id, user_id), foreign key (motion_id, board_id) references motions (id, board_id));
create table finances (id uuid primary key default gen_random_uuid(), board_id uuid not null references boards, month date not null, cash numeric not null);
-- a coach or funder, and the signals this board agreed to share
create table partner_access (partner_id uuid not null, board_id uuid not null references boards, shares text[] not null default '{}', primary key (partner_id, board_id));
create table audit_log (id bigint generated always as identity primary key, board_id uuid not null, at timestamptz not null default now(), actor uuid, action text not null, table_name text not null, before jsonb, after jsonb);

-- who am I on this board? security definer, so the policy on members doesn't call itself
create function private.role_on(board uuid) returns text language sql stable security definer set search_path = '' as
  $$ select role from public.members where board_id = board and user_id = auth.uid() $$;
create function private.two_factor() returns boolean language sql stable set search_path = '' as
  $$ select coalesce(auth.jwt() ->> 'aal' = 'aal2', false) $$;

-- start from nothing: the defaults allow everything, TRUNCATE included, and RLS doesn't stop TRUNCATE
revoke all on all tables in schema public from anon, authenticated;
-- the service key skips RLS, so what must never change is taken from it here
revoke insert, update, delete, truncate on votes, voters, recusals, audit_log from service_role;
grant select on all tables in schema public to authenticated;
grant insert on members, partner_access, meetings, minutes, motions, finances to authenticated;
grant insert (motion_id, board_id, user_id, choice) on votes to authenticated;
grant insert (motion_id, board_id, user_id) on recusals to authenticated;
grant delete on members, partner_access to authenticated;
-- column by column: board_id is in none of these, so a row never changes boards, and a motion keeps its words
grant update (name) on boards to authenticated;
grant update (role) on members to authenticated;
grant update (shares) on partner_access to authenticated;
grant update (held_on, packet_sent_on) on meetings to authenticated;
grant update (body) on minutes to authenticated;
grant update (closed_at) on motions to authenticated;
grant update (month, cash) on finances to authenticated;
grant usage on schema private to authenticated;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy two_factor on %I as restrictive for all to authenticated using ((select private.two_factor())) with check ((select private.two_factor()))', t);
  end loop;
  foreach t in array array['members', 'meetings', 'minutes', 'motions', 'voters', 'recusals', 'votes', 'finances', 'partner_access'] loop
    execute format('create policy members_read on %I for select to authenticated using (private.role_on(board_id) is not null)', t);
  end loop;
  foreach t in array array['meetings', 'finances'] loop
    execute format('create policy office_adds on %I for insert to authenticated with check (private.role_on(board_id) in (''chair'', ''staff''))', t);
  end loop;
end $$;

create policy members_read on boards for select to authenticated using (private.role_on(id) is not null);
create policy chair_renames on boards for update to authenticated using (private.role_on(id) = 'chair') with check (private.role_on(id) = 'chair');

create policy chair_adds on members for insert to authenticated with check (private.role_on(board_id) = 'chair');
create policy chair_edits on members for update to authenticated using (private.role_on(board_id) = 'chair') with check (private.role_on(board_id) = 'chair');
create policy chair_removes on members for delete to authenticated using (private.role_on(board_id) = 'chair');

create policy office_edits on finances for update to authenticated using (private.role_on(board_id) in ('chair', 'staff')) with check (private.role_on(board_id) in ('chair', 'staff'));
-- once the minutes are approved, the meeting keeps its dates
create policy office_edits on meetings for update to authenticated
  using (private.role_on(board_id) in ('chair', 'staff') and not exists (select 1 from minutes n where n.meeting_id = meetings.id and n.approved_at is not null))
  with check (private.role_on(board_id) in ('chair', 'staff'));

-- a motion opens once and closes once
create policy office_adds on motions for insert to authenticated with check (private.role_on(board_id) in ('chair', 'staff') and closed_at is null);
create policy office_closes on motions for update to authenticated using (private.role_on(board_id) in ('chair', 'staff') and closed_at is null) with check (private.role_on(board_id) in ('chair', 'staff'));

-- staff write minutes, only the chair approves them, and approved minutes don't change
create policy office_adds on minutes for insert to authenticated with check (private.role_on(board_id) in ('chair', 'staff') and approved_at is null);
create policy office_edits on minutes for update to authenticated
  using (private.role_on(board_id) in ('chair', 'staff') and approved_at is null)
  with check (private.role_on(board_id) in ('chair', 'staff') and approved_at is null);

-- the chair approves the text they have on screen. If someone changed it meanwhile, nothing is approved
create function approve_minutes(minutes_id uuid, text_i_read text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.minutes n set approved_at = now()
  where n.id = minutes_id and n.approved_at is null and n.body = text_i_read
    and private.two_factor() and private.role_on(n.board_id) = 'chair';
  if not found then raise exception 'not approved: the text changed, it was approved before, or you are not the chair'; end if;
  return true;
end $$;

-- one vote, your own, if you were on the roll when the motion was filed and you're still on the board
create policy own_vote on votes for insert to authenticated with check (
  user_id = (select auth.uid()) and private.role_on(board_id) is not null
  and exists (select 1 from voters w where w.motion_id = votes.motion_id and w.user_id = votes.user_id));
create policy own_recusal on recusals for insert to authenticated with check (
  user_id = (select auth.uid()) and private.role_on(board_id) is not null
  and exists (select 1 from voters w where w.motion_id = recusals.motion_id and w.user_id = recusals.user_id));

-- voting and stepping aside at the same moment: both wait for the motion's row, and the second one sees the first
create function private.one_at_a_time() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- triggers run before RLS, so an outsider has to get the same answer for a real motion and a made-up one
  if auth.uid() is not null and private.role_on(new.board_id) is null then raise exception 'you are not on this board'; end if;
  perform 1 from public.motions m where m.id = new.motion_id and m.board_id = new.board_id and m.closed_at is null for no key update;
  if not found then raise exception 'this motion is not open'; end if;
  if tg_table_name = 'votes' then
    perform 1 from public.recusals r where r.motion_id = new.motion_id and r.user_id = new.user_id;
    if found then raise exception 'you stepped aside on this motion'; end if;
  else
    perform 1 from public.votes v where v.motion_id = new.motion_id and v.user_id = new.user_id;
    if found then raise exception 'you already voted on this motion'; end if;
  end if;
  return new;
end $$;
create trigger one_at_a_time before insert on votes for each row execute function private.one_at_a_time();
create trigger one_at_a_time before insert on recusals for each row execute function private.one_at_a_time();

create function private.enrol() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.voters select new.id, new.board_id, m.user_id from public.members m where m.board_id = new.board_id and m.role in ('chair', 'director');
  return null;
end $$;
create trigger enrol after insert on motions for each row execute function private.enrol();

-- dates people are judged by come from the server's clock, not from the form
create function private.stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name = 'motions' then
    if new.closed_at is not null then new.closed_at := now(); end if;
  elsif new.packet_sent_on is not null and (tg_op = 'INSERT' or new.packet_sent_on is distinct from old.packet_sent_on) then
    new.packet_sent_on := current_date;
  end if;
  return new;
end $$;
create trigger stamp before insert or update on motions for each row execute function private.stamp();
create trigger stamp before insert or update on meetings for each row execute function private.stamp();

-- directors read the log too, so a chair can't be the only witness
create policy board_reads on audit_log for select to authenticated using (private.role_on(board_id) in ('chair', 'director'));
create policy chair_adds on partner_access for insert to authenticated with check (private.role_on(board_id) = 'chair');
create policy chair_edits on partner_access for update to authenticated using (private.role_on(board_id) = 'chair') with check (private.role_on(board_id) = 'chair');
create policy chair_removes on partner_access for delete to authenticated using (private.role_on(board_id) = 'chair');

-- the only door for partners: numbers, and only the ones the board ticked
create function partner_summary() returns table (board_id uuid, board text, packets_on_time numeric, minutes_approved numeric)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name,
    case when 'packets' = any (a.shares) then (select round(100.0 * count(*) filter (where m.packet_sent_on <= m.held_on - 7) / nullif(count(*), 0)) from public.meetings m where m.board_id = b.id) end,
    case when 'minutes' = any (a.shares) then (select round(100.0 * count(n.approved_at) / nullif(count(*), 0)) from public.meetings m left join public.minutes n on n.meeting_id = m.id where m.board_id = b.id) end
  from public.partner_access a join public.boards b on b.id = a.board_id
  where a.partner_id = auth.uid() and private.two_factor() and a.shares <> '{}'
$$;
revoke all on function partner_summary(), approve_minutes(uuid, text) from public, anon;
grant execute on function partner_summary(), approve_minutes(uuid, text) to authenticated;

-- every change leaves a line, and nobody who signs in can edit it, the service key included
create function private.log() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); begin
  insert into public.audit_log (board_id, actor, action, table_name, before, after)
  values (coalesce(r ->> 'board_id', r ->> 'id')::uuid, auth.uid(), tg_op, tg_table_name, case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null; end $$;
do $$ declare t text; begin
  foreach t in array array['boards', 'members', 'meetings', 'minutes', 'motions', 'recusals', 'votes', 'finances', 'partner_access'] loop
    execute format('create trigger log after insert or update or delete on %I for each row execute function private.log()', t);
  end loop; end $$;
