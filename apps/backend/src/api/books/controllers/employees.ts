import { errors } from "@strapi/utils";
import { requireBranch } from "../../../utils/staff";
import { idOf, staffOf } from "../../stock/lib/common";
import { indiaDate } from "../../sales/lib/common";
import { ADVANCE_CATEGORY, EMPLOYEE, ENTRY, ENTRY_POPULATE, SLIP, clean, orgOf, postEntry, requireAdmin, round2, serializeEntry, systemCategory, validDate } from "../lib/ledger";

type Deduction = { label: string; amount: number; kind: "advance" | "fine" | "other" };

/** Advances given to employees, and what pay slips have taken back. Keyed by employee id. */
export async function advanceTotals(strapi: any, staff: any, exceptSlip?: number) {
  const given = new Map<number, number>();
  const recovered = new Map<number, number>();
  const advances = await strapi.db.query(ENTRY).findMany({
    where: { ...orgOf(staff), status: "posted", kind: "out", category: { name: ADVANCE_CATEGORY }, employee: { id: { $notNull: true } } },
    select: ["id", "amount"],
    populate: { employee: { select: ["id"] } },
    limit: 50000,
  });
  for (const row of advances) given.set(row.employee.id, (given.get(row.employee.id) ?? 0) + Number(row.amount));
  const slips = await strapi.db.query(SLIP).findMany({ where: { ...orgOf(staff), status: "paid", ...(exceptSlip ? { id: { $ne: exceptSlip } } : {}) }, select: ["id", "deductions"], populate: { employee: { select: ["id"] } }, limit: 50000 });
  for (const slip of slips) {
    if (!slip.employee) continue;
    for (const item of (slip.deductions ?? []) as Deduction[]) if (item.kind === "advance") recovered.set(slip.employee.id, (recovered.get(slip.employee.id) ?? 0) + Number(item.amount));
  }
  return { given, recovered, outstanding: (employeeId: number) => Math.max(0, round2((given.get(employeeId) ?? 0) - (recovered.get(employeeId) ?? 0))) };
}

const serialize = (employee: any, extra: Record<string, unknown> = {}) => ({
  id: employee.id,
  name: employee.name,
  role: employee.role ?? null,
  phone: employee.phone ?? null,
  monthlySalary: round2(employee.monthlySalary),
  joinedOn: employee.joinedOn ?? null,
  leftOn: employee.leftOn ?? null,
  isActive: employee.isActive !== false,
  bankDetails: employee.bankDetails ?? null,
  notes: employee.notes ?? null,
  branch: employee.branch ? { id: employee.branch.id, name: employee.branch.name, code: employee.branch.code } : null,
  ...extra,
});

const POPULATE = { branch: { select: ["id", "name", "code"] } };

export default ({ strapi }: { strapi: any }) => ({
  async list(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "see salaries");
    const where: any = orgOf(staff);
    if (ctx.query.active === "true") where.isActive = true;
    const employees = await strapi.db.query(EMPLOYEE).findMany({ where, orderBy: [{ isActive: "desc" }, { name: "asc" }], populate: POPULATE });
    const totals = await advanceTotals(strapi, staff);
    const slips = await strapi.db.query(SLIP).findMany({ where: { ...orgOf(staff), status: "paid" }, select: ["id", "month", "net"], populate: { employee: { select: ["id"] } }, orderBy: { month: "desc" }, limit: 50000 });
    const last = new Map<number, string>();
    for (const slip of slips) if (slip.employee && !last.has(slip.employee.id)) last.set(slip.employee.id, slip.month);
    const month = indiaDate().slice(0, 7);
    ctx.body = {
      data: employees.map((employee: any) => serialize(employee, { advanceOutstanding: totals.outstanding(employee.id), lastPaidMonth: last.get(employee.id) ?? null })),
      meta: {
        currentMonth: month,
        payroll: round2(employees.filter((employee: any) => employee.isActive !== false).reduce((sum: number, employee: any) => sum + Number(employee.monthlySalary), 0)),
        advanceOutstanding: round2(employees.reduce((sum: number, employee: any) => sum + totals.outstanding(employee.id), 0)),
      },
    };
  },

  async get(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "see salaries");
    const employee = await strapi.db.query(EMPLOYEE).findOne({ where: { id: idOf(ctx.params.id) ?? -1, ...orgOf(staff) }, populate: POPULATE });
    if (!employee) throw new errors.NotFoundError("Employee not found.");
    const totals = await advanceTotals(strapi, staff);
    const slips = await strapi.db.query(SLIP).findMany({ where: { employee: { id: employee.id } }, orderBy: [{ month: "desc" }, { id: "desc" }] });
    const advances = await strapi.db.query(ENTRY).findMany({
      where: { ...orgOf(staff), kind: "out", category: { name: ADVANCE_CATEGORY }, employee: { id: employee.id } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      populate: ENTRY_POPULATE,
      limit: 200,
    });
    ctx.body = {
      data: serialize(employee, {
        advanceGiven: round2(totals.given.get(employee.id) ?? 0),
        advanceRecovered: round2(totals.recovered.get(employee.id) ?? 0),
        advanceOutstanding: totals.outstanding(employee.id),
        payslips: slips.map((slip: any) => ({ id: slip.id, number: slip.number, month: slip.month, gross: round2(slip.gross), totalDeductions: round2(slip.totalDeductions), net: round2(slip.net), status: slip.status, paidOn: slip.paidOn ?? null })),
        advances: advances.map(serializeEntry),
      }),
    };
  },

  async save(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "change employees");
    const body = ctx.request.body ?? {};
    const id = idOf(ctx.params.id);
    const existing = id ? await strapi.db.query(EMPLOYEE).findOne({ where: { id, ...orgOf(staff) } }) : null;
    if (id && !existing) throw new errors.NotFoundError("Employee not found.");
    const name = clean(body.name ?? existing?.name, 80);
    if (!name) throw new errors.ValidationError("Enter the employee's name.");
    const salary = round2(body.monthlySalary ?? existing?.monthlySalary ?? 0);
    if (!(salary >= 0) || salary > 10000000) throw new errors.ValidationError("Enter the monthly salary.");
    const data: any = {
      name,
      role: body.role !== undefined ? clean(body.role, 60) : (existing?.role ?? null),
      phone: body.phone !== undefined ? (typeof body.phone === "string" ? body.phone.replace(/[^\d+]/g, "").slice(0, 15) || null : null) : (existing?.phone ?? null),
      monthlySalary: salary,
      joinedOn: body.joinedOn !== undefined ? validDate(body.joinedOn) : (existing?.joinedOn ?? null),
      leftOn: body.leftOn !== undefined ? validDate(body.leftOn) : (existing?.leftOn ?? null),
      bankDetails: body.bankDetails !== undefined ? clean(body.bankDetails, 500) : (existing?.bankDetails ?? null),
      notes: body.notes !== undefined ? clean(body.notes, 500) : (existing?.notes ?? null),
    };
    if (body.isActive !== undefined) data.isActive = body.isActive !== false;
    if (body.branchId) data.branch = (await requireBranch(strapi, staff, body.branchId)).documentId;
    let saved: any;
    if (existing) saved = await strapi.documents(EMPLOYEE).update({ documentId: existing.documentId, data });
    else saved = await strapi.documents(EMPLOYEE).create({ data: { ...data, isActive: true, organization: staff.organization.documentId } });
    ctx.status = existing ? 200 : 201;
    ctx.body = { data: serialize(await strapi.db.query(EMPLOYEE).findOne({ where: { id: saved.id }, populate: POPULATE })) };
  },

  /** Gives an advance: money out of an account, to be taken back on a later pay slip. */
  async advance(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "give advances");
    const employee = await strapi.db.query(EMPLOYEE).findOne({ where: { id: idOf(ctx.params.id) ?? -1, ...orgOf(staff) } });
    if (!employee) throw new errors.NotFoundError("Employee not found.");
    const body = ctx.request.body ?? {};
    const category = await systemCategory(strapi, staff, ADVANCE_CATEGORY);
    const entry = await postEntry(strapi, staff, {
      date: validDate(body.date) ?? indiaDate(),
      kind: "out",
      amount: body.amount,
      accountId: body.accountId,
      categoryId: category.id,
      employeeId: employee.id,
      party: employee.name,
      note: clean(body.note, 300) ?? `Advance to ${employee.name}`,
      meta: { purpose: "advance" },
    });
    ctx.status = 201;
    ctx.body = { data: serializeEntry(entry) };
  },
});
