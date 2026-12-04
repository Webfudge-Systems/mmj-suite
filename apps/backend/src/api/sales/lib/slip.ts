import { errors } from "@strapi/utils";
import { roundBill, spreadBillDiscount, toPaise, toRupees } from "../../../utils/pricing";
import type { Staff } from "../../../utils/staff";
import { serializeImage } from "../../stock/lib/serialize";
import { priceOf } from "../../floor/controllers/floor";
import { latestRateCard } from "./bill";
import { rules } from "./common";

/** What a salesperson may take off one bill when the owner has not set a limit for them. */
export const DEFAULT_BILL_DISCOUNT = 1000;

/** Rupees this person may discount on one bill. Null means no limit, which only the owner has. */
export function billDiscountLimit(staff: Staff & { maxBillDiscount?: number | null }): number | null {
  if (staff.staffRole === "owner") return null;
  return staff.maxBillDiscount ?? DEFAULT_BILL_DISCOUNT;
}

type Priced = { taxableValue: number; gst: number };

/** Totals with a discount taken off the taxable value, so GST falls with it. */
export function slipTotals(prices: Priced[], discount: number) {
  const split = spreadBillDiscount(prices, discount);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const taxable = sum(prices.map((price) => toPaise(price.taxableValue)));
  const gst = sum(prices.map((price) => toPaise(price.gst)));
  const off = sum(split.map((line) => line.discount));
  const taxableAfter = sum(split.map((line) => line.taxable));
  const gstAfter = sum(split.map((line) => line.gst));
  const { rounded, roundOff } = roundBill(toRupees(taxableAfter + gstAfter));
  return {
    subtotal: toRupees(taxable),
    discount: toRupees(off),
    taxable: toRupees(taxableAfter),
    gst: toRupees(gstAfter),
    roundOff,
    totalBefore: roundBill(toRupees(taxable + gst)).rounded,
    total: rounded,
  };
}

/** The estimate as the customer sees it: each piece's price, the discount and the amount to pay. */
export async function buildSlip(strapi: any, staff: Staff, items: any[], discount: number) {
  const card = await latestRateCard(strapi, staff.organization.id);
  const hallmark = rules(staff).hallmarkCharge;
  const lines = items.map((item) => {
    const pricing = card ? priceOf(item, card, hallmark) : null;
    return {
      itemId: item.id,
      tagNumber: item.tagNumber,
      name: item.design?.name ?? item.tagNumber,
      purity: item.purity,
      netWeight: Number(item.netWeight),
      photo: item.photos?.[0] ? serializeImage(item.photos[0]) : null,
      pricing,
    };
  });
  if (lines.some((line) => !line.pricing)) throw new errors.ValidationError("A piece has no price today. Add today's rate card first.");
  return { lines, rateCard: card ? { id: card.id, effectiveFrom: card.effectiveFrom } : null, ...slipTotals(lines.map((line) => line.pricing!), discount) };
}

/** Rejects a discount the salesperson may not give. */
export function checkDiscount(staff: Staff & { maxBillDiscount?: number | null }, discount: number, subtotal: number) {
  if (discount < 0 || !Number.isFinite(discount)) throw new errors.ValidationError("The discount must be zero or more.");
  if (discount > subtotal) throw new errors.ValidationError("The discount can't be more than the bill.");
  const limit = billDiscountLimit(staff);
  if (limit !== null && discount > limit) throw new errors.ForbiddenError(`You can give up to ₹${limit.toLocaleString("en-IN")} off a bill. Ask a manager for more.`);
}
