import { authed, parseJson } from "@/lib/api";
import { searchInput } from "@/lib/validators";
import { requestCompanySearch } from "@/server/modules/companies/companies.service";

export const POST = authed(async ({ user, req }) => {
  const { query } = await parseJson(req, searchInput);
  return requestCompanySearch(user.id, query);
});
