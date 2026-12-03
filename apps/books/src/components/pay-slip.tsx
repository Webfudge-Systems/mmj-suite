import { PrintBox, PrintSheet } from "@webfudge/ui";
import type { PayslipDetail } from "@webfudge/utils/api";
import { formatDate } from "@webfudge/utils/formatters";
import { inWords } from "@/lib/words";
import { monthName } from "@/lib/period";

const money = (value: number) => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * The pay slip, on a full A4 page in the same style as the tax invoice and the receipts:
 * shop header, employee and pay details, earnings beside deductions, net pay in words, signatures.
 */
export function PaySlipSheet({ slip }: { slip: PayslipDetail }) {
  const cell = "border border-navy/30 px-2 py-1.5 align-top";
  const head = `${cell} bg-navy/[0.07] text-left font-semibold text-navy`;
  const rows = Math.max(slip.earnings.length, slip.deductions.length);
  const advance = slip.deductions.filter((line) => line.kind === "advance").reduce((sum, line) => sum + line.amount, 0);

  return (
    <PrintSheet
      logoSrc="/brand/mmj-mark.png"
      seller={slip.seller}
      title="Pay slip"
      copy="Employee copy"
      facts={[
        { label: "Slip no.", value: <span className="font-mono">{slip.number}</span> },
        { label: "Salary for", value: monthName(slip.month) },
        { label: slip.status === "paid" ? "Paid on" : "Status", value: slip.status === "paid" && slip.paidOn ? formatDate(slip.paidOn) : "Not paid yet" },
      ]}
      stamp={slip.status === "paid" ? { text: "PAID", tone: "ok" } : { text: "DRAFT", tone: "neutral" }}
      signatures={[`Employee signature · ${slip.employeeName}`, `Authorised signatory${slip.by ? ` · ${slip.by}` : ""}`]}
      terms={
        <p>
          <b className="text-black">Note:</b> This slip shows the salary for the month and the amounts taken from it. Advances taken back are shown under deductions. Please check it and tell the
          accounts desk about any mistake within seven days. This is a computer generated slip.
        </p>
      }
    >
      <section className="grid grid-cols-2 gap-3">
        <PrintBox
          title="Employee"
          rows={[
            ["Name", slip.employeeName],
            ["Role", slip.employeeRole],
            ["Mobile", slip.employee?.phone],
            ["Branch", slip.branch?.name],
          ]}
        />
        <PrintBox
          title="Pay details"
          rows={[
            ["Month", monthName(slip.month)],
            ["Monthly salary", `₹${money(slip.baseSalary)}`],
            ["Days present", slip.daysInMonth ? `${slip.daysPresent ?? slip.daysInMonth} of ${slip.daysInMonth}` : "—"],
            ["Paid from", slip.paidFrom?.name ?? "—"],
          ]}
        />
      </section>

      <table className="w-full border-collapse tabular-nums">
        <thead>
          <tr>
            <th className={head} colSpan={2}>
              Earnings
            </th>
            <th className={head} colSpan={2}>
              Deductions
            </th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, index) => {
            const earning = slip.earnings[index];
            const deduction = slip.deductions[index];
            return (
              <tr key={index}>
                <td className={cell}>{earning?.label ?? ""}</td>
                <td className={`${cell} w-[32mm] text-right`}>{earning ? money(earning.amount) : ""}</td>
                <td className={cell}>{deduction?.label ?? ""}</td>
                <td className={`${cell} w-[32mm] text-right`}>{deduction ? money(deduction.amount) : ""}</td>
              </tr>
            );
          })}
          {slip.deductions.length === 0 && (
            <tr>
              <td className={cell} colSpan={2} />
              <td className={`${cell} text-ash`} colSpan={2}>
                No deductions this month.
              </td>
            </tr>
          )}
          <tr className="bg-navy/[0.04] font-bold">
            <td className={cell}>Gross earnings</td>
            <td className={`${cell} text-right`}>₹{money(slip.gross)}</td>
            <td className={cell}>Total deductions</td>
            <td className={`${cell} text-right`}>₹{money(slip.totalDeductions)}</td>
          </tr>
          <tr className="bg-navy text-white">
            <td className={`${cell} border-navy font-bold`} colSpan={3}>
              Net pay
            </td>
            <td className={`${cell} border-navy text-right text-[12px] font-bold`}>₹{money(slip.net)}</td>
          </tr>
        </tbody>
      </table>

      <p className="rounded-md border border-navy/20 bg-navy/[0.03] px-2.5 py-1.5">
        <b>Net pay in words:</b> {inWords(slip.net)}
      </p>

      {advance > 0 && (
        <p className="rounded-md border border-gold/50 bg-gold/10 px-2.5 py-1.5">
          <b>Advance:</b> ₹{money(advance)} was taken back from this month&apos;s salary. {slip.status === "paid" ? `Advance still to be taken back after this slip: ₹${money(slip.advanceOutstanding)}.` : `Advance still to be taken back: ₹${money(slip.advanceOutstanding - advance)} after this slip is paid.`}
        </p>
      )}
      {slip.note && (
        <p>
          <b>Note:</b> {slip.note}
        </p>
      )}
    </PrintSheet>
  );
}
