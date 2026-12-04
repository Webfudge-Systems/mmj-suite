"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@webfudge/auth/components";
import { Alert, Button, Field, Input, MissingHints, Modal, Select, Textarea } from "@webfudge/ui";
import { STAFF_ROLES, type StaffRole } from "@webfudge/config";
import type { BookAccount, BookEntry, Branch, Employee, StaffOption } from "@webfudge/utils/api";
import { formatINR } from "@webfudge/utils/formatters";
import { errorMessage, useApi, useResource } from "@/lib/api";
import { todayIso } from "./books";

/** Two letters for an avatar. */
export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

export function EmployeeModal({ open, onClose, onSaved, employee }: { open: boolean; onClose: () => void; onSaved: (employee: Employee) => void; employee?: Employee }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title={employee ? `Edit ${employee.name}` : "Add an employee"} description={employee ? undefined : "Anyone you pay a monthly salary. They do not need an app login."}>
      {open && <EmployeeForm employee={employee} onSaved={onSaved} onCancel={onClose} />}
    </Modal>
  );
}

function EmployeeForm({ employee, onSaved, onCancel }: { employee?: Employee; onSaved: (employee: Employee) => void; onCancel: () => void }) {
  const api = useApi();
  const { staff } = useAuth();
  const branches = useResource<{ data: Branch[] }>("/staff/branches");
  const options = useResource<{ data: StaffOption[] }>("/books/employees/staff");
  const [staffId, setStaffId] = useState(employee?.staff ? String(employee.staff.id) : "");
  const [name, setName] = useState(employee?.name ?? "");
  const [role, setRole] = useState(employee?.role ?? "");
  const [phone, setPhone] = useState(employee?.phone ?? "");
  const [salary, setSalary] = useState(employee ? String(employee.monthlySalary) : "");
  const [branchId, setBranchId] = useState(employee?.branch ? String(employee.branch.id) : "");
  const [joinedOn, setJoinedOn] = useState(employee?.joinedOn ?? "");
  const [leftOn, setLeftOn] = useState(employee?.leftOn ?? "");
  const [bankDetails, setBankDetails] = useState(employee?.bankDetails ?? "");
  const [notes, setNotes] = useState(employee?.notes ?? "");
  const [active, setActive] = useState(employee?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const places = branches.data?.data ?? staff?.branches ?? [];
  const linkable = (options.data?.data ?? []).filter((option) => !option.linkedTo || option.linkedTo.id === employee?.id);
  const linked = linkable.find((option) => String(option.id) === staffId) ?? null;

  // Choosing a login takes the name and mobile from the Team record.
  function choose(value: string) {
    setStaffId(value);
    const option = linkable.find((entry) => String(entry.id) === value);
    if (!option) return;
    setName(option.name);
    setPhone(option.phone ?? "");
    if (!role.trim()) setRole(STAFF_ROLES[option.staffRole as StaffRole]?.label ?? "");
  }
  const missing = [!name.trim() && "Enter the employee's name.", salary.trim() === "" && "Enter the monthly salary."];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (missing.some(Boolean)) return;
    setBusy(true);
    setError(null);
    const body = { staffId: staffId ? Number(staffId) : null, name, role, phone, monthlySalary: Number(salary), branchId: branchId ? Number(branchId) : undefined, joinedOn: joinedOn || null, leftOn: leftOn || null, bankDetails, notes, isActive: active };
    try {
      const { data } = employee ? await api.put<{ data: Employee }>(`/books/employees/${employee.id}`, body) : await api.post<{ data: Employee }>("/books/employees", body);
      onSaved(data);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="App login" htmlFor="emp-login" className="sm:col-span-2" hint="Optional. If this person also signs in to the apps, link their account: the name and mobile then come from the Team page.">
          <Select id="emp-login" value={staffId} onChange={(event) => choose(event.target.value)}>
            <option value="">No login, paid only</option>
            {linkable.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name} · {STAFF_ROLES[option.staffRole as StaffRole]?.label ?? option.staffRole}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Name" htmlFor="emp-name" hint={linked ? "From the Team page. Change it there." : undefined}>
          <Input id="emp-name" value={name} disabled={!!linked} onChange={(event) => setName(event.target.value)} autoFocus={!linkable.length} />
        </Field>
        <Field label="Role" htmlFor="emp-role" hint="Like counter staff, helper, driver.">
          <Input id="emp-role" value={role} onChange={(event) => setRole(event.target.value)} />
        </Field>
        <Field label="Monthly salary (₹)" htmlFor="emp-salary">
          <Input id="emp-salary" inputMode="decimal" value={salary} onChange={(event) => setSalary(event.target.value.replace(/[^\d.]/g, ""))} className="tabular-nums" />
        </Field>
        <Field label="Mobile" htmlFor="emp-phone" hint={linked && linked.phone ? "From the Team page." : "Optional."}>
          <Input id="emp-phone" inputMode="tel" value={linked?.phone || phone} disabled={!!linked?.phone} onChange={(event) => setPhone(event.target.value)} />
        </Field>
        <Field label="Branch" htmlFor="emp-branch" hint="Optional.">
          <Select id="emp-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            <option value="">Not set</option>
            {places.map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Joined on" htmlFor="emp-joined" hint="Optional.">
          <Input id="emp-joined" type="date" value={joinedOn} max={todayIso()} onChange={(event) => setJoinedOn(event.target.value)} />
        </Field>
        <Field label="Bank or UPI details" htmlFor="emp-bank" className="sm:col-span-2" hint="Optional. Where the salary is sent.">
          <Textarea id="emp-bank" value={bankDetails} onChange={(event) => setBankDetails(event.target.value)} className="min-h-14" />
        </Field>
        <Field label="Notes" htmlFor="emp-notes" className="sm:col-span-2" hint="Optional.">
          <Textarea id="emp-notes" value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-14" />
        </Field>
        {employee && (
          <>
            <Field label="Left on" htmlFor="emp-left" hint="Set when they leave.">
              <Input id="emp-left" type="date" value={leftOn} onChange={(event) => setLeftOn(event.target.value)} />
            </Field>
            <label className="flex items-center gap-2 self-end pb-3 text-[13px] font-semibold text-ink">
              <input type="checkbox" className="size-4 accent-navy" checked={active} onChange={(event) => setActive(event.target.checked)} />
              Currently working
            </label>
          </>
        )}
      </div>
      {error && <Alert tone="risk">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
        <Button type="submit" loading={busy} disabled={missing.some(Boolean)}>
          {employee ? "Save changes" : "Add employee"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <MissingHints items={missing} className="-mt-2" />
    </form>
  );
}

/** Give an employee an advance from an account. It is taken back on a later pay slip. */
export function AdvanceModal({ open, onClose, onSaved, employee }: { open: boolean; onClose: () => void; onSaved: (entry: BookEntry) => void; employee: Employee }) {
  return (
    <Modal open={open} onClose={onClose} title={`Advance for ${employee.name}`} description="Money out of an account now, taken back from the salary on a later pay slip.">
      {open && <AdvanceForm employee={employee} onSaved={onSaved} onCancel={onClose} />}
    </Modal>
  );
}

function AdvanceForm({ employee, onSaved, onCancel }: { employee: Employee; onSaved: (entry: BookEntry) => void; onCancel: () => void }) {
  const api = useApi();
  const accounts = useResource<{ data: BookAccount[] }>("/books/accounts?active=true");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(todayIso);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = accounts.data?.data ?? [];
  const chosen = accountId || (list.length === 1 ? String(list[0].id) : "");
  const missing = [!(Number(amount) > 0) && "Enter the amount.", !chosen && "Choose the account it is paid from."];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (missing.some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post<{ data: BookEntry }>(`/books/employees/${employee.id}/advance`, { amount: Number(amount), accountId: Number(chosen), date, note });
      onSaved(data);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (₹)" htmlFor="adv-amount">
          <Input id="adv-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} className="h-12 text-lg font-semibold tabular-nums" autoFocus />
        </Field>
        <Field label="Date" htmlFor="adv-date">
          <Input id="adv-date" type="date" value={date} max={todayIso()} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Paid from" htmlFor="adv-account" className="sm:col-span-2">
          <Select id="adv-account" value={chosen} onChange={(event) => setAccountId(event.target.value)}>
            <option value="">Choose an account</option>
            {list.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {formatINR(account.balance)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note" htmlFor="adv-note" className="sm:col-span-2" hint="Optional, like what it is for.">
          <Input id="adv-note" value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
      {error && <Alert tone="risk">{error}</Alert>}
      <div className="flex gap-2 border-t border-gray-100 pt-4">
        <Button type="submit" loading={busy} disabled={missing.some(Boolean)}>
          Give advance
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <MissingHints items={missing} className="-mt-2" />
    </form>
  );
}
