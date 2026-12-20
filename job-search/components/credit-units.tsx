import { creditUnits } from "@/lib/billing/plans";

/** The "What counts as what" table shown under the plan cards. Server-safe: no hooks. */
export function CreditUnitsTable() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-[14px]">
        <thead className="text-[13px] text-muted">
          <tr className="border-b border-line">
            {["What", "Exactly what it is", "Uses a credit?"].map((h) => (
              <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {creditUnits().map((u) => (
            <tr key={u.unit} className="align-top">
              <td className="py-3 pr-4 font-semibold">{u.unit}</td>
              <td className="max-w-[60ch] py-3 pr-4 leading-snug text-muted">{u.what}</td>
              <td className="py-3 pr-4 whitespace-nowrap">{u.cost}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-[13px] text-muted">Credits don&rsquo;t roll over. Free credits are given once and never reset.</p>
    </div>
  );
}
