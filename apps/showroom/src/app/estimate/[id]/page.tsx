"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Printer } from "lucide-react";
import { errorMessage, useApi, useResource } from "@webfudge/auth/components";
import { Alert, Button, EmptyState, Spinner, buttonClass } from "@webfudge/ui";
import type { Estimate, Slip } from "@webfudge/utils/api";
import { formatRupees } from "@webfudge/utils/formatters";
import { Shell } from "@/components/shell";
import { mediaUrl } from "@/lib/device";
import { useFloor } from "@/lib/floor";

export default function EstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const api = useApi();
  const router = useRouter();
  const { startVisit, visits } = useFloor();
  const estimate = useResource<{ data: Estimate }>(`/sales/estimates/${id}`);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (estimate.loading) {
    return (
      <div className="grid place-items-center py-32 text-navy">
        <Spinner />
      </div>
    );
  }
  if (estimate.error || !estimate.data) return <Shell className="pt-10">{estimate.error ? <Alert tone="risk">{estimate.error}</Alert> : <EmptyState title="Estimate not found" />}</Shell>;

  const doc = estimate.data.data;
  const slip = doc.slip && !("error" in doc.slip) ? (doc.slip as Slip) : null;
  const slipError = doc.slip && "error" in doc.slip ? doc.slip.error : null;
  const others = visits.filter((visit) => visit.customer || visit.basket.length).length;

  async function cancel() {
    if (!window.confirm(`Cancel ${doc.number}? The pieces go back on the floor.`)) return;
    setBusy(true);
    try {
      await api.post(`/sales/estimates/${id}/cancel`, {});
      estimate.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell className="py-10 sm:py-14">
      <div className="mx-auto max-w-2xl">
        {doc.status === "open" && (
          <p className="mb-6 flex items-center gap-3 rounded-2xl bg-mist px-4 py-3.5 text-[13px] font-medium text-navy print:hidden">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-navy text-white">
              <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
            </span>
            Sent to the billing counter. The biller will find it in the estimates queue.
          </p>
        )}
        <div className="grid gap-1.5">
          <span className="eyebrow text-[11px] text-stone">{doc.status === "open" ? "Estimate" : `Estimate ${doc.status}`}</span>
          <h1 className="font-mono text-[28px] font-semibold">{doc.number}</h1>
          <p className="text-[14px] text-ash">
            {[doc.customer?.name, new Date(doc.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), doc.salesperson && `by ${doc.salesperson}`].filter(Boolean).join(" · ")}
          </p>
        </div>

        {slipError && <Alert tone="risk" className="mt-6">{slipError}</Alert>}
        {error && <Alert tone="risk" className="mt-6">{error}</Alert>}

        {slip && (
          <div className="mt-8 rounded-2xl border border-line bg-white p-5 sm:p-7">
            <ul className="divide-y divide-line">
              {slip.lines.map((line) => (
                <li key={line.itemId} className="flex items-center gap-4 py-4 first:pt-0">
                  <span className="block size-16 shrink-0 overflow-hidden rounded-xl bg-fog">
                    {line.photo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(line.photo.url)} alt="" className="size-full object-cover" />
                    )}
                  </span>
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-[15px] font-medium">{line.name}</span>
                    <span className="text-[12px] text-stone tabular-nums">
                      {line.purity} · {line.netWeight.toFixed(2)} g net · <span className="font-mono">{line.tagNumber}</span>
                    </span>
                  </span>
                  <span className="text-[15px] tabular-nums">{line.pricing ? formatRupees(line.pricing.price) : "—"}</span>
                </li>
              ))}
            </ul>

            <dl className="mt-5 grid gap-2.5 border-t border-line pt-5 text-[14px]">
              <div className="flex justify-between">
                <dt className="text-ash">Subtotal, before GST</dt>
                <dd className="tabular-nums">{formatRupees(slip.subtotal)}</dd>
              </div>
              {slip.discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-ash">Discount</dt>
                  <dd className="text-ok tabular-nums">−{formatRupees(slip.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-ash">GST</dt>
                <dd className="tabular-nums">{formatRupees(slip.gst)}</dd>
              </div>
            </dl>

            <div className="mt-5 flex items-baseline justify-between rounded-2xl bg-mist px-5 py-5">
              <span className="text-[16px] font-medium text-navy">Amount payable</span>
              <span className="text-[clamp(2rem,5vw,2.6rem)] leading-none font-semibold text-navy tabular-nums">{formatRupees(slip.total)}</span>
            </div>
            <p className="mt-3 text-[12px] text-stone">At today&apos;s rate. The final bill is made at the billing counter.</p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3 print:hidden">
          <Link href="/#pieces" className={buttonClass("primary", "lg", "rounded-full px-8")}>
            {others > 0 ? "Back to browsing" : "Keep browsing"}
          </Link>
          <Button
            size="lg"
            variant="secondary"
            className="rounded-full px-6"
            onClick={() => {
              startVisit();
              router.push("/#pieces");
            }}
          >
            New customer
          </Button>
          <Button size="lg" variant="ghost" className="rounded-full" onClick={() => window.print()}>
            <Printer className="size-[18px]" strokeWidth={1.6} aria-hidden />
            Print
          </Button>
          {doc.status === "open" && (
            <Button variant="ghost" loading={busy} onClick={cancel} className="ml-auto text-ash">
              Cancel estimate
            </Button>
          )}
        </div>
      </div>
    </Shell>
  );
}
