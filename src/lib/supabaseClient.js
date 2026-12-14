import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase env vars missing. Copy .env.example to .env and fill in your project URL/anon key.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Multi-shop (subscription) mode. Off by default, so the single-shop
// Mani Pharmacy deployment behaves exactly as before. When on, every
// table and function name gets TABLE_PREFIX (e.g. 'ph_' for test tables
// kept apart inside a shared database) and each login has its own shop.
export const MULTI_SHOP = import.meta.env.VITE_MULTI_SHOP === '1';
export const TABLE_PREFIX = MULTI_SHOP ? (import.meta.env.VITE_TABLE_PREFIX || '') : '';
export const tbl = (name) => TABLE_PREFIX + name;
