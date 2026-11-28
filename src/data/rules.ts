import type { Booking, BookingType, Cafe, DayHours, Employer, Weekday } from "./types";
import { WEEKDAYS } from "./types";

/** Example figures, shown labelled as such in the UI. */
export const PRICING = {
  planPerEmployee: 40,
  planVisits: 8,
  soloVisit: 6,
  groupTable: 30,
  payoutSolo: 4.5,
  payoutGroup: 22,
  payoutNoShow: 1.5,
  coworkingHotDesk: 195,
  officeDesk: 350,
} as const;

export const LAPSE_MINUTES = 15;
export const ACTIVE: Booking["status"][] = ["requested", "confirmed", "checked_in"];

/* ---------- dates ---------- */

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's date in Europe/London as YYYY-MM-DD. */
export function todayISO(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(iso: string): Weekday {
  const js = new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return WEEKDAYS[(js + 6) % 7];
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

export const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const fromMinutes = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const endTime = (start: string, hours: number) => fromMinutes(toMinutes(start) + hours * 60);

export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/* ---------- prices ---------- */

export function employerPrice(employer: Employer, type: BookingType): number {
  if (type === "group") return PRICING.groupTable;
  return employer.plan_type === "monthly" ? 0 : PRICING.soloVisit;
}

export function expectedPayout(type: BookingType): number {
  return type === "group" ? PRICING.payoutGroup : PRICING.payoutSolo;
}

/** Does this booking use a plan credit when it becomes confirmed? */
export function usesCredit(employer: Employer | undefined, type: BookingType): boolean {
  return !!employer && employer.plan_type === "monthly" && type === "solo";
}

/* ---------- quiet hours and seats ---------- */

export function hoursFor(cafe: Cafe, iso: string): DayHours {
  return cafe.quiet_hours[weekdayOf(iso)];
}

export function isPaused(cafe: Cafe, now = new Date()): boolean {
  return !!cafe.paused_until && Date.parse(cafe.paused_until) > now.getTime();
}

/** Peak seats taken between [start, end) minutes on a date. */
export function seatsTaken(bookings: Booking[], cafeId: string, date: string, startMin: number, endMin: number, ignoreId?: string): number {
  const relevant = bookings.filter(
    (b) => b.cafe_id === cafeId && b.date === date && ACTIVE.includes(b.status) && b.id !== ignoreId,
  );
  let peak = 0;
  for (let m = startMin; m < endMin; m += 30) {
    let taken = 0;
    for (const b of relevant) {
      const s = toMinutes(b.start_time);
      const e = s + b.duration_hours * 60;
      if (s <= m && m < e) taken += b.party_size;
    }
    peak = Math.max(peak, taken);
  }
  return peak;
}

export function seatsLeft(cafe: Cafe, bookings: Booking[], date: string, start?: string, hours?: number): number {
  const day = hoursFor(cafe, date);
  if (!day.seats) return 0;
  const s = start ? toMinutes(start) : toMinutes(day.start);
  const e = start && hours ? s + hours * 60 : toMinutes(day.end);
  return Math.max(0, day.seats - seatsTaken(bookings, cafe.id, date, s, e));
}

export interface Slot {
  start: string;
  seatsLeft: number;
  available: boolean;
}

/** Start times (on the half hour) that fit inside quiet hours for this length. */
export function slotsFor(cafe: Cafe, bookings: Booking[], date: string, hours: number, partySize: number): Slot[] {
  const day = hoursFor(cafe, date);
  if (!day.seats) return [];
  const out: Slot[] = [];
  for (let m = toMinutes(day.start); m + hours * 60 <= toMinutes(day.end); m += 30) {
    const left = Math.max(0, day.seats - seatsTaken(bookings, cafe.id, date, m, m + hours * 60));
    out.push({ start: fromMinutes(m), seatsLeft: left, available: left >= partySize });
  }
  return out;
}

export type ValidationResult = { ok: true } | { ok: false; reason: string };

export function validateBooking(
  cafe: Cafe, bookings: Booking[], date: string, start: string, hours: number, partySize: number, now = new Date(),
): ValidationResult {
  if (isPaused(cafe, now)) return { ok: false, reason: `${cafe.name} has paused bookings for now.` };
  if (hours < 1 || hours > 4) return { ok: false, reason: "Visits are 1 to 4 hours." };
  const day = hoursFor(cafe, date);
  if (!day.seats) return { ok: false, reason: `${cafe.name} isn't offering seats that day.` };
  const s = toMinutes(start);
  if (s < toMinutes(day.start) || s + hours * 60 > toMinutes(day.end))
    return { ok: false, reason: `That's outside ${cafe.name}'s quiet hours (${day.start}–${day.end}).` };
  const left = day.seats - seatsTaken(bookings, cafe.id, date, s, s + hours * 60);
  if (left < partySize) return { ok: false, reason: `Only ${Math.max(0, left)} seats left then.` };
  return { ok: true };
}

/* ---------- geography ---------- */

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export function walkMinutes(km: number): number {
  return Math.max(1, Math.round((km * 1000) / 80));
}

/** Nearest other café that can take the same slot. */
export function alternativeFor(cafes: Cafe[], bookings: Booking[], b: Booking, now = new Date()): Cafe | null {
  const from = cafes.find((c) => c.id === b.cafe_id);
  if (!from) return null;
  const options = cafes
    .filter((c) => c.id !== from.id)
    .filter((c) => validateBooking(c, bookings, b.date, b.start_time, b.duration_hours, b.party_size, now).ok)
    .sort((x, y) => distanceKm(from, x) - distanceKm(from, y));
  return options[0] ?? null;
}
