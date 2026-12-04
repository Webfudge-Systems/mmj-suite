"use client";

import { useFloor, visitLabel } from "@/lib/floor";

/** Says whose basket already holds a piece, so two customers are never promised the same one. */
export function HeldTag({ id }: { id: number }) {
  const { heldByOther, visits } = useFloor();
  const other = heldByOther(id);
  if (!other) return null;
  return <span className="eyebrow absolute top-3 left-3 bg-white/90 px-2 py-1 text-[10px] text-navy">In {visitLabel(other, visits)}&apos;s basket</span>;
}
