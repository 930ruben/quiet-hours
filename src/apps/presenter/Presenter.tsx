import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, Coffee, Smartphone } from "lucide-react";
import { useStore } from "../../data/store";
import { ConnectionBanner, LiveStatus, Logo, QR, ResetButton, employeeUrl } from "../../components/ui";
import "./presenter.css";

const APPS = [
  { to: "/employer", Icon: Briefcase, title: "Employer", who: "Northpoint Analytics' people team", what: "Books seats for remote days and sees spend against the plan." },
  { to: "/cafe", Icon: Coffee, title: "Café", who: "Behind the counter at The Wren", what: "Approves requests, checks guests in and watches quiet hours earn." },
  { to: "/employee", Icon: Smartphone, title: "Employee", who: "Alex Morgan, Data team", what: "Gets the seat, the address and a check-in code. This is your phone." },
];

export default function Presenter() {
  const { conn, data } = useStore();
  const url = employeeUrl();
  useEffect(() => {
    document.title = "Quiet Hours · Live demo";
  }, []);

  return (
    <div className="pr">
      <ConnectionBanner />
      <div className="pr-wrap">
        <header className="row-between home-bar">
          <Logo size={24} />
          <LiveStatus />
        </header>

        <main className="pr-hero">
          <section className="pr-pitch">
            <p className="eyebrow">Durham · live demo</p>
            <h1 className="display pr-title">
              Turn every independent café into your company's satellite office during its quiet hours.
            </h1>
            <p className="t3 pr-sub">
              Employers pay for seats on remote days. Cafés fill their empty afternoons and get paid for every visit.
              Walk-in customers always come first.
            </p>
            <nav className="pr-apps" aria-label="Open an app">
              {APPS.map(({ to, Icon, title, who, what }) => (
                <Link key={to} to={to} className="pr-app">
                  <span className="pr-app-icon" aria-hidden><Icon size={22} strokeWidth={1.75} /></span>
                  <span className="pr-app-text">
                    <span className="display t4">{title}</span>
                    <span className="t2 strong">{who}</span>
                    <span className="t2 muted">{what}</span>
                  </span>
                  <ArrowRight className="pr-app-arrow" size={20} strokeWidth={1.75} aria-hidden />
                </Link>
              ))}
            </nav>
          </section>

          <aside className="pr-qr" aria-labelledby="qr-title">
            <div className="pr-qr-frame">
              <QR value={url} size={300} title="QR code: open Alex's employee app" />
            </div>
            <h2 id="qr-title" className="display t4">Scan to become Alex</h2>
            <p className="t2 muted">Open the camera on your phone. You'll see Alex's app update live as we book, approve and check in.</p>
            <p className="t1 muted pr-url">{url.replace(/^https?:\/\//, "")}</p>
          </aside>
        </main>

        <footer className="pr-foot">
          <div className="t2 muted">
            {conn.mode === "live" && "Connected to Supabase. Every device updates within a second or two."}
            {conn.mode === "connecting" && "Connecting to the live database…"}
            {conn.mode === "reconnecting" && "Live connection dropped. Reconnecting…"}
            {conn.mode === "local" && "Local-only: tabs on this laptop stay in sync, phones won't."}
            {data && ` ${data.bookings.length} bookings in the demo data.`}
          </div>
          <ResetButton className="btn btn-secondary" />
        </footer>
      </div>
    </div>
  );
}
