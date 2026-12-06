import type { LucideIcon } from "lucide-react";

/** A panel heading: a small tinted icon, then the title. */
export default function SectionTitle({
  icon: Icon,
  children,
  className = "",
}: {
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2 className={`section-title ${className}`}>
      <span className="section-title-icon" aria-hidden>
        <Icon size={14} strokeWidth={1.9} />
      </span>
      {children}
    </h2>
  );
}
