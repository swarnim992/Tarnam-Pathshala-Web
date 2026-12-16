"use client";

import { useEffect, useRef, useState } from "react";

/** Shows /logo.png (drop the file into frontend/public). Falls back to a text badge if it is missing. */
export function BrandLogo({ alt }: { alt: string }) {
  const [missing, setMissing] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  // The image can fail before React hydrates and attaches onError, so check once after mount too.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setMissing(true);
  }, []);
  if (missing) {
    return <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-dashed border-gold bg-[#8d3535] text-lg font-bold text-gold-soft" aria-hidden="true">त</span>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={imgRef} src="/logo.png" alt={alt} className="size-12 shrink-0 rounded-lg object-contain" onError={() => setMissing(true)} />;
}
