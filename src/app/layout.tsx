import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ToastProvider from "@/components/Toasts";
import RouteProgress from "@/components/RouteProgress";
import ApiCache from "@/components/ApiCache";
import CelebrationHost from "@/components/Celebration";
import { APP_NAME, DEVELOPER } from "@/lib/developer";
import { siteUrl } from "@/lib/site";
import StructuredData from "@/components/StructuredData";
import ThemeIcon from "@/components/ThemeIcon";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

const description = `All your credit cards in one place. Outlay opens the statement your bank emails you, checks the bank's maths, and shows what you owe, when it is due and where your money went. Built by ${DEVELOPER.name}.`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${APP_NAME}: Credit card statement tracker for India | ${DEVELOPER.name}`,
    template: `%s · ${APP_NAME}`,
  },
  description,
  applicationName: APP_NAME,
  icons: {
    icon: [
      { url: "/brand/favicon-light-48.png", sizes: "48x48", type: "image/png", media: "(prefers-color-scheme: light)" },
      { url: "/brand/favicon-dark-48.png", sizes: "48x48", type: "image/png", media: "(prefers-color-scheme: dark)" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  authors: [{ name: DEVELOPER.name, url: DEVELOPER.site }],
  creator: DEVELOPER.name,
  publisher: DEVELOPER.name,
  keywords: [
    "Outlay",
    "expense tracker",
    "credit card expense tracker India",
    "credit card statement parser",
    "credit card statement analyser",
    "password protected statement PDF",
    "HDFC ICICI SBI Axis credit card statement",
    "statement validator",
    "spend analytics",
    "Ankit Kumar Mishra",
  ],
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: `${APP_NAME} by ${DEVELOPER.name}`,
    description,
    locale: "en_IN",
    url: siteUrl,
  },
  twitter: { card: "summary_large_image", title: `${APP_NAME} by ${DEVELOPER.name}`, description },
  alternates: { canonical: "/", types: { "text/plain": `${siteUrl}/llms.txt` } },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
  category: "finance",
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#080d15" },
  ],
};

const themeScript = `(function(){try{var m=localStorage.getItem("outlay-theme");if(m==="light"||m==="dark"){document.documentElement.setAttribute("data-theme",m);}}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="me" href={DEVELOPER.site} />
      </head>
      <body className={`${plexSans.variable} ${plexMono.variable} antialiased flex min-h-screen flex-col`}>
        <StructuredData />
        <ThemeIcon />
        <div className="aurora" aria-hidden />
        <ToastProvider>
          <ApiCache />
          <RouteProgress />
          <CelebrationHost />
          <Nav />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6">{children}</main>
          <Footer />
        </ToastProvider>
      </body>
    </html>
  );
}
