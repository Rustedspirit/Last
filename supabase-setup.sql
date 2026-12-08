-- supabase-setup.sql: the alliance server (Supabase). Run once in the Supabase SQL editor, or Claude runs it
-- through the Supabase connector. Safe to read: it holds no passwords or keys.
--
-- Tables
--   alliances  one row per alliance (today only "Main", id 1). member_can = what members may change:
--              'view' (nothing), 'arena' (their own arena 3v3 only), 'edit' (everything). Admins can always change everything.
--   members    one row per account: in-game name, role admin/member, status pending/active. Made automatically at sign up.
--              The very first account becomes an active admin; everyone after waits for an admin to approve them.
--   snapshots  one row per alliance and date, the same content as the old data/YYYY-MM-DD.json files.
-- Who sees what (enforced here in the database, not only in the app)
--   visitors   only public_snaps(): name, power, kills and power categories. Never arena power or learned names.
--   members    approved accounts read everything of their alliance.
--   writers    admins (and members when member_can='edit') add, change and delete snapshots.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.alliances(
  id bigint generated always as identity primary key,
  name text not null,
  member_can text not null default 'arena' check (member_can in ('view','arena','edit')),
  created_at timestamptz not null default now());
insert into public.alliances(name) select 'Main' where not exists (select 1 from public.alliances);

create table if not exists public.members(
  user_id uuid primary key references auth.users(id) on delete cascade,
  alliance_id bigint not null default 1 references public.alliances(id),
  name text not null check (length(name) between 1 and 30),
  role text not null default 'member' check (role in ('admin','member')),
  status text not null default 'pending' check (status in ('pending','active')),
  created_at timestamptz not null default now());
create unique index if not exists members_name on public.members(alliance_id, lower(name));

create table if not exists public.snapshots(
  alliance_id bigint not null references public.alliances(id),
  date date not null,
  players jsonb not null default '[]',
  log jsonb not null default '[]',
  aliases jsonb,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (alliance_id, date));

-- every change gets a fresh time; the app compares it to know what to download
create or replace function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists snapshots_touch on public.snapshots;
create trigger snapshots_touch before insert or update on public.snapshots for each row execute function public.touch();

-- ---------- who is calling ----------
create or replace function public.is_active(a bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.members where user_id = auth.uid() and alliance_id = a and status = 'active') $$;
create or replace function public.is_admin(a bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.members where user_id = auth.uid() and alliance_id = a and status = 'active' and role = 'admin') $$;
create or replace function public.can_edit(a bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin(a) or (public.is_active(a) and exists(select 1 from public.alliances where id = a and member_can = 'edit')) $$;

-- ---------- row rules ----------
alter table public.alliances enable row level security;
alter table public.members enable row level security;
alter table public.snapshots enable row level security;

drop policy if exists "alliance read" on public.alliances;
create policy "alliance read" on public.alliances for select to authenticated using (public.is_active(id));

drop policy if exists "own or admin read" on public.members;
create policy "own or admin read" on public.members for select to authenticated
  using (user_id = auth.uid() or public.is_admin(alliance_id));

drop policy if exists "members read" on public.snapshots;
create policy "members read" on public.snapshots for select to authenticated using (public.is_active(alliance_id));
drop policy if exists "writers add" on public.snapshots;
create policy "writers add" on public.snapshots for insert to authenticated with check (public.can_edit(alliance_id));
drop policy if exists "writers change" on public.snapshots;
create policy "writers change" on public.snapshots for update to authenticated
  using (public.can_edit(alliance_id)) with check (public.can_edit(alliance_id));
drop policy if exists "writers delete" on public.snapshots;
create policy "writers delete" on public.snapshots for delete to authenticated using (public.can_edit(alliance_id));

revoke all on public.alliances, public.members, public.snapshots from anon;
grant select on public.alliances, public.members to authenticated;
grant select, insert, update, delete on public.snapshots to authenticated;

-- ---------- sign up: make the member row ----------
create or replace function public.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text := left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), 'Player'), 30);
        first boolean := not exists(select 1 from public.members);
begin
  insert into public.members(user_id, alliance_id, name, role, status)
  values (new.id, 1, n, case when first then 'admin' else 'member' end, case when first then 'active' else 'pending' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.on_new_user();

-- ---------- public view for visitors ----------
create or replace function public.public_snaps(a bigint default 1) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('v', 1, 'snaps', coalesce(jsonb_agg(jsonb_build_object(
    'date', s.date,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('name', p->'name', 'power', p->'power', 'kills', p->'kills', 'cats', p->'cats') order by o), '[]')
                from jsonb_array_elements(s.players) with ordinality x(p, o)),
    'log', s.log) order by s.date), '[]'))
  from public.snapshots s where s.alliance_id = a $$;

-- ---------- admin tools ----------
create or replace function public.admin_set(target uuid, new_role text default null, new_status text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  select * into m from public.members where user_id = target;
  if m.user_id is null or not public.is_admin(m.alliance_id) then raise exception 'Only admins can do this'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own account'; end if;
  update public.members set role = coalesce(new_role, role), status = coalesce(new_status, status) where user_id = target;
end $$;

create or replace function public.admin_remove(target uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  select * into m from public.members where user_id = target;
  if m.user_id is null or not public.is_admin(m.alliance_id) then raise exception 'Only admins can do this'; end if;
  if target = auth.uid() then raise exception 'You cannot remove your own account'; end if;
  delete from auth.users where id = target;
end $$;

create or replace function public.admin_reset_password(target uuid, pw text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  select * into m from public.members where user_id = target;
  if m.user_id is null or not public.is_admin(m.alliance_id) then raise exception 'Only admins can do this'; end if;
  if length(coalesce(pw, '')) < 8 then raise exception 'Use at least 8 characters'; end if;
  update auth.users set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')), updated_at = now() where id = target;
end $$;

create or replace function public.admin_member_can(a bigint, v text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin(a) then raise exception 'Only admins can do this'; end if;
  update public.alliances set member_can = v where id = a;
end $$;

-- ---------- a member types their own arena 3v3 (when member_can is 'arena' or 'edit') ----------
-- f = [F1, F2, F3], or null to remove. Only the player whose name matches the account name.
create or replace function public.norm_name(t text) returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(lower(regexp_replace(coalesce(t, ''), '[^[:alnum:]]', '', 'g')), ''), lower(trim(coalesce(t, '')))) $$;

create or replace function public.set_my_arena3v3(d date, f jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare m public.members; s public.snapshots; idx int; p jsonb; tot numeric; what text;
begin
  select * into m from public.members where user_id = auth.uid() and status = 'active';
  if m.user_id is null then raise exception 'Log in first'; end if;
  if m.role <> 'admin' and not exists(select 1 from public.alliances where id = m.alliance_id and member_can in ('arena', 'edit')) then
    raise exception 'Members cannot change arena power'; end if;
  select * into s from public.snapshots where alliance_id = m.alliance_id and date = d for update;
  if s.date is null then raise exception 'No data for that date'; end if;
  select (o - 1)::int into idx from jsonb_array_elements(s.players) with ordinality x(q, o)
    where public.norm_name(q->>'name') = public.norm_name(m.name) limit 1;
  if f is null or jsonb_typeof(f) = 'null' then
    if idx is null then raise exception 'No 3v3 saved for you on this date'; end if;
    p := (s.players->idx) - 'arena3v3' - 'arena3v3f'; what := 'Removed 3v3 for ' || m.name;
  else
    if jsonb_typeof(f) <> 'array' or jsonb_array_length(f) <> 3
       or exists(select 1 from jsonb_array_elements(f) e where jsonb_typeof(e) <> 'number' or (e::text)::numeric < 0) then
      raise exception 'Enter F1, F2 and F3'; end if;
    select sum((e::text)::numeric) into tot from jsonb_array_elements(f) e;
    p := coalesce(s.players->idx, jsonb_build_object('name', m.name, 'power', null, 'kills', null, 'cats', null))
         || jsonb_build_object('arena3v3', tot, 'arena3v3f', f);
    what := 'Set 3v3 for ' || m.name;
  end if;
  update public.snapshots set
    players = case when idx is null then players || jsonb_build_array(p) else jsonb_set(players, array[idx::text], p) end,
    log = (select coalesce(jsonb_agg(e order by o), '[]') from jsonb_array_elements(log || jsonb_build_array(jsonb_build_object(
            'by', m.name, 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'what', what))) with ordinality x(e, o)
           where o > jsonb_array_length(log) + 1 - 30),
    updated_by = m.name
  where alliance_id = m.alliance_id and date = d;
end $$;

-- only signed-in accounts may call the tools; visitors may call public_snaps
revoke execute on all functions in schema public from public, anon;
grant execute on function public.public_snaps(bigint) to anon, authenticated;
grant execute on function public.admin_set(uuid, text, text), public.admin_remove(uuid), public.admin_reset_password(uuid, text),
  public.admin_member_can(bigint, text), public.set_my_arena3v3(date, jsonb),
  public.is_active(bigint), public.is_admin(bigint), public.can_edit(bigint), public.norm_name(text) to authenticated;
