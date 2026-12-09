-- Add everyday visitor essentials (Admissions, Public & Accessible Washrooms) idempotently.
do $$
declare
  v_institution_id uuid;
  v_campus_id uuid;
  b_adm uuid;
  b_cv uuid;
  b_sv uuid;
  f_adm_0 uuid;
  f_cv_0 uuid;
  f_sv_0 uuid;
begin
  select id into v_institution_id
  from public.institutions
  where is_active
  order by created_at asc
  limit 1;

  if v_institution_id is null then
    return;
  end if;

  select id into v_campus_id
  from public.campuses
  where institution_id = v_institution_id
    and is_active
  order by created_at asc
  limit 1;

  if v_campus_id is null then
    return;
  end if;

  select id into b_adm from public.buildings where campus_id = v_campus_id and code = 'ADM-BLK' limit 1;
  select id into b_cv from public.buildings where campus_id = v_campus_id and code = 'CV-BLK' limit 1;
  select id into b_sv from public.buildings where campus_id = v_campus_id and code = 'SV-BLK' limit 1;

  if b_adm is not null then
    select id into f_adm_0 from public.floors where building_id = b_adm order by level asc limit 1;
    if not exists (
      select 1 from public.facilities
      where campus_id = v_campus_id and lower(name) like '%admissions%'
    ) then
      insert into public.facilities (
        institution_id, campus_id, building_id, floor_id, room_id,
        name, category, description, availability, is_public
      ) values (
        v_institution_id, v_campus_id, b_adm, f_adm_0, null,
        'Admissions & Visitor Enquiry Desk', 'Admissions',
        'Admissions counselling, campus welcome desk, and visitor helpdesk near the Main Entrance.',
        'open', true
      );
    end if;

    if not exists (
      select 1 from public.facilities
      where campus_id = v_campus_id and building_id = b_adm and lower(name) like '%washroom%'
    ) then
      insert into public.facilities (
        institution_id, campus_id, building_id, floor_id, room_id,
        name, category, description, availability, is_public
      ) values (
        v_institution_id, v_campus_id, b_adm, f_adm_0, null,
        'Public & Accessible Washrooms (Admin Block)', 'Restrooms',
        'Ground-floor public men''s, women''s, and wheelchair-accessible washrooms near the Food Court concourse.',
        'open', true
      );
    end if;
  end if;

  if b_cv is not null then
    select id into f_cv_0 from public.floors where building_id = b_cv order by level asc limit 1;
    if not exists (
      select 1 from public.facilities
      where campus_id = v_campus_id and building_id = b_cv and lower(name) like '%washroom%'
    ) then
      insert into public.facilities (
        institution_id, campus_id, building_id, floor_id, room_id,
        name, category, description, availability, is_public
      ) values (
        v_institution_id, v_campus_id, b_cv, f_cv_0, null,
        'Student & Visitor Washrooms (C. V. Raman Block)', 'Restrooms',
        'Ground-floor restrooms near the central quadrangle staircase.',
        'open', true
      );
    end if;
  end if;

  if b_sv is not null then
    select id into f_sv_0 from public.floors where building_id = b_sv order by level asc limit 1;
    if not exists (
      select 1 from public.facilities
      where campus_id = v_campus_id and building_id = b_sv and lower(name) like '%washroom%'
    ) then
      insert into public.facilities (
        institution_id, campus_id, building_id, floor_id, room_id,
        name, category, description, availability, is_public
      ) values (
        v_institution_id, v_campus_id, b_sv, f_sv_0, null,
        'Student & Visitor Washrooms (Visvesvaraya Block)', 'Restrooms',
        'Accessible ground-floor restrooms near Sir M. V. Seminar Hall.',
        'open', true
      );
    end if;
  end if;
end;
$$;
