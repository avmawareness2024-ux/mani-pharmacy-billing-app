-- ============================================================
-- மணி பார்மசி (Mani Pharmacy) — Supabase schema + seed data
-- Run this ONCE in your Supabase project's SQL editor
-- (Dashboard -> SQL Editor -> New query -> paste all -> Run).
--
-- Notes:
--   * Money/decimal columns use `double precision`, not `numeric`,
--     so PostgREST returns them as real JSON numbers instead of
--     strings (numeric would otherwise break `total += x` style
--     arithmetic in the frontend).
--   * Auto ids use `integer generated always as identity` (not
--     bigint) for the same reason — int4 is returned as a native
--     JS number, bigint would come back as a string.
-- ============================================================

-- ---------- STOCK ----------
create table if not exists stock (
  id integer generated always as identity primary key,
  name text not null,
  category text,
  composition text,
  mfr text,
  batch text,
  hsn text,
  pack text,
  qty integer not null default 0,
  mrp double precision not null default 0,
  rate double precision not null default 0,
  gst double precision not null default 0,
  expiry date,
  schedule text default 'None',
  rack text,
  catalogue boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- BILLS ----------
create table if not exists bills (
  id text primary key,
  bill_date text,
  bill_time text,
  doctor text,
  customer_name text,
  customer_age text,
  items jsonb not null default '[]',
  total double precision not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- PURCHASES ----------
create table if not exists purchases (
  id text primary key,
  supplier jsonb,
  items jsonb not null default '[]',
  total double precision not null default 0,
  purchase_date text,
  created_at timestamptz not null default now()
);

-- ---------- EXPENSES ----------
create table if not exists expenses (
  id integer generated always as identity primary key,
  type text not null,
  amount double precision not null,
  freq text not null default 'monthly',
  icon text default 'money',
  created_at timestamptz not null default now()
);

-- ---------- MANUAL SALES (sales entered without a bill) ----------
create table if not exists manual_sales (
  id integer generated always as identity primary key,
  sale_date text,
  amount double precision not null,
  note text,
  created_at timestamptz not null default now()
);

-- ---------- ORDERS (online catalogue orders from customers) ----------
create table if not exists orders (
  id text primary key,
  product_name text,
  customer_name text,
  phone text,
  amount double precision not null default 0,
  delivery text,
  status text not null default 'paid',
  order_date text,
  created_at timestamptz not null default now()
);

-- ---------- REORDER LIST (low-stock items queued for reordering) ----------
create table if not exists reorder_list (
  product_id integer primary key references stock(id) on delete cascade,
  name text,
  current_qty integer,
  order_qty integer default 100,
  supplier text,
  reminder_date date,
  created_at timestamptz not null default now()
);

-- ============================================================
-- Row Level Security — only signed-in users of your pharmacy
-- can read/write. Fits a single-shop owner + staff login model.
-- ============================================================
alter table stock enable row level security;
alter table bills enable row level security;
alter table purchases enable row level security;
alter table expenses enable row level security;
alter table manual_sales enable row level security;
alter table orders enable row level security;
alter table reorder_list enable row level security;

create policy "authenticated read/write stock" on stock
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated read/write bills" on bills
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated read/write purchases" on purchases
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated read/write expenses" on expenses
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated read/write manual_sales" on manual_sales
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated read/write orders" on orders
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated read/write reorder_list" on reorder_list
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ============================================================
-- SEED DATA — the same demo data that used to be hardcoded in
-- the v3 prototype's useState() calls, now living in the DB.
-- ============================================================
insert into stock (name, category, composition, mfr, batch, hsn, pack, qty, mrp, rate, gst, expiry, schedule, rack, catalogue) values
('Paracetamol 500mg', 'Fever & Pain', 'Paracetamol (500mg)', 'CIP', 'PCM2401', '30049099', '10S', 240, 2.5, 1.8, 5, '2027-03-01', 'None', 'A1', false),
('Amoxicillin 250mg', 'Antibiotics', 'Amoxicillin (250mg)', 'CIP', 'AMX0925', '30049091', '10S', 180, 8.0, 6.2, 5, '2026-11-15', 'H', 'B1', false),
('ORS Sachet', 'General Health', 'Oral Rehydration Salts (20.5g)', 'IND', 'ORS0511', '30049039', '1U', 500, 15.0, 11.0, 5, '2027-08-20', 'None', 'A2', true),
('Cetirizine 10mg', 'Allergy', 'Cetirizine Hydrochloride (10mg)', 'SKN', 'CTZ1178', '30049021', '10S', 320, 1.5, 1.0, 5, '2026-09-05', 'None', 'A1', false),
('Diclotal AQ Inj', 'Fever & Pain', 'Diclofenac Sodium (25mg/ml)', 'BLUE', 'ZQ2586', '30049035', '1ML', 60, 27.65, 6.75, 5, '2027-08-01', 'H', 'C1', false),
('Theo Asthalin Tab', 'Respiratory', 'Theophylline (150mg) + Salbutamol (2mg)', 'CIP', 'SA70486', '30049091', '30S', 90, 21.50, 16.38, 5, '2028-10-01', 'H1', 'B2', false),
('Cyclopam Vial Inj', 'Digestive', 'Dicyclomine (10mg) + Paracetamol (500mg)', 'IND', '25DA0008', '30049039', '30ML', 15, 67.41, 51.36, 5, '2027-05-01', 'H', 'C1', false),
('Alprazolam 0.5mg', 'Mental Health', 'Alprazolam (0.5mg)', 'TORR', 'ALP0091', '30049031', '10S', 25, 18.0, 13.5, 5, '2027-01-10', 'X', 'C2', false),
('Baby Diapers (M) 40s', 'Baby Care', 'Baby Care Product', 'HUG', 'DIA5521', '96190010', '40S', 45, 450, 350, 12, '2029-01-01', 'None', 'A3', true),
('Multivitamin Syrup 200ml', 'General Health', 'Multivitamins + Minerals', 'IND', 'MVT2201', '30049099', '200ML', 70, 145, 110, 12, '2027-11-01', 'None', 'A2', true);

insert into bills (id, bill_date, bill_time, doctor, customer_name, customer_age, items, total) values
('MP1001', to_char(now(), 'DD/MM/YYYY'), '10:20 AM', 'Dr. Krishnan MBBS', 'ராமு', '45',
  '[{"id":2,"name":"Amoxicillin 250mg","mrp":8.0,"saleQty":2,"schedule":"H"},{"id":1,"name":"Paracetamol 500mg","mrp":2.5,"saleQty":3,"schedule":"None"}]'::jsonb, 23.5),
('MP1002', to_char(now(), 'DD/MM/YYYY'), '11:05 AM', 'Walk-in Customer', 'செல்வி', '30',
  '[{"id":3,"name":"ORS Sachet","mrp":15.0,"saleQty":1,"schedule":"None"}]'::jsonb, 15.0);

insert into purchases (id, supplier, items, total, purchase_date) values
('PUR201',
  '{"name":"AGS PHARMACEUTICALS PVT LTD","gstin":"33AAGCA1234B1ZP","address":"Tirupattur, Tamil Nadu","invoiceNo":"INV-2607-0498","invoiceDate":""}'::jsonb,
  '[{"name":"Diclotal AQ Inj","qty":10,"rate":6.75},{"name":"Theo Asthalin Tab","qty":10,"rate":16.38}]'::jsonb,
  758.46, to_char(now(), 'DD/MM/YYYY'));

insert into expenses (type, amount, freq, icon) values
('கடை வாடகை', 8000, 'monthly', 'home'),
('சம்பளம் (Staff)', 12000, 'monthly', 'money'),
('மின்சாரம் (Electricity)', 1500, 'monthly', 'flash'),
('இதர செலவுகள்', 500, 'daily', 'grid');

insert into orders (id, product_name, customer_name, amount, delivery, status, order_date) values
('ORD501', 'Multivitamin Syrup 200ml', 'கார்த்திக்', 145, 'pickup', 'paid', to_char(now(), 'DD/MM/YYYY'));
