import { z } from "zod";
import { authed } from "@/lib/api";
import { pipelineStatus } from "@/lib/validators";
import { getMyCompanies } from "@/server/modules/companies/companies.service";

const filter = z.object({
  q: z.string().trim().max(120).optional(),
  status: pipelineStatus.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export const GET = authed(async ({ user, req }) => getMyCompanies(user.id, filter.parse(Object.fromEntries(new URL(req.url).searchParams))));
