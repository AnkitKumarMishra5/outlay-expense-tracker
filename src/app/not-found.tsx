import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <div className="card rise mx-auto flex max-w-md flex-col items-center gap-3 p-10 text-center">
      <span className="mb-1 rounded-2xl shadow-lg shadow-accent/25">
        <Logo size={56} />
      </span>
      <h1 className="text-lg font-semibold">This page does not exist</h1>
      <p className="text-sm text-ink2">The link may be old or mistyped. Your statements are safe where you left them.</p>
      <Link href="/" className="mt-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90">
        Back to Outlay
      </Link>
    </div>
  );
}
