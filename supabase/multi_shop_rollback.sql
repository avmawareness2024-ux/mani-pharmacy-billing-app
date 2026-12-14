-- Removes everything multi_shop.sql created (all shops' test data too).
-- Generate with: sed 's/__P__/ph_/g' supabase/multi_shop_rollback.sql
drop function if exists __P__change_pin(text, text, text);
drop function if exists __P__verify_pin(text);
drop function if exists __P__create_shop(jsonb);
drop table if exists __P__write_offs, __P__suppliers, __P__customers, __P__doctors, __P__reorder_list, __P__orders,
  __P__manual_sales, __P__expenses, __P__purchases, __P__bills, __P__stock, __P__pin_attempts, __P__shop_pins, __P__shop_members cascade;
drop function if exists __P__current_shop() cascade;
drop table if exists __P__shops cascade;
