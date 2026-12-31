begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- SEC-07, SEC-15: cocokkan nama yang dipakai konten, termasuk bila sampulnya sendiri bernama _thumb.webp.
create or replace function public.berkas_terkunci(p_nama text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.media m
    left join public.album a on a.id = m.album_id
    where m.storage_path in (p_nama, regexp_replace(p_nama, '_thumb\.webp$', '.webp')) and (
      (a.status in ('review', 'terbit') and public.boleh_terbit(a.bidang_id, a.created_by) is not true)
      or exists (select 1 from public.berita b where b.cover_id = m.id and b.status in ('review', 'terbit')
                   and public.boleh_terbit(b.bidang_id, b.created_by) is not true)
      or exists (select 1 from public.kegiatan k where k.cover_id = m.id and k.status in ('review', 'terbit')
                   and public.boleh_terbit(k.bidang_id, k.created_by) is not true)))
$$;

-- NOT VALID menjaga baris lama tetap terbaca sambil mewajibkan bentuk baku pada setiap penulisan baru.
alter table public.media add constraint media_jalur_baku check (
  storage_path is null
  or storage_path ~ '^([A-Za-z0-9_-]+/)+[A-Za-z0-9_-]+\.(webp|png)$'
  or storage_path ~ '^b2:galeri/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.[A-Za-z0-9]+$'
) not valid;

create policy "storage: berkas ditinjau terkunci (unggah)" on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id <> 'media' or not public.berkas_terkunci(name));

-- SEC-13: sisakan ruang sebesar batas berkas per bucket, sebab size belum terisi saat cek izin.
-- Metadata lama yang kosong/tidak terbaca dihitung sebesar satu berkas maksimum.
create schema katar_storage;
revoke all on schema katar_storage from public;
grant usage on schema katar_storage to authenticated;

create function katar_storage.folder_masih_muat(p_bucket text, p_nama text, p_abaikan uuid default null)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_folder text := split_part(p_nama, '/', 1);
  v_awalan text := v_folder || '/' || split_part(p_nama, '/', 2) || '/';
  v_batas_file bigint;
  v_batas_jumlah integer;
begin
  case
    when p_bucket = 'media' and v_folder = 'berita' then
      v_batas_file := 10 * 1024 * 1024;
      v_batas_jumlah := 200;
    when p_bucket = 'dokumen-internal' and v_folder = 'arsip' then
      v_batas_file := 20 * 1024 * 1024;
      v_batas_jumlah := 12;
    else
      return true;
  end case;

  return (
    select count(*) < v_batas_jumlah
      and coalesce(sum(case when o.metadata->>'size' ~ '^[0-9]{1,12}$'
                        then (o.metadata->>'size')::bigint else v_batas_file end), 0)
        <= 100 * 1024 * 1024 - v_batas_file
    from storage.objects o
    where o.bucket_id = p_bucket
      and starts_with(o.name, v_awalan)
      and o.id is distinct from p_abaikan
  );
end;
$$;

revoke execute on function katar_storage.folder_masih_muat(text, text, uuid) from public, anon;
grant execute on function katar_storage.folder_masih_muat(text, text, uuid) to authenticated;

create policy "storage: kuota byte berita dan arsip" on storage.objects
  as restrictive for insert to authenticated
  with check (katar_storage.folder_masih_muat(bucket_id, name));

-- Cek izin Storage dapat selesai sebelum objek disimpan. Serialkan pengecekan pada penulisan
-- sebenarnya juga, termasuk saat Storage menulis dengan role layanan atau memindahkan objek.
create function katar_storage.jaga_kuota_folder() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
    and new.bucket_id is not distinct from old.bucket_id
    and new.name is not distinct from old.name
    and (new.metadata->>'size') is not distinct from (old.metadata->>'size') then
    return null;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'katar-kuota-folder/' || new.bucket_id || '/' || split_part(new.name, '/', 1) || '/'
      || split_part(new.name, '/', 2), 0
  ));

  if not katar_storage.folder_masih_muat(new.bucket_id, new.name, new.id) then
    raise exception 'Kuota folder Storage penuh' using errcode = '42501';
  end if;
  return null;
end;
$$;

revoke execute on function katar_storage.jaga_kuota_folder() from public, anon, authenticated;

create trigger katar_jaga_kuota_folder
  after insert or update of bucket_id, name, metadata on storage.objects
  for each row
  when ((new.bucket_id = 'media' and split_part(new.name, '/', 1) = 'berita')
    or (new.bucket_id = 'dokumen-internal' and split_part(new.name, '/', 1) = 'arsip'))
  execute function katar_storage.jaga_kuota_folder();

commit;
