import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt =
  "Outlay by Ankit Kumar Mishra. Every card you hold, reconciled every month. Expense tracker and validator for Indian credit card statements";

export default async function OpengraphImage() {
  const mark = `data:image/png;base64,${(await readFile(join(process.cwd(), "public/brand/mark-dark-144.png"))).toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #080d15 0%, #101a28 55%, #12356f 100%)",
          padding: 72,
          fontFamily: "sans-serif",
          color: "#eef3fa",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={mark} width={72} height={72} alt="" />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 42, fontWeight: 700, letterSpacing: -1 }}>Outlay</div>
            <div style={{ fontSize: 19, color: "#7f8fa5", letterSpacing: 2, textTransform: "uppercase" }}>
              by Ankit Kumar Mishra
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 60, fontWeight: 700, letterSpacing: -2, lineHeight: 1.1, maxWidth: 940 }}>
            Every card you hold, reconciled every month
          </div>
          <div style={{ fontSize: 29, color: "#b6c4d6", maxWidth: 940 }}>
            Opens the password-protected statement your bank emails you, checks the totals against the bank&apos;s own
            figures, and tracks spending and dues across every card.
          </div>
        </div>
        <div style={{ display: "flex", gap: 14, fontSize: 22, color: "#7f8fa5" }}>
          <div style={{ border: "1px solid #1e2b3d", borderRadius: 999, padding: "8px 20px" }}>12 checks per statement</div>
          <div style={{ border: "1px solid #1e2b3d", borderRadius: 999, padding: "8px 20px" }}>AES-256-GCM at rest</div>
          <div style={{ border: "1px solid #1e2b3d", borderRadius: 999, padding: "8px 20px" }}>Next.js · Postgres</div>
        </div>
      </div>
    ),
    size
  );
}
