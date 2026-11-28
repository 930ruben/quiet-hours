import { useEffect, useRef, useState } from "react";
import {
  Check, Clock3, Inbox, Minus, Navigation, PauseCircle, PlayCircle, Plus, QrCode, ShieldCheck, UserX, Users, X, CircleCheck,
} from "lucide-react";
import { store, useStore } from "../../data/store";
import type { Booking, Cafe, DemoData, Weekday } from "../../data/types";
import { WEEKDAYS, WEEKDAY_LABEL } from "../../data/types";
import { LAPSE_MINUTES, PRICING, endTime, fromMinutes, hoursFor, isPaused, seatsLeft, toMinutes, todayISO, weekdayOf } from "../../data/rules";
import { cafeEarnings, cafeReliability, hourlyFootfall, money, relativeDay } from "../../data/selectors";
import { DEMO_CAFE_ID } from "../../data/seed";
import {
  BigMoney, ConnectionBanner, ResetButton, DeltaChip, Empty, FollowAlong, LiveStatus, Loading, Logo, QR, StatusPill, useCountUp, useToast,
} from "../../components/ui";
import { DailyEarningsChart, FootfallChart, Legend, SERIES } from "../../components/charts";
import "./cafe.css";

export default function CafeApp() {
  const { data } = useStore();
  const [cafeId, setCafeId] = useState(() => sessionStorageGet("qh-cafe") ?? DEMO_CAFE_ID);
  const [scan, setScan] = useState<Booking | null>(null);
  const toast = useToast();

  useEffect(() => {
    document.title = "Café · Quiet Hours";
  }, []);

  if (!data) return <Loading label="Opening the counter…" />;
  const cafe = data.cafes.find((c) => c.id === cafeId) ?? data.cafes[0];
  const today = todayISO();

  const act = async (p: Promise<{ ok: boolean; error?: string }>, ok?: string) => {
    const r = (await p) as { ok: boolean; error?: string };
    if (!r.ok) toast.show(r.error ?? "That didn't save.");
    else if (ok) toast.show(ok, "ok");
  };

  return (
    <div className="cafe">
      <ConnectionBanner />
      <header className="cafe-bar">
        <div className="row" style={{ gap: 24 }}>
          <Logo size={20} />
          <span className="cafe-bar-sep" aria-hidden />
          <label className="cafe-switch">
            <span className="sr-only">Café</span>
            <select
              className="select" value={cafe.id}
              onChange={(e) => { setCafeId(e.target.value); sessionStorageSet("qh-cafe", e.target.value); }}
            >
              {data.cafes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <div className="row" style={{ gap: 16 }}>
          <LiveStatus />
          <FollowAlong />
        </div>
      </header>

      <main className="cafe-grid">
        <div className="cafe-left">
          <EarningsHero data={data} cafe={cafe} today={today} />
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Daily earnings</h2>
                <p className="t2 muted">Last four weeks, from Quiet Hours visits only</p>
              </div>
              <Legend items={[SERIES.solo, SERIES.group, SERIES.noShow]} />
            </div>
            <DailyEarningsChart days={cafeEarnings(data, cafe.id, today).days} />
          </section>
          <FootfallCard data={data} cafe={cafe} today={today} />
        </div>

        <aside className="cafe-right">
          <Requests data={data} cafe={cafe} today={today} act={act} />
          <TodayList data={data} cafe={cafe} today={today} onScan={setScan} act={act} />
          <Settings cafe={cafe} data={data} act={act} />
        </aside>
      </main>

      <footer className="cafe-foot t2 muted">
        <span>Prices and payouts are example figures for this demo.</span>
        <ResetButton />
      </footer>

      {scan && <ScanModal data={data} booking={scan} onClose={() => setScan(null)} onError={toast.show} />}
      {toast.node}
    </div>
  );
}

function sessionStorageGet(k: string) {
  try { return sessionStorage.getItem(k); } catch { return null; }
}
function sessionStorageSet(k: string, v: string) {
  try { sessionStorage.setItem(k, v); } catch { /* ignore */ }
}

/* ---------------- earnings ---------------- */

function EarningsHero({ data, cafe, today }: { data: DemoData; cafe: Cafe; today: string }) {
  const e = cafeEarnings(data, cafe.id, today);
  const todayV = useCountUp(e.today);
  const weekV = useCountUp(e.week);
  const monthV = useCountUp(e.month);
  return (
    <section className="card cafe-hero" aria-labelledby="earn-title">
      <div className="cafe-hero-main">
        <div className="eyebrow">Last four weeks · {cafe.name}</div>
        <div className="cafe-hero-figure">
          <BigMoney value={e.last28} className="t6 accent" />
          <DeltaChip value={e.last28} />
        </div>
        <h1 id="earn-title" className="display t4 cafe-hero-line">earned from hours that used to earn nothing</h1>
        <p className="t2 muted num">
          {e.visits28} visits · {e.guests28} guests · {e.hoursFilled28} seat-hours filled in your quiet afternoons
        </p>
      </div>
      <dl className="cafe-hero-stats">
        <div><dt className="eyebrow">Today</dt><dd className="display t5 num">{money(todayV)}</dd></div>
        <div><dt className="eyebrow">This week</dt><dd className="display t5 num">{money(weekV)}</dd></div>
        <div><dt className="eyebrow">This month</dt><dd className="display t5 num">{money(monthV)}</dd></div>
      </dl>
      <div className="cafe-pending" data-testid="pending">
        <Clock3 size={18} strokeWidth={1.75} aria-hidden />
        {e.pendingCount ? (
          <span>
            <strong className="strong num">{money(e.pending)}</strong> confirmed, pending visit
            <span className="muted"> · {e.pendingCount} {e.pendingCount === 1 ? "booking" : "bookings"} to come</span>
          </span>
        ) : (
          <span className="muted">Nothing pending. Confirmed bookings show here until the guest checks in.</span>
        )}
      </div>
    </section>
  );
}

function FootfallCard({ data, cafe, today }: { data: DemoData; cafe: Cafe; today: string }) {
  const h = hoursFor(cafe, today);
  const points = hourlyFootfall(data, cafe, today);
  const quiet = points.filter((p) => p.hour * 60 >= toMinutes(h.start) - 30 && p.hour * 60 < toMinutes(h.end));
  const guests = quiet.reduce((a, p) => a + p.guests, 0);
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title">Filling the afternoon dip</h2>
          <p className="t2 muted">Average guests per hour over four weeks, with today's quiet hours shaded</p>
        </div>
        <Legend items={[{ color: "#CDBCA5", label: "Walk-ins (typical, illustrative)" }, { color: SERIES.solo.color, label: "Quiet Hours guests" }, { color: "#EFE7DA", label: "Your quiet hours", hatch: true }]} />
      </div>
      <FootfallChart points={points} quietStart={h.start} quietEnd={h.end} />
      <p className="t2 cafe-note">
        About <strong className="strong num">{guests.toFixed(0)} extra guests</strong> a day across your quiet hours, each with a drink on the house tab.
      </p>
    </section>
  );
}

/* ---------------- requests ---------------- */

type Act = (p: Promise<{ ok: boolean; error?: string }>, ok?: string) => Promise<void>;

function useNewIds(ids: string[]) {
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(ids);
      return;
    }
    const added = ids.filter((id) => !seen.current!.has(id));
    ids.forEach((id) => seen.current!.add(id));
    if (added.length) {
      setFresh((f) => [...f, ...added]);
      const t = setTimeout(() => setFresh((f) => f.filter((x) => !added.includes(x))), 8000);
      return () => clearTimeout(t);
    }
  }, [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  return fresh;
}

function who(data: DemoData, b: Booking) {
  const emp = data.employees.find((e) => e.id === b.employee_id);
  const org = data.employers.find((e) => e.id === b.employer_id);
  return { name: emp?.name ?? "Guest", org: org?.name ?? "", team: emp?.team ?? "" };
}

function Requests({ data, cafe, today, act }: { data: DemoData; cafe: Cafe; today: string; act: Act }) {
  const reqs = data.bookings
    .filter((b) => b.cafe_id === cafe.id && b.status === "requested" && b.date >= today)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const fresh = useNewIds(reqs.map((r) => r.id));
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <section className="card cafe-requests" aria-labelledby="req-title">
      <div className="card-head">
        <h2 id="req-title" className="card-title">Incoming requests</h2>
        <span className={`cafe-count ${reqs.length ? "has" : ""}`}>{reqs.length ? `${reqs.length} waiting` : "All clear"}</span>
      </div>
      {reqs.length === 0 ? (
        <Empty icon={<Inbox size={20} strokeWidth={1.75} />} title="No requests waiting">
          {cafe.auto_approve
            ? "Auto-approve is on, so bookings inside your quiet hours confirm themselves."
            : "When an employer books a seat in your quiet hours, it lands here for you to approve."}
        </Empty>
      ) : (
        <ul className="cafe-list" aria-live="polite">
          {reqs.map((b) => {
            const w = who(data, b);
            const isNew = fresh.includes(b.id);
            return (
              <li key={b.id} className={`req ${isNew ? "is-new" : ""}`} data-testid="request">
                <div className="req-main">
                  <div className="row" style={{ gap: 8 }}>
                    <strong className="strong t3">{w.name}</strong>
                    {isNew && <span className="req-new">New</span>}
                  </div>
                  <div className="t2 muted">{w.org} · {w.team}</div>
                  <div className="t2 num req-slot">
                    <span className="strong">{relativeDay(b.date, today)}, {b.start_time}–{endTime(b.start_time, b.duration_hours)}</span>
                    <span className="muted">{b.type === "group" ? `Group table for ${b.party_size}` : "Solo seat"}</span>
                  </div>
                </div>
                <div className="req-side">
                  <div className="req-pay num"><span className="t1 muted">You earn</span>{money(b.cafe_payout)}</div>
                  <div className="req-actions">
                    <button
                      className="btn btn-secondary" disabled={busy === b.id}
                      onClick={async () => { setBusy(b.id); await act(store.decline(b.id)); setBusy(null); }}
                    >
                      <X size={18} aria-hidden /> Decline
                    </button>
                    <button
                      className="btn btn-ok" disabled={busy === b.id}
                      onClick={async () => { setBusy(b.id); await act(store.approve(b.id)); setBusy(null); }}
                    >
                      <Check size={18} aria-hidden /> Approve
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ---------------- today ---------------- */

function TodayList({ data, cafe, today, onScan, act }: {
  data: DemoData; cafe: Cafe; today: string; onScan: (b: Booking) => void; act: Act;
}) {
  const list = data.bookings
    .filter((b) => b.cafe_id === cafe.id && b.date === today && ["confirmed", "checked_in", "lapsed"].includes(b.status))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const h = hoursFor(cafe, today);
  const left = seatsLeft(cafe, data.bookings, today);
  const ids = list.map((b) => `${b.id}:${b.status}`);
  const changed = useNewIds(ids);

  return (
    <section className="card" aria-labelledby="today-title">
      <div className="card-head">
        <div>
          <h2 id="today-title" className="card-title">Today's bookings</h2>
          <p className="t2 muted num">
            {h.seats ? `Quiet hours ${h.start}–${h.end} · ${left} of ${h.seats} seats free` : "No quiet hours today"}
          </p>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon={<Users size={20} strokeWidth={1.75} />} title="No one booked in yet today">
          Approved bookings appear here with a Scan QR button for check-in.
        </Empty>
      ) : (
        <ul className="cafe-list">
          {list.map((b) => {
            const w = who(data, b);
            const lapse = fromMinutes(toMinutes(b.start_time) + LAPSE_MINUTES);
            return (
              <li key={b.id} className={`today ${changed.includes(`${b.id}:${b.status}`) ? "is-new" : ""}`} data-testid="today-row" data-status={b.status}>
                <div className="today-time num">
                  <span className="strong">{b.start_time}</span>
                  <span className="t1 muted">to {endTime(b.start_time, b.duration_hours)}</span>
                </div>
                <div className="today-main">
                  <div className="strong">{w.name}{b.type === "group" && <span className="muted"> + {b.party_size - 1}</span>}</div>
                  <div className="t2 muted">{w.org}</div>
                  {b.status === "confirmed" && (
                    <div className="t1 muted row" style={{ gap: 4, marginTop: 2 }}>
                      {b.on_my_way_at ? <><Navigation size={12} aria-hidden /> On the way now</> : <>Lapses at {lapse} if not checked in</>}
                    </div>
                  )}
                </div>
                <div className="today-side">
                  <StatusPill booking={b} />
                  {b.status === "confirmed" && (
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-quiet btn-sm" title="Simulate a no-show" onClick={() => act(store.noShow(b.id), `Marked as a no-show. ${money(PRICING.payoutNoShow)} fee added.`)}>
                        <UserX size={16} aria-hidden /> No-show
                      </button>
                      <button className="btn btn-primary btn-sm" onClick={() => onScan(b)}>
                        <QrCode size={16} aria-hidden /> Scan QR
                      </button>
                    </div>
                  )}
                  {b.status !== "confirmed" && (
                    <span className="t2 num muted">{b.status === "lapsed" ? "No-show fee " : ""}{money(b.cafe_payout)}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ---------------- scan ---------------- */

function ScanModal({ data, booking, onClose, onError }: {
  data: DemoData; booking: Booking; onClose: () => void; onError: (m: string) => void;
}) {
  const [phase, setPhase] = useState<"scanning" | "done">("scanning");
  const closeRef = useRef<HTMLButtonElement>(null);
  const w = who(data, booking);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(async () => {
      const r = await store.checkIn(booking.id);
      if (!r.ok) { onError(r.error); onClose(); return; }
      setPhase("done");
      setTimeout(onClose, 1400);
    }, reduce ? 200 : 900);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, [booking.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="scan-backdrop" onClick={onClose}>
      <div className="scan" role="dialog" aria-modal="true" aria-labelledby="scan-title" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} className="btn btn-quiet scan-close" onClick={onClose} aria-label="Close"><X size={20} aria-hidden /></button>
        <div className={`scan-view ${phase}`}>
          <QR value={`quiethours:checkin:${booking.id}`} size={150} title="Guest's check-in code" />
          <span className="scan-line" aria-hidden />
          <span className="scan-corners" aria-hidden />
          {phase === "done" && <span className="scan-ok" aria-hidden><CircleCheck size={56} strokeWidth={1.5} /></span>}
        </div>
        <h2 id="scan-title" className="display t4" aria-live="polite">
          {phase === "scanning" ? "Reading check-in code…" : `${w.name} is checked in`}
        </h2>
        <p className="t3 muted">
          {phase === "scanning"
            ? `${w.org}, ${booking.start_time}–${endTime(booking.start_time, booking.duration_hours)}`
            : <><strong className="strong num">{money(booking.cafe_payout)}</strong> added to today's earnings. One drink included.</>}
        </p>
      </div>
    </div>
  );
}

/* ---------------- settings ---------------- */

const TIMES = Array.from({ length: 25 }, (_, i) => fromMinutes(7 * 60 + i * 30)); // 07:00–19:00

function Settings({ cafe, data, act }: { cafe: Cafe; data: DemoData; act: Act }) {
  const paused = isPaused(cafe);
  const rel = cafeReliability(data, cafe.id);
  const todayKey = weekdayOf(todayISO());

  const setDay = (d: Weekday, patch: Partial<Cafe["quiet_hours"][Weekday]>) => {
    const next = { ...cafe.quiet_hours, [d]: { ...cafe.quiet_hours[d], ...patch } };
    if (toMinutes(next[d].end) - toMinutes(next[d].start) < 60) return;
    void act(store.updateCafe(cafe.id, { quiet_hours: next }));
  };

  return (
    <section className="card" aria-labelledby="set-title">
      <div className="card-head">
        <h2 id="set-title" className="card-title">Quiet hours</h2>
        <div className="cafe-rel" title={`${rel.handled} bookings handled, ${rel.declined} declined`}>
          <ShieldCheck size={18} strokeWidth={1.75} aria-hidden />
          <span><strong className="num">{cafe.reliability_score}%</strong> reliability</span>
        </div>
      </div>

      <div className="set-row">
        <div>
          <div className="strong">Auto-approve during quiet hours</div>
          <div className="t2 muted">Confirm bookings straight away when seats are free.</div>
        </div>
        <span className="switch-hit">
          <button
            className="switch" role="switch" aria-checked={cafe.auto_approve} aria-label="Auto-approve during quiet hours"
            onClick={() => act(store.updateCafe(cafe.id, { auto_approve: !cafe.auto_approve }))}
          />
        </span>
      </div>

      <div className="set-row">
        <div>
          <div className="strong">{paused ? "Bookings paused" : "Busy right now?"}</div>
          <div className="t2 muted">
            {paused
              ? `No new bookings until ${new Date(cafe.paused_until!).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}.`
              : "Stop new bookings for two hours. Existing guests keep their seats."}
          </div>
        </div>
        {paused ? (
          <button className="btn btn-secondary btn-sm" onClick={() => act(store.updateCafe(cafe.id, { paused_until: null }))}>
            <PlayCircle size={16} aria-hidden /> Resume
          </button>
        ) : (
          <button className="btn btn-secondary btn-sm" onClick={() => act(store.updateCafe(cafe.id, { paused_until: new Date(Date.now() + 2 * 3600e3).toISOString() }))}>
            <PauseCircle size={16} aria-hidden /> Pause for 2 hours
          </button>
        )}
      </div>

      <table className="set-table">
        <caption className="sr-only">Quiet hours and seats by day</caption>
        <thead>
          <tr><th scope="col">Day</th><th scope="col">From</th><th scope="col">To</th><th scope="col">Seats</th></tr>
        </thead>
        <tbody>
          {WEEKDAYS.map((d) => {
            const h = cafe.quiet_hours[d];
            return (
              <tr key={d} className={d === todayKey ? "is-today" : ""}>
                <th scope="row">{WEEKDAY_LABEL[d].slice(0, 3)}{d === todayKey && <span className="t1 accent"> today</span>}</th>
                <td>
                  <select className="select select-sm" aria-label={`${WEEKDAY_LABEL[d]} start`} value={h.start} onChange={(e) => setDay(d, { start: e.target.value })}>
                    {TIMES.map((t) => <option key={t} disabled={toMinutes(t) > toMinutes(h.end) - 60}>{t}</option>)}
                  </select>
                </td>
                <td>
                  <select className="select select-sm" aria-label={`${WEEKDAY_LABEL[d]} end`} value={h.end} onChange={(e) => setDay(d, { end: e.target.value })}>
                    {TIMES.map((t) => <option key={t} disabled={toMinutes(t) < toMinutes(h.start) + 60}>{t}</option>)}
                  </select>
                </td>
                <td>
                  <div className="stepper">
                    <button className="btn btn-quiet btn-sm" aria-label={`Fewer seats on ${WEEKDAY_LABEL[d]}`} disabled={h.seats <= 0} onClick={() => setDay(d, { seats: h.seats - 1 })}><Minus size={14} aria-hidden /></button>
                    <span className="num strong" aria-live="polite">{h.seats}</span>
                    <button className="btn btn-quiet btn-sm" aria-label={`More seats on ${WEEKDAY_LABEL[d]}`} disabled={h.seats >= 20} onClick={() => setDay(d, { seats: h.seats + 1 })}><Plus size={14} aria-hidden /></button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="t1 muted" style={{ marginTop: 12 }}>
        Guests get a seat, never a specific table, so walk-ins always come first.
        Payouts: {money(PRICING.payoutSolo)} solo, {money(PRICING.payoutGroup)} group table, {money(PRICING.payoutNoShow)} no-show (example figures).
      </p>
    </section>
  );
}
