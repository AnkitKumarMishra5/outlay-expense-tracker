import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt =
  "Outlay by Ankit Kumar Mishra. All your credit cards in one place: what you owe, when it is due, where your money went and the best card to use";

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
            All your credit cards, in one place
          </div>
          <div style={{ fontSize: 29, color: "#b6c4d6", maxWidth: 940 }}>
            Opens the statement your bank emails you, checks the bank&apos;s maths, and shows what you owe, when it is
            due and where your money went.
          </div>
        </div>
        <div style={{ display: "flex", gap: 12, fontSize: 20, color: "#9fb0c6" }}>
          {["Bills and due dates", "Where your money went", "Best card for each buy", "Straight from your email"].map((f) => (
            <div
              key={f}
              style={{ display: "flex", alignItems: "center", flexShrink: 0, border: "1px solid #24344a", borderRadius: 999, padding: "10px 18px" }}
            >
              {f}
            </div>
          ))}
        </div>
      </div>
    ),
    size
  );
}
