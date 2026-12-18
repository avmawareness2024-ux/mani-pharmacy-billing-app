-- Mani Pharmacy (single-shop) PIN check on the server.
-- PINs are stored only as bcrypt hashes; the browser never sees them, and no PIN is written in this file.
-- 5 wrong PINs in 15 minutes lock the PIN screen for 15 minutes.
-- Only signed-in pharmacy users (app_metadata.app = 'pharmacy') can call the functions.
-- The tables start empty: the first time, the app asks the owner to choose new Admin and Pharmacist PINs.

create table if not exists public.mani_pins (
  role text primary key check (role in ('admin','pharmacist')),
  pin_hash text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.mani_pin_attempts (
  id bigserial primary key,
  ok boolean not null,
  created_at timestamptz not null default now()
);
alter table public.mani_pins enable row level security;
alter table public.mani_pin_attempts enable row level security;
revoke all on public.mani_pins from anon, authenticated;
revoke all on public.mani_pin_attempts from anon, authenticated;

create or replace function public.mani_is_pharmacy_user() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'app') = 'pharmacy', false)
$$;

-- Returns 'admin', 'pharmacist', 'wrong', 'locked', or 'unset' (no PINs chosen yet).
create or replace function public.mani_verify_pin(p_pin text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_role text;
begin
  if not public.mani_is_pharmacy_user() then return 'wrong'; end if;
  if not exists (select 1 from public.mani_pins) then return 'unset'; end if;
  if (select count(*) from public.mani_pin_attempts where not ok and created_at > now() - interval '15 minutes') >= 5 then
    return 'locked';
  end if;
  select role into v_role from public.mani_pins where pin_hash = crypt(coalesce(p_pin,''), pin_hash) limit 1;
  insert into public.mani_pin_attempts (ok) values (v_role is not null);
  return coalesce(v_role, 'wrong');
end $$;

-- First time only (no PINs saved yet): the owner chooses both PINs.
create or replace function public.mani_set_first_pins(p_admin_pin text, p_pharmacist_pin text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.mani_is_pharmacy_user() then return false; end if;
  if coalesce(p_admin_pin,'') !~ '^[0-9]{4}$' or coalesce(p_pharmacist_pin,'') !~ '^[0-9]{4}$' or p_admin_pin = p_pharmacist_pin then return false; end if;
  lock table public.mani_pins in exclusive mode;
  if exists (select 1 from public.mani_pins) then return false; end if;
  insert into public.mani_pins (role, pin_hash) values
    ('admin', crypt(p_admin_pin, gen_salt('bf'))),
    ('pharmacist', crypt(p_pharmacist_pin, gen_salt('bf')));
  return true;
end $$;

-- Admin changes a PIN (needs the current Admin PIN).
create or replace function public.mani_change_pin(p_admin_pin text, p_role text, p_new_pin text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.mani_is_pharmacy_user() or p_role not in ('admin','pharmacist') or coalesce(p_new_pin,'') !~ '^[0-9]{4}$' then return false; end if;
  if (select count(*) from public.mani_pin_attempts where not ok and created_at > now() - interval '15 minutes') >= 5 then return false; end if;
  if not exists (select 1 from public.mani_pins where role = 'admin' and pin_hash = crypt(coalesce(p_admin_pin,''), pin_hash)) then
    insert into public.mani_pin_attempts (ok) values (false);
    return false;
  end if;
  if exists (select 1 from public.mani_pins where role <> p_role and pin_hash = crypt(p_new_pin, pin_hash)) then return false; end if;
  update public.mani_pins set pin_hash = crypt(p_new_pin, gen_salt('bf')), updated_at = now() where role = p_role;
  return true;
end $$;

revoke all on function public.mani_is_pharmacy_user() from public, anon;
revoke all on function public.mani_verify_pin(text) from public, anon;
revoke all on function public.mani_set_first_pins(text, text) from public, anon;
revoke all on function public.mani_change_pin(text, text, text) from public, anon;
grant execute on function public.mani_is_pharmacy_user() to authenticated;
grant execute on function public.mani_verify_pin(text) to authenticated;
grant execute on function public.mani_set_first_pins(text, text) to authenticated;
grant execute on function public.mani_change_pin(text, text, text) to authenticated;
