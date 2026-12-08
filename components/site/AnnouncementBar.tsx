"use client";

import { useEffect, useRef } from "react";

export default function AnnouncementBar({ text, pixelsPerSecond }: { text: string; pixelsPerSecond: number }) {
  const group = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = group.current;
    if (!element) return;
    function measure() {
      if (!element) return;
      const duration = element.getBoundingClientRect().width / pixelsPerSecond;
      element.parentElement?.style.setProperty("--marquee-duration", `${duration}s`);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, pixelsPerSecond]);

  return (
    <div className="marquee-mask bg-terra py-2 text-ink">
      <span className="sr-only motion-reduce:not-sr-only motion-reduce:block motion-reduce:px-6 motion-reduce:whitespace-normal">{text}</span>
      <div aria-hidden="true" className="marquee-track text-[11px] font-bold uppercase tracking-[0.18em]">
        {[0, 1].map(copy => (
          <span key={copy} ref={copy === 0 ? group : undefined} className="flex min-w-[100vw] shrink-0 items-center justify-around">
            {Array.from({ length: 6 }, (_, index) => (
              <span key={index} className="flex items-center">
                <span className="px-6">{text}</span>
                <span className="text-ink/60">✦</span>
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}
