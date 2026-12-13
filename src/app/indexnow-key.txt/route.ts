export const dynamic = "force-static";

/** Proves to IndexNow (Bing, Yandex and others) that this site owns the key it pings with. */
export function GET() {
  const key = process.env.INDEXNOW_KEY;
  if (!key) return new Response("Not configured", { status: 404 });
  return new Response(key, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}
