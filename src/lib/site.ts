const fromEnv =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");

export const siteUrl = (fromEnv || "http://localhost:3020").replace(/\/$/, "");

/** Pages anyone can read and search engines may list. Sign-in pages are reachable but not listed. */
export const PUBLIC_ROUTES = ["/", "/privacy", "/terms"] as const;

/**
 * The developer's portfolio is the main home of his identity online. Outlay points
 * its author and the app itself at the same ids the portfolio publishes, so search
 * engines read both sites as one person and one project.
 */
export const PORTFOLIO_URL = "https://ankitkumarmishra.is-a.dev";
export const PERSON_ID = `${PORTFOLIO_URL}/#person`;
export const APP_ID = `${PORTFOLIO_URL}/#project-outlay`;
