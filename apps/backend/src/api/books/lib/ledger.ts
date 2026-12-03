import { errors } from "@strapi/utils";
import type { StaffRole } from "../../../utils/constants";
import { branchIdsFor, type Staff } from "../../../utils/staff";
import { indiaDate, nextNumber } from "../../sales/lib/common";

export const ACCOUNT = "api::book-account.book-account";
export const CATEGORY = "api::book-category.book-category";
export const ENTRY = "api::book-entry.book-entry";
export const EMPLOYEE = "api::book-employee.book-employee";
export const SLIP = "api::pay-slip.pay-slip";
export const DAY_CLOSE = "api::day-close.day-close";

/** Who may use the books at all. Managers see only their own branches' cash. */
export const BOOK_ROLES: StaffRole[] = ["owner", "branch_manager", "accountant"];
/** Who sees every account, sets accounts up, and handles salaries. */
export const ADMIN_ROLES: StaffRole[] = ["owner", "accountant"];

export const round2 = (value: unknown) => Math.round(Number(value) * 100) / 100;
export const clean = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
export const validDate = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null);
export const person = (user: any) => (user ? user.fullName || user.username : null);
export const orgOf = (staff: Staff) => ({ organization: { id: staff.organization.id } });

export function requireBooks(staff: Staff) {
  if (!BOOK_ROLES.includes(staff.staffRole)) throw new errors.ForbiddenError("Your role cannot use the daily books.");
}
export function requireAdmin(staff: Staff, action: string) {
  if (!ADMIN_ROLES.includes(staff.staffRole)) throw new errors.ForbiddenError(`Only the owner or the accountant can ${action}.`);
}

export const ACCOUNT_POPULATE = { branch: { select: ["id", "name", "code"] } };

/** Accounts this person may see: all for owner and accountant, a branch's cash drawer for its manager. */
export async function loadAccounts(strapi: any, staff: Staff, extra: Record<string, unknown> = {}) {
  const where: any = { ...orgOf(staff), ...extra };
  if (!ADMIN_ROLES.includes(staff.staffRole)) {
    where.kind = "cash";
    where.branch = { id: { $in: await branchIdsFor(strapi, staff) } };
  }
  return strapi.db.query(ACCOUNT).findMany({ where, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], populate: ACCOUNT_POPULATE });
}

export async function requireAccount(strapi: any, staff: Staff, id: unknown, { active = false }: { active?: boolean } = {}) {
  const accounts = await loadAccounts(strapi, staff, { id: Number(id) || -1 });
  const account = accounts[0];
  if (!account) throw new errors.NotFoundError("Account not found.");
  if (active && account.isActive === false) throw new errors.ValidationError(`${account.name} is closed. Choose another account.`);
  return account;
}

export type Lite = { id: number; date: string; kind: "in" | "out" | "transfer"; amount: number; source: string; accountId: number | null; toAccountId: number | null };

/** Every posted entry, light: enough to work out balances. */
export async function loadLite(strapi: any, staff: Staff, extra: Record<string, unknown> = {}): Promise<Lite[]> {
  const rows = await strapi.db.query(ENTRY).findMany({
    where: { ...orgOf(staff), status: "posted", ...extra },
    select: ["id", "date", "kind", "amount", "source"],
    populate: { account: { select: ["id"] }, toAccount: { select: ["id"] } },
    limit: 200000,
  });
  return rows.map((row: any) => ({ id: row.id, date: row.date, kind: row.kind, amount: Number(row.amount), source: row.source, accountId: row.account?.id ?? null, toAccountId: row.toAccount?.id ?? null }));
}

/** What an entry does to one account: money in is plus, money out is minus, a transfer is both. */
export function effect(entry: Lite, accountId: number) {
  if (entry.kind === "in") return entry.accountId === accountId ? entry.amount : 0;
  if (entry.kind === "out") return entry.accountId === accountId ? -entry.amount : 0;
  if (entry.accountId === accountId) return -entry.amount;
  return entry.toAccountId === accountId ? entry.amount : 0;
}

/** The balance, optionally only up to a day (inclusive) or before one. */
export function balanceOf(account: { id: number; openingBalance: unknown }, entries: Lite[], range: { through?: string; before?: string } = {}) {
  let total = Number(account.openingBalance) || 0;
  for (const entry of entries) {
    if (range.through && entry.date > range.through) continue;
    if (range.before && entry.date >= range.before) continue;
    total += effect(entry, account.id);
  }
  return round2(total);
}

export const ENTRY_POPULATE = {
  account: { select: ["id", "name", "kind"] },
  toAccount: { select: ["id", "name", "kind"] },
  category: { select: ["id", "name"] },
  employee: { select: ["id", "name"] },
  by: { select: ["id", "fullName", "username"] },
  voidedBy: { select: ["id", "fullName", "username"] },
  branch: { select: ["id", "name", "code"] },
  attachments: { select: ["id", "name", "url", "mime", "size", "formats"] },
};

const file = (item: any) => ({
  id: item.id,
  name: item.name ?? "file",
  url: item.url,
  mime: item.mime ?? null,
  size: item.size === undefined || item.size === null ? null : Number(item.size),
  thumbnailUrl: String(item.mime ?? "").startsWith("image/") ? (item.formats?.thumbnail?.url ?? item.url) : null,
});

export function serializeEntry(entry: any) {
  return {
    id: entry.id,
    number: entry.number,
    date: entry.date,
    kind: entry.kind,
    amount: round2(entry.amount),
    status: entry.status,
    party: entry.party ?? null,
    note: entry.note ?? null,
    reference: entry.reference ?? null,
    source: entry.source,
    meta: entry.meta ?? null,
    voidReason: entry.voidReason ?? null,
    voidedAt: entry.voidedAt ?? null,
    voidedBy: person(entry.voidedBy),
    account: entry.account ? { id: entry.account.id, name: entry.account.name, kind: entry.account.kind } : null,
    toAccount: entry.toAccount ? { id: entry.toAccount.id, name: entry.toAccount.name, kind: entry.toAccount.kind } : null,
    category: entry.category ? { id: entry.category.id, name: entry.category.name } : null,
    employee: entry.employee ? { id: entry.employee.id, name: entry.employee.name } : null,
    branch: entry.branch ? { id: entry.branch.id, name: entry.branch.name, code: entry.branch.code } : null,
    by: person(entry.by),
    attachments: (entry.attachments ?? []).map(file),
    createdAt: entry.createdAt,
  };
}

/** The POS closes a branch's day: no cash entry may be added or voided on or before that day. */
async function assertDayOpen(strapi: any, staff: Staff, accounts: any[], date: string) {
  for (const account of accounts) {
    if (account.kind !== "cash" || !account.branch) continue;
    const closed = await strapi.db.query(DAY_CLOSE).findOne({ where: { branch: { id: account.branch.id }, date: { $gte: date } }, orderBy: { date: "desc" } });
    if (closed) {
      throw new errors.ValidationError(`${account.branch.name} was closed at the POS on ${closed.date}, so its cash for ${date} is final. Enter it on the next open day.`);
    }
  }
}

export type NewEntry = {
  date: string;
  kind: "in" | "out" | "transfer";
  amount: unknown;
  accountId: unknown;
  toAccountId?: unknown;
  categoryId?: unknown;
  employeeId?: unknown;
  party?: unknown;
  note?: unknown;
  reference?: unknown;
  attachments?: number[];
  source?: "manual" | "pos_day_close" | "payslip";
  sourceKey?: string;
  meta?: Record<string, unknown>;
};

/** Checks and records one entry. Returns the saved row, populated. */
export async function postEntry(strapi: any, staff: Staff, input: NewEntry) {
  const source = input.source ?? "manual";
  const amount = round2(input.amount);
  if (!(amount > 0) || amount >= 1e10) throw new errors.ValidationError("Enter an amount above zero.");
  if (!["in", "out", "transfer"].includes(input.kind)) throw new errors.ValidationError("Choose money in, money out or a transfer.");
  const date = validDate(input.date);
  if (!date) throw new errors.ValidationError("Choose the date.");
  if (source === "manual" && date > indiaDate()) throw new errors.ValidationError("That date has not happened yet.");

  const account = await requireAccount(strapi, staff, input.accountId, { active: source === "manual" });
  if (date < account.openingDate) throw new errors.ValidationError(`${account.name} starts on ${account.openingDate}. Choose a date on or after it.`);
  let toAccount: any = null;
  if (input.kind === "transfer") {
    toAccount = await requireAccount(strapi, staff, input.toAccountId, { active: true });
    if (toAccount.id === account.id) throw new errors.ValidationError("Choose two different accounts for a transfer.");
    if (date < toAccount.openingDate) throw new errors.ValidationError(`${toAccount.name} starts on ${toAccount.openingDate}. Choose a date on or after it.`);
  }

  let category: any = null;
  if (input.kind !== "transfer") {
    if (!Number(input.categoryId)) throw new errors.ValidationError("Choose what it was for.");
    category = await strapi.db.query(CATEGORY).findOne({ where: { id: Number(input.categoryId), ...orgOf(staff) } });
    if (!category || category.isActive === false) throw new errors.ValidationError("That category does not exist.");
    if (category.kind !== "both" && category.kind !== input.kind) throw new errors.ValidationError(`${category.name} is for money ${category.kind === "in" ? "in" : "out"}.`);
  }
  let employee: any = null;
  if (Number(input.employeeId)) {
    employee = await strapi.db.query(EMPLOYEE).findOne({ where: { id: Number(input.employeeId), ...orgOf(staff) } });
    if (!employee) throw new errors.ValidationError("That employee does not exist.");
  }

  if (source !== "pos_day_close") await assertDayOpen(strapi, staff, toAccount ? [account, toAccount] : [account], date);

  const org = await strapi.db.query("api::organization.organization").findOne({ where: { id: staff.organization.id }, select: ["id", "documentId"] });
  const number = await nextNumber(strapi, staff, "book-entry", "BK");
  const saved = await strapi.documents(ENTRY).create({
    data: {
      number,
      date,
      kind: input.kind,
      amount,
      status: "posted",
      party: clean(input.party, 120),
      note: clean(input.note, 1000),
      reference: clean(input.reference, 60),
      source,
      ...(input.sourceKey ? { sourceKey: input.sourceKey } : {}),
      meta: input.meta ?? null,
      attachments: input.attachments ?? [],
      account: account.documentId,
      ...(toAccount ? { toAccount: toAccount.documentId } : {}),
      ...(category ? { category: category.documentId } : {}),
      ...(employee ? { employee: employee.documentId } : {}),
      ...(account.branch ? { branch: (await strapi.db.query("api::branch.branch").findOne({ where: { id: account.branch.id }, select: ["documentId"] })).documentId } : {}),
      by: staff.documentId,
      organization: org.documentId,
    },
  });
  return strapi.db.query(ENTRY).findOne({ where: { id: saved.id }, populate: ENTRY_POPULATE });
}

/** Takes an entry out of the books, keeping it on record with the reason. */
export async function voidEntry(strapi: any, staff: Staff, entry: any, reason: string, { force = false }: { force?: boolean } = {}) {
  if (entry.status === "void") throw new errors.ValidationError("This entry is already voided.");
  if (!force && entry.source === "pos_day_close") throw new errors.ValidationError("This entry comes from the POS day close. It cannot be voided here.");
  if (!force && entry.source === "payslip") throw new errors.ValidationError("This is a salary payment. Undo it from the pay slip.");
  const accounts = [entry.account, entry.toAccount].filter(Boolean);
  const full = accounts.length ? await strapi.db.query(ACCOUNT).findMany({ where: { id: { $in: accounts.map((account: any) => account.id) } }, populate: ACCOUNT_POPULATE }) : [];
  if (entry.source !== "pos_day_close") await assertDayOpen(strapi, staff, full, entry.date);
  await strapi.documents(ENTRY).update({
    documentId: entry.documentId,
    data: { status: "void", voidReason: reason, voidedAt: new Date().toISOString(), voidedBy: staff.documentId },
  });
}

/** Net cash the books moved in a branch's drawer on a day, not counting the POS feed: what the POS should expect on top of its own sales. */
export async function booksCashOfDay(strapi: any, orgId: number, branchId: number, date: string) {
  const accounts = await strapi.db.query(ACCOUNT).findMany({ where: { organization: { id: orgId }, kind: "cash", branch: { id: branchId } }, select: ["id"] });
  if (!accounts.length) return 0;
  const ids = accounts.map((account: any) => account.id);
  const rows = await strapi.db.query(ENTRY).findMany({
    where: { organization: { id: orgId }, status: "posted", date, source: { $ne: "pos_day_close" } },
    select: ["id", "kind", "amount", "source", "date"],
    populate: { account: { select: ["id"] }, toAccount: { select: ["id"] } },
    limit: 5000,
  });
  let total = 0;
  for (const row of rows) {
    const lite: Lite = { id: row.id, date: row.date, kind: row.kind, amount: Number(row.amount), source: row.source, accountId: row.account?.id ?? null, toAccountId: row.toAccount?.id ?? null };
    for (const id of ids) total += effect(lite, id);
  }
  return round2(total);
}

/**
 * The POS counted a drawer at day close: bring the branch's cash account to that count with one entry,
 * so the cash balance matches the drawer. Once per branch and day; only from the account's feed date on.
 * It never throws into the close.
 */
export async function feedFromDayClose(strapi: any, staff: Staff, branch: { id: number; name: string }, date: string, close: { countedCash: number; expectedCash: number; openingCash: number; difference: number }) {
  try {
    const account = (await strapi.db.query(ACCOUNT).findMany({ where: { ...orgOf(staff), kind: "cash", isActive: true, branch: { id: branch.id } }, populate: ACCOUNT_POPULATE }))[0];
    if (!account || !account.feedFrom || account.feedFrom > date) return;
    const sourceKey = `pos-close:${branch.id}:${date}`;
    if (await strapi.db.query(ENTRY).findOne({ where: { sourceKey } })) return;
    const entries = await loadLite(strapi, staff);
    const before = balanceOf(account, entries, { through: date });
    const amount = round2(Number(close.countedCash) - before);
    if (Math.abs(amount) < 0.005) return;
    let category = await strapi.db.query(CATEGORY).findOne({ where: { ...orgOf(staff), name: POS_CATEGORY } });
    if (!category) {
      const org = await strapi.db.query("api::organization.organization").findOne({ where: { id: staff.organization.id }, select: ["documentId"] });
      const created = await strapi.documents(CATEGORY).create({ data: { name: POS_CATEGORY, kind: "both", isSystem: true, isActive: true, organization: org.documentId } });
      category = await strapi.db.query(CATEGORY).findOne({ where: { id: created.id } });
    }
    await postEntry(strapi, staff, {
      date,
      kind: amount > 0 ? "in" : "out",
      amount: Math.abs(amount),
      accountId: account.id,
      categoryId: category.id,
      party: "POS counter",
      note: `Cash from the POS for ${date}: counted ${close.countedCash.toFixed(2)} in the drawer.`,
      source: "pos_day_close",
      sourceKey,
      meta: { openingCash: close.openingCash, expectedCash: close.expectedCash, countedCash: close.countedCash, difference: close.difference, branch: branch.name },
    });
  } catch (error) {
    strapi.log.error(`Could not post the POS day close to the books: ${(error as Error).message}`);
  }
}

export const POS_CATEGORY = "POS daily cash";

const DEFAULT_OUT = ["Rent", "Electricity & water", "Salaries", "Staff advance", "Tea & snacks", "Travel & fuel", "Repairs & maintenance", "Packing & stationery", "Marketing", "Taxes & fees", "Bank charges", "Karigar payment", "Supplier payment", "Owner drawings", "Other expense"];
const DEFAULT_IN = ["Other income", "Owner capital", "Interest received", "Scheme collection"];
export const SALARY_CATEGORY = "Salaries";
export const ADVANCE_CATEGORY = "Staff advance";
const SYSTEM = new Set([SALARY_CATEGORY, ADVANCE_CATEGORY]);

/** The usual categories, added the first time the books are opened. */
export async function ensureCategories(strapi: any, staff: Staff) {
  if (await strapi.db.query(CATEGORY).count({ where: orgOf(staff) })) return;
  const org = await strapi.db.query("api::organization.organization").findOne({ where: { id: staff.organization.id }, select: ["documentId"] });
  for (const name of DEFAULT_OUT) await strapi.documents(CATEGORY).create({ data: { name, kind: "out", isSystem: SYSTEM.has(name), isActive: true, organization: org.documentId } });
  for (const name of DEFAULT_IN) await strapi.documents(CATEGORY).create({ data: { name, kind: "in", isSystem: false, isActive: true, organization: org.documentId } });
}

/** A system category by name, made if the books were opened before it existed. */
export async function systemCategory(strapi: any, staff: Staff, name: string) {
  await ensureCategories(strapi, staff);
  return strapi.db.query(CATEGORY).findOne({ where: { ...orgOf(staff), name } });
}
