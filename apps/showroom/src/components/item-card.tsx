import Link from "next/link";
import type { FloorItem } from "@webfudge/utils/api";
import { formatRupees } from "@webfudge/utils/formatters";
import { mediaUrl } from "@/lib/device";
import { basketItem } from "@/lib/slip";
import { AddButton } from "./add-button";
import { HeldTag } from "./held-tag";

/** What stops a piece from going into a basket, in words for the salesperson. */
export function unavailableReason(item: Pick<FloorItem, "status" | "here" | "pricing">) {
  if (item.status === "reserved") return "On an estimate";
  if (!item.here) return "At another branch";
  if (!item.pricing) return "Price at the counter";
  return undefined;
}

const metalName = (item: Pick<FloorItem, "metal" | "purity">) => (item.metal === "silver" ? `${item.purity} silver` : item.metal === "platinum" ? "Platinum" : `${item.purity} gold`);

/** The website's product card: grey image well with the metal line, then name, weight, price and a quick add. */
export function ItemCard({ item }: { item: FloorItem }) {
  const reason = unavailableReason(item);
  const entry = item.pricing ? basketItem({ id: item.id, tagNumber: item.tagNumber, name: item.name, purity: item.purity, netWeight: item.netWeight, image: item.image?.url ?? null }, item.pricing) : null;

  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-line bg-white transition-shadow duration-300 hover:shadow-[0_18px_40px_-28px_rgba(10,40,116,0.45)]">
      <Link href={`/item/${item.id}`} className="block" aria-label={item.name}>
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-fog">
          {item.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl(item.image.url)} alt="" loading="lazy" className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:scale-[1.03] motion-reduce:transition-none" />
          ) : (
            <span className="grid size-full place-items-center font-mono text-sm tracking-widest text-taupe">{item.design.code}</span>
          )}
          {reason && reason !== "Price at the counter" && <span className="eyebrow absolute top-3 left-3 bg-white/90 px-2 py-1 text-[10px] text-navy">{reason}</span>}
          <HeldTag id={item.id} />
          <span className="eyebrow absolute bottom-3 left-3 text-[10px] text-ink/70">{metalName(item)}</span>
        </div>
      </Link>
      <div className="flex flex-1 flex-col border-t border-line p-4">
        <Link href={`/item/${item.id}`} className="block">
          <h3 className="line-clamp-2 text-[14px] leading-snug font-medium text-ink transition-colors group-hover:text-navy">{item.name}</h3>
        </Link>
        <p className="mt-1 text-[12px] text-stone tabular-nums">{item.grossWeight.toFixed(2)} g gross</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <span className="text-[16px] font-semibold text-ink tabular-nums">{item.price !== null ? formatRupees(item.price) : "At the counter"}</span>
          <AddButton item={entry} unavailable={reason} />
        </div>
      </div>
    </article>
  );
}
