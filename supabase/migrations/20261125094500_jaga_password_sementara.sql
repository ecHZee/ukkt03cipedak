-- Akses privat membutuhkan sesi Auth yang masih tercatat serta profil yang sudah siap.
-- Penanda reset dari metadata admin mengikat kontrol ini ke perubahan password di Auth.
alter table public.profiles add column sesi_berlaku_sejak timestamptz;

create function public.status_akses_akun()
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case when p.harus_ganti_password then 'wajib_ganti' else 'aktif' end
    from public.profiles p
    join auth.users u on u.id = p.id
    join auth.sessions s on s.user_id = p.id
    where p.id = (select auth.uid()) and p.aktif
      and s.id = nullif(auth.jwt()->>'session_id', '')::uuid
      and (s.not_after is null or s.not_after > now())
      and (p.sesi_berlaku_sejak is null or s.created_at >= p.sesi_berlaku_sejak)
      and u.raw_app_meta_data->>'katar_reset' is not distinct from
          auth.jwt()->'app_metadata'->>'katar_reset'
  ), 'masuk_ulang');
$$;
revoke all on function public.status_akses_akun() from public, anon, authenticated;
grant execute on function public.status_akses_akun() to anon, authenticated, service_role;

-- Supabase Admin mengubah password dan metadata dalam satu transaksi.
-- Jika penanda/profil gagal disimpan, transaksi Auth juga gagal.
create function public.tandai_reset_password()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles
    set harus_ganti_password = true, sesi_berlaku_sejak = clock_timestamp()
    where id = new.id;
  if not found then
    raise exception 'Profil akun reset tidak tersedia.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.tandai_reset_password() from public, anon, authenticated;
create trigger katar_tandai_reset_password
after update of raw_app_meta_data on auth.users
for each row when (
  new.raw_app_meta_data->>'katar_reset' is not null and
  old.raw_app_meta_data->>'katar_reset' is distinct from new.raw_app_meta_data->>'katar_reset'
)
execute function public.tandai_reset_password();

-- Jalur lama tidak boleh menyelesaikan kewajiban dari browser.
revoke all on function public.selesai_ganti_password() from public, anon, authenticated, service_role;
drop function public.selesai_ganti_password();

create function public.selesaikan_password_terverifikasi(p_id uuid, p_sesi uuid, p_reset text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  reset_terkini text;
begin
  -- Urutan lock sama dengan reset Auth: pengguna dahulu, lalu profil.
  select raw_app_meta_data->>'katar_reset' into reset_terkini
    from auth.users where id = p_id for update;
  if not found or reset_terkini is distinct from p_reset then return false; end if;
  update public.profiles p set harus_ganti_password = false
    where p.id = p_id and p.aktif and p.harus_ganti_password
      and exists (
        select 1 from auth.sessions s
        where s.id = p_sesi and s.user_id = p_id
          and (s.not_after is null or s.not_after > now())
          and (p.sesi_berlaku_sejak is null or s.created_at >= p.sesi_berlaku_sejak)
      );
  return found;
end;
$$;
revoke all on function public.selesaikan_password_terverifikasi(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.selesaikan_password_terverifikasi(uuid, uuid, text) to service_role;

-- Helper ini dipakai oleh kebijakan tabel, Storage, serta fungsi admin di database.
create or replace function public.peran_saya()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and (select public.status_akses_akun()) = 'aktif';
$$;
create or replace function public.is_bph()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and (select public.status_akses_akun()) = 'aktif'
      and (p.role = 'super_admin' or (p.role = 'admin' and p.bidang_id is null))
  );
$$;
create or replace function public.bidang_saya()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.bidang_id from public.profiles p
  where p.id = (select auth.uid()) and p.role = 'admin'
    and (select public.status_akses_akun()) = 'aktif';
$$;
create or replace function public.bidang_akun_saya()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.bidang_id from public.profiles p
  where p.id = (select auth.uid()) and (select public.status_akses_akun()) = 'aktif';
$$;
create or replace function public.kontributor_saya()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and (select public.status_akses_akun()) = 'aktif'
      and p.role = 'anggota' and p.izin_kontribusi
  );
$$;

-- Login pertama boleh membaca profil sendiri untuk menentukan tujuan halaman.
-- Sesi lama kehilangan akses baca profil, sekalipun JWT belum kedaluwarsa.
create policy "profiles: sesi masih sah" on public.profiles as restrictive
for select to authenticated using ((select public.status_akses_akun()) <> 'masuk_ulang');

create function public.jaga_flag_password()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user = 'authenticated' and (
    (tg_op = 'INSERT' and (not new.harus_ganti_password or new.sesi_berlaku_sejak is not null)) or
    (tg_op = 'UPDATE' and (
      new.harus_ganti_password is distinct from old.harus_ganti_password or
      new.sesi_berlaku_sejak is distinct from old.sesi_berlaku_sejak
    ))
  ) then
    raise exception 'Status password dikelola oleh layanan akun.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.jaga_flag_password() from public, anon, authenticated;
create trigger katar_jaga_flag_password
before insert or update of harus_ganti_password, sesi_berlaku_sejak on public.profiles
for each row execute function public.jaga_flag_password();

-- RPC profil melewati RLS, jadi pemeriksaan sesi juga dilakukan di dalam fungsi.
create or replace function public.ubah_profil_saya(p_nama text, p_email text, p_hp text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.status_akses_akun() <> 'aktif' then
    raise exception 'Akses profil belum tersedia.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_nama, ''))) = 0 then raise exception 'Nama wajib diisi'; end if;
  update public.profiles
    set nama_tampilan = trim(p_nama), email_kontak = nullif(trim(p_email), ''),
        no_hp = nullif(trim(p_hp), '')
    where id = (select auth.uid());
end;
$$;

create or replace function public.ubah_foto_saya(p_foto_path text, p_izin boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare pid uuid;
begin
  if public.status_akses_akun() <> 'aktif' then
    raise exception 'Akses profil belum tersedia.' using errcode = '42501';
  end if;
  select pengurus_id into pid from public.profiles where id = (select auth.uid()) and aktif;
  if pid is null then
    raise exception 'Akun tidak terhubung ke data pengurus' using errcode = '42501';
  end if;
  if p_foto_path is not null and p_foto_path not like 'profil/' || auth.uid()::text || '/%' then
    raise exception 'Foto harus berada di folder profil milik sendiri' using errcode = '42501';
  end if;
  update public.pengurus set foto_path = p_foto_path, izin_foto = p_izin where id = pid;
end;
$$;

create policy "storage: akses akun siap" on storage.objects as restrictive
for all to authenticated
using (
  bucket_id not in ('media', 'dokumen-publik', 'dokumen-internal')
  or (select public.status_akses_akun()) = 'aktif'
)
with check (
  bucket_id not in ('media', 'dokumen-publik', 'dokumen-internal')
  or (select public.status_akses_akun()) = 'aktif'
);
