import { staffOf } from "../../stock/lib/common";
import { idOf } from "../../stock/lib/common";
import { indiaDate } from "../../sales/lib/common";
import { ENTRY, loadAccounts, orgOf, requireBooks, round2, validDate } from "../lib/ledger";

/** Entries in a period that touch the accounts this person may see, with their category. */
async function periodEntries(strapi: any, staff: any, query: any, from: string, to: string) {
  const visible = (await loadAccounts(strapi, staff)).map((account: any) => account.id);
  const accountId = idOf(query.accountId);
  const ids = accountId ? visible.filter((id: number) => id === accountId) : visible;
  if (!ids.length) return [];
  return strapi.db.query(ENTRY).findMany({
    where: { ...orgOf(staff), status: "posted", kind: { $ne: "transfer" }, date: { $gte: from, $lte: to }, account: { id: { $in: ids } } },
    select: ["id", "date", "kind", "amount", "source"],
    populate: { category: { select: ["id", "name"] } },
    limit: 200000,
  });
}

export default ({ strapi }: { strapi: any }) => ({
  /** Money in and out by category over a period. Transfers are not income or spending, so they are left out. */
  async categories(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const today = indiaDate();
    const from = validDate(ctx.query.from) ?? `${today.slice(0, 7)}-01`;
    const to = validDate(ctx.query.to) ?? today;
    const rows = await periodEntries(strapi, staff, ctx.query, from, to);
    const map = new Map<string, { category: { id: number | null; name: string }; in: number; out: number; count: number }>();
    for (const row of rows) {
      const key = String(row.category?.id ?? 0);
      const entry = map.get(key) ?? { category: { id: row.category?.id ?? null, name: row.category?.name ?? "Uncategorised" }, in: 0, out: 0, count: 0 };
      if (row.kind === "in") entry.in += Number(row.amount);
      else entry.out += Number(row.amount);
      entry.count += 1;
      map.set(key, entry);
    }
    const data = [...map.values()].map((entry) => ({ ...entry, in: round2(entry.in), out: round2(entry.out) })).sort((a, b) => b.out + b.in - (a.out + a.in));
    ctx.body = {
      data,
      meta: { from, to, totals: { in: round2(data.reduce((sum, row) => sum + row.in, 0)), out: round2(data.reduce((sum, row) => sum + row.out, 0)), count: rows.length } },
    };
  },

  /** A year, month by month: money in, money out, what the POS counter brought in. */
  async monthly(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const year = /^\d{4}$/.test(String(ctx.query.year)) ? String(ctx.query.year) : indiaDate().slice(0, 4);
    const rows = await periodEntries(strapi, staff, ctx.query, `${year}-01-01`, `${year}-12-31`);
    const months = Array.from({ length: 12 }, (_, index) => ({ month: `${year}-${String(index + 1).padStart(2, "0")}`, in: 0, out: 0, pos: 0, count: 0 }));
    for (const row of rows) {
      const slot = months[Number(String(row.date).slice(5, 7)) - 1];
      if (!slot) continue;
      const amount = Number(row.amount);
      if (row.kind === "in") slot.in += amount;
      else slot.out += amount;
      if (row.source === "pos_day_close") slot.pos += row.kind === "in" ? amount : -amount;
      slot.count += 1;
    }
    const data = months.map((slot) => ({ ...slot, in: round2(slot.in), out: round2(slot.out), pos: round2(slot.pos), net: round2(slot.in - slot.out) }));
    ctx.body = { data, meta: { year, totals: { in: round2(data.reduce((sum, row) => sum + row.in, 0)), out: round2(data.reduce((sum, row) => sum + row.out, 0)) } } };
  },
});
