import { Suspense } from "react";
import { Settings } from "@/components/settings";

export const metadata = { title: "Profile" };
export default function Page() {
  return (
    <Suspense>
      <Settings />
    </Suspense>
  );
}
