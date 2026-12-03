import { todayIso } from "@/components/books";

export const PERIODS = [
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "lastmonth", label: "Last month" },
  { value: "year", label: "This financial year" },
];

const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/** The first and last day of a named period, in India's calendar. The financial year runs April to March. */
export function rangeOf(period: string): { from: string; to: string } | null {
  const today = todayIso();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "week":
      return { from: shift(today, -6), to: today };
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "lastmonth": {
      const end = shift(`${today.slice(0, 7)}-01`, -1);
      return { from: `${end.slice(0, 7)}-01`, to: end };
    }
    case "year":
      return { from: `${month >= 4 ? year : year - 1}-04-01`, to: today };
    default:
      return null;
  }
}

/** "2026-12" as "December 2026". */
export function monthName(month: string) {
  return new Date(Date.parse(`${month}-01T00:00:00Z`)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}
