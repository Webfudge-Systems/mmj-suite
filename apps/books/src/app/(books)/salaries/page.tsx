"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FilePlus2, HandCoins, Receipt, Wallet } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Alert, Button, Card, EmptyState, Input, KpiCard, PageHeader, ResultsCount, Spinner, StatusPill, Table, Tabs, Td, Th, ToolbarActions, ToolbarExport, ToolbarSearch, Tr } from "@webfudge/ui";
import type { Page, Payslip, PayslipSummary } from "@webfudge/utils/api";
import { downloadCsv } from "@webfudge/utils/csv";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { initialsOf } from "@/components/employees";
import { todayIso } from "@/components/books";
import { errorMessage, useApi, useResource } from "@/lib/api";
import { monthName } from "@/lib/period";

type View = "all" | "draft" | "paid";

export default function SalariesPage() {
  const router = useRouter();
  const api = useApi();
  const { hasRole } = useAuth();
  const allowed = hasRole("owner", "accountant");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slips = useResource<Page<Payslip> & { meta: { summary: PayslipSummary } }>(allowed ? `/books/payslips?month=${month}&pageSize=200` : null);

  if (!allowed) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Salaries" />
        <Alert tone="warn">Only the owner or the accountant can see salaries.</Alert>
      </div>
    );
  }

  const all = slips.data?.data ?? [];
  const summary = slips.data?.meta.summary;
  const drafts = all.filter((slip) => slip.status === "draft");
  const paid = all.filter((slip) => slip.status === "paid");
  const inView = view === "draft" ? drafts : view === "paid" ? paid : all;
  const needle = q.trim().toLowerCase();
  const rows = inView.filter((slip) => !needle || [slip.employeeName, slip.employeeRole, slip.number].some((value) => value?.toLowerCase().includes(needle)));

  async function generate() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post<{ data: { made: number; skipped: number } }>("/books/payslips/generate", { month });
      setNotice(data.made ? `Made ${data.made} ${data.made === 1 ? "slip" : "slips"} for ${monthName(month)}. Open each to add bonuses or deductions, then pay it.` : `Every working employee already has a slip for ${monthName(month)}.`);
      slips.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    downloadCsv(`salaries-${month}`, [
      ["Slip", "Month", "Employee", "Role", "Earnings", "Deductions", "Net pay", "Status", "Paid on", "Paid from"],
      ...rows.map((slip) => [slip.number, slip.month, slip.employeeName, slip.employeeRole, slip.gross, slip.totalDeductions, slip.net, slip.status === "paid" ? "Paid" : "Draft", slip.paidOn, slip.paidFrom?.name]),
    ]);
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Salaries"
        description="Each month's pay slips. Make them for everyone, add bonuses and deductions, then pay from an account and print."
        actions={
          <Button loading={busy} onClick={generate}>
            <FilePlus2 className="size-4" aria-hidden />
            Make slips for {monthName(month).split(" ")[0]}
          </Button>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <label className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          Month
          <Input type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} className="h-9 w-44" aria-label="Month" />
        </label>
        <span className="text-[13px] text-ash">{monthName(month)}</span>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Pay slips" value={summary ? summary.count : "–"} icon={Receipt} tone="navy" subtitle={summary ? `${summary.drafts} still to pay` : " "} />
        <KpiCard compact title="Earnings" value={summary ? formatINR(summary.gross) : "–"} icon={Wallet} tone="gold" subtitle="Before deductions" />
        <KpiCard compact title="Advances & fines taken" value={summary ? formatINR(summary.deductions) : "–"} icon={HandCoins} subtitle="Deducted from salaries" />
        <KpiCard compact title="Net paid" value={summary ? formatINR(summary.paidNet) : "–"} icon={CheckCircle2} tone="ok" subtitle={summary ? `of ${formatINR(summary.net)} payable` : " "} />
      </div>

      {notice && <Alert tone="ok">{notice}</Alert>}
      {error && <Alert tone="risk">{error}</Alert>}

      <Tabs<View>
        label="Pay slips"
        active={view}
        onChange={setView}
        tabs={[
          { key: "all", label: "All", count: all.length },
          { key: "draft", label: "To pay", count: drafts.length },
          { key: "paid", label: "Paid", count: paid.length },
        ]}
        actions={
          <ToolbarActions>
            <ToolbarSearch value={q} onChange={setQ} placeholder="Name, role or slip number…" />
            <ToolbarExport onExport={exportCsv} />
          </ToolbarActions>
        }
      />
      {slips.data && <ResultsCount shown={rows.length} total={inView.length} noun="slip" />}

      <Card className="overflow-hidden">
        {slips.loading && !slips.data ? (
          <div className="grid place-items-center p-10 text-navy">
            <Spinner />
          </div>
        ) : slips.error ? (
          <p className="p-5 text-[13px] text-risk">{slips.error}</p>
        ) : !rows.length ? (
          <EmptyState
            icon={Receipt}
            title={q ? "No slip matches" : `No pay slips for ${monthName(month)}`}
            description={q ? "Try another name." : "Make slips for everyone with the button above. Add employees first on the Employees page."}
            action={
              !q && (
                <Link href="/employees" className="text-[13px] font-semibold text-navy hover:underline">
                  Go to Employees
                </Link>
              )
            }
          />
        ) : (
          <Table minWidth={900}>
            <thead>
              <tr>
                <Th>Employee</Th>
                <Th>Slip</Th>
                <Th align="right">Earnings</Th>
                <Th align="right">Deductions</Th>
                <Th align="right">Net pay</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((slip) => (
                <Tr key={slip.id} className="cursor-pointer" onClick={() => router.push(`/salaries/${slip.id}`)}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy-soft text-[12px] font-bold text-navy" aria-hidden>
                        {initialsOf(slip.employeeName)}
                      </span>
                      <span className="grid leading-tight">
                        <span className="font-semibold text-ink">{slip.employeeName}</span>
                        <span className="text-[12px] text-ash">{slip.employeeRole ?? "—"}</span>
                      </span>
                    </span>
                  </Td>
                  <Td>
                    <Link href={`/salaries/${slip.id}`} className="font-mono text-[13px] hover:underline" onClick={(event) => event.stopPropagation()}>
                      {slip.number}
                    </Link>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {formatINR(slip.gross)}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {slip.totalDeductions ? `−${formatINR(slip.totalDeductions)}` : "—"}
                  </Td>
                  <Td align="right" className="font-bold text-ink tabular-nums">
                    {formatINR(slip.net)}
                  </Td>
                  <Td>
                    {slip.status === "paid" ? (
                      <span className="grid gap-0.5 leading-tight">
                        <span className="justify-self-start">
                          <StatusPill tone="ok">Paid</StatusPill>
                        </span>
                        <span className="text-[11.5px] text-ash">
                          {slip.paidOn ? formatDate(slip.paidOn) : ""}
                          {slip.paidFrom ? ` · ${slip.paidFrom.name}` : ""}
                        </span>
                      </span>
                    ) : (
                      <StatusPill tone="warn">To pay</StatusPill>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
