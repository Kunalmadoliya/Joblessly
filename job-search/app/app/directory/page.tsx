import { notFound } from "next/navigation";
import { DirectoryPage } from "@/components/directory";
import { getSessionUser } from "@/lib/session";
import { isAdminEmail } from "@/server/modules/admin/admin.service";

export const metadata = { title: "Directory" };
export default async function Page() {
  const user = await getSessionUser();
  if (!user || !isAdminEmail(user.email)) notFound();
  return <DirectoryPage />;
}
