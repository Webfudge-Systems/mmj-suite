"use client";

import { use, useState } from "react";
import Link from "next/link";
import { Ban, CalendarClock, Landmark, Plus, Send, Tag, UserRound } from "lucide-react";
import {
  ActivityLog,
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CopyText,
  DetailHero,
  Field,
  HeroFact,
  InfoGrid,
  InfoRow,
  Input,
  KpiCard,
  PageHeader,
  Spinner,
  StatusPill,
  type ActivityEntry,
} from "@webfudge/ui";
import type { BookEntry, FileRef } from "@webfudge/utils/api";
import { formatDate, formatDateTime, formatINR } from "@webfudge/utils/formatters";
import { Attachments } from "@/components/attachments";
import { Amount, ENTRY_KIND, SOURCE_LABEL, accountsOf } from "@/components/books";
import { errorMessage, useApi, useResource } from "@/lib/api";

export default function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const api = useApi();
  const { data, error, loading, reload, setData } = useResource<{ data: BookEntry }>(`/books/entries/${id}`);
  const entry = data?.data;
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (loading && !entry) return <Spinner className="text-navy" />;
  if (error || !entry) return <p className="text-sm text-risk">{error ?? "Transaction not found."}</p>;

  const kind = ENTRY_KIND[entry.kind];
  const voided = entry.status === "void";
  const canVoid = !voided && entry.source === "manual";

  async function saveFiles(files: FileRef[]) {
    setActionError(null);
    try {
      const { data: saved } = await api.put<{ data: BookEntry }>(`/books/entries/${id}`, { attachmentIds: files.map((file) => file.id) });
      setData({ data: saved });
    } catch (cause) {
      setActionError(errorMessage(cause));
    }
  }

  async function voidIt() {
    setBusy(true);
    setActionError(null);
    try {
      await api.post(`/books/entries/${id}/void`, { reason });
      setVoiding(false);
      setReason("");
      reload();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const history: ActivityEntry[] = [
    ...(voided && entry.voidedAt ? [{ at: entry.voidedAt, by: entry.voidedBy, text: `Voided: ${entry.voidReason ?? ""}`, icon: Ban, tone: "risk" as const }] : []),
    { at: entry.createdAt, by: entry.by, text: `${kind.label} of ${formatINR(entry.amount)} recorded in ${accountsOf(entry)}`, icon: Plus, tone: "navy" as const },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={
          <CopyText value={entry.number} label="Copy entry number">
            <span className="font-mono">{entry.number}</span>
          </CopyText>
        }
        description={`${kind.label} on ${formatDate(entry.date)}.`}
        actions={
          canVoid && !voiding && (
            <Button variant="secondary" onClick={() => setVoiding(true)}>
              <Ban className="size-4" aria-hidden />
              Void entry
            </Button>
          )
        }
      />
      {actionError && <Alert tone="risk">{actionError}</Alert>}

      <DetailHero
        icon={kind.icon}
        title={entry.party || entry.note || kind.label}
        badges={
          <>
            <StatusPill tone={voided ? "risk" : entry.kind === "in" ? "ok" : entry.kind === "out" ? "warn" : "navy"}>{voided ? "Voided" : kind.label}</StatusPill>
            {entry.source !== "manual" && <StatusPill tone="gold">{SOURCE_LABEL[entry.source]}</StatusPill>}
          </>
        }
        meta={
          <>
            <HeroFact icon={CalendarClock}>{formatDate(entry.date)}</HeroFact>
            <HeroFact icon={Landmark}>{accountsOf(entry)}</HeroFact>
            {entry.category && <HeroFact icon={Tag}>{entry.category.name}</HeroFact>}
            {entry.by && <HeroFact icon={UserRound}>{entry.by}</HeroFact>}
          </>
        }
        stat={{ label: kind.label, value: <Amount kind={entry.kind} amount={entry.amount} className={voided ? "line-through opacity-60" : undefined} />, note: voided ? "Not counted in any balance" : entry.number }}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Amount" value={formatINR(entry.amount)} icon={Send} tone={entry.kind === "in" ? "ok" : entry.kind === "out" ? "risk" : "navy"} subtitle={kind.label} />
        <KpiCard compact title="Date" value={formatDate(entry.date)} icon={CalendarClock} subtitle={`Entered ${formatDate(entry.createdAt)}`} />
        <KpiCard compact title={entry.kind === "transfer" ? "Accounts" : "Account"} value={entry.account?.name ?? "—"} icon={Landmark} tone="gold" subtitle={entry.toAccount ? `to ${entry.toAccount.name}` : (entry.account?.kind === "cash" ? "Cash" : "Bank")} />
        <KpiCard compact title="Category" value={entry.category?.name ?? "—"} icon={Tag} subtitle={entry.employee ? `For ${entry.employee.name}` : (entry.party ?? " ")} />
      </div>

      {voiding && (
        <Card>
          <CardHeader icon={Ban} title="Void this entry" description="It stops counting in the balances. It stays on record, greyed out, with your reason." />
          <CardBody className="grid gap-3">
            <Field label="Why" htmlFor="void-reason">
              <Input id="void-reason" value={reason} onChange={(event) => setReason(event.target.value)} autoFocus placeholder="Like: entered twice, wrong account" />
            </Field>
            <div className="flex gap-2">
              <Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={voidIt}>
                Void entry
              </Button>
              <Button variant="ghost" onClick={() => setVoiding(false)}>
                Keep it
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader title="Bill or receipt" description={entry.attachments.length ? "Open a file to view or print it." : "Nothing attached. Photograph the bill or attach the PDF."} />
            <CardBody>
              <Attachments id={`entry-${entry.id}-files`} files={entry.attachments} onChange={saveFiles} disabled={voided} />
            </CardBody>
          </Card>
          {entry.meta && entry.source === "pos_day_close" && (
            <Card>
              <CardHeader title="From the POS counter" description="The drawer was counted when the day was closed. This entry brings the cash account to that count." />
              <CardBody>
                <InfoGrid>
                  <InfoRow label="Cash at the start">{formatINR(Number(entry.meta.openingCash ?? 0))}</InfoRow>
                  <InfoRow label="POS expected">{formatINR(Number(entry.meta.expectedCash ?? 0))}</InfoRow>
                  <InfoRow label="Counted">{formatINR(Number(entry.meta.countedCash ?? 0))}</InfoRow>
                  <InfoRow label="Difference">{formatINR(Number(entry.meta.difference ?? 0))}</InfoRow>
                </InfoGrid>
              </CardBody>
            </Card>
          )}
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody className="grid gap-4">
              <InfoGrid>
                <InfoRow label="Entry" mono>
                  {entry.number}
                </InfoRow>
                <InfoRow label="Type">{kind.label}</InfoRow>
                <InfoRow label="Date">{formatDate(entry.date)}</InfoRow>
                <InfoRow label={entry.kind === "transfer" ? "From" : "Account"}>
                  {entry.account ? (
                    <Link href={`/accounts/${entry.account.id}`} className="text-navy hover:underline">
                      {entry.account.name}
                    </Link>
                  ) : null}
                </InfoRow>
                {entry.toAccount && (
                  <InfoRow label="To">
                    <Link href={`/accounts/${entry.toAccount.id}`} className="text-navy hover:underline">
                      {entry.toAccount.name}
                    </Link>
                  </InfoRow>
                )}
                <InfoRow label="Category">{entry.category?.name}</InfoRow>
                <InfoRow label={entry.kind === "in" ? "Received from" : "Paid to"}>{entry.party}</InfoRow>
                <InfoRow label="Reference" mono>
                  {entry.reference}
                </InfoRow>
                <InfoRow label="Entered by">{entry.by}</InfoRow>
                <InfoRow label="Came from">{SOURCE_LABEL[entry.source]}</InfoRow>
              </InfoGrid>
              {entry.note && <p className="rounded-lg bg-gray-50 p-3 text-sm whitespace-pre-line text-ink">{entry.note}</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="History" />
            <CardBody>
              <ActivityLog entries={history} formatTime={formatDateTime} />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
