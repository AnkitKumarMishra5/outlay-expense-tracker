import { createHash, randomBytes } from "node:crypto";

export const CALENDAR_PREFIX = "outlaybyakm_cal_";

export const newCalendarToken = () => CALENDAR_PREFIX + randomBytes(24).toString("base64url");
export const hashCalendarToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const feedPath = (token: string) => `/api/calendar/feed/${token}.ics`;

export interface FeedBill {
  id: string;
  card: string;
  last4: string | null;
  due: string;
  totalDue: number;
  minDue: number | null;
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
const nextDay = (iso: string) => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + 86_400_000).toISOString();
const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Long lines are folded onto continuation lines, as calendar files require. */
function fold(line: string): string {
  const chars = [...line];
  const out: string[] = [];
  for (let i = 0; i < chars.length; i += 60) out.push((i ? " " : "") + chars.slice(i, i + 60).join(""));
  return out.join("\r\n");
}

/**
 * A calendar of unpaid bills, each an all-day event on its due date. Every statement keeps the same event id, so a
 * calendar refreshing the feed updates its events, and drops one once the bill is settled.
 */
export function buildFeed(bills: FeedBill[], appUrl: string, stamp = new Date()): string {
  const now = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Outlay//Bills//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Outlay bills",
    "X-WR-CALDESC:Unpaid credit card bills from Outlay",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const b of bills) {
    const name = b.last4 ? `${b.card} ••${b.last4}` : b.card;
    const note = [
      `${rupees(b.totalDue)} due on ${b.due.slice(0, 10)}.`,
      b.minDue ? `Minimum ${rupees(b.minDue)}.` : "",
      "Mark it settled in Outlay once paid and it leaves this calendar.",
    ].filter(Boolean).join(" ");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@outlay`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${ymd(b.due)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(b.due))}`,
      `SUMMARY:${escape(`Outlay reminder: ${name} · ${rupees(b.totalDue)} due`)}`,
      `DESCRIPTION:${escape(`${note}\n${appUrl}`)}`,
      `URL:${appUrl}`,
      "TRANSP:TRANSPARENT",
      // 9 am three days before, and 9 am the day before. Apple Calendar uses these; Google uses its own setting.
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(`Outlay reminder: ${name} · ${rupees(b.totalDue)} due in 3 days`)}`, "TRIGGER:-P2DT15H", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(`Outlay reminder: ${name} · ${rupees(b.totalDue)} due tomorrow`)}`, "TRIGGER:-PT15H", "END:VALARM",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
