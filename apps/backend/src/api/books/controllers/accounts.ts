import { errors } from "@strapi/utils";
import { requireBranch } from "../../../utils/staff";
import { staffOf } from "../../stock/lib/common";
import { indiaDate } from "../../sales/lib/common";
import { ACCOUNT, ENTRY, ENTRY_POPULATE, balanceOf, clean, effect, loadAccounts, loadLite, orgOf, person, requireAccount, requireAdmin, requireBooks, round2, serializeEntry, validDate } from "../lib/ledger";

type Statement = { date: string; balance: number; bookBalance: number; difference: number; note: string | null; by: string | null; at: string };

export function serializeAccount(account: any, balance: number) {
  const statements: Statement[] = Array.isArray(account.statements) ? account.statements : [];
  return {
    id: account.id,
    name: account.name,
    kind: account.kind,
    bankName: account.bankName ?? null,
    accountLast4: account.accountLast4 ?? null,
    openingBalance: round2(account.openingBalance),
    openingDate: account.openingDate,
    feedFrom: account.feedFrom ?? null,
    isActive: account.isActive !== false,
    sortOrder: account.sortOrder ?? 0,
    notes: account.notes ?? null,
    branch: account.branch ? { id: account.branch.id, name: account.branch.name, code: account.branch.code } : null,
    balance,
    lastStatement: statements.length ? statements[statements.length - 1] : null,
  };
}

export default ({ strapi }: { strapi: any }) => ({
  /** Accounts with their live balance. */
  async list(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const extra: any = {};
    if (ctx.query.active === "true") extra.isActive = true;
    if (ctx.query.kind === "cash" || ctx.query.kind === "bank") extra.kind = ctx.query.kind;
    const accounts = await loadAccounts(strapi, staff, extra);
    const entries = await loadLite(strapi, staff);
    const data = accounts.map((account: any) => serializeAccount(account, balanceOf(account, entries)));
    const sum = (rows: { balance: number }[]) => round2(rows.reduce((total: number, row: { balance: number }) => total + row.balance, 0));
    ctx.body = { data, meta: { totals: { all: sum(data), cash: sum(data.filter((row: any) => row.kind === "cash")), bank: sum(data.filter((row: any) => row.kind === "bank")) } } };
  },

  /** One account: balance, this month's movement and its ledger with a running balance. */
  async get(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const account = await requireAccount(strapi, staff, ctx.params.id);
    const rows = await strapi.db.query(ENTRY).findMany({
      where: { ...orgOf(staff), status: "posted", $or: [{ account: { id: account.id } }, { toAccount: { id: account.id } }] },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      populate: ENTRY_POPULATE,
      limit: 20000,
    });
    let running = Number(account.openingBalance) || 0;
    const ledger = rows.map((row: any) => {
      const lite = { id: row.id, date: row.date, kind: row.kind, amount: Number(row.amount), source: row.source, accountId: row.account?.id ?? null, toAccountId: row.toAccount?.id ?? null };
      const change = effect(lite, account.id);
      running = round2(running + change);
      return { ...serializeEntry(row), change: round2(change), balanceAfter: running };
    });
    const month = indiaDate().slice(0, 7);
    let inMonth = 0;
    let outMonth = 0;
    for (const row of ledger) {
      if (row.date.slice(0, 7) !== month) continue;
      if (row.change > 0) inMonth += row.change;
      else outMonth -= row.change;
    }
    ctx.body = {
      data: {
        ...serializeAccount(account, running),
        stats: { entries: ledger.length, inMonth: round2(inMonth), outMonth: round2(outMonth) },
        statements: (Array.isArray(account.statements) ? account.statements : []).slice().reverse(),
        entries: ledger.slice(-300).reverse(),
      },
    };
  },

  /** Adds or changes an account. Owner and accountant. */
  async save(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "set up accounts");
    const body = ctx.request.body ?? {};
    const id = Number(ctx.params.id) || null;
    const existing = id ? await strapi.db.query(ACCOUNT).findOne({ where: { id, ...orgOf(staff) }, populate: { branch: true } }) : null;
    if (id && !existing) throw new errors.NotFoundError("Account not found.");

    const kind = existing?.kind ?? body.kind;
    if (kind !== "cash" && kind !== "bank") throw new errors.ValidationError("Choose cash or bank.");
    const name = clean(body.name, 80);
    if (!name) throw new errors.ValidationError("Enter the account name.");
    const duplicate = await strapi.db.query(ACCOUNT).findOne({ where: { ...orgOf(staff), name, ...(id ? { id: { $ne: id } } : {}) } });
    if (duplicate) throw new errors.ValidationError(`There is already an account called ${name}.`);

    const opening = round2(body.openingBalance ?? existing?.openingBalance ?? 0);
    if (!Number.isFinite(opening)) throw new errors.ValidationError("Enter the opening balance.");
    const openingDate = validDate(body.openingDate) ?? existing?.openingDate ?? indiaDate();
    if (existing && openingDate !== existing.openingDate) {
      const first = await strapi.db.query(ENTRY).findOne({ where: { status: "posted", $or: [{ account: { id } }, { toAccount: { id } }] }, orderBy: { date: "asc" } });
      if (first && openingDate > first.date) throw new errors.ValidationError(`There are entries from ${first.date}. The account cannot start after them.`);
    }

    let branch: any = existing?.branch ?? null;
    if (kind === "cash") {
      branch = await requireBranch(strapi, staff, body.branchId ?? existing?.branch?.id);
      const other = await strapi.db.query(ACCOUNT).findOne({ where: { ...orgOf(staff), kind: "cash", branch: { id: branch.id }, isActive: true, ...(id ? { id: { $ne: id } } : {}) } });
      if (other && body.isActive !== false) throw new errors.ValidationError(`${branch.name} already has a cash account (${other.name}). Each branch has one.`);
    } else {
      branch = null;
    }

    const data: any = {
      name,
      kind,
      bankName: kind === "bank" ? clean(body.bankName, 80) : null,
      accountLast4: kind === "bank" && typeof body.accountLast4 === "string" ? body.accountLast4.replace(/\D/g, "").slice(-4) || null : null,
      openingBalance: opening,
      openingDate,
      feedFrom: kind === "cash" ? (validDate(body.feedFrom) ?? existing?.feedFrom ?? indiaDate()) : null,
      notes: clean(body.notes, 500),
      sortOrder: Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : (existing?.sortOrder ?? 0),
    };
    if (branch) data.branch = branch.documentId;

    if (body.isActive === false && existing?.isActive !== false) {
      const balance = balanceOf(existing, await loadLite(strapi, staff));
      if (Math.abs(balance) >= 0.005) throw new errors.ValidationError(`${existing.name} still holds ${balance.toFixed(2)}. Transfer it out before closing the account.`);
      data.isActive = false;
    } else if (body.isActive !== undefined) {
      data.isActive = body.isActive !== false;
    }

    let saved: any;
    if (existing) {
      saved = await strapi.documents(ACCOUNT).update({ documentId: existing.documentId, data });
    } else {
      saved = await strapi.documents(ACCOUNT).create({ data: { ...data, isActive: true, organization: staff.organization.documentId } });
    }
    const fresh = await strapi.db.query(ACCOUNT).findOne({ where: { id: saved.id }, populate: { branch: { select: ["id", "name", "code"] } } });
    ctx.status = existing ? 200 : 201;
    ctx.body = { data: serializeAccount(fresh, balanceOf(fresh, await loadLite(strapi, staff))) };
  },

  /** Notes what the bank's statement (or the counted drawer) said on a day, and the gap to the books. */
  async statement(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const account = await requireAccount(strapi, staff, ctx.params.id);
    const body = ctx.request.body ?? {};
    const date = validDate(body.date);
    const balance = Number(body.balance);
    if (!date || date > indiaDate()) throw new errors.ValidationError("Choose a day that has already happened.");
    if (!Number.isFinite(balance)) throw new errors.ValidationError("Enter the balance the statement shows.");
    const bookBalance = balanceOf(account, await loadLite(strapi, staff), { through: date });
    const difference = round2(balance - bookBalance);
    const note = clean(body.note, 300);
    if (difference !== 0 && !note) throw new errors.ValidationError("The statement does not match the books. Write a note about the difference.");
    const list: Statement[] = (Array.isArray(account.statements) ? account.statements : []).filter((entry: Statement) => entry.date !== date);
    list.push({ date, balance: round2(balance), bookBalance, difference, note, by: person(staff), at: new Date().toISOString() });
    list.sort((a, b) => a.date.localeCompare(b.date));
    await strapi.documents(ACCOUNT).update({ documentId: account.documentId, data: { statements: list.slice(-90) } });
    ctx.body = { data: { date, balance: round2(balance), bookBalance, difference } };
  },
});
