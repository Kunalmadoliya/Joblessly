import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { reportWrongContact } from "@/server/modules/directory/directory.service";

const body = z.object({ reason: z.string().trim().max(300).default("") });

// "Wrong contact": two reports from different users mark it stale until the next crawl.
export const POST = authed<{ id: string }>(async ({ user, params, req }) => reportWrongContact(user.id, z.uuid().parse(params.id), (await parseJson(req, body)).reason));
