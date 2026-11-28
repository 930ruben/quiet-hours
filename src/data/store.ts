/**
 * The single data module. Both backends share one interface:
 *  - SupabaseBackend: Postgres + Realtime (postgres_changes) for the live multi-device demo.
 *  - LocalBackend: in-memory + localStorage, synced between tabs with BroadcastChannel.
 * The Hub owns the snapshot React reads, validates and prices bookings, and falls back to local
 * mode if Supabase isn't configured or isn't reachable.
 */
import { useSyncExternalStore } from "react";
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import type { Booking, BookingStatus, Cafe, ConnectionState, DemoData, NewBooking } from "./types";
import { PRICING, employerPrice, expectedPayout, todayISO, usesCredit, validateBooking } from "./rules";
import { buildSeed } from "./seed";

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

type BookingPatch = Partial<Pick<Booking, "status" | "cafe_payout" | "employer_price" | "on_my_way_at">>;
type CafePatch = Partial<Pick<Cafe, "quiet_hours" | "auto_approve" | "paused_until">>;

interface Backend {
  fetch(): Promise<DemoData>;
  insertBooking(row: Omit<Booking, "id" | "created_at" | "updated_at">): Promise<void>;
  /** Only applies when the booking is currently in `from` (guards against double taps on several devices). */
  updateBooking(id: string, patch: BookingPatch, from?: BookingStatus): Promise<boolean>;
  updateCafe(id: string, patch: CafePatch): Promise<void>;
  reset(): Promise<void>;
  listen(onChange: () => void, onStatus: (s: ConnectionState) => void): void;
  /** Called when the page becomes visible again (phone woke up). */
  wake(): void;
}

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */

const num = (v: unknown) => (typeof v === "string" ? Number(v) : (v as number));

function normaliseBooking(r: any): Booking {
  return {
    ...r,
    start_time: String(r.start_time).slice(0, 5),
    duration_hours: num(r.duration_hours),
    party_size: num(r.party_size),
    employer_price: num(r.employer_price),
    cafe_payout: num(r.cafe_payout),
  };
}

class SupabaseBackend implements Backend {
  private sb: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private onChange: () => void = () => {};
  private onStatus: (s: ConnectionState) => void = () => {};
  private retry: number | undefined;

  constructor(url: string, key: string) {
    this.sb = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  }

  async fetch(): Promise<DemoData> {
    const [cafes, employers, employees, bookings] = await Promise.all([
      this.sb.from("cafes").select("*").order("id"),
      this.sb.from("employers").select("*").order("id"),
      this.sb.from("employees").select("*").order("id"),
      this.sb.from("bookings").select("*").order("date").order("start_time").limit(5000),
    ]);
    const err = cafes.error || employers.error || employees.error || bookings.error;
    if (err) throw new Error(err.message);
    return {
      cafes: (cafes.data as any[]).map((c) => ({ ...c, footfall: c.footfall ?? [] })),
      employers: employers.data as any,
      employees: employees.data as any,
      bookings: (bookings.data as any[]).map(normaliseBooking),
    };
  }

  async insertBooking(row: Omit<Booking, "id" | "created_at" | "updated_at">) {
    const { error } = await this.sb.from("bookings").insert(row);
    if (error) throw new Error(error.message);
  }

  async updateBooking(id: string, patch: BookingPatch, from?: BookingStatus) {
    let q = this.sb.from("bookings").update(patch).eq("id", id);
    if (from) q = q.eq("status", from);
    const { data, error } = await q.select("id");
    if (error) throw new Error(error.message);
    return (data?.length ?? 0) > 0;
  }

  async updateCafe(id: string, patch: CafePatch) {
    const { error } = await this.sb.from("cafes").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
  }

  async reset() {
    const { error } = await this.sb.rpc("reset_demo");
    if (error) throw new Error(error.message);
  }

  listen(onChange: () => void, onStatus: (s: ConnectionState) => void) {
    this.onChange = onChange;
    this.onStatus = onStatus;
    this.subscribe();
  }

  private subscribe() {
    if (this.channel) void this.sb.removeChannel(this.channel);
    const ch = this.sb.channel(`quiet-hours-${Math.random().toString(36).slice(2)}`);
    for (const table of ["bookings", "cafes", "employees"])
      ch.on("postgres_changes", { event: "*", schema: "public", table }, () => this.onChange());
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        this.onStatus({ mode: "live" });
        this.onChange(); // catch anything missed while (re)connecting
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (this.channel !== ch) return;
        this.onStatus({ mode: "reconnecting", reason: "Live updates dropped. Reconnecting…" });
        window.clearTimeout(this.retry);
        this.retry = window.setTimeout(() => this.subscribe(), 2000);
      }
    });
    this.channel = ch;
  }

  wake() {
    const state = (this.channel as any)?.state;
    if (state !== "joined") this.subscribe();
    this.onChange();
  }
}

/* ------------------------------------------------------------------ */
/* Local-only                                                          */
/* ------------------------------------------------------------------ */

const LS_KEY = "quiet-hours-demo-v1";

class LocalBackend implements Backend {
  private data: DemoData;
  private bc: BroadcastChannel | null = null;
  private onChange: () => void = () => {};

  constructor() {
    this.data = this.load() ?? this.seed();
    try {
      this.bc = new BroadcastChannel("quiet-hours-demo");
      this.bc.onmessage = (e) => {
        if (e.data?.type === "state") {
          this.data = e.data.data;
          this.onChange();
        }
      };
    } catch {
      this.bc = null;
    }
  }

  private seed(): DemoData {
    const d = buildSeed(todayISO());
    this.persist(d);
    return d;
  }

  private load(): DemoData | null {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed.seededFor === todayISO() ? parsed.data : null; // reseed on a new day
    } catch {
      return null;
    }
  }

  private persist(d: DemoData) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ seededFor: todayISO(), data: d }));
    } catch {
      /* storage may be unavailable; tabs still sync via BroadcastChannel */
    }
  }

  private commit() {
    this.data = { ...this.data };
    this.persist(this.data);
    this.bc?.postMessage({ type: "state", data: this.data });
    this.onChange();
  }

  /** Same rule as the bookings_use_credit trigger in schema.sql. */
  private useCredit(b: Booking) {
    const employer = this.data.employers.find((e) => e.id === b.employer_id);
    if (!usesCredit(employer, b.type)) return;
    this.data.employees = this.data.employees.map((e) =>
      e.id === b.employee_id ? { ...e, credits_remaining: Math.max(0, (e.credits_remaining ?? 0) - 1) } : e,
    );
  }

  async fetch() {
    return this.data;
  }

  async insertBooking(row: Omit<Booking, "id" | "created_at" | "updated_at">) {
    const now = new Date().toISOString();
    const b: Booking = { ...row, id: crypto.randomUUID(), created_at: now, updated_at: now };
    this.data.bookings = [...this.data.bookings, b];
    if (b.status === "confirmed") this.useCredit(b);
    this.commit();
  }

  async updateBooking(id: string, patch: BookingPatch, from?: BookingStatus) {
    const current = this.data.bookings.find((b) => b.id === id);
    if (!current || (from && current.status !== from)) return false;
    const next = { ...current, ...patch, updated_at: new Date().toISOString() };
    this.data.bookings = this.data.bookings.map((b) => (b.id === id ? next : b));
    if (next.status === "confirmed" && current.status !== "confirmed") this.useCredit(next);
    this.commit();
    return true;
  }

  async updateCafe(id: string, patch: CafePatch) {
    this.data.cafes = this.data.cafes.map((c) => (c.id === id ? { ...c, ...patch } : c));
    this.commit();
  }

  async reset() {
    this.data = buildSeed(todayISO());
    this.commit();
  }

  listen(onChange: () => void, onStatus: (s: ConnectionState) => void) {
    this.onChange = onChange;
    void onStatus;
  }

  wake() {
    const fresh = this.load();
    if (fresh) this.data = fresh;
    this.onChange();
  }
}

/* ------------------------------------------------------------------ */
/* Hub                                                                 */
/* ------------------------------------------------------------------ */

export interface Snapshot {
  data: DemoData | null;
  conn: ConnectionState;
  /** Bumps on every data change; handy for animations. */
  version: number;
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timed out")), ms))]);

class Hub {
  private backend: Backend | null = null;
  private snap: Snapshot = { data: null, conn: { mode: "connecting" }, version: 0 };
  private listeners = new Set<() => void>();
  private seq = 0;
  private debounce: number | undefined;
  private poll: number | undefined;

  getSnapshot = () => this.snap;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(partial: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...partial, version: this.snap.version + (partial.data ? 1 : 0) };
    this.listeners.forEach((l) => l());
  }

  async start() {
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    const forceLocal = location.search.includes("local=1") || location.hash.includes("local=1");
    if (!url || !key || forceLocal) {
      return this.useLocal(forceLocal ? "Local-only mode was requested." : "No Supabase settings were found in this build.");
    }
    const sb = new SupabaseBackend(url, key);
    try {
      const data = await withTimeout(sb.fetch(), 6000);
      if (!data.cafes.length) throw new Error("the demo tables are empty. Run seed.sql");
      this.backend = sb;
      this.set({ data, conn: { mode: "live" } });
      sb.listen(() => this.scheduleRefresh(), (conn) => this.set({ conn }));
      this.poll = window.setInterval(() => document.visibilityState === "visible" && this.refresh(), 15000);
    } catch (e) {
      this.useLocal(`Supabase isn't reachable (${(e as Error).message}).`);
    }
    this.watchVisibility();
  }

  private useLocal(reason: string) {
    window.clearInterval(this.poll);
    const local = new LocalBackend();
    this.backend = local;
    local.listen(() => this.refresh(), () => {});
    this.set({ conn: { mode: "local", reason } });
    void this.refresh();
  }

  private watchVisibility() {
    const wake = () => document.visibilityState === "visible" && this.backend?.wake();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    window.addEventListener("pageshow", wake);
  }

  private scheduleRefresh() {
    window.clearTimeout(this.debounce);
    this.debounce = window.setTimeout(() => void this.refresh(), 150);
  }

  async refresh() {
    if (!this.backend) return;
    const mine = ++this.seq;
    try {
      const data = await this.backend.fetch();
      if (mine === this.seq) this.set({ data });
      if (this.snap.conn.mode === "reconnecting") return;
    } catch {
      if (this.snap.conn.mode === "live") this.set({ conn: { mode: "reconnecting", reason: "Can't reach Supabase. Retrying…" } });
    }
  }

  private async run<T>(fn: (b: Backend) => Promise<T>): Promise<Result<T>> {
    if (!this.backend) return { ok: false, error: "Still connecting. Try again in a moment." };
    try {
      const value = await fn(this.backend);
      await this.refresh();
      return { ok: true, value };
    } catch (e) {
      return { ok: false, error: (e as Error).message || "Something went wrong saving that." };
    }
  }

  /* ---------- actions ---------- */

  async createBooking(input: NewBooking): Promise<Result<BookingStatus>> {
    const data = this.snap.data;
    if (!data) return { ok: false, error: "Still loading." };
    const employee = data.employees.find((e) => e.id === input.employee_id);
    const cafe = data.cafes.find((c) => c.id === input.cafe_id);
    const employer = data.employers.find((e) => e.id === employee?.employer_id);
    if (!employee || !cafe || !employer) return { ok: false, error: "Unknown employee or café." };
    const check = validateBooking(cafe, data.bookings, input.date, input.start_time, input.duration_hours, input.party_size);
    if (!check.ok) return { ok: false, error: check.reason };
    if (usesCredit(employer, input.type) && (employee.credits_remaining ?? 0) <= 0)
      return { ok: false, error: `${employee.name} has used all of this month's plan visits.` };

    const status: BookingStatus = cafe.auto_approve ? "confirmed" : "requested";
    const res = await this.run((b) =>
      b.insertBooking({
        ...input,
        employer_id: employer.id,
        status,
        employer_price: employerPrice(employer, input.type),
        cafe_payout: expectedPayout(input.type),
        on_my_way_at: null,
      }),
    );
    return res.ok ? { ok: true, value: status } : res;
  }

  private transition(id: string, from: BookingStatus, patch: BookingPatch, label: string) {
    return this.run(async (b) => {
      const ok = await b.updateBooking(id, patch, from);
      if (!ok) throw new Error(`This booking was already ${label} or has changed.`);
    });
  }

  approve = (id: string) => this.transition(id, "requested", { status: "confirmed" }, "handled");
  decline = (id: string) =>
    this.transition(id, "requested", { status: "declined", cafe_payout: 0, employer_price: 0 }, "handled");
  checkIn = (id: string) => this.transition(id, "confirmed", { status: "checked_in" }, "checked in");
  noShow = (id: string) =>
    this.transition(id, "confirmed", { status: "lapsed", cafe_payout: PRICING.payoutNoShow }, "updated");
  onMyWay = (id: string) =>
    this.run(async (b) => {
      await b.updateBooking(id, { on_my_way_at: new Date().toISOString() }, "confirmed");
    });
  updateCafe = (id: string, patch: CafePatch) => this.run((b) => b.updateCafe(id, patch));
  reset = () => this.run((b) => b.reset());
}

export const store = new Hub();
void store.start();

export function useStore(): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

export function useData(): DemoData | null {
  return useStore().data;
}
