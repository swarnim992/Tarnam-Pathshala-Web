"use client";

import { useEffect } from "react";

const KEY = "text-size";
const SIZES = ["normal", "large", "xlarge"] as const;
type Size = (typeof SIZES)[number];

function apply(size: Size) {
  if (size === "normal") document.documentElement.removeAttribute("data-text-size");
  else document.documentElement.setAttribute("data-text-size", size);
}

function stored(): Size {
  try {
    const value = localStorage.getItem(KEY);
    return SIZES.includes(value as Size) ? (value as Size) : "normal";
  } catch {
    return "normal";
  }
}

/** Restores the saved text size once the page hydrates (the root layout cannot read per-visitor state). */
export function TextSizeInit() {
  useEffect(() => { apply(stored()); }, []);
  return null;
}

/** A+ button: cycles normal, large, extra large and remembers the choice on this device. */
export function TextSizeToggle({ label }: { label: string }) {
  function cycle() {
    const next = SIZES[(SIZES.indexOf(stored()) + 1) % SIZES.length];
    try { localStorage.setItem(KEY, next); } catch { /* private mode: still apply for this visit */ }
    apply(next);
  }
  return <button type="button" onClick={cycle} aria-label={label} title={label} className="grid size-11 shrink-0 place-items-center rounded-full border border-gold bg-transparent text-lg font-bold text-white">A+</button>;
}
