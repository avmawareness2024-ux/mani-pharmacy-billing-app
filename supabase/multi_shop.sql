-- ============================================================
-- Multi-shop (subscription) schema for the pharmacy billing app.
-- Every row belongs to one shop (shop_id). A signed-in user sees
-- only their own shop's rows. A new user has no shop until they
-- finish the first-login setup, which calls __P__create_shop().
--
-- __P__ is a table-name prefix. Use it empty ('') in a database
-- that holds only this app, or 'ph_' to keep test tables apart
-- inside a shared database. Generate with:
--   sed 's/__P__/ph_/g' supabase/multi_shop.sql
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- SHOPS ----------
create table if not exists __P__shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tagline text,
  address text,
  town text,
  district text,
  state text default 'Tamil Nadu',
  pincode text,
  phone text,
  email text,
  gstin text,
  dl_no_20 text,           -- Drug Licence, Form 20
  dl_no_21 text,           -- Drug Licence, Form 21
  pharmacist_name text,
  pharmacist_reg_no text,
  logo text,
  language text not null default 'ta-en',
  bill_paper text not null default 'thermal',
  bill_prefix text not null default 'B',
  setup_done boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists __P__shop_members (
  shop_id uuid not null references __P__shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id),
  unique (user_id)          -- one shop per login for now
);

-- PIN hashes: no client access at all (RLS on, no policies).
create table if not exists __P__shop_pins (
  shop_id uuid not null references __P__shops(id) on delete cascade,
  role text not null check (role in ('admin','pharmacist')),
  pin_hash text not null,
  updated_at timestamptz not null default now(),
  primary key (shop_id, role)
);

create table if not exists __P__pin_attempts (
  id bigint generated always as identity primary key,
  shop_id uuid not null references __P__shops(id) on delete cascade,
  ok boolean not null,
  created_at timestamptz not null default now()
);

-- The signed-in user's shop.
create or replace function __P__current_shop() returns uuid
language sql stable security definer set search_path = public as $$
  select shop_id from __P__shop_members where user_id = auth.uid() limit 1
$$;

-- ---------- DATA TABLES (same columns as the single-shop app + shop_id) ----------
create table if not exists __P__stock (
  id integer generated always as identity primary key,
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  name text not null, category text, composition text, mfr text, batch text, hsn text, pack text,
  qty integer not null default 0,
  mrp double precision not null default 0, rate double precision not null default 0, gst double precision not null default 0,
  expiry date, schedule text default 'None', rack text,
  catalogue boolean not null default false, image text,
  created_at timestamptz not null default now()
);

create table if not exists __P__bills (
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  id text not null,
  bill_date text, bill_time text, doctor text, customer_name text, customer_age text,
  items jsonb not null default '[]', total double precision not null default 0,
  created_at timestamptz not null default now(),
  primary key (shop_id, id)
);

create table if not exists __P__purchases (
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  id text not null,
  supplier jsonb, items jsonb not null default '[]', total double precision not null default 0, purchase_date text,
  created_at timestamptz not null default now(),
  primary key (shop_id, id)
);

create table if not exists __P__expenses (
  id integer generated always as identity primary key,
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  type text not null, amount double precision not null, freq text not null default 'monthly', icon text default 'money',
  created_at timestamptz not null default now()
);

create table if not exists __P__manual_sales (
  id integer generated always as identity primary key,
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  sale_date text, amount double precision not null, note text,
  created_at timestamptz not null default now()
);

create table if not exists __P__orders (
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  id text not null,
  product_name text, customer_name text, phone text, amount double precision not null default 0,
  delivery text, status text not null default 'paid', order_date text, payment_method text default 'upi',
  created_at timestamptz not null default now(),
  primary key (shop_id, id)
);

create table if not exists __P__reorder_list (
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  product_id integer not null references __P__stock(id) on delete cascade,
  name text, current_qty integer, order_qty integer default 100, supplier text, reminder_date date,
  created_at timestamptz not null default now(),
  primary key (shop_id, product_id)
);

create table if not exists __P__doctors (
  id integer generated always as identity primary key,
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  name text not null, reg_no text, phone text,
  created_at timestamptz not null default now()
);

create table if not exists __P__customers (
  id integer generated always as identity primary key,
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  name text not null, age text, phone text,
  created_at timestamptz not null default now()
);

create table if not exists __P__suppliers (
  id integer generated always as identity primary key,
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  name text not null, gstin text, address text, phone text,
  created_at timestamptz not null default now()
);

create table if not exists __P__write_offs (
  id integer generated always as identity primary key,
  shop_id uuid not null default __P__current_shop() references __P__shops(id) on delete cascade,
  product_id integer, product_name text not null, qty integer not null, reason text not null default 'Other',
  purchase_date date, note text,
  purchase_value double precision not null default 0, sales_value_lost double precision not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- ROW LEVEL SECURITY ----------
alter table __P__shops enable row level security;
alter table __P__shop_members enable row level security;
alter table __P__shop_pins enable row level security;
alter table __P__pin_attempts enable row level security;

create policy "own shop read" on __P__shops for select to authenticated using (id = __P__current_shop());
create policy "own shop update" on __P__shops for update to authenticated using (id = __P__current_shop()) with check (id = __P__current_shop());
create policy "own membership read" on __P__shop_members for select to authenticated using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['stock','bills','purchases','expenses','manual_sales','orders','reorder_list','doctors','customers','suppliers','write_offs'] loop
    execute format('alter table %I enable row level security', '__P__' || t);
    execute format('create policy "own shop rows" on %I for all to authenticated using (shop_id = __P__current_shop()) with check (shop_id = __P__current_shop())', '__P__' || t);
    execute format('create index if not exists %I on %I (shop_id)', '__P__' || t || '_shop_idx', '__P__' || t);
  end loop;
end $$;

-- No access for signed-out visitors; no direct access to PINs or attempts.
do $$
declare t text;
begin
  foreach t in array array['shops','shop_members','shop_pins','pin_attempts','stock','bills','purchases','expenses','manual_sales','orders','reorder_list','doctors','customers','suppliers','write_offs'] loop
    execute format('revoke all on %I from anon', '__P__' || t);
  end loop;
end $$;
revoke all on __P__shop_pins from authenticated;
revoke all on __P__pin_attempts from authenticated;
revoke insert, delete on __P__shops from authenticated;
revoke insert, update, delete on __P__shop_members from authenticated;

-- ---------- FIRST-LOGIN SETUP ----------
-- p: { name, tagline, address, town, district, state, pincode, phone, email, gstin,
--      dl_no_20, dl_no_21, pharmacist_name, pharmacist_reg_no, logo, language,
--      bill_paper, bill_prefix, admin_pin, pharmacist_pin, doctors: [{name, reg_no}] }
create or replace function __P__create_shop(p jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_shop uuid;
  v_doc jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if exists (select 1 from __P__shop_members where user_id = v_uid) then
    raise exception 'shop already set up for this login';
  end if;
  if coalesce(trim(p->>'name'),'') = '' then raise exception 'shop name required'; end if;
  if coalesce(p->>'admin_pin','') !~ '^[0-9]{4}$' or coalesce(p->>'pharmacist_pin','') !~ '^[0-9]{4}$' then
    raise exception 'PINs must be 4 digits';
  end if;
  if p->>'admin_pin' = p->>'pharmacist_pin' then raise exception 'PINs must be different'; end if;

  insert into __P__shops (name, tagline, address, town, district, state, pincode, phone, email, gstin,
                          dl_no_20, dl_no_21, pharmacist_name, pharmacist_reg_no, logo, language, bill_paper, bill_prefix, created_by)
  values (trim(p->>'name'), p->>'tagline', p->>'address', p->>'town', p->>'district', coalesce(nullif(p->>'state',''),'Tamil Nadu'),
          p->>'pincode', p->>'phone', p->>'email', nullif(upper(p->>'gstin'),''),
          p->>'dl_no_20', p->>'dl_no_21', p->>'pharmacist_name', p->>'pharmacist_reg_no', p->>'logo',
          coalesce(nullif(p->>'language',''),'ta-en'), coalesce(nullif(p->>'bill_paper',''),'thermal'),
          coalesce(nullif(upper(regexp_replace(p->>'bill_prefix','[^A-Za-z]','','g')),''),'B'), v_uid)
  returning id into v_shop;

  insert into __P__shop_members (shop_id, user_id, role) values (v_shop, v_uid, 'owner');
  insert into __P__shop_pins (shop_id, role, pin_hash) values
    (v_shop, 'admin', crypt(p->>'admin_pin', gen_salt('bf'))),
    (v_shop, 'pharmacist', crypt(p->>'pharmacist_pin', gen_salt('bf')));

  insert into __P__doctors (shop_id, name) values (v_shop, 'Walk-in Customer');
  for v_doc in select * from jsonb_array_elements(coalesce(p->'doctors','[]'::jsonb)) loop
    if coalesce(trim(v_doc->>'name'),'') <> '' then
      insert into __P__doctors (shop_id, name, reg_no) values (v_shop, trim(v_doc->>'name'), nullif(v_doc->>'reg_no',''));
    end if;
  end loop;
  return v_shop;
end $$;

-- Returns 'admin', 'pharmacist', 'wrong' or 'locked'. 5 wrong PINs in 15 minutes locks the shop's PIN screen for 15 minutes.
create or replace function __P__verify_pin(p_pin text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_shop uuid := __P__current_shop();
  v_role text;
begin
  if v_shop is null then return 'wrong'; end if;
  if (select count(*) from __P__pin_attempts where shop_id = v_shop and not ok and created_at > now() - interval '15 minutes') >= 5 then
    return 'locked';
  end if;
  select role into v_role from __P__shop_pins where shop_id = v_shop and pin_hash = crypt(coalesce(p_pin,''), pin_hash) limit 1;
  insert into __P__pin_attempts (shop_id, ok) values (v_shop, v_role is not null);
  return coalesce(v_role, 'wrong');
end $$;

-- Admin changes a PIN (needs the current admin PIN).
create or replace function __P__change_pin(p_admin_pin text, p_role text, p_new_pin text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_shop uuid := __P__current_shop();
begin
  if v_shop is null or p_role not in ('admin','pharmacist') or coalesce(p_new_pin,'') !~ '^[0-9]{4}$' then return false; end if;
  if (select count(*) from __P__pin_attempts where shop_id = v_shop and not ok and created_at > now() - interval '15 minutes') >= 5 then
    return false;
  end if;
  if not exists (select 1 from __P__shop_pins where shop_id = v_shop and role = 'admin' and pin_hash = crypt(coalesce(p_admin_pin,''), pin_hash)) then
    insert into __P__pin_attempts (shop_id, ok) values (v_shop, false);
    return false;
  end if;
  if exists (select 1 from __P__shop_pins where shop_id = v_shop and role <> p_role and pin_hash = crypt(p_new_pin, pin_hash)) then
    return false;
  end if;
  update __P__shop_pins set pin_hash = crypt(p_new_pin, gen_salt('bf')), updated_at = now() where shop_id = v_shop and role = p_role;
  return true;
end $$;

revoke all on function __P__current_shop() from public, anon;
revoke all on function __P__create_shop(jsonb) from public, anon;
revoke all on function __P__verify_pin(text) from public, anon;
revoke all on function __P__change_pin(text, text, text) from public, anon;
grant execute on function __P__current_shop() to authenticated;
grant execute on function __P__create_shop(jsonb) to authenticated;
grant execute on function __P__verify_pin(text) to authenticated;
grant execute on function __P__change_pin(text, text, text) to authenticated;
