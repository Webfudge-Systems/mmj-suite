import { errors } from "@strapi/utils";
import { documentIds, idOf, paging, staffOf } from "../../stock/lib/common";
import { ENTRY, CATEGORY, ENTRY_POPULATE, clean, loadAccounts, orgOf, postEntry, requireAccount, requireBooks, round2, serializeEntry, validDate, voidEntry } from "../lib/ledger";

export default ({ strapi }: { strapi: any }) => ({
  /**
   * Entries with filters: accountId, kind, categoryId, employeeId, source, from, to, q, and status
   * (posted by default, "void" or "all"). The totals cover everything matching, not just the page.
   */
  async list(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const { page, pageSize } = paging(ctx.query, 40);
    const visible = (await loadAccounts(strapi, staff)).map((account: any) => account.id);
    const and: any[] = [{ $or: [{ account: { id: { $in: visible.length ? visible : [-1] } } }, { toAccount: { id: { $in: visible.length ? visible : [-1] } } }] }];
    const where: any = { ...orgOf(staff), $and: and };

    const status = ctx.query.status === "void" || ctx.query.status === "all" ? ctx.query.status : "posted";
    if (status !== "all") where.status = status;
    const accountId = idOf(ctx.query.accountId);
    if (accountId) and.push({ $or: [{ account: { id: accountId } }, { toAccount: { id: accountId } }] });
    if (["in", "out", "transfer"].includes(ctx.query.kind)) where.kind = ctx.query.kind;
    if (idOf(ctx.query.categoryId)) where.category = { id: idOf(ctx.query.categoryId) };
    if (idOf(ctx.query.employeeId)) where.employee = { id: idOf(ctx.query.employeeId) };
    if (["manual", "pos_day_close", "payslip"].includes(ctx.query.source)) where.source = ctx.query.source;
    const from = validDate(ctx.query.from);
    const to = validDate(ctx.query.to);
    if (from || to) where.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
    const q = typeof ctx.query.q === "string" ? ctx.query.q.trim() : "";
    if (q) and.push({ $or: [{ number: { $containsi: q } }, { party: { $containsi: q } }, { note: { $containsi: q } }, { reference: { $containsi: q } }, { category: { name: { $containsi: q } } }, { employee: { name: { $containsi: q } } }] });

    const result = await strapi.db.query(ENTRY).findPage({ where, page, pageSize, orderBy: [{ date: "desc" }, { id: "desc" }], populate: ENTRY_POPULATE });
    const all = await strapi.db.query(ENTRY).findMany({ where, select: ["id", "kind", "amount", "status"], limit: 100000 });
    let moneyIn = 0;
    let moneyOut = 0;
    let transfers = 0;
    for (const row of all) {
      if (row.status === "void") continue;
      if (row.kind === "in") moneyIn += Number(row.amount);
      else if (row.kind === "out") moneyOut += Number(row.amount);
      else transfers += Number(row.amount);
    }
    ctx.body = {
      data: result.results.map(serializeEntry),
      meta: { pagination: result.pagination, totals: { in: round2(moneyIn), out: round2(moneyOut), transfers: round2(transfers), count: all.length } },
    };
  },

  async get(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const entry = await strapi.db.query(ENTRY).findOne({ where: { id: idOf(ctx.params.id) ?? -1, ...orgOf(staff) }, populate: ENTRY_POPULATE });
    if (!entry) throw new errors.NotFoundError("Entry not found.");
    await requireAccount(strapi, staff, entry.account?.id);
    ctx.body = { data: serializeEntry(entry) };
  },

  /** Records money in, money out, or a transfer between two accounts. */
  async create(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const body = ctx.request.body ?? {};
    const entry = await postEntry(strapi, staff, {
      date: body.date,
      kind: body.kind,
      amount: body.amount,
      accountId: body.accountId,
      toAccountId: body.toAccountId,
      categoryId: body.categoryId,
      employeeId: body.employeeId,
      party: body.party,
      note: body.note,
      reference: body.reference,
      attachments: await documentIds(strapi, body.attachmentIds),
    });
    ctx.status = 201;
    ctx.body = { data: serializeEntry(entry) };
  },

  /** Changes what an entry says, not what it did: category, party, note, reference and bill photos. Amounts and accounts are fixed: void and re-enter. */
  async update(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const entry = await strapi.db.query(ENTRY).findOne({ where: { id: idOf(ctx.params.id) ?? -1, ...orgOf(staff) }, populate: ENTRY_POPULATE });
    if (!entry) throw new errors.NotFoundError("Entry not found.");
    await requireAccount(strapi, staff, entry.account?.id);
    if (entry.status === "void") throw new errors.ValidationError("A voided entry cannot be changed.");
    const body = ctx.request.body ?? {};
    const data: any = {};
    if (body.party !== undefined) data.party = clean(body.party, 120);
    if (body.note !== undefined) data.note = clean(body.note, 1000);
    if (body.reference !== undefined) data.reference = clean(body.reference, 60);
    if (body.attachmentIds !== undefined) data.attachments = await documentIds(strapi, body.attachmentIds);
    if (body.categoryId !== undefined && entry.kind !== "transfer" && entry.source === "manual") {
      const category = await strapi.db.query(CATEGORY).findOne({ where: { id: idOf(body.categoryId) ?? -1, ...orgOf(staff) } });
      if (!category || category.isActive === false) throw new errors.ValidationError("That category does not exist.");
      if (category.kind !== "both" && category.kind !== entry.kind) throw new errors.ValidationError(`${category.name} is for money ${category.kind === "in" ? "in" : "out"}.`);
      data.category = category.documentId;
    }
    await strapi.documents(ENTRY).update({ documentId: entry.documentId, data });
    ctx.body = { data: serializeEntry(await strapi.db.query(ENTRY).findOne({ where: { id: entry.id }, populate: ENTRY_POPULATE })) };
  },

  /** Takes an entry out of the balances. It stays on record, greyed, with the reason. */
  async void(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    const entry = await strapi.db.query(ENTRY).findOne({ where: { id: idOf(ctx.params.id) ?? -1, ...orgOf(staff) }, populate: ENTRY_POPULATE });
    if (!entry) throw new errors.NotFoundError("Entry not found.");
    await requireAccount(strapi, staff, entry.account?.id);
    const reason = clean(ctx.request.body?.reason, 300);
    if (!reason || reason.length < 3) throw new errors.ValidationError("Say why you are voiding it.");
    await voidEntry(strapi, staff, entry, reason);
    ctx.body = { data: serializeEntry(await strapi.db.query(ENTRY).findOne({ where: { id: entry.id }, populate: ENTRY_POPULATE })) };
  },
});
