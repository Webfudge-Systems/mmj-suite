"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CustomerPicker } from "@webfudge/auth/components";
import { useFloor } from "@/lib/floor";

/** Floating card with the same customer search the billing counter uses, for the active visit. */
export function CustomerPopover({ onClose, anchor }: { onClose: () => void; anchor?: ReactNode }) {
  const { customer, setCustomer } = useFloor();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [onClose]);

  return (
    <div ref={box} className="absolute top-full left-5 z-50 mt-1 sm:left-8 lg:left-[78px] w-[min(92vw,26rem)] rounded-2xl border border-line bg-white p-5 shadow-[0_30px_60px_-30px_rgba(10,40,116,0.5)]">
      {anchor}
      <p className="mb-3 text-[14px] font-medium text-ink">Who is shopping?</p>
      <CustomerPicker
        id="showroom-customer"
        value={customer}
        onChange={(next) => {
          setCustomer(next);
          if (next) onClose();
        }}
      />
    </div>
  );
}
