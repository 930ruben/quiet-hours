/**
 * Runs supabase/schema.sql + seed.sql in PGlite (real Postgres in WASM) and checks reset_demo(),
 * the credit trigger, and that Postgres totals match the TypeScript seed used in local-only mode.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { buildSeed } from "../src/data/seed";
import { todayISO } from "../src/data/rules";

const read = (f: string) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8");
const db = new PGlite();
const fail = (m: string) => { console.error("FAIL:", m); process.exit(1); };

await db.exec(`create role anon; create role authenticated;`);
await db.exec(read("schema.sql"));
await db.exec(read("seed.sql"));

const one = async <T,>(sql: string) => (await db.query<T>(sql)).rows[0];

const counts = await one<{ b: number; c: number; e: number }>(
  `select (select count(*)::int from bookings) b, (select count(*)::int from cafes) c, (select count(*)::int from employees) e`);
const local = buildSeed(todayISO());
console.log("rows", counts, "local bookings", local.bookings.length);
if (counts.b !== local.bookings.length) fail("booking counts differ between SQL and local seed");

const payout = await one<{ s: string }>(`select sum(cafe_payout)::text s from bookings where status in ('checked_in','lapsed')`);
const localPayout = local.bookings.filter((b) => b.status === "checked_in" || b.status === "lapsed").reduce((a, b) => a + b.cafe_payout, 0);
console.log("earned (sql vs local)", payout.s, localPayout.toFixed(2));
if (Number(payout.s).toFixed(2) !== localPayout.toFixed(2)) fail("payout totals differ");

const alex = await one<{ credits_remaining: number }>(`select credits_remaining from employees where id = 'emp-alex'`);
const localAlex = local.employees.find((e) => e.id === "emp-alex")!;
console.log("alex credits (sql vs local)", alex.credits_remaining, localAlex.credits_remaining);
if (alex.credits_remaining !== localAlex.credits_remaining) fail("credits differ");

const upcoming = await one<{ n: number }>(`select count(*)::int n from bookings where employee_id='emp-alex' and date >= (now() at time zone 'Europe/London')::date`);
if (upcoming.n !== 0) fail("Alex should have no upcoming bookings");

// Credit trigger: request then approve, as the anon role the apps use.
await db.exec(`grant usage on schema public to anon`);
await db.exec(`set role anon`);
await db.exec(`insert into bookings (employee_id, employer_id, cafe_id, date, start_time, duration_hours, type, party_size)
               values ('emp-alex','org-northpoint','cafe-wren', current_date, '14:00', 2, 'solo', 1)`);
await db.exec(`update bookings set status='confirmed' where employee_id='emp-alex' and status='requested'`);
await db.exec(`reset role`);
const after = await one<{ credits_remaining: number }>(`select credits_remaining from employees where id = 'emp-alex'`);
console.log("alex credits after approval", after.credits_remaining);
if (after.credits_remaining !== Math.max(0, alex.credits_remaining - 1)) fail("credit trigger did not fire");

await db.exec(`set role anon; select reset_demo(); reset role;`);
const again = await one<{ b: number }>(`select count(*)::int b from bookings`);
if (again.b !== local.bookings.length) fail("reset_demo did not restore seed");

// A rehearsal reset must only touch the rows the rehearsal changed (a flood stalls Supabase Realtime).
await db.exec(`create table change_log (tbl text);
  create function log_change() returns trigger language plpgsql security definer as $$ begin insert into change_log values (tg_table_name); return null; end $$;
  create trigger lb after insert or update or delete on bookings for each row execute function log_change();
  create trigger le after insert or update or delete on employees for each row execute function log_change();
  create trigger lc after insert or update or delete on cafes for each row execute function log_change();`);
await db.exec(`set role anon`);
await db.exec(`insert into bookings (employee_id, employer_id, cafe_id, date, start_time, duration_hours, type, party_size)
               values ('emp-alex','org-northpoint','cafe-wren', current_date, '14:00', 2, 'solo', 1)`);
await db.exec(`update bookings set status='confirmed' where employee_id='emp-alex' and status='requested'`);
await db.exec(`update bookings set status='checked_in' where employee_id='emp-alex' and status='confirmed'`);
await db.exec(`update cafes set auto_approve = true where id = 'cafe-wren'`);
await db.exec(`reset role; delete from change_log;`);
await db.exec(`set role anon; select reset_demo(); reset role;`);
const changes = await db.query<{ tbl: string; n: number }>(`select tbl, count(*)::int n from change_log group by tbl order by tbl`);
console.log("rows written by a rehearsal reset:", changes.rows.map((r) => `${r.tbl} ${r.n}`).join(", "));
const total = changes.rows.reduce((a, r) => a + r.n, 0);
if (total > 6) fail(`rehearsal reset wrote ${total} rows; expected only the rehearsal's changes`);
const restored = await one<{ b: number; wren: boolean; alex: number }>(`select (select count(*)::int from bookings) b,
  (select auto_approve from cafes where id='cafe-wren') wren, (select credits_remaining from employees where id='emp-alex') alex`);
if (restored.b !== local.bookings.length || restored.wren || restored.alex !== localAlex.credits_remaining) fail("rehearsal reset did not restore seed");
await db.exec(`delete from change_log; set role anon; select reset_demo(); reset role;`);
const idle = await one<{ n: number }>(`select count(*)::int n from change_log`);
console.log("rows written by a reset with nothing to undo:", idle.n);
if (idle.n !== 0) fail("idle reset should write nothing");
await db.exec(`drop trigger lb on bookings; drop trigger le on employees; drop trigger lc on cafes;`);

const pub = await db.query(`select tablename from pg_publication_tables where pubname='supabase_realtime'`);
console.log("realtime tables", pub.rows.map((r: any) => r.tablename).join(", "));
// Schema must be re-runnable.
await db.exec(read("schema.sql"));
await db.exec(read("seed.sql"));
console.log("OK: schema and seed run cleanly, reset_demo works, totals match local mode.");
