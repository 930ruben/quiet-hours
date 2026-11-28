# Decisions and assumptions

Choices made while building the Quiet Hours demo, so nothing is hidden. Pricing everywhere is illustrative.

## Architecture

- **One data module.** `src/data/store.ts` exposes a single `Store` interface with two implementations:
  `SupabaseStore` (Postgres + Realtime) and `LocalStore` (in-memory, persisted to `localStorage`, synced between
  tabs with `BroadcastChannel`). React reads it through `useStore()` (`useSyncExternalStore`).
- **Refetch on change, not patching.** Any Realtime event on `bookings`, `cafes` or `employees` triggers a debounced
  (150 ms) refetch of the whole demo dataset (~450 rows). Simpler than merging payloads, and it means a
  `reset_demo()` that rewrites hundreds of rows settles into one consistent snapshot.
- **Three safety nets for phones:** Realtime subscription, a refetch + resubscribe on `visibilitychange`/`online`
  (phone locks and wakes), and a quiet 5 s poll in live mode.
- **Quiet resets.** Measured on Supabase: a reset that rewrote every row (~770 changes in one transaction) stalled
  `postgres_changes` delivery for up to a minute. `reset_demo()` now does a full reseed only on the first reset of a
  day (tracked in `demo_meta`); otherwise it upserts the seed with `is distinct from` guards, so a rehearsal reset
  writes only the handful of rows the rehearsal changed. `npm run test:sql` checks this.
- **Fallback rule.** No Supabase env vars, or the first fetch fails/times out (6 s) → local-only mode with a banner.
  Once live, a dropped socket shows "Reconnecting" rather than silently switching modes, because switching would
  split the laptop from the phones.
- **One seed, two modes.** `src/data/seed.ts` is a deterministic generator (fixed PRNG). `npm run gen:seed` writes
  `supabase/seed.sql` (the `reset_demo()` function) from the same generator, so local mode and Supabase mode start
  from identical data. Dates are stored as day offsets from "today" (Europe/London) and resolved at reset time,
  so the dashboards always show the last four weeks.
- **Totals are never hard-coded.** Every figure in every app is computed in `src/data/selectors.ts` from bookings.
  The only stored aggregate is `employees.credits_remaining`, which a Postgres trigger (and the identical local
  rule) keeps in step with bookings.
- **SQL tested locally with PGlite** (real Postgres compiled to WASM) in `scripts/test-sql.ts`, since there's no
  Postgres on the build machine.

## Product rules as implemented

- **Statuses:** `requested → confirmed → checked_in`, `requested → declined`, `confirmed → lapsed`.
  "On my way" is a timestamp (`on_my_way_at`), not a status, so the status list stays as briefed.
- **No automatic lapsing in the demo.** Real lapsing is "15 minutes after start". In the demo the clock would lapse
  rehearsal bookings made for earlier in the day, so lapsing only happens via **Simulate no-show**. The café app
  still shows "Lapses at 14:15 if not checked in" on each confirmed booking.
- **Slots earlier today stay bookable** so the demo works whatever time of day the pitch is. Only quiet-hours
  windows with enough seats can be chosen.
- **Seats:** a booking takes `party_size` seats from the café's pool for the hours it overlaps. "Seats left" for a
  slot = seats offered that weekday − peak overlapping seats of `requested`/`confirmed`/`checked_in` bookings.
  Requests hold seats while awaiting approval, so a café can't be double-booked.
- **Every café has quiet hours every day** (weekends shorter), because the hackathon may fall on a weekend.
- **Auto-approve** is off for The Wren (the demo café) and on for Prebends Coffee House, so the one-tap alternative
  after a decline confirms instantly. That shows both settings during the demo.
- **Decline alternative:** the employee app suggests the nearest café with seats for the same slot (Prebends from The
  Wren). Tapping it creates a request on the employee's behalf. In the product the employer would have
  pre-authorised this.
- **Pause bookings for 2 hours** sets `cafes.paused_until`; the employer form shows the café as paused.
- **Café selection:** the café app defaults to The Wren with a switcher; the employer app defaults to Northpoint
  Analytics with a switcher; the employee app is always Alex Morgan.

## Money (example figures)

| | Employer pays | Café receives |
|---|---|---|
| Solo visit, monthly plan employer | included in plan (£40 / person / month, 8 visits) | £4.50 |
| Solo visit, pay-per-visit employer | £6.00 | £4.50 |
| Group table (4–8), any employer | £30.00 | £22.00 |
| No-show (lapsed) | the visit price (plan visits: the credit is used) | £1.50 |
| Declined | nothing, credit not used | nothing |

- `bookings.employer_price` is the pay-per-visit amount (0 for plan-covered solo visits).
- `bookings.cafe_payout` is the expected payout; it becomes £1.50 on lapse and £0 on decline.
- **Café earnings** = checked-in payouts + no-show fees. Confirmed bookings are shown as "confirmed, pending visit".
- **Plan credits:** one credit is used when a solo booking on a monthly plan becomes `confirmed` (by approval or
  auto-approve). Declines never use a credit. Group tables are pay-per-visit and never use credits.
- Northpoint Analytics has 120 staff, of whom 30 hybrid staff are enrolled on the plan (`employers.plan_seats`),
  so the plan line is 30 × £40 = £1,200 a month. Halden Design (35 staff) pays per visit.
- Coworking comparison: £195 per hot-desk membership per month, extra office space £350 per desk per month,
  both illustrative and labelled as such.

## Footfall chart

Walk-in footfall comes from a typical-day curve per café (illustrative, labelled). Quiet Hours guests per hour
come from the real seeded bookings averaged over four weeks. The chart shades the quiet-hours window.

## Security

Row-level security is enabled with **permissive anon policies** on the demo tables, and `reset_demo()` is
`security definer` and callable by anon. Anyone with the URL can change or wipe the demo data. That's acceptable
for a hackathon demo and **not production-safe**. This is commented in the SQL and noted in the README.

## File structure

```
src/
  main.tsx, App.tsx            HashRouter: #/presenter #/employer #/cafe #/employee
  styles/tokens.css            design tokens (colour, type, space, radius, motion)
  styles/base.css              reset, typography, shared components
  data/types.ts                row types
  data/seed.ts                 deterministic seed generator (shared with SQL)
  data/rules.ts                pricing, slots, seats, transitions (pure)
  data/selectors.ts            earnings, spend, usage (pure)
  data/store.ts                Store interface, Supabase + Local implementations, useStore()
  components/                  StatusPill, MapTile, Money/CountUp, Banner, ConnectionBar, FollowAlongQR, charts…
  apps/employee/ cafe/ employer/ presenter/
supabase/schema.sql, seed.sql  paste into the Supabase SQL editor (schema first)
scripts/gen-seed.ts            writes supabase/seed.sql
scripts/test-sql.ts            runs schema + reset_demo() in PGlite
tests/                         Playwright: screenshots + multi-context demo flows
```
