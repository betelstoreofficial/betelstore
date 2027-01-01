-- Delivery mode chosen in the cart.
-- 'local'     Ahmedabad and Gandhinagar: local courier (Rapido or Porter).
-- 'transport' The rest of Gujarat and the rest of India: rail or bus.
-- NULL on orders placed before this column existed.
alter table public.orders
  add column if not exists delivery_mode text;

do $$
begin
  alter table public.orders
    add constraint orders_delivery_mode_check
    check (delivery_mode is null or delivery_mode in ('local', 'transport'));
exception
  when duplicate_object then null;
end $$;
