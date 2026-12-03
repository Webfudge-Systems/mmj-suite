"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banknote, Landmark, Plus, Wallet } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Badge, Button, Card, EmptyState, KpiCard, PageHeader, ResultsCount, Spinner, StatusPill, Table, Tabs, Td, Th, ToolbarActions, ToolbarButton, ToolbarExport, ToolbarSearch, Tr } from "@webfudge/ui";
import type { BookAccount, BookTotals } from "@webfudge/utils/api";
import { downloadCsv } from "@webfudge/utils/csv";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { AccountIcon, AccountModal } from "@/components/books";
import { useResource } from "@/lib/api";

type View = "all" | "bank" | "cash" | "closed";

export default function AccountsPage() {
  const router = useRouter();
  const { hasRole } = useAuth();
  const canEdit = hasRole("owner", "accountant");
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const accounts = useResource<{ data: BookAccount[]; meta: { totals: BookTotals } }>("/books/accounts");
  const all = accounts.data?.data ?? [];
  const totals = accounts.data?.meta.totals;
  const open = all.filter((account) => account.isActive);
  const banks = open.filter((account) => account.kind === "bank");
  const cashes = open.filter((account) => account.kind === "cash");
  const closed = all.filter((account) => !account.isActive);
  const inView = view === "bank" ? banks : view === "cash" ? cashes : view === "closed" ? closed : open;
  const needle = q.trim().toLowerCase();
  const rows = inView.filter((account) => !needle || [account.name, account.bankName, account.accountLast4, account.branch?.name].some((value) => value?.toLowerCase().includes(needle)));

  function exportCsv() {
    downloadCsv(`accounts-${new Date().toISOString().slice(0, 10)}`, [
      ["Account", "Type", "Bank", "Last 4", "Branch", "Opening balance", "Starting date", "Balance", "Last statement", "Statement difference"],
      ...rows.map((account) => [account.name, account.kind === "cash" ? "Cash" : "Bank", account.bankName, account.accountLast4, account.branch?.name, account.openingBalance, account.openingDate, account.balance, account.lastStatement?.date, account.lastStatement?.difference]),
    ]);
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Accounts"
        description="Every bank account and each branch's cash drawer, with the balance the books show today."
        actions={
          canEdit && (
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden />
              Add account
            </Button>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Total balance" value={totals ? formatINR(totals.all) : "–"} icon={Wallet} tone="navy" subtitle={`Across ${open.length} ${open.length === 1 ? "account" : "accounts"}`} />
        <KpiCard compact title="In banks" value={totals ? formatINR(totals.bank) : "–"} icon={Landmark} tone="gold" subtitle={`${banks.length} bank ${banks.length === 1 ? "account" : "accounts"}`} />
        <KpiCard compact title="Cash in hand" value={totals ? formatINR(totals.cash) : "–"} icon={Banknote} tone="ok" subtitle={`${cashes.length} ${cashes.length === 1 ? "drawer" : "drawers"}`} />
        <KpiCard
          compact
          title="Not matched"
          value={accounts.data ? open.filter((account) => account.lastStatement && account.lastStatement.difference !== 0).length : "–"}
          icon={Landmark}
          tone={open.some((account) => account.lastStatement && account.lastStatement.difference !== 0) ? "warn" : "ok"}
          subtitle="Latest statement differs from the books"
        />
      </div>

      <Tabs<View>
        label="Kind of account"
        active={view}
        onChange={setView}
        tabs={[
          { key: "all", label: "All", count: open.length },
          { key: "bank", label: "Banks", count: banks.length },
          { key: "cash", label: "Cash", count: cashes.length },
          { key: "closed", label: "Closed", count: closed.length },
        ]}
        actions={
          <ToolbarActions>
            <ToolbarSearch value={q} onChange={setQ} placeholder="Name, bank or branch…" />
            <ToolbarExport onExport={exportCsv} />
            {canEdit && <ToolbarButton icon={Plus} label="Add account" active onClick={() => setAdding(true)} />}
          </ToolbarActions>
        }
      />
      {accounts.data && <ResultsCount shown={rows.length} total={inView.length} noun="account" />}

      <Card className="overflow-hidden">
        {accounts.loading && !accounts.data ? (
          <div className="grid place-items-center p-10 text-navy">
            <Spinner />
          </div>
        ) : accounts.error ? (
          <p className="p-5 text-[13px] text-risk">{accounts.error}</p>
        ) : !rows.length ? (
          <EmptyState
            icon={Landmark}
            title={q ? "No account matches" : "No accounts yet"}
            description={q ? "Try another name." : canEdit ? "Add your bank accounts and each branch's cash drawer to start the books." : "The owner or accountant adds the accounts."}
            action={
              !q &&
              canEdit && (
                <Button onClick={() => setAdding(true)}>
                  <Plus className="size-4" aria-hidden />
                  Add account
                </Button>
              )
            }
          />
        ) : (
          <Table minWidth={820}>
            <thead>
              <tr>
                <Th>Account</Th>
                <Th>Type</Th>
                <Th>Last statement</Th>
                <Th>Since</Th>
                <Th align="right">Balance</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((account) => (
                <Tr key={account.id} className="cursor-pointer" onClick={() => router.push(`/accounts/${account.id}`)}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy-soft text-navy" aria-hidden>
                        <AccountIcon kind={account.kind} />
                      </span>
                      <Link href={`/accounts/${account.id}`} className="grid leading-tight" onClick={(event) => event.stopPropagation()}>
                        <span className="font-semibold text-ink hover:underline">{account.name}</span>
                        <span className="text-[12px] text-ash">
                          {account.kind === "bank" ? [account.bankName, account.accountLast4 && `•••• ${account.accountLast4}`].filter(Boolean).join(" ") || "Bank account" : (account.branch?.name ?? "Cash drawer")}
                        </span>
                      </Link>
                    </span>
                  </Td>
                  <Td>
                    <Badge tone={account.kind === "cash" ? "ok" : "navy"}>{account.kind === "cash" ? "Cash" : "Bank"}</Badge>
                  </Td>
                  <Td>
                    {account.lastStatement ? (
                      <span className="grid gap-0.5 leading-tight">
                        <span>{formatDate(account.lastStatement.date)}</span>
                        <span className="justify-self-start">
                          {account.lastStatement.difference === 0 ? <StatusPill tone="ok">Matched</StatusPill> : <StatusPill tone="warn">{formatINR(account.lastStatement.difference)} off</StatusPill>}
                        </span>
                      </span>
                    ) : (
                      <span className="text-ash">Not checked yet</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">{formatDate(account.openingDate)}</Td>
                  <Td align="right" className={`text-[15px] font-bold tabular-nums ${account.balance < 0 ? "text-risk" : "text-ink"}`}>
                    {formatINR(account.balance)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <AccountModal
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={(account) => {
          setAdding(false);
          router.push(`/accounts/${account.id}`);
        }}
      />
    </div>
  );
}
