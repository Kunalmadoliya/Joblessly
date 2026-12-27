const SECTIONS = [
  ["Education", "B.Tech, Computer Science", "2022 to 2026"],
  ["Skills", "React, TypeScript, Next.js", "Tailwind, Node.js, Git"],
  ["Project", "Order tracking app", "Live map and delivery status"],
];

/** The demo's resume, drawn at 232px wide. Paper stays white in the dark theme. */
export function ResumePage({ className }: { className?: string }) {
  return (
    <span aria-hidden className={className}>
      <span className="block w-[232px] px-5 py-5 text-left text-[#1b1f24]">
        <span className="block text-[18px] font-semibold leading-tight">Aarav Sharma</span>
        <span className="block text-[11.5px] text-[#5b6570]">Frontend developer</span>
        {SECTIONS.map(([title, main, detail]) => (
          <span key={title} className="mt-2.5 block border-t border-[#e3e7ec] pt-2 text-[11.5px] leading-[1.4]">
            <span className="block font-semibold text-[#0b6fea]">{title}</span>
            <span className="block">{main}</span>
            <span className="block text-[#5b6570]">{detail}</span>
          </span>
        ))}
      </span>
    </span>
  );
}
