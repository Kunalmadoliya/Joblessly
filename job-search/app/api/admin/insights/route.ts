import { z } from "zod";
import { adminRoute } from "@/lib/admin-route";
import { insights } from "@/server/modules/admin/admin.service";

const days = z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).catch(30);

export const GET = adminRoute(({ req }) => insights(days.parse(new URL(req.url).searchParams.get("days"))));
