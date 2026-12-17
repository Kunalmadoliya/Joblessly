import { z } from "zod";
import { authed } from "@/lib/api";
import { getCompanyDetail } from "@/server/modules/companies/companies.service";

export const GET = authed<{ id: string }>(async ({ user, params }) => getCompanyDetail(user.id, z.uuid().parse(params.id)));
