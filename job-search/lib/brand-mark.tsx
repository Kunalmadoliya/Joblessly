export function BrandMark({ size, bg }: { size: number; bg?: string }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: bg ?? "transparent" }}>
      <svg width={size} height={size} viewBox="0 0 32 32">
        <path d="M11.5 9V6.8A2.8 2.8 0 0 1 14.3 4h3.4a2.8 2.8 0 0 1 2.8 2.8V9" fill="none" stroke="#1c1917" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="2.5" y="8.5" width="27" height="20" rx="6" fill="#ea580c" />
        <circle cx="16" cy="16" r="3.6" fill="#ffffff" />
        <path d="M9.6 26.2c.6-3.6 3.2-5.6 6.4-5.6s5.8 2 6.4 5.6" fill="#ffffff" />
      </svg>
    </div>
  );
}
