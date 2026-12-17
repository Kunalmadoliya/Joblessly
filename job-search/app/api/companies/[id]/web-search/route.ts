import { z } from "zod";
import { authed } from "@/lib/api";
import { searchWebForContacts } from "@/server/modules/companies/companies.service";

export const maxDuration = 90;

export const POST = authed<{ id: string }>(async ({ user, params }) => searchWebForContacts(user.id, z.uuid().parse(params.id)));
