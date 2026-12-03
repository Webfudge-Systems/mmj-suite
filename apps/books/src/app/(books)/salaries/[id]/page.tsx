"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, HandCoins, Landmark, Plus, Printer, Receipt, Save, Trash2, Undo2, UserRound, Wallet } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Alert, Button, Card, CardBody, CardHeader, CopyText, DetailHero, Field, HeroFact, Input, KpiCard, MissingHints, PageHeader, PrintPreview, Select, Spinner, StatusPill } from "@webfudge/ui";
import type { BookAccount, PayslipDetail, SlipDeduction } from "@webfudge/utils/api";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { todayIso } from "@/components/books";
import { PaySlipSheet } from "@/components/pay-slip";
import { errorMessage, useApi, useResource } from "@/lib/api";
import { monthName } from "@/lib/period";

type Row = { key: number; label: string; amount: string; kind: SlipDeduction["kind"] };
let keys = 1;
const row = (label = "", amount = "", kind: SlipDeduction["kind"] = "other"): Row => ({ key: keys++, label, amount, kind });

/** Change a draft slip: days present, extra earnings, deductions. The totals update as you type. */
function SlipEditor({ slip, onSaved }: { slip: PayslipDetail; onSaved: () => void }) {
  const api = useApi();
  const total = slip.daysInMonth ?? 30;
  const [days, setDays] = useState(String(slip.daysPresent ?? total));
  const [earnings, setEarnings] = useState<Row[]>(() => slip.earnings.slice(1).map((line) => row(line.label, String(line.amount))));
  const [deductions, setDeductions] = useState<Row[]>(() => slip.deductions.map((line) => row(line.label, String(line.amount), line.kind)));
  const [note, setNote] = useState(slip.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const present = Number(days);
  const basic = Math.round(((slip.baseSalary * (Number.isFinite(present) ? present : 0)) / total) * 100) / 100;
  const sum = (rows: Row[]) => Math.round(rows.reduce((acc, line) => acc + (Number(line.amount) || 0), 0) * 100) / 100;
  const gross = Math.round((basic + sum(earnings)) * 100) / 100;
  const cut = sum(deductions);
  const advanceAsked = sum(deductions.filter((line) => line.kind === "advance"));
  const missing = [
    !(present >= 0 && present <= total) && `Days present must be between 0 and ${total}.`,
    cut > gross && "The deductions are more than the earnings.",
    advanceAsked > slip.advanceOutstanding + 0.005 && `Only ${formatINR(slip.advanceOutstanding)} of advance is left to take back.`,
    [...earnings, ...deductions].some((line) => (line.label.trim() === "") !== (line.amount.trim() === "")) && "Give every line a name and an amount.",
  ];

  async function save() {
    setBusy(true);
    setError(null);
    const lines = (rows: Row[]) => rows.filter((line) => line.label.trim() && Number(line.amount) > 0).map((line) => ({ label: line.label.trim(), amount: Number(line.amount), kind: line.kind }));
    try {
      await api.put(`/books/payslips/${slip.id}`, { daysPresent: present, earnings: lines(earnings), deductions: lines(deductions), note });
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const editor = (rows: Row[], set: (rows: Row[]) => void, kind: "earning" | "deduction") => (
    <div className="grid gap-2">
      {rows.map((line) => (
        <div key={line.key} className={`grid gap-2 ${kind === "deduction" ? "sm:grid-cols-[1fr_130px_130px_auto]" : "sm:grid-cols-[1fr_130px_auto]"}`}>
          <Input aria-label="Name" placeholder={kind === "earning" ? "Like festival bonus" : "Like advance, late fine"} value={line.label} onChange={(event) => set(rows.map((entry) => (entry.key === line.key ? { ...entry, label: event.target.value } : entry)))} />
          {kind === "deduction" && (
            <Select aria-label="Kind" value={line.kind} onChange={(event) => set(rows.map((entry) => (entry.key === line.key ? { ...entry, kind: event.target.value as Row["kind"] } : entry)))}>
              <option value="advance">Advance</option>
              <option value="fine">Fine</option>
              <option value="other">Other</option>
            </Select>
          )}
          <Input aria-label="Amount" inputMode="decimal" placeholder="₹" value={line.amount} onChange={(event) => set(rows.map((entry) => (entry.key === line.key ? { ...entry, amount: event.target.value.replace(/[^\d.]/g, "") } : entry)))} className="tabular-nums" />
          <button type="button" className="rounded-md p-2 text-ash hover:bg-risk/10 hover:text-risk" onClick={() => set(rows.filter((entry) => entry.key !== line.key))} aria-label="Remove line">
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => set([...rows, row("", "", kind === "deduction" && slip.advanceOutstanding > 0 && !rows.some((entry) => entry.kind === "advance") ? "advance" : "other")])}>
        <Plus className="size-4" aria-hidden />
        {kind === "earning" ? "Add an earning" : "Add a deduction"}
      </Button>
    </div>
  );

  return (
    <Card>
      <CardHeader icon={Receipt} title="Work out the salary" description={`Monthly salary ${formatINR(slip.baseSalary)}. Change the days, add bonuses, take back advances or fines.`} />
      <CardBody className="grid gap-5">
        <Field label={`Days present (of ${total})`} htmlFor="slip-days" hint={days !== String(total) ? `Basic salary for ${days || 0} days: ${formatINR(basic)}` : "Full month: the whole salary is paid."}>
          <Input id="slip-days" inputMode="decimal" value={days} onChange={(event) => setDays(event.target.value.replace(/[^\d.]/g, ""))} className="max-w-40 tabular-nums" />
        </Field>
        <div className="grid gap-2">
          <span className="text-[13px] font-semibold text-ink">Extra earnings</span>
          {editor(earnings, setEarnings, "earning")}
        </div>
        <div className="grid gap-2">
          <span className="text-[13px] font-semibold text-ink">Deductions</span>
          {slip.advanceOutstanding > 0 && <p className="text-[12.5px] text-ash">{formatINR(slip.advanceOutstanding)} of advance is still to be taken back from this employee.</p>}
          {editor(deductions, setDeductions, "deduction")}
        </div>
        <Field label="Note on the slip" htmlFor="slip-note" hint="Optional.">
          <Input id="slip-note" value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        <div className="grid gap-1 rounded-xl bg-navy px-4 py-3 text-white sm:grid-cols-3">
          <span className="grid leading-tight">
            <span className="text-[11.5px] font-semibold tracking-wide text-white/70 uppercase">Earnings</span>
            <span className="text-lg font-bold tabular-nums">{formatINR(gross)}</span>
          </span>
          <span className="grid leading-tight">
            <span className="text-[11.5px] font-semibold tracking-wide text-white/70 uppercase">Deductions</span>
            <span className="text-lg font-bold tabular-nums">−{formatINR(cut)}</span>
          </span>
          <span className="grid leading-tight">
            <span className="text-[11.5px] font-semibold tracking-wide text-white/70 uppercase">Net pay</span>
            <span className="text-lg font-bold tabular-nums">{formatINR(Math.max(0, gross - cut))}</span>
          </span>
        </div>
        {error && <Alert tone="risk">{error}</Alert>}
        <div className="grid gap-2">
          <Button loading={busy} disabled={missing.some(Boolean)} onClick={save} className="justify-self-start">
            <Save className="size-4" aria-hidden />
            Save the slip
          </Button>
          <MissingHints items={missing} />
        </div>
      </CardBody>
    </Card>
  );
}

export default function PayslipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const api = useApi();
  const router = useRouter();
  const { hasRole } = useAuth();
  const allowed = hasRole("owner", "accountant");
  const { data, error, loading, reload } = useResource<{ data: PayslipDetail }>(allowed ? `/books/payslips/${id}` : null);
  const accounts = useResource<{ data: BookAccount[] }>(allowed ? "/books/accounts?active=true" : null);
  const slip = data?.data;
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(todayIso);
  const [busy, setBusy] = useState<"pay" | "undo" | "delete" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!allowed) return <Alert tone="warn">Only the owner or the accountant can see salaries.</Alert>;
  if (loading && !slip) return <Spinner className="text-navy" />;
  if (error || !slip) return <p className="text-sm text-risk">{error ?? "Pay slip not found."}</p>;

  const list = accounts.data?.data ?? [];
  const chosen = accountId || (list.length === 1 ? String(list[0].id) : "");
  const paid = slip.status === "paid";

  async function run(kind: "pay" | "undo" | "delete") {
    if (!slip) return;
    setBusy(kind);
    setActionError(null);
    try {
      if (kind === "pay") await api.post(`/books/payslips/${slip.id}/pay`, { accountId: Number(chosen), date });
      else if (kind === "undo") await api.post(`/books/payslips/${slip.id}/unpay`, { reason: "Payment undone from the pay slip" });
      else {
        await api.delete(`/books/payslips/${slip.id}`);
        router.push("/salaries");
        return;
      }
      reload();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 print:hidden">
        <PageHeader
          title={
            <CopyText value={slip.number} label="Copy slip number">
              <span className="font-mono">{slip.number}</span>
            </CopyText>
          }
          description={`${slip.employeeName}, ${monthName(slip.month)}.`}
          actions={
            <>
              <Button variant="gold" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden />
                Print slip
              </Button>
              {paid ? (
                <Button variant="secondary" loading={busy === "undo"} onClick={() => run("undo")}>
                  <Undo2 className="size-4" aria-hidden />
                  Undo payment
                </Button>
              ) : (
                <Button variant="ghost" loading={busy === "delete"} onClick={() => run("delete")}>
                  <Trash2 className="size-4" aria-hidden />
                  Delete draft
                </Button>
              )}
            </>
          }
        />
        {actionError && <Alert tone="risk">{actionError}</Alert>}

        <DetailHero
          icon={UserRound}
          title={slip.employee ? <Link href={`/employees/${slip.employee.id}`} className="hover:text-navy">{slip.employeeName}</Link> : slip.employeeName}
          badges={
            <>
              <StatusPill tone={paid ? "ok" : "warn"}>{paid ? "Paid" : "Draft, not paid yet"}</StatusPill>
              <StatusPill tone="navy">{monthName(slip.month)}</StatusPill>
            </>
          }
          meta={
            <>
              {slip.employeeRole && <HeroFact icon={UserRound}>{slip.employeeRole}</HeroFact>}
              {slip.daysInMonth && (
                <HeroFact icon={CalendarClock}>
                  {slip.daysPresent ?? slip.daysInMonth} of {slip.daysInMonth} days
                </HeroFact>
              )}
              {paid && slip.paidFrom && <HeroFact icon={Landmark}>Paid from {slip.paidFrom.name}</HeroFact>}
              {paid && slip.paidOn && <HeroFact icon={CheckCircle2}>{formatDate(slip.paidOn)}</HeroFact>}
            </>
          }
          stat={{ label: "Net pay", value: formatINR(slip.net), note: `${formatINR(slip.gross)} earned, ${formatINR(slip.totalDeductions)} taken` }}
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard compact title="Earnings" value={formatINR(slip.gross)} icon={Wallet} tone="gold" subtitle={`${slip.earnings.length} ${slip.earnings.length === 1 ? "line" : "lines"}`} />
          <KpiCard compact title="Deductions" value={formatINR(slip.totalDeductions)} icon={HandCoins} tone={slip.totalDeductions ? "warn" : "ok"} subtitle={slip.deductions.length ? slip.deductions.map((line) => line.label).join(", ") : "None"} />
          <KpiCard compact title="Net pay" value={formatINR(slip.net)} icon={Receipt} tone="navy" subtitle={paid ? "Paid" : "To be paid"} />
          <KpiCard compact title="Advance to take back" value={formatINR(Math.max(0, slip.advanceOutstanding - (paid ? 0 : slip.deductions.filter((line) => line.kind === "advance").reduce((sum, line) => sum + line.amount, 0))))} icon={HandCoins} tone="gold" subtitle={paid ? "After this slip" : "After this slip is paid"} />
        </div>

        {!paid && <SlipEditor key={`${slip.id}-${slip.net}-${slip.totalDeductions}-${slip.daysPresent}`} slip={slip} onSaved={reload} />}

        {!paid && (
          <Card>
            <CardHeader icon={Landmark} title="Pay the salary" description={`Pays ${formatINR(slip.net)} out of an account. It is recorded as money out in Transactions.`} />
            <CardBody className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
              <Field label="Paid from" htmlFor="slip-account">
                <Select id="slip-account" value={chosen} onChange={(event) => setAccountId(event.target.value)}>
                  <option value="">Choose an account</option>
                  {list.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} · {formatINR(account.balance)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Paid on" htmlFor="slip-date">
                <Input id="slip-date" type="date" value={date} max={todayIso()} onChange={(event) => setDate(event.target.value)} />
              </Field>
              <Button variant="gold" loading={busy === "pay"} disabled={!chosen || !(slip.net > 0)} onClick={() => run("pay")}>
                <CheckCircle2 className="size-4" aria-hidden />
                Pay {formatINR(slip.net)}
              </Button>
            </CardBody>
          </Card>
        )}
      </div>

      <PrintPreview>
        <PaySlipSheet slip={slip} />
      </PrintPreview>
    </div>
  );
}
