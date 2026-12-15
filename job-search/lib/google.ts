export type GoogleLink = { label: string; href: string };

export function googleSearches(company: string, domain?: string | null): GoogleLink[] {
  const q = (s: string) => `https://www.google.com/search?q=${encodeURIComponent(s)}`;
  const name = `"${company}"`;
  return [
    { label: "HR email", href: q(`${name} HR email${domain ? ` OR "@${domain}"` : ""}`) },
    { label: "Phone number", href: q(`${name} contact phone number`) },
    { label: "Careers page", href: q(`${name} careers`) },
    { label: "HR on LinkedIn", href: q(`${name} HR recruiter site:linkedin.com/in`) },
  ];
}
