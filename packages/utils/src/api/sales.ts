import type { Purity } from "@webfudge/config";
import type { BranchRef, ImageRef } from "./stock";

/** Response shapes of the /api/sales and /api/floor endpoints. */

export type PaymentMode = "cash" | "upi" | "card" | "bank_transfer" | "cheque";
export type Payment = { mode: PaymentMode; amount: number; reference: string | null };

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
};

export type Customer = {
  id: number;
  name: string;
  phone: string;
  altPhone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  pan: string | null;
  gstin: string | null;
  notes: string | null;
  birthDate: string | null;
  anniversaryDate: string | null;
  loyaltyPoints: number;
  tags: string[];
  source: string | null;
  /** The customer agreed to receive offers and campaign messages. */
  marketingOptIn: boolean;
  createdAt: string;
};

/** A customer row on the customer list, with their buying history in brief. */
export type CustomerWithStats = Customer & { stats: { bills: number; spent: number; lastBillAt: string | null } };

export type CustomerRef = { id: number; name: string; phone: string; pan: string | null };

export type CustomerDetail = Customer & {
  summary?: { bills: number; spent: number; averageBill: number; pieces: number; firstBillAt: string | null; lastBillAt: string | null };
  oldGold?: { id: number; number: string; kind: "exchange" | "purchase"; totalValue: number; createdAt: string }[];
  invoices: { id: number; number: string; invoiceDate: string; total: number; status: "paid" | "cancelled"; pieces?: number; items?: string[] }[];
  advances: { id: number; number: string; balance: number; lockedPurity: Purity | null; lockedRate: number | null; lockedWeightLeft: number | null; validUntil: string | null }[];
  creditNotes: { id: number; number: string; balance: number }[];
};

export type EstimateLine = { itemId: number; tagNumber: string };

export type BillLine = {
  itemId: number;
  tagNumber: string;
  huid: string | null;
  hsn: string;
  description: string;
  designCode: string | null;
  category: string | null;
  metal: string;
  purity: Purity;
  grossWeight: number;
  stoneWeight: number;
  netWeight: number;
  ratePerGram: number;
  todayRate: number;
  lockedGrams: number;
  making: { type: "per_gram" | "percent" | "fixed"; value: number };
  metalValue: number;
  makingCharge: number;
  makingDiscount: number;
  stoneValue: number;
  otherCharges: number;
  taxableValue: number;
  gst: number;
  total: number;
  returnedAt?: string | null;
  creditNoteNumber?: string | null;
};

export type OldGoldLine = {
  description: string;
  metal: "gold" | "silver";
  grossWeight: number;
  lessWeight: number;
  fineness: number;
  pureRate: number;
  deductionPercent: number;
  netWeight: number;
  fineWeight: number;
  value: number;
};

export type Quote = {
  customer: CustomerRef | null;
  estimate: { id: number; number: string } | null;
  rateCard: { id: number; effectiveFrom: string };
  lines: BillLine[];
  taxableValue: number;
  gst: number;
  cgst: number;
  sgst: number;
  roundOff: number;
  total: number;
  oldGold: { lines: OldGoldLine[]; value: number };
  creditNotes: { id: number; number: string; used: number }[];
  creditNoteUsed: number;
  advances: { id: number; number: string; used: number; lockedGrams: number }[];
  advanceUsed: number;
  amountDue: number;
  panRequired: boolean;
  panMissing: boolean;
  cashAllowed: number;
  discountLimitPercent: number;
  warnings: string[];
};

/** An estimate as the customer sees it: each piece, the discount and the amount to pay. */
export type Slip = {
  lines: { itemId: number; tagNumber: string; name: string; purity: Purity; netWeight: number; photo: ImageRef | null; pricing: PiecePricing | null }[];
  rateCard: { id: number; effectiveFrom: string } | null;
  subtotal: number;
  discount: number;
  taxable: number;
  gst: number;
  roundOff: number;
  totalBefore: number;
  total: number;
};

export type Estimate = {
  id: number;
  number: string;
  status: "open" | "billed" | "cancelled";
  note: string | null;
  /** Rupees taken off the whole bill before GST. */
  discount: number;
  createdAt: string;
  billedAt: string | null;
  cancelledAt: string | null;
  lines: EstimateLine[];
  customer: CustomerRef | null;
  salesperson: string | null;
  branch: BranchRef | null;
  invoice: { id: number; number: string } | null;
  quote?: Quote | { error: string } | null;
  slip?: Slip | { error: string } | null;
};

export type InvoiceSummary = {
  id: number;
  number: string;
  status: "paid" | "cancelled";
  invoiceDate: string;
  customer: { id: number; name: string; phone: string; address: string | null; pan: string | null; gstin: string | null };
  total: number;
  amountDue: number;
  pieces: number;
  branch: BranchRef | null;
  salesperson: string | null;
  cashier: string | null;
};

/** Totals for the invoice list's cards (?stats=true). */
export type InvoiceStats = {
  today: { count: number; total: number };
  month: { count: number; total: number };
  cancelledThisMonth: number;
  averageBill: number;
};

export type Invoice = InvoiceSummary & {
  lines: BillLine[];
  rates: { rateCardId: number; effectiveFrom: string; lines: { purity: Purity; ratePerGram: number }[] };
  taxableValue: number;
  cgst: number;
  sgst: number;
  roundOff: number;
  oldGoldValue: number;
  oldGold: { number: string; lines: OldGoldLine[] } | null;
  advanceUsed: number;
  creditNoteUsed: number;
  payments: Payment[];
  notes: string | null;
  amountInWords: string;
  estimate: { id: number; number: string } | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  seller: { name: string; tradeName: string; gstin: string | null; phone: string | null; email: string | null; address: string | null };
};

export type Advance = {
  id: number;
  number: string;
  status: "open" | "used" | "refunded";
  amount: number;
  balance: number;
  payments: Payment[];
  lockedPurity: Purity | null;
  lockedRate: number | null;
  lockedWeight: number | null;
  lockedWeightUsed: number;
  note: string | null;
  validUntil: string | null;
  /** Bills it was used on, and a refund if it was paid back. */
  usage?: { invoice?: string; amount: number; grams?: number; refund?: Payment[]; at: string; cashOverride?: CashOverride }[];
  createdAt: string;
  customer: CustomerRef | null;
  by: string | null;
  branch: BranchRef | null;
};

/** The shop as printed on documents. */
export type Seller = { name: string; tradeName: string; gstin: string | null; phone: string | null; email: string | null; address: string | null };

/** A customer as printed on documents. */
export type PrintCustomer = CustomerRef & { address: string | null; gstin: string | null };

/** GET /sales/advances/:id: an advance with what its receipt needs. */
export type AdvanceDetail = Omit<Advance, "customer"> & { customer: PrintCustomer | null; seller: Seller };

export type CreditNote = {
  id: number;
  number: string;
  status: "open" | "used" | "refunded";
  amount: number;
  balance: number;
  lines: { kind: string; tagNumber?: string; description?: string; paid?: number; amount: number; invoice?: string }[];
  deductionPercent: number;
  reason: string | null;
  usage?: { invoice?: string; amount: number; at: string }[];
  refunds?: { payouts: Payment[]; amount: number; at: string; cashOverride?: CashOverride }[];
  createdAt: string;
  customer: CustomerRef | null;
  by: string | null;
  branch: BranchRef | null;
  invoice: { id: number; number: string } | null;
};

/** GET /sales/credit-notes/:id: a credit note with what its printout needs. */
export type CreditNoteDetail = Omit<CreditNote, "customer" | "invoice"> & {
  customer: PrintCustomer | null;
  invoice: { id: number; number: string; invoiceDate: string } | null;
  seller: Seller;
};

export type OldGoldRecord = {
  id: number;
  number: string;
  kind: "exchange" | "purchase";
  lines: OldGoldLine[];
  totalValue: number;
  payouts: Payment[];
  idProof: string | null;
  /** Set when a manager approved paying more than the cash limit. */
  cashOverride?: CashOverride | null;
  createdAt: string;
  customer: CustomerRef | null;
  by: string | null;
  branch: BranchRef | null;
  invoice: { id: number; number: string } | null;
};

/** One old gold purchase with what its printed receipt needs. */
export type OldGoldDetail = Omit<OldGoldRecord, "customer"> & { customer: PrintCustomer | null; seller: Seller };

/** Totals for the old gold page's cards (?summary=true). */
export type OldGoldSummary = {
  boughtToday: number;
  valueToday: number;
  valueMonth: number;
  goldFineMonth: number;
  silverFineMonth: number;
  exchangesMonth: number;
  recordsMonth: number;
};

export type CashOverride = { cash: number; limit: number; reason: string; approvedBy: string; at: string };

export type DaySummary = {
  date: string;
  branch: BranchRef;
  openingCash: number;
  /** Cash the daily books paid out of or took into the drawer today. */
  booksCash?: number;
  in: Partial<Record<PaymentMode, number>>;
  out: Partial<Record<PaymentMode, number>>;
  expectedCash: number;
  counts: { invoices: number; salesTotal: number; oldGoldTaken: number; oldGoldBought: number; advances: number; cancelled: number; schemeInstalments?: number; schemeCollected?: number; ordersCollected?: number };
  closed: { countedCash: number; difference: number; notes: string | null; closedBy: string | null; at: string } | null;
};

/* Showroom floor */

export type PiecePricing = {
  ratePerGram: number;
  metalValue: number;
  makingCharge: number;
  stoneValue: number;
  otherCharges: number;
  taxableValue: number;
  gst: number;
  total: number;
  price: number;
};

export type FloorPiece = {
  id: number;
  tagNumber: string;
  huid: string | null;
  purity: Purity;
  grossWeight: number;
  stoneWeight: number;
  netWeight: number;
  status: "in_stock" | "with_staff" | "reserved";
  location: { id: number; fullCode: string; code: string; name: string | null; parent: string | null } | null;
  slot: string | null;
  heldBy: { id: number; name: string | null } | null;
  heldSince: string | null;
  pricing: PiecePricing | null;
  making?: { type: "per_gram" | "percent" | "fixed"; value: number } | null;
  design?: { id: number; code: string; name: string } | null;
  photos: ImageRef[];
};

export type FloorDesign = {
  id: number;
  code: string;
  name: string;
  metal: string;
  category: { id: number; name: string; code: string | null } | null;
  occasion: string | null;
  image: { id: number; url: string; thumbnailUrl: string } | null;
  here: number;
  elsewhere: number;
  priceFrom: number | null;
  priceTo: number | null;
  weightFrom: number;
  weightTo: number;
};

/** One piece in the showroom feed. */
export type FloorItem = {
  id: number;
  tagNumber: string;
  name: string;
  design: { id: number; code: string };
  category: { id: number; name: string } | null;
  metal: string;
  purity: Purity;
  grossWeight: number;
  netWeight: number;
  price: number | null;
  pricing: Pick<PiecePricing, "price" | "taxableValue" | "gst"> | null;
  status: "in_stock" | "with_staff" | "reserved";
  here: boolean;
  image: ImageRef | null;
};

export type DeviceInfo = { id: number; name: string; branch: BranchRef; organization?: string };

export type Tablet = {
  id: number;
  name: string;
  isActive: boolean;
  paired: boolean;
  pairingExpiresAt: string | null;
  lastSeenAt: string | null;
  addedBy: string | null;
  branch: BranchRef | null;
  pairingCode?: string;
};

export type TeamMember = {
  id: number;
  name: string;
  fullName: string | null;
  /** Signs in with this, or with the email when there is one. */
  username: string;
  /** Null when they sign in with the username only. */
  email: string | null;
  phone: string | null;
  staffRole: string;
  blocked: boolean;
  hasPin: boolean;
  /** Rupees they may discount on one bill. Null uses the shop default of ₹1,000. */
  maxBillDiscount: number | null;
  createdAt: string | null;
  branches: { id: number; name: string; code: string }[];
};
