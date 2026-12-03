"use client";

import { useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Landmark } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Alert, Button, Field, Input, MissingHints, Modal, Select, Textarea, cn } from "@webfudge/ui";
import type { BookAccount, BookAccountKind, BookCategory, BookEntry, Branch, EntryKind, FileRef } from "@webfudge/utils/api";
import { formatINR } from "@webfudge/utils/formatters";
import { errorMessage, useApi, useResource } from "@/lib/api";
import { Attachments } from "./attachments";

/** Today in India, as the date input wants it. */
export const todayIso = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export const ENTRY_KIND = {
  in: { label: "Money in", tone: "ok", icon: ArrowDownLeft, hint: "Cash or a payment received" },
  out: { label: "Money out", tone: "risk", icon: ArrowUpRight, hint: "An expense or a payment made" },
  transfer: { label: "Transfer", tone: "navy", icon: ArrowLeftRight, hint: "Between your own accounts" },
} as const;

export const SOURCE_LABEL = { manual: "Entered by hand", pos_day_close: "POS day close", payslip: "Salary payment" } as const;

/** An amount with its sign and colour: green in, red out, navy for a transfer. */
export function Amount({ kind, amount, change, className }: { kind: EntryKind; amount: number; change?: number; className?: string }) {
  const signed = change ?? (kind === "in" ? amount : kind === "out" ? -amount : amount);
  const tone = kind === "transfer" && change === undefined ? "text-navy" : signed > 0 ? "text-ok" : signed < 0 ? "text-risk" : "text-ink";
  return (
    <span className={cn("font-semibold tabular-nums", tone, className)}>
      {kind === "transfer" && change === undefined ? "" : signed > 0 ? "+" : signed < 0 ? "−" : ""}
      {formatINR(Math.abs(kind === "transfer" && change === undefined ? amount : signed))}
    </span>
  );
}

export function AccountIcon({ kind, className }: { kind: BookAccountKind; className?: string }) {
  const Icon = kind === "cash" ? Banknote : Landmark;
  return <Icon className={className ?? "size-4"} aria-hidden />;
}

/** Where an entry went: the account, or both accounts of a transfer. */
export function accountsOf(entry: Pick<BookEntry, "kind" | "account" | "toAccount">) {
  return entry.kind === "transfer" && entry.toAccount ? `${entry.account?.name ?? "—"} → ${entry.toAccount.name}` : (entry.account?.name ?? "—");
}

export function useCategories() {
  return useResource<{ data: BookCategory[] }>("/books/categories");
}

/** Record money in, money out or a transfer. */
export function EntryModal({ open, onClose, onSaved, accountId, kind }: { open: boolean; onClose: () => void; onSaved: (entry: BookEntry) => void; accountId?: number; kind?: EntryKind }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title="New transaction" description="Money in, money out, or a move between your own accounts.">
      {open && <EntryForm accountId={accountId} initialKind={kind} onSaved={onSaved} onCancel={onClose} />}
    </Modal>
  );
}

function EntryForm({ accountId, initialKind, onSaved, onCancel }: { accountId?: number; initialKind?: EntryKind; onSaved: (entry: BookEntry) => void; onCancel: () => void }) {
  const api = useApi();
  const accounts = useResource<{ data: BookAccount[] }>("/books/accounts?active=true");
  const categories = useCategories();
  const [kind, setKind] = useState<EntryKind>(initialKind ?? "out");
  const [date, setDate] = useState(todayIso);
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState(accountId ? String(accountId) : "");
  const [to, setTo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [party, setParty] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<FileRef[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = accounts.data?.data ?? [];
  const only = list.length === 1 ? String(list[0].id) : "";
  const fromId = from || only;
  const options = (categories.data?.data ?? []).filter((category) => category.isActive && (category.kind === "both" || category.kind === kind));
  const chosen = list.find((account) => String(account.id) === fromId);
  const missing = [
    !(Number(amount) > 0) && "Enter the amount.",
    !fromId && (kind === "transfer" ? "Choose the account the money leaves." : "Choose the account."),
    kind === "transfer" && !to && "Choose the account it goes to.",
    kind === "transfer" && to && to === fromId && "Choose two different accounts.",
    kind !== "transfer" && !categoryId && "Choose what it was for.",
  ];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (missing.some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post<{ data: BookEntry }>("/books/entries", {
        kind,
        date,
        amount: Number(amount),
        accountId: Number(fromId),
        ...(kind === "transfer" ? { toAccountId: Number(to) } : { categoryId: Number(categoryId) }),
        party,
        reference,
        note,
        attachmentIds: files.map((file) => file.id),
      });
      onSaved(data);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="What happened">
        {(Object.keys(ENTRY_KIND) as EntryKind[]).map((value) => {
          const Icon = ENTRY_KIND[value].icon;
          const on = kind === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setKind(value);
                setCategoryId("");
              }}
              className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors", on ? "border-navy bg-navy-soft/60" : "border-gray-200 hover:border-gray-300")}
            >
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", on ? "bg-navy text-white" : "bg-gray-100 text-ash")}>
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="grid leading-tight">
                <span className="text-[13.5px] font-semibold text-ink">{ENTRY_KIND[value].label}</span>
                <span className="text-[11.5px] text-ash">{ENTRY_KIND[value].hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (₹)" htmlFor="entry-amount">
          <Input id="entry-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} className="h-12 text-lg font-semibold tabular-nums" autoFocus placeholder="0.00" />
        </Field>
        <Field label="Date" htmlFor="entry-date">
          <Input id="entry-date" type="date" value={date} max={todayIso()} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label={kind === "transfer" ? "From account" : kind === "in" ? "Into account" : "Paid from"} htmlFor="entry-account" hint={chosen ? `Balance ${formatINR(chosen.balance)}` : undefined}>
          <Select id="entry-account" value={fromId} onChange={(event) => setFrom(event.target.value)}>
            <option value="">Choose an account</option>
            {list.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {formatINR(account.balance)}
              </option>
            ))}
          </Select>
        </Field>
        {kind === "transfer" ? (
          <Field label="To account" htmlFor="entry-to">
            <Select id="entry-to" value={to} onChange={(event) => setTo(event.target.value)}>
              <option value="">Choose an account</option>
              {list
                .filter((account) => String(account.id) !== fromId)
                .map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} · {formatINR(account.balance)}
                  </option>
                ))}
            </Select>
          </Field>
        ) : (
          <Field label="What it was for" htmlFor="entry-category">
            <Select id="entry-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">Choose a category</option>
              {options.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {kind !== "transfer" && (
          <Field label={kind === "in" ? "Received from" : "Paid to"} htmlFor="entry-party" hint="Optional.">
            <Input id="entry-party" value={party} onChange={(event) => setParty(event.target.value)} placeholder={kind === "in" ? "Name of the person or shop" : "Who was paid"} />
          </Field>
        )}
        <Field label="Reference" htmlFor="entry-reference" hint="Optional: cheque number, UTR, bill number.">
          <Input id="entry-reference" value={reference} onChange={(event) => setReference(event.target.value)} className="font-mono" />
        </Field>
        <Field label="Note" htmlFor="entry-note" className="sm:col-span-2" hint="Optional.">
          <Textarea id="entry-note" value={note} onChange={(event) => setNote(event.target.value)} className="min-h-14" />
        </Field>
      </div>

      <Field label="Bill or receipt" htmlFor="entry-files" hint="Optional. Photograph it or attach a PDF.">
        <Attachments id="entry-files" files={files} onChange={setFiles} />
      </Field>

      {error && <Alert tone="risk">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
        <Button type="submit" loading={busy} disabled={missing.some(Boolean)}>
          Save {kind === "transfer" ? "transfer" : "entry"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <MissingHints items={missing} className="-mt-2" />
    </form>
  );
}

/** Add a bank account or a branch's cash drawer, or change one. */
export function AccountModal({ open, onClose, onSaved, account }: { open: boolean; onClose: () => void; onSaved: (account: BookAccount) => void; account?: BookAccount }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title={account ? `Edit ${account.name}` : "Add an account"} description={account ? undefined : "A bank account, or the cash drawer of a branch."}>
      {open && <AccountForm account={account} onSaved={onSaved} onCancel={onClose} />}
    </Modal>
  );
}

function AccountForm({ account, onSaved, onCancel }: { account?: BookAccount; onSaved: (account: BookAccount) => void; onCancel: () => void }) {
  const api = useApi();
  const { staff } = useAuth();
  const branches = useResource<{ data: Branch[] }>("/staff/branches");
  const [kind, setKind] = useState<BookAccountKind>(account?.kind ?? "bank");
  const [name, setName] = useState(account?.name ?? "");
  const [bankName, setBankName] = useState(account?.bankName ?? "");
  const [last4, setLast4] = useState(account?.accountLast4 ?? "");
  const [branchId, setBranchId] = useState(account?.branch ? String(account.branch.id) : "");
  const [opening, setOpening] = useState(account ? String(account.openingBalance) : "");
  const [openingDate, setOpeningDate] = useState(account?.openingDate ?? todayIso());
  const [notes, setNotes] = useState(account?.notes ?? "");
  const [active, setActive] = useState(account?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const places = branches.data?.data ?? staff?.branches ?? [];
  const missing = [!name.trim() && "Enter the account name.", kind === "cash" && !(branchId || places.length === 1) && "Choose the branch.", opening.trim() === "" && "Enter the balance it starts with. Use 0 for none."];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (missing.some(Boolean)) return;
    setBusy(true);
    setError(null);
    const body = { kind, name, bankName, accountLast4: last4, branchId: kind === "cash" ? Number(branchId || places[0]?.id) : undefined, openingBalance: Number(opening), openingDate, notes, isActive: active };
    try {
      const { data } = account ? await api.put<{ data: BookAccount }>(`/books/accounts/${account.id}`, body) : await api.post<{ data: BookAccount }>("/books/accounts", body);
      onSaved(data);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {!account && (
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Kind of account">
          {(["bank", "cash"] as const).map((value) => {
            const on = kind === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(value)}
                className={cn("flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors", on ? "border-navy bg-navy-soft/60" : "border-gray-200 hover:border-gray-300")}
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", on ? "bg-navy text-white" : "bg-gray-100 text-ash")}>
                  <AccountIcon kind={value} className="size-[18px]" />
                </span>
                <span className="grid leading-tight">
                  <span className="text-[13.5px] font-semibold text-ink">{value === "bank" ? "Bank account" : "Cash drawer"}</span>
                  <span className="text-[12px] text-ash">{value === "bank" ? "Current, savings or an overdraft" : "A branch's cash. The POS day close feeds it"}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="account-name" hint={kind === "bank" ? "Like HDFC current." : "Like Rahuri cash."}>
          <Input id="account-name" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        </Field>
        {kind === "bank" ? (
          <>
            <Field label="Bank" htmlFor="account-bank" hint="Optional.">
              <Input id="account-bank" value={bankName} onChange={(event) => setBankName(event.target.value)} />
            </Field>
            <Field label="Last 4 digits" htmlFor="account-last4" hint="Optional, to tell accounts apart.">
              <Input id="account-last4" inputMode="numeric" maxLength={4} value={last4} onChange={(event) => setLast4(event.target.value.replace(/\D/g, ""))} className="font-mono" />
            </Field>
          </>
        ) : (
          <Field label="Branch" htmlFor="account-branch" hint="One cash account for each branch.">
            <Select id="account-branch" value={branchId || (places.length === 1 ? String(places[0].id) : "")} disabled={!!account} onChange={(event) => setBranchId(event.target.value)}>
              <option value="">Choose a branch</option>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Opening balance (₹)" htmlFor="account-opening" hint="What it holds on the starting date.">
          <Input id="account-opening" inputMode="decimal" value={opening} onChange={(event) => setOpening(event.target.value.replace(/[^\d.-]/g, ""))} className="tabular-nums" />
        </Field>
        <Field label="Starting date" htmlFor="account-date" hint={kind === "cash" ? "The POS day close feeds this account from this day on." : "Entries can start from this day."}>
          <Input id="account-date" type="date" value={openingDate} max={todayIso()} onChange={(event) => setOpeningDate(event.target.value)} />
        </Field>
        <Field label="Notes" htmlFor="account-notes" className="sm:col-span-2" hint="Optional.">
          <Textarea id="account-notes" value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-14" />
        </Field>
      </div>
      {account && (
        <label className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <input type="checkbox" className="size-4 accent-navy" checked={active} onChange={(event) => setActive(event.target.checked)} />
          Account is in use
          <span className="font-normal text-ash">(untick to close it once its balance is zero)</span>
        </label>
      )}
      {error && <Alert tone="risk">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
        <Button type="submit" loading={busy} disabled={missing.some(Boolean)}>
          {account ? "Save changes" : "Add account"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <MissingHints items={missing} className="-mt-2" />
    </form>
  );
}
