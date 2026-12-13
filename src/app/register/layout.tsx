import type { Metadata } from "next";

// Reachable by anyone, but kept out of search results: there is nothing to read here.
export const metadata: Metadata = {
  title: "Create an account",
  description: "Create an Outlay account with an invite code.",
  alternates: { canonical: "/register" },
  robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
