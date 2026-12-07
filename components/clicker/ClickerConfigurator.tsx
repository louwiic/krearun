"use client";

import { colorSwatchStyle } from "@/lib/color-swatches";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ClickerConfiguration, ClickerModel, InventoryColor } from "@/lib/types";
import { publicColorName } from "@/lib/colors";
import { formatPrice } from "@/lib/format";
import { CLICKER_LONG_PRICE_CENTS, CLICKER_MAX_CAPS, CLICKER_MODELS, CLICKER_PRICE_CENTS, CLICKER_PRODUCT_ID, CLICKER_STANDARD_CAPS, GAME_SWITCH_BASE, GAME_SWITCH_CAPS, clickerCapCount, clickerPriceCents, clickerShapeSymbol } from "@/lib/clicker";
import { CLICKER_ELEMENTS, clickerCharacters, clickerElement, printableClickerText, type ClickerElement } from "@/lib/clicker-elements";
import { useCart } from "@/components/cart/CartContext";

const OrbitPreview = dynamic(() => import("./ClickerOrbitPreview"), {
  ssr: false,
  loading: () => <div className="flex h-[min(34svh,9rem)] items-center justify-center text-xs sm:h-[min(26svh,11rem)]">Chargement de l’aperçu 3D…</div>,
});

const FALLBACK_COLORS: InventoryColor[] = [
  { id: "blue", name: "Bleu", hex: "#2f62c9", stockGrams: 0, active: true, note: "", sortOrder: 1, createdAt: "", updatedAt: "" },
  { id: "pink", name: "Rose", hex: "#e86a91", stockGrams: 0, active: true, note: "", sortOrder: 2, createdAt: "", updatedAt: "" },
  { id: "purple", name: "Violet", hex: "#7967b5", stockGrams: 0, active: true, note: "", sortOrder: 3, createdAt: "", updatedAt: "" },
  { id: "mint", name: "Menthe", hex: "#8bd6b2", stockGrams: 0, active: true, note: "", sortOrder: 4, createdAt: "", updatedAt: "" },
  { id: "black", name: "Noir", hex: "#252525", stockGrams: 0, active: true, note: "", sortOrder: 5, createdAt: "", updatedAt: "" },
  { id: "yellow", name: "Jaune", hex: "#f3c83f", stockGrams: 0, active: true, note: "", sortOrder: 6, createdAt: "", updatedAt: "" },
  { id: "white", name: "Blanc", hex: "#f7f4ed", stockGrams: 0, active: true, note: "", sortOrder: 7, createdAt: "", updatedAt: "" },
  { id: "orange", name: "Orange", hex: "#ed7325", stockGrams: 0, active: true, note: "", sortOrder: 8, createdAt: "", updatedAt: "" },
];

function ColorPicker({ label, colors, value, onChange }: { label: string; colors: InventoryColor[]; value: InventoryColor; onChange: (color: InventoryColor) => void }) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-bold uppercase tracking-[0.08em] text-ink-soft">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {colors.map((color) => (
          <button key={color.id} type="button" title={publicColorName(color.name)} onClick={() => onChange(color)} aria-label={`${label} : ${publicColorName(color.name)}`} aria-pressed={value.id === color.id} style={colorSwatchStyle(color)} className={`h-11 w-11 shrink-0 rounded-full border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${value.id === color.id ? "border-ink ring-2 ring-ink ring-offset-2" : "border-black/15 hover:-translate-y-0.5 hover:border-ink"}`}>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function ClickerPreview({ text, symbol, baseColor, capColor, letterColor, leftColor, rightColor, modelStyle }: { text: string; symbol: string; baseColor: string; capColor: string; letterColor: string; leftColor?: string; rightColor?: string; modelStyle: ClickerModel }) {
  const tiles = symbol ? [...clickerCharacters(text), symbol] : clickerCharacters(text);
  const perRow = tiles.length > 8 ? 6 : Math.max(1, tiles.length);
  const rows = Array.from({ length: Math.ceil(tiles.length / perRow) }, (_, index) => tiles.slice(index * perRow, (index + 1) * perRow));
  const tileSize = 62;
  const gap = 7;
  const endSize = leftColor && rightColor ? 27 : 0;
  const width = Math.max(190, perRow * tileSize + (perRow - 1) * gap + 34 + endSize * 2);
  const height = rows.length * (tileSize + gap) + 34;
  const shapeSymbol = clickerShapeSymbol(modelStyle);
  const shape = shapeSymbol ? clickerElement(shapeSymbol) : undefined;
  const [minX, minY, maxX, maxY] = shape?.boundsMm ?? [0, 0, 1, 1];
  const outline = shape?.contours.map(ring => `M${ring.map(point => point.join(",")).join("L")}Z`).join(" ");
  const scale = 58 / Math.max(maxX - minX, maxY - minY);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto block max-h-42 w-full" role="img" aria-label={`Aperçu du clicker ${text} ${symbol}`}>
      <defs>
        <filter id="clicker-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="4" stdDeviation="2.5" floodOpacity="0.2" /></filter>
        <linearGradient id="clicker-gold" x1="0" x2="1"><stop stopColor="#9a4b12" /><stop offset="0.45" stopColor="#ffd66b" /><stop offset="1" stopColor="#bd6414" /></linearGradient>
      </defs>
      <rect width={width} height={height} rx="24" fill="#fff3f5" />
      {rows.map((row, rowIndex) => {
        const y = 17 + rowIndex * (tileSize + gap);
        return (
          <g key={`row-${rowIndex}`} filter="url(#clicker-shadow)">
            {leftColor && rightColor ? <>
              <rect x={17 + endSize - 3} y={y + 3} width={row.length * (tileSize + gap) - gap + 6} height={tileSize - 6} rx="10" fill={baseColor} />
              <rect x={17} y={y + 3} width={endSize + 4} height={tileSize - 6} rx="10" fill={leftColor} />
              <rect x={17 + endSize + row.length * (tileSize + gap) - gap - 4} y={y + 3} width={endSize + 4} height={tileSize - 6} rx="10" fill={rightColor} />
            </> : <path d={`M 7 ${y + tileSize / 2} C -8 ${y - 5}, -8 ${y + tileSize + 5}, 7 ${y + tileSize / 2}`} fill="none" stroke="url(#clicker-gold)" strokeWidth="4" strokeLinecap="round" />}
            {row.map((tile, index) => {
              const x = 17 + endSize + index * (tileSize + gap);
              return (
                <g key={`${tile}-${index}`} transform={`translate(${x} ${y})`}>
                  {outline ? <g transform={`translate(31 31) scale(${scale} ${-scale})`}>
                    <path d={outline} transform={`translate(${-(minX + maxX) / 2} ${-(minY + maxY) / 2})`} fill={baseColor} />
                    <path d={outline} transform={`scale(.88) translate(${-(minX + maxX) / 2} ${-(minY + maxY) / 2})`} fill={capColor} />
                  </g> : <>
                    <rect width={tileSize} height={tileSize} rx="16" fill={baseColor} stroke="#fff" strokeWidth="4" />
                    <rect x="5" y="5" width={tileSize - 10} height={tileSize - 10} rx="12" fill={capColor} stroke="#17120f" strokeOpacity=".18" strokeWidth="2" />
                  </>}
                  {(()=>{const item=clickerElement(tile);if(!item || item.id==="blank")return item?null:<text x={31} y={43} textAnchor="middle" fill={letterColor}>{tile}</text>;const [minX,minY,maxX,maxY]=item.boundsMm;const scale=36/Math.max(maxX-minX,maxY-minY);return <g transform={`translate(31 31) scale(${scale} ${-scale}) translate(${-(minX+maxX)/2} ${-(minY+maxY)/2})`}><path d={item.contours.map(r=>`M${r.map(p=>p.join(",")).join("L")}Z`).join(" ")} fill={letterColor} fillRule="nonzero"/></g>;})()}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

const STAGES = ["Texte", "Caps", "Base", "Lettres"] as const;
type Stage = "intro" | "choice" | "model" | "shapes" | 1 | 2 | 3 | 4;

const CLICKER_SHAPES = [
  { label: "Cœur Matcha Girlie", image: "/images/clicker-forme-coeur-matcha.webp", backgroundColor: "#e6edca", alt: "Deux cœurs Matcha Girlie, en rose et vert matcha" },
  { label: "Tablette de chocolat", image: "/images/clicker-forme-chocolat.webp", backgroundColor: "#f3ddc2", alt: "Quatre tablettes de chocolat, de un à quatre carrés", priceLabel: "3 € le carré" },
  { label: "Glace à l’italienne", image: "/images/clicker-forme-glace-italienne.webp", backgroundColor: "#f6e1ea", alt: "Deux glaces à l’italienne rose et blanche dans des pots beige et caramel" },
  { label: "Fleur d’hibiscus", image: "/images/clicker-forme-hibiscus.webp", backgroundColor: "#fbefca", alt: "Clicker hibiscus aux pétales mauves avec sa chaînette et sa base blanche" },
  { label: "Petit bao", image: "/images/clicker-forme-bao.webp", backgroundColor: "#f7ebbf", alt: "Trois clickers en forme de bao vert menthe, jaune et rose dans des paniers bruns" },
];

const actionClass = "rounded-2xl border-2 border-ink bg-[#ffce55] px-5 py-3.5 text-center text-base font-bold text-ink shadow-[4px_4px_0_#171717] transition-colors hover:bg-[#ffda79] focus-visible:outline-2 focus-visible:outline-offset-4 disabled:cursor-not-allowed disabled:opacity-50";
const fieldClass = "w-full rounded-xl border-2 border-sand bg-white px-3 py-2.5 text-ink outline-none focus:border-terra";
const SYMBOL_GROUPS = ["Symboles", "Ponctuation", "Vierge"] as const;

function SymbolArtwork({ symbol }: { symbol: ClickerElement }) {
  const [minX, minY, maxX, maxY] = symbol.boundsMm;
  const scale = 23 / Math.max(maxX - minX, maxY - minY);
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" fill="currentColor" aria-hidden="true">
      {symbol.id === "blank" ? <rect x="5" y="5" width="22" height="22" rx="4" fill="none" stroke="currentColor" strokeWidth="2" /> : (
        <path
          d={symbol.contours.map(ring => `M${ring.map(point => point.join(",")).join("L")}Z`).join(" ")}
          transform={`translate(16 16) scale(${scale} ${-scale}) translate(${-(minX + maxX) / 2} ${-(minY + maxY) / 2})`}
        />
      )}
    </svg>
  );
}

function SymbolPicker({ value, onChange, atCapacity }: { value: string; onChange: (value: string) => void; atCapacity: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const symbol = clickerElement(value);
  function choose(next: string) {
    onChange(next);
    dialog.current?.close();
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border-2 border-ink bg-[#ffedf5] px-3 py-2 text-left text-sm font-bold hover:bg-[#ffdeed]">
        <span className="flex items-center gap-2">{symbol && <SymbolArtwork symbol={symbol} />}{symbol ? `Symbole choisi · ${symbol.label}` : "Choisis un symbole"}</span><span aria-hidden="true">{symbol ? "↗" : "+"}</span>
      </button>
      <dialog ref={dialog} aria-labelledby="clicker-symbol-title" className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-3xl border-2 border-ink bg-[#fff9f0] p-4 text-ink shadow-lifted backdrop:bg-ink/60 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h3 id="clicker-symbol-title" className="font-display text-2xl">Choisis ton symbole</h3>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Fermer les symboles" className="grid size-10 shrink-0 place-items-center rounded-full border border-ink bg-white text-xl">×</button>
        </div>
        {atCapacity && <p className="mt-2 text-sm text-ink-soft">Retire un caractère pour faire de la place à un symbole.</p>}
        <button type="button" onClick={() => choose("")} aria-pressed={!value} className="mt-4 rounded-full border border-ink bg-white px-4 py-2 text-sm font-bold aria-pressed:bg-[#ffce55]">Aucun symbole</button>
        {SYMBOL_GROUPS.map(group => (
          <fieldset key={group} className="mt-5">
            <legend className="mb-2 text-sm font-bold">{group}</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {CLICKER_ELEMENTS.filter(element => element.group === group).map(element => (
                <button key={element.id} type="button" disabled={atCapacity && !value} onClick={() => choose(element.value)} aria-pressed={value === element.value} className="flex min-h-18 flex-col items-center justify-center gap-1 rounded-xl border border-sand bg-white p-2 text-center text-xs font-bold text-[#6042a2] enabled:hover:border-ink disabled:opacity-45 aria-pressed:border-ink aria-pressed:bg-[#ffce55]">
                  <SymbolArtwork symbol={element} />
                  <span>{element.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </dialog>
    </>
  );
}

export default function ClickerConfigurator({ colors: inventoryColors }: { colors: InventoryColor[] }) {
  const { addItem } = useCart();
  const colors = inventoryColors.length > 0 ? inventoryColors : FALLBACK_COLORS;
  const [stage, setStage] = useState<Stage>("intro");
  const [leaving, setLeaving] = useState(false);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const transitionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [model, setModel] = useState<ClickerModel>("classic");
  const [text, setText] = useState("");
  const [symbol, setSymbol] = useState("");
  const [symbolNote, setSymbolNote] = useState("");
  const [baseColor, setBaseColor] = useState(colors[0]);
  const [capColor, setCapColor] = useState(colors[1] ?? colors[0]);
  const [letterColor, setLetterColor] = useState(colors[2] ?? colors[0]);
  const [leftColor, setLeftColor] = useState(() => colors.find(color => /^bleu/i.test(color.name)) ?? colors[0]);
  const [rightColor, setRightColor] = useState(() => colors.find(color => /^rouge/i.test(color.name)) ?? colors[1] ?? colors[0]);
  const [textError, setTextError] = useState(false);

  useEffect(() => () => {
    if (transitionTimeout.current !== null) clearTimeout(transitionTimeout.current);
  }, []);

  useEffect(() => {
    if (stage === "intro") return;
    screen.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [stage]);

  function goTo(next: Stage, back = false) {
    if (transitionTimeout.current !== null) return;
    setDirection(back ? "back" : "forward");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStage(next);
      return;
    }
    setLeaving(true);
    transitionTimeout.current = setTimeout(() => {
      transitionTimeout.current = null;
      setStage(next);
      setLeaving(false);
    }, 140);
  }

  const step = typeof stage === "number" ? stage : null;
  const enteredText = text.trim();
  const characterCount = clickerCapCount(enteredText, symbol);
  const price = clickerPriceCents(characterCount);
  const remainingSlots = CLICKER_MAX_CAPS - (symbol ? 1 : 0);
  const gameSwitch = model === "game-switch";
  const selectedBase = gameSwitch ? GAME_SWITCH_BASE : baseColor;
  const selectedCaps = gameSwitch ? GAME_SWITCH_CAPS : capColor;
  const previewProps = {
    text: enteredText || (symbol ? "" : "KREA"),
    symbol,
    baseColor: selectedBase.hex,
    capColor: selectedCaps.hex,
    letterColor: letterColor.hex,
    modelStyle: model,
    ...(gameSwitch ? { leftColor: leftColor.hex, rightColor: rightColor.hex } : {}),
  };
  const colorSteps = {
    2: gameSwitch ? { title: "Couleur du côté gauche", description: "Choisis la couleur de la première extrémité.", value: leftColor, setValue: setLeftColor }
      : { title: "Couleur des caps", description: "Choisis la couleur des touches.", value: capColor, setValue: setCapColor },
    3: gameSwitch ? { title: "Couleur du côté droit", description: "Choisis la couleur de la seconde extrémité.", value: rightColor, setValue: setRightColor }
      : { title: "Couleur de la base", description: "Choisis la couleur du corps de ton clicker.", value: baseColor, setValue: setBaseColor },
    4: { title: "Couleur des lettres et du symbole", description: "Choisis la couleur des motifs en relief sur les touches.", value: letterColor, setValue: setLetterColor },
  };
  const colorStep = step && step > 1 ? colorSteps[step as 2 | 3 | 4] : null;
  const transitionClass = leaving
    ? `motion-safe:transition-[opacity,transform] motion-safe:duration-150 opacity-0 ${direction === "back" ? "translate-x-3" : "-translate-x-3"}`
    : `clicker-stage-enter ${direction === "back" ? "clicker-stage-back" : ""}`;

  function addClicker() {
    if (!enteredText) return;
    const note = symbol ? symbolNote.trim() : "";
    const clickerConfiguration: ClickerConfiguration = {
      model,
      text: enteredText,
      characterCount,
      symbol: symbol || undefined,
      symbolNote: note || undefined,
      baseColor: publicColorName(selectedBase.name),
      capColor: publicColorName(selectedCaps.name),
      letterColor: publicColorName(letterColor.name),
      ...(gameSwitch ? { leftColor: publicColorName(leftColor.name), rightColor: publicColorName(rightColor.name) } : {}),
    };
    const configurationKey = `${model}-${characterCount}-${enteredText}-${symbol}-${note}-${gameSwitch ? `${leftColor.id}-${rightColor.id}` : `${baseColor.id}-${capColor.id}`}-${letterColor.id}`;
    addItem({
      productId: CLICKER_PRODUCT_ID, slug: "clicker-studio", name: "Clicker Studio personnalisé",
      priceCents: price, color: clickerConfiguration.baseColor, customName: enteredText,
      variantId: `clicker-${configurationKey}`,
      variantName: `${CLICKER_MODELS[model].label} · ${characterCount} touche(s) · ${gameSwitch ? `Côté gauche ${clickerConfiguration.leftColor} · Côté droit ${clickerConfiguration.rightColor}` : `Caps ${clickerConfiguration.capColor}`} · Lettres ${clickerConfiguration.letterColor}`,
      image: CLICKER_MODELS[model].image, stock: 999, weightGrams: 30, preorder: true, clickerConfiguration,
    });
  }

  return (
    <div ref={screen} className="mx-auto max-w-5xl scroll-mt-24 px-4 py-7 text-ink sm:px-6 lg:scroll-mt-32">
      {stage === "intro" && (
        <section className={`${transitionClass} grid items-center gap-5 rounded-3xl border-2 border-ink bg-[#fff4d8] p-5 shadow-hard-terra sm:p-8 lg:grid-cols-[minmax(0,1fr)_340px]`}>
          <div>
            <h1 className="font-display text-4xl leading-none tracking-tight sm:text-6xl">Crée ton <span className="text-[#7145ae]">clicker</span></h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-soft sm:text-base">Un prénom, un symbole et tes couleurs. Compose ton clicker étape par étape et vois-le prendre forme en 3D.</p>
            <button type="button" onClick={() => goTo("choice")} disabled={leaving} className={`${actionClass} mt-5 w-full sm:w-auto`}>C’est parti <span aria-hidden="true">→</span></button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- Photo WebP déjà optimisée pour la boutique. */}
          <img src="/images/clicker-lyam-etoile.webp" alt="Clicker personnalisé Lyam avec porte-clés étoile" width={1000} height={1000} className="aspect-square w-full rounded-2xl border-2 border-ink object-cover" />
        </section>
      )}

      {stage === "choice" && (
        <section className={`${transitionClass} rounded-3xl border-2 border-ink bg-[#fff4d8] p-5 shadow-hard-terra sm:p-8`}>
          <h1 ref={heading} tabIndex={-1} className="font-display text-3xl tracking-tight outline-none sm:text-5xl">Qu’est-ce que tu veux créer ?</h1>
          <div className="mt-5 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button type="button" disabled={leaving} onClick={() => goTo("model")} className="group grid min-h-24 w-full grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] items-center gap-2 rounded-2xl border-2 border-ink bg-[#ffce55] p-4 text-left shadow-[3px_3px_0_#171717] hover:bg-[#ffda79] focus-visible:outline-2 focus-visible:outline-offset-4 sm:grid-cols-1">
              <span className="flex flex-col items-start gap-1">
                <strong className="font-display text-2xl">Un texte <span aria-hidden="true">→</span></strong>
                <span className="text-sm">Ton prénom ou ton mot</span>
              </span>
              <Image src="/images/clicker-choix-texte.webp" width={900} height={600} sizes="(max-width: 639px) 42vw, 260px" alt="" className="h-28 w-full object-contain motion-safe:transition-transform motion-safe:group-hover:-rotate-2 sm:h-40" />
            </button>
            <button type="button" disabled={leaving} onClick={() => goTo("shapes")} className="group grid min-h-24 w-full grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] items-center gap-2 rounded-2xl border-2 border-ink bg-[#e6edca] p-4 text-left shadow-[3px_3px_0_#171717] hover:bg-[#eff5d8] focus-visible:outline-2 focus-visible:outline-offset-4 sm:grid-cols-1">
              <span className="flex flex-col items-start gap-1">
                <strong className="font-display text-2xl">Une forme <span aria-hidden="true">→</span></strong>
                <span className="text-sm">Découvre les modèles</span>
              </span>
              <Image src={CLICKER_SHAPES[0].image} width={900} height={600} sizes="(max-width: 639px) 42vw, 260px" alt="" className="h-28 w-full rounded-xl object-contain motion-safe:transition-transform motion-safe:group-hover:-rotate-2 sm:h-40" />
            </button>
            <Link href="/clicker-studio/click" className="grid min-h-24 grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] items-center gap-2 rounded-2xl border-2 border-ink bg-[#e7d8f6] p-4 shadow-[3px_3px_0_#171717] hover:bg-[#f1e5fc] sm:grid-cols-1">
              <span className="flex flex-col gap-1"><strong className="font-display text-2xl">Click →</strong><span className="text-sm">Parcourir les collections</span></span>
              <Image unoptimized src="/images/click-catalog/love-emoji-clicker-fidget-pack/1.webp" width={640} height={480} alt="" className="h-28 w-full rounded-xl object-contain sm:h-40" />
            </Link>
            <button type="button" disabled className="flex min-h-24 flex-col items-start justify-center gap-1 rounded-2xl border border-sand bg-white/70 p-4 text-left text-ink-soft">
              <strong className="font-display text-2xl">Un objet</strong><span className="text-sm">Bientôt disponible</span>
            </button>
          </div>
          <button type="button" disabled={leaving} onClick={() => goTo("intro", true)} className="mt-5 inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4">← Retour</button>
        </section>
      )}

      {stage === "shapes" && (
        <section className={`${transitionClass} rounded-3xl border-2 border-ink bg-[#fff4d8] p-5 shadow-hard-terra sm:p-8`}>
          <h1 ref={heading} tabIndex={-1} className="font-display text-3xl tracking-tight outline-none sm:text-5xl">Les formes du Clicker Studio</h1>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {CLICKER_SHAPES.map(({ label, image, backgroundColor, alt, priceLabel }) => (
              <li key={image} className="rounded-2xl border-2 border-ink bg-white p-3 shadow-[3px_3px_0_#171717]">
                <Image src={image} alt={alt} width={900} height={600} sizes="(max-width: 639px) 85vw, 440px" style={{ backgroundColor }} className="aspect-[3/2] w-full rounded-xl object-contain" />
                <div className="px-2 pt-3 pb-2">
                  <h2 className="font-display text-2xl">{label}</h2>
                  {priceLabel && <p className="mt-1 text-sm font-bold">{priceLabel}</p>}
                </div>
              </li>
            ))}
          </ul>
          <button type="button" disabled={leaving} onClick={() => goTo("choice", true)} className="mt-5 inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4">← Retour</button>
        </section>
      )}

      {stage === "model" && (
        <section className={`${transitionClass} rounded-3xl border-2 border-ink bg-[#fff4d8] p-5 shadow-hard-terra sm:p-8`}>
          <h1 ref={heading} tabIndex={-1} className="font-display text-3xl tracking-tight outline-none sm:text-5xl">Choisis ton modèle</h1>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(CLICKER_MODELS) as ClickerModel[]).map(option => {
              const modelInfo = CLICKER_MODELS[option];
              const { label, image, width, height, description } = modelInfo;
              const backgroundColor = "backgroundColor" in modelInfo ? modelInfo.backgroundColor : undefined;
              return <button key={option} type="button" disabled={leaving} onClick={() => { setModel(option); goTo(1); }} className="flex min-w-0 flex-col gap-3 rounded-2xl border-2 border-ink bg-white p-3 text-left shadow-[3px_3px_0_#171717] hover:bg-[#ffedf5] focus-visible:outline-2 focus-visible:outline-offset-4">
                <Image src={image} alt="" width={width} height={height} sizes="(max-width: 639px) 85vw, (max-width: 1023px) 45vw, 290px" style={{ backgroundColor }} className="h-36 w-full rounded-xl bg-[#f7f2eb] object-contain sm:h-44" />
                <span className="px-2 pb-2"><strong className="block font-display text-2xl">{label} <span aria-hidden="true">→</span></strong><span className="mt-1 block text-sm text-ink-soft">{description}</span></span>
              </button>;
            })}
          </div>
          <button type="button" disabled={leaving} onClick={() => goTo("choice", true)} className="mt-5 inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4">← Retour</button>
        </section>
      )}

      {step && (
        <>
          <div className="sticky top-[92px] z-20 rounded-3xl border-2 border-ink bg-[#fff3f5] p-2 shadow-soft sm:p-3 lg:top-[120px]">
            <p className="flex items-center justify-between gap-2 px-2 pt-1 text-xs font-bold text-ink-soft">
              <span>{CLICKER_MODELS[model].label} <span className="font-normal">· Aperçu 3D · {characterCount ? `${characterCount} touche${characterCount > 1 ? "s" : ""}` : "exemple"}</span></span>
              <span className="shrink-0 rounded-full bg-white px-2 py-1 text-ink" aria-live="polite">{formatPrice(price)}</span>
            </p>
            <OrbitPreview {...previewProps} viewportClassName="h-[min(34svh,9rem)] sm:h-[min(26svh,11rem)]" />
          </div>
          <section aria-label="Configuration du clicker" className="mt-4 rounded-3xl border-2 border-ink bg-white p-4 shadow-soft sm:p-7">
            <ol aria-label="Étapes de personnalisation" className="mb-5 grid grid-cols-4 gap-1.5 sm:gap-2">
              {(gameSwitch ? ["Texte", "Côté gauche", "Côté droit", "Lettres"] : STAGES).map((label, index) => (
                <li key={label} aria-current={index + 1 === step ? "step" : undefined} className={`min-w-0 rounded-lg px-1 py-2 text-center text-xs font-bold sm:px-2 ${index + 1 === step ? "bg-[#ffce55]" : index + 1 < step ? "bg-[#eae0fa]" : "bg-linen text-ink-soft"}`}>{index + 1}. {label}</li>
              ))}
            </ol>
            <div key={step} className={`${transitionClass} [&_:is(button,input,textarea)]:scroll-mt-[340px]`} inert={leaving}>
              <h1 ref={heading} tabIndex={-1} className="font-display text-2xl tracking-tight outline-none sm:text-3xl">{colorStep?.title ?? "Écris ton texte"}</h1>
              {step === 1 && (
                <div className="mt-4 space-y-4">
                  <div>
                    <label htmlFor="clicker-text" className="sr-only">Écris ton texte</label>
                    <input id="clicker-text" value={text} onChange={(event) => {
                      setText(clickerCharacters(printableClickerText(event.target.value)).slice(0, remainingSlots).join("").trimStart());
                      setTextError(false);
                    }} placeholder="Ex. KREA" aria-invalid={textError} aria-describedby="clicker-text-help" className={`${fieldClass} text-lg uppercase`} />
                    <p id="clicker-text-help" className="mt-1 text-xs text-ink-soft">{characterCount}/{CLICKER_MAX_CAPS} touches, symbole compris. {formatPrice(CLICKER_PRICE_CENTS)} jusqu’à {CLICKER_STANDARD_CAPS} touches, puis {formatPrice(CLICKER_LONG_PRICE_CENTS)}.</p>
                    {textError && <p role="alert" className="mt-2 text-sm font-semibold text-terra-deep">Écris un prénom ou un mot pour continuer.</p>}
                  </div>
                  <SymbolPicker value={symbol} onChange={setSymbol} atCapacity={clickerCapCount(text) >= CLICKER_MAX_CAPS} />
                  <div>
                    <label htmlFor="clicker-symbol-note" className="mb-1.5 block text-sm font-bold">Où placer le symbole ? <span className="font-normal text-ink-soft">(facultatif)</span></label>
                    <textarea id="clicker-symbol-note" value={symbolNote} onChange={event => setSymbolNote(event.target.value)} maxLength={240} placeholder="Ex. après la première lettre" disabled={!symbol} rows={2} className={`${fieldClass} resize-none text-sm disabled:opacity-50`} />
                    {symbol && <p className="mt-1 text-xs text-ink-soft">L’atelier suit ta note pour le placement final.</p>}
                  </div>
                </div>
              )}
              {colorStep && (
                <div className="mt-3 space-y-4">
                  <p className="text-sm text-ink-soft">{colorStep.description}</p>
                  <ColorPicker label={`Coloris · ${publicColorName(colorStep.value.name)}`} colors={colors} value={colorStep.value} onChange={colorStep.setValue} />
                </div>
              )}
              <div className="mt-6 flex items-center gap-4">
                <button type="button" onClick={() => goTo(step === 1 ? "model" : (step - 1) as Stage, true)} className="min-h-11 shrink-0 text-sm font-bold underline underline-offset-4">← Retour</button>
                {step < 4 ? (
                  <button type="button" onClick={() => {
                    if (step === 1 && !enteredText) {
                      setTextError(true);
                      document.getElementById("clicker-text")?.focus();
                      return;
                    }
                    goTo((step + 1) as Stage);
                  }} className={`${actionClass} clicker-next flex-1`}>Suivant <span aria-hidden="true">→</span></button>
                ) : <button type="button" onClick={addClicker} className={`${actionClass} flex-1`}>Ajouter au panier · {formatPrice(price)}</button>}
              </div>
            </div>
          </section>
          <details className="mt-3 rounded-xl border border-sand bg-cream px-3 py-2 text-sm">
            <summary className="cursor-pointer">Voir l’aperçu en 2D</summary>
            <div className="mt-2"><ClickerPreview {...previewProps} /></div>
          </details>
        </>
      )}
    </div>
  );
}
