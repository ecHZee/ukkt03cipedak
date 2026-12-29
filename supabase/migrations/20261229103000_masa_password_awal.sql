-- Password awal berlaku tujuh hari sejak profil dibuat atau password direset.
set local lock_timeout = '5s';

-- DEFAULT juga memberi batas waktu pada password awal akun lama.
alter table public.profiles
  add column password_awal_sampai timestamptz default (now() + interval '7 days');

create or replace function public.status_akses_akun() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when not p.harus_ganti_password then 'aktif'
                when p.password_awal_sampai > now() then 'wajib_ganti'
                else 'masuk_ulang' end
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

create or replace function public.tandai_reset_password() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
    set harus_ganti_password = true, sesi_berlaku_sejak = clock_timestamp(),
        password_awal_sampai = clock_timestamp() + interval '7 days'
    where id = new.id;
  if not found then
    raise exception 'Profil akun reset tidak tersedia.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.jaga_flag_password() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and (
    (tg_op = 'INSERT' and (not new.harus_ganti_password or new.sesi_berlaku_sejak is not null
      or new.password_awal_sampai > now() + interval '7 days')) or
    (tg_op = 'UPDATE' and (
      new.harus_ganti_password is distinct from old.harus_ganti_password or
      new.sesi_berlaku_sejak is distinct from old.sesi_berlaku_sejak or
      new.password_awal_sampai is distinct from old.password_awal_sampai))
  ) then
    raise exception 'Status password dikelola oleh layanan akun.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger katar_jaga_flag_password on public.profiles;
create trigger katar_jaga_flag_password
before insert or update of harus_ganti_password, sesi_berlaku_sejak, password_awal_sampai
on public.profiles for each row execute function public.jaga_flag_password();
