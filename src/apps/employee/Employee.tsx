import { useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair, CircleCheck, CircleX, Coffee, Footprints, History, MapPin, Plug, Ticket, Wifi, X, Navigation, Hourglass, Volume1,
} from "lucide-react";
import { store, useStore } from "../../data/store";
import type { Booking, Cafe, DemoData } from "../../data/types";
import {
  LAPSE_MINUTES, alternativeFor, distanceKm, endTime, fromMinutes, hoursFor, isPaused, seatsLeft, todayISO, toMinutes, walkMinutes,
} from "../../data/rules";
import { employeeBookings, longDate, relativeDay } from "../../data/selectors";
import { DEMO_EMPLOYEE_ID } from "../../data/seed";
import { ConnectionBanner, Empty, LiveStatus, Loading, Logo, QR, StatusPill, useToast } from "../../components/ui";
import { MapTile } from "../../components/MapTile";
import "./employee.css";

type Tab = "seat" | "cafes" | "visits";
type BannerMsg = { tone: "ok" | "bad" | "info"; title: string; body: string; key: number };

const MARKET_PLACE = { lat: 54.7764, lng: -1.5762 };

export default function Employee() {
  const { data, conn } = useStore();
  const [tab, setTab] = useState<Tab>("seat");
  const banner = useBookingBanner(data);
  const toast = useToast();

  useEffect(() => {
    document.title = "Alex · Quiet Hours";
  }, []);

  if (!data) return <Loading label="Finding your seat…" />;
  const me = data.employees.find((e) => e.id === DEMO_EMPLOYEE_ID)!;
  const employer = data.employers.find((e) => e.id === me.employer_id)!;
  const today = todayISO();
  const { upcoming, declined, past } = employeeBookings(data, me.id, today);
  const month = new Date().toLocaleDateString("en-GB", { month: "long", timeZone: "Europe/London" });

  return (
    <div className="emp">
      <ConnectionBanner compact />
      <div className="emp-bar home-bar">
        <div className="row-between">
          <Logo size={18} />
          <LiveStatus />
        </div>
        {banner.node}
      </div>
      <header className="emp-head">
        <div className="emp-id">
          <div className="emp-avatar" aria-hidden>AM</div>
          <div>
            <h1 className="display t4">{me.name}</h1>
            <p className="t2 muted">{employer.name} · {me.team} team</p>
          </div>
        </div>
        <Credits remaining={me.credits_remaining ?? 0} total={employer.monthly_credits} month={month} />
      </header>

      <main className="emp-main" aria-live="polite">
        {tab === "seat" && (
          <SeatTab data={data} upcoming={upcoming} declined={declined} today={today} onError={toast.show} />
        )}
        {tab === "cafes" && <CafesTab data={data} today={today} />}
        {tab === "visits" && <VisitsTab data={data} past={past} today={today} />}
      </main>

      <nav className="emp-nav" aria-label="Sections">
        {([
          ["seat", "My seat", Ticket],
          ["cafes", "Cafés", Coffee],
          ["visits", "Visits", History],
        ] as const).map(([id, label, Icon]) => (
          <button key={id} className="emp-tab" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <Icon size={22} strokeWidth={1.75} aria-hidden />
            <span>{label}</span>
            {id === "seat" && upcoming.length > 0 && <span className="emp-badge" aria-label={`${upcoming.length} upcoming`}>{upcoming.length}</span>}
          </button>
        ))}
      </nav>
      {toast.node}
      {conn.mode === "connecting" && <span className="sr-only">Connecting</span>}
    </div>
  );
}

/* ---------------- header pieces ---------------- */

function Credits({ remaining, total, month }: { remaining: number; total: number; month: string }) {
  return (
    <div className="emp-credits">
      <div>
        <div className="display t5 num">{remaining}<span className="emp-credits-of"> of {total}</span></div>
        <div className="t2 muted">café visits left in {month}</div>
      </div>
      <div className="emp-meter" role="img" aria-label={`${remaining} of ${total} visits left`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < remaining ? "" : "used"} />
        ))}
      </div>
    </div>
  );
}

/* ---------------- live banner ---------------- */

function useBookingBanner(data: DemoData | null) {
  const seen = useRef<Map<string, Booking["status"]> | null>(null);
  const [msg, setMsg] = useState<BannerMsg | null>(null);

  useEffect(() => {
    if (!data) return;
    const mine = data.bookings.filter((b) => b.employee_id === DEMO_EMPLOYEE_ID);
    const prev = seen.current;
    const next = new Map(mine.map((b) => [b.id, b.status]));
    seen.current = next;
    if (!prev) return; // first load: no banner
    const cafeName = (b: Booking) => data.cafes.find((c) => c.id === b.cafe_id)?.name ?? "the café";
    for (const b of mine) {
      const before = prev.get(b.id);
      if (before === b.status) continue;
      const slot = `${relativeDay(b.date, todayISO())}, ${b.start_time}–${endTime(b.start_time, b.duration_hours)}`;
      if (b.status === "confirmed" && before !== "confirmed")
        setMsg({ tone: "ok", title: `Your seat at ${cafeName(b)} is confirmed`, body: `${slot}. Your check-in code is ready.`, key: Date.now() });
      else if (b.status === "declined")
        setMsg({ tone: "bad", title: `${cafeName(b)} can't take you this time`, body: "We've found another café nearby with seats.", key: Date.now() });
      else if (b.status === "requested" && !before)
        setMsg({ tone: "info", title: "Your team booked you a seat", body: `${cafeName(b)}, ${slot}. Waiting for the café to confirm.`, key: Date.now() });
      else if (b.status === "checked_in")
        setMsg({ tone: "ok", title: "You're checked in", body: `Enjoy the quiet at ${cafeName(b)}. Your drink is on Northpoint.`, key: Date.now() });
    }
  }, [data]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 7000);
    return () => clearTimeout(t);
  }, [msg]);

  const Icon = msg?.tone === "ok" ? CircleCheck : msg?.tone === "bad" ? CircleX : Hourglass;
  const node = msg ? (
    <div key={msg.key} className={`emp-banner emp-banner-${msg.tone}`} role="status" aria-live="assertive">
      <Icon size={22} strokeWidth={2} aria-hidden />
      <div className="emp-banner-text">
        <strong>{msg.title}</strong>
        <span>{msg.body}</span>
      </div>
      <button className="emp-banner-close" onClick={() => setMsg(null)} aria-label="Dismiss">
        <X size={18} aria-hidden />
      </button>
    </div>
  ) : null;
  return { node };
}

/* ---------------- seat tab ---------------- */

function SeatTab({ data, upcoming, declined, today, onError }: {
  data: DemoData; upcoming: Booking[]; declined: Booking[]; today: string; onError: (m: string) => void;
}) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const latestUpcoming = upcoming.reduce((m, b) => (b.created_at > m ? b.created_at : m), "");
  const showDeclined = declined.find((d) => !dismissed.includes(d.id) && d.updated_at > latestUpcoming);

  return (
    <div className="stack-4">
      {showDeclined && (
        <DeclinedCard data={data} booking={showDeclined} onDismiss={() => setDismissed((d) => [...d, showDeclined.id])} onError={onError} />
      )}
      {upcoming.length === 0 && !showDeclined && (
        <section className="emp-empty">
          <div className="emp-empty-art" aria-hidden>
            <Armchair size={28} strokeWidth={1.5} />
          </div>
          <h2 className="display t4">No seats booked yet</h2>
          <p className="t3">
            Your team can book you a seat at a partner café on remote days. When they do, it'll appear here with your
            check-in code.
          </p>
          <p className="t2 muted">Northpoint books seats in Durham during each café's quiet hours, usually afternoons.</p>
        </section>
      )}
      {upcoming.length === 0 && !showDeclined && <FreeToday data={data} today={today} />}
      {upcoming.map((b, i) => (
        <Ticket_ key={b.id} data={data} booking={b} today={today} primary={i === 0} onError={onError} />
      ))}
    </div>
  );
}

function DeclinedCard({ data, booking, onDismiss, onError }: {
  data: DemoData; booking: Booking; onDismiss: () => void; onError: (m: string) => void;
}) {
  const cafe = data.cafes.find((c) => c.id === booking.cafe_id)!;
  const alt = alternativeFor(data.cafes, data.bookings, booking);
  const [busy, setBusy] = useState(false);
  const slot = `${booking.start_time}–${endTime(booking.start_time, booking.duration_hours)}`;
  return (
    <section className="emp-declined rise" aria-labelledby="declined-title">
      <div className="row-between">
        <StatusPill status="declined" />
        <button className="btn btn-quiet btn-sm" onClick={onDismiss}>Dismiss</button>
      </div>
      <h2 id="declined-title" className="display t4">Not available at {cafe.name}</h2>
      <p className="t3">
        {cafe.name} couldn't take a seat {relativeDay(booking.date, todayISO()).toLowerCase()} at {slot}.
        {alt ? <> Try <strong className="strong">{alt.name}</strong> nearby.</> : " No other partner café has seats then."}
      </p>
      {alt && (
        <div className="emp-alt">
          <div>
            <div className="strong">{alt.name}</div>
            <div className="t2 muted">
              {walkMinutes(distanceKm(cafe, alt))} min walk from {cafe.name} · {seatsLeft(alt, data.bookings, booking.date, booking.start_time, booking.duration_hours)} seats free at {booking.start_time}
            </div>
          </div>
          <button
            className="btn btn-primary btn-block"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const res = await store.createBooking({
                employee_id: booking.employee_id, cafe_id: alt.id, date: booking.date, start_time: booking.start_time,
                duration_hours: booking.duration_hours, type: booking.type, party_size: booking.party_size,
              });
              setBusy(false);
              if (!res.ok) onError(res.error);
              else onDismiss();
            }}
          >
            {busy ? "Requesting…" : `Book ${alt.name}, ${slot}`}
          </button>
          {alt.auto_approve && <p className="t1 muted">{alt.name} confirms instantly during its quiet hours.</p>}
        </div>
      )}
    </section>
  );
}

function Ticket_({ data, booking: b, today, primary, onError }: {
  data: DemoData; booking: Booking; today: string; primary: boolean; onError: (m: string) => void;
}) {
  const cafe = data.cafes.find((c) => c.id === b.cafe_id)!;
  const [busy, setBusy] = useState(false);
  const end = endTime(b.start_time, b.duration_hours);
  const lapse = fromMinutes(toMinutes(b.start_time) + LAPSE_MINUTES);
  const code = `QH-${b.id.replace(/-/g, "").slice(-6).toUpperCase()}`;
  const walk = walkMinutes(distanceKm(MARKET_PLACE, cafe));

  if (!primary) {
    return (
      <section className="emp-mini">
        <div className="row-between"><strong className="strong">{cafe.name}</strong><StatusPill booking={b} /></div>
        <div className="t2 muted">{relativeDay(b.date, today)} · {b.start_time}–{end}</div>
      </section>
    );
  }

  return (
    <article className="ticket rise" aria-labelledby={`t-${b.id}`} data-booking-status={b.status}>
      <div className="ticket-top">
        <div className="row-between">
          <StatusPill booking={b} large />
          <span className="t2 strong">{relativeDay(b.date, today)}</span>
        </div>
        <div>
          <h2 id={`t-${b.id}`} className="display t5">{cafe.name}</h2>
          <p className="t2 muted row" style={{ alignItems: "flex-start" }}>
            <MapPin size={16} strokeWidth={1.75} aria-hidden style={{ flex: "none", marginTop: 2 }} />
            {cafe.address}
          </p>
        </div>
        <div className="ticket-time">
          <div>
            <div className="eyebrow">Your seat</div>
            <div className="display t4 num">{b.start_time}–{end}</div>
          </div>
          <div className="t2 muted" style={{ textAlign: "right" }}>{longDate(b.date)}</div>
        </div>
        <figure className="ticket-map">
          <MapTile cafe={cafe} height={150} />
          <figcaption className="t2 muted row">
            <Footprints size={16} strokeWidth={1.75} aria-hidden /> {cafe.location_note}. About {walk} min on foot from Market Place.
          </figcaption>
        </figure>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>What's included</div>
          <ul className="ticket-incl">
            <li><Armchair size={18} strokeWidth={1.75} aria-hidden />{b.type === "group" ? `A table for ${b.party_size}` : "A seat"} for {b.duration_hours} {b.duration_hours === 1 ? "hour" : "hours"}</li>
            <li><Coffee size={18} strokeWidth={1.75} aria-hidden />One drink each, any size</li>
            <li><Wifi size={18} strokeWidth={1.75} aria-hidden />Wi-fi {cafe.wifi_rating}/5 · <Plug size={16} strokeWidth={1.75} aria-hidden />{cafe.sockets.toLowerCase()} sockets</li>
          </ul>
          <p className="t2 muted" style={{ marginTop: 8 }}>Any free table is yours. Tables aren't held empty, so walk-in customers still come first.</p>
        </div>
      </div>

      <div className="ticket-perf" aria-hidden />

      <div className="ticket-bottom">
        {b.status === "requested" && (
          <div className="ticket-wait">
            <Hourglass size={22} strokeWidth={1.75} aria-hidden />
            <div>
              <div className="strong">Waiting for {cafe.name} to confirm</div>
              <p className="t2 muted">Cafés approve each booking. Your check-in code appears here the moment they do.</p>
            </div>
          </div>
        )}
        {b.status === "confirmed" && (
          <div className="ticket-qr">
            <div className="ticket-qr-code">
              <QR value={`quiethours:checkin:${b.id}`} size={148} title={`Check-in code ${code}`} />
            </div>
            <div className="stack-2">
              <div className="strong">Show this at the counter</div>
              <div className="num t2 muted" aria-label={`Code ${code.split("").join(" ")}`}>{code}</div>
              <p className="t2">Check in by <strong className="strong num">{lapse}</strong> or the seat goes back to the café.</p>
            </div>
            {b.on_my_way_at ? (
              <p className="ticket-omw t2"><Navigation size={16} strokeWidth={2} aria-hidden /> {cafe.name} knows you're on your way.</p>
            ) : (
              <button
                className="btn btn-dark btn-lg btn-block"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const r = await store.onMyWay(b.id);
                  setBusy(false);
                  if (!r.ok) onError(r.error);
                }}
              >
                <Navigation size={18} strokeWidth={2} aria-hidden /> {busy ? "Letting them know…" : "On my way"}
              </button>
            )}
          </div>
        )}
        {b.status === "checked_in" && (
          <div className="ticket-wait ticket-in">
            <CircleCheck size={22} strokeWidth={1.75} aria-hidden />
            <div>
              <div className="strong">You're checked in</div>
              <p className="t2 muted">Your seat is yours until {end}. Ask at the counter for your drink.</p>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

function FreeToday({ data, today }: { data: DemoData; today: string }) {
  const open = data.cafes
    .filter((c) => !isPaused(c) && seatsLeft(c, data.bookings, today) > 0)
    .sort((a, b) => distanceKm(MARKET_PLACE, a) - distanceKm(MARKET_PLACE, b))
    .slice(0, 2);
  if (!open.length) return null;
  return (
    <section>
      <div className="eyebrow" style={{ marginBottom: 4 }}>Seats free in Durham today</div>
      <ul className="emp-cafes">
        {open.map((c) => <CafeRow key={c.id} cafe={c} data={data} today={today} />)}
      </ul>
    </section>
  );
}

/* ---------------- cafés tab ---------------- */

function CafesTab({ data, today }: { data: DemoData; today: string }) {
  const cafes = useMemo(
    () => [...data.cafes].sort((a, b) => distanceKm(MARKET_PLACE, a) - distanceKm(MARKET_PLACE, b)),
    [data.cafes],
  );
  return (
    <div className="stack-4">
      <div>
        <h2 className="display t4">Partner cafés in Durham</h2>
        <p className="t2 muted">Today's quiet hours and seats left. Walking times from Market Place.</p>
      </div>
      <ul className="emp-cafes">
        {cafes.map((c) => <CafeRow key={c.id} cafe={c} data={data} today={today} />)}
      </ul>
    </div>
  );
}

function CafeRow({ cafe, data, today }: { cafe: Cafe; data: DemoData; today: string }) {
  const h = hoursFor(cafe, today);
  const left = seatsLeft(cafe, data.bookings, today);
  const paused = isPaused(cafe);
  return (
    <li className="emp-cafe">
      <div className="emp-cafe-map"><MapTile cafe={cafe} height={88} label={false} /></div>
      <div className="stack-1" style={{ minWidth: 0 }}>
        <div className="strong">{cafe.name}</div>
        <div className="t2 muted">{cafe.street} · {walkMinutes(distanceKm(MARKET_PLACE, cafe))} min walk</div>
        <div className="t2 num">
          {h.seats ? <>Quiet hours <strong className="strong">{h.start}–{h.end}</strong></> : "No quiet hours today"}
        </div>
        <div className="t2 row" style={{ gap: 12, flexWrap: "wrap" }}>
          <span className={paused || !left ? "muted" : "accent"} style={{ fontWeight: 600 }}>
            {paused ? "Paused for now" : left ? `${left} seats left` : "Full today"}
          </span>
          <span className="muted row" style={{ gap: 4 }}><Volume1 size={14} aria-hidden />{cafe.noise_level}</span>
        </div>
      </div>
    </li>
  );
}

/* ---------------- visits tab ---------------- */

function VisitsTab({ data, past, today }: { data: DemoData; past: Booking[]; today: string }) {
  const hours = past.filter((b) => b.status === "checked_in").reduce((a, b) => a + b.duration_hours, 0);
  const visited = past.filter((b) => b.status === "checked_in");
  return (
    <div className="stack-4">
      <div className="emp-visits-sum">
        <div>
          <div className="display t5 num">{visited.length}</div>
          <div className="t2 muted">visits in 4 weeks</div>
        </div>
        <div>
          <div className="display t5 num">{hours}</div>
          <div className="t2 muted">hours worked out of the house</div>
        </div>
      </div>
      {past.length === 0 ? (
        <Empty icon={<History size={20} aria-hidden />} title="No visits yet">Your past café visits will show here.</Empty>
      ) : (
        <ul className="emp-past">
          {past.map((b) => {
            const cafe = data.cafes.find((c) => c.id === b.cafe_id)!;
            return (
              <li key={b.id}>
                <div className="stack-1">
                  <div className="strong">{cafe.name}</div>
                  <div className="t2 muted num">{relativeDay(b.date, today)} · {b.start_time}–{endTime(b.start_time, b.duration_hours)}</div>
                </div>
                <StatusPill booking={b} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
