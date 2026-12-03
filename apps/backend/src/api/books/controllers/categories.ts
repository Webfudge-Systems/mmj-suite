import { errors } from "@strapi/utils";
import { idOf, staffOf } from "../../stock/lib/common";
import { CATEGORY, ENTRY, clean, ensureCategories, orgOf, requireAdmin, requireBooks } from "../lib/ledger";

const serialize = (category: any, uses = 0) => ({ id: category.id, name: category.name, kind: category.kind, isSystem: !!category.isSystem, isActive: category.isActive !== false, uses });

export default ({ strapi }: { strapi: any }) => ({
  async list(ctx: any) {
    const staff = staffOf(ctx);
    requireBooks(staff);
    await ensureCategories(strapi, staff);
    const categories = await strapi.db.query(CATEGORY).findMany({ where: orgOf(staff), orderBy: [{ kind: "asc" }, { name: "asc" }] });
    const entries = await strapi.db.query(ENTRY).findMany({ where: { ...orgOf(staff), status: "posted" }, select: ["id"], populate: { category: { select: ["id"] } }, limit: 200000 });
    const uses = new Map<number, number>();
    for (const entry of entries) if (entry.category) uses.set(entry.category.id, (uses.get(entry.category.id) ?? 0) + 1);
    ctx.body = { data: categories.map((category: any) => serialize(category, uses.get(category.id) ?? 0)) };
  },

  /** Adds a category, or renames or hides one. Owner and accountant. */
  async save(ctx: any) {
    const staff = staffOf(ctx);
    requireAdmin(staff, "change categories");
    const body = ctx.request.body ?? {};
    const id = idOf(ctx.params.id);
    const existing = id ? await strapi.db.query(CATEGORY).findOne({ where: { id, ...orgOf(staff) } }) : null;
    if (id && !existing) throw new errors.NotFoundError("Category not found.");
    if (existing?.isSystem && (body.isActive === false || (body.name !== undefined && clean(body.name, 60) !== existing.name))) {
      throw new errors.ValidationError(`${existing.name} is used by the books themselves. It cannot be renamed or hidden.`);
    }
    const name = clean(body.name ?? existing?.name, 60);
    if (!name) throw new errors.ValidationError("Enter the category name.");
    const kind = existing?.kind ?? body.kind;
    if (!["in", "out", "both"].includes(kind)) throw new errors.ValidationError("Choose money in or money out.");
    const clash = await strapi.db.query(CATEGORY).findOne({ where: { ...orgOf(staff), name: { $eqi: name }, ...(id ? { id: { $ne: id } } : {}) } });
    if (clash) throw new errors.ValidationError(`There is already a category called ${clash.name}.`);
    let saved: any;
    if (existing) {
      saved = await strapi.documents(CATEGORY).update({ documentId: existing.documentId, data: { name, ...(body.isActive !== undefined ? { isActive: body.isActive !== false } : {}) } });
    } else {
      saved = await strapi.documents(CATEGORY).create({ data: { name, kind, isActive: true, isSystem: false, organization: staff.organization.documentId } });
    }
    ctx.status = existing ? 200 : 201;
    ctx.body = { data: serialize(await strapi.db.query(CATEGORY).findOne({ where: { id: saved.id } })) };
  },
});
