"use client";

import { useEffect, useRef, useState } from "react";
import { UserRound } from "lucide-react";
import { CustomerPicker } from "@webfudge/auth/components";
import { cn } from "@webfudge/ui";
import { useFloor } from "@/lib/floor";

/** The customer for this visit, chosen from a dropdown search like the billing counter's. */
export function CustomerMenu() {
  const { customer, setCustomer } = useFloor();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className={cn("flex h-11 items-center gap-2 rounded-lg border px-3 text-[14px] transition-colors", customer ? "border-navy-line bg-navy-soft/50 text-navy" : "border-ink/15 text-ash hover:text-ink")}
      >
        <UserRound className="size-[18px]" strokeWidth={1.5} aria-hidden />
        <span className="hidden max-w-36 truncate sm:inline">{customer ? customer.name : "Customer"}</span>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-50 mt-2 w-[min(92vw,26rem)] rounded-xl border border-ink/10 bg-white p-4 shadow-xl">
          <p className="mb-3 text-[14px] font-medium text-ink">Who is shopping?</p>
          <CustomerPicker
            id="showroom-customer"
            value={customer}
            onChange={(next) => {
              setCustomer(next);
              if (next) setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
