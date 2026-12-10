-- OMAG 50th · Vendor Passport · vendor intake
-- Run once in the Supabase SQL editor (Project → SQL → New query → paste → Run).
-- Safe to re-run: every object is created only if missing, functions are replaced.

-- On Supabase, pgcrypto lives in the "extensions" schema; functions below search it too.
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

-- (The vendor_cards view is defined at the end of part 2.)


-- ===========================================================================
-- PART 2 · Booth codes, attendees, stamps, daily drawing lists
-- Added Dec 2026. Safe to re-run, and safe to run on a database that already
-- has part 1 (existing vendors get a booth code automatically).
-- ===========================================================================

-- Settings for the drawing. Change them on the Drawing page in admin.
insert into public.settings (key, value) values
  ('threshold',    '8'::jsonb),                                   -- booths needed per day
  ('stamp_days',   '["2027-06-02","2027-06-03","2027-06-04"]'::jsonb),
  ('flag_seconds', '20'::jsonb)                                   -- two booths closer together than this = flagged
on conflict (key) do nothing;

create or replace function public.setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.settings where key = p_key;
$$;
revoke all on function public.setting(text) from public;

-- Conference days run on Oklahoma time.
create or replace function public.event_today()
returns date language sql stable as $$
  select (now() at time zone 'America/Chicago')::date;
$$;

-- ---------------------------------------------------------------------------
-- Booth code: permanent, printed on the table tent as a QR code and as six
-- letters for typing in by hand. It is NOT the vendor's private link.
-- No 0/O, 1/I/L, so it reads cleanly off a sign.
-- ---------------------------------------------------------------------------
create or replace function public.new_booth_code()
returns text language plpgsql volatile set search_path = public, extensions as $$
declare a constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text; b bytea;
begin
  loop
    b := gen_random_bytes(6); c := '';
    for i in 0..5 loop c := c || substr(a, 1 + (get_byte(b, i) % 31), 1); end loop;
    exit when not exists (select 1 from public.vendors where booth_code = c);
  end loop;
  return c;
end $$;

alter table public.vendors add column if not exists booth_code text;
update public.vendors set booth_code = public.new_booth_code() where booth_code is null;
alter table public.vendors alter column booth_code set default public.new_booth_code();
alter table public.vendors alter column booth_code set not null;
do $$ begin
  alter table public.vendors add constraint vendors_booth_code_key unique (booth_code);
exception when duplicate_table or duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Attendees: loaded from the registration export (Drawing page → Import).
-- pass_token is what an attendee's phone holds once their badge is matched.
-- ---------------------------------------------------------------------------
create table if not exists public.attendees (
  id           uuid primary key default gen_random_uuid(),
  reg_id       text not null unique,          -- registration number, as on the badge
  name         text not null,
  municipality text,
  email        text,
  eligible     boolean not null default true, -- false = staff, vendor, etc. (can't win)
  pass_token   text not null unique default encode(gen_random_bytes(12), 'hex'),
  created_at   timestamptz not null default now()
);

-- One row per attendee per booth per day. The unique key is the rule
-- "repeat scans don't add visits", enforced by the database itself.
create table if not exists public.stamps (
  id             bigint generated always as identity primary key,
  attendee_id    uuid not null references public.attendees(id) on delete cascade,
  vendor_id      uuid not null references public.vendors(id)   on delete cascade,
  event_day      date not null,
  stamped_at     timestamptz not null default now(),
  source         text not null default 'scan' check (source in ('scan', 'staff')),
  added_by       text,                          -- staff email for manual stamps
  shared_contact boolean not null default false,
  flagged        boolean not null default false,
  unique (attendee_id, vendor_id, event_day)
);
create index if not exists stamps_day_idx    on public.stamps (event_day, attendee_id);
create index if not exists stamps_vendor_idx on public.stamps (vendor_id, event_day);

alter table public.attendees enable row level security;
alter table public.stamps    enable row level security;

drop policy if exists "admins manage attendees" on public.attendees;
create policy "admins manage attendees" on public.attendees
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins manage stamps" on public.stamps;
create policy "admins manage stamps" on public.stamps
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Daily totals for the drawing (admins only: the view runs with the caller's rights).
create or replace view public.daily_counts
with (security_invoker = true) as
  select s.event_day, a.id as attendee_id, a.reg_id, a.name, a.municipality, a.eligible,
         count(*)::int                           as visits,
         count(*) filter (where s.flagged)::int  as flagged,
         count(*) filter (where s.source = 'staff')::int as staff_added,
         max(s.stamped_at)                       as last_stamp,
         count(*) filter (where s.source = 'offline')::int as offline
  from public.stamps s join public.attendees a on a.id = s.attendee_id
  group by s.event_day, a.id;

-- ---------------------------------------------------------------------------
-- Public functions (anon key). Each needs a secret: a pass token or a booth code.
-- ---------------------------------------------------------------------------
create or replace function public.card_json(v public.vendors)
returns json language sql stable as $$
  select json_build_object('code', v.booth_code, 'booth', v.booth, 'short_name', v.short_name,
    'blurb', v.blurb, 'website', v.website, 'category', v.category, 'logo_data', v.logo_data);
$$;

-- What a booth QR shows before or outside the conference: the card only.
create or replace function public.booth_card(p_code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare v public.vendors;
begin
  select * into v from public.vendors where booth_code = upper(btrim(p_code)) and status = 'approved';
  if not found then return null; end if;
  return public.card_json(v);
end $$;

-- The attendee's passport for today.
create or replace function public.passport_get(p_pass text)
returns json language plpgsql stable security definer set search_path = public as $$
declare a public.attendees; d date := public.event_today();
begin
  select * into a from public.attendees where pass_token = p_pass;
  if not found then return null; end if;
  return json_build_object(
    'name', a.name, 'municipality', a.municipality, 'day', d,
    'open', public.setting('stamp_days') ? d::text,
    'threshold', (public.setting('threshold'))::text::int,
    'stamps', coalesce((
      select json_agg(json_build_object('code', v.booth_code, 'short_name', v.short_name, 'booth', v.booth,
               'logo_data', v.logo_data, 'at', s.stamped_at, 'shared', s.shared_contact) order by s.stamped_at)
      from public.stamps s join public.vendors v on v.id = s.vendor_id
      where s.attendee_id = a.id and s.event_day = d), '[]'::json));
end $$;

-- Scan a booth. Returns status: stamped | repeat | closed (not a stamp day: card only).
create or replace function public.passport_stamp(p_pass text, p_code text)
returns json language plpgsql volatile security definer set search_path = public as $$
declare a public.attendees; v public.vendors; d date := public.event_today();
        n int; is_flagged boolean; result text;
begin
  select * into a from public.attendees where pass_token = p_pass;
  if not found then raise exception 'This passport isn''t recognized. Scan your badge again.'; end if;
  select * into v from public.vendors where booth_code = upper(btrim(p_code)) and status = 'approved';
  if not found then raise exception 'That booth code isn''t active.'; end if;

  if not (public.setting('stamp_days') ? d::text) then
    result := 'closed';
  else
    -- two different booths within a few seconds: allowed, but marked for staff to look at
    select exists (select 1 from public.stamps
      where attendee_id = a.id and event_day = d and vendor_id <> v.id
        and stamped_at > now() - make_interval(secs => (public.setting('flag_seconds'))::text::int))
      into is_flagged;
    insert into public.stamps (attendee_id, vendor_id, event_day, flagged)
      values (a.id, v.id, d, is_flagged)
      on conflict (attendee_id, vendor_id, event_day) do nothing;
    get diagnostics n = row_count;
    result := case when n = 1 then 'stamped' else 'repeat' end;
  end if;

  return json_build_object('status', result, 'card', public.card_json(v),
    'count', (select count(*) from public.stamps where attendee_id = a.id and event_day = d),
    'threshold', (public.setting('threshold'))::text::int);
end $$;

-- Undo a stamp made in the last minute (the 5-second undo on the phone).
create or replace function public.passport_undo(p_pass text, p_code text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  delete from public.stamps s using public.attendees a, public.vendors v
  where a.pass_token = p_pass and v.booth_code = upper(btrim(p_code))
    and s.attendee_id = a.id and s.vendor_id = v.id and s.event_day = public.event_today()
    and s.source = 'scan' and s.stamped_at > now() - interval '1 minute';
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- "Share my contact" switch on the vendor sheet (today's stamp at that booth).
create or replace function public.passport_share(p_pass text, p_code text, p_share boolean)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  update public.stamps s set shared_contact = p_share
  from public.attendees a, public.vendors v
  where a.pass_token = p_pass and v.booth_code = upper(btrim(p_code))
    and s.attendee_id = a.id and s.vendor_id = v.id and s.event_day = public.event_today();
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- The vendor's live numbers and opted-in leads, on their private link.
create or replace function public.vendor_stats(p_token text)
returns json language plpgsql stable security definer set search_path = public as $$
declare v public.vendors; d date := public.event_today();
begin
  select * into v from public.vendors where token = p_token;
  if not found then return null; end if;
  return json_build_object(
    'code', v.booth_code, 'today', d,
    'visits_today', (select count(*) from public.stamps where vendor_id = v.id and event_day = d),
    'visits_total', (select count(*) from public.stamps where vendor_id = v.id),
    'by_day', coalesce((select json_agg(json_build_object('day', event_day, 'visits', c) order by event_day)
       from (select event_day, count(*) c from public.stamps where vendor_id = v.id group by event_day) x), '[]'::json),
    'leads', coalesce((select json_agg(json_build_object('name', a.name, 'municipality', a.municipality,
               'email', a.email, 'at', s.stamped_at) order by s.stamped_at desc)
       from public.stamps s join public.attendees a on a.id = s.attendee_id
       where s.vendor_id = v.id and s.shared_contact), '[]'::json));
end $$;

revoke all on function public.booth_card(text)              from public;
revoke all on function public.passport_get(text)            from public;
revoke all on function public.passport_stamp(text, text)    from public;
revoke all on function public.passport_undo(text, text)     from public;
revoke all on function public.passport_share(text, text, boolean) from public;
revoke all on function public.vendor_stats(text)            from public;
grant execute on function public.booth_card(text)              to anon, authenticated;
grant execute on function public.passport_get(text)            to anon, authenticated;
grant execute on function public.passport_stamp(text, text)    to anon, authenticated;
grant execute on function public.passport_undo(text, text)     to anon, authenticated;
grant execute on function public.passport_share(text, text, boolean) to anon, authenticated;
grant execute on function public.vendor_stats(text)            to anon, authenticated;

-- The card view now includes the booth code (used by the passport list).
drop view if exists public.vendor_cards;
create view public.vendor_cards
with (security_invoker = true) as
  select id, booth, booth_code, short_name, blurb, website, category, logo_data
  from public.vendors where status = 'approved';


-- ===========================================================================
-- PART 3 · Several drawings a day, one prize per person per day, cutoff
-- Added Dec 2026. Safe to re-run.
-- ===========================================================================

-- Visits stop counting this many minutes before each drawing.
insert into public.settings (key, value) values ('cutoff_minutes', '60'::jsonb)
on conflict (key) do nothing;

-- Everyone who won. The unique key is the rule "one prize per person per day".
create table if not exists public.winners (
  id          bigint generated always as identity primary key,
  event_day   date not null,
  attendee_id uuid not null references public.attendees(id) on delete cascade,
  prize       text,
  drawn_at    timestamptz not null default now(),
  drawn_by    text,
  unique (event_day, attendee_id)
);
alter table public.winners enable row level security;
drop policy if exists "admins manage winners" on public.winners;
create policy "admins manage winners" on public.winners
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- The pool for one drawing: visits on that day made before p_before (the drawing
-- time minus the cutoff), and whether the person has already won that day.
-- Runs with the caller's rights, so only admins get rows back.
create or replace function public.drawing_counts(p_day date, p_before timestamptz)
returns table (attendee_id uuid, reg_id text, name text, municipality text, eligible boolean,
               visits int, flagged int, staff_added int, last_stamp timestamptz, won boolean)
language sql stable security invoker set search_path = public as $$
  select a.id, a.reg_id, a.name, a.municipality, a.eligible,
         count(*)::int,
         count(*) filter (where s.flagged)::int,
         count(*) filter (where s.source = 'staff')::int,
         max(s.stamped_at),
         exists (select 1 from public.winners w where w.event_day = p_day and w.attendee_id = a.id)
  from public.stamps s join public.attendees a on a.id = s.attendee_id
  where s.event_day = p_day and s.stamped_at <= p_before
  group by a.id;
$$;
revoke all on function public.drawing_counts(date, timestamptz) from public;
grant execute on function public.drawing_counts(date, timestamptz) to authenticated;


-- ===========================================================================
-- PART 4 · Conference app: schedule, public vendor directory
-- Added Dec 2026. Safe to re-run. The program is filled from the Working Plan
-- only when the sessions table is empty; after that, edit it on sessions.html.
-- ===========================================================================

-- The conference is Wednesday to Friday; Tuesday June 1 is setup only.
update public.settings set value = '["2027-06-02","2027-06-03","2027-06-04"]'::jsonb
where key = 'stamp_days' and value = '["2027-06-01","2027-06-02","2027-06-03","2027-06-04"]'::jsonb;

create table if not exists public.sessions (
  id          uuid primary key default gen_random_uuid(),
  day         date not null check (day between '2027-06-01' and '2027-06-04'),
  starts      time not null,
  ends        time not null,
  kind        text not null default 'session' check (kind in
                ('keynote','session','lab','block','meal','vendor_break','closing','challenge','evening','general')),
  track       text check (track is null or track in ('HR / Legal','Public Safety','Public Works','Leadership / Administration')),
  room        text check (room is null or char_length(room) <= 60),
  title       text not null check (char_length(title) between 1 and 140),
  description text check (description is null or char_length(description) <= 1200),
  speakers    text check (speakers is null or char_length(speakers) <= 300),
  audience    text check (audience is null or char_length(audience) <= 200),
  credit      text check (credit is null or char_length(credit) <= 200),
  published   boolean not null default false,
  updated_at  timestamptz not null default now(),
  constraint ends_after_starts check (ends > starts)
);
create index if not exists sessions_day_idx on public.sessions (day, starts);

alter table public.sessions enable row level security;
drop policy if exists "admins manage sessions" on public.sessions;
create policy "admins manage sessions" on public.sessions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Anyone can read what is published: the schedule is public.
drop policy if exists "anyone reads published sessions" on public.sessions;
create policy "anyone reads published sessions" on public.sessions
  for select to anon, authenticated using (published);
grant select on public.sessions to anon, authenticated;

insert into public.sessions (day, starts, ends, kind, track, room, title, description, speakers, published)
select v.day::date, v.starts::time, v.ends::time, v.kind, v.track, v.room, v.title, v.description, v.speakers, v.published
from (values
  ('2027-06-02', '08:00', '09:00', 'meal', null, 'Sunrise Ballroom', 'Continental breakfast', null, null, true),
  ('2027-06-02', '08:00', '09:00', 'challenge', null, 'Oklahoma River Boardroom', 'Innovation Challenge presentations', 'Five 10-minute presentation appointments for selected municipalities.', null, true),
  ('2027-06-02', '09:00', '10:00', 'keynote', null, 'Sunrise Ballroom', 'Keynote: Bill Tackett on Risk', null, 'Bill Tackett', true),
  ('2027-06-02', '10:00', '10:30', 'vendor_break', null, 'Sunset Ballroom', 'Vendor break', 'Time in the exhibit hall, with no sessions running against it.', null, true),
  ('2027-06-02', '10:30', '11:15', 'block', null, null, 'Breakout 1', 'One 45-minute session in each track room.', null, true),
  ('2027-06-02', '10:30', '12:00', 'lab', 'Public Safety', 'Sunrise Ballroom', 'Public Safety / Law Enforcement Risk Lab', 'A 90-minute simulation at team tables. Choose this or two breakout sessions.', null, true),
  ('2027-06-02', '11:25', '12:10', 'block', null, null, 'Breakout 2', 'One 45-minute session in each track room.', null, true),
  ('2027-06-02', '12:15', '13:15', 'meal', null, 'Sunrise Ballroom', 'Lunch', null, null, true),
  ('2027-06-02', '13:15', '14:00', 'block', null, null, 'Breakout 3', 'One 45-minute session in each track room.', null, true),
  ('2027-06-02', '13:15', '14:45', 'lab', 'Public Safety', 'Sunrise Ballroom', 'Emergency Management Risk Lab', 'A severe weather tabletop at team tables. Choose this or two breakout sessions.', null, true),
  ('2027-06-02', '14:10', '14:55', 'block', null, null, 'Breakout 4', 'One 45-minute session in each track room.', null, true),
  ('2027-06-02', '14:55', '15:25', 'vendor_break', null, 'Sunset Ballroom', 'Vendor break', 'Time in the exhibit hall, with no sessions running against it.', null, true),
  ('2027-06-02', '15:25', '16:00', 'closing', null, 'Sunrise Ballroom', 'Day closing', 'Takeaways, the anniversary feature, announcements and the vendor passport drawings.', null, true),
  ('2027-06-02', '18:00', '20:00', 'evening', null, null, 'Riverside Risk Rendezvous', 'Heavy appetizers, drinks and entertainment.', null, false),
  ('2027-06-03', '08:00', '09:00', 'meal', null, 'Sunrise Ballroom', 'Continental breakfast', null, null, true),
  ('2027-06-03', '08:00', '09:00', 'challenge', null, 'Oklahoma River Boardroom', 'Innovation Challenge presentations', 'The remaining five presentation appointments.', null, true),
  ('2027-06-03', '09:00', '10:00', 'keynote', null, 'Sunrise Ballroom', 'Keynote: Amy Downs on Resilience', null, 'Amy Downs', true),
  ('2027-06-03', '10:00', '10:25', 'vendor_break', null, 'Sunset Ballroom', 'Vendor break', 'Time in the exhibit hall, with no sessions running against it.', null, true),
  ('2027-06-03', '10:25', '11:10', 'block', null, null, 'Breakout 5', 'One 45-minute session in each track room.', null, true),
  ('2027-06-03', '10:25', '11:55', 'lab', 'HR / Legal', 'Sunrise Ballroom', 'HR / Workforce Risk Lab', 'An employee lifecycle exercise at team tables. Choose this or two breakout sessions.', null, true),
  ('2027-06-03', '11:20', '12:05', 'block', null, null, 'Breakout 6', 'One 45-minute session in each track room.', null, true),
  ('2027-06-03', '12:10', '13:40', 'meal', null, 'Sunrise Ballroom', 'Innovation Challenge finale and anniversary awards lunch', 'Three finalists pitch, attendees vote on their phones, and the $10,000 winner is announced.', null, true),
  ('2027-06-03', '13:40', '14:25', 'block', null, null, 'Breakout 7', 'One 45-minute session in each track room.', null, true),
  ('2027-06-03', '13:40', '15:10', 'lab', 'Public Works', 'Sunrise Ballroom', 'Public Works Risk Lab', 'A sewer, utility or infrastructure disruption scenario at team tables. Choose this or two breakout sessions.', null, true),
  ('2027-06-03', '14:35', '15:20', 'block', null, null, 'Breakout 8', 'One 45-minute session in each track room.', null, true),
  ('2027-06-03', '15:20', '15:45', 'vendor_break', null, 'Sunset Ballroom', 'Vendor break', 'Time in the exhibit hall, with no sessions running against it.', null, true),
  ('2027-06-03', '15:45', '16:00', 'closing', null, 'Sunrise Ballroom', 'Day closing', 'Announcements and the vendor passport drawings.', null, true),
  ('2027-06-04', '08:00', '09:00', 'meal', null, 'Sunrise Ballroom', 'Continental breakfast', null, null, true),
  ('2027-06-04', '09:00', '10:00', 'keynote', null, 'Sunrise Ballroom', 'Keynote: Ann Gergen on the Road Ahead', null, 'Ann Gergen', true),
  ('2027-06-04', '10:00', '10:30', 'vendor_break', null, 'Sunset Ballroom', 'Vendor break', 'Time in the exhibit hall, with no sessions running against it.', null, true),
  ('2027-06-04', '10:30', '11:15', 'block', null, null, 'Breakout 9', 'One 45-minute session in each track room.', null, true),
  ('2027-06-04', '10:30', '12:00', 'lab', null, 'Sunrise Ballroom', 'Technology / AI Risk Lab', 'Guided municipal AI tasks, then an incident to work through at team tables. Choose this or two breakout sessions.', null, true),
  ('2027-06-04', '11:25', '12:10', 'block', null, null, 'Breakout 10', 'One 45-minute session in each track room.', null, true),
  ('2027-06-04', '12:15', '13:15', 'meal', null, 'Sunrise Ballroom', 'Lunch', null, null, true),
  ('2027-06-04', '13:15', '13:35', 'general', null, 'Sunrise Ballroom', 'Reflection and municipal action planning', null, null, true),
  ('2027-06-04', '13:35', '14:00', 'closing', null, 'Sunrise Ballroom', 'Final closing', 'Vendor passport drawings, acknowledgments and next steps.', null, true)
) as v(day, starts, ends, kind, track, room, title, description, speakers, published)
where not exists (select 1 from public.sessions);

-- The exhibitor directory in the app: approved vendor cards only, no contacts or tokens.
create or replace function public.vendor_directory()
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('code', booth_code, 'booth', booth, 'short_name', short_name,
           'blurb', blurb, 'website', website, 'category', category, 'logo_data', logo_data)
         order by lower(short_name)), '[]'::json)
  from public.vendors where status = 'approved';
$$;
revoke all on function public.vendor_directory() from public;
grant execute on function public.vendor_directory() to anon, authenticated;


-- ===========================================================================
-- PART 5 · Innovation Challenge ballot
-- Added Dec 2026. Safe to re-run. One vote per eligible attendee, only while
-- staff have voting open (ballot.html).
-- ===========================================================================

insert into public.settings (key, value) values
  ('ballot_state', '"setup"'::jsonb),      -- setup | open | closed
  ('ballot_closes_at', 'null'::jsonb)      -- optional end time while open
on conflict (key) do nothing;

create table if not exists public.ballot_finalists (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),     -- the municipality
  project     text check (project is null or char_length(project) <= 140),
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);

-- The primary key is the rule: one vote per attendee.
create table if not exists public.ballot_votes (
  attendee_id uuid primary key references public.attendees(id) on delete cascade,
  finalist_id uuid not null references public.ballot_finalists(id) on delete cascade,
  voted_at    timestamptz not null default now(),
  source      text not null default 'phone' check (source in ('phone', 'paper')),
  entered_by  text
);

alter table public.ballot_finalists enable row level security;
alter table public.ballot_votes     enable row level security;
drop policy if exists "admins manage finalists" on public.ballot_finalists;
create policy "admins manage finalists" on public.ballot_finalists
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins manage votes" on public.ballot_votes;
create policy "admins manage votes" on public.ballot_votes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.ballot_is_open()
returns boolean language sql stable security definer set search_path = public as $$
  select public.setting('ballot_state') = '"open"'::jsonb
     and (public.setting('ballot_closes_at') is null or public.setting('ballot_closes_at') = 'null'::jsonb
          or now() < (public.setting('ballot_closes_at') #>> '{}')::timestamptz);
$$;

-- What the vote page shows. p_pass may be null (no passport on this phone).
create or replace function public.ballot_get(p_pass text)
returns json language plpgsql stable security definer set search_path = public as $$
declare a public.attendees; mine uuid; st text;
begin
  st := case when public.ballot_is_open() then 'open'
             when public.setting('ballot_state') = '"setup"'::jsonb then 'setup' else 'closed' end;
  if p_pass is not null then
    select * into a from public.attendees where pass_token = p_pass;
    if found then select finalist_id into mine from public.ballot_votes where attendee_id = a.id; end if;
  end if;
  return json_build_object(
    'state', st,
    'closes_at', case when st = 'open' then public.setting('ballot_closes_at') #>> '{}' end,
    'finalists', coalesce((select json_agg(json_build_object('id', id, 'name', name, 'project', project) order by sort, name)
                           from public.ballot_finalists), '[]'::json),
    'voter', case when a.id is null then null
                  else json_build_object('name', a.name, 'eligible', a.eligible, 'voted_for', mine) end);
end $$;

-- Cast a vote. Returns 'voted' or 'already' (with the earlier choice); errors otherwise.
create or replace function public.ballot_vote(p_pass text, p_finalist uuid)
returns json language plpgsql volatile security definer set search_path = public as $$
declare a public.attendees; n int; mine uuid;
begin
  select * into a from public.attendees where pass_token = p_pass;
  if not found then raise exception 'This passport isn''t recognized. Stop by the registration desk.'; end if;
  if not a.eligible then raise exception 'OMAG staff and vendors can''t vote in the Innovation Challenge.'; end if;
  if not public.ballot_is_open() then raise exception 'Voting is closed.'; end if;
  if not exists (select 1 from public.ballot_finalists where id = p_finalist) then raise exception 'Pick one of the finalists.'; end if;
  insert into public.ballot_votes (attendee_id, finalist_id) values (a.id, p_finalist)
    on conflict (attendee_id) do nothing;
  get diagnostics n = row_count;
  select finalist_id into mine from public.ballot_votes where attendee_id = a.id;
  return json_build_object('status', case when n = 1 then 'voted' else 'already' end, 'voted_for', mine);
end $$;

revoke all on function public.ballot_is_open()           from public;
revoke all on function public.ballot_get(text)           from public;
revoke all on function public.ballot_vote(text, uuid)    from public;
grant execute on function public.ballot_is_open()        to anon, authenticated;
grant execute on function public.ballot_get(text)        to anon, authenticated;
grant execute on function public.ballot_vote(text, uuid) to anon, authenticated;


-- ===========================================================================
-- PART 6 · Scans made without signal
-- Added Dec 2026. Safe to re-run. A phone with no connection saves each scan
-- with its time and sends it later; this accepts it at that time, within limits.
-- ===========================================================================

alter table public.stamps add column if not exists synced_at timestamptz;   -- when a saved scan arrived
alter table public.stamps drop constraint if exists stamps_source_check;
alter table public.stamps add constraint stamps_source_check check (source in ('scan', 'staff', 'offline'));

-- Daily totals now also count scans that arrived later from a phone that was offline.
create or replace view public.daily_counts
with (security_invoker = true) as
  select s.event_day, a.id as attendee_id, a.reg_id, a.name, a.municipality, a.eligible,
         count(*)::int                           as visits,
         count(*) filter (where s.flagged)::int  as flagged,
         count(*) filter (where s.source = 'staff')::int as staff_added,
         max(s.stamped_at)                       as last_stamp,
         count(*) filter (where s.source = 'offline')::int as offline
  from public.stamps s join public.attendees a on a.id = s.attendee_id
  group by s.event_day, a.id;

-- A scan saved on the phone. p_at is when it was scanned (the phone's clock).
-- Limits: no more than 2 minutes in the future (clock drift), no more than 6 hours
-- old, and it counts on the day it was scanned, by that day's rules.
create or replace function public.passport_stamp_at(p_pass text, p_code text, p_at timestamptz)
returns json language plpgsql volatile security definer set search_path = public as $$
declare a public.attendees; v public.vendors; d date; n int; is_flagged boolean; result text;
begin
  select * into a from public.attendees where pass_token = p_pass;
  if not found then raise exception 'This passport isn''t recognized. Scan your badge again.'; end if;
  select * into v from public.vendors where booth_code = upper(btrim(p_code)) and status = 'approved';
  if not found then raise exception 'That booth code isn''t active.'; end if;
  if p_at is null or p_at > now() + interval '2 minutes' then
    raise exception 'That saved scan has the wrong time on it. Check the phone''s clock, or visit the help desk.';
  end if;
  if p_at < now() - interval '6 hours' then
    raise exception 'That saved scan is too old to count. Visit the help desk if it should.';
  end if;
  d := (p_at at time zone 'America/Chicago')::date;

  if not (public.setting('stamp_days') ? d::text) then
    result := 'closed';
  else
    select exists (select 1 from public.stamps
      where attendee_id = a.id and event_day = d and vendor_id <> v.id
        and abs(extract(epoch from (stamped_at - p_at))) < (public.setting('flag_seconds'))::text::int)
      into is_flagged;
    insert into public.stamps (attendee_id, vendor_id, event_day, stamped_at, source, synced_at, flagged)
      values (a.id, v.id, d, p_at, 'offline', now(), is_flagged)
      on conflict (attendee_id, vendor_id, event_day) do nothing;
    get diagnostics n = row_count;
    result := case when n = 1 then 'stamped' else 'repeat' end;
  end if;

  return json_build_object('status', result, 'day', d,
    'count', (select count(*) from public.stamps where attendee_id = a.id and event_day = d));
end $$;

revoke all on function public.passport_stamp_at(text, text, timestamptz) from public;
grant execute on function public.passport_stamp_at(text, text, timestamptz) to anon, authenticated;


-- ===========================================================================
-- PART 7 · Winners in the app
-- Added Dec 2026. Safe to re-run. Prize and winner, shown as first name and last
-- initial with their city or town, the same as announced on stage.
-- ===========================================================================

create or replace function public.winners_public()
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'day', w.event_day, 'prize', w.prize, 'town', a.municipality,
           'name', n.parts[1] || case when array_length(n.parts, 1) > 1
                                       then ' ' || left(n.parts[array_length(n.parts, 1)], 1) || '.' else '' end)
         order by w.event_day desc, w.drawn_at), '[]'::json)
  from public.winners w
  join public.attendees a on a.id = w.attendee_id
  cross join lateral (select regexp_split_to_array(btrim(a.name), '\s+') as parts) n;
$$;
revoke all on function public.winners_public() from public;
grant execute on function public.winners_public() to anon, authenticated;


-- ===========================================================================
-- PART 8 · Suggested itineraries
-- Added Dec 2026. Safe to re-run. A named path through the program (for example
-- "Police chiefs") that attendees can add to My schedule in one tap.
-- ===========================================================================

create table if not exists public.paths (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  description text check (description is null or char_length(description) <= 240),
  session_ids uuid[] not null default '{}',
  sort        int not null default 0,
  published   boolean not null default false,
  updated_at  timestamptz not null default now()
);

alter table public.paths enable row level security;
drop policy if exists "admins manage paths" on public.paths;
create policy "admins manage paths" on public.paths
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "anyone reads published paths" on public.paths;
create policy "anyone reads published paths" on public.paths
  for select to anon, authenticated using (published);
grant select on public.paths to anon, authenticated;


-- ===========================================================================
-- PART 9 · OMAG 50 Wall (shout-outs and photos on the TV screens)
-- Added Dec 2026. Safe to re-run. Anyone can send a post; it waits until a
-- staff member (anyone on the admins list) approves it. The TV page only ever
-- sees approved posts.
-- ===========================================================================

create table if not exists public.wall_posts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default '' check (char_length(name) <= 40),
  org         text not null default '' check (char_length(org) <= 60),
  message     text not null default '' check (char_length(message) <= 200),
  image_data  text check (image_data is null or (char_length(image_data) <= 900000
                and image_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  status      text not null default 'pending'
                check (status in ('pending', 'approved', 'rejected', 'removed')),
  created_at  timestamptz not null default now(),
  approved_at timestamptz,
  approved_by text,
  check (message <> '' or image_data is not null)
);
create index if not exists wall_posts_status_idx on public.wall_posts (status, approved_at desc);

alter table public.wall_posts enable row level security;
drop policy if exists "admins manage wall posts" on public.wall_posts;
create policy "admins manage wall posts" on public.wall_posts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Send a post from a phone. Returns 'ok' or 'busy'.
create or replace function public.wall_post(p_name text, p_org text, p_message text, p_image text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.wall_posts where status = 'pending') >= 500 then
    return 'busy';
  end if;
  insert into public.wall_posts (name, org, message, image_data)
  values (left(btrim(coalesce(p_name, '')), 40), left(btrim(coalesce(p_org, '')), 60),
          btrim(coalesce(p_message, '')), nullif(p_image, ''));
  return 'ok';
end $$;

-- Approved posts for the TV page, newest first, without the photos (each photo
-- is fetched once with wall_image so the screen isn't downloading them every few seconds).
create or replace function public.wall_feed(p_limit int default 60)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'id', id, 'name', name, 'org', org, 'message', message,
           'has_image', image_data is not null, 'approved_at', approved_at)
         order by approved_at desc), '[]'::json)
  from (select * from public.wall_posts where status = 'approved'
        order by approved_at desc limit least(greatest(coalesce(p_limit, 60), 1), 200)) w;
$$;

-- One photo. The public gets photos of approved posts only; staff get any.
create or replace function public.wall_image(p_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select image_data from public.wall_posts
  where id = p_id and (status = 'approved' or public.is_admin());
$$;

-- The moderation page's lists, also without the photos.
create or replace function public.wall_admin_list(p_status text, p_limit int default 200)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not on the admins list'; end if;
  return (select coalesce(json_agg(json_build_object(
           'id', id, 'name', name, 'org', org, 'message', message,
           'has_image', image_data is not null, 'created_at', created_at, 'approved_at', approved_at)
         order by case when p_status = 'approved' then approved_at end desc, created_at), '[]'::json)
    from (select * from public.wall_posts where status = p_status
          order by case when p_status = 'approved' then approved_at end desc nulls last, created_at
          limit least(greatest(coalesce(p_limit, 200), 1), 500)) w);
end $$;

revoke all on function public.wall_post(text, text, text, text) from public;
revoke all on function public.wall_feed(int) from public;
revoke all on function public.wall_image(uuid) from public;
revoke all on function public.wall_admin_list(text, int) from public;
grant execute on function public.wall_post(text, text, text, text) to anon, authenticated;
grant execute on function public.wall_feed(int) to anon, authenticated;
grant execute on function public.wall_image(uuid) to anon, authenticated;
grant execute on function public.wall_admin_list(text, int) to authenticated;
