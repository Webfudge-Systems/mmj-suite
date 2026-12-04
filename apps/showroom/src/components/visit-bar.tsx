"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, ShoppingBag, UserRound, X } from "lucide-react";
import { cn } from "@webfudge/ui";
import { formatRupees } from "@webfudge/utils/formatters";
import { useFloor, visitLabel } from "@/lib/floor";
import { CustomerPopover } from "./customer-popover";

/**
 * Everyone being served right now, one pill each, always within reach. Tap a
 * pill to switch customer; what you add goes to the highlighted one.
 */
export function VisitBar() {
  const { visits, active, switchTo, startVisit, endVisit, basket } = useFloor();
  const [picking, setPicking] = useState(false);
  const total = basket.reduce((sum, item) => sum + item.price, 0);

  function drop(id: string, label: string, count: number) {
    if (count > 0 && !window.confirm(`Drop ${label} and their ${count} ${count === 1 ? "piece" : "pieces"}? Nothing is sent to billing.`)) return;
    endVisit(id);
  }

  return (
    <div className="sticky top-0 z-40 border-b border-line bg-mist/95 backdrop-blur-md print:hidden">
      <div className="relative mx-auto flex max-w-[1440px] items-center gap-3 px-5 py-2.5 sm:px-8 lg:px-[78px]">
        <div className="no-scrollbar relative flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
          {visits.map((visit) => {
            const label = visitLabel(visit, visits);
            const on = visit.id === active.id;
            return (
              <div key={visit.id} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => (on ? setPicking((value) => !value) : (setPicking(false), switchTo(visit.id)))}
                  aria-pressed={on}
                  className={cn(
                    "flex h-11 items-center gap-2 rounded-full border pr-4 pl-1.5 text-[14px] transition-colors",
                    visits.length > 1 && "pr-9",
                    on ? "border-navy bg-navy text-white" : "border-line bg-white text-ink hover:border-navy",
                  )}
                >
                  <span className={cn("grid size-8 place-items-center rounded-full text-[12px] font-semibold", on ? "bg-gold text-ink" : "bg-mist text-navy")}>
                    {visit.customer ? label.charAt(0).toUpperCase() : <UserRound className="size-4" strokeWidth={1.6} aria-hidden />}
                  </span>
                  <span className="max-w-32 truncate">{visit.customer ? label : on ? "Add customer" : label}</span>
                  {visit.basket.length > 0 && <span className={cn("grid min-w-5 place-items-center rounded-full px-1 text-[11px] tabular-nums", on ? "bg-white/20" : "bg-navy text-white")}>{visit.basket.length}</span>}
                </button>
                {visits.length > 1 && (
                  <button
                    type="button"
                    onClick={() => drop(visit.id, label, visit.basket.length)}
                    aria-label={`Drop ${label}`}
                    className={cn("absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-full transition-colors", on ? "text-white/70 hover:text-white" : "text-ash hover:text-ink")}
                  >
                    <X className="size-3.5" strokeWidth={2} aria-hidden />
                  </button>
                )}
                              </div>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setPicking(false);
              startVisit();
            }}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-navy/40 px-4 text-[14px] text-navy transition-colors hover:bg-white"
          >
            <Plus className="size-4" strokeWidth={1.8} aria-hidden />
            New customer
          </button>
        </div>
        <Link href="/basket" className="flex h-11 shrink-0 items-center gap-2.5 rounded-full bg-white px-4 text-[14px] text-ink ring-1 ring-line transition-colors hover:ring-navy" aria-label={`Basket, ${basket.length} items`}>
          <ShoppingBag className="size-[18px]" strokeWidth={1.6} aria-hidden />
          {basket.length > 0 ? (
            <span className="tabular-nums">
              {basket.length}
              <span className="hidden sm:inline"> · {formatRupees(total)}</span>
            </span>
          ) : (
            <span>Basket</span>
          )}
        </Link>
        {picking && <CustomerPopover onClose={() => setPicking(false)} />}
      </div>
    </div>
  );
}
