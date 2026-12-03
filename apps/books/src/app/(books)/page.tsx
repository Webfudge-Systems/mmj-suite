"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Landmark, Plus, Scale, ScrollText, Wallet } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, KpiCard, PageHeader, Spinner, Table, Td, Th, Tr, buttonClass } from "@webfudge/ui";
import type { BooksDashboard, EntryKind } from "@webfudge/utils/api";
import { formatDate, formatINR } from "@webfudge/utils/formatters";
import { AccountIcon, Amount, ENTRY_KIND, EntryModal, SOURCE_LABEL, accountsOf } from "@/components/books";
import { useResource } from "@/lib/api";
import { monthName } from "@/lib/period";

export default function DashboardPage() {
  const router = useRouter();
  const { staff } = useAuth();
  const { data, error, loading, reload } = useResource<{ data: BooksDashboard }>("/books/dashboard");
  const [adding, setAdding] = useState<EntryKind | null>(null);
  const dash = data?.data;

  if (loading && !dash) return <Spinner className="text-navy" />;
  if (error || !dash) return <p className="text-sm text-risk">{error ?? "Could not load the books."}</p>;
  const top = Math.max(1, ...dash.spend.map((row) => row.amount));
  const net = dash.monthFlow.in - dash.monthFlow.out;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Daily books"
        description={`${staff?.fullName ? `Good day, ${staff.fullName.split(" ")[0]}. ` : ""}Where the money is today, and where it went this month.`}
        actions={
          <Button onClick={() => setAdding("out")}>
            <Plus className="size-4" aria-hidden />
            New transaction
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard compact title="Total balance" value={formatINR(dash.totals.all)} icon={Wallet} tone="navy" subtitle={`Across ${dash.accounts.length} ${dash.accounts.length === 1 ? "account" : "accounts"}`} />
        <KpiCard compact title="Cash in hand" value={formatINR(dash.totals.cash)} icon={Banknote} tone="ok" subtitle="In the branch drawers" />
        <KpiCard compact title="In banks" value={formatINR(dash.totals.bank)} icon={Landmark} tone="gold" subtitle="Across the bank accounts" />
        <KpiCard compact title="This month" value={formatINR(net)} icon={Scale} tone={net < 0 ? "risk" : "ok"} subtitle={`${formatINR(dash.monthFlow.in)} in, ${formatINR(dash.monthFlow.out)} out`} />
      </div>

      {!dash.accounts.length ? (
        <Card>
          <EmptyState
            icon={Landmark}
            title="Start by adding your accounts"
            description="Add each bank account and each branch's cash drawer with what it holds today. Then every day's money in and out goes here."
            action={
              <Link href="/accounts" className={buttonClass("primary")}>
                <Plus className="size-4" aria-hidden />
                Add accounts
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="grid content-start gap-6 lg:col-span-2">
            <Card className="overflow-hidden">
              <CardHeader icon={Landmark} title="Account balances" description="As the books stand now." action={<Link href="/accounts" className={buttonClass("secondary", "sm")}>All accounts</Link>} />
              <Table minWidth={560}>
                <thead>
                  <tr>
                    <Th>Account</Th>
                    <Th>Type</Th>
                    <Th align="right">Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  {dash.accounts.map((account) => (
                    <Tr key={account.id} className="cursor-pointer" onClick={() => router.push(`/accounts/${account.id}`)}>
                      <Td>
                        <span className="flex items-center gap-3">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-soft text-navy" aria-hidden>
                            <AccountIcon kind={account.kind} />
                          </span>
                          <span className="grid leading-tight">
                            <span className="font-semibold text-ink">{account.name}</span>
                            <span className="text-[12px] text-ash">{account.kind === "cash" ? (account.branch?.name ?? "Cash drawer") : [account.bankName, account.accountLast4 && `•••• ${account.accountLast4}`].filter(Boolean).join(" ")}</span>
                          </span>
                        </span>
                      </Td>
                      <Td>
                        <Badge tone={account.kind === "cash" ? "ok" : "navy"}>{account.kind === "cash" ? "Cash" : "Bank"}</Badge>
                      </Td>
                      <Td align="right" className={`font-bold tabular-nums ${account.balance < 0 ? "text-risk" : "text-ink"}`}>
                        {formatINR(account.balance)}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader icon={ScrollText} title="Latest transactions" action={<Link href="/transactions" className={buttonClass("secondary", "sm")}>See all</Link>} />
              {!dash.recent.length ? (
                <EmptyState icon={ScrollText} title="Nothing recorded yet" description="Your first transaction shows here." />
              ) : (
                <Table minWidth={640}>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Entry</Th>
                      <Th>Account</Th>
                      <Th align="right">Amount</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {dash.recent.map((entry) => (
                      <Tr key={entry.id} className="cursor-pointer" onClick={() => router.push(`/transactions/${entry.id}`)}>
                        <Td className="whitespace-nowrap">{formatDate(entry.date)}</Td>
                        <Td>
                          <span className="grid leading-tight">
                            <span className="font-semibold text-ink">{entry.party || entry.category?.name || ENTRY_KIND[entry.kind].label}</span>
                            <span className="text-[12px] text-ash">
                              {entry.category?.name ?? "Transfer"}
                              {entry.source !== "manual" && <Badge tone="gold" className="ml-1.5">{SOURCE_LABEL[entry.source]}</Badge>}
                            </span>
                          </span>
                        </Td>
                        <Td>{accountsOf(entry)}</Td>
                        <Td align="right">
                          <Amount kind={entry.kind} amount={entry.amount} />
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </div>

          <div className="grid content-start gap-6">
            <Card>
              <CardHeader icon={ArrowLeftRight} title="Record something" description="Straight to the form." />
              <CardBody className="grid gap-2">
                <Button variant="secondary" className="justify-start" onClick={() => setAdding("out")}>
                  <ArrowUpRight className="size-4 text-risk" aria-hidden />
                  Money out
                </Button>
                <Button variant="secondary" className="justify-start" onClick={() => setAdding("in")}>
                  <ArrowDownLeft className="size-4 text-ok" aria-hidden />
                  Money in
                </Button>
                <Button variant="secondary" className="justify-start" onClick={() => setAdding("transfer")}>
                  <ArrowLeftRight className="size-4 text-navy" aria-hidden />
                  Move between accounts
                </Button>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={`Spent in ${monthName(dash.today.slice(0, 7))}`} description="By category, not counting transfers or the POS counter." />
              <CardBody className="grid gap-3">
                {!dash.spend.length ? (
                  <p className="text-[13px] text-ash">No spending recorded this month.</p>
                ) : (
                  dash.spend.slice(0, 8).map((row) => (
                    <div key={row.name} className="grid gap-1">
                      <div className="flex justify-between text-[13px]">
                        <span className="text-ink">{row.name}</span>
                        <span className="font-semibold text-ink tabular-nums">{formatINR(row.amount)}</span>
                      </div>
                      <span className="h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                        <span className="block h-full rounded-full bg-gold" style={{ width: `${(row.amount / top) * 100}%` }} />
                      </span>
                    </div>
                  ))
                )}
              </CardBody>
            </Card>

            {dash.salaries && dash.salaries.employees > 0 && (
              <Card>
                <CardHeader icon={Wallet} title={`Salaries for ${monthName(dash.salaries.month)}`} />
                <CardBody className="grid gap-3">
                  <p className="text-[13px] text-ink">{dash.salaries.unpaid === 0 ? "Every salary is paid." : `${dash.salaries.unpaid} of ${dash.salaries.employees} employees are not paid yet.`}</p>
                  <Link href="/salaries" className={buttonClass("secondary", "sm") + " justify-self-start"}>
                    Open salaries
                  </Link>
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      )}

      <EntryModal
        open={adding !== null}
        kind={adding ?? undefined}
        onClose={() => setAdding(null)}
        onSaved={(entry) => {
          setAdding(null);
          reload();
          router.push(`/transactions/${entry.id}`);
        }}
      />
    </div>
  );
}
