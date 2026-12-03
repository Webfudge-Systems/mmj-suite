"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, BookOpen, CalendarDays, ChevronLeft, ChevronRight, ListChecks, Plus, ReceiptText, Scale } from "lucide-react";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, KpiCard, MissingHints, Modal, PageHeader, Spinner, StatusPill, Table, Td, Th, ToolbarExport, Tr } from "@webfudge/ui";
import type { DayBook, DayRow } from "@webfudge/utils/api";
import { downloadCsv } from "@webfudge/utils/csv";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { AccountIcon, Amount, ENTRY_KIND, EntryModal, accountsOf, todayIso } from "@/components/books";
import { errorMessage, useApi, useResource } from "@/lib/api";

const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/** Compare an account with the bank's statement (or the counted drawer) for the day. */
function CheckForm({ row, date, onSaved, onCancel }: { row: DayRow; date: string; onSaved: () => void; onCancel: () => void }) {
  const api = useApi();
  const [balance, setBalance] = useState(row.statement ? String(row.statement.balance) : "");
  const [note, setNote] = useState(row.statement?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gap = balance.trim() === "" ? null : Math.round((Number(balance) - row.closing) * 100) / 100;
  const missing = [balance.trim() === "" && "Enter the balance the statement shows.", gap !== null && gap !== 0 && !note.trim() && "The numbers differ. Write a note about the difference."];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (missing.some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      await api.put(`/books/accounts/${row.account.id}/statement`, { date, balance: Number(balance), note });
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid grid-cols-2 gap-3 rounded-xl bg-gray-50 px-4 py-3 text-[13px]">
        <span className="text-ash">Books say, end of {formatDate(date)}</span>
        <span className="text-right font-bold text-ink tabular-nums">{formatINR(row.closing)}</span>
        {row.posClose && (
          <>
            <span className="text-ash">POS counted the drawer</span>
            <span className="text-right font-semibold text-ink tabular-nums">{formatINR(row.posClose.countedCash)}</span>
          </>
        )}
      </div>
      <Field label={row.account.kind === "cash" ? "Cash counted (₹)" : "Balance on the bank statement (₹)"} htmlFor="check-balance">
        <Input id="check-balance" inputMode="decimal" value={balance} onChange={(event) => setBalance(event.target.value.replace(/[^\d.-]/g, ""))} className="h-12 text-lg font-semibold tabular-nums" autoFocus />
      </Field>
      {gap !== null && (gap === 0 ? <Alert tone="ok">It matches the books.</Alert> : <Alert tone="warn">{`The ${row.account.kind === "cash" ? "count" : "statement"} is ${formatINR(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than the books.`}</Alert>)}
      <Field label="Note" htmlFor="check-note" hint="Needed when the numbers differ, like a cheque not yet cleared.">
        <Input id="check-note" value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {error && <Alert tone="risk">{error}</Alert>}
      <div className="flex gap-2 border-t border-gray-100 pt-4">
        <Button type="submit" loading={busy} disabled={missing.some(Boolean)}>
          Save check
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <MissingHints items={missing} className="-mt-2" />
    </form>
  );
}

export default function DayBookPage() {
  const router = useRouter();
  const [date, setDate] = useState(todayIso);
  const [checking, setChecking] = useState<DayRow | null>(null);
  const [adding, setAdding] = useState(false);
  const day = useResource<{ data: DayBook }>(`/books/day?date=${date}`);
  const book = day.data?.data;
  const isToday = date >= todayIso();

  function exportCsv() {
    if (!book) return;
    downloadCsv(`day-book-${date}`, [
      ["Date", "Number", "Type", "Account", "Category", "Paid to / received from", "Note", "Amount", "Status"],
      ...book.entries.map((entry) => [entry.date, entry.number, ENTRY_KIND[entry.kind].label, accountsOf(entry), entry.category?.name, entry.party, entry.note, entry.kind === "out" ? -entry.amount : entry.amount, entry.status === "void" ? "Voided" : "Posted"]),
    ]);
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Day book"
        description="One day at a time: what each account held when it opened, what came in and went out, and what it held when it closed."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            New transaction
          </Button>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Button variant="secondary" size="sm" onClick={() => setDate(shift(date, -1))} aria-label="Previous day">
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <label className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <CalendarDays className="size-4 text-navy" aria-hidden />
          <Input type="date" value={date} max={todayIso()} onChange={(event) => event.target.value && setDate(event.target.value)} className="h-9 w-44" aria-label="Day" />
        </label>
        <Button variant="secondary" size="sm" disabled={isToday} onClick={() => setDate(shift(date, 1))} aria-label="Next day">
          <ChevronRight className="size-4" aria-hidden />
        </Button>
        {!isToday && (
          <Button variant="ghost" size="sm" onClick={() => setDate(todayIso())}>
            Today
          </Button>
        )}
        <span className="ml-auto text-[13px] text-ash">{formatDate(date)}</span>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Opening" value={book ? formatINR(book.totals.opening) : "–"} icon={BookOpen} tone="navy" subtitle="All accounts, start of day" />
        <KpiCard compact title="Money in" value={book ? formatINR(book.totals.in) : "–"} icon={ArrowDownLeft} tone="ok" subtitle="Not counting transfers" />
        <KpiCard compact title="Money out" value={book ? formatINR(book.totals.out) : "–"} icon={ArrowUpRight} tone="risk" subtitle="Not counting transfers" />
        <KpiCard compact title="Closing" value={book ? formatINR(book.totals.closing) : "–"} icon={Scale} tone="gold" subtitle="All accounts, end of day" />
      </div>

      {day.loading && !book ? (
        <div className="grid place-items-center p-10 text-navy">
          <Spinner />
        </div>
      ) : day.error || !book ? (
        <p className="text-sm text-risk">{day.error ?? "Could not load the day."}</p>
      ) : (
        <>
          <Card className="overflow-hidden">
            <CardHeader icon={ListChecks} title="Accounts" description="Check each against its statement, or the counted drawer, to know the books are right." />
            {!book.accounts.length ? (
              <EmptyState icon={BookOpen} title="No accounts this day" description="Accounts appear from their starting date." />
            ) : (
              <Table minWidth={980}>
                <thead>
                  <tr>
                    <Th>Account</Th>
                    <Th align="right">Opening</Th>
                    <Th align="right">In</Th>
                    <Th align="right">Out</Th>
                    <Th align="right">Transfers</Th>
                    <Th align="right">Closing</Th>
                    <Th>Check</Th>
                  </tr>
                </thead>
                <tbody>
                  {book.accounts.map((row) => (
                    <Tr key={row.account.id}>
                      <Td>
                        <span className="flex items-center gap-3">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-soft text-navy" aria-hidden>
                            <AccountIcon kind={row.account.kind} />
                          </span>
                          <Link href={`/accounts/${row.account.id}`} className="font-semibold text-ink hover:underline">
                            {row.account.name}
                          </Link>
                        </span>
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatINR(row.opening)}
                      </Td>
                      <Td align="right" className="text-ok tabular-nums">
                        {row.in ? `+${formatINR(row.in)}` : "—"}
                      </Td>
                      <Td align="right" className="text-risk tabular-nums">
                        {row.out ? `−${formatINR(row.out)}` : "—"}
                      </Td>
                      <Td align="right" className="text-[13px] tabular-nums">
                        {row.transferIn || row.transferOut ? (
                          <span className="grid leading-tight">
                            {row.transferIn > 0 && <span className="text-ok">+{formatINR(row.transferIn)}</span>}
                            {row.transferOut > 0 && <span className="text-risk">−{formatINR(row.transferOut)}</span>}
                          </span>
                        ) : (
                          "—"
                        )}
                      </Td>
                      <Td align="right">
                        <span className="grid leading-tight">
                          <span className="font-bold text-ink tabular-nums">{formatINR(row.closing)}</span>
                          {row.posClose && <span className="text-[11.5px] text-ash">POS closed, counted {formatINR(row.posClose.countedCash)}</span>}
                        </span>
                      </Td>
                      <Td>
                        <span className="flex flex-wrap items-center gap-2">
                          {row.statement ? (row.statement.difference === 0 ? <StatusPill tone="ok">Matched</StatusPill> : <StatusPill tone="warn">{formatINR(row.statement.difference)} off</StatusPill>) : <Badge>Not checked</Badge>}
                          <Button size="sm" variant="secondary" onClick={() => setChecking(row)}>
                            {row.statement ? "Recheck" : "Check"}
                          </Button>
                        </span>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              icon={ReceiptText}
              title={`Entries on ${formatDate(date)}`}
              description={`${book.entries.length} ${book.entries.length === 1 ? "entry" : "entries"}`}
              action={<ToolbarExport onExport={exportCsv} />}
            />
            {!book.entries.length ? (
              <EmptyState icon={ReceiptText} title="Nothing recorded this day" description="Entries for this day show here." />
            ) : (
              <Table minWidth={820}>
                <thead>
                  <tr>
                    <Th>Entry</Th>
                    <Th>Category</Th>
                    <Th>Account</Th>
                    <Th align="right">Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {book.entries.map((entry) => (
                    <Tr key={entry.id} className={entry.status === "void" ? "cursor-pointer opacity-60" : "cursor-pointer"} onClick={() => router.push(`/transactions/${entry.id}`)}>
                      <Td>
                        <span className="grid leading-tight">
                          <span className={`font-semibold text-ink ${entry.status === "void" ? "line-through" : ""}`}>{entry.party || entry.note || ENTRY_KIND[entry.kind].label}</span>
                          <span className="text-[12px] text-ash">
                            <span className="font-mono">{entry.number}</span>
                            {entry.status === "void" && <Badge tone="risk" className="ml-1.5">Voided</Badge>}
                          </span>
                        </span>
                      </Td>
                      <Td>{entry.category?.name ?? <span className="text-ash">Transfer</span>}</Td>
                      <Td>{accountsOf(entry)}</Td>
                      <Td align="right">
                        <Amount kind={entry.kind} amount={entry.amount} className={entry.status === "void" ? "line-through" : undefined} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}

      <Modal open={checking !== null} onClose={() => setChecking(null)} title={checking ? `Check ${checking.account.name}` : ""} description={`Compare the books with the ${checking?.account.kind === "cash" ? "drawer" : "bank statement"} for ${formatDate(date)}.`}>
        {checking && (
          <CheckForm
            row={checking}
            date={date}
            onCancel={() => setChecking(null)}
            onSaved={() => {
              setChecking(null);
              day.reload();
            }}
          />
        )}
      </Modal>
      <EntryModal
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          day.reload();
        }}
      />
    </div>
  );
}
