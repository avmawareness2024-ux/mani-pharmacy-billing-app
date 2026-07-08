# மணி பார்மசி — Setup Guide

React + Vite + Supabase app. All data (Stock, Bills, Purchases, Expenses,
Manual Sales, Orders, Reorder List) lives in Supabase Postgres, and access
is gated behind real Supabase Auth (email + password).

## 1. Create a Supabase project

Go to [supabase.com](https://supabase.com) → New Project. Wait for it to
finish provisioning, then open **Project Settings → API** and copy:

- **Project URL**
- **anon public** key

## 2. Run the database schema

Open **SQL Editor** in your Supabase project → New query → paste the
entire contents of [`supabase/schema.sql`](supabase/schema.sql) → **Run**.

This creates all 7 tables (`stock`, `bills`, `purchases`, `expenses`,
`manual_sales`, `orders`, `reorder_list`), turns on Row Level Security so
only signed-in users can read/write, and seeds the same demo data that
used to be hardcoded in the prototype.

## 3. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and fill in your Project URL / anon key:

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key-here
```

## 4. Install & run

```bash
npm install
npm run dev
```

Open the printed `http://localhost:5173` URL.

## 5. Create your login

On first launch you'll see a Sign In screen. Click **"புதிய Account
உருவாக்கு"** (create new account) and sign up with an email + password.

By default Supabase requires email confirmation before a new account can
sign in. Either:

- Click the confirmation link Supabase emails you, or
- For faster local testing, go to **Authentication → Providers → Email**
  in your Supabase dashboard and turn **off** "Confirm email".

Once confirmed, sign in — you're in the app, and every bill, stock
update, purchase, expense, and order now writes straight to your
Supabase database.

## Notes

- The "Purchase Bill Photo" AI-reading step is still a UI simulation
  (as in the original prototype) — it fakes OCR results, then writes the
  resulting stock + purchase rows to Supabase for real. Wiring an actual
  OCR/vision API is a separate follow-up.
- Money columns use `double precision` rather than `numeric` so Supabase
  returns real JSON numbers (Postgres `numeric` comes back as a string
  over PostgREST, which breaks `+=`-style totals in JS).
