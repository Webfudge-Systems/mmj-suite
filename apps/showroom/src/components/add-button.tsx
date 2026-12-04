"use client";

import { Check, ShoppingBag } from "lucide-react";
import { cn } from "@webfudge/ui";
import { useFloor, visitLabel, type BasketItem } from "@/lib/floor";

/**
 * One tap puts a piece in the active customer's basket, and the same tap takes
 * it out again. A piece already in another customer's basket says whose.
 */
export function AddButton({ item, unavailable, size = "card", className }: { item: BasketItem | null; unavailable?: string; size?: "card" | "page"; className?: string }) {
  const { has, toggle, heldByOther, visits } = useFloor();
  const added = item ? has(item.id) : false;
  const other = item ? heldByOther(item.id) : undefined;
  const note = unavailable ?? (other && !added ? `In ${visitLabel(other, visits)}'s basket` : undefined);
  const blocked = !item || Boolean(note);
  const page = size === "page";

  return (
    <button
      type="button"
      disabled={blocked && !added}
      aria-pressed={added}
      onClick={() => item && toggle(item)}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border font-medium transition-colors duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        page ? "h-14 w-full px-8 text-[15px]" : "h-10 shrink-0 px-4 text-[13px]",
        added ? "border-navy bg-navy text-white" : "border-ink/20 bg-white text-ink hover:border-navy hover:bg-navy hover:text-white",
        className,
      )}
    >
      {added ? <Check className="size-4" strokeWidth={2} aria-hidden /> : <ShoppingBag className="size-4" strokeWidth={1.6} aria-hidden />}
      {added ? (page ? "Added to basket" : "Added") : blocked ? (page ? (note ?? "Price at the counter") : "Not available") : page ? "Add to basket" : "Add"}
    </button>
  );
}
