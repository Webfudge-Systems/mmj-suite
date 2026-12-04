"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, FilePlus2, HandCoins, Pencil, Phone, ReceiptText, Store, UserRound, Wallet } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { STAFF_ROLES, type StaffRole } from "@webfudge/config";
import { Alert, Badge, Button, Card, CardBody, CardHeader, CopyText, DetailHero, EmptyState, Field, HeroFact, InfoGrid, InfoRow, Input, KpiCard, Modal, PageHeader, Spinner, StatusPill, Table, Tabs, Td, Th, Tr } from "@webfudge/ui";
import type { EmployeeDetail, Payslip } from "@webfudge/utils/api";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { Amount, todayIso } from "@/components/books";
import { AdvanceModal, EmployeeModal } from "@/components/employees";
import { errorMessage, useApi, useResource } from "@/lib/api";
import { monthName } from "@/lib/period";

type Tab = "slips" | "advances" | "details";

export default function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const api = useApi();
  const { hasRole } = useAuth();
  const allowed = hasRole("owner", "accountant");
  const { data, error, loading, reload } = useResource<{ data: EmployeeDetail }>(allowed ? `/books/employees/${id}` : null);
  const employee = data?.data;
  const [tab, setTab] = useState<Tab>("slips");
  const [editing, setEditing] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [making, setMaking] = useState(false);
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [slipError, setSlipError] = useState<string | null>(null);

  if (!allowed) return <Alert tone="warn">Only the owner or the accountant can see salaries.</Alert>;
  if (loading && !employee) return <Spinner className="text-navy" />;
  if (error || !employee) return <p className="text-sm text-risk">{error ?? "Employee not found."}</p>;

  async function makeSlip() {
    setBusy(true);
    setSlipError(null);
    try {
      const { data: slip } = await api.post<{ data: Payslip }>("/books/payslips", { employeeId: employee?.id, month });
      router.push(`/salaries/${slip.id}`);
    } catch (cause) {
      setSlipError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title={
          <CopyText value={employee.name} label="Copy name">
            {employee.name}
          </CopyText>
        }
        description={[employee.role, employee.branch?.name].filter(Boolean).join(" at ") || "Employee"}
        actions={
          <>
            {employee.isActive && (
              <Button onClick={() => setMaking(true)}>
                <FilePlus2 className="size-4" aria-hidden />
                New pay slip
              </Button>
            )}
            <Button variant="secondary" onClick={() => setAdvancing(true)}>
              <HandCoins className="size-4" aria-hidden />
              Give advance
            </Button>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" aria-hidden />
              Edit
            </Button>
          </>
        }
      />

      <DetailHero
        icon={UserRound}
        title={employee.name}
        badges={
          <>
            <StatusPill tone={employee.isActive ? "ok" : "neutral"}>{employee.isActive ? "Working" : "Left"}</StatusPill>
            {employee.staff && <StatusPill tone="navy">Has an app login</StatusPill>}
          </>
        }
        meta={
          <>
            {employee.role && <HeroFact icon={UserRound}>{employee.role}</HeroFact>}
            {employee.phone && <HeroFact icon={Phone}>{employee.phone}</HeroFact>}
            {employee.branch && <HeroFact icon={Store}>{employee.branch.name}</HeroFact>}
            {employee.joinedOn && <HeroFact icon={CalendarClock}>Joined {formatDate(employee.joinedOn)}</HeroFact>}
          </>
        }
        stat={{ label: "Monthly salary", value: formatINR(employee.monthlySalary), note: employee.advanceOutstanding > 0 ? `${formatINR(employee.advanceOutstanding)} advance to take back` : "No advance outstanding" }}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Monthly salary" value={formatINR(employee.monthlySalary)} icon={Wallet} tone="navy" subtitle="Base, before deductions" />
        <KpiCard compact title="Advance given" value={formatINR(employee.advanceGiven)} icon={HandCoins} tone="gold" subtitle={`${employee.advances.filter((entry) => entry.status === "posted").length} advances`} />
        <KpiCard compact title="Taken back" value={formatINR(employee.advanceRecovered)} icon={ReceiptText} tone="ok" subtitle="On paid pay slips" />
        <KpiCard compact title="Still to take back" value={formatINR(employee.advanceOutstanding)} icon={HandCoins} tone={employee.advanceOutstanding > 0 ? "warn" : "ok"} subtitle={employee.advanceOutstanding > 0 ? "Deduct it on a pay slip" : "All settled"} />
      </div>

      <Tabs<Tab>
        label="Employee sections"
        variant="pill"
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "slips", label: "Pay slips", count: employee.payslips.length },
          { key: "advances", label: "Advances", count: employee.advances.filter((entry) => entry.status === "posted").length },
          { key: "details", label: "Details" },
        ]}
      />

      {tab === "slips" && (
        <Card className="overflow-hidden">
          <CardHeader title="Pay slips" description="One for each month. Open a slip to change it, pay it and print it." />
          {!employee.payslips.length ? (
            <EmptyState icon={ReceiptText} title="No pay slips yet" description="Make the first one for a month." />
          ) : (
            <Table minWidth={720}>
              <thead>
                <tr>
                  <Th>Month</Th>
                  <Th>Slip</Th>
                  <Th align="right">Earnings</Th>
                  <Th align="right">Deductions</Th>
                  <Th align="right">Net pay</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {employee.payslips.map((slip) => (
                  <Tr key={slip.id} className="cursor-pointer" onClick={() => router.push(`/salaries/${slip.id}`)}>
                    <Td className="font-semibold text-ink">{monthName(slip.month)}</Td>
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
                    <Td align="right" className="font-semibold text-ink tabular-nums">
                      {formatINR(slip.net)}
                    </Td>
                    <Td>{slip.status === "paid" ? <StatusPill tone="ok">Paid {slip.paidOn ? formatDate(slip.paidOn) : ""}</StatusPill> : <StatusPill tone="warn">Draft</StatusPill>}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "advances" && (
        <Card className="overflow-hidden">
          <CardHeader title="Advances" description="Money given ahead of salary." action={<Button size="sm" onClick={() => setAdvancing(true)}>Give advance</Button>} />
          {!employee.advances.length ? (
            <EmptyState icon={HandCoins} title="No advances" description="Advances you give show here." />
          ) : (
            <Table minWidth={640}>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Entry</Th>
                  <Th>Paid from</Th>
                  <Th align="right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {employee.advances.map((entry) => (
                  <Tr key={entry.id} className={entry.status === "void" ? "cursor-pointer opacity-60" : "cursor-pointer"} onClick={() => router.push(`/transactions/${entry.id}`)}>
                    <Td className="whitespace-nowrap">{formatDate(entry.date)}</Td>
                    <Td>
                      <span className="grid leading-tight">
                        <span className="font-semibold text-ink">{entry.note ?? "Advance"}</span>
                        <span className="text-[12px] text-ash">
                          <span className="font-mono">{entry.number}</span>
                          {entry.status === "void" && <Badge tone="risk" className="ml-1.5">Voided</Badge>}
                        </span>
                      </span>
                    </Td>
                    <Td>{entry.account?.name}</Td>
                    <Td align="right">
                      <Amount kind="out" amount={entry.amount} className={entry.status === "void" ? "line-through" : undefined} />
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
              <InfoRow label="Name">{employee.name}</InfoRow>
              <InfoRow label="App login">{employee.staff ? `${employee.staff.username}, ${STAFF_ROLES[employee.staff.staffRole as StaffRole]?.label ?? employee.staff.staffRole}${employee.staff.blocked ? " (blocked)" : ""}` : "None, paid only"}</InfoRow>
              <InfoRow label="Role">{employee.role}</InfoRow>
              <InfoRow label="Mobile">{employee.phone}</InfoRow>
              <InfoRow label="Branch">{employee.branch?.name}</InfoRow>
              <InfoRow label="Monthly salary">{formatINR(employee.monthlySalary)}</InfoRow>
              <InfoRow label="Joined">{employee.joinedOn && formatDate(employee.joinedOn)}</InfoRow>
              <InfoRow label="Left">{employee.leftOn && formatDate(employee.leftOn)}</InfoRow>
              <InfoRow label="Status">{employee.isActive ? "Working" : "Left"}</InfoRow>
            </InfoGrid>
            {employee.bankDetails && (
              <div className="grid gap-1">
                <span className="text-[12px] font-semibold text-ash">Bank or UPI</span>
                <p className="rounded-lg bg-gray-50 p-3 text-sm whitespace-pre-line text-ink">{employee.bankDetails}</p>
              </div>
            )}
            {employee.notes && <p className="rounded-lg bg-gray-50 p-3 text-sm whitespace-pre-line text-ink">{employee.notes}</p>}
          </CardBody>
        </Card>
      )}

      <EmployeeModal
        open={editing}
        onClose={() => setEditing(false)}
        employee={employee}
        onSaved={() => {
          setEditing(false);
          reload();
        }}
      />
      <AdvanceModal
        open={advancing}
        onClose={() => setAdvancing(false)}
        employee={employee}
        onSaved={() => {
          setAdvancing(false);
          setTab("advances");
          reload();
        }}
      />
      <Modal open={making} onClose={() => setMaking(false)} title={`Pay slip for ${employee.name}`} description="Choose the month. You can add bonuses and deductions on the slip.">
        <div className="grid gap-4">
          <Field label="Month" htmlFor="slip-month">
            <Input id="slip-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </Field>
          {slipError && <Alert tone="risk">{slipError}</Alert>}
          <div className="flex gap-2 border-t border-gray-100 pt-4">
            <Button loading={busy} disabled={!/^\d{4}-\d{2}$/.test(month)} onClick={makeSlip}>
              Make the slip
            </Button>
            <Button variant="ghost" onClick={() => setMaking(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
