"use client";

import { use, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ShieldCheck, Store } from "lucide-react";
import { useResource } from "@webfudge/auth/components";
import { Alert, EmptyState, Spinner, cn } from "@webfudge/ui";
import type { Design, FloorPiece } from "@webfudge/utils/api";
import { formatRupees, formatWeight } from "@webfudge/utils/formatters";
import { AddButton } from "@/components/add-button";
import { Feed } from "@/components/feed";
import { mediaUrl } from "@/lib/device";
import { Shell } from "@/components/shell";
import { useFloor } from "@/lib/floor";
import { basketItem } from "@/lib/slip";

type Detail = FloorPiece & {
  branch: { id: number; name: string };
  design: Design | null;
  others: { id: number; tagNumber: string; grossWeight: number; price: number | null; image: { url: string } | null }[];
  rateCard: { id: number; effectiveFrom: string } | null;
};

function Fold({ title, children, open: initial = false }: { title: string; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <section className="border-t border-line">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex w-full items-center justify-between py-5 text-left text-[16px] font-medium text-ink">
        {title}
        <ChevronDown className={cn("size-5 text-ash transition-transform duration-200", open && "rotate-180")} strokeWidth={1.5} aria-hidden />
      </button>
      {open && <div className="pb-6">{children}</div>}
    </section>
  );
}

function Gallery({ images, name }: { images: { id: number; url: string }[]; name: string }) {
  const [index, setIndex] = useState(0);
  const current = images[Math.min(index, images.length - 1)];
  if (!current) return <div className="grid aspect-square place-items-center rounded-2xl bg-fog text-ash">No photo yet</div>;
  return (
    <div className="grid gap-3">
      <div className="aspect-square overflow-hidden rounded-2xl bg-fog">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mediaUrl(current.url)} alt={name} className="size-full object-cover" />
      </div>
      {images.length > 1 && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {images.map((image, position) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setIndex(position)}
              aria-label={`Photo ${position + 1}`}
              aria-current={position === index}
              className={cn("size-20 shrink-0 overflow-hidden rounded-lg bg-sunk ring-offset-2 transition-shadow", position === index ? "ring-2 ring-navy" : "opacity-80 hover:opacity-100")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(image.url)} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Breakup({ piece, rateDate }: { piece: FloorPiece; rateDate: string | null }) {
  const pricing = piece.pricing;
  if (!pricing) return <p className="text-[14px] text-ash">The price is worked out at the counter.</p>;
  const making = piece.making;
  const makingNote = making ? (making.type === "percent" ? `${making.value}% of metal value` : making.type === "per_gram" ? `${formatRupees(making.value)} per gram` : "Fixed charge") : "";
  const gstPercent = pricing.taxableValue ? Math.round((pricing.gst / pricing.taxableValue) * 1000) / 10 : 3;
  const rows: { label: string; note?: string; value: number }[] = [
    { label: `${piece.purity} metal value`, note: `${formatWeight(piece.netWeight)} net at ${formatRupees(pricing.ratePerGram)} per gram`, value: pricing.metalValue },
    { label: "Making charge", note: makingNote, value: pricing.makingCharge },
    ...(pricing.stoneValue > 0 ? [{ label: "Stone value", value: pricing.stoneValue }] : []),
    ...(pricing.otherCharges > 0 ? [{ label: "Hallmarking", note: "BIS charge per piece", value: pricing.otherCharges }] : []),
    { label: "GST", note: `${gstPercent}% of the amount above`, value: pricing.gst },
  ];
  const roundOff = pricing.price - pricing.total;
  return (
    <div>
      <table className="w-full text-[14px]">
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="py-3 pr-4 text-left align-top font-normal">
                <span className="block text-ink">{row.label}</span>
                {row.note && <span className="mt-0.5 block text-[12px] text-ash">{row.note}</span>}
              </th>
              <td className="py-3 text-right align-top text-ink tabular-nums">{formatRupees(row.value)}</td>
            </tr>
          ))}
          {Math.abs(roundOff) >= 0.005 && (
            <tr>
              <th scope="row" className="py-3 pr-4 text-left font-normal text-ash">
                Rounding
              </th>
              <td className="py-3 text-right text-ash tabular-nums">{`${roundOff < 0 ? "−" : "+"}₹${Math.abs(roundOff).toFixed(2)}`}</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink">
            <th scope="row" className="pt-4 text-left text-[16px] font-medium">
              Total
            </th>
            <td className="pt-4 text-right text-[20px] font-medium tabular-nums">{formatRupees(pricing.price)}</td>
          </tr>
        </tfoot>
      </table>
      {rateDate && <p className="mt-3 text-[12px] text-ash">Rate as on {new Date(rateDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>}
    </div>
  );
}

export default function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { has } = useFloor();
  const piece = useResource<{ data: Detail }>(`/floor/pieces/${id}`);

  if (piece.loading) {
    return (
      <div className="grid place-items-center py-32 text-navy">
        <Spinner />
      </div>
    );
  }
  if (piece.error || !piece.data) return <Shell className="pt-10">{piece.error ? <Alert tone="risk">{piece.error}</Alert> : <EmptyState title="Piece not found" />}</Shell>;

  const item = piece.data.data;
  const design = item.design;
  const name = design?.name ?? item.tagNumber;
  const seen = new Set<number>();
  const images = [...item.photos, ...(design?.images ?? [])].filter((image) => !seen.has(image.id) && seen.add(image.id));
  const reason = item.status === "reserved" ? "On an estimate" : !item.pricing ? "Price at the counter" : undefined;
  const entry = item.pricing ? basketItem({ id: item.id, tagNumber: item.tagNumber, name, purity: item.purity, netWeight: item.netWeight, image: images[0]?.url ?? null }, item.pricing) : null;
  const where = item.location ? [item.location.parent && `Showcase ${item.location.parent}`, `Tray ${item.location.code}`, item.slot && `Slot ${item.slot}`].filter(Boolean).join(" › ") : "Not in a tray yet";

  return (
    <Shell className="pt-5 pb-10 sm:pt-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[13px] text-ash">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        {design?.category && (
          <>
            <ChevronRight className="size-3.5" aria-hidden />
            <Link href={`/?category=${design.category.id}`} className="hover:text-ink">
              {design.category.name}
            </Link>
          </>
        )}
        <ChevronRight className="size-3.5" aria-hidden />
        <span className="text-ink">{name}</span>
      </nav>

      <div className="mt-6 grid gap-x-8 gap-y-8 md:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:gap-x-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="md:sticky md:top-24 md:self-start">
          <Gallery images={images} name={name} />
        </div>

        <div>
          <h1 className="text-[clamp(1.6rem,3vw,2.3rem)] leading-[1.15] text-ink">{name}</h1>
          <p className="mt-2 text-[15px] text-ash">
            {[design?.category?.name, item.purity, formatWeight(item.grossWeight) + " gross"].filter(Boolean).join(" · ")}
          </p>

          <p className="mt-6 flex items-center gap-3 rounded-2xl bg-mist px-4 py-3.5 text-[13px] font-medium text-navy">
            <Store className="size-[18px] shrink-0 text-ash" strokeWidth={1.5} aria-hidden />
            {item.status === "reserved" ? "On an estimate at the counter" : `In the ${item.branch.name} showroom today`}
          </p>

          <div className="mt-6 grid gap-1">
            <span className="text-[30px] leading-none font-semibold text-ink tabular-nums">{item.pricing ? formatRupees(item.pricing.price) : "Price at the counter"}</span>
            <span className="text-[13px] text-ash">Inclusive of GST and hallmarking, at today&apos;s rate</span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ash">
            {item.huid && (
              <span className="flex items-center gap-1.5 text-ink">
                <ShieldCheck className="size-4 text-ok" strokeWidth={1.5} aria-hidden />
                BIS hallmarked
              </span>
            )}
            <span>
              Tag <span className="font-mono text-ink">{item.tagNumber}</span>
            </span>
          </div>

          <div className="mt-6 grid gap-3">
            <AddButton item={entry} unavailable={reason} size="page" />
            {has(item.id) && (
              <Link href="/basket" className="text-center text-[14px] font-medium text-navy underline underline-offset-4">
                View basket
              </Link>
            )}
          </div>

          <div className="mt-10">
            <Fold title="Price breakup" open>
              <Breakup piece={item} rateDate={piece.data.data.rateCard?.effectiveFrom ?? null} />
            </Fold>
            <Fold title="Details">
              <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-3 text-[14px]">
                {[
                  ["Metal", `${item.purity}`],
                  ["Gross weight", formatWeight(item.grossWeight)],
                  ["Stone weight", item.stoneWeight > 0 ? formatWeight(item.stoneWeight) : null],
                  ["Net weight", formatWeight(item.netWeight)],
                  ["Design", design ? `${design.name} (${design.code})` : null],
                  ["HUID", item.huid],
                ]
                  .filter((row): row is [string, string] => Boolean(row[1]))
                  .map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-ash">{label}</dt>
                      <dd className="text-right text-ink tabular-nums">{value}</dd>
                    </div>
                  ))}
              </dl>
            </Fold>
            <Fold title="For the salesperson">
              <p className="text-[14px] text-ink">{where}</p>
            </Fold>
            <div className="border-t border-line" />
          </div>
        </div>
      </div>

      {item.others.length > 0 && (
        <section className="mt-16 grid gap-6" aria-label="Other pieces of this design">
          <h2 className="text-[clamp(1.5rem,2.4vw,2rem)]">Other pieces of this design</h2>
          <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
            {item.others.map((other) => (
              <Link key={other.id} href={`/item/${other.id}`} className="grid w-44 shrink-0 gap-2">
                <span className="block aspect-square overflow-hidden rounded-xl bg-sunk">
                  {other.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaUrl(other.image.url)} alt="" loading="lazy" className="size-full object-cover" />
                  )}
                </span>
                <span className="text-[13px] text-ash tabular-nums">{other.grossWeight.toFixed(2)} g</span>
                <span className="text-[15px] font-medium tabular-nums">{other.price !== null ? formatRupees(other.price) : "At the counter"}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-16 grid gap-6" aria-label="More to look at">
        <h2 className="text-[clamp(1.5rem,2.4vw,2rem)]">You may also like</h2>
        <Feed categoryId={design?.category?.id ?? null} excludeId={item.id} pageSize={8} filters={false} />
      </section>
    </Shell>
  );
}
