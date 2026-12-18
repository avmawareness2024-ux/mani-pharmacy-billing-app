-- Undo supabase/mani_pin.sql. First put the live app back on a version that does not call mani_verify_pin.
drop function if exists public.mani_change_pin(text, text, text);
drop function if exists public.mani_set_first_pins(text, text);
drop function if exists public.mani_verify_pin(text);
drop function if exists public.mani_is_pharmacy_user();
drop table if exists public.mani_pin_attempts;
drop table if exists public.mani_pins;
