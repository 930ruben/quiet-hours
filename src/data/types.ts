export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const WEEKDAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const WEEKDAY_LABEL: Record<Weekday, string> = {
  mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday",
};

export interface DayHours {
  start: string; // "13:00"
  end: string; // "17:00"
  seats: number; // 0 = closed to bookings that day
}

export type QuietHours = Record<Weekday, DayHours>;

export interface Cafe {
  id: string;
  name: string;
  address: string;
  street: string; // street name for the map label
  location_note: string;
  lat: number;
  lng: number;
  wifi_rating: number; // 1–5
  sockets: string; // "Plenty" | "Some" | "A few"
  noise_level: string; // "Quiet" | "Gentle hum" | "Lively"
  quiet_hours: QuietHours;
  auto_approve: boolean;
  paused_until: string | null; // ISO timestamp
  reliability_score: number; // 0–100
  footfall: number[]; // typical walk-ins per hour, 08:00–18:00 (11 values), illustrative
}

export type PlanType = "monthly" | "pay_per_visit";

export interface Employer {
  id: string;
  name: string;
  staff_count: number;
  plan_type: PlanType;
  plan_seats: number; // people enrolled on the monthly plan
  monthly_credits: number; // visits per enrolled employee per month
}

export interface Employee {
  id: string;
  name: string;
  employer_id: string;
  team: string;
  credits_remaining: number | null; // null for pay-per-visit employers
}

export type BookingStatus = "requested" | "confirmed" | "declined" | "checked_in" | "lapsed";
export type BookingType = "solo" | "group";

export interface Booking {
  id: string;
  employee_id: string;
  employer_id: string;
  cafe_id: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM
  duration_hours: number;
  type: BookingType;
  party_size: number;
  status: BookingStatus;
  employer_price: number;
  cafe_payout: number;
  on_my_way_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DemoData {
  cafes: Cafe[];
  employers: Employer[];
  employees: Employee[];
  bookings: Booking[];
}

export type ConnectionMode = "connecting" | "live" | "reconnecting" | "local";

export interface ConnectionState {
  mode: ConnectionMode;
  reason?: string;
}

export interface NewBooking {
  employee_id: string;
  cafe_id: string;
  date: string;
  start_time: string;
  duration_hours: number;
  type: BookingType;
  party_size: number;
}
