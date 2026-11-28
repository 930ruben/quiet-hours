# Quiet Hours: live demo

A network of independent cafés that employers pay for as a workplace on remote days. Cafés choose their quiet
hours and seats, and get paid for every visit. This repo is the live, multi-device hackathon demo:

| Route | Who | Device |
|---|---|---|
| `#/presenter` | You: pitch line, big QR code, connection status, Reset demo | Laptop / projector |
| `#/employer` | Northpoint Analytics' people team: book seats, spend, invoice | Laptop |
| `#/cafe` | The Wren, behind the counter: earnings, approve, scan QR | Laptop / tablet |
| `#/employee` | Alex Morgan, Data team: the booking card and check-in code | Judges' phones |

Built with Vite, React and TypeScript, using Supabase (Postgres plus Realtime), Recharts, Lucide and qrcode.react. Design
notes are in [DESIGN.md](DESIGN.md) and the choices made are in [DECISIONS.md](DECISIONS.md). All prices are example figures.

> ⚠️ **Not production-safe.** There's no login. The Supabase tables use permissive row-level security policies so the
> public anon key can read and write them, and anyone with the URL can call `reset_demo()`. That's fine for a demo
> with invented data. Don't put real data in this project.

---

## 1. Run it locally (no Supabase needed)

You need Node 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173/#/presenter. Without Supabase settings the app runs in **local-only mode**: a banner
says so, and tabs in the same browser stay in sync with each other, but phones won't update. That's also the automatic
fallback if Supabase can't be reached on the day.

> **iCloud note (macOS):** if this folder is inside an iCloud-synced `Documents`, macOS may evict `node_modules` to
> the cloud, which makes builds extremely slow. This repo uses `node_modules` → `node_modules.nosync` (a symlink;
> iCloud skips `.nosync`). If `npm install` replaces the symlink, run:
> `rm -rf node_modules.nosync && mv node_modules node_modules.nosync && ln -s node_modules.nosync node_modules`.

## 2. Set up Supabase (about 10 minutes)

1. Go to https://supabase.com, sign in and click **New project**. Pick any name (e.g. `quiet-hours-demo`), set a
   database password (you won't need it again) and choose the **London (eu-west-2)** region. Wait for it to finish
   provisioning.
2. In the left sidebar open **SQL Editor** → **New query**. Paste the whole of [`supabase/schema.sql`](supabase/schema.sql)
   and click **Run**. You should see "Success. No rows returned".
3. Open another **New query**, paste the whole of [`supabase/seed.sql`](supabase/seed.sql) and click **Run**. This
   creates `reset_demo()` and fills the tables (4 cafés, 2 employers, 38 employees, ~380 bookings).
4. **Check Realtime is on.** `schema.sql` already adds `bookings`, `cafes` and `employees` to the `supabase_realtime`
   publication. To confirm, go to **Database** → **Publications** → `supabase_realtime` and check those three
   tables are ticked. (In some dashboard versions it's **Table Editor** → pick the table → **Realtime on**.)
5. Go to **Project Settings** → **API** (or **Data API**). Copy the **Project URL** and the **anon public** key.
6. In this folder, copy `.env.example` to `.env` and fill it in:

   ```bash
   VITE_SUPABASE_URL=https://abcdefghijkl.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   VITE_PUBLIC_URL=http://localhost:5173
   ```

7. Run `npm run dev` again. The status chip should now say **Live**. Open `#/cafe` in one window and `#/employee` in
   another, book a seat in `#/employer`, and watch both update.

To test from your phone on the same Wi-Fi, run `npm run dev` and open the "Network" address Vite prints
(e.g. `http://192.168.1.20:5173/#/employee`).

## 3. Deploy to Netlify

1. Push this repo to GitHub (already done if you're reading this there).
2. At https://app.netlify.com choose **Add new site** → **Import an existing project** → GitHub → this repo.
   Netlify reads `netlify.toml`: the build command is `npm run build` and the publish directory is `dist`.
3. Before deploying, open **Site configuration** → **Environment variables** and add `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` (same values as `.env`). Leave `VITE_PUBLIC_URL` for now and click **Deploy**.
4. When it's live, copy the site address (e.g. `https://quiet-hours-demo.netlify.app`). Add it as
   `VITE_PUBLIC_URL` (no trailing slash), then go to **Deploys** → **Trigger deploy** → **Deploy site**. Vite bakes env
   vars in at build time, so the QR codes only point at the right address after this redeploy.
5. Open `https://your-site.netlify.app/#/presenter` on the laptop and scan the QR code with your phone. The phone should
   open `#/employee` and show **Live**.

**GitHub Pages instead?** It works too, because routes use the hash and asset paths are relative. Build with the same env
vars and publish `dist/`.

## 4. Demo checklist

Before the pitch:

- [ ] **Reset the demo** on `#/presenter` (click twice) **at least 10 minutes before you present**. Seed dates are
      relative to the day you reset, so the first reset of the day rewrites all ~380 bookings. That burst briefly
      stalls Supabase Realtime (up to a minute). Later resets only undo what a rehearsal changed and are instant.
- [ ] Run `npm run check:realtime` to confirm live updates are flowing.
- [ ] Open `#/presenter` on the projector and check the chip says **Live**, not Local-only.
- [ ] Open `#/employer` and `#/cafe` side by side (or in two tabs you can switch between).
- [ ] Scan the QR code with your own phone **on mobile data, not venue Wi-Fi**, and check it shows Alex with
      "No seats booked yet".
- [ ] Do one full rehearsal (book → approve → banner → Scan QR), then **Reset demo** again.
- [ ] Have a **backup screen recording** of the full flow in case the venue network fails.
- [ ] If Supabase is unreachable, the laptop apps fall back to local-only mode automatically. Keep Employer and Café
      as tabs in the same browser window so they still sync.

The flow on stage:

1. Judges scan the QR code. Their phones show Alex Morgan, visits left, and "No seats booked yet".
2. **Employer:** Alex, The Wren, Today, 2h, 14:00 → **Request seat**. The status shows *Awaiting approval*.
3. **Café:** the request slides in with a highlight. Click **Approve**.
4. **Phones:** the "Your seat at The Wren is confirmed" banner appears, with the booking card, map, what's included and QR code.
5. **Café:** "£… confirmed, pending visit". Click **Scan QR**, and the earnings count up.
6. **Employer:** the status shows *Checked in*, and visits and spend update.

Extras: **Decline** shows "Not available at The Wren, try Prebends Coffee House nearby" on the phones, with a one-tap
booking (Prebends auto-approves). **No-show** lapses the booking and adds the £1.50 fee. **Pause for 2 hours** and
the per-day quiet-hours editor are in the Café app.

## 5. Scripts and tests

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run gen:seed` | Regenerate `supabase/seed.sql` from `src/data/seed.ts` (keeps local and Supabase modes identical) |
| `npm run check:realtime` | Confirms your Supabase project delivers live booking changes (uses `.env`) |
| `npm run test:sql` | Run the schema, seed, trigger and `reset_demo()` in PGlite (real Postgres in WASM) |
| `npx playwright install chromium` | One-time browser download for the tests |
| `npm run test:e2e` | Playwright: demo flow, decline, no-show, reset, keyboard/contrast, screenshots in `screenshots/` |
| `QH_LIVE=1 npx playwright test tests/demo-flow.spec.ts` | Same flow with each app in its own browser context, against your Supabase project (needs `.env`) |
| `PORT=5174 VITE_SUPABASE_URL=http://127.0.0.1:9 VITE_SUPABASE_ANON_KEY=x npx playwright test tests/fallback.spec.ts` | Checks the unreachable-Supabase fallback |

Add `?local=1` before the hash (e.g. `/?local=1#/cafe`) to force local-only mode.

## Project layout

```
src/data/        types, rules (pricing, slots, seats), selectors (all totals), seed, store (Supabase + local)
src/components/  status pills, drawn map tile, count-up money, charts, QR, banners
src/apps/        presenter, employer, cafe, employee
supabase/        schema.sql, seed.sql (generated)
scripts/         gen-seed.ts, test-sql.ts
tests/           Playwright specs
```
