import { MOTIFS } from "@/lib/cardMotifs";
import { textureCss, type Skin } from "@/lib/cardSkins";

/** Width over height of a card held the way its design is printed. */
const LANDSCAPE = 85.6 / 53.98;

/**
 * The printed face of a card's own look: its background, texture and motifs, filling the card behind the text. A
 * design printed upright is laid on its side so it fits the landscape card, as if the card were turned, unless the
 * card itself is drawn upright.
 */
export default function CardArt({ skin, upright = false }: { skin: Skin; upright?: boolean }) {
  const ratio = skin.vertical ? 1 / LANDSCAPE : LANDSCAPE;
  const texture = skin.texture ? textureCss(skin.texture, skin.textureColor ?? skin.text) : "";
  const face = (
    <>
      {texture && <span className="absolute inset-0" style={{ background: texture }} />}
      {skin.motifs?.map((m, i) => {
        const h = m.fill ? 100 : m.w * ratio;
        const box = {
          left: m.fill ? 0 : `${m.x - m.w / 2}%`,
          top: m.fill ? 0 : `${m.y - h / 2}%`,
          width: m.fill ? "100%" : `${m.w}%`,
          height: `${h}%`,
          opacity: m.o ?? 1,
          transform: `${m.r ? `rotate(${m.r}deg)` : ""}${m.flip ? " scaleX(-1)" : ""}` || undefined,
        };
        if (m.paint) {
          // A gradient or sheen cannot travel through currentColor, so the drawing becomes a mask over the paint.
          const mask = `url("data:image/svg+xml,${encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="${m.fill ? "none" : "xMidYMid meet"}" color="black">${MOTIFS[m.k] ?? ""}</svg>`,
          )}") center / 100% 100% no-repeat`;
          return <span key={i} className="absolute" style={{ ...box, background: m.paint, mask, WebkitMask: mask }} aria-hidden />;
        }
        return (
          <svg
            key={i}
            viewBox="0 0 100 100"
            preserveAspectRatio={m.fill ? "none" : "xMidYMid meet"}
            className="absolute overflow-visible"
            style={{ ...box, color: m.c }}
            aria-hidden
            dangerouslySetInnerHTML={{ __html: MOTIFS[m.k] ?? "" }}
          />
        );
      })}
    </>
  );
  if (!skin.vertical || upright) {
    return (
      <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" style={{ background: skin.bg }} aria-hidden>
        {face}
      </span>
    );
  }
  return (
    <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden>
      <span
        className="absolute overflow-hidden"
        style={{
          width: `${100 / LANDSCAPE}%`,
          height: `${100 * LANDSCAPE}%`,
          left: `${(100 - 100 / LANDSCAPE) / 2}%`,
          top: `${(100 - 100 * LANDSCAPE) / 2}%`,
          transform: "rotate(-90deg)",
          background: skin.bg,
        }}
      >
        {face}
      </span>
    </span>
  );
}
