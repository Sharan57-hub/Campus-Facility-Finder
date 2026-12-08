-- Ensure every auth user has a populated display_name in public.profiles
-- and expose an authorized RPC for campus admins to list member names/emails cleanly.

insert into public.profiles (id, display_name)
select
  u.id,
  left(
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Campus user'
    ),
    120
  )
from auth.users u
on conflict (id) do update
set display_name = excluded.display_name
where btrim(public.profiles.display_name) = '';

drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read on public.profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.institution_members own_membership
      join public.institution_members target_membership
        on target_membership.institution_id = own_membership.institution_id
      where own_membership.user_id = (select auth.uid())
        and own_membership.role = 'campus_admin'
        and own_membership.status = 'active'
        and (
          own_membership.campus_id is null
          or target_membership.campus_id is null
          or own_membership.campus_id = target_membership.campus_id
        )
        and target_membership.user_id = profiles.id
        and target_membership.status = 'active'
    )
  );

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_campus_id uuid;
  resolved_name text;
begin
  resolved_name := left(
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Campus user'
    ),
    120
  );

  insert into public.profiles (id, display_name)
  values (new.id, resolved_name)
  on conflict (id) do update
  set display_name = excluded.display_name
  where btrim(public.profiles.display_name) = '';

  begin
    requested_campus_id := nullif(btrim(new.raw_user_meta_data ->> 'campus_id'), '')::uuid;
  exception when invalid_text_representation then
    requested_campus_id := null;
  end;

  perform public.provision_user_membership(
    new.id,
    new.raw_user_meta_data ->> 'requested_role',
    requested_campus_id
  );

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create or replace function public.ensure_user_membership(
  requested_role text default null,
  target_campus_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid;
  meta_role text;
  meta_campus uuid;
  resolved_name text;
begin
  current_user_id := (select auth.uid());
  if current_user_id is null then
    return;
  end if;

  select
    u.raw_user_meta_data ->> 'requested_role',
    case
      when nullif(btrim(u.raw_user_meta_data ->> 'campus_id'), '') ~* '^[0-9a-f-]{36}$'
        then (u.raw_user_meta_data ->> 'campus_id')::uuid
      else null
    end,
    left(
      coalesce(
        nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
        nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
        'Campus user'
      ),
      120
    )
    into meta_role, meta_campus, resolved_name
  from auth.users u
  where u.id = current_user_id;

  insert into public.profiles (id, display_name)
  values (current_user_id, coalesce(resolved_name, 'Campus user'))
  on conflict (id) do update
  set display_name = excluded.display_name
  where btrim(public.profiles.display_name) = '';

  if exists (
    select 1
    from public.institution_members m
    where m.user_id = current_user_id
      and m.status = 'active'
  ) then
    return;
  end if;

  perform public.provision_user_membership(
    current_user_id,
    coalesce(nullif(btrim(requested_role), ''), meta_role),
    coalesce(target_campus_id, meta_campus)
  );
end;
$$;

revoke all on function public.ensure_user_membership(text, uuid) from public, anon;
grant execute on function public.ensure_user_membership(text, uuid) to authenticated;

create or replace function public.list_campus_members_with_profiles(target_campus_id uuid)
returns table (
  id uuid,
  user_id uuid,
  role public.member_role,
  status public.member_status,
  display_name text,
  email text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_campus(target_campus_id) then
    raise exception 'Campus administrator access is required' using errcode = '42501';
  end if;

  return query
  select
    m.id,
    m.user_id,
    m.role,
    m.status,
    coalesce(
      nullif(btrim(p.display_name), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Campus user'
    ) as display_name,
    coalesce(u.email, '') as email
  from public.institution_members m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.campus_id = target_campus_id
  order by m.created_at desc;
end;
$$;

revoke all on function public.list_campus_members_with_profiles(uuid) from public, anon;
grant execute on function public.list_campus_members_with_profiles(uuid) to authenticated;
