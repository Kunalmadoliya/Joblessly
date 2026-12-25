import { authed, parseJson } from "@/lib/api";
import { draftInput } from "@/lib/validators";
import { requestDraft } from "@/server/modules/emails/outreach.service";

export const POST = authed(async ({ user, req }) => requestDraft(user.id, await parseJson(req, draftInput)));
