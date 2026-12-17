import { z } from "zod";
import { authed } from "@/lib/api";
import { requestWebSearch } from "@/server/modules/companies/companies.service";

// Search the web for more contacts. Returns a run id; poll GET /api/v1/runs/:id for the result.
export const POST = authed<{ id: string }>(async ({ user, params }) => requestWebSearch(user.id, z.uuid().parse(params.id)));
