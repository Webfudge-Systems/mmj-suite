"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HandCoins, Plus, Users, Wallet } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Alert, Badge, Button, Card, EmptyState, KpiCard, PageHeader, ResultsCount, Spinner, Table, Tabs, Td, Th, ToolbarActions, ToolbarButton, ToolbarExport, ToolbarSearch, Tr } from "@webfudge/ui";
import type { Employee } from "@webfudge/utils/api";
import { downloadCsv } from "@webfudge/utils/csv";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { EmployeeModal, initialsOf } from "@/components/employees";
import { useResource } from "@/lib/api";
import { monthName } from "@/lib/period";

type View = "active" | "left";

export default function EmployeesPage() {
  const router = useRouter();
  const { hasRole } = useAuth();
  const allowed = hasRole("owner", "accountant");
  const [view, setView] = useState<View>("active");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const employees = useResource<{ data: Employee[]; meta: { currentMonth: string; payroll: number; advanceOutstanding: number } }>(allowed ? "/books/employees" : null);

  if (!allowed) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Employees" />
        <Alert tone="warn">Only the owner or the accountant can see salaries.</Alert>
      </div>
    );
  }

  const all = employees.data?.data ?? [];
  const meta = employees.data?.meta;
  const active = all.filter((employee) => employee.isActive);
  const left = all.filter((employee) => !employee.isActive);
  const inView = view === "active" ? active : left;
  const needle = q.trim().toLowerCase();
  const rows = inView.filter((employee) => !needle || [employee.name, employee.role, employee.phone, employee.branch?.name].some((value) => value?.toLowerCase().includes(needle)));
  const withAdvance = active.filter((employee) => (employee.advanceOutstanding ?? 0) > 0).length;

  function exportCsv() {
    downloadCsv(`employees-${new Date().toISOString().slice(0, 10)}`, [
      ["Name", "Role", "Mobile", "Branch", "Monthly salary", "Advance outstanding", "Last paid month", "Joined", "Status"],
      ...rows.map((employee) => [employee.name, employee.role, employee.phone, employee.branch?.name, employee.monthlySalary, employee.advanceOutstanding, employee.lastPaidMonth, employee.joinedOn, employee.isActive ? "Working" : "Left"]),
    ]);
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Employees"
        description="Everyone you pay a monthly salary, with what they earn and any advance still to be taken back."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            Add employee
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Working" value={employees.data ? active.length : "–"} icon={Users} tone="navy" subtitle={left.length ? `${left.length} have left` : "Everyone on the team"} />
        <KpiCard compact title="Monthly payroll" value={meta ? formatINR(meta.payroll) : "–"} icon={Wallet} tone="gold" subtitle="Base salaries of those working" />
        <KpiCard compact title="Advance to take back" value={meta ? formatINR(meta.advanceOutstanding) : "–"} icon={HandCoins} tone={meta && meta.advanceOutstanding > 0 ? "warn" : "ok"} subtitle={withAdvance ? `With ${withAdvance} ${withAdvance === 1 ? "person" : "people"}` : "Nothing outstanding"} />
        <KpiCard compact title="This month" value={meta ? monthName(meta.currentMonth) : "–"} icon={Wallet} subtitle="Pay slips are on Salaries" />
      </div>

      <Tabs<View>
        label="Employees"
        active={view}
        onChange={setView}
        tabs={[
          { key: "active", label: "Working", count: active.length },
          { key: "left", label: "Left", count: left.length },
        ]}
        actions={
          <ToolbarActions>
            <ToolbarSearch value={q} onChange={setQ} placeholder="Name, role or mobile…" />
            <ToolbarExport onExport={exportCsv} />
            <ToolbarButton icon={Plus} label="Add employee" active onClick={() => setAdding(true)} />
          </ToolbarActions>
        }
      />
      {employees.data && <ResultsCount shown={rows.length} total={inView.length} noun="employee" />}

      <Card className="overflow-hidden">
        {employees.loading && !employees.data ? (
          <div className="grid place-items-center p-10 text-navy">
            <Spinner />
          </div>
        ) : employees.error ? (
          <p className="p-5 text-[13px] text-risk">{employees.error}</p>
        ) : !rows.length ? (
          <EmptyState
            icon={Users}
            title={q ? "No one matches" : view === "left" ? "No one has left" : "No employees yet"}
            description={q ? "Try another name." : "Add the people you pay a salary to. Then make their pay slips each month."}
            action={
              !q &&
              view === "active" && (
                <Button onClick={() => setAdding(true)}>
                  <Plus className="size-4" aria-hidden />
                  Add employee
                </Button>
              )
            }
          />
        ) : (
          <Table minWidth={900}>
            <thead>
              <tr>
                <Th>Employee</Th>
                <Th>Branch</Th>
                <Th align="right">Monthly salary</Th>
                <Th align="right">Advance to take back</Th>
                <Th>Last paid</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((employee) => (
                <Tr key={employee.id} className="cursor-pointer" onClick={() => router.push(`/employees/${employee.id}`)}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy-soft text-[12px] font-bold text-navy" aria-hidden>
                        {initialsOf(employee.name)}
                      </span>
                      <Link href={`/employees/${employee.id}`} className="grid leading-tight" onClick={(event) => event.stopPropagation()}>
                        <span className="font-semibold text-ink hover:underline">
                          {employee.name}
                          {employee.staff && <Badge tone="navy" className="ml-2">Has login</Badge>}
                        </span>
                        <span className="text-[12px] text-ash">{[employee.role, employee.phone].filter(Boolean).join(" · ") || "—"}</span>
                      </Link>
                    </span>
                  </Td>
                  <Td>{employee.branch?.name ?? <span className="text-ash">—</span>}</Td>
                  <Td align="right" className="font-semibold text-ink tabular-nums">
                    {formatINR(employee.monthlySalary)}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {(employee.advanceOutstanding ?? 0) > 0 ? <Badge tone="warn">{formatINR(employee.advanceOutstanding ?? 0)}</Badge> : <span className="text-ash">—</span>}
                  </Td>
                  <Td>{employee.lastPaidMonth ? monthName(employee.lastPaidMonth) : <span className="text-ash">Not paid yet{employee.joinedOn ? ` · joined ${formatDate(employee.joinedOn)}` : ""}</span>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <EmployeeModal
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={(employee) => {
          setAdding(false);
          router.push(`/employees/${employee.id}`);
        }}
      />
    </div>
  );
}
