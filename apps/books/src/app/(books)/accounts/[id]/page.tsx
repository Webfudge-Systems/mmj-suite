"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, CalendarClock, Landmark, ListChecks, Pencil, Plus, ScrollText, Store, Wallet } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Button, Card, CardBody, CardHeader, CopyText, DetailHero, EmptyState, HeroFact, InfoGrid, InfoRow, KpiCard, PageHeader, Spinner, StatusPill, Table, Tabs, Td, Th, Tr } from "@webfudge/ui";
import type { BookAccountDetail } from "@webfudge/utils/api";
import { formatDate, formatDateTime, formatINR } from "@webfudge/utils/formatters";
import { AccountModal, Amount, EntryModal, accountsOf } from "@/components/books";
import { useResource } from "@/lib/api";

type Tab = "ledger" | "statements" | "details";

export default function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { hasRole } = useAuth();
  const canEdit = hasRole("owner", "accountant");
  const { data, error, loading, reload } = useResource<{ data: BookAccountDetail }>(`/books/accounts/${id}`);
  const account = data?.data;
  const [tab, setTab] = useState<Tab>("ledger");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  if (loading && !account) return <Spinner className="text-navy" />;
  if (error || !account) return <p className="text-sm text-risk">{error ?? "Account not found."}</p>;
  const last = account.lastStatement;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={
          <CopyText value={account.name} label="Copy account name">
            {account.name}
          </CopyText>
        }
        description={account.kind === "cash" ? `The cash drawer of ${account.branch?.name ?? "a branch"}.` : [account.bankName, account.accountLast4 && `account ending ${account.accountLast4}`].filter(Boolean).join(", ") || "Bank account."}
        actions={
          <>
            {account.isActive && (
              <Button onClick={() => setAdding(true)}>
                <Plus className="size-4" aria-hidden />
                New transaction
              </Button>
            )}
            {canEdit && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden />
                Edit
              </Button>
            )}
          </>
        }
      />

      <DetailHero
        icon={account.kind === "cash" ? Store : Landmark}
        title={account.name}
        badges={
          <>
            <StatusPill tone={account.kind === "cash" ? "ok" : "navy"}>{account.kind === "cash" ? "Cash" : "Bank"}</StatusPill>
            {!account.isActive && <StatusPill tone="neutral">Closed</StatusPill>}
            {last && (last.difference === 0 ? <StatusPill tone="ok">Matched {formatDate(last.date)}</StatusPill> : <StatusPill tone="warn">{formatINR(last.difference)} off on {formatDate(last.date)}</StatusPill>)}
          </>
        }
        meta={
          <>
            {account.branch && <HeroFact icon={Store}>{account.branch.name}</HeroFact>}
            <HeroFact icon={CalendarClock}>Since {formatDate(account.openingDate)}</HeroFact>
            <HeroFact icon={ScrollText}>
              {account.stats.entries} {account.stats.entries === 1 ? "entry" : "entries"}
            </HeroFact>
          </>
        }
        stat={{ label: "Balance", value: formatINR(account.balance), note: `Started with ${formatINR(account.openingBalance)}` }}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Balance" value={formatINR(account.balance)} icon={Wallet} tone={account.balance < 0 ? "risk" : "navy"} subtitle={account.balance < 0 ? "Overdrawn" : "In the books"} />
        <KpiCard compact title="In this month" value={formatINR(account.stats.inMonth)} icon={ArrowDownLeft} tone="ok" subtitle="Money in and transfers in" />
        <KpiCard compact title="Out this month" value={formatINR(account.stats.outMonth)} icon={ArrowUpRight} tone="risk" subtitle="Money out and transfers out" />
        <KpiCard
          compact
          title="Last statement"
          value={last ? (last.difference === 0 ? "Matched" : formatINR(last.difference)) : "—"}
          icon={ListChecks}
          tone={last ? (last.difference === 0 ? "ok" : "warn") : "gold"}
          subtitle={last ? formatDate(last.date) : "Check it on the Day book"}
        />
      </div>

      <Tabs<Tab>
        label="Account sections"
        variant="pill"
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "ledger", label: "Ledger", count: account.stats.entries },
          { key: "statements", label: "Statement checks", count: account.statements.length },
          { key: "details", label: "Details" },
        ]}
      />

      {tab === "ledger" && (
        <Card className="overflow-hidden">
          <CardHeader title="Ledger" description={account.entries.length < account.stats.entries ? `The latest ${account.entries.length} of ${account.stats.entries} entries, with the balance after each.` : "Every entry, newest first, with the balance after it."} />
          {!account.entries.length ? (
            <EmptyState icon={ScrollText} title="No entries yet" description="Money in, out and transfers for this account appear here." />
          ) : (
            <Table minWidth={860}>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Entry</Th>
                  <Th>Category</Th>
                  <Th align="right">Change</Th>
                  <Th align="right">Balance after</Th>
                </tr>
              </thead>
              <tbody>
                {account.entries.map((entry) => (
                  <Tr key={entry.id} className="cursor-pointer" onClick={() => router.push(`/transactions/${entry.id}`)}>
                    <Td className="whitespace-nowrap">{formatDate(entry.date)}</Td>
                    <Td>
                      <Link href={`/transactions/${entry.id}`} className="grid leading-tight" onClick={(event) => event.stopPropagation()}>
                        <span className="font-semibold text-ink hover:underline">{entry.party || entry.note || (entry.kind === "transfer" ? "Transfer" : "Entry")}</span>
                        <span className="text-[12px] text-ash">
                          <span className="font-mono">{entry.number}</span>
                          {entry.kind === "transfer" ? ` · ${accountsOf(entry)}` : ""}
                        </span>
                      </Link>
                    </Td>
                    <Td>{entry.category?.name ?? <span className="text-ash">{entry.kind === "transfer" ? "Transfer" : "—"}</span>}</Td>
                    <Td align="right">
                      <Amount kind={entry.kind} amount={Math.abs(entry.change)} change={entry.change} />
                    </Td>
                    <Td align="right" className="font-semibold text-ink tabular-nums">
                      {formatINR(entry.balanceAfter)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "statements" && (
        <Card className="overflow-hidden">
          <CardHeader title="Statement checks" description="Each time you compared this account with the bank's statement or the counted drawer, and what the gap was." />
          {!account.statements.length ? (
            <EmptyState icon={ListChecks} title="Not checked yet" description="Open the Day book, pick a day and enter the balance the statement shows." />
          ) : (
            <Table minWidth={760}>
              <thead>
                <tr>
                  <Th>Day</Th>
                  <Th align="right">Statement</Th>
                  <Th align="right">Books</Th>
                  <Th align="right">Difference</Th>
                  <Th>Note</Th>
                  <Th>Checked</Th>
                </tr>
              </thead>
              <tbody>
                {account.statements.map((statement) => (
                  <Tr key={statement.date}>
                    <Td className="whitespace-nowrap">{formatDate(statement.date)}</Td>
                    <Td align="right">{formatINR(statement.balance)}</Td>
                    <Td align="right">{formatINR(statement.bookBalance)}</Td>
                    <Td align="right">{statement.difference === 0 ? <StatusPill tone="ok">Matched</StatusPill> : <StatusPill tone="warn">{formatINR(statement.difference)}</StatusPill>}</Td>
                    <Td className="max-w-[260px] text-[13px]">{statement.note ?? <span className="text-ash">—</span>}</Td>
                    <Td className="text-[12.5px]">
                      {formatDateTime(statement.at)}
                      {statement.by && <span className="block text-ash">by {statement.by}</span>}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "details" && (
        <Card className="max-w-3xl">
          <CardHeader title="Details" />
          <CardBody className="grid gap-4">
            <InfoGrid>
              <InfoRow label="Name">{account.name}</InfoRow>
              <InfoRow label="Type">{account.kind === "cash" ? "Cash drawer" : "Bank account"}</InfoRow>
              {account.kind === "bank" ? (
                <>
                  <InfoRow label="Bank">{account.bankName}</InfoRow>
                  <InfoRow label="Account ending" mono>
                    {account.accountLast4}
                  </InfoRow>
                </>
              ) : (
                <>
                  <InfoRow label="Branch">{account.branch?.name}</InfoRow>
                  <InfoRow label="POS feed from">{account.feedFrom && formatDate(account.feedFrom)}</InfoRow>
                </>
              )}
              <InfoRow label="Opening balance">{formatINR(account.openingBalance)}</InfoRow>
              <InfoRow label="Starting date">{formatDate(account.openingDate)}</InfoRow>
              <InfoRow label="Status">{account.isActive ? "In use" : "Closed"}</InfoRow>
            </InfoGrid>
            {account.notes && <p className="rounded-lg bg-gray-50 p-3 text-sm whitespace-pre-line text-ink">{account.notes}</p>}
            {account.kind === "cash" && <p className="rounded-lg bg-gold-soft px-3 py-2 text-[13px] text-ink">When the POS counter closes a day, this account is brought to the counted drawer with one entry. Cash you spend from the drawer here is counted in the POS day close too.</p>}
          </CardBody>
        </Card>
      )}

      <EntryModal
        open={adding}
        onClose={() => setAdding(false)}
        accountId={account.id}
        onSaved={() => {
          setAdding(false);
          reload();
        }}
      />
      <AccountModal
        open={editing}
        onClose={() => setEditing(false)}
        account={account}
        onSaved={() => {
          setEditing(false);
          reload();
        }}
      />
    </div>
  );
}
