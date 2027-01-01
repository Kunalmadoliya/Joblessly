import { creditUnits } from "@/lib/billing/plans";

export function CreditUnitsTable() {
  return (
    <div role="region" aria-label="What uses a credit" tabIndex={0} className="sm:overflow-x-auto">
      {/* Three columns don't fit a phone, so each row becomes a small block there. */}
      <table className="w-full text-left text-[14px] max-sm:block sm:min-w-[560px]">
        <thead className="text-[13px] text-muted max-sm:sr-only">
          <tr className="border-b border-line">
            {["What", "Exactly what it is", "Uses a credit?"].map((h) => (
              <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line max-sm:block">
          {creditUnits().map((u) => (
            <tr key={u.unit} className="align-top max-sm:block max-sm:py-4 max-sm:first:pt-0">
              <td className="font-semibold max-sm:block max-sm:text-[15px] sm:py-3 sm:pr-4">{u.unit}</td>
              <td className="max-w-[60ch] leading-snug text-muted max-sm:mt-1 max-sm:block sm:py-3 sm:pr-4">{u.what}</td>
              <td className="max-sm:mt-2 max-sm:block sm:py-3 sm:pr-4 sm:whitespace-nowrap"><span className="text-muted sm:hidden">Uses a credit? </span>{u.cost}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-[13px] text-muted">Credits don&rsquo;t roll over. Free credits are given once and never reset.</p>
    </div>
  );
}
