import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { emailEditInput } from "@/lib/validators";
import { getEmail, saveEmail } from "@/server/modules/emails/emails.service";

export const GET = authed<{ id: string }>(async ({ user, params }) => getEmail(user.id, z.uuid().parse(params.id)));

export const PATCH = authed<{ id: string }>(async ({ user, params, req }) =>
  saveEmail(user.id, z.uuid().parse(params.id), await parseJson(req, emailEditInput)),
);
