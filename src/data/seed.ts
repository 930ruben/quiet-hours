/**
 * Deterministic demo seed, set in Durham. Used directly by local-only mode and compiled into
 * supabase/seed.sql (reset_demo) by `npm run gen:seed`, so both modes start identically.
 * All cafés and people are invented.
 */
import type { Booking, BookingStatus, BookingType, Cafe, DemoData, Employee, Employer, QuietHours } from "./types";
import { PRICING, addDays, expectedPayout, employerPrice, monthStart, toMinutes, usesCredit, ACTIVE } from "./rules";

export const DEMO_EMPLOYEE_ID = "emp-alex";
export const DEMO_CAFE_ID = "cafe-wren";
export const DEMO_EMPLOYER_ID = "org-northpoint";

const week = (wk: [string, string, number], sat: [string, string, number], sun: [string, string, number]): QuietHours => {
  const d = (x: [string, string, number]) => ({ start: x[0], end: x[1], seats: x[2] });
  return { mon: d(wk), tue: d(wk), wed: d(wk), thu: d(wk), fri: d(wk), sat: d(sat), sun: d(sun) };
};

export const CAFES: Cafe[] = [
  {
    id: "cafe-wren", name: "The Wren", address: "14 Saddler Street, Durham DH1 3NP", street: "Saddler Street",
    location_note: "Halfway up Saddler Street, on the climb to the cathedral",
    lat: 54.7753, lng: -1.5745, wifi_rating: 5, sockets: "Plenty", noise_level: "Quiet",
    quiet_hours: week(["13:00", "17:00", 8], ["13:30", "17:00", 6], ["13:00", "16:30", 6]),
    auto_approve: false, paused_until: null, reliability_score: 98,
    footfall: [14, 22, 18, 15, 24, 15, 6, 4, 4, 9, 7],
  },
  {
    id: "cafe-prebends", name: "Prebends Coffee House", address: "21 North Bailey, Durham DH1 3EX", street: "North Bailey",
    location_note: "On the Bailey, a short walk below the cathedral",
    lat: 54.7739, lng: -1.5753, wifi_rating: 4, sockets: "Some", noise_level: "Gentle hum",
    quiet_hours: week(["13:00", "17:30", 6], ["14:00", "17:00", 4], ["13:00", "17:00", 4]),
    auto_approve: true, paused_until: null, reliability_score: 96,
    footfall: [10, 18, 20, 14, 18, 22, 10, 7, 5, 7, 8],
  },
  {
    id: "cafe-elvet", name: "Elvet Roasters", address: "42 Old Elvet, Durham DH1 3HN", street: "Old Elvet",
    location_note: "Across Elvet Bridge, opposite the old shire hall",
    lat: 54.7752, lng: -1.5679, wifi_rating: 4, sockets: "Plenty", noise_level: "Gentle hum",
    quiet_hours: week(["12:30", "17:00", 10], ["13:00", "16:30", 8], ["13:00", "16:00", 8]),
    auto_approve: false, paused_until: null, reliability_score: 94,
    footfall: [18, 26, 20, 15, 22, 24, 9, 6, 6, 8, 10],
  },
  {
    id: "cafe-market", name: "Market Lane Café", address: "6 Claypath, Durham DH1 1RH", street: "Claypath",
    location_note: "At the bottom of Claypath, just off Market Place",
    lat: 54.7779, lng: -1.5719, wifi_rating: 3, sockets: "A few", noise_level: "Lively",
    quiet_hours: week(["14:00", "17:30", 8], ["14:00", "17:00", 6], ["14:00", "16:30", 6]),
    auto_approve: false, paused_until: null, reliability_score: 91,
    footfall: [12, 20, 16, 18, 24, 18, 10, 6, 5, 6, 8],
  },
];

export const EMPLOYERS: Employer[] = [
  { id: "org-northpoint", name: "Northpoint Analytics", staff_count: 120, plan_type: "monthly", plan_seats: 30, monthly_credits: PRICING.planVisits },
  { id: "org-halden", name: "Halden Design", staff_count: 35, plan_type: "pay_per_visit", plan_seats: 0, monthly_credits: 0 },
];

const NP_PEOPLE: [string, string][] = [
  ["Priya Shah", "Data"], ["Tom Reilly", "Product"], ["Hannah Okafor", "Data"], ["Ben Lindqvist", "Engineering"],
  ["Sofia Marchetti", "Finance"], ["Owen Price", "Client Services"], ["Leah Dunmore", "Engineering"], ["Arjun Patel", "Data"],
  ["Megan Holt", "Product"], ["Callum Reid", "Engineering"], ["Zara Hussain", "Client Services"], ["Isaac Bell", "Finance"],
  ["Chloe Armitage", "Product"], ["Dan Whitfield", "Engineering"], ["Rosa Delgado", "Data"], ["Kieran Walsh", "Client Services"],
  ["Amira Nasser", "Engineering"], ["Josh Penrose", "Product"], ["Ellie Sutcliffe", "Finance"], ["Marcus Eze", "Data"],
  ["Nina Kowalski", "Engineering"], ["Ruth Calder", "Client Services"], ["Sam Ashby", "Product"], ["Imogen Fry", "Data"],
  ["Lewis Barker", "Engineering"], ["Freya Lund", "Client Services"], ["Ade Bankole", "Finance"], ["Holly Grant", "Product"],
  ["Ravi Menon", "Engineering"],
];
const HALDEN_PEOPLE: [string, string][] = [
  ["Grace Thornton", "Studio"], ["Felix Carr", "Brand"], ["Maya Brennan", "Studio"], ["Oscar Ng", "Operations"],
  ["Lily Hargreaves", "Brand"], ["Theo Watts", "Studio"], ["Esme Doyle", "Operations"], ["Jonah Ferris", "Brand"],
];

export const EMPLOYEES: Employee[] = [
  { id: DEMO_EMPLOYEE_ID, name: "Alex Morgan", employer_id: "org-northpoint", team: "Data", credits_remaining: 8 },
  ...NP_PEOPLE.map(([name, team], i) => ({
    id: `emp-np-${String(i + 1).padStart(2, "0")}`, name, employer_id: "org-northpoint", team, credits_remaining: 8,
  })),
  ...HALDEN_PEOPLE.map(([name, team], i) => ({
    id: `emp-hd-${String(i + 1).padStart(2, "0")}`, name, employer_id: "org-halden", team, credits_remaining: null,
  })),
];

/** A booking with its date as an offset from today (0 = today, negative = past). */
export interface SeedBooking extends Omit<Booking, "date" | "created_at" | "updated_at" | "on_my_way_at"> {
  day: number;
  on_my_way: boolean;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Window that fits every weekday, so seeded times are valid whatever day "today" is. */
function coreWindow(c: Cafe): { start: number; end: number; seats: number } {
  const days = Object.values(c.quiet_hours);
  return {
    start: Math.max(...days.map((d) => toMinutes(d.start))),
    end: Math.min(...days.map((d) => toMinutes(d.end))),
    seats: Math.min(...days.map((d) => d.seats)),
  };
}

export function generateSeedBookings(): SeedBooking[] {
  const rand = mulberry32(20261128);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const out: SeedBooking[] = [];
  let n = 1;
  const perEmployee = new Map<string, number>();
  const employerOf = (id: string) => EMPLOYERS.find((e) => e.id === EMPLOYEES.find((p) => p.id === id)!.employer_id)!;

  const add = (b: Omit<SeedBooking, "id" | "employer_id" | "employer_price" | "cafe_payout">) => {
    const employer = employerOf(b.employee_id);
    let payout = expectedPayout(b.type);
    if (b.status === "lapsed") payout = PRICING.payoutNoShow;
    if (b.status === "declined") payout = 0;
    const price = b.status === "declined" ? 0 : employerPrice(employer, b.type);
    out.push({ ...b, id: uuid(n++), employer_id: employer.id, employer_price: price, cafe_payout: payout });
    const key = `${b.employee_id}:${b.day < -14 ? "a" : "b"}`;
    perEmployee.set(key, (perEmployee.get(key) ?? 0) + 1);
  };

  // Alex's own history: a regular at The Wren and Elvet Roasters.
  const alexPast: [number, string, string, number][] = [
    [-2, "cafe-wren", "14:00", 2], [-6, "cafe-elvet", "13:00", 3], [-9, "cafe-wren", "14:00", 2],
    [-15, "cafe-wren", "14:30", 2], [-21, "cafe-prebends", "14:00", 2],
  ];
  for (const [day, cafe_id, start_time, duration_hours] of alexPast)
    add({ day, cafe_id, start_time, duration_hours, employee_id: DEMO_EMPLOYEE_ID, type: "solo", party_size: 1, status: "checked_in", on_my_way: false });

  // Today: something already happening at each café, leaving room for the demo booking at The Wren.
  const today: [string, string, string, number, BookingStatus, boolean][] = [
    ["cafe-wren", "emp-hd-01", "13:00", 2, "checked_in", false],
    ["cafe-wren", "emp-np-02", "15:00", 2, "confirmed", true],
    ["cafe-prebends", "emp-np-05", "14:00", 3, "confirmed", false],
    ["cafe-elvet", "emp-np-04", "13:00", 3, "checked_in", false],
    ["cafe-elvet", "emp-hd-03", "14:30", 2, "confirmed", false],
    ["cafe-market", "emp-np-11", "14:00", 2, "requested", false],
  ];
  for (const [cafe_id, employee_id, start_time, duration_hours, status, on_my_way] of today)
    add({ day: 0, cafe_id, start_time, duration_hours, employee_id, type: "solo", party_size: 1, status, on_my_way });

  // At most 4 visits per person per fortnight, so nobody overruns 8 plan visits in a calendar month.
  const others = EMPLOYEES.filter((e) => e.id !== DEMO_EMPLOYEE_ID);
  const todayIds = new Set(today.map((t) => t[1]));
  const volume: Record<string, number> = { "cafe-wren": 5.2, "cafe-prebends": 2.6, "cafe-elvet": 3.4, "cafe-market": 2.2 };

  for (let day = -28; day <= -1; day++) {
    for (const cafe of CAFES) {
      const win = coreWindow(cafe);
      const dayBookings: { s: number; e: number; size: number }[] = out
        .filter((b) => b.day === day && b.cafe_id === cafe.id && ACTIVE.concat("lapsed").includes(b.status))
        .map((b) => ({ s: toMinutes(b.start_time), e: toMinutes(b.start_time) + b.duration_hours * 60, size: b.party_size }));
      const count = Math.max(0, Math.round(volume[cafe.id] + (rand() - 0.5) * 3));
      const wantsGroup = win.seats >= 6 && rand() < 0.22;

      const tryPlace = (type: BookingType, size: number) => {
        for (let attempt = 0; attempt < 6; attempt++) {
          const maxLen = Math.min(4, Math.floor((win.end - win.start) / 60));
          const len = type === "group" ? 2 : 1 + Math.floor(rand() * maxLen);
          const latest = win.end - len * 60;
          if (latest < win.start) return;
          const s = win.start + 30 * Math.floor(rand() * ((latest - win.start) / 30 + 1));
          const e = s + len * 60;
          let peak = 0;
          for (let m = s; m < e; m += 30)
            peak = Math.max(peak, dayBookings.filter((b) => b.s <= m && m < b.e).reduce((a, b) => a + b.size, 0));
          if (peak + size > win.seats) continue;
          const block = day < -14 ? "a" : "b";
          const candidates = others.filter((p) => {
            const used = perEmployee.get(`${p.id}:${block}`) ?? 0;
            const cap = p.employer_id === "org-halden" ? 12 : todayIds.has(p.id) ? 3 : 4;
            return used < cap;
          });
          if (!candidates.length) return;
          const employee = pick(candidates);
          const r = rand();
          const status: BookingStatus = r < 0.06 ? "declined" : r < 0.12 ? "lapsed" : "checked_in";
          if (status !== "declined") dayBookings.push({ s, e, size });
          const hh = String(Math.floor(s / 60)).padStart(2, "0");
          const mm = String(s % 60).padStart(2, "0");
          add({ day, cafe_id: cafe.id, start_time: `${hh}:${mm}`, duration_hours: len, employee_id: employee.id, type, party_size: size, status, on_my_way: false });
          return;
        }
      };

      if (wantsGroup) tryPlace("group", 4 + Math.floor(rand() * Math.min(3, win.seats - 3)));
      for (let i = 0; i < count; i++) tryPlace("solo", 1);
    }
  }
  return out.sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time));
}

/** Plan credits remaining this calendar month, from bookings. Same rule as the SQL. */
export function computeCredits(employees: Employee[], employers: Employer[], bookings: Booking[], today: string): Employee[] {
  const month = monthStart(today).slice(0, 7);
  return employees.map((e) => {
    const employer = employers.find((x) => x.id === e.employer_id);
    if (!employer || employer.plan_type !== "monthly") return { ...e, credits_remaining: null };
    const used = bookings.filter(
      (b) => b.employee_id === e.id && b.date.slice(0, 7) === month && usesCredit(employer, b.type) &&
        (b.status === "confirmed" || b.status === "checked_in" || b.status === "lapsed"),
    ).length;
    return { ...e, credits_remaining: Math.max(0, employer.monthly_credits - used) };
  });
}

export function buildSeed(today: string, now = new Date()): DemoData {
  const iso = now.toISOString();
  const bookings: Booking[] = generateSeedBookings().map(({ day, on_my_way, ...b }) => {
    const date = addDays(today, day);
    const created = new Date(`${addDays(date, -2)}T10:00:00Z`).toISOString();
    return { ...b, date, on_my_way_at: on_my_way ? iso : null, created_at: created, updated_at: day === 0 ? iso : created };
  });
  return {
    cafes: CAFES.map((c) => ({ ...c, quiet_hours: structuredClone(c.quiet_hours) })),
    employers: EMPLOYERS.map((e) => ({ ...e })),
    employees: computeCredits(EMPLOYEES, EMPLOYERS, bookings, today),
    bookings,
  };
}
