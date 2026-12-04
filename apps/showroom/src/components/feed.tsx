"use client";

import { useEffect, useRef, useState } from "react";
import { useApi } from "@webfudge/auth/components";
import { Alert, EmptyState, Spinner, cn } from "@webfudge/ui";
import type { FloorItem } from "@webfudge/utils/api";
import { useFloor } from "@/lib/floor";
import { ItemCard } from "./item-card";

const PRICES: { label: string; min?: number; max?: number }[] = [
  { label: "Any price" },
  { label: "Under ₹50,000", max: 50000 },
  { label: "₹50,000 to 1 lakh", min: 50000, max: 100000 },
  { label: "₹1 to 2 lakh", min: 100000, max: 200000 },
  { label: "₹2 to 5 lakh", min: 200000, max: 500000 },
  { label: "Above ₹5 lakh", min: 500000 },
];

const WEIGHTS: { label: string; min?: number; max?: number }[] = [
  { label: "Any weight" },
  { label: "Under 5 g", max: 5 },
  { label: "5 to 10 g", min: 5, max: 10 },
  { label: "10 to 25 g", min: 10, max: 25 },
  { label: "25 to 50 g", min: 25, max: 50 },
  { label: "Above 50 g", min: 50 },
];

const METALS = [
  ["", "All metals"],
  ["gold", "Gold"],
  ["silver", "Silver"],
  ["platinum", "Platinum"],
] as const;

type Result = { data: FloorItem[]; meta: { pagination: { page: number; pageCount: number; total: number } } };

const select = "h-11 rounded-full border border-line bg-white px-4 text-[13px] text-ink transition-colors hover:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy";

/** Every piece on the floor as one scrolling page, with the filters a customer would reach for. */
export function Feed({ q = "", categoryId = null, designId = null, excludeId = null, pageSize = 24, filters = true }: { q?: string; categoryId?: number | null; designId?: number | null; excludeId?: number | null; pageSize?: number; filters?: boolean }) {
  const api = useApi();
  const { branchId } = useFloor();
  const [metal, setMetal] = useState("");
  const [price, setPrice] = useState(0);
  const [weight, setWeight] = useState(0);
  const [everywhere, setEverywhere] = useState(false);
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<FloorItem[]>([]);
  const [meta, setMeta] = useState<Result["meta"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const params = new URLSearchParams({ branchId: String(branchId), sort, pageSize: String(pageSize) });
  if (q.trim()) params.set("q", q.trim());
  if (categoryId) params.set("categoryId", String(categoryId));
  if (designId) params.set("designId", String(designId));
  if (metal) params.set("metal", metal);
  if (PRICES[price].min) params.set("minPrice", String(PRICES[price].min));
  if (PRICES[price].max) params.set("maxPrice", String(PRICES[price].max));
  if (WEIGHTS[weight].min) params.set("minWeight", String(WEIGHTS[weight].min));
  if (WEIGHTS[weight].max) params.set("maxWeight", String(WEIGHTS[weight].max));
  if (everywhere) params.set("scope", "all");
  const key = params.toString();

  // Anything that changes the list starts it again from the top.
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setPage(1);
    setLoading(true);
  }

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      api
        .get<Result>(`/floor/pieces?${key}&page=${page}`)
        .then((result) => {
          if (!active) return;
          setItems((current) => (page === 1 ? result.data : [...current, ...result.data]));
          setMeta(result.meta);
          setError(null);
        })
        .catch((cause) => active && setError((cause as Error).message))
        .finally(() => active && setLoading(false));
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [api, key, page]);

  // Scrolling near the end brings in the next page.
  const sentinel = useRef<HTMLDivElement>(null);
  const more = meta ? meta.pagination.page < meta.pagination.pageCount : false;
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !more || loading) return;
    const watcher = new IntersectionObserver((entries) => entries[0].isIntersecting && setPage((value) => value + 1), { rootMargin: "600px" });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [more, loading, items.length]);

  const shown = excludeId ? items.filter((item) => item.id !== excludeId) : items;

  return (
    <div className="grid gap-6">
      {filters && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-full border border-line bg-white p-1" role="group" aria-label="Metal">
            {METALS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={metal === value}
                onClick={() => setMetal(value)}
                className={cn("h-9 rounded-full px-4 text-[13px] transition-colors", metal === value ? "bg-navy text-white" : "text-ash hover:text-navy")}
              >
                {label}
              </button>
            ))}
          </div>
          <select aria-label="Price" value={price} onChange={(event) => setPrice(Number(event.target.value))} className={select}>
            {PRICES.map((entry, index) => (
              <option key={entry.label} value={index}>
                {entry.label}
              </option>
            ))}
          </select>
          <select aria-label="Weight" value={weight} onChange={(event) => setWeight(Number(event.target.value))} className={select}>
            {WEIGHTS.map((entry, index) => (
              <option key={entry.label} value={index}>
                {entry.label}
              </option>
            ))}
          </select>
          <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)} className={cn(select, "sm:ml-auto")}>
            <option value="newest">Newest first</option>
            <option value="price_asc">Price, low to high</option>
            <option value="price_desc">Price, high to low</option>
          </select>
          <label className="flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] text-ink">
            <input type="checkbox" checked={everywhere} onChange={(event) => setEverywhere(event.target.checked)} className="size-4 accent-navy" />
            Other branches
          </label>
        </div>
      )}

      {error && <Alert tone="risk">{error}</Alert>}
      {loading && page === 1 ? (
        <div className="grid place-items-center py-24 text-navy">
          <Spinner />
        </div>
      ) : !shown.length ? (
        <EmptyState title="Nothing matches" description="Try fewer filters, or include other branches." />
      ) : (
        <>
          {filters && <p className="text-[13px] text-ash tabular-nums">{meta?.pagination.total} pieces</p>}
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
            {shown.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
          {more && (
            <div ref={sentinel} className="grid place-items-center py-8 text-navy">
              <Spinner />
            </div>
          )}
        </>
      )}
    </div>
  );
}
