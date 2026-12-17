import { authed, parseJson } from "@/lib/api";
import { draftInput } from "@/lib/validators";
import { requestDraft } from "@/server/modules/emails/outreach.service";

// Ask for an AI draft. Returns a run id; poll GET /api/v1/runs/:id for the draft.
export const POST = authed(async ({ user, req }) => requestDraft(user.id, await parseJson(req, draftInput)));
