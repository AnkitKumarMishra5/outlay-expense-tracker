import { CalendarCheck, ListChecks, Mail, Sparkles } from "lucide-react";

const STEPS = [
  { Icon: Mail, title: "Statements arrive", body: "From Gmail on their own, or drop a month of PDFs. Unlocked and read in memory, never saved." },
  { Icon: ListChecks, title: "Totals get checked", body: "Twelve checks against the bank's own figures before anything is saved." },
  { Icon: Sparkles, title: "AI sorts the charges", body: "Only merchant names leave, never amounts or card details. One click to correct." },
  { Icon: CalendarCheck, title: "You see what's owed", body: "Cards ranked by what's due, a calendar of spend and due dates, a stamp once paid." },
];

/** The pipeline as one connected line: a pulse travels along it and lights each step as it passes. */
export default function HowItWorks() {
  return (
    <div className="relative">
      <span className="hw-rail" aria-hidden>
        <span className="hw-pulse" />
      </span>
      <ol className="hw-flow">
      {STEPS.map(({ Icon, title, body }, i) => (
        <li key={title} data-reveal className="hw-step" style={{ "--d": `${i * 90}ms`, "--i": i } as React.CSSProperties}>
          <span className="hw-node" aria-hidden>
            <Icon size={22} strokeWidth={1.8} />
            <span className="hw-num">{i + 1}</span>
          </span>
          <div className="hw-copy">
            <h3 className="text-sm font-medium text-ink sm:text-base">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink2">{body}</p>
          </div>
        </li>
      ))}
      </ol>
    </div>
  );
}
