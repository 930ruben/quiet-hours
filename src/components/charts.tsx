import {
  Bar, BarChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps,
} from "recharts";
import type { DayEarnings, HourPoint } from "../data/selectors";
import { money } from "../data/selectors";
import "./charts.css";

export const SERIES = {
  solo: { color: "#C8743A", label: "Solo visits" },
  group: { color: "#2A1F1A", label: "Group tables" },
  noShow: { color: "#B99A80", label: "No-show fees" },
};

const tick = { fontFamily: "DM Sans, sans-serif", fontSize: 12, fill: "#6B5B50" };

export function Legend({ items }: { items: { color: string; label: string; hatch?: boolean }[] }) {
  return (
    <ul className="chart-legend">
      {items.map((i) => (
        <li key={i.label}>
          <span className={`swatch ${i.hatch ? "hatch" : ""}`} style={{ background: i.hatch ? undefined : i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function EarningsTip({ active, payload }: TooltipContentProps<any, any>) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as DayEarnings;
  const date = new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="chart-tip">
      <div className="chart-tip-title">{date}</div>
      {(["solo", "group", "noShow"] as const).filter((k) => d[k] > 0).map((k) => (
        <div key={k} className="chart-tip-row">
          <span><i style={{ background: SERIES[k].color }} />{SERIES[k].label}</span>
          <span className="num">{money(d[k])}</span>
        </div>
      ))}
      <div className="chart-tip-row chart-tip-total"><span>Total</span><span className="num">{money(d.total)}</span></div>
    </div>
  );
}

export function DailyEarningsChart({ days, height = 220 }: { days: DayEarnings[]; height?: number }) {
  const max = Math.max(10, ...days.map((d) => d.total));
  const top = Math.ceil(max / 20) * 20;
  const ticksX = days.filter((_, i) => i % 7 === 0 || i === days.length - 1).map((d) => d.date);
  return (
    <div role="img" aria-label={`Daily earnings over the last four weeks, up to ${money(max)} a day`}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={days} margin={{ top: 8, right: 4, bottom: 0, left: -8 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="#E2D6C4" strokeDasharray="2 4" />
          <XAxis
            dataKey="date" ticks={ticksX} tickLine={false} axisLine={{ stroke: "#CDBCA5" }} tick={tick} interval={0}
            tickFormatter={(d: string, i) =>
              i === ticksX.length - 1 ? "Today" :
              new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
          />
          <YAxis
            tickLine={false} axisLine={false} tick={tick} width={48} domain={[0, top]} ticks={[0, top / 2, top]}
            tickFormatter={(v: number) => `£${v}`}
          />
          <Tooltip content={EarningsTip} cursor={{ fill: "rgba(42,31,26,0.05)" }} isAnimationActive={false} />
          <Bar dataKey="solo" stackId="a" fill={SERIES.solo.color} isAnimationActive={false} />
          <Bar dataKey="group" stackId="a" fill={SERIES.group.color} isAnimationActive={false} />
          <Bar dataKey="noShow" stackId="a" fill={SERIES.noShow.color} radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function FootfallTip({ active, payload }: TooltipContentProps<any, any>) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as HourPoint;
  return (
    <div className="chart-tip">
      <div className="chart-tip-title">{d.label}–{d.hour + 1}:00</div>
      <div className="chart-tip-row"><span><i style={{ background: "#CDBCA5" }} />Walk-ins (typical)</span><span className="num">{d.walkIns}</span></div>
      <div className="chart-tip-row"><span><i style={{ background: SERIES.solo.color }} />Quiet Hours guests</span><span className="num">{d.guests.toFixed(1)}</span></div>
    </div>
  );
}

export function FootfallChart({ points, quietStart, quietEnd, height = 200 }: {
  points: HourPoint[]; quietStart: string; quietEnd: string; height?: number;
}) {
  const qs = Math.floor(Number(quietStart.slice(0, 2)) + Number(quietStart.slice(3)) / 60);
  const qe = Math.ceil(Number(quietEnd.slice(0, 2)) + Number(quietEnd.slice(3)) / 60) - 1;
  const first = points.find((p) => p.hour === qs)?.label;
  const last = points.find((p) => p.hour === qe)?.label;
  const max = Math.max(...points.map((p) => p.walkIns + p.guests));
  return (
    <div role="img" aria-label={`Hourly footfall. Quiet hours ${quietStart} to ${quietEnd} are shaded; Quiet Hours guests fill the dip.`}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={points} margin={{ top: 22, right: 4, bottom: 0, left: -8 }} barCategoryGap="18%">
          {first && last && (
            <ReferenceArea
              x1={first} x2={last} y1={0} y2={Math.ceil(max * 1.15)} fill="#EFE7DA" fillOpacity={1} stroke="none"
              label={{ value: `Quiet hours ${quietStart}–${quietEnd}`, position: "insideTop", offset: -16, fill: "#6B5B50", fontSize: 12, fontFamily: "DM Sans, sans-serif", fontWeight: 600 }}
              ifOverflow="extendDomain"
            />
          )}
          <CartesianGrid vertical={false} stroke="#E2D6C4" strokeDasharray="2 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#CDBCA5" }} tick={tick} interval={1} />
          <YAxis tickLine={false} axisLine={false} tick={tick} width={48} tickCount={3} allowDecimals={false} />
          <Tooltip content={FootfallTip} cursor={{ fill: "rgba(42,31,26,0.05)" }} isAnimationActive={false} />
          <Bar dataKey="walkIns" stackId="f" fill="#CDBCA5" isAnimationActive={false} />
          <Bar dataKey="guests" stackId="f" fill={SERIES.solo.color} radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal bars with direct labels, no axes. */
export function HBars({ rows, format = (v) => String(v), highlight }: {
  rows: { label: string; value: number; note?: string }[];
  format?: (v: number) => string;
  highlight?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.label} className={highlight === r.label ? "is-hl" : ""}>
          <div className="hbars-label">
            <span>{r.label}</span>
            <span className="num strong">{format(r.value)}</span>
          </div>
          <div className="hbars-track"><div className="hbars-fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          {r.note && <div className="t1 muted">{r.note}</div>}
        </li>
      ))}
    </ul>
  );
}
