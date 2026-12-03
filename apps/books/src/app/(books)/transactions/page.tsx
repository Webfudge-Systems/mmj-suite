"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Paperclip, Plus, ReceiptText, Scale } from "lucide-react";
import {
  Badge,
  Card,
  EmptyState,
  KpiCard,
  PageHeader,
  Pager,
  ResultsCount,
  Spinner,
  Table,
  Tabs,
  Td,
  Th,
  ToolbarActions,
  ToolbarButton,
  ToolbarExport,
  ToolbarFilter,
  ToolbarSearch,
  Tr,
  Button,
} from "@webfudge/ui";
import type { BookAccount, BookCategory, BookEntry, EntryTotals, Page } from "@webfudge/utils/api";
import { downloadCsv } from "@webfudge/utils/csv";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { Amount, ENTRY_KIND, EntryModal, SOURCE_LABEL, accountsOf } from "@/components/books";
import { errorMessage, useApi, useResource } from "@/lib/api";
import { PERIODS, rangeOf } from "@/lib/period";

type View = "all" | "in" | "out" | "transfer" | "void";

export default function TransactionsPage() {
  const router = useRouter();
  const api = useApi();
  const [page, setPage] = useState(1);
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({ period: "month" });
  const [adding, setAdding] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const accounts = useResource<{ data: BookAccount[] }>("/books/accounts");
  const categories = useResource<{ data: BookCategory[] }>("/books/categories");

  const params = new URLSearchParams({ page: String(page) });
  if (view === "void") params.set("status", "void");
  else if (view !== "all") params.set("kind", view);
  const range = rangeOf(filters.period ?? "");
  if (range) {
    params.set("from", range.from);
    params.set("to", range.to);
  }
  if (filters.accountId) params.set("accountId", filters.accountId);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.source) params.set("source", filters.source);
  if (q.trim()) params.set("q", q.trim());
  const entries = useResource<Page<BookEntry> & { meta: { totals: EntryTotals } }>(`/books/entries?${params}`);
  const rows = entries.data?.data ?? [];
  const totals = entries.data?.meta.totals;

  const go = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };

  async function exportCsv() {
    setExportError(null);
    try {
      const all = new URLSearchParams(params);
      all.set("page", "1");
      all.set("pageSize", "200");
      const { data } = await api.get<Page<BookEntry>>(`/books/entries?${all}`);
      downloadCsv(`transactions-${new Date().toISOString().slice(0, 10)}`, [
        ["Number", "Date", "Type", "Account", "Category", "Paid to / received from", "Reference", "Note", "Amount", "Status", "Entered by"],
        ...data.map((entry) => [entry.number, entry.date, ENTRY_KIND[entry.kind].label, accountsOf(entry), entry.category?.name, entry.party, entry.reference, entry.note, entry.kind === "out" ? -entry.amount : entry.amount, entry.status === "void" ? "Voided" : "Posted", entry.by]),
      ]);
    } catch (cause) {
      setExportError(errorMessage(cause));
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Transactions"
        description="Every rupee in, out and moved between accounts. Entries are never deleted: a wrong one is voided and stays on record."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            New transaction
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Money in" value={totals ? formatINR(totals.in) : "–"} icon={ArrowDownLeft} tone="ok" subtitle="In the list below" />
        <KpiCard compact title="Money out" value={totals ? formatINR(totals.out) : "–"} icon={ArrowUpRight} tone="risk" subtitle="In the list below" />
        <KpiCard compact title="Net" value={totals ? formatINR(totals.in - totals.out) : "–"} icon={Scale} tone="navy" subtitle={totals && totals.in - totals.out < 0 ? "More went out than came in" : "More came in than went out"} />
        <KpiCard compact title="Moved between accounts" value={totals ? formatINR(totals.transfers) : "–"} icon={ArrowLeftRight} tone="gold" subtitle={totals ? `${totals.count} ${totals.count === 1 ? "entry" : "entries"} in all` : " "} />
      </div>

      <Tabs<View>
        label="Kind of entry"
        active={view}
        onChange={go(setView)}
        tabs={[
          { key: "all", label: "All" },
          { key: "in", label: "Money in" },
          { key: "out", label: "Money out" },
          { key: "transfer", label: "Transfers" },
          { key: "void", label: "Voided" },
        ]}
        actions={
          <ToolbarActions>
            <ToolbarSearch value={q} onChange={go(setQ)} placeholder="Number, name, note or category…" />
            <ToolbarFilter
              groups={[
                { key: "period", label: "Period", options: PERIODS },
                { key: "accountId", label: "Account", options: (accounts.data?.data ?? []).map((account) => ({ value: String(account.id), label: account.name })) },
                { key: "categoryId", label: "Category", options: (categories.data?.data ?? []).map((category) => ({ value: String(category.id), label: category.name })) },
                { key: "source", label: "Came from", options: [{ value: "manual", label: "Entered by hand" }, { value: "pos_day_close", label: "POS day close" }, { value: "payslip", label: "Salary payments" }] },
              ]}
              value={filters}
              onChange={go(setFilters)}
            />
            <ToolbarExport onExport={exportCsv} />
            <ToolbarButton icon={Plus} label="New transaction" active onClick={() => setAdding(true)} />
          </ToolbarActions>
        }
      />
      {exportError && <p className="text-[13px] text-risk">{exportError}</p>}
      {entries.data && <ResultsCount shown={rows.length} total={entries.data.meta.pagination.total} noun="entry" />}

      <Card className="overflow-hidden">
        {entries.loading && !entries.data ? (
          <div className="grid place-items-center p-10 text-navy">
            <Spinner />
          </div>
        ) : entries.error ? (
          <p className="p-5 text-[13px] text-risk">{entries.error}</p>
        ) : !rows.length ? (
          <EmptyState
            icon={ReceiptText}
            title={q ? "No entry matches" : "No transactions here"}
            description={q ? "Try another word, or clear the filters." : "Record the first one, or widen the period in the filter."}
            action={
              !q && (
                <Button onClick={() => setAdding(true)}>
                  <Plus className="size-4" aria-hidden />
                  New transaction
                </Button>
              )
            }
          />
        ) : (
          <>
            <Table minWidth={980}>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Entry</Th>
                  <Th>Category</Th>
                  <Th>Account</Th>
                  <Th align="right">Amount</Th>
                  <Th>Entered by</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((entry) => {
                  const kind = ENTRY_KIND[entry.kind];
                  const Icon = kind.icon;
                  const voided = entry.status === "void";
                  return (
                    <Tr key={entry.id} className={voided ? "cursor-pointer opacity-60" : "cursor-pointer"} onClick={() => router.push(`/transactions/${entry.id}`)}>
                      <Td className="whitespace-nowrap">{formatDate(entry.date)}</Td>
                      <Td>
                        <span className="flex items-center gap-3">
                          <span className={`grid size-9 shrink-0 place-items-center rounded-full ${entry.kind === "in" ? "bg-ok/10 text-ok" : entry.kind === "out" ? "bg-risk/10 text-risk" : "bg-navy-soft text-navy"}`} aria-hidden>
                            <Icon className="size-4" />
                          </span>
                          <Link href={`/transactions/${entry.id}`} className="grid min-w-0 leading-tight" onClick={(event) => event.stopPropagation()}>
                            <span className={`truncate font-semibold text-ink hover:underline ${voided ? "line-through" : ""}`}>{entry.party || entry.note || kind.label}</span>
                            <span className="flex items-center gap-1.5 text-[12px] text-ash">
                              <span className="font-mono">{entry.number}</span>
                              {entry.source !== "manual" && <Badge tone="gold">{SOURCE_LABEL[entry.source]}</Badge>}
                              {voided && <Badge tone="risk">Voided</Badge>}
                              {entry.attachments.length > 0 && <Paperclip className="size-3" aria-label="Has a bill" />}
                            </span>
                          </Link>
                        </span>
                      </Td>
                      <Td>{entry.category?.name ?? <span className="text-ash">{entry.kind === "transfer" ? "Transfer" : "—"}</span>}</Td>
                      <Td>{accountsOf(entry)}</Td>
                      <Td align="right">
                        <Amount kind={entry.kind} amount={entry.amount} className={voided ? "line-through" : undefined} />
                      </Td>
                      <Td className="text-[13px]">{entry.by ?? <span className="text-ash">—</span>}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
            <Pager pagination={entries.data?.meta.pagination} onPage={setPage} />
          </>
        )}
      </Card>

      <EntryModal
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={(entry) => {
          setAdding(false);
          router.push(`/transactions/${entry.id}`);
        }}
      />
    </div>
  );
}
