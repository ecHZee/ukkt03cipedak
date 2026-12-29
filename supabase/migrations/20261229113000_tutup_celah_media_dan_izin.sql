set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- SEC-08: NULL dianggap penolakan.
create or replace function public.boleh_terbit(p_bidang uuid, p_pembuat uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when public.is_bph() then true
    when public.bidang_saya() is not null then
      p_bidang = public.bidang_saya() or (p_bidang is null and p_pembuat = (select auth.uid()))
    else false end, false)
$$;
create or replace function public.boleh_kelola(p_bidang uuid, p_pembuat uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when public.boleh_terbit(p_bidang, p_pembuat) then true
    when public.kontributor_saya() then
      p_pembuat = (select auth.uid()) and p_bidang is not distinct from public.bidang_akun_saya()
    else false end, false)
$$;
create or replace function public.atur_izin_kontribusi(p_profil uuid, p_izin boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare target record;
begin
  select role, bidang_id into target from public.profiles where id = p_profil;
  if (public.is_bph() or (public.bidang_saya() is not null and target.bidang_id = public.bidang_saya())) is not true then
    raise exception 'Tidak berhak mengatur izin akun ini' using errcode = '42501';
  end if;
  if target.role is null then raise exception 'Akun tidak ditemukan'; end if;
  if target.role <> 'anggota' then raise exception 'Izin kontribusi hanya untuk anggota'; end if;
  update public.profiles set izin_kontribusi = p_izin where id = p_profil;
end $$;

-- SEC-07 dan SEC-15, sisi berkas: berkas yang dipakai konten review/terbit tidak bisa dihapus atau
-- ditimpa oleh orang yang tidak berhak menerbitkannya. Kunci barisnya ada di trigger jaga_versi_media.
create function public.berkas_terkunci(p_nama text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.media m
    left join public.album a on a.id = m.album_id
    where m.storage_path = regexp_replace(p_nama, '_thumb\.webp$', '.webp') and (
      (a.status in ('review', 'terbit') and public.boleh_terbit(a.bidang_id, a.created_by) is not true)
      or exists (select 1 from public.berita b where b.cover_id = m.id and b.status in ('review', 'terbit')
                   and public.boleh_terbit(b.bidang_id, b.created_by) is not true)
      or exists (select 1 from public.kegiatan k where k.cover_id = m.id and k.status in ('review', 'terbit')
                   and public.boleh_terbit(k.bidang_id, k.created_by) is not true)))
$$;
revoke execute on function public.berkas_terkunci(text) from public, anon;
grant execute on function public.berkas_terkunci(text) to authenticated;
create policy "storage: berkas ditinjau terkunci (hapus)" on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'media' or not public.berkas_terkunci(name));
create policy "storage: berkas ditinjau terkunci (ubah)" on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'media' or not public.berkas_terkunci(name));
create index if not exists media_storage_path_idx on public.media (storage_path);
alter table public.media add constraint media_tanpa_url_absolut
  check (storage_path is null or storage_path !~* '^[a-z][a-z0-9+.-]*://') not valid;

-- SEC-09: media lepas cuma terbaca kalau dipakai konten yang boleh dilihat pembacanya.
alter policy "media: baca" on public.media using (
  (select public.boleh_kelola(bidang_id, created_by))
  or exists (select 1 from public.album a where a.id = media.album_id and a.status = 'terbit')
  or exists (select 1 from public.berita b where b.cover_id = media.id)
  or exists (select 1 from public.kegiatan k where k.cover_id = media.id));
create index if not exists berita_cover_idx on public.berita (cover_id) where cover_id is not null;
create index if not exists kegiatan_cover_idx on public.kegiatan (cover_id) where cover_id is not null;

-- SEC-10: daftar isi bucket cuma untuk folder yang dikelola. Alamat publik tidak butuh policy ini.
drop policy "storage: baca media & dokumen publik" on storage.objects;
create policy "storage: daftar berkas yang dikelola" on storage.objects for select to authenticated using (
  bucket_id in ('media', 'dokumen-publik') and (
    (select public.is_bph())
    or public.boleh_tulis_folder(bucket_id, name)
    or (bucket_id = 'media' and (storage.foldername(name))[1] in ('profil', 'berita')
        and (storage.foldername(name))[2] = (select auth.uid())::text)
    or (bucket_id = 'media' and (storage.foldername(name))[1] = 'pengurus'
        and (storage.foldername(name))[2] = (select p.pengurus_id::text from public.profiles p where p.id = (select auth.uid())))));

-- SEC-13: jumlah dan jenis berkas di folder pribadi.
create function public.folder_masih_muat(p_nama text, p_maks integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < p_maks from storage.objects o
  where o.bucket_id = 'media' and split_part(o.name, '/', 1) = split_part(p_nama, '/', 1)
    and split_part(o.name, '/', 2) = split_part(p_nama, '/', 2)
$$;
revoke execute on function public.folder_masih_muat(text, integer) from public, anon;
grant execute on function public.folder_masih_muat(text, integer) to authenticated;
create policy "storage: batas folder pribadi" on storage.objects as restrictive for insert to authenticated with check (
  bucket_id <> 'media' or split_part(name, '/', 1) not in ('profil', 'berita')
  or (name ~ '^(profil|berita)/[0-9a-f-]{36}/[A-Za-z0-9-]+(_thumb)?\.webp$'
      and public.folder_masih_muat(name, case split_part(name, '/', 1) when 'profil' then 10 else 200 end)));

-- SEC-13 dan HYG-36: antrean per akun dan total byte organisasi, dihitung di bawah satu lock.
create function public.jaga_kuota_galeri() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(21032027, 1);
  if (select count(*) from public.galeri_unggahan where created_by = new.created_by and status in ('pending', 'memproses', 'siap')) >= 40 then
    raise exception 'Selesaikan/bersihkan antrean lama dahulu (maksimal 40)'; end if;
  if (select coalesce(sum(ukuran_bytes + coalesce(thumb_bytes, 0)), 0) from public.galeri_unggahan where status <> 'batal')
     + new.ukuran_bytes + coalesce(new.thumb_bytes, 0) > 8::bigint * 1024 * 1024 * 1024 then
    raise exception 'Kuota galeri organisasi sudah penuh'; end if;
  return new;
end $$;
revoke execute on function public.jaga_kuota_galeri() from public, anon, authenticated;
create trigger jaga_kuota before insert on public.galeri_unggahan for each row execute function public.jaga_kuota_galeri();

-- SEC-07, SEC-15, HYG-37, sisi baris: mengubah media ikut mengunci dan menaikkan versi semua konten yang
-- memakainya (album asal dan tujuan, berita, kegiatan). Status terbit dicek SETELAH lock didapat.
create function public.jaga_versi_media() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_album uuid[]; v_lama uuid; k record;
begin
  if (select auth.uid()) is not null then
    v_lama := case when tg_op <> 'INSERT' then old.id end; -- baris baru belum mungkin jadi sampul
    v_album := array(select distinct x from unnest(array[
      case when tg_op <> 'INSERT' then old.album_id end,
      case when tg_op <> 'DELETE' then new.album_id end]) x where x is not null);
    for k in select status, bidang_id, created_by from public.album where id = any(v_album) order by id for update loop
      if k.status = 'terbit' and public.boleh_terbit(k.bidang_id, k.created_by) is not true then
        raise exception 'Album sudah terbit' using errcode = '42501'; end if;
    end loop;
    for k in select status, bidang_id, created_by from public.berita where cover_id = v_lama order by id for update loop
      if k.status = 'terbit' and public.boleh_terbit(k.bidang_id, k.created_by) is not true then
        raise exception 'Berita sudah terbit' using errcode = '42501'; end if;
    end loop;
    for k in select status, bidang_id, created_by from public.kegiatan where cover_id = v_lama order by id for update loop
      if k.status = 'terbit' and public.boleh_terbit(k.bidang_id, k.created_by) is not true then
        raise exception 'Kegiatan sudah terbit' using errcode = '42501'; end if;
    end loop;
    if (tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.album_id is distinct from old.album_id)) and new.album_id is not null
       and (select count(*) from public.media where album_id = new.album_id) >= 200 then
      raise exception 'Maksimal 200 media per album'; end if;
    -- set_updated_at mengisi now(), jadi satu transaksi cukup menaikkan versi dan menulis audit satu kali.
    update public.album set updated_at = now() where id = any(v_album) and updated_at is distinct from now();
    update public.berita set updated_at = now() where cover_id = v_lama and updated_at is distinct from now();
    update public.kegiatan set updated_at = now() where cover_id = v_lama and updated_at is distinct from now();
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke execute on function public.jaga_versi_media() from public, anon, authenticated;
create trigger jaga_versi before insert or update or delete on public.media for each row execute function public.jaga_versi_media();

-- HYG-15: kontributor tidak lagi menulis di folder bidang.
create or replace function public.boleh_tulis_folder(p_bucket text, p_nama text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when public.is_bph() then true
    when public.bidang_saya() is not null then
      (storage.foldername(p_nama))[1] = (select b.slug from public.bidang b where b.id = public.bidang_saya())
      or ((storage.foldername(p_nama))[1] = 'umum' and p_bucket <> 'dokumen-internal')
    else false end, false)
$$;
alter table public.bidang add constraint bidang_slug_bukan_folder_sistem
  check (slug not in ('profil','berita','pengurus','pengaturan','arsip','bph','umum')) not valid;

-- SEC-13: bucket media tidak lagi menerima video. PNG masih boleh sampai HYG-48 online,
-- karena browser yang tidak bisa membuat WebP mengirim PNG. Diketatkan di Tahap 7C.
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/webp','image/png']
where id = 'media';
