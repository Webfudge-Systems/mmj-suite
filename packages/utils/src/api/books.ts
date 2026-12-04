import type { FileRef } from "./stock";

/** Response shapes of the /api/books endpoints: the daily books of accounts, transactions and salaries. */

export type BookAccountKind = "cash" | "bank";

export type BookStatement = { date: string; balance: number; bookBalance: number; difference: number; note: string | null; by: string | null; at: string };

export type BookAccount = {
  id: number;
  name: string;
  kind: BookAccountKind;
  bankName: string | null;
  accountLast4: string | null;
  openingBalance: number;
  openingDate: string;
  /** A cash account takes the POS day close from this day on. */
  feedFrom: string | null;
  isActive: boolean;
  sortOrder: number;
  notes: string | null;
  branch: { id: number; name: string; code: string } | null;
  balance: number;
  lastStatement: BookStatement | null;
};

export type BookTotals = { all: number; cash: number; bank: number };

export type EntryKind = "in" | "out" | "transfer";
export type EntrySource = "manual" | "pos_day_close" | "payslip";

export type BookEntry = {
  id: number;
  number: string;
  date: string;
  kind: EntryKind;
  amount: number;
  status: "posted" | "void";
  party: string | null;
  note: string | null;
  reference: string | null;
  source: EntrySource;
  meta: Record<string, unknown> | null;
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
  account: { id: number; name: string; kind: BookAccountKind } | null;
  toAccount: { id: number; name: string; kind: BookAccountKind } | null;
  category: { id: number; name: string } | null;
  employee: { id: number; name: string } | null;
  branch: { id: number; name: string; code: string } | null;
  by: string | null;
  attachments: FileRef[];
  createdAt: string;
};

/** An entry on one account's ledger: what it did to that account, and the balance after it. */
export type LedgerEntry = BookEntry & { change: number; balanceAfter: number };

export type BookAccountDetail = BookAccount & {
  stats: { entries: number; inMonth: number; outMonth: number };
  statements: BookStatement[];
  entries: LedgerEntry[];
};

export type EntryTotals = { in: number; out: number; transfers: number; count: number };

export type BookCategory = { id: number; name: string; kind: "in" | "out" | "both"; isSystem: boolean; isActive: boolean; uses: number };

export type DayRow = {
  account: BookAccount;
  opening: number;
  in: number;
  out: number;
  transferIn: number;
  transferOut: number;
  closing: number;
  statement: BookStatement | null;
  posClose: { countedCash: number; expectedCash: number; difference: number; closedBy: string | null } | null;
};

export type DayBook = {
  date: string;
  accounts: DayRow[];
  totals: { opening: number; in: number; out: number; closing: number };
  entries: BookEntry[];
};

export type BooksDashboard = {
  today: string;
  accounts: BookAccount[];
  totals: BookTotals;
  todayFlow: { in: number; out: number };
  monthFlow: { in: number; out: number };
  posThisMonth: number;
  spend: { name: string; amount: number }[];
  recent: BookEntry[];
  salaries: { employees: number; unpaid: number; month: string } | null;
  categories: number;
};

export type Employee = {
  id: number;
  name: string;
  role: string | null;
  phone: string | null;
  monthlySalary: number;
  joinedOn: string | null;
  leftOn: string | null;
  isActive: boolean;
  bankDetails: string | null;
  notes: string | null;
  branch: { id: number; name: string; code: string } | null;
  /** The staff login this employee is linked to, if any. Name and mobile then come from it. */
  staff: { id: number; username: string; fullName: string | null; staffRole: string | null; phone: string | null; blocked: boolean } | null;
  advanceOutstanding?: number;
  lastPaidMonth?: string | null;
};

/** A staff account that can be linked to an employee. */
export type StaffOption = { id: number; name: string; username: string; staffRole: string; phone: string | null; linkedTo: { id: number; name: string } | null };

export type PayslipRef = { id: number; number: string; month: string; gross: number; totalDeductions: number; net: number; status: "draft" | "paid"; paidOn: string | null };

export type EmployeeDetail = Employee & {
  advanceGiven: number;
  advanceRecovered: number;
  advanceOutstanding: number;
  payslips: PayslipRef[];
  advances: BookEntry[];
};

export type SlipLine = { label: string; amount: number };
export type SlipDeduction = SlipLine & { kind: "advance" | "fine" | "other" };

export type Payslip = {
  id: number;
  number: string;
  month: string;
  status: "draft" | "paid";
  employee: { id: number; name: string; role: string | null; phone: string | null } | null;
  employeeName: string;
  employeeRole: string | null;
  baseSalary: number;
  daysInMonth: number | null;
  daysPresent: number | null;
  earnings: SlipLine[];
  deductions: SlipDeduction[];
  gross: number;
  totalDeductions: number;
  net: number;
  paidOn: string | null;
  paidFrom: { id: number; name: string; kind: BookAccountKind } | null;
  entry: { id: number; number: string } | null;
  note: string | null;
  branch: { id: number; name: string; code: string } | null;
  by: string | null;
  createdAt: string;
};

/** A slip with what its printed copy needs. */
export type PayslipDetail = Payslip & {
  seller: { name: string; tradeName: string; gstin: string | null; phone: string | null; email: string | null; address: string | null };
  advanceOutstanding: number;
};

export type PayslipSummary = { count: number; gross: number; deductions: number; net: number; paid: number; paidNet: number; drafts: number };

export type CategoryReportRow = { category: { id: number | null; name: string }; in: number; out: number; count: number };
export type MonthlyReportRow = { month: string; in: number; out: number; pos: number; net: number; count: number };
