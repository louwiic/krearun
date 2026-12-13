"use client";

import { useEffect, useMemo, useState } from "react";

export default function Gallery({
  images,
  videoUrl = "",
  name,
  imageFit = "contain",
  videoFirst = false,
}: {
  images: string[];
  videoUrl?: string;
  videoFirst?: boolean;
  name: string;
  imageFit?: "cover" | "contain";
}) {
  const [active, setActive] = useState(0);
  const media = useMemo(
    () => [
      ...(videoUrl && videoFirst ? [{ type: "video" as const, src: videoUrl }] : []),
      ...(images.length > 0 ? images : ["/products/hero.svg"]).map((src) => ({
        type: "image" as const,
        src,
      })),
      ...(videoUrl && !videoFirst ? [{ type: "video" as const, src: videoUrl }] : []),
    ],
    [images, videoUrl, videoFirst]
  );
  const activeMedia = media[active] ?? media[0];

  useEffect(() => {
    const selectVariantImage = (event: Event) => {
      const image = (event as CustomEvent<{ image?: string }>).detail?.image;
      const index = image ? media.findIndex((item) => item.type === "image" && item.src === image) : -1;
      if (index >= 0) setActive(index);
    };
    window.addEventListener("krearun:select-product-image", selectVariantImage);
    return () => window.removeEventListener("krearun:select-product-image", selectVariantImage);
  }, [media]);

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="relative aspect-square max-h-[520px] w-full overflow-hidden rounded-2xl border-2 border-ink bg-cream shadow-soft">
        {activeMedia.type === "video" ? (
          <video
            src={activeMedia.src}
            className="absolute inset-0 h-full w-full object-contain object-center"
            autoPlay={videoFirst}
            loop={videoFirst}
            controls
            muted
            playsInline
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={activeMedia.src}
            alt={name}
            className={`absolute inset-0 h-full w-full object-center ${imageFit === "contain" ? "object-contain" : "object-cover"}`}
          />
        )}
      </div>
      {media.length > 1 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:gap-3 sm:px-0 sm:pb-0">
          {media.map((item, i) => (
            <button
              key={item.src}
              onClick={() => setActive(i)}
              aria-pressed={active === i}
              aria-label={item.type === "video" ? "Vidéo produit" : `Photo ${videoFirst && videoUrl ? i : i + 1}`}
              className={`relative shrink-0 overflow-hidden rounded-2xl border-2 transition-all ${
                active === i ? "border-terra" : "border-transparent opacity-70 hover:opacity-100"
              }`}
            >
              {item.type === "video" ? (
                <>
                  <video src={item.src} muted playsInline className="h-14 w-14 bg-cream object-contain object-center sm:h-16 sm:w-16" />
                  <span className="absolute inset-0 grid place-items-center bg-ink/25 text-xs font-bold text-cream">
                    ▶
                  </span>
                </>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={item.src} alt="" className="h-14 w-14 bg-cream object-contain object-center sm:h-16 sm:w-16" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
