"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Logo from "./Logo";
import SessionTimer from "./SessionTimer";
import ThemeToggle from "./ThemeToggle";
import SoundToggle from "./SoundToggle";
import AboutDialog from "./AboutDialog";
import { APP_BYLINE, APP_NAME } from "@/lib/developer";
import { DATA_CHANGED_EVENT, getJson } from "@/lib/api";
import { ArrowLeftRight, BadgePercent, ChevronDown, FileText, LayoutDashboard, Menu, Settings, Upload, X } from "lucide-react";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", Icon: ArrowLeftRight },
  { href: "/statements", label: "Statements", Icon: FileText },
  { href: "/upload", label: "Import", Icon: Upload },
  { href: "/rewards", label: "Rewards", Icon: BadgePercent, inMore: true },
  { href: "/settings", label: "Settings", Icon: Settings, inMore: true },
];

// Tabs on the bar on desktop, in order; the rest always sit in More.
const TOP = LINKS.filter((l) => !l.inMore);
const MORE = LINKS.filter((l) => l.inMore);

export default function Nav() {
  const pathname = usePathname();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [ind, setInd] = useState({ left: 0, width: 0, ready: false });
  const [open, setOpen] = useState(false);
  // How many tabs fit beside the controls; the rest go into the More dropdown.
  const [fit, setFit] = useState(TOP.length);
  // The page the dropdown was opened on, so moving to another page closes it.
  const [moreOn, setMoreOn] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  const activeHref = LINKS.reduce(
    (best, l) => ((l.href === "/" ? pathname === "/" : pathname.startsWith(l.href)) ? l.href : best),
    ""
  );

  const shown = TOP.slice(0, fit);
  const extra = [...TOP.slice(fit), ...MORE];
  const activeInMore = extra.some((l) => l.href === activeHref);
  const moreOpen = moreOn === pathname && extra.length > 0;
  const setMoreOpen = (v: boolean) => setMoreOn(v ? pathname : null);

  const measure = useCallback(() => {
    const el = wrapRef.current?.querySelector<HTMLAnchorElement>(`[data-href="${activeHref}"]`);
    if (el) setInd({ left: el.offsetLeft, width: el.offsetWidth, ready: true });
    else setInd((s) => ({ ...s, ready: false }));
  }, [activeHref]);

  // Statements that arrived by email and wait for review, shown on Import.
  const [waiting, setWaiting] = useState(0);
  // The count changes the width of Import, so the highlight is measured again.
  useLayoutEffect(measure, [measure, waiting, fit]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const ruler = measureRef.current;
    if (!nav || !ruler) return;
    const check = () => {
      if (nav.offsetParent === null) return;
      const items = [...ruler.children] as HTMLElement[];
      const more = items.pop()!.offsetWidth;
      const widths = items.map((i) => i.offsetWidth);
      const gap = 4;
      const room = nav.clientWidth;
      let used = more;
      let n = 0;
      while (n < widths.length && used + widths[n] + gap <= room) used += widths[n++] + gap;
      setFit(n);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [waiting, pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOn(null);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [moreOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setMoreOn(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Checked on every page change and after anything is saved, imported or dismissed.
  useEffect(() => {
    const check = () =>
      void getJson<{ files: unknown[] }>("/api/inbox").then((d) => setWaiting(d?.files?.length ?? 0));
    check();
    window.addEventListener(DATA_CHANGED_EVENT, check);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, check);
  }, [pathname]);

  const shellRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onScroll = () => {
      shellRef.current?.classList.toggle("condensed", window.scrollY > 28);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname.startsWith("/onboarding") || pathname.startsWith("/login") || pathname.startsWith("/register")) return null;

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-md backdrop-saturate-150">
      <div ref={shellRef} className="navbar-shell mx-auto flex w-full max-w-6xl items-center gap-2 px-3 py-3 sm:gap-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight">
          <Logo size={26} animate />
          <span className="hidden flex-col leading-none xs:flex sm:flex">
            {APP_NAME}
            <span className="brand-sub mt-1 hidden text-[9.5px] font-normal uppercase tracking-[0.14em] text-muted sm:block">
              {APP_BYLINE}
            </span>
          </span>
        </Link>
        <nav ref={navRef} className="relative hidden min-w-0 flex-1 items-center gap-1 text-sm sm:flex">
          <div ref={wrapRef} className="relative flex min-w-0 gap-1">
            {ind.ready && (
              <span
                aria-hidden
                className="nav-pill bottom-0 top-0"
                style={{ transform: `translateX(${ind.left}px)`, width: ind.width }}
              />
            )}
            {shown.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                data-href={l.href}
                aria-current={l.href === activeHref ? "page" : undefined}
                className={`relative z-10 flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 sm:px-3 transition-colors ${
                  l.href === activeHref ? "text-ink" : "text-ink2 hover:text-ink"
                }`}
              >
                <l.Icon size={15} strokeWidth={1.8} className={`hidden lg:block ${l.href === activeHref ? "text-accent" : ""}`} aria-hidden />
                {l.label}
                {l.href === "/upload" && waiting > 0 && (
                <span
                  className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent/15 px-1.5 text-[11px] font-semibold leading-none text-accent tabular"
                  aria-label={`${waiting} waiting from email`}
                >
                  {waiting}
                </span>
              )}
              </Link>
            ))}
          </div>
          {extra.length > 0 && (
            <div ref={moreRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMoreOpen(!moreOpen)}
                aria-expanded={moreOpen}
                aria-controls="nav-more"
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 sm:px-3 transition-colors ${
                  activeInMore || moreOpen ? "bg-surface2 text-ink" : "text-ink2 hover:text-ink"
                }`}
              >
                {fit === 0 ? "Menu" : "More"}
                {extra.some((l) => l.href === "/upload") && waiting > 0 && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
                <ChevronDown size={14} strokeWidth={1.9} className={`transition-transform ${moreOpen ? "rotate-180" : ""}`} aria-hidden />
              </button>
              <div id="nav-more" className={`nav-dropdown ${moreOpen ? "is-open" : ""}`} hidden={!moreOpen}>
                {extra.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setMoreOpen(false)}
                    aria-current={l.href === activeHref ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                      l.href === activeHref ? "bg-surface2 text-ink" : "text-ink2 hover:bg-surface2/60 hover:text-ink"
                    }`}
                  >
                    <l.Icon size={16} strokeWidth={1.8} className={l.href === activeHref ? "text-accent" : "text-muted"} aria-hidden />
                    {l.label}
                    {l.href === "/upload" && waiting > 0 && (
                      <span
                        className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-accent/15 px-1.5 text-[11px] font-semibold leading-none text-accent tabular"
                        aria-label={`${waiting} waiting from email`}
                      >
                        {waiting}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
          <div ref={measureRef} aria-hidden className="nav-ruler">
            {TOP.map((l) => (
              <span key={l.href} className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 sm:px-3">
                <l.Icon size={15} className="hidden lg:block" />
                {l.label}
                {l.href === "/upload" && waiting > 0 && (
                <span
                  className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent/15 px-1.5 text-[11px] font-semibold leading-none text-accent tabular"
                  
                >
                  {waiting}
                </span>
              )}
              </span>
            ))}
            <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 sm:px-3">
              Menu
              <span className="h-1.5 w-1.5" />
              <ChevronDown size={14} />
            </span>
          </div>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <SessionTimer />
          <SoundToggle />
          <ThemeToggle />
          <AboutDialog />
          <button
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="nav-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className="rounded-lg border border-line p-1.5 text-ink2 transition-colors hover:border-muted hover:text-ink sm:hidden"
          >
            {open ? <X size={15} strokeWidth={1.9} aria-hidden /> : <Menu size={15} strokeWidth={1.9} aria-hidden />}
          </button>
        </div>
      </div>

      <div id="nav-menu" className={`nav-sheet sm:hidden ${open ? "is-open" : ""}`}>
        <nav className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-3 pb-3">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              aria-current={l.href === activeHref ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                l.href === activeHref ? "bg-surface2 text-ink" : "text-ink2 hover:bg-surface2/60 hover:text-ink"
              }`}
            >
              <l.Icon size={16} strokeWidth={1.8} className={l.href === activeHref ? "text-accent" : "text-muted"} aria-hidden />
              {l.label}
              {l.href === "/upload" && waiting > 0 && (
                <span
                  className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-accent/15 px-1.5 text-[11px] font-semibold leading-none text-accent tabular"
                  aria-label={`${waiting} waiting from email`}
                >
                  {waiting}
                </span>
              )}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
