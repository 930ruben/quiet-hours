import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { CircleCheck, CircleX, Clock3, LogIn, CloudOff, RefreshCw, Hourglass } from "lucide-react";
import type { Booking, BookingStatus } from "../data/types";
import { store, useStore } from "../data/store";
const storeRef = { store };
import "./ui.css";

/* ---------- status ---------- */

const STATUS: Record<BookingStatus, { label: string; cls: string; Icon: typeof Clock3 }> = {
  requested: { label: "Awaiting approval", cls: "pill-warn", Icon: Hourglass },
  confirmed: { label: "Confirmed", cls: "pill-ok", Icon: CircleCheck },
  checked_in: { label: "Checked in", cls: "pill-ok-solid", Icon: LogIn },
  declined: { label: "Declined", cls: "pill-bad", Icon: CircleX },
  lapsed: { label: "Lapsed", cls: "pill-bad-outline", Icon: Clock3 },
};

export function statusLabel(s: BookingStatus) {
  return STATUS[s].label;
}

export function StatusPill({ status, booking, large }: { status?: BookingStatus; booking?: Booking; large?: boolean }) {
  const s = status ?? booking!.status;
  const { label, cls, Icon } = STATUS[s];
  const text = s === "confirmed" && booking?.on_my_way_at ? "On the way" : label;
  return (
    <span className={`pill ${cls} ${large ? "pill-lg" : ""}`} data-status={s}>
      <Icon size={large ? 16 : 14} strokeWidth={2} aria-hidden />
      {text}
    </span>
  );
}

/* ---------- numbers ---------- */

export function useCountUp(target: number, ms = 600) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setValue(target);
      from.current = target;
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(start + (target - start) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = target;
    };
  }, [target, ms]);
  return value;
}

/** £612.50 with the pence set smaller, counting up when the value changes. */
export function BigMoney({ value, className = "", pence = true }: { value: number; className?: string; pence?: boolean }) {
  const v = useCountUp(value);
  const [pounds, p] = v.toFixed(2).split(".");
  return (
    <span className={`bigmoney num ${className}`} aria-label={`£${value.toFixed(2)}`}>
      <span aria-hidden>£{Number(pounds).toLocaleString("en-GB")}</span>
      {pence && <span className="pence" aria-hidden>.{p}</span>}
    </span>
  );
}

/** Briefly shows "+£4.50" next to a figure when it goes up. */
export function DeltaChip({ value }: { value: number }) {
  const prev = useRef(value);
  const [delta, setDelta] = useState<{ amount: number; key: number } | null>(null);
  useEffect(() => {
    const d = Math.round((value - prev.current) * 100) / 100;
    prev.current = value;
    if (d > 0) setDelta({ amount: d, key: Date.now() });
  }, [value]);
  if (!delta) return null;
  return (
    <span key={delta.key} className="delta num" onAnimationEnd={() => setDelta(null)} role="status">
      +£{delta.amount.toFixed(2)}
    </span>
  );
}

/* ---------- brand ---------- */

export function Logo({ size = 22, tone = "dark" }: { size?: number; tone?: "dark" | "light" }) {
  const fg = tone === "dark" ? "var(--espresso)" : "var(--cream)";
  return (
    <Link
      to="/presenter"
      className="logo"
      aria-label="Quiet Hours home"
      style={{ color: fg, fontSize: size }}
      onClick={(event) => {
        if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
          window.scrollTo(0, 0);
        }
      }}
    >
      <svg width={size * 1.15} height={size * 1.15} viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="15" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <path d="M9 14h11v4.5a5.5 5.5 0 0 1-11 0z" fill="var(--caramel)" />
        <path d="M20 15h1.5a2.4 2.4 0 0 1 0 4.8H20" stroke="var(--caramel)" strokeWidth="1.75" fill="none" />
        <path d="M13 8.5c0 1.5 1.5 1.5 1.5 3M16.5 8.5c0 1.5 1.5 1.5 1.5 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      </svg>
      <span className="logo-word">Quiet Hours</span>
    </Link>
  );
}

/* ---------- connection ---------- */

export function LiveStatus({ onDark = false }: { onDark?: boolean }) {
  const { conn } = useStore();
  const map = {
    connecting: { label: "Connecting", cls: "warn" },
    live: { label: "Live", cls: "ok" },
    reconnecting: { label: "Reconnecting", cls: "warn" },
    local: { label: "Local-only", cls: "bad" },
  } as const;
  const m = map[conn.mode];
  return (
    <span className={`live live-${m.cls} ${onDark ? "live-dark" : ""}`} title={conn.reason}>
      <span className="live-dot" aria-hidden />
      {m.label}
    </span>
  );
}

export function ConnectionBanner({ compact = false }: { compact?: boolean }) {
  const { conn } = useStore();
  if (conn.mode !== "local" && conn.mode !== "reconnecting") return null;
  const local = conn.mode === "local";
  return (
    <div className={`conn-banner ${compact ? "conn-compact" : ""}`} role="status">
      {local ? <CloudOff size={18} strokeWidth={1.75} aria-hidden /> : <RefreshCw size={18} strokeWidth={1.75} aria-hidden className="spin" />}
      <span>
        {local ? (
          <>
            <strong>Local-only mode.</strong> {conn.reason} Changes sync between tabs on this device, but phones won't update.
          </>
        ) : (
          <>
            <strong>Reconnecting.</strong> {conn.reason}
          </>
        )}
      </span>
    </div>
  );
}

/* ---------- QR ---------- */

export function employeeUrl() {
  const base = (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.replace(/\/$/, "") ||
    `${location.origin}${location.pathname.replace(/index\.html$/, "").replace(/\/$/, "")}`;
  return `${base}/#/employee`;
}

export function FollowAlong({ onDark = false }: { onDark?: boolean }) {
  const url = employeeUrl();
  return (
    <div className={`follow ${onDark ? "follow-dark" : ""}`}>
      <div className="follow-qr">
        <QRCodeSVG value={url} size={56} bgColor="#FBF8F3" fgColor="#2A1F1A" level="M" marginSize={1} title="QR code for the employee app" />
      </div>
      <div className="t2">
        <div className="strong" style={{ color: onDark ? "var(--cream)" : undefined }}>Scan to follow along</div>
        <div className={onDark ? "" : "muted"} style={{ color: onDark ? "var(--cream-muted)" : undefined }}>Alex's phone, live</div>
      </div>
    </div>
  );
}

export function QR({ value, size = 160, title }: { value: string; size?: number; title: string }) {
  return <QRCodeSVG value={value} size={size} bgColor="#FBF8F3" fgColor="#2A1F1A" level="M" marginSize={2} title={title} />;
}

/* ---------- misc ---------- */

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden>{icon}</div>
      <div className="strong">{title}</div>
      {children && <p className="t2 muted">{children}</p>}
    </div>
  );
}

export function Skeleton({ h = 16, w = "100%" }: { h?: number; w?: number | string }) {
  return <span className="skeleton" style={{ height: h, width: w }} aria-hidden />;
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <Logo size={20} />
      <span className="t2 muted">{label}</span>
    </div>
  );
}

/** Tiny toast for errors and confirmations. */
export function useToast() {
  const [toast, setToast] = useState<{ text: string; tone: "bad" | "ok"; key: number } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  const node = toast ? (
    <div key={toast.key} className={`toast toast-${toast.tone}`} role={toast.tone === "bad" ? "alert" : "status"}>
      {toast.tone === "bad" ? <CircleX size={18} aria-hidden /> : <CircleCheck size={18} aria-hidden />}
      {toast.text}
    </div>
  ) : null;
  return {
    node,
    show: (text: string, tone: "bad" | "ok" = "bad") => setToast({ text, tone, key: Date.now() }),
  };
}

/** Two-step reset: no native dialogs, so it works with a projector clicker and in tests. */
export function ResetButton({ className = "btn btn-quiet btn-sm", label = "Reset demo" }: { className?: string; label?: string }) {
  const [stage, setStage] = useState<"idle" | "confirm" | "busy" | "done">("idle");
  useEffect(() => {
    if (stage !== "confirm" && stage !== "done") return;
    const t = setTimeout(() => setStage("idle"), stage === "done" ? 2000 : 4000);
    return () => clearTimeout(t);
  }, [stage]);
  const { store } = storeRef;
  return (
    <button
      className={`${className} ${stage === "confirm" ? "is-confirm" : ""}`}
      disabled={stage === "busy"}
      data-testid="reset"
      onClick={async () => {
        if (stage !== "confirm") return setStage("confirm");
        setStage("busy");
        await store.reset();
        setStage("done");
      }}
    >
      <RefreshCw size={16} aria-hidden />
      {stage === "idle" && label}
      {stage === "confirm" && "Click again to reset every device"}
      {stage === "busy" && "Resetting…"}
      {stage === "done" && "Demo reset"}
    </button>
  );
}
