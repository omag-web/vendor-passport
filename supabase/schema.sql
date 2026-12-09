-- OMAG 50th · Vendor Passport · vendor intake
-- Run once in the Supabase SQL editor (Project → SQL → New query → paste → Run).
-- Safe to re-run: every object is created only if missing, functions are replaced.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Staff who can use admin.html. Add a row after creating the user in
-- Authentication → Users (see README).
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Settings: one switch for now, intake_locked (true = vendors can't edit)
-- ---------------------------------------------------------------------------
create table if not exists public.settings (
  key   text primary key,
  value jsonb not null
);
insert into public.settings (key, value) values ('intake_locked', 'false'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Vendors
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.vendor_status as enum ('not_started', 'submitted', 'approved');
exception when duplicate_object then null; end $$;

create table if not exists public.vendors (
  id            uuid primary key default gen_random_uuid(),
  -- the private link: vendor.html?v=<token>  (96 random bits)
  token         text not null unique default encode(gen_random_bytes(12), 'hex'),
  -- from your sponsor / exhibitor list (admin only)
  company       text not null,
  contact_name  text,
  contact_email text,
  booth         text,
  -- filled in by the vendor
  short_name    text,
  blurb         text,
  website       text,
  category      text,
  lead_email    text,
  logo_data     text,           -- 256 px square image as a data: URL (resized in the browser)
  -- review
  status        public.vendor_status not null default 'not_started',
  submitted_at  timestamptz,
  approved_at   timestamptz,
  approved_by   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint short_name_len check (short_name is null or char_length(short_name) between 1 and 24),
  constraint blurb_len      check (blurb is null or char_length(blurb) <= 160),
  constraint website_https  check (website is null or website ~* '^https://[^[:space:]<>"]+$'),
  constraint lead_email_ok  check (lead_email is null or lead_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint category_ok    check (category is null or category in
    ('Public works','Utilities','Insurance & risk','Public safety','Technology','Finance','Legal','Training & HR','Engineering','Other')),
  constraint logo_ok        check (logo_data is null or
    (char_length(logo_data) <= 300000 and logo_data ~ '^data:image/(png|jpeg|webp);base64,'))
);

create index if not exists vendors_status_idx on public.vendors (status);

-- ---------------------------------------------------------------------------
-- Row level security: the tables are closed to everyone except admins.
-- Vendors never touch the table directly; they go through the two functions
-- below, which only work with a valid token.
-- ---------------------------------------------------------------------------
alter table public.admins   enable row level security;
alter table public.settings enable row level security;
alter table public.vendors  enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "admins manage settings" on public.settings;
create policy "admins manage settings" on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins manage vendors" on public.vendors;
create policy "admins manage vendors" on public.vendors
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Vendor-facing functions (callable with the public anon key)
-- ---------------------------------------------------------------------------
create or replace function public.vendor_get(p_token text)
returns json language plpgsql stable security definer set search_path = public as $$
declare v public.vendors; locked boolean;
begin
  select * into v from public.vendors where token = p_token;
  if not found then return null; end if;
  select (value)::text::boolean into locked from public.settings where key = 'intake_locked';
  return json_build_object(
    'company', v.company, 'booth', v.booth,
    'short_name', v.short_name, 'blurb', v.blurb, 'website', v.website,
    'category', v.category, 'lead_email', coalesce(v.lead_email, v.contact_email),
    'logo_data', v.logo_data, 'status', v.status, 'locked', coalesce(locked, false)
  );
end $$;

create or replace function public.vendor_submit(
  p_token text, p_short_name text, p_blurb text, p_website text,
  p_category text, p_lead_email text, p_logo_data text
) returns json language plpgsql volatile security definer set search_path = public as $$
declare locked boolean; n int;
begin
  select (value)::text::boolean into locked from public.settings where key = 'intake_locked';
  if coalesce(locked, false) then
    raise exception 'Editing is closed. Please contact OMAG to make a change.';
  end if;

  update public.vendors set
    short_name   = nullif(btrim(p_short_name), ''),
    blurb        = nullif(btrim(p_blurb), ''),
    website      = nullif(btrim(p_website), ''),
    category     = nullif(btrim(p_category), ''),
    lead_email   = nullif(lower(btrim(p_lead_email)), ''),
    logo_data    = coalesce(nullif(p_logo_data, ''), logo_data),
    status       = 'submitted',          -- any change goes back for review
    submitted_at = now(),
    approved_at  = null,
    approved_by  = null,
    updated_at   = now()
  where token = p_token;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'This link is not valid.'; end if;

  return public.vendor_get(p_token);
end $$;

revoke all on function public.vendor_get(text) from public;
revoke all on function public.vendor_submit(text, text, text, text, text, text, text) from public;
grant execute on function public.vendor_get(text) to anon, authenticated;
grant execute on function public.vendor_submit(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;

-- What the passport will read later: approved vendors only.
create or replace view public.vendor_cards
with (security_invoker = true) as
  select id, booth, short_name, blurb, website, category, logo_data
  from public.vendors where status = 'approved';
