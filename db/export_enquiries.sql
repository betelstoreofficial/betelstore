-- Export enquiries submitted from /export.
-- Run against Supabase project ohlovnugqjktbayxgmku (public schema).

create table if not exists public.export_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  business text,
  destination text not null,
  contact text not null,
  email text,
  variety text,
  quantity text,
  unit text,
  frequency text,
  needed_by text,
  airport text,
  notes text,
  status text not null default 'new' check (status in ('new', 'contacted', 'quoted', 'closed')),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists export_enquiries_created_at_idx
  on public.export_enquiries (created_at desc);

-- Only the server (service role) reads and writes enquiries; no public policies.
alter table public.export_enquiries enable row level security;
