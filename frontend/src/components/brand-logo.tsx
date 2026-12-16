"use client";

import { useState } from "react";

/** Shows /logo.png (drop the file into frontend/public). Falls back to a text badge if it is missing. */
export function BrandLogo({ alt }: { alt: string }) {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return <span className="grid size-9 place-items-center rounded-[12px] bg-[#f36f55] text-sm font-black text-[#202a3c]" aria-hidden="true">त</span>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.png" alt={alt} className="size-9 rounded-[12px] object-contain" onError={() => setMissing(true)} />;
}
