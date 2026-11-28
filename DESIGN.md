# Quiet Hours design direction

## Direction

Quiet Hours should feel like a well-set café menu crossed with the business pages of a good weekend paper: warm
paper surfaces, confident serif numbers, and lots of space. It's a working tool for a café owner behind the counter
and an HR lead at a desk, so it has to be calm, legible and specific. Every screen has **one thing to look at
first**: the café's earnings, the employer's "Book a seat" panel, the employee's next seat. Everything else is
supporting detail set smaller and quieter.

## References

`design-refs/` was empty. A web search of Dribbble only returned titles and descriptions, not images I could
study, so I didn't copy any shot's layout or style. These points come from the brief and from what usually works
in these kinds of interfaces:

- **Earnings dashboards** that work lead with one huge figure and a sentence of context, then a single chart.
  The weak ones show six equal KPI tiles. We do the former.
- **Hospitality and POS tablets** use large tap targets, high contrast, few colours, and a fixed column for
  "what needs me now" (requests). We give the café a right-hand action rail.
- **Booking apps** do best when the booking is a ticket-like card holding everything you need at the door (place,
  time, code). The employee card is built as a ticket with a perforated divider before the QR code.
- **Warm editorial apps** pair a high-contrast serif for display with a neutral grotesk, use rules (1px lines)
  instead of boxes, and set labels in small caps or letter-spaced uppercase.

## Layout grids

- **Café (1440 × 900, projected):** 12 columns, 24px gutters, 32px page margin. Left 7 columns: earnings hero →
  daily earnings chart → hourly footfall. Right 5 columns (action rail): incoming requests → today's bookings →
  quiet-hours settings and reliability. The top bar holds the café name, the live status and the follow-along QR code.
- **Employer (1440 × 900):** 12 columns. A dark espresso "Book a seat" panel (4 columns, sticky) is the focal point;
  the remaining 8 columns stack bookings, plan overview, usage and invoice. Below 1100px, the panel goes on top.
- **Employee (390 × 844):** single column, 16px side gutters, 64px bottom tab bar (3 tabs: Seat, Cafés, Visits)
  with 44px+ targets. Content max-width 480px, centred on larger screens.
- **Presenter:** a two-column hero (pitch + links | big QR code), status and reset in a slim footer bar.

## Type scale (6 sizes)

| Token | Size / line | Use |
|---|---|---|
| `--fs-1` | 12 / 16 | labels, uppercase eyebrows (+0.08em tracking), pill text |
| `--fs-2` | 14 / 20 | secondary text, table cells |
| `--fs-3` | 16 / 24 | body, buttons, inputs |
| `--fs-4` | 22 / 28 | card titles (Fraunces) |
| `--fs-5` | 34 / 40 | section figures, screen titles (Fraunces) |
| `--fs-6` | clamp(52–96) | hero numbers only (Fraunces, opsz 144, weight 500) |

Fraunces is used for headings and numbers; DM Sans for everything else. All money and counts use
`font-variant-numeric: tabular-nums` and `lining-nums`.

## Spacing scale (4/8-based)

`4, 8, 12, 16, 24, 32, 48, 64` as `--sp-1` … `--sp-8`. Card padding is 24 (16 on phones). Gaps between cards are
24. Groups within a card are 16. Label-to-value is 4.

## Components

- **Cards:** `--card` surface, 1px `--border`, 12px radius, shadow `0 1px 2px rgba(42,31,26,.04)` at most.
  No nested shadows, no gradients. Sections inside cards are divided with 1px rules, not more boxes.
- **Buttons:** primary = caramel fill with espresso text (never cream on caramel); dark = espresso fill with
  cream text; secondary = transparent with a 1px espresso/20% border; quiet = text-only. Height 44px (40 on
  desktop dense rows), radius 8, 600 weight. States: hover darkens 6%, focus-visible draws a 2px espresso ring
  offset 2px, active nudges down 1px, disabled is 45% opacity with no pointer.
- **Status pills:** tinted background, dark text, a 6px dot or icon, and the status **always in words**:
  Awaiting approval (amber), Confirmed (green), Checked in (solid green), Declined (red), Lapsed (red outline).
- **Tables / lists:** no zebra striping; 1px rules between rows; numbers right-aligned in tabular figures.
- **Charts:** palette colours only (caramel = solo, espresso = group tables, clay `#B99A80` = no-show fees),
  one baseline and at most three faint horizontal guides, direct labels for totals, custom tooltip using the card
  style. The footfall chart shades the quiet-hours window in oat with a label.
- **Banners:** full-width strip that slides down from the top (240ms). Confirmed = green tint, declined = red
  tint, offline = oat with an espresso icon. They always include an icon and a sentence.
- **Map tile:** an SVG drawn map: paper background, a River Wear-style curve in a pale blue-grey, street lines
  in two weights, the café's street labelled, and a caramel pin with an espresso dot. Generated from the café's
  coordinates so each café looks different.
- **Icons:** Lucide, 1.75 stroke, 16/20/24px only.

## Motion

Purposeful and quick: banners slide in over 240ms, cards fade and rise 8px over 200ms, buttons respond in 150ms.
New café requests get a caramel-tint highlight that fades out over 2.4s, plus a "New" tag. The two count-ups
(café earnings and employer spend) run for 600ms with an ease-out curve. That's the one deliberate exception to
the 300ms ceiling, because seeing the number climb is the point. `prefers-reduced-motion` removes the movement
and numbers jump straight to their value.

## Making the café's earnings feel big

The earnings hero is the biggest thing anywhere in the product: the month's figure at `--fs-6` in Fraunces,
with the pence set smaller and raised, so "£612" reads first. Above it is the sentence "earned this month from
hours that used to earn nothing". Beside it, today and this week sit at `--fs-5` with thin rules between them. Below it, a
"pending" line shows confirmed bookings ("£9.00 confirmed, pending visit"). When a guest checks in, the
pending amount moves into the total and the number counts up, with a brief "+£4.50" chip next to it. The figure uses
deep caramel on cream for contrast (4.6:1), so it carries to the back of the room.
