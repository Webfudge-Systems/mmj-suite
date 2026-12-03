import { staffOf } from "../../stock/lib/common";
import { indiaDate } from "../../sales/lib/common";
import { ADMIN_ROLES, CATEGORY, DAY_CLOSE, EMPLOYEE, ENTRY, ENTRY_POPULATE, SLIP, balanceOf, ensureCategories, loadAccounts, loadLite, orgOf, person, requireBooks, round2, serializeEntry, validDate, type Lite } from "../lib/ledger";
import { serializeAccount } from "./accounts";

/** Entries that touch the accounts this person may see. */
const touching = (entries: Lite[], ids: Set<number>) => entries.filter((entry) => (entry.accountId !== null && ids.has(entry.accountId)) || (entry.toAccountId !== null && ids.has(entry.toAccountId)));

export default ({ strapi }: { strapi: any }) => ({
  /** One day in the books: each account's opening, money in and out, closing; and that day's entries. */
  async day(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const date = validDate(ctx.query.date) ?? indiaDate();
    const accounts = (await loadAccounts(strapi, staff, { isActive: true })).filter((account: any) => account.openingDate <= date);
    const ids = new Set<number>(accounts.map((account: any) => account.id));
    const entries = touching(await loadLite(strapi, staff), ids);

    const rows = [];
    for (const account of accounts) {
      let moneyIn = 0;
      let moneyOut = 0;
      let transferIn = 0;
      let transferOut = 0;
      for (const entry of entries) {
        if (entry.date !== date) continue;
        const change = entry.kind === "transfer" ? (entry.accountId === account.id ? -entry.amount : entry.toAccountId === account.id ? entry.amount : 0) : entry.accountId === account.id ? (entry.kind === "in" ? entry.amount : -entry.amount) : 0;
        if (entry.kind === "transfer") {
          if (change > 0) transferIn += change;
          else if (change < 0) transferOut -= change;
        } else if (change > 0) moneyIn += change;
        else if (change < 0) moneyOut -= change;
      }
      const opening = balanceOf(account, entries, { before: date });
      const closing = balanceOf(account, entries, { through: date });
      const statements = Array.isArray(account.statements) ? account.statements : [];
      const pos = account.kind === "cash" && account.branch
        ? await strapi.db.query(DAY_CLOSE).findOne({ where: { branch: { id: account.branch.id }, date }, populate: { closedBy: { select: ["id", "fullName", "username"] } } })
        : null;
      rows.push({
        account: serializeAccount(account, closing),
        opening,
        in: round2(moneyIn),
        out: round2(moneyOut),
        transferIn: round2(transferIn),
        transferOut: round2(transferOut),
        closing,
        statement: statements.find((entry: any) => entry.date === date) ?? null,
        posClose: pos ? { countedCash: Number(pos.countedCash), expectedCash: Number(pos.expectedCash), difference: Number(pos.difference), closedBy: person(pos.closedBy) } : null,
      });
    }

    const accountFilter = [...ids];
    const list = accountFilter.length
      ? await strapi.db.query(ENTRY).findMany({
          where: { ...orgOf(staff), date, $or: [{ account: { id: { $in: accountFilter } } }, { toAccount: { id: { $in: accountFilter } } }] },
          orderBy: { id: "asc" },
          populate: ENTRY_POPULATE,
        })
      : [];
    ctx.body = {
      data: {
        date,
        accounts: rows,
        totals: {
          opening: round2(rows.reduce((sum, row) => sum + row.opening, 0)),
          in: round2(rows.reduce((sum, row) => sum + row.in, 0)),
          out: round2(rows.reduce((sum, row) => sum + row.out, 0)),
          closing: round2(rows.reduce((sum, row) => sum + row.closing, 0)),
        },
        entries: list.map(serializeEntry),
      },
    };
  },

  /** The dashboard: balances, today and this month, where the money went, the latest entries. */
  async dashboard(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    await ensureCategories(strapi, staff);
    const today = indiaDate();
    const month = today.slice(0, 7);
    const accounts = await loadAccounts(strapi, staff, { isActive: true });
    const ids = new Set<number>(accounts.map((account: any) => account.id));
    const entries = touching(await loadLite(strapi, staff), ids);

    const balances = accounts.map((account: any) => serializeAccount(account, balanceOf(account, entries)));
    const sum = (rows: { balance: number }[]) => round2(rows.reduce((total: number, row: { balance: number }) => total + row.balance, 0));

    const flow = (match: (entry: Lite) => boolean) => {
      let moneyIn = 0;
      let moneyOut = 0;
      for (const entry of entries) {
        if (entry.kind === "transfer" || !match(entry)) continue;
        if (entry.kind === "in") moneyIn += entry.amount;
        else moneyOut += entry.amount;
      }
      return { in: round2(moneyIn), out: round2(moneyOut) };
    };

    const monthEntries = await strapi.db.query(ENTRY).findMany({
      where: { ...orgOf(staff), status: "posted", kind: "out", date: { $gte: `${month}-01`, $lte: `${month}-31` }, source: { $ne: "pos_day_close" } },
      select: ["id", "amount"],
      populate: { category: { select: ["id", "name"] }, account: { select: ["id"] } },
      limit: 20000,
    });
    const byCategory = new Map<string, number>();
    for (const row of monthEntries) {
      if (!row.account || !ids.has(row.account.id)) continue;
      const name = row.category?.name ?? "Uncategorised";
      byCategory.set(name, (byCategory.get(name) ?? 0) + Number(row.amount));
    }
    const spend = [...byCategory.entries()].map(([name, amount]) => ({ name, amount: round2(amount) })).sort((a, b) => b.amount - a.amount);

    const recent = ids.size
      ? await strapi.db.query(ENTRY).findMany({
          where: { ...orgOf(staff), status: "posted", $or: [{ account: { id: { $in: [...ids] } } }, { toAccount: { id: { $in: [...ids] } } }] },
          orderBy: [{ date: "desc" }, { id: "desc" }],
          limit: 8,
          populate: ENTRY_POPULATE,
        })
      : [];

    let salaries: { employees: number; unpaid: number; month: string } | null = null;
    if (ADMIN_ROLES.includes(staff.staffRole)) {
      const employees = await strapi.db.query(EMPLOYEE).findMany({ where: { ...orgOf(staff), isActive: true }, select: ["id"] });
      const paid = await strapi.db.query(SLIP).findMany({ where: { ...orgOf(staff), month, status: "paid" }, select: ["id"], populate: { employee: { select: ["id"] } } });
      const paidIds = new Set(paid.map((slip: any) => slip.employee?.id));
      salaries = { employees: employees.length, unpaid: employees.filter((employee: any) => !paidIds.has(employee.id)).length, month };
    }
    const categories = await strapi.db.query(CATEGORY).count({ where: orgOf(staff) });

    ctx.body = {
      data: {
        today,
        accounts: balances,
        totals: { all: sum(balances), cash: sum(balances.filter((row: any) => row.kind === "cash")), bank: sum(balances.filter((row: any) => row.kind === "bank")) },
        todayFlow: flow((entry) => entry.date === today),
        monthFlow: flow((entry) => entry.date.slice(0, 7) === month),
        posThisMonth: round2(entries.filter((entry) => entry.source === "pos_day_close" && entry.date.slice(0, 7) === month).reduce((total, entry) => total + (entry.kind === "in" ? entry.amount : -entry.amount), 0)),
        spend,
        recent: recent.map(serializeEntry),
        salaries,
        categories,
      },
    };
  },
});
