drop table if exists public.admin_access_requests;

-- Ensure at least one active institution and campus exist for REVA University
insert into public.institutions (name, slug, is_public, is_active)
select 'REVA University', 'reva-university', true, true
where not exists (select 1 from public.institutions where is_active);

insert into public.campuses (institution_id, name, slug, description, is_public, is_active)
select i.id, 'REVA Main Campus', 'reva-main-campus', 'REVA University main campus in Bengaluru', true, true
from public.institutions i
where i.is_active
  and not exists (select 1 from public.campuses where institution_id = i.id and is_active)
order by i.created_at asc
limit 1;

create or replace function public.provision_user_membership(
  target_user_id uuid,
  requested_role_text text default null,
  requested_campus_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role public.member_role;
  target_institution_id uuid;
  target_campus_id uuid;
begin
  if target_user_id is null then
    return;
  end if;

  assigned_role := case
    when requested_role_text = 'campus_admin' then 'campus_admin'::public.member_role
    when requested_role_text = 'faculty' then 'faculty'::public.member_role
    else 'student'::public.member_role
  end;

  if requested_campus_id is not null then
    select c.id, c.institution_id
      into target_campus_id, target_institution_id
    from public.campuses c
    where c.id = requested_campus_id
      and c.is_active;
  end if;

  if target_institution_id is null then
    select i.id
      into target_institution_id
    from public.institutions i
    where i.is_active
    order by i.created_at asc
    limit 1;

    if target_institution_id is null then
      insert into public.institutions (name, slug, is_public, is_active)
      values ('REVA University', 'reva-university', true, true)
      on conflict (slug) do update set is_active = true
      returning id into target_institution_id;
    end if;

    select c.id
      into target_campus_id
    from public.campuses c
    where c.institution_id = target_institution_id
      and c.is_active
    order by c.created_at asc
    limit 1;

    if target_campus_id is null then
      insert into public.campuses (institution_id, name, slug, description, is_public, is_active)
      values (
        target_institution_id,
        'REVA Main Campus',
        'reva-main-campus',
        'REVA University main campus in Bengaluru',
        true,
        true
      )
      on conflict (institution_id, slug) do update set is_active = true
      returning id into target_campus_id;
    end if;
  end if;

  if target_campus_id is null then
    insert into public.institution_members (institution_id, campus_id, user_id, role, status)
    values (target_institution_id, null, target_user_id, assigned_role, 'active')
    on conflict (institution_id, user_id) where campus_id is null do nothing;
  else
    insert into public.institution_members (institution_id, campus_id, user_id, role, status)
    values (target_institution_id, target_campus_id, target_user_id, assigned_role, 'active')
    on conflict (institution_id, campus_id, user_id) where campus_id is not null do nothing;
  end if;
end;
$$;

revoke all on function public.provision_user_membership(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_campus_id uuid;
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), ''), 120)
  )
  on conflict (id) do nothing;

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
begin
  current_user_id := (select auth.uid());
  if current_user_id is null then
    return;
  end if;

  if exists (
    select 1
    from public.institution_members m
    where m.user_id = current_user_id
      and m.status = 'active'
  ) then
    return;
  end if;

  select
    u.raw_user_meta_data ->> 'requested_role',
    case
      when nullif(btrim(u.raw_user_meta_data ->> 'campus_id'), '') ~* '^[0-9a-f-]{36}$'
        then (u.raw_user_meta_data ->> 'campus_id')::uuid
      else null
    end
    into meta_role, meta_campus
  from auth.users u
  where u.id = current_user_id;

  insert into public.profiles (id, display_name)
  select
    u.id,
    left(coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), ''), 120)
  from auth.users u
  where u.id = current_user_id
  on conflict (id) do nothing;

  perform public.provision_user_membership(
    current_user_id,
    coalesce(nullif(btrim(requested_role), ''), meta_role),
    coalesce(target_campus_id, meta_campus)
  );
end;
$$;

revoke all on function public.ensure_user_membership(text, uuid) from public, anon;
grant execute on function public.ensure_user_membership(text, uuid) to authenticated;

-- Backfill existing auth users who registered before this migration
do $$
declare
  auth_row record;
  requested_campus uuid;
begin
  for auth_row in
    select u.id, u.raw_user_meta_data
    from auth.users u
    where not exists (
      select 1 from public.institution_members m where m.user_id = u.id
    )
  loop
    insert into public.profiles (id, display_name)
    values (
      auth_row.id,
      left(coalesce(nullif(btrim(auth_row.raw_user_meta_data ->> 'display_name'), ''), ''), 120)
    )
    on conflict (id) do nothing;

    begin
      requested_campus := nullif(btrim(auth_row.raw_user_meta_data ->> 'campus_id'), '')::uuid;
    exception when invalid_text_representation then
      requested_campus := null;
    end;

    perform public.provision_user_membership(
      auth_row.id,
      auth_row.raw_user_meta_data ->> 'requested_role',
      requested_campus
    );
  end loop;
end;
$$;
