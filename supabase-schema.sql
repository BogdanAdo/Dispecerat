-- Run this once in Supabase SQL Editor.
create table if not exists public.port_control_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('dispatcher', 'pilot'))
);

alter table public.port_control_roles enable row level security;
revoke all on public.port_control_roles from anon, authenticated;

create or replace function public.current_port_control_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.role from public.port_control_roles as r where r.user_id = auth.uid()
$$;
revoke all on function public.current_port_control_role() from public, anon;
grant execute on function public.current_port_control_role() to authenticated;

create table if not exists public.port_control_state (
  id text primary key check (id = 'main'),
  payload jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.port_control_state enable row level security;
revoke all on public.port_control_state from anon;
grant select on public.port_control_state to authenticated;
drop policy if exists "port control members can read state" on public.port_control_state;
create policy "port control members can read state"
  on public.port_control_state for select to authenticated
  using (public.current_port_control_role() in ('dispatcher', 'pilot'));

create or replace function public.save_dispatch_state(p_payload jsonb, p_expected_revision bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_revision bigint;
  saved_payload jsonb;
begin
  if auth.uid() is null or public.current_port_control_role() <> 'dispatcher' then
    raise exception 'Dispatcher access required';
  end if;
  select s.revision into current_revision from public.port_control_state as s where s.id = 'main' for update;
  if not found then
    if p_expected_revision <> 0 then raise exception 'State changed; reload and retry'; end if;
    insert into public.port_control_state (id, payload, revision, updated_by)
      values ('main', p_payload, 1, auth.uid()) returning payload, revision into saved_payload, current_revision;
  else
    if current_revision <> p_expected_revision then raise exception 'State changed; reload and retry'; end if;
    update public.port_control_state as s
      set payload = p_payload, revision = s.revision + 1, updated_at = now(), updated_by = auth.uid()
      where s.id = 'main' returning payload, revision into saved_payload, current_revision;
  end if;
  return jsonb_build_object('payload', saved_payload, 'revision', current_revision);
end;
$$;
revoke all on function public.save_dispatch_state(jsonb, bigint) from public, anon;
grant execute on function public.save_dispatch_state(jsonb, bigint) to authenticated;

create or replace function public.set_pilot_delay(p_maneuver_id text, p_delay integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_payload jsonb;
  updated_revision bigint;
begin
  if auth.uid() is null or public.current_port_control_role() <> 'pilot' then
    raise exception 'Pilot access required';
  end if;

  perform 1 from public.port_control_state as s where s.id = 'main' for update;
  update public.port_control_state as s
  set payload = jsonb_set(
        s.payload,
        '{maneuvers}',
        coalesce((
          select jsonb_agg(
            case when item.m->>'id' = p_maneuver_id
              then jsonb_set(item.m, '{delay}', to_jsonb(p_delay), true)
              else item.m
            end order by item.position
          )
          from jsonb_array_elements(s.payload->'maneuvers') with ordinality as item(m, position)
        ), '[]'::jsonb),
        true
      ),
      updated_at = now(),
      updated_by = auth.uid(),
      revision = s.revision + 1
  where s.id = 'main'
    and exists (
      select 1 from jsonb_array_elements(s.payload->'maneuvers') as item(m)
      where item.m->>'id' = p_maneuver_id
        and coalesce(item.m->>'status', '') not in ('Anulată', 'Finalizată')
    )
  returning s.payload, s.revision into updated_payload, updated_revision;

  if updated_payload is null then
    raise exception 'Maneuver was not found or is no longer active';
  end if;
  return jsonb_build_object('payload', updated_payload, 'revision', updated_revision);
end;
$$;
revoke all on function public.set_pilot_delay(text, integer) from public, anon;
grant execute on function public.set_pilot_delay(text, integer) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.port_control_state;
exception when duplicate_object then
  null;
end $$;

-- Asociază utilizatorul de dispecerat deja creat în Supabase Auth.
insert into public.port_control_roles (user_id, role)
select id, 'dispatcher' from auth.users
where lower(email) = lower('bogdanadochiei@gmail.com')
on conflict (user_id) do update set role = excluded.role;

insert into public.port_control_roles (user_id, role)
select id, 'pilot' from auth.users
where lower(email) = lower('soadok2004@yahoo.com')
on conflict (user_id) do update set role = excluded.role;
