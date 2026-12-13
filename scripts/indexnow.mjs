#!/usr/bin/env node
// Tells IndexNow search engines the public pages changed. Run after a deploy:
//   INDEXNOW_KEY=... NEXT_PUBLIC_SITE_URL=https://... npm run indexnow
const key = process.env.INDEXNOW_KEY;
const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://outlay-expense-tracker.vercel.app").replace(/\/$/, "");
if (!key) {
  console.error("INDEXNOW_KEY is not set. Generate 8 to 128 hex characters and set the same value on the deployment.");
  process.exit(1);
}
const host = new URL(site).host;
const urlList = ["/", "/privacy", "/terms", "/llms.txt"].map((p) => site + p);
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host, key, keyLocation: `${site}/indexnow-key.txt`, urlList }),
});
console.log(`IndexNow ${res.status} ${res.statusText} for ${urlList.length} URLs on ${host}`);
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);
