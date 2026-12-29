-- Regresi penjaga password di PostgreSQL lokal dengan skema uji Auth/Storage.
-- Gunakan runner dengan ON_ERROR_STOP dan database kosong yang sudah dimigrasikan.
begin;

create function pg_temp.cek(kondisi boolean, nama text) returns void
language plpgsql as $$
begin
  if kondisi is not true then raise exception 'Gagal: %', nama; end if;
  raise notice 'Lulus: %', nama;
end;
$$;

insert into auth.users(id, raw_app_meta_data) values
  ('32000000-0000-0000-0000-000000000001', '{}'),
  ('32000000-0000-0000-0000-000000000002', '{}');
insert into public.profiles(id, nama_tampilan, role, harus_ganti_password) values
  ('32000000-0000-0000-0000-000000000001', 'Uji anggota', 'anggota', false),
  ('32000000-0000-0000-0000-000000000002', 'Uji Super Admin', 'super_admin', false);
insert into auth.sessions(id, user_id) values
  ('32000000-0000-0000-0000-000000000011', '32000000-0000-0000-0000-000000000002'),
  ('32000000-0000-0000-0000-000000000012', '32000000-0000-0000-0000-000000000001');
insert into public.pengaturan(key, value, publik) values ('uji.32b.privat', '"uji"', false);

set local role authenticated;
set local request.jwt.claims = '{"sub":"32000000-0000-0000-0000-000000000002","session_id":"32000000-0000-0000-0000-000000000011","app_metadata":{}}';
select pg_temp.cek(public.status_akses_akun() = 'aktif' and public.is_bph(), 'sesi sebelum reset sah');
select pg_temp.cek(exists(select 1 from public.pengaturan where key = 'uji.32b.privat'),
  'Super Admin siap dapat membaca pengaturan privat');

do $$
declare
  ditolak boolean := false;
begin
  begin
    update public.profiles set password_awal_sampai = now() + interval '8 days'
    where id = auth.uid();
  exception when sqlstate '42501' then
    ditolak := true;
  end;
  perform pg_temp.cek(ditolak, 'Super Admin lewat JWT ditolak 42501 saat mengubah masa password awal');
end;
$$;

reset role;
set local role supabase_auth_admin;
-- Transisi yang dilakukan Auth Admin. Baris sesi lama sengaja dipertahankan
-- untuk memastikan penanda gabungan tetap menolak sesi yang masih tercatat.
update auth.users set raw_app_meta_data = '{"katar_reset":"uji-reset-baru"}'
where id = '32000000-0000-0000-0000-000000000002';
reset role;
select pg_temp.cek((
  select harus_ganti_password from public.profiles where id = '32000000-0000-0000-0000-000000000002'
), 'transaksi reset Auth memasang kewajiban ganti');

set local role authenticated;
select pg_temp.cek(public.status_akses_akun() = 'masuk_ulang' and not public.is_bph(),
  'JWT sebelum reset kehilangan akses');
select pg_temp.cek(not exists(select 1 from public.profiles
  where id = '32000000-0000-0000-0000-000000000002'), 'profil tidak terbaca sesi lama');
reset role;
insert into auth.sessions(id, user_id, created_at) values
  ('32000000-0000-0000-0000-000000000013', '32000000-0000-0000-0000-000000000002', clock_timestamp());

set local role authenticated;
set local request.jwt.claims = '{"sub":"32000000-0000-0000-0000-000000000002","session_id":"32000000-0000-0000-0000-000000000013","app_metadata":{"katar_reset":"uji-reset-baru"}}';
select pg_temp.cek(public.status_akses_akun() = 'wajib_ganti' and public.peran_saya() is null,
  'sesi baru wajib ganti dan tidak mendapat peran aplikasi');
select pg_temp.cek(exists(select 1 from public.profiles where id = auth.uid()),
  'profil sendiri tetap terbaca untuk menentukan tujuan login');
select pg_temp.cek(not exists(select 1 from public.pengaturan where key = 'uji.32b.privat'),
  'akun wajib ganti tidak membaca pengaturan privat');
select pg_temp.cek(to_regprocedure('public.selesai_ganti_password()') is null
  and not has_function_privilege(
    current_user, 'public.selesaikan_password_terverifikasi(uuid,uuid,text)', 'EXECUTE'
  ), 'penyelesaian status hanya tersedia bagi layanan server');
do $$
begin
  begin
    perform public.ubah_profil_saya('Uji', '', '');
    raise exception 'Profil berubah sebelum akun siap';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id, name)
      values ('media', 'profil/32000000-0000-0000-0000-000000000002/uji.webp');
    raise exception 'Storage menerima akun yang belum siap';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pg_temp.cek(true, 'RPC profil dan penulisan Storage ditolak');
reset role;

set local role service_role;
select pg_temp.cek(not public.selesaikan_password_terverifikasi(
  '32000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000011', null
), 'penyelesaian untuk generasi reset lama ditolak');
select pg_temp.cek(not public.selesaikan_password_terverifikasi(
  '32000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000012', 'uji-reset-baru'
), 'sesi akun lain tidak bisa menyelesaikan password');
select pg_temp.cek(public.selesaikan_password_terverifikasi(
  '32000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000013', 'uji-reset-baru'
), 'layanan server menyelesaikan untuk sesi yang sah');
reset role;

set local role authenticated;
select pg_temp.cek(public.status_akses_akun() = 'aktif' and public.is_bph(),
  'sesi sah memperoleh hak kembali setelah selesai');
set local request.jwt.claims = '{"sub":"32000000-0000-0000-0000-000000000002","session_id":"32000000-0000-0000-0000-000000000011","app_metadata":{}}';
select pg_temp.cek(public.status_akses_akun() = 'masuk_ulang',
  'sesi sebelum reset tetap ditolak setelah akun siap');
set local request.jwt.claims = '{"sub":"32000000-0000-0000-0000-000000000002","session_id":"32000000-0000-0000-0000-000000000011","app_metadata":{"katar_reset":"uji-reset-baru"}}';
select pg_temp.cek(public.status_akses_akun() = 'masuk_ulang',
  'pembaruan klaim tidak membuat sesi lama sah kembali');
set local request.jwt.claims = '{"sub":"32000000-0000-0000-0000-000000000002","session_id":"32000000-0000-0000-0000-000000000014","app_metadata":{"katar_reset":"uji-reset-baru"}}';
select pg_temp.cek(public.status_akses_akun() = 'masuk_ulang',
  'sesi tanpa baris Auth ditolak meskipun penandanya cocok');
reset role;

set local role anon;
set local request.jwt.claims = '{}';
select pg_temp.cek(public.peran_saya() is null
  and not exists(select 1 from public.pengaturan where key = 'uji.32b.privat'),
  'pengunjung anonim tetap tidak memperoleh pengaturan privat');
reset role;

rollback;
