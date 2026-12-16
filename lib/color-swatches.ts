import type { CSSProperties } from "react";
import type { ProductColor } from "./types";

/** Keep material swatches distinct from product photography (`image`). */
export function colorSwatchStyle(color: Pick<ProductColor,"hex"|"swatchImage"> & {name?: string}): CSSProperties {
  const fallback: CSSProperties = { backgroundColor: color.hex };
  const name = (color.name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(?:cuivre[es]?|bronze|or|dore[es]?|argent(?:e[es]?)?|chrome|metal(?:li(?:que|se)[es]?)?|champagne|silk)\b/.test(name)) {
    return { ...fallback, backgroundImage: "linear-gradient(130deg, transparent 12%, rgb(255 255 255 / 28%) 32%, rgb(255 255 255 / 88%) 49%, rgb(255 255 255 / 30%) 66%, transparent 88%)" };
  }
  if (!color.swatchImage) return fallback;
  let url: string;
  try {
    if (/^\/api\/r2\/(site|products)\//.test(color.swatchImage)) url = new URL(color.swatchImage,"https://krearun.re").pathname;
    else { const parsed = new URL(color.swatchImage); if (parsed.protocol !== "https:") return fallback; url = parsed.href; }
  } catch { return fallback; }
  // Display an enlarged crop of the supplied material reference. The original
  // image stays intact, while product lettering/background stays outside the dot.
  return { ...fallback, backgroundImage: `url(${JSON.stringify(url)})`, backgroundSize: "260% auto", backgroundPosition: "50% 65%", backgroundRepeat: "no-repeat" };
}
