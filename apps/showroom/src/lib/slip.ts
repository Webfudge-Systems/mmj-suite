import type { PiecePricing } from "@webfudge/utils/api";
import type { BasketItem } from "./floor";

const paise = (rupees: number) => Math.round(rupees * 100);

/**
 * The basket's totals with the discount spread over the pieces by value and
 * taken off before GST. The same arithmetic as the server's slip and the
 * counter's invoice, so the three always agree.
 */
export function totals(items: { taxableValue: number; gst: number }[], discount: number) {
  const taxable = items.map((item) => paise(item.taxableValue));
  const sum = taxable.reduce((total, value) => total + value, 0);
  const off = Math.min(Math.max(paise(discount), 0), sum);
  let left = off;
  let taxableAfter = 0;
  let gstAfter = 0;
  let gstBefore = 0;
  items.forEach((item, index) => {
    const share = index === items.length - 1 ? left : Math.min(left, sum ? Math.floor((off * taxable[index]) / sum) : 0);
    left -= share;
    const keep = taxable[index] - share;
    const gst = paise(item.gst);
    taxableAfter += keep;
    gstBefore += gst;
    gstAfter += taxable[index] ? Math.round((gst * keep) / taxable[index]) : gst;
  });
  const exact = taxableAfter + gstAfter;
  const rounded = Math.round(exact / 100) * 100;
  return { subtotal: sum / 100, discount: off / 100, gst: gstAfter / 100, roundOff: (rounded - exact) / 100, before: Math.round((sum + gstBefore) / 100), total: rounded / 100 };
}

export function basketItem(source: { id: number; tagNumber: string; name: string; purity: string; netWeight: number; image: string | null }, pricing: Pick<PiecePricing, "price" | "taxableValue" | "gst">): BasketItem {
  return { ...source, price: pricing.price, taxableValue: pricing.taxableValue, gst: pricing.gst };
}
