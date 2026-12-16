import { framePalettes } from "@/lib/dog-frame";

export type Finish = {material: string; color: string};
export default function FinishChoice({title, name, materials, value, change}: {
  title: string; name: string; materials: string[]; value: Finish; change: (choice: Finish) => void;
}) {
  return <section className="rounded-2xl border border-sand bg-linen/50 p-4">
    <h3 className="flex flex-wrap justify-between gap-2 font-bold">{title}<span className="text-sm font-normal">{value.material} · {value.color}</span></h3>
    <input type="hidden" name={name+"Material"} value={value.material}/><input type="hidden" name={name} value={value.color}/>
    <p className="mb-2 mt-4 text-sm font-bold">Matière</p><div className="flex flex-wrap gap-2">
      {materials.map(material => <button key={material} type="button" aria-pressed={material===value.material} onClick={() => change({material,color:Object.keys(framePalettes[material])[0]})} className="rounded-full border border-sand bg-white px-3 py-1.5 text-sm aria-pressed:border-ink aria-pressed:ring-1">{material}</button>)}
    </div>
    <p className="mb-2 mt-4 text-sm font-bold">Couleur</p><div className="flex flex-wrap gap-2">
      {Object.entries(framePalettes[value.material]).map(([color,hex]) => <button type="button" title={color} aria-label={title+" · "+color} aria-pressed={value.color===color} key={color} onClick={() => change({...value,color})} className="h-8 w-8 rounded-full border-2 border-white outline outline-1 outline-sand aria-pressed:outline-2 aria-pressed:outline-ink" style={{backgroundColor:hex,backgroundImage:value.material==="PLA Silk+" ? "linear-gradient(130deg, transparent 30%, #ffffffb0, transparent 70%)" : undefined}}/>)}
    </div>
  </section>;
}
