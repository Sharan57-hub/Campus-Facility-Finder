-- Add campus_visitors table for dedicated Visitor Management alongside Students and Administrators,
-- and update list_campus_members_with_profiles to include institution-wide campus admins.

create table if not exists public.campus_visitors (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  visitor_name text not null check (length(btrim(visitor_name)) between 1 and 160),
  email text,
  phone text,
  purpose text not null default 'Campus visit' check (length(btrim(purpose)) between 1 and 240),
  status text not null default 'active' check (status in ('active', 'checked_out', 'blocked')),
  notes text,
  visited_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict
);

create index if not exists campus_visitors_campus_status_idx
  on public.campus_visitors (campus_id, status, visited_at desc);

drop trigger if exists set_campus_visitors_updated_at on public.campus_visitors;
create trigger set_campus_visitors_updated_at
  before update on public.campus_visitors
  for each row execute function public.set_updated_at();

alter table public.campus_visitors enable row level security;

drop policy if exists campus_visitors_admin_read on public.campus_visitors;
create policy campus_visitors_admin_read on public.campus_visitors
  for select to authenticated
  using (public.can_manage_campus(campus_id));

drop policy if exists campus_visitors_public_insert on public.campus_visitors;
create policy campus_visitors_public_insert on public.campus_visitors
  for insert to anon, authenticated
  with check (
    public.can_access_campus(campus_id)
    and (status = 'active' or public.can_manage_campus(campus_id))
  );

drop policy if exists campus_visitors_admin_update on public.campus_visitors;
create policy campus_visitors_admin_update on public.campus_visitors
  for update to authenticated
  using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));

drop policy if exists campus_visitors_admin_delete on public.campus_visitors;
create policy campus_visitors_admin_delete on public.campus_visitors
  for delete to authenticated
  using (public.can_manage_campus(campus_id));

grant select, insert on public.campus_visitors to anon, authenticated;
grant update, delete on public.campus_visitors to authenticated;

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
declare
  target_institution_id uuid;
begin
  if not public.can_manage_campus(target_campus_id) then
    raise exception 'Campus administrator access is required' using errcode = '42501';
  end if;

  select c.institution_id
    into target_institution_id
  from public.campuses c
  where c.id = target_campus_id;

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
     or (m.campus_id is null and m.institution_id = target_institution_id)
  order by m.created_at desc;
end;
$$;

revoke all on function public.list_campus_members_with_profiles(uuid) from public, anon;
grant execute on function public.list_campus_members_with_profiles(uuid) to authenticated;
