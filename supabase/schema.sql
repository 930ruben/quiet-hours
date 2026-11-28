-- Quiet Hours demo schema. Paste into the Supabase SQL editor and run, then run seed.sql.
--
-- ⚠️  NOT PRODUCTION-SAFE. Row-level security is enabled but the policies below let the public
-- anon key read and write every row, and reset_demo() lets anyone wipe and reseed the data.
-- That's deliberate for a no-login hackathon demo. Never reuse these policies for real data.


drop table if exists demo_meta cascade;
drop table if exists bookings cascade;
drop table if exists employees cascade;
drop table if exists employers cascade;
drop table if exists cafes cascade;

create table cafes (
  id                text primary key,
  name              text not null,
  address           text not null,
  street            text not null,
  location_note     text not null,
  lat               double precision not null,
  lng               double precision not null,
  wifi_rating       int not null check (wifi_rating between 1 and 5),
  sockets           text not null,
  noise_level       text not null,
  quiet_hours       jsonb not null,   -- {"mon":{"start":"13:00","end":"17:00","seats":8}, ...}
  auto_approve      boolean not null default false,
  paused_until      timestamptz,
  reliability_score int not null default 95,
  footfall          jsonb not null default '[]'  -- typical walk-ins per hour 08:00–18:00 (illustrative)
);

create table employers (
  id              text primary key,
  name            text not null,
  staff_count     int not null,
  plan_type       text not null check (plan_type in ('monthly', 'pay_per_visit')),
  plan_seats      int not null default 0,
  monthly_credits int not null default 0
);

create table employees (
  id                text primary key,
  name              text not null,
  employer_id       text not null references employers(id) on delete cascade,
  team              text not null,
  credits_remaining int
);

create table bookings (
  id             uuid primary key default gen_random_uuid(),
  employee_id    text not null references employees(id) on delete cascade,
  employer_id    text not null references employers(id) on delete cascade,
  cafe_id        text not null references cafes(id) on delete cascade,
  date           date not null,
  start_time     time not null,
  duration_hours int  not null check (duration_hours between 1 and 4),
  type           text not null check (type in ('solo', 'group')),
  party_size     int  not null default 1 check (party_size between 1 and 8),
  status         text not null default 'requested'
                 check (status in ('requested', 'confirmed', 'declined', 'checked_in', 'lapsed')),
  employer_price numeric(8,2) not null default 0,
  cafe_payout    numeric(8,2) not null default 0,
  on_my_way_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Which day the demo data was seeded for (reset_demo reseeds fully only on a new day). Not readable by anon.
create table demo_meta (
  id         int primary key default 1 check (id = 1),
  seeded_for date
);
alter table demo_meta enable row level security;

create index bookings_cafe_date on bookings (cafe_id, date);
create index bookings_employee on bookings (employee_id);

-- Keep updated_at current.
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger bookings_touch before update on bookings
  for each row execute function touch_updated_at();

-- Use one plan credit when a solo booking on a monthly plan becomes confirmed.
-- The local-only mode applies the same rule in src/data/store.ts.
-- security definer: anon can't update employees directly, but approvals must still use a credit.
create or replace function bookings_use_credit() returns trigger language plpgsql
security definer set search_path = public as $$
declare v_plan text;
begin
  select plan_type into v_plan from employers where id = new.employer_id;
  if v_plan = 'monthly' and new.type = 'solo' and new.status = 'confirmed'
     and (tg_op = 'INSERT' or old.status is distinct from 'confirmed') then
    update employees
       set credits_remaining = greatest(0, coalesce(credits_remaining, 0) - 1)
     where id = new.employee_id;
  end if;
  return new;
end $$;

create trigger bookings_credit after insert or update of status on bookings
  for each row execute function bookings_use_credit();

-- Demo-only permissive policies (see warning at the top).
alter table cafes     enable row level security;
alter table employers enable row level security;
alter table employees enable row level security;
alter table bookings  enable row level security;

create policy "demo read cafes"      on cafes     for select to anon, authenticated using (true);
create policy "demo update cafes"    on cafes     for update to anon, authenticated using (true) with check (true);
create policy "demo read employers"  on employers for select to anon, authenticated using (true);
create policy "demo read employees"  on employees for select to anon, authenticated using (true);
create policy "demo read bookings"   on bookings  for select to anon, authenticated using (true);
create policy "demo insert bookings" on bookings  for insert to anon, authenticated with check (true);
create policy "demo update bookings" on bookings  for update to anon, authenticated using (true) with check (true);

grant select, update on cafes to anon, authenticated;
grant select on employers, employees to anon, authenticated;
grant select, insert, update on bookings to anon, authenticated;

-- Realtime: broadcast changes on the tables the apps watch.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['bookings', 'cafes', 'employees'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
