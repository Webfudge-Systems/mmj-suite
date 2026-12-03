"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Scale } from "lucide-react";
import { Card, EmptyState, Input, KpiCard, PageHeader, ResultsCount, Spinner, Table, Tabs, Td, Th, ToolbarActions, ToolbarExport, ToolbarFilter, Tr } from "@webfudge/ui";
import type { BookAccount, CategoryReportRow, MonthlyReportRow } from "@webfudge/utils/api";
import { downloadCsv } from "@webfudge/utils/csv";
import { formatINR } from "@webfudge/utils/formatters";
import { todayIso } from "@/components/books";
import { useResource } from "@/lib/api";
import { PERIODS, monthName, rangeOf } from "@/lib/period";

type View = "category" | "monthly";

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  return (
    <span className="block h-1.5 w-full min-w-24 overflow-hidden rounded-full bg-gray-100" aria-hidden>
      <span className={`block h-full rounded-full ${tone}`} style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </span>
  );
}

function ByCategory() {
  const [filters, setFilters] = useState<Record<string, string>>({ period: "month" });
  const accounts = useResource<{ data: BookAccount[] }>("/books/accounts");
  const range = rangeOf(filters.period ?? "") ?? { from: "2000-01-01", to: todayIso() };
  const params = new URLSearchParams({ from: range.from, to: range.to });
  if (filters.accountId) params.set("accountId", filters.accountId);
  const report = useResource<{ data: CategoryReportRow[]; meta: { from: string; to: string; totals: { in: number; out: number; count: number } } }>(`/books/reports/categories?${params}`);
  const rows = report.data?.data ?? [];
  const totals = report.data?.meta.totals;
  const maxOut = Math.max(0, ...rows.map((row) => row.out));
  const maxIn = Math.max(0, ...rows.map((row) => row.in));

  function exportCsv() {
    downloadCsv(`by-category-${range.from}-to-${range.to}`, [["Category", "Entries", "Money in", "Money out"], ...rows.map((row) => [row.category.name, row.count, row.in, row.out])]);
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Money in" value={totals ? formatINR(totals.in) : "–"} icon={ArrowDownLeft} tone="ok" subtitle="Not counting transfers" />
        <KpiCard compact title="Money out" value={totals ? formatINR(totals.out) : "–"} icon={ArrowUpRight} tone="risk" subtitle="Not counting transfers" />
        <KpiCard compact title="Net" value={totals ? formatINR(totals.in - totals.out) : "–"} icon={Scale} tone="navy" subtitle="In minus out" />
        <KpiCard compact title="Entries" value={totals ? totals.count : "–"} icon={CalendarDays} tone="gold" subtitle={`${range.from} to ${range.to}`} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {report.data ? <ResultsCount shown={rows.length} total={rows.length} noun="category" /> : <span />}
        <ToolbarActions>
          <ToolbarFilter
            groups={[
              { key: "period", label: "Period", options: PERIODS },
              { key: "accountId", label: "Account", options: (accounts.data?.data ?? []).map((account) => ({ value: String(account.id), label: account.name })) },
            ]}
            value={filters}
            onChange={setFilters}
          />
          <ToolbarExport onExport={exportCsv} />
        </ToolbarActions>
      </div>
      <Card className="overflow-hidden">
        {report.loading && !report.data ? (
          <div className="grid place-items-center p-10 text-navy">
            <Spinner />
          </div>
        ) : report.error ? (
          <p className="p-5 text-[13px] text-risk">{report.error}</p>
        ) : !rows.length ? (
          <EmptyState icon={Scale} title="Nothing in this period" description="Choose a longer period in the filter." />
        ) : (
          <Table minWidth={760}>
            <thead>
              <tr>
                <Th>Category</Th>
                <Th align="right">Entries</Th>
                <Th>Money in</Th>
                <Th>Money out</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr key={row.category.name}>
                  <Td className="font-semibold text-ink">{row.category.name}</Td>
                  <Td align="right" className="tabular-nums">
                    {row.count}
                  </Td>
                  <Td>
                    {row.in > 0 ? (
                      <span className="grid gap-1">
                        <span className="font-semibold text-ok tabular-nums">{formatINR(row.in)}</span>
                        <Bar value={row.in} max={maxIn} tone="bg-ok" />
                      </span>
                    ) : (
                      <span className="text-ash">—</span>
                    )}
                  </Td>
                  <Td>
                    {row.out > 0 ? (
                      <span className="grid gap-1">
                        <span className="font-semibold text-risk tabular-nums">{formatINR(row.out)}</span>
                        <Bar value={row.out} max={maxOut} tone="bg-risk" />
                      </span>
                    ) : (
                      <span className="text-ash">—</span>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

function Monthly() {
  const [year, setYear] = useState(() => todayIso().slice(0, 4));
  const report = useResource<{ data: MonthlyReportRow[]; meta: { year: string; totals: { in: number; out: number } } }>(/^\d{4}$/.test(year) ? `/books/reports/monthly?year=${year}` : null);
  const rows = report.data?.data ?? [];
  const totals = report.data?.meta.totals;
  const maxFlow = Math.max(0, ...rows.map((row) => Math.max(row.in, row.out)));
  const posTotal = rows.reduce((sum, row) => sum + row.pos, 0);

  function exportCsv() {
    downloadCsv(`monthly-${year}`, [["Month", "Entries", "Money in", "Money out", "Net", "Of which POS counter"], ...rows.map((row) => [monthName(row.month), row.count, row.in, row.out, row.net, row.pos])]);
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Money in" value={totals ? formatINR(totals.in) : "–"} icon={ArrowDownLeft} tone="ok" subtitle={`In ${year}`} />
        <KpiCard compact title="Money out" value={totals ? formatINR(totals.out) : "–"} icon={ArrowUpRight} tone="risk" subtitle={`In ${year}`} />
        <KpiCard compact title="Net" value={totals ? formatINR(totals.in - totals.out) : "–"} icon={Scale} tone="navy" subtitle="In minus out" />
        <KpiCard compact title="From the POS counter" value={report.data ? formatINR(posTotal) : "–"} icon={CalendarDays} tone="gold" subtitle="Cash brought in at day close" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          Year
          <Input inputMode="numeric" maxLength={4} value={year} onChange={(event) => setYear(event.target.value.replace(/\D/g, ""))} className="h-9 w-24 tabular-nums" aria-label="Year" />
        </label>
        <ToolbarExport onExport={exportCsv} />
      </div>
      <Card className="overflow-hidden">
        {report.loading && !report.data ? (
          <div className="grid place-items-center p-10 text-navy">
            <Spinner />
          </div>
        ) : report.error ? (
          <p className="p-5 text-[13px] text-risk">{report.error}</p>
        ) : (
          <Table minWidth={820}>
            <thead>
              <tr>
                <Th>Month</Th>
                <Th align="right">Entries</Th>
                <Th>Money in</Th>
                <Th>Money out</Th>
                <Th align="right">Net</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr key={row.month}>
                  <Td className="font-semibold text-ink">{monthName(row.month)}</Td>
                  <Td align="right" className="tabular-nums">
                    {row.count || "—"}
                  </Td>
                  <Td>
                    {row.in > 0 ? (
                      <span className="grid gap-1">
                        <span className="font-semibold text-ok tabular-nums">{formatINR(row.in)}</span>
                        <Bar value={row.in} max={maxFlow} tone="bg-ok" />
                      </span>
                    ) : (
                      <span className="text-ash">—</span>
                    )}
                  </Td>
                  <Td>
                    {row.out > 0 ? (
                      <span className="grid gap-1">
                        <span className="font-semibold text-risk tabular-nums">{formatINR(row.out)}</span>
                        <Bar value={row.out} max={maxFlow} tone="bg-risk" />
                      </span>
                    ) : (
                      <span className="text-ash">—</span>
                    )}
                  </Td>
                  <Td align="right" className={`font-bold tabular-nums ${row.net < 0 ? "text-risk" : "text-ink"}`}>
                    {row.count ? formatINR(row.net) : "—"}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

export default function ReportsPage() {
  const [view, setView] = useState<View>("category");
  return (
    <div className="grid gap-6">
      <PageHeader title="Reports" description="Where the money came from and where it went. Transfers between your own accounts are left out." />
      <Tabs<View>
        label="Reports"
        active={view}
        onChange={setView}
        tabs={[
          { key: "category", label: "By category" },
          { key: "monthly", label: "Month by month" },
        ]}
      />
      {view === "category" ? <ByCategory /> : <Monthly />}
    </div>
  );
}
