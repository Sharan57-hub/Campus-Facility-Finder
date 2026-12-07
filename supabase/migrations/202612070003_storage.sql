insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'campus-maps',
  'campus-maps',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy campus_maps_read_authorized
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'campus-maps'
    and array_length(storage.foldername(name), 1) >= 2
    and public.can_access_campus((storage.foldername(name))[2]::uuid)
  );

create policy campus_maps_admin_upload
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'campus-maps'
    and array_length(storage.foldername(name), 1) >= 2
    and public.can_manage_campus((storage.foldername(name))[2]::uuid)
  );

create policy campus_maps_admin_update
  on storage.objects for update to authenticated
  using (
    bucket_id = 'campus-maps'
    and array_length(storage.foldername(name), 1) >= 2
    and public.can_manage_campus((storage.foldername(name))[2]::uuid)
  )
  with check (
    bucket_id = 'campus-maps'
    and array_length(storage.foldername(name), 1) >= 2
    and public.can_manage_campus((storage.foldername(name))[2]::uuid)
  );

create policy campus_maps_admin_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'campus-maps'
    and array_length(storage.foldername(name), 1) >= 2
    and public.can_manage_campus((storage.foldername(name))[2]::uuid)
  );
