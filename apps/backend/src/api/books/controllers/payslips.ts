import { errors } from "@strapi/utils";
import { idOf, paging, staffOf } from "../../stock/lib/common";
import { indiaDate, nextNumber } from "../../sales/lib/common";
import { EMPLOYEE, ENTRY, ENTRY_POPULATE, SALARY_CATEGORY, SLIP, clean, orgOf, person, postEntry, requireAccount, requireAdmin, round2, systemCategory, validDate, voidEntry } from "../lib/ledger";
import { EMPLOYEE_POPULATE, advanceTotals, display } from "./employees";

type Line = { label: string; amount: number };
type Deduction = Line & { kind: "advance" | "fine" | "other" };

const POPULATE = {
  employee: { select: ["id", "name", "role", "phone", "monthlySalary", "isActive"], populate: { staff: { select: ["id", "fullName", "username", "phone"] } } },
  paidFrom: { select: ["id", "name", "kind"] },
  entry: { select: ["id", "number"] },
  branch: { select: ["id", "name", "code"] },
  by: { select: ["id", "fullName", "username"] },
};

const validMonth = (value: unknown) => (typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null);
const daysIn = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();

function lines(raw: unknown, label: string): Line[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new errors.ValidationError(`${label} must be a list.`);
  return raw
    .map((item: any) => ({ label: clean(item?.label, 60), amount: round2(item?.amount) }))
    .filter((item) => item.label || item.amount)
    .map((item) => {
      if (!item.label) throw new errors.ValidationError(`Name each line under ${label.toLowerCase()}.`);
      if (!(item.amount > 0)) throw new errors.ValidationError(`${item.label}: enter an amount above zero.`);
      return { label: item.label, amount: item.amount };
    });
}

function deductionLines(raw: unknown): Deduction[] {
  const kinds = new Set(["advance", "fine", "other"]);
  return lines(raw, "Deductions").map((line, index) => {
    const kind = (raw as any[])[index]?.kind;
    return { ...line, kind: kinds.has(kind) ? kind : "other" };
  });
}

/** The slip's money, worked out from the base salary, days present and the extra lines. */
function work(base: number, month: string, daysPresent: unknown, earnings: Line[], deductions: Deduction[]) {
  const total = daysIn(month);
  const present = daysPresent === undefined || daysPresent === null || daysPresent === "" ? total : Number(daysPresent);
  if (!Number.isFinite(present) || present < 0 || present > total) throw new errors.ValidationError(`Days present must be between 0 and ${total}.`);
  const basic = round2((base * present) / total);
  const all: Line[] = [{ label: present === total ? "Basic salary" : `Basic salary (${present} of ${total} days)`, amount: basic }, ...earnings];
  const gross = round2(all.reduce((sum, line) => sum + line.amount, 0));
  const cut = round2(deductions.reduce((sum, line) => sum + line.amount, 0));
  if (cut > gross) throw new errors.ValidationError(`Deductions (${cut.toFixed(2)}) are more than the earnings (${gross.toFixed(2)}).`);
  return { daysInMonth: total, daysPresent: present, earnings: all, deductions, gross, totalDeductions: cut, net: round2(gross - cut) };
}

function serialize(slip: any) {
  return {
    id: slip.id,
    number: slip.number,
    month: slip.month,
    status: slip.status,
    employee: slip.employee ? { id: slip.employee.id, name: display(slip.employee).name, role: slip.employee.role ?? null, phone: display(slip.employee).phone } : null,
    employeeName: slip.employeeName,
    employeeRole: slip.employeeRole ?? null,
    baseSalary: round2(slip.baseSalary),
    daysInMonth: slip.daysInMonth ?? null,
    daysPresent: slip.daysPresent === null || slip.daysPresent === undefined ? null : Number(slip.daysPresent),
    earnings: (slip.earnings ?? []) as Line[],
    deductions: (slip.deductions ?? []) as Deduction[],
    gross: round2(slip.gross),
    totalDeductions: round2(slip.totalDeductions),
    net: round2(slip.net),
    paidOn: slip.paidOn ?? null,
    paidFrom: slip.paidFrom ? { id: slip.paidFrom.id, name: slip.paidFrom.name, kind: slip.paidFrom.kind } : null,
    entry: slip.entry ? { id: slip.entry.id, number: slip.entry.number } : null,
    note: slip.note ?? null,
    branch: slip.branch ? { id: slip.branch.id, name: slip.branch.name, code: slip.branch.code } : null,
    by: person(slip.by),
    createdAt: slip.createdAt,
  };
}

/** The shop's details for the printed slip, as on the invoice. */
async function sellerFor(strapi: any, staff: any, branch: any) {
  const organization = await strapi.db.query("api::organization.organization").findOne({ where: { id: staff.organization.id } });
  const full = branch ? await strapi.db.query("api::branch.branch").findOne({ where: { id: branch.id } }) : null;
  return {
    name: organization?.legalName || organization?.name,
    tradeName: organization?.name,
    gstin: full?.gstin || organization?.gstin || null,
    phone: full?.phone || organization?.phone || null,
    email: organization?.email ?? null,
    address: [full?.address, full?.city].filter(Boolean).join(", ") || null,
  };
}

async function loadSlip(strapi: any, staff: any, id: unknown) {
  const slip = await strapi.db.query(SLIP).findOne({ where: { id: idOf(id) ?? -1, ...orgOf(staff) }, populate: POPULATE });
  if (!slip) throw new errors.NotFoundError("Pay slip not found.");
  return slip;
}

async function checkAdvance(strapi: any, staff: any, employeeId: number, deductions: Deduction[], exceptSlip?: number) {
  const asked = deductions.filter((line) => line.kind === "advance").reduce((sum, line) => sum + line.amount, 0);
  if (!asked) return;
  const left = (await advanceTotals(strapi, staff, exceptSlip)).outstanding(employeeId);
  if (asked > left + 0.005) throw new errors.ValidationError(`Only ${left.toFixed(2)} of advance is left to take back from this employee.`);
}

export default ({ strapi }: { strapi: any }) => ({
  /** Pay slips: month, employeeId, status. */
  async list(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "see salaries");
    const { page, pageSize } = paging(ctx.query, 100);
    const where: any = orgOf(staff);
    if (validMonth(ctx.query.month)) where.month = ctx.query.month;
    if (idOf(ctx.query.employeeId)) where.employee = { id: idOf(ctx.query.employeeId) };
    if (ctx.query.status === "draft" || ctx.query.status === "paid") where.status = ctx.query.status;
    const result = await strapi.db.query(SLIP).findPage({ where, page, pageSize, orderBy: [{ month: "desc" }, { employeeName: "asc" }], populate: POPULATE });
    const all = await strapi.db.query(SLIP).findMany({ where, select: ["id", "gross", "net", "totalDeductions", "status"], limit: 20000 });
    ctx.body = {
      data: result.results.map(serialize),
      meta: {
        pagination: result.pagination,
        summary: {
          count: all.length,
          gross: round2(all.reduce((sum: number, slip: any) => sum + Number(slip.gross), 0)),
          deductions: round2(all.reduce((sum: number, slip: any) => sum + Number(slip.totalDeductions), 0)),
          net: round2(all.reduce((sum: number, slip: any) => sum + Number(slip.net), 0)),
          paid: all.filter((slip: any) => slip.status === "paid").length,
          paidNet: round2(all.filter((slip: any) => slip.status === "paid").reduce((sum: number, slip: any) => sum + Number(slip.net), 0)),
          drafts: all.filter((slip: any) => slip.status === "draft").length,
        },
      },
    };
  },

  /** A slip with what is needed to print it. */
  async get(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "see salaries");
    const slip = await loadSlip(strapi, staff, ctx.params.id);
    const totals = slip.employee ? await advanceTotals(strapi, staff, slip.status === "paid" ? undefined : slip.id) : null;
    ctx.body = { data: { ...serialize(slip), seller: await sellerFor(strapi, staff, slip.branch), advanceOutstanding: totals && slip.employee ? totals.outstanding(slip.employee.id) : 0 } };
  },

  /** Starts a slip for one employee and month. It stays a draft until it is paid. */
  async create(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "make pay slips");
    const body = ctx.request.body ?? {};
    const month = validMonth(body.month);
    if (!month) throw new errors.ValidationError("Choose the month.");
    const employee = await strapi.db.query(EMPLOYEE).findOne({ where: { id: idOf(body.employeeId) ?? -1, ...orgOf(staff) }, populate: { ...EMPLOYEE_POPULATE, branch: true } });
    if (!employee) throw new errors.ValidationError("Choose the employee.");
    if (await strapi.db.query(SLIP).findOne({ where: { employee: { id: employee.id }, month } })) throw new errors.ValidationError(`${employee.name} already has a slip for ${month}.`);
    const deductions = deductionLines(body.deductions);
    await checkAdvance(strapi, staff, employee.id, deductions);
    const sums = work(Number(employee.monthlySalary), month, body.daysPresent, lines(body.earnings, "Earnings"), deductions);
    const saved = await strapi.documents(SLIP).create({
      data: {
        number: await nextNumber(strapi, staff, "pay-slip", "PS"),
        month,
        employee: employee.documentId,
        employeeName: display(employee).name,
        employeeRole: employee.role ?? null,
        baseSalary: Number(employee.monthlySalary),
        ...sums,
        status: "draft",
        note: clean(body.note, 300),
        ...(employee.branch ? { branch: employee.branch.documentId } : {}),
        by: staff.documentId,
        organization: staff.organization.documentId,
      },
    });
    ctx.status = 201;
    ctx.body = { data: serialize(await loadSlip(strapi, staff, saved.id)) };
  },

  /** Makes a draft slip for every active employee who has none for the month. */
  async generate(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "make pay slips");
    const month = validMonth(ctx.request.body?.month);
    if (!month) throw new errors.ValidationError("Choose the month.");
    const employees = await strapi.db.query(EMPLOYEE).findMany({ where: { ...orgOf(staff), isActive: true }, populate: { ...EMPLOYEE_POPULATE, branch: true }, orderBy: { name: "asc" } });
    const existing = await strapi.db.query(SLIP).findMany({ where: { ...orgOf(staff), month }, select: ["id"], populate: { employee: { select: ["id"] } } });
    const have = new Set(existing.map((slip: any) => slip.employee?.id));
    let made = 0;
    for (const employee of employees) {
      if (have.has(employee.id)) continue;
      const sums = work(Number(employee.monthlySalary), month, undefined, [], []);
      await strapi.documents(SLIP).create({
        data: {
          number: await nextNumber(strapi, staff, "pay-slip", "PS"),
          month,
          employee: employee.documentId,
          employeeName: display(employee).name,
          employeeRole: employee.role ?? null,
          baseSalary: Number(employee.monthlySalary),
          ...sums,
          status: "draft",
          ...(employee.branch ? { branch: employee.branch.documentId } : {}),
          by: staff.documentId,
          organization: staff.organization.documentId,
        },
      });
      made += 1;
    }
    ctx.body = { data: { made, skipped: employees.length - made } };
  },

  /** Changes a draft slip: days present, extra earnings and deductions. */
  async update(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "change pay slips");
    const slip = await loadSlip(strapi, staff, ctx.params.id);
    if (slip.status !== "draft") throw new errors.ValidationError("A paid slip cannot be changed. Undo the payment first.");
    const body = ctx.request.body ?? {};
    const deductions = body.deductions !== undefined ? deductionLines(body.deductions) : (slip.deductions as Deduction[]);
    if (slip.employee) await checkAdvance(strapi, staff, slip.employee.id, deductions, slip.id);
    const earnings = body.earnings !== undefined ? lines(body.earnings, "Earnings") : (slip.earnings as Line[]).slice(1);
    const base = body.baseSalary !== undefined ? round2(body.baseSalary) : Number(slip.baseSalary);
    if (!(base >= 0)) throw new errors.ValidationError("Enter the base salary.");
    const sums = work(base, slip.month, body.daysPresent !== undefined ? body.daysPresent : slip.daysPresent, earnings, deductions);
    await strapi.documents(SLIP).update({ documentId: slip.documentId, data: { ...sums, baseSalary: base, ...(body.note !== undefined ? { note: clean(body.note, 300) } : {}) } });
    ctx.body = { data: serialize(await loadSlip(strapi, staff, slip.id)) };
  },

  async remove(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "delete pay slips");
    const slip = await loadSlip(strapi, staff, ctx.params.id);
    if (slip.status !== "draft") throw new errors.ValidationError("A paid slip cannot be deleted. Undo the payment first.");
    await strapi.documents(SLIP).delete({ documentId: slip.documentId });
    ctx.body = { data: { ok: true } };
  },

  /** Pays the net salary from an account: one money-out entry, and the slip becomes paid. */
  async pay(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "pay salaries");
    const slip = await loadSlip(strapi, staff, ctx.params.id);
    if (slip.status === "paid") throw new errors.ValidationError("This slip is already paid.");
    if (!(Number(slip.net) > 0)) throw new errors.ValidationError("There is nothing to pay on this slip.");
    const body = ctx.request.body ?? {};
    const account = await requireAccount(strapi, staff, body.accountId, { active: true });
    if (slip.employee) await checkAdvance(strapi, staff, slip.employee.id, slip.deductions as Deduction[], slip.id);
    const date = validDate(body.date) ?? indiaDate();
    const category = await systemCategory(strapi, staff, SALARY_CATEGORY);
    const entry = await postEntry(strapi, staff, {
      date,
      kind: "out",
      amount: slip.net,
      accountId: account.id,
      categoryId: category.id,
      employeeId: slip.employee?.id,
      party: slip.employeeName,
      note: `Salary for ${slip.month}, ${slip.number}`,
      reference: clean(body.reference, 60),
      source: "payslip",
      sourceKey: `payslip:${slip.id}:${Date.now()}`,
      meta: { slipId: slip.id, month: slip.month },
    });
    const entryDoc = await strapi.db.query(ENTRY).findOne({ where: { id: entry.id }, select: ["documentId"] });
    await strapi.documents(SLIP).update({ documentId: slip.documentId, data: { status: "paid", paidOn: date, paidFrom: account.documentId, entry: entryDoc.documentId } });
    ctx.body = { data: serialize(await loadSlip(strapi, staff, slip.id)) };
  },

  /** Takes a payment back: the money-out entry is voided and the slip is a draft again. */
  async unpay(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "undo salary payments");
    const slip = await loadSlip(strapi, staff, ctx.params.id);
    if (slip.status !== "paid") throw new errors.ValidationError("This slip is not paid.");
    if (slip.entry) {
      const entry = await strapi.db.query(ENTRY).findOne({ where: { id: slip.entry.id }, populate: ENTRY_POPULATE });
      if (entry && entry.status === "posted") await voidEntry(strapi, staff, entry, clean(ctx.request.body?.reason, 300) ?? `Payment of ${slip.number} undone`, { force: true });
    }
    await strapi.documents(SLIP).update({ documentId: slip.documentId, data: { status: "draft", paidOn: null, paidFrom: null, entry: null } });
    ctx.body = { data: serialize(await loadSlip(strapi, staff, slip.id)) };
  },
});
