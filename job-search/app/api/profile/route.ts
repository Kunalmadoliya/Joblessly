import { authed, parseJson } from "@/lib/api";
import { profileInput } from "@/lib/validators";
import { getProfile, updateProfile } from "@/server/modules/profile/profile.service";

export const GET = authed(async ({ user }) => getProfile(user.id));

export const PUT = authed(async ({ user, req }) => {
  await updateProfile(user.id, await parseJson(req, profileInput));
  return { ok: true };
});
