import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Users } from "lucide-react";
import { store, useStore } from "../../data/store";
import type { Booking, BookingType, DemoData, Employer as EmployerT } from "../../data/types";
import {
  PRICING, addDays, employerPrice, endTime, hoursFor, isPaused, slotsFor, todayISO, usesCredit,
} from "../../data/rules";
import { employerSummary, longDate, money, relativeDay } from "../../data/selectors";
import { DEMO_EMPLOYEE_ID, DEMO_EMPLOYER_ID } from "../../data/seed";
import {
  ConnectionBanner, Empty, FollowAlong, LiveStatus, Loading, Logo, ResetButton, StatusPill, useCountUp, useToast,
} from "../../components/ui";
import { HBars } from "../../components/charts";
import "./employer.css";

export default function EmployerApp() {
  const { data } = useStore();
  const [orgId, setOrgId] = useState(DEMO_EMPLOYER_ID);
  const toast = useToast();

  useEffect(() => {
    document.title = "Employer · Quiet Hours";
  }, []);

  if (!data) return <Loading label="Loading your team's bookings…" />;
  const org = data.employers.find((e) => e.id === orgId) ?? data.employers[0];
  const today = todayISO();

  return (
    <div className="er">
      <ConnectionBanner />
      <header className="er-bar home-bar">
        <div className="row" style={{ gap: 24 }}>
          <Logo size={20} />
          <span className="er-bar-sep" aria-hidden />
          <label>
            <span className="sr-only">Employer</span>
            <select className="select er-org" value={org.id} onChange={(e) => setOrgId(e.target.value)}>
              {data.employers.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          <span className="t2 muted">{org.staff_count} staff · {org.plan_type === "monthly" ? `Monthly plan, ${org.plan_seats} people` : "Pay per visit"}</span>
        </div>
        <div className="row" style={{ gap: 16 }}>
          <LiveStatus />
          <FollowAlong />
        </div>
      </header>

      <main className="er-grid">
        <BookPanel key={org.id} data={data} org={org} today={today} toast={toast.show} />
        <div className="er-main">
          <BookingsList data={data} org={org} today={today} />
          <PlanOverview data={data} org={org} today={today} />
          <div className="er-split">
            <TeamUsage data={data} org={org} today={today} />
            <CompareCosts data={data} org={org} today={today} />
          </div>
          <Invoice data={data} org={org} today={today} />
        </div>
      </main>
      <footer className="er-foot t2 muted">
        <span>All prices are example figures for this demo.</span>
        <ResetButton />
      </footer>
      {toast.node}
    </div>
  );
}

/* ---------------- book a seat ---------------- */

function BookPanel({ data, org, today, toast }: {
  data: DemoData; org: EmployerT; today: string; toast: (m: string, tone?: "ok" | "bad") => void;
}) {
  const people = useMemo(
    () => data.employees.filter((e) => e.employer_id === org.id).sort((a, b) => (a.id === DEMO_EMPLOYEE_ID ? -1 : b.id === DEMO_EMPLOYEE_ID ? 1 : a.name.localeCompare(b.name))),
    [data.employees, org.id],
  );
  const [employeeId, setEmployeeId] = useState(people[0]?.id ?? "");
  const [cafeId, setCafeId] = useState("cafe-wren");
  const [date, setDate] = useState(today);
  const [hours, setHours] = useState(2);
  const [type, setType] = useState<BookingType>("solo");
  const [party, setParty] = useState(4);
  const [preferredStart, setStart] = useState("14:00");
  const [busy, setBusy] = useState(false);

  const employee = people.find((p) => p.id === employeeId) ?? people[0];
  const cafe = data.cafes.find((c) => c.id === cafeId) ?? data.cafes[0];
  const size = type === "group" ? party : 1;
  const slots = slotsFor(cafe, data.bookings, date, hours, size);
  const paused = isPaused(cafe);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  const availableSlots = paused ? [] : slots.filter((slot) => slot.available);
  const selectedSlot = availableSlots.find((slot) => slot.start === preferredStart)
    ?? availableSlots.find((slot) => slot.start === "14:00")
    ?? availableSlots[0];
  const start = selectedSlot?.start ?? "";
  const slotOk = Boolean(selectedSlot);
  const credit = usesCredit(org, type);
  const noCredits = credit && (employee?.credits_remaining ?? 0) <= 0;
  const price = employerPrice(org, type);

  const submit = async () => {
    if (!employee || !slotOk || busy || noCredits) return;
    setBusy(true);
    const r = await store.createBooking({ employee_id: employee.id, cafe_id: cafe.id, date, start_time: start, duration_hours: hours, type, party_size: size });
    setBusy(false);
    if (!r.ok) return toast(r.error);
    toast(r.value === "confirmed"
      ? `${cafe.name} confirmed ${employee.name.split(" ")[0]}'s seat straight away.`
      : `Request sent to ${cafe.name}. Awaiting café approval.`, "ok");
  };

  return (
    <section className="er-book" aria-labelledby="book-title">
      <h1 id="book-title" className="display t5">Book a seat</h1>

      <div className="field">
        <label htmlFor="bk-emp">Employee</label>
        <select id="bk-emp" className="select" value={employee?.id ?? ""} onChange={(e) => setEmployeeId(e.target.value)}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>{p.name} · {p.team}</option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="bk-cafe">Café</label>
        <select id="bk-cafe" className="select" value={cafe.id} onChange={(e) => setCafeId(e.target.value)}>
          {data.cafes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}{isPaused(c) ? " (paused)" : ""}</option>
          ))}
        </select>
      </div>

      <div className="er-two">
        <div className="field">
          <label htmlFor="bk-date">Day</label>
          <select id="bk-date" className="select" value={date} onChange={(e) => setDate(e.target.value)}>
            {dates.map((d) => <option key={d} value={d}>{d === today ? "Today" : d === dates[1] ? "Tomorrow" : longDate(d)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="bk-hours">Duration</label>
          <select id="bk-hours" className="select" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {[1, 2, 3, 4].map((h) => <option key={h} value={h}>{h} {h === 1 ? "hour" : "hours"}</option>)}
          </select>
        </div>
      </div>

      <div className={type === "group" ? "er-two" : undefined}>
        <div className="field">
          <label htmlFor="bk-seating">Seating</label>
          <select id="bk-seating" className="select" value={type} onChange={(e) => setType(e.target.value as BookingType)}>
            <option value="solo">Solo seat</option>
            <option value="group">Group table</option>
          </select>
        </div>
        {type === "group" && (
          <div className="field">
            <label htmlFor="bk-party">Group size</label>
            <select id="bk-party" className="select" value={party} onChange={(e) => setParty(Number(e.target.value))}>
              {[4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count} people</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor="bk-start">Start time</label>
        <select id="bk-start" className="select" value={slotOk ? start : ""} disabled={!slotOk} onChange={(e) => setStart(e.target.value)}>
          {!slotOk && <option value="">No times available</option>}
          {!paused && slots.map((slot) => (
            <option key={slot.start} value={slot.start} disabled={!slot.available}>
              {slot.start} · {slot.available ? `${slot.seatsLeft} ${slot.seatsLeft === 1 ? "seat" : "seats"} left` : "Unavailable"}
            </option>
          ))}
        </select>
        <div className="er-book-note t2" role="status">
          {paused ? "Bookings are paused at this café. Choose another café."
            : !hoursFor(cafe, date).seats ? "No quiet hours that day. Choose another day or café."
            : !slotOk ? "Try a different day, duration or café."
            : `Ends at ${endTime(start, hours)}.`}
        </div>
      </div>

      <div className="er-preview">
        <strong>{credit ? "Included in plan" : `${money(price)} per visit`}</strong>
        <p className="t2 er-book-note">
          {noCredits ? "This employee has no plan visits left this month."
            : credit ? `Uses 1 of ${employee?.credits_remaining} remaining visits. Includes one drink.`
            : type === "group" ? "Includes one drink per person." : "Includes one drink."}
        </p>
      </div>

      <div className="er-book-action">
        <button className="btn btn-primary btn-lg btn-block" disabled={!slotOk || busy || noCredits || !employee} onClick={submit}>
          {busy ? "Sending…" : cafe.auto_approve ? "Book seat" : "Request seat"}
        </button>
        <p className="t2 er-book-note">{cafe.auto_approve ? "Confirms instantly." : "The café will review your request."}</p>
      </div>
    </section>
  );
}

/* ---------------- bookings ---------------- */

function BookingsList({ data, org, today }: { data: DemoData; org: EmployerT; today: string }) {
  const [view, setView] = useState<"upcoming" | "recent">("upcoming");
  const mine = data.bookings.filter((b) => b.employer_id === org.id);
  const upcoming = mine.filter((b) => b.date >= today).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const recent = mine.filter((b) => b.date < today && b.date >= addDays(today, -7)).sort((a, b) => b.date.localeCompare(a.date) || b.start_time.localeCompare(a.start_time));
  const list = view === "upcoming" ? upcoming : recent;
  const changed = useChanged(mine);
  const waiting = upcoming.filter((b) => b.status === "requested").length;

  return (
    <section className="card" aria-labelledby="bk-title">
      <div className="card-head">
        <div>
          <h2 id="bk-title" className="card-title">Team bookings</h2>
          <p className="t2 muted">{waiting ? `${waiting} awaiting café approval` : "Statuses update live as cafés respond"}</p>
        </div>
        <div className="seg seg-tabs" role="tablist">
          <button role="tab" className="chip" aria-selected={view === "upcoming"} aria-pressed={view === "upcoming"} onClick={() => setView("upcoming")}>Today and upcoming · {upcoming.length}</button>
          <button role="tab" className="chip" aria-selected={view === "recent"} aria-pressed={view === "recent"} onClick={() => setView("recent")}>Last 7 days</button>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon={<CalendarDays size={20} strokeWidth={1.75} />} title={view === "upcoming" ? "Nothing booked from today" : "No visits in the last week"}>
          Use Book a seat to give someone a café to work from on a remote day.
        </Empty>
      ) : (
        <div className="er-table-wrap">
          <table className="er-table">
            <thead>
              <tr><th>Who</th><th>Café</th><th>When</th><th>Status</th><th className="r">Cost</th></tr>
            </thead>
            <tbody>
              {list.slice(0, 8).map((b) => {
                const emp = data.employees.find((e) => e.id === b.employee_id);
                const cafe = data.cafes.find((c) => c.id === b.cafe_id);
                return (
                  <tr key={b.id} className={changed.includes(b.id) ? "is-new" : ""} data-testid="employer-row" data-employee={emp?.name} data-status={b.status}>
                    <td><div className="strong">{emp?.name}</div><div className="t1 muted">{emp?.team}{b.type === "group" ? ` · table for ${b.party_size}` : ""}</div></td>
                    <td>{cafe?.name}</td>
                    <td className="num">{relativeDay(b.date, today)}<div className="t1 muted">{b.start_time}–{endTime(b.start_time, b.duration_hours)}</div></td>
                    <td><StatusPill booking={b} /></td>
                    <td className="r num">{b.status === "declined" ? <span className="muted">£0.00</span> : b.employer_price ? money(b.employer_price) : <span className="muted">In plan</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {list.length > 8 && <p className="t2 muted" style={{ marginTop: 12 }}>And {list.length - 8} more.</p>}
        </div>
      )}
    </section>
  );
}

function useChanged(bookings: Booking[]) {
  const prev = useRef<Map<string, string> | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const next = new Map(bookings.map((b) => [b.id, b.status]));
    const before = prev.current;
    prev.current = next;
    if (!before) return;
    const changed = [...next.entries()].filter(([id, s]) => before.get(id) !== s).map(([id]) => id);
    if (!changed.length) return;
    setIds(changed);
    const t = setTimeout(() => setIds([]), 2600);
    return () => clearTimeout(t);
  }, [bookings.map((b) => b.id + b.status).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return ids;
}

/* ---------------- plan ---------------- */

function PlanOverview({ data, org, today }: { data: DemoData; org: EmployerT; today: string }) {
  const s = employerSummary(data, org, today);
  const total = useCountUp(s.total);
  const month = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const pct = s.creditsTotal ? Math.round((s.creditsUsed / s.creditsTotal) * 100) : 0;
  return (
    <section className="card er-plan" aria-labelledby="plan-title">
      <div>
        <h2 id="plan-title" className="eyebrow">Spend in {month} so far · example figures</h2>
        <div className="display t5 num er-plan-total" data-testid="spend">{money(total)}</div>
        <dl className="er-plan-split">
          {org.plan_type === "monthly" && (
            <div><dt className="t2 muted">Monthly plan</dt><dd className="num strong">{money(s.planFee, 0)}</dd></div>
          )}
          <div><dt className="t2 muted">Pay per visit</dt><dd className="num strong">{money(s.payPerVisit)}</dd></div>
          <div><dt className="t2 muted">Visits checked in</dt><dd className="num strong">{s.visits}</dd></div>
        </dl>
      </div>
      {org.plan_type === "monthly" ? (
        <div className="er-credits">
          <div className="row-between">
            <span className="strong">Plan visits used</span>
            <span className="num t2"><strong className="strong">{s.creditsUsed}</strong> <span className="muted">of {s.creditsTotal}</span></span>
          </div>
          <div className="er-bar-track" role="img" aria-label={`${pct}% of plan visits used`}>
            <div className="er-bar-fill" style={{ width: `${pct}%` }} />
          </div>
          <p className="t2 muted">
            {s.creditsTotal - s.creditsUsed} visits left this month across {org.plan_seats} people ({org.monthly_credits} each at £{PRICING.planPerEmployee}/person).
            Group tables are billed per visit at {money(PRICING.groupTable)}.
          </p>
        </div>
      ) : (
        <div className="er-credits">
          <span className="strong">Pay as you go</span>
          <p className="t2 muted">
            {money(PRICING.soloVisit)} per solo visit and {money(PRICING.groupTable)} per group table. A monthly plan is {money(PRICING.planPerEmployee, 0)} per person for {PRICING.planVisits} visits.
          </p>
        </div>
      )}
    </section>
  );
}

function TeamUsage({ data, org, today }: { data: DemoData; org: EmployerT; today: string }) {
  const s = employerSummary(data, org, today);
  return (
    <section className="card" aria-labelledby="team-title">
      <div className="card-head"><h2 id="team-title" className="card-title">Where the team works</h2></div>
      <div className="eyebrow" style={{ marginBottom: 12 }}>Visits by team this month</div>
      {s.byTeam.length ? (
        <HBars rows={s.byTeam.map((t) => ({ label: t.name, value: t.visits }))} highlight={s.byTeam[0]?.name} />
      ) : (
        <Empty icon={<Users size={20} />} title="No visits yet this month" />
      )}
      <hr className="rule" />
      <div className="eyebrow" style={{ marginBottom: 8 }}>Cafés used</div>
      <ul className="er-cafes-used">
        {s.byCafe.map((c) => {
          const cafe = data.cafes.find((x) => x.id === c.id);
          return (
            <li key={c.id}>
              <span>{cafe?.name}</span>
              <span className="num t2"><strong className="strong">{c.visits}</strong> <span className="muted">visits</span></span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CompareCosts({ data, org, today }: { data: DemoData; org: EmployerT; today: string }) {
  const s = employerSummary(data, org, today);
  const saving = s.compare.coworking - s.compare.quietHours;
  return (
    <section className="card" aria-labelledby="cmp-title">
      <div className="card-head"><h2 id="cmp-title" className="card-title">Against the alternatives</h2></div>
      <p className="t2 muted" style={{ marginBottom: 16 }}>
        Monthly cost for {s.people} hybrid {s.people === 1 ? "person" : "people"}. Illustrative figures.
      </p>
      <HBars
        rows={[
          { label: "Quiet Hours", value: s.compare.quietHours, note: "Plan plus pay-per-visit, this month" },
          { label: "Coworking hot desks", value: s.compare.coworking, note: `${money(PRICING.coworkingHotDesk, 0)} per person per month` },
          { label: "Extra office space", value: s.compare.office, note: `${money(PRICING.officeDesk, 0)} per desk per month` },
        ]}
        format={(v) => money(v, 0)}
        highlight="Quiet Hours"
      />
      {saving > 0 && (
        <p className="er-saving">
          <span className="display t4 num accent">{money(saving, 0)}</span>
          <span className="t2">less than hot desks this month</span>
        </p>
      )}
    </section>
  );
}

function Invoice({ data, org, today }: { data: DemoData; org: EmployerT; today: string }) {
  const months = [today.slice(0, 7), addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)];
  const [month, setMonth] = useState(months[0]);
  const s = employerSummary(data, org, today, month);
  const label = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <section className="card" aria-labelledby="inv-title">
      <div className="card-head">
        <div>
          <h2 id="inv-title" className="card-title">Invoice</h2>
          <p className="t2 muted">{org.name} · {label(month)}{month === months[0] ? " to date" : ""}</p>
        </div>
        <div className="seg seg-tabs">
          {months.map((m) => (
            <button key={m} className="chip" aria-pressed={m === month} onClick={() => setMonth(m)}>{label(m).split(" ")[0]}</button>
          ))}
        </div>
      </div>
      <table className="er-table er-invoice">
        <thead><tr><th>Item</th><th className="r">Qty</th><th className="r">Unit</th><th className="r">Amount</th></tr></thead>
        <tbody>
          {s.lines.map((l) => (
            <tr key={l.label}>
              <td><div className="strong">{l.label}</div><div className="t1 muted">{l.detail}</div></td>
              <td className="r num">{l.qty}</td>
              <td className="r num">{l.unit === null ? "–" : money(l.unit)}</td>
              <td className="r num">{money(l.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={3}>Total, excluding VAT</td><td className="r num display t4">{money(s.total)}</td></tr>
        </tfoot>
      </table>
      <p className="t1 muted" style={{ marginTop: 12 }}>Example figures. Declined requests are never charged.</p>
    </section>
  );
}
