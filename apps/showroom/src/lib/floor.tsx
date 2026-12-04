"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Customer, DeviceInfo } from "@webfudge/utils/api";

/** A piece in a basket, with just enough to show it and price it without another request. */
export type BasketItem = {
  id: number;
  tagNumber: string;
  name: string;
  image: string | null;
  purity: string;
  netWeight: number;
  price: number;
  taxableValue: number;
  gst: number;
};

/** One customer being served: who they are, what they picked, and the discount agreed. */
export type Visit = { id: string; customer: Customer | null; basket: BasketItem[]; discount: string };

type FloorContextValue = {
  device: DeviceInfo;
  branchId: number;
  /** Everyone being served on this tablet right now. */
  visits: Visit[];
  /** The visit the browsing screens add to. */
  active: Visit;
  switchTo: (id: string) => void;
  startVisit: () => void;
  /** Ends a visit, after its estimate is sent or when it is dropped. */
  endVisit: (id: string) => void;
  /** Customer of the active visit. */
  customer: Customer | null;
  setCustomer: (customer: Customer | null) => void;
  basket: BasketItem[];
  has: (id: number) => boolean;
  /** Another visit that already holds this piece, so two customers are never promised the same one. */
  heldByOther: (id: number) => Visit | undefined;
  toggle: (item: BasketItem) => void;
  remove: (id: number) => void;
  /** Rupees off the whole bill of the active visit, as typed. Empty means none. */
  discount: string;
  setDiscount: (value: string) => void;
};

const FloorContext = createContext<FloorContextValue | null>(null);

/** Survives a reload of the tablet, so no customer's basket is lost mid-visit. */
const STORAGE_KEY = "mmj.showroom.visits";
const MAX_VISITS = 8;

const blank = (): Visit => ({ id: Math.random().toString(36).slice(2, 9), customer: null, basket: [], discount: "" });

type Saved = { visits: Visit[]; activeId: string };

function load(): Saved {
  try {
    const raw = typeof window === "undefined" ? null : window.sessionStorage.getItem(STORAGE_KEY);
    const saved = raw ? (JSON.parse(raw) as Saved) : null;
    if (saved?.visits?.length) return saved;
  } catch {
    // Fall through to a fresh visit.
  }
  const first = blank();
  return { visits: [first], activeId: first.id };
}

/** Everyone a salesperson is serving on this tablet, each with their own basket. */
export function FloorProvider({ device, children }: { device: DeviceInfo; children: ReactNode }) {
  const [state, setState] = useState<Saved>(load);
  const { visits, activeId } = state;
  const active = visits.find((visit) => visit.id === activeId) ?? visits[0];

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage blocked: the baskets last until reload.
    }
  }, [state]);

  const patchActive = useCallback((change: (visit: Visit) => Visit) => setState((current) => ({ ...current, visits: current.visits.map((visit) => (visit.id === current.activeId ? change(visit) : visit)) })), []);

  const switchTo = useCallback((id: string) => setState((current) => (current.visits.some((visit) => visit.id === id) ? { ...current, activeId: id } : current)), []);
  const startVisit = useCallback(
    () =>
      setState((current) => {
        // An untouched visit is reused, so tapping "new customer" twice does not pile up blanks.
        const empty = current.visits.find((visit) => !visit.customer && !visit.basket.length);
        if (empty) return { ...current, activeId: empty.id };
        if (current.visits.length >= MAX_VISITS) return current;
        const next = blank();
        return { visits: [...current.visits, next], activeId: next.id };
      }),
    [],
  );
  const endVisit = useCallback(
    (id: string) =>
      setState((current) => {
        const rest = current.visits.filter((visit) => visit.id !== id);
        if (!rest.length) {
          const fresh = blank();
          return { visits: [fresh], activeId: fresh.id };
        }
        return { visits: rest, activeId: current.activeId === id ? rest[rest.length - 1].id : current.activeId };
      }),
    [],
  );

  const setCustomer = useCallback((customer: Customer | null) => patchActive((visit) => ({ ...visit, customer })), [patchActive]);
  const setDiscount = useCallback((discount: string) => patchActive((visit) => ({ ...visit, discount })), [patchActive]);
  const toggle = useCallback(
    (item: BasketItem) => patchActive((visit) => ({ ...visit, basket: visit.basket.some((entry) => entry.id === item.id) ? visit.basket.filter((entry) => entry.id !== item.id) : [...visit.basket, item] })),
    [patchActive],
  );
  const remove = useCallback((id: number) => patchActive((visit) => ({ ...visit, basket: visit.basket.filter((entry) => entry.id !== id) })), [patchActive]);

  const value = useMemo<FloorContextValue>(
    () => ({
      device,
      branchId: device.branch.id,
      visits,
      active,
      switchTo,
      startVisit,
      endVisit,
      customer: active.customer,
      setCustomer,
      basket: active.basket,
      has: (id) => active.basket.some((entry) => entry.id === id),
      heldByOther: (id) => visits.find((visit) => visit.id !== active.id && visit.basket.some((entry) => entry.id === id)),
      toggle,
      remove,
      discount: active.discount,
      setDiscount,
    }),
    [device, visits, active, switchTo, startVisit, endVisit, setCustomer, toggle, remove, setDiscount],
  );
  return <FloorContext.Provider value={value}>{children}</FloorContext.Provider>;
}

export function useFloor() {
  const value = useContext(FloorContext);
  if (!value) throw new Error("useFloor must be used inside <FloorProvider>");
  return value;
}

/** What a visit is called on screen: the customer's first name, or its place in the line. */
export function visitLabel(visit: Visit, visits: Visit[]) {
  return visit.customer ? visit.customer.name.split(" ")[0] : `Customer ${visits.indexOf(visit) + 1}`;
}
