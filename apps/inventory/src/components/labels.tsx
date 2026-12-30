"use client";

import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import type { StockItem, StockLocation } from "@webfudge/utils/api";

/**
 * Printable label sizes. Jewellery shops use a "tail" tag (a wide face with a
 * narrow tail that wraps the piece and sticks to the back of the face), a
 * two-flap "dumbbell" tag that loops through the piece, or a flat sticker.
 * Sizes are in millimetres.
 */
export const TAG_TEMPLATES = {
  tail: { label: "Tail tag, 100 × 15 mm (60 mm face, 40 mm tail)", width: 100, height: 15 },
  dumbbell: { label: "Dumbbell tag, 2 flaps of 30 × 12 mm", width: 90, height: 12 },
  sticker: { label: "Sticker, 50 × 25 mm", width: 50, height: 25 },
} as const;

/**
 * Printed part of a tail tag. The rest is the blank tail. If the tags you buy
 * have a different face, change this and the `tail` size above to match.
 */
const TAIL_FACE_MM = 60;
/** Width of the barcode column on the face, leaving the rest for the text. */
const TAIL_BARCODE_MM = 36;

export type TagTemplate = keyof typeof TAG_TEMPLATES;

/** The label printer's resolution. The TSC TE310 prints 300 dots per inch. */
export const PRINTER_DPI = 300;
const DOT_MM = 25.4 / PRINTER_DPI;
/** Blank bars (in modules) kept either side of the barcode so scanners find its edges. */
const QUIET_MODULES = 10;
/** Narrowest bar, in printer dots. Under 2 dots (0.17 mm) a scanner starts to miss. */
const MIN_BAR_DOTS = 2;
const MAX_BAR_DOTS = 4;

/**
 * Picks the widest bar that is a whole number of printer dots and still fits.
 * Printers cannot print part of a dot, so a bar of 1.7 dots comes out as a mix
 * of 1 and 2 dots and reads badly. Whole-dot bars print exactly as drawn.
 */
export function barcodeWidthMm(modules: number, availableMm: number): number {
  const fit = Math.floor(availableMm / (modules * DOT_MM));
  const dots = Math.min(MAX_BAR_DOTS, Math.max(MIN_BAR_DOTS, fit));
  return modules * dots * DOT_MM;
}

/** A Code 128 barcode at a fixed physical width, centred in `availableMm`. */
function Barcode({ value, height, availableMm }: { value: string; height: number; availableMm: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const [widthMm, setWidthMm] = useState<number | null>(null);
  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    // One unit per module, so the drawing's width in units is the module count.
    JsBarcode(element, value, { format: "CODE128", displayValue: false, margin: 0, marginLeft: QUIET_MODULES, marginRight: QUIET_MODULES, height: 40, width: 1 });
    const modules = parseFloat(element.getAttribute("width") ?? "");
    if (!modules) return;
    setWidthMm(barcodeWidthMm(modules, availableMm));
  }, [value, availableMm]);
  return (
    <svg
      ref={svg}
      className="mx-auto block"
      style={{ height: `${height}mm`, width: widthMm ? `${widthMm}mm` : "100%" }}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-label={`Barcode ${value}`}
    />
  );
}

const mm = (value: number) => `${value}mm`;

/** One printed tag. Text is kept to what the counter needs: purity, weights, HUID. */
export function TagLabel({ item, template }: { item: StockItem; template: TagTemplate }) {
  const size = TAG_TEMPLATES[template];
  const weights = `G ${item.grossWeight.toFixed(3)} · N ${item.netWeight.toFixed(3)}`;

  if (template === "tail") {
    return (
      <div className="tag-label flex overflow-hidden bg-white text-black" style={{ width: mm(size.width), height: mm(size.height) }}>
        <div className="flex" style={{ width: mm(TAIL_FACE_MM) }}>
          <div className="flex flex-col justify-between px-[1mm] py-[1mm]" style={{ width: mm(TAIL_BARCODE_MM) }}>
            <Barcode value={item.tagNumber} height={8} availableMm={TAIL_BARCODE_MM - 2} />
            <span className="text-center font-mono text-[6.5pt] leading-none font-semibold">{item.tagNumber}</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-[0.5mm] pr-[1mm] text-[6pt] leading-none">
            <span className="font-semibold">
              {item.purity} {item.huid ? `· ${item.huid}` : ""}
            </span>
            <span className="tabular-nums">{weights}</span>
            <span className="truncate">{item.design?.code}</span>
          </div>
        </div>
        {/* The blank tail that wraps the piece. The dashed edge is on screen only. */}
        <div className="flex-1 border-l border-dashed border-black/30 print:border-0" aria-hidden />
      </div>
    );
  }

  if (template === "dumbbell") {
    return (
      <div className="tag-label flex overflow-hidden bg-white text-black" style={{ width: mm(size.width), height: mm(size.height) }}>
        <div className="flex flex-col justify-between px-[1mm] py-[0.5mm]" style={{ width: mm(30) }}>
          <Barcode value={item.tagNumber} height={6.5} availableMm={28} />
          <span className="font-mono text-[6.5pt] leading-none font-semibold">{item.tagNumber}</span>
        </div>
        <div style={{ width: mm(30) }} aria-hidden />
        <div className="flex flex-col justify-center gap-[0.4mm] px-[1mm] text-[6pt] leading-none" style={{ width: mm(30) }}>
          <span className="font-semibold">
            {item.purity} {item.huid ? `· ${item.huid}` : ""}
          </span>
          <span className="tabular-nums">{weights}</span>
          <span className="truncate">{item.design?.code}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="tag-label flex flex-col justify-between overflow-hidden bg-white p-[1.5mm] text-black" style={{ width: mm(size.width), height: mm(size.height) }}>
      <div className="flex items-baseline justify-between text-[7pt] leading-none font-semibold">
        <span>MMJ</span>
        <span>
          {item.purity} {item.huid ? `· HUID ${item.huid}` : ""}
        </span>
      </div>
      <Barcode value={item.tagNumber} height={9} availableMm={47} />
      <div className="flex items-baseline justify-between text-[6.5pt] leading-none">
        <span className="font-mono font-semibold">{item.tagNumber}</span>
        <span className="tabular-nums">{weights}</span>
      </div>
    </div>
  );
}

/** A tray label: QR code of the tray's full code, plus the code in large type. */
export function TrayLabel({ location }: { location: StockLocation }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    let active = true;
    QRCode.toString(location.fullCode, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then((markup) => active && setSvg(markup));
    return () => {
      active = false;
    };
  }, [location.fullCode]);

  return (
    <div className="tag-label flex items-center gap-[2mm] overflow-hidden bg-white p-[2mm] text-black" style={{ width: mm(50), height: mm(25) }}>
      <div className="size-[21mm] shrink-0" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="grid min-w-0 gap-[1mm] leading-none">
        <span className="font-mono text-[10pt] font-bold break-all">{location.fullCode}</span>
        {location.name && <span className="truncate text-[7pt]">{location.name}</span>}
      </div>
    </div>
  );
}

/** Lays labels out for the printer: one per page at the label size, the way label printers feed. */
export function PrintSheet({ width, height, children }: { width: number; height: number; children: React.ReactNode }) {
  return (
    <>
      <style>{`@media print { @page { size: ${width}mm ${height}mm; margin: 0; } .tag-label { break-after: page; } }`}</style>
      <div className="flex flex-wrap gap-3 print:block">{children}</div>
    </>
  );
}
