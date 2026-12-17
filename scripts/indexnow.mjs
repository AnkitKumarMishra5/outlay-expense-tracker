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
// Every page the live sitemap lists, so new public pages are included without editing this file.
const sitemap = await fetch(`${site}/sitemap.xml`).then((r) => (r.ok ? r.text() : ""));
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
const urlList = [...new Set([...(listed.length ? listed : ["/", "/privacy", "/terms"].map((p) => site + p)), `${site}/llms.txt`])];
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host, key, keyLocation: `${site}/indexnow-key.txt`, urlList }),
});
console.log(`IndexNow ${res.status} ${res.statusText} for ${urlList.length} URLs on ${host}`);
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);
