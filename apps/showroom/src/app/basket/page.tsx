"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { CustomerPicker, errorMessage, useApi, useResource } from "@webfudge/auth/components";
import { Alert, Button, Input, Spinner, buttonClass } from "@webfudge/ui";
import type { Estimate } from "@webfudge/utils/api";
import { formatRupees } from "@webfudge/utils/formatters";
import { Shell } from "@/components/shell";
import { mediaUrl } from "@/lib/device";
import { useFloor, visitLabel } from "@/lib/floor";
import { totals } from "@/lib/slip";

export default function BasketPage() {
  const api = useApi();
  const router = useRouter();
  const { branchId, active, visits, customer, setCustomer, basket, remove, discount, setDiscount, endVisit } = useFloor();
  const allowance = useResource<{ data: { limit: number | null } }>("/sales/estimates/discount-limit");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const limit = allowance.data?.data.limit ?? null;
  const off = Number(discount) || 0;
  const sum = totals(basket, off);
  const overLimit = limit !== null && off > limit;
  const overBill = off > sum.subtotal + 0.001 && basket.length > 0;
  const waiting = visits.filter((visit) => visit.id !== active.id && visit.basket.length > 0);

  async function create() {
    setSending(true);
    setError(null);
    try {
      const { data } = await api.post<{ data: Estimate }>("/sales/estimates", { branchId, customerId: customer?.id, itemIds: basket.map((item) => item.id), discount: off });
      setSent(true);
      endVisit(active.id);
      router.push(`/estimate/${data.id}`);
    } catch (cause) {
      setError(errorMessage(cause));
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="grid place-items-center py-40 text-navy">
        <Spinner />
      </div>
    );
  }

  if (!basket.length) {
    return (
      <Shell className="py-16">
        <div className="mx-auto max-w-lg rounded-2xl border border-line bg-white px-8 py-16 text-center">
          <h1 className="text-[1.5rem]">{customer ? `${visitLabel(active, visits)}'s basket is empty` : "The basket is empty"}</h1>
          <p className="mx-auto mt-3 max-w-sm text-[14px] leading-relaxed text-ash">Add the pieces a customer likes and they collect here, ready to become an estimate for the billing counter.</p>
          {waiting.length > 0 && <p className="mt-3 text-[13px] text-navy">{waiting.map((visit) => `${visitLabel(visit, visits)} has ${visit.basket.length}`).join(" · ")}. Tap their name above to switch.</p>}
          <Link href="/#pieces" className={buttonClass("primary", "lg", "mt-8 rounded-full px-8")}>
            Keep browsing
          </Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell className="pt-8 pb-10">
      <h1 className="text-[clamp(1.8rem,3.2vw,2.6rem)]">{customer ? `${visitLabel(active, visits)}'s basket` : "Basket"}</h1>
      <p className="mt-2 text-[14px] text-ash">{basket.length === 1 ? "1 piece" : `${basket.length} pieces`}</p>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-14">
        <ul className="grid gap-4">
          {basket.map((item) => (
            <li key={item.id} className="flex gap-4 rounded-2xl border border-line bg-white p-3">
              <Link href={`/item/${item.id}`} className="block size-24 shrink-0 overflow-hidden rounded-xl bg-fog sm:size-28">
                {item.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(item.image)} alt="" className="size-full object-cover" />
                )}
              </Link>
              <div className="grid min-w-0 flex-1 content-start gap-1 py-1">
                <Link href={`/item/${item.id}`} className="truncate text-[15px] font-medium transition-colors hover:text-navy">
                  {item.name}
                </Link>
                <span className="text-[12px] text-stone tabular-nums">
                  {item.purity} · {item.netWeight.toFixed(2)} g net · <span className="font-mono">{item.tagNumber}</span>
                </span>
                <span className="mt-1 text-[16px] font-semibold tabular-nums">{formatRupees(item.price)}</span>
              </div>
              <button type="button" onClick={() => remove(item.id)} aria-label={`Remove ${item.name}`} className="grid size-10 shrink-0 place-items-center rounded-full text-ash transition-colors hover:bg-mist hover:text-navy">
                <X className="size-[18px]" strokeWidth={1.6} aria-hidden />
              </button>
            </li>
          ))}
        </ul>

        <aside className="grid gap-6 rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-24">
          <div className="grid gap-2">
            <span className="text-[14px] font-medium">Customer</span>
            <CustomerPicker id="basket-customer" value={customer} onChange={setCustomer} />
          </div>

          <div className="grid gap-2">
            <label htmlFor="basket-discount" className="text-[14px] font-medium">
              Discount on the bill
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ash">₹</span>
              <Input id="basket-discount" inputMode="numeric" value={discount} onChange={(event) => setDiscount(event.target.value.replace(/[^\d]/g, ""))} placeholder="0" className="h-12 rounded-xl pl-9 text-[16px] tabular-nums" />
            </div>
            <span className={overLimit || overBill ? "text-[13px] text-risk" : "text-[13px] text-ash"}>
              {overBill ? "The discount can't be more than the bill." : limit === null ? "No limit on your discount." : overLimit ? `You can give up to ${formatRupees(limit)}. Ask a manager for more.` : `You can give up to ${formatRupees(limit)} on this bill.`}
            </span>
          </div>

          <dl className="grid gap-2.5 border-t border-line pt-5 text-[14px]">
            <div className="flex justify-between">
              <dt className="text-ash">Subtotal, before GST</dt>
              <dd className="tabular-nums">{formatRupees(sum.subtotal)}</dd>
            </div>
            {sum.discount > 0 && (
              <div className="flex justify-between">
                <dt className="text-ash">Discount</dt>
                <dd className="text-ok tabular-nums">−{formatRupees(sum.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-ash">GST</dt>
              <dd className="tabular-nums">{formatRupees(sum.gst)}</dd>
            </div>
            <div className="mt-2 flex items-baseline justify-between border-t border-ink pt-4">
              <dt className="text-[16px] font-medium">Total</dt>
              <dd className="text-[28px] leading-none font-semibold tabular-nums">{formatRupees(sum.total)}</dd>
            </div>
          </dl>

          {error && <Alert tone="risk">{error}</Alert>}
          <Button size="lg" loading={sending} disabled={!customer || overLimit || overBill} onClick={create} className="h-14 rounded-full text-[15px]">
            Send to billing
          </Button>
          <p className="-mt-3 text-[13px] leading-relaxed text-ash">{customer ? "The estimate appears in the billing counter's queue straight away." : "Choose a customer to send this to billing."}</p>
        </aside>
      </div>
    </Shell>
  );
}
