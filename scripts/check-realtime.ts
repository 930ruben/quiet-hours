/** Checks that Supabase Realtime delivers booking changes. Uses .env. Run: npm run check:realtime */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
let events = 0;
const done = (msg: string) => { console.log(msg); process.exit(events > 0 ? 0 : 1); };

sb.channel("realtime-check")
  .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, (p) => { events++; console.log("event received:", p.eventType); })
  .subscribe(async (status, err) => {
    console.log("channel:", status, err?.message ?? "");
    if (status !== "SUBSCRIBED") return;
    const { data, error } = await sb.from("bookings").select("id, on_my_way_at").limit(1);
    if (error || !data?.length) return done(`read failed: ${error?.message ?? "no rows"}`);
    const r = await sb.from("bookings").update({ on_my_way_at: data[0].on_my_way_at }).eq("id", data[0].id).select("id");
    console.log("test update:", r.error ? r.error.message : "ok");
    setTimeout(() => done(events ? "OK: Realtime is delivering booking changes." : "FAIL: no Realtime event arrived within 5s."), 5000);
  });
setTimeout(() => done("FAIL: channel never subscribed."), 20000);
