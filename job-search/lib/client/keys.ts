/** Cache keys. The server uses them too, to fill the cache with the page. */
export const keys = {
  jobs: ["jobs"] as const,
  pipeline: ["pipeline"] as const,
  companies: ["companies"] as const,
  company: (id: string) => ["company", id] as const,
  usage: ["usage"] as const,
  style: ["style"] as const,
  feed: ["feed"] as const,
  inbox: (filter: string) => ["inbox", filter] as const,
  sent: ["inbox", "sent"] as const,
  gmail: ["gmail"] as const,
  profile: ["profile"] as const,
  callbacks: ["callbacks"] as const,
  memories: ["memories"] as const,
  emails: ["emails"] as const,
  email: (id: string) => ["email", id] as const,
};
