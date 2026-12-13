import type { Metadata } from "next";

// Reachable by anyone, but kept out of search results: there is nothing to read here.
export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Outlay.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
