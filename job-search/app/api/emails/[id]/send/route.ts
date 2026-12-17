import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { sendInput } from "@/lib/validators";
import { requestSend } from "@/server/modules/emails/outreach.service";

export const POST = authed<{ id: string }>(async ({ user, params, req }) =>
  requestSend(user.id, z.uuid().parse(params.id), await parseJson(req, sendInput)),
);
