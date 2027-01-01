-- Customer city on profiles (used by the account page and the admin customer list).
alter table public.profiles add column if not exists city text;
