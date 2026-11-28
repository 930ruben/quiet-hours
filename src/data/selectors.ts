/** Every figure in every app is derived here from bookings, so the three apps always agree. */
import type { Booking, Cafe, DemoData, Employer } from "./types";
import { PRICING, addDays, daysBetween, monthStart, toMinutes, weekdayOf } from "./rules";

export const EARNED: Booking["status"][] = ["checked_in", "lapsed"];

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const round2 = (n: number) => Math.round(n * 100) / 100;

export function weekStart(today: string): string {
  const offset = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].indexOf(weekdayOf(today));
  return addDays(today, -offset);
}

/* ---------------- café ---------------- */

export interface DayEarnings {
  date: string;
  solo: number;
  group: number;
  noShow: number;
  total: number;
}

export function cafeEarnings(data: DemoData, cafeId: string, today: string) {
  const mine = data.bookings.filter((b) => b.cafe_id === cafeId);
  const earned = mine.filter((b) => EARNED.includes(b.status));
  const between = (from: string, to = today) => round2(sum(earned.filter((b) => b.date >= from && b.date <= to).map((b) => b.cafe_payout)));
  const pendingList = mine.filter((b) => b.status === "confirmed" && b.date >= today);

  const days: DayEarnings[] = [];
  for (let i = 27; i >= 0; i--) {
    const date = addDays(today, -i);
    const day = earned.filter((b) => b.date === date);
    const solo = sum(day.filter((b) => b.status === "checked_in" && b.type === "solo").map((b) => b.cafe_payout));
    const group = sum(day.filter((b) => b.status === "checked_in" && b.type === "group").map((b) => b.cafe_payout));
    const noShow = sum(day.filter((b) => b.status === "lapsed").map((b) => b.cafe_payout));
    days.push({ date, solo, group, noShow, total: round2(solo + group + noShow) });
  }

  const visits28 = earned.filter((b) => b.status === "checked_in" && b.date > addDays(today, -28));
  return {
    today: between(today),
    week: between(weekStart(today)),
    month: between(monthStart(today)),
    last28: between(addDays(today, -27)),
    pending: round2(sum(pendingList.map((b) => b.cafe_payout))),
    pendingCount: pendingList.length,
    days,
    visits28: visits28.length,
    guests28: sum(visits28.map((b) => b.party_size)),
    hoursFilled28: sum(visits28.map((b) => b.party_size * b.duration_hours)),
  };
}

export interface HourPoint {
  hour: number;
  label: string;
  walkIns: number;
  guests: number;
}

/** Typical walk-ins (illustrative) plus average Quiet Hours guests per hour over 4 weeks. */
export function hourlyFootfall(data: DemoData, cafe: Cafe, today: string): HourPoint[] {
  const from = addDays(today, -28);
  const seated = data.bookings.filter(
    (b) => b.cafe_id === cafe.id && b.status === "checked_in" && b.date >= from && b.date < today,
  );
  return cafe.footfall.map((walkIns, i) => {
    const hour = 8 + i;
    const mins = hour * 60 + 30;
    const guests = sum(
      seated
        .filter((b) => toMinutes(b.start_time) <= mins && mins < toMinutes(b.start_time) + b.duration_hours * 60)
        .map((b) => b.party_size),
    ) / 28;
    return { hour, label: `${hour}:00`, walkIns, guests: Math.round(guests * 10) / 10 };
  });
}

export function cafeReliability(data: DemoData, cafeId: string) {
  const handled = data.bookings.filter((b) => b.cafe_id === cafeId && b.status !== "requested");
  const declined = handled.filter((b) => b.status === "declined").length;
  return { handled: handled.length, declined };
}

/* ---------------- employer ---------------- */

export function employerSummary(data: DemoData, employer: Employer, today: string, month = today.slice(0, 7)) {
  const mine = data.bookings.filter((b) => b.employer_id === employer.id);
  const inMonth = mine.filter((b) => b.date.slice(0, 7) === month);
  const billable = inMonth.filter((b) => b.status !== "declined" && b.status !== "requested");
  const planFee = employer.plan_type === "monthly" ? employer.plan_seats * PRICING.planPerEmployee : 0;
  const payPerVisit = round2(sum(billable.map((b) => b.employer_price)));
  const creditsTotal = employer.plan_type === "monthly" ? employer.plan_seats * employer.monthly_credits : 0;
  const creditsUsed = billable.filter((b) => b.type === "solo" && employer.plan_type === "monthly").length;

  const solo = billable.filter((b) => b.type === "solo" && b.status !== "lapsed");
  const groups = billable.filter((b) => b.type === "group" && b.status !== "lapsed");
  const lapsed = billable.filter((b) => b.status === "lapsed");
  const lines: { label: string; detail: string; qty: number; unit: number | null; amount: number }[] = [];
  if (employer.plan_type === "monthly")
    lines.push({ label: "Monthly plan", detail: `${employer.plan_seats} people × £${PRICING.planPerEmployee}, ${employer.monthly_credits} visits each`, qty: employer.plan_seats, unit: PRICING.planPerEmployee, amount: planFee });
  lines.push({
    label: "Solo visits",
    detail: employer.plan_type === "monthly" ? "Included in plan" : `£${PRICING.soloVisit.toFixed(2)} per visit`,
    qty: solo.length,
    unit: employer.plan_type === "monthly" ? 0 : PRICING.soloVisit,
    amount: round2(sum(solo.map((b) => b.employer_price))),
  });
  lines.push({ label: "Group tables", detail: `£${PRICING.groupTable.toFixed(2)} per table, 4–8 people`, qty: groups.length, unit: PRICING.groupTable, amount: round2(sum(groups.map((b) => b.employer_price))) });
  lines.push({
    label: "Missed visits",
    detail: employer.plan_type === "monthly" ? "No-shows, plan credit used" : "No-shows, charged as a visit",
    qty: lapsed.length, unit: null, amount: round2(sum(lapsed.map((b) => b.employer_price))),
  });

  const visits = billable.filter((b) => b.status === "checked_in");
  const team = new Map<string, number>();
  const cafes = new Map<string, number>();
  for (const b of visits) {
    const t = data.employees.find((e) => e.id === b.employee_id)?.team ?? "Other";
    team.set(t, (team.get(t) ?? 0) + b.party_size);
    cafes.set(b.cafe_id, (cafes.get(b.cafe_id) ?? 0) + 1);
  }

  const people = employer.plan_type === "monthly" ? employer.plan_seats : new Set(inMonth.map((b) => b.employee_id)).size;
  return {
    planFee,
    payPerVisit,
    total: round2(planFee + payPerVisit),
    creditsTotal,
    creditsUsed,
    lines,
    visits: visits.length,
    byTeam: [...team.entries()].map(([name, visits]) => ({ name, visits })).sort((a, b) => b.visits - a.visits),
    byCafe: [...cafes.entries()].map(([id, visits]) => ({ id, visits })).sort((a, b) => b.visits - a.visits),
    people,
    compare: {
      quietHours: round2(planFee + payPerVisit),
      coworking: people * PRICING.coworkingHotDesk,
      office: people * PRICING.officeDesk,
    },
  };
}

/* ---------------- employee ---------------- */

export function employeeBookings(data: DemoData, employeeId: string, today: string) {
  const mine = data.bookings.filter((b) => b.employee_id === employeeId);
  const byTime = (a: Booking, b: Booking) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time);
  const upcoming = mine
    .filter((b) => b.date >= today && (b.status === "requested" || b.status === "confirmed" || b.status === "checked_in"))
    .sort(byTime);
  const declined = mine
    .filter((b) => b.date >= today && b.status === "declined")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const past = mine
    .filter((b) => b.status === "checked_in" || b.status === "lapsed")
    .filter((b) => !upcoming.includes(b))
    .sort((a, b) => byTime(b, a));
  return { upcoming, declined, past };
}

export function relativeDay(date: string, today: string): string {
  const d = daysBetween(today, date);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function longDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

export const money = (n: number, dp: 0 | 2 = 2) =>
  `£${n.toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
