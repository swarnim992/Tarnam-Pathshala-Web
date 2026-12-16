"use client";

import { useRef, useState, type PointerEvent } from "react";
import { extractSourceText, type TextExtractionState } from "@/app/actions";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

/** Photo of a book page: choose, crop in the browser, read the text with OCR and hand it to `onText`. */
export function TextbookScanner({ lang, onText }: { lang: Lang; onText: (text: string) => void }) {
  const [state, setState] = useState<TextExtractionState>({});
  const [pending, setPending] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>();
  const imageRef = useRef<HTMLImageElement>(null);
  const [start, setStart] = useState<{ x: number; y: number }>();
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 100, height: 100 });
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(100, (event.clientX - box.left) / box.width * 100)), y: Math.max(0, Math.min(100, (event.clientY - box.top) / box.height * 100)) };
  };
  async function scan() {
    const image = imageRef.current;
    if (!image) return;
    const left = Math.round(crop.x / 100 * image.naturalWidth);
    const top = Math.round(crop.y / 100 * image.naturalHeight);
    const width = Math.round(crop.width / 100 * image.naturalWidth);
    const height = Math.round(crop.height / 100 * image.naturalHeight);
    if (width < 24 || height < 24) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 2200 / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d")?.drawImage(image, left, top, width, height, 0, 0, canvas.width, canvas.height);
    setPending(true);
    const formData = new FormData();
    formData.set("image_data_url", canvas.toDataURL("image/jpeg", 0.88));
    const result = await extractSourceText({}, formData);
    setState(result);
    setPending(false);
    if (result.text) { onText(result.text); setImageUrl(undefined); }
  }
  return <div className="flex flex-col gap-2.5">
    <label className="btn btn-outline cursor-pointer">
      <span>{ts(lang, "bookPhoto")}</span>
      <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setImageUrl(URL.createObjectURL(file)); setCrop({ x: 0, y: 0, width: 100, height: 100 }); setState({}); } }} />
    </label>
    {imageUrl && <>
      <p className="muted">{ts(lang, "photoHint")}</p>
      <div className="relative mx-auto max-h-[60vh] w-fit touch-none select-none overflow-hidden rounded-lg" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setStart(point(event)); setCrop({ ...point(event), width: 0, height: 0 }); }} onPointerMove={(event) => { if (!start) return; const end = point(event); setCrop({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) }); }} onPointerUp={() => setStart(undefined)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={imageRef} src={imageUrl} alt="" className="block max-h-[60vh] max-w-full object-contain" />
        <div className="pointer-events-none absolute border-2 border-saffron bg-saffron/15" style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%` }} />
      </div>
      <button type="button" className="btn btn-maroon" disabled={pending} onClick={() => void scan()}>{pending ? ts(lang, "reading") : ts(lang, "readText")}</button>
    </>}
    {state.error && <p className="err" role="alert">{state.error}</p>}
  </div>;
}
