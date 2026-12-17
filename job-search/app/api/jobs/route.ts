import { authed } from "@/lib/api";
import { listRecentSearches } from "@/server/modules/companies/companies.service";

export const GET = authed(async ({ user }) => listRecentSearches(user.id));
