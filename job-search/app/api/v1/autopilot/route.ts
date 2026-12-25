import { authed, parseJson } from "@/lib/api";
import { autopilotSettingsInput } from "@/lib/validators";
import { getAutopilot, updateAutopilot } from "@/server/modules/autopilot/autopilot.service";

export const GET = authed(async ({ user }) => getAutopilot(user.id));
export const PUT = authed(async ({ user, req }) => updateAutopilot(user.id, await parseJson(req, autopilotSettingsInput)));
