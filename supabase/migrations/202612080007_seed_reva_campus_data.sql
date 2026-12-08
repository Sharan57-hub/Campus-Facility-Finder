-- Seed sample REVA University buildings, floors, rooms, and public facilities
-- Runs idempotently against the active REVA University / REVA Main Campus.

do $$
declare
  v_institution_id uuid;
  v_campus_id uuid;
  b_sv uuid;
  b_cv uuid;
  b_lib uuid;
  b_adm uuid;
  b_sc uuid;
  b_hc uuid;
  f_sv_0 uuid;
  f_sv_1 uuid;
  f_sv_2 uuid;
  f_cv_0 uuid;
  f_cv_1 uuid;
  f_lib_0 uuid;
  f_lib_1 uuid;
  f_adm_0 uuid;
  f_sc_0 uuid;
  f_hc_0 uuid;
  r_sv_101 uuid;
  r_sv_204 uuid;
  r_sv_302 uuid;
  r_cv_105 uuid;
  r_cv_210 uuid;
  r_lib_001 uuid;
  r_lib_102 uuid;
  r_adm_001 uuid;
  r_sc_001 uuid;
  r_hc_001 uuid;
begin
  select id into v_institution_id
  from public.institutions
  where is_active
  order by created_at asc
  limit 1;

  if v_institution_id is null then
    insert into public.institutions (name, slug, is_public, is_active)
    values ('REVA University', 'reva-university', true, true)
    on conflict (slug) do update set is_active = true
    returning id into v_institution_id;
  end if;

  select id into v_campus_id
  from public.campuses
  where institution_id = v_institution_id
    and is_active
  order by created_at asc
  limit 1;

  if v_campus_id is null then
    insert into public.campuses (institution_id, name, slug, description, is_public, is_active)
    values (
      v_institution_id,
      'REVA Main Campus',
      'reva-main-campus',
      'REVA University main campus in Bengaluru',
      true,
      true
    )
    on conflict (institution_id, slug) do update set is_active = true
    returning id into v_campus_id;
  end if;

  -- Skip seeding if this campus already has facilities
  if exists (select 1 from public.facilities where campus_id = v_campus_id) then
    return;
  end if;

  -- Buildings
  insert into public.buildings (institution_id, campus_id, name, code, description, address, is_public)
  values (v_institution_id, v_campus_id, 'Sir M. Visvesvaraya Block', 'SV-BLK', 'School of Computer Science, Engineering classrooms, and research labs.', 'North Academic Zone, REVA Campus', true)
  on conflict (campus_id, code) do update set name = excluded.name
  returning id into b_sv;

  insert into public.buildings (institution_id, campus_id, name, code, description, address, is_public)
  values (v_institution_id, v_campus_id, 'C. V. Raman Block', 'CV-BLK', 'Applied Sciences, Electronics, and Lecture Theatres.', 'Central Academic Quadrangle, REVA Campus', true)
  on conflict (campus_id, code) do update set name = excluded.name
  returning id into b_cv;

  insert into public.buildings (institution_id, campus_id, name, code, description, address, is_public)
  values (v_institution_id, v_campus_id, 'REVA Central Library', 'LIB-BLK', 'Central reading halls, digital library, and quiet study zones.', 'Academic Promenade, REVA Campus', true)
  on conflict (campus_id, code) do update set name = excluded.name
  returning id into b_lib;

  insert into public.buildings (institution_id, campus_id, name, code, description, address, is_public)
  values (v_institution_id, v_campus_id, 'Administrative & Food Court Block', 'ADM-BLK', 'Student services desk, admissions office, and main campus dining.', 'Main Entrance Plaza, REVA Campus', true)
  on conflict (campus_id, code) do update set name = excluded.name
  returning id into b_adm;

  insert into public.buildings (institution_id, campus_id, name, code, description, address, is_public)
  values (v_institution_id, v_campus_id, 'REVA Sports & Recreation Complex', 'SPT-BLK', 'Indoor courts, gymnasium, and outdoor athletics pavilion.', 'East Campus Ground, REVA Campus', true)
  on conflict (campus_id, code) do update set name = excluded.name
  returning id into b_sc;

  insert into public.buildings (institution_id, campus_id, name, code, description, address, is_public)
  values (v_institution_id, v_campus_id, 'REVA Health & Wellness Centre', 'HLT-BLK', 'Primary campus clinic, first-aid room, and student counselling.', 'South Avenue, REVA Campus', true)
  on conflict (campus_id, code) do update set name = excluded.name
  returning id into b_hc;

  -- Floors
  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_sv, 'Ground Floor', 0)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_sv_0;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_sv, 'First Floor', 1)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_sv_1;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_sv, 'Second Floor', 2)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_sv_2;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_cv, 'Ground Floor', 0)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_cv_0;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_cv, 'First Floor', 1)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_cv_1;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_lib, 'Ground Floor', 0)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_lib_0;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_lib, 'First Floor', 1)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_lib_1;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_adm, 'Ground Floor', 0)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_adm_0;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_sc, 'Ground Floor', 0)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_sc_0;

  insert into public.floors (institution_id, campus_id, building_id, name, level)
  values (v_institution_id, v_campus_id, b_hc, 'Ground Floor', 0)
  on conflict (building_id, level) do update set name = excluded.name
  returning id into f_hc_0;

  -- Rooms
  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_sv, f_sv_0, 'Sir M. V. Seminar Hall', 'SV-101', 'Computer Science & Engineering', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_sv_101;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_sv, f_sv_1, 'Smart Classroom E-204', 'E-204', 'Computer Science & Engineering', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_sv_204;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_sv, f_sv_2, 'AI & Cloud Computing Lab', 'CS-302', 'Computing & Information Technology', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_sv_302;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_cv, f_cv_0, 'Applied Physics Lecture Hall', 'CV-105', 'Applied Sciences', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_cv_105;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_cv, f_cv_1, 'Electronics & IoT Lab', 'EC-210', 'Electronics & Communication', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_cv_210;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_lib, f_lib_0, 'Main Reference & Reading Hall', 'LB-001', 'Central Library', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_lib_001;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_lib, f_lib_1, 'Digital Knowledge Centre', 'LB-102', 'Central Library', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_lib_102;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_adm, f_adm_0, 'REVA Main Food Court', 'FC-001', 'Campus Dining', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_adm_001;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_sc, f_sc_0, 'Indoor Multi-Sport Arena', 'SP-001', 'Sports & Athletics', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_sc_001;

  insert into public.rooms (institution_id, campus_id, building_id, floor_id, name, code, department, is_public)
  values (v_institution_id, v_campus_id, b_hc, f_hc_0, 'Campus Medical Clinic', 'HC-001', 'Health & Wellness', true)
  on conflict (floor_id, code) do update set name = excluded.name
  returning id into r_hc_001;

  -- Facilities across all directory categories
  insert into public.facilities (
    institution_id, campus_id, building_id, floor_id, room_id, name, category, description, availability, is_public
  ) values
    (v_institution_id, v_campus_id, b_sv, f_sv_0, r_sv_101, 'Sir M. V. Seminar Hall', 'Academic', '220-seat air-conditioned seminar hall with projector and accessible entrance.', 'timetable', true),
    (v_institution_id, v_campus_id, b_sv, f_sv_1, r_sv_204, 'Lecture Classroom E-204', 'Academic', 'Smart lecture room equipped with digital podium and dual displays.', 'timetable', true),
    (v_institution_id, v_campus_id, b_sv, f_sv_2, r_sv_302, 'AI & Cloud Computing Lab', 'Academic', 'High-performance computing lab for machine learning and cloud coursework.', 'open', true),
    (v_institution_id, v_campus_id, b_cv, f_cv_0, r_cv_105, 'Applied Physics Lecture Theatre', 'Academic', 'Tiered lecture hall for foundational science and engineering classes.', 'timetable', true),
    (v_institution_id, v_campus_id, b_cv, f_cv_1, r_cv_210, 'Electronics & Robotics Lab', 'Academic', 'Embedded systems, PCB prototyping, and IoT workbench facility.', 'open', true),
    (v_institution_id, v_campus_id, b_lib, f_lib_0, r_lib_001, 'REVA Central Library', 'Library', 'Print collections, borrowing desk, and silent study seating (8:00 AM - 8:00 PM).', 'open', true),
    (v_institution_id, v_campus_id, b_lib, f_lib_1, r_lib_102, 'Digital Library & E-Journals Hub', 'Library', 'Workstations with IEEE, ACM, and research journal access plus group study pods.', 'open', true),
    (v_institution_id, v_campus_id, b_adm, f_adm_0, r_adm_001, 'REVA Food Court & Cafe', 'Dining', 'Multi-cuisine student dining hall, coffee counter, and outdoor seating.', 'open', true),
    (v_institution_id, v_campus_id, b_adm, f_adm_0, null, 'Campus Bakery & Juice Bar', 'Dining', 'Quick snacks, fresh juices, and beverages near the central plaza.', 'open', true),
    (v_institution_id, v_campus_id, b_sc, f_sc_0, r_sc_001, 'REVA Indoor Sports Arena', 'Sports', 'Badminton, table tennis, basketball courts, and student fitness gym.', 'open', true),
    (v_institution_id, v_campus_id, b_hc, f_hc_0, r_hc_001, 'REVA Health & First-Aid Centre', 'Health', 'On-campus doctor consultation, first aid, and emergency medical support.', 'open', true),
    (v_institution_id, v_campus_id, null, null, null, 'Main Gate Visitor & Student Parking', 'Parking', 'Designated four-wheeler, two-wheeler, and EV charging parking near Gate 1.', 'open', true);
end;
$$;
