import { colorSwatchStyle } from "@/lib/color-swatches";
import type { DogFrameColor } from "@/lib/dog-frame";

export default function FinishChoice({title, name, colors, value, change}: {
  title: string; name: string; colors: DogFrameColor[]; value?: DogFrameColor; change: (choice: DogFrameColor) => void;
}) {
  return <fieldset className="space-y-3">
    <legend className="font-bold">{title} — {value?.name ?? "Indisponible"}</legend>
    <input type="hidden" name={name} value={value?.id ?? ""}/>
    <div className="flex flex-wrap gap-2.5">{colors.map(color => <button key={color.id}
      type="button" disabled={!color.available} aria-pressed={value?.id===color.id}
      title={color.name} aria-label={`${title} · ${color.name}${color.available ? "" : " — Rupture de stock"}`}
      onClick={()=>change(color)} style={colorSwatchStyle(color)}
      className={`relative h-8 w-8 rounded-full border-2 border-sand transition-all aria-pressed:scale-110 aria-pressed:border-terra disabled:opacity-60 ${color.available ? "" : "color-swatch-unavailable"}`}/>)}</div>
    {colors.some(c=>!c.available) && <p className="text-xs text-ink-soft">Coloris barrés : rupture de stock.</p>}
  </fieldset>;
}
