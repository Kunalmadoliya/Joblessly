import { Suspense } from "react";
import { Companies } from "@/components/companies";

export const metadata = { title: "Companies" };

export default function Page() {
  return (
    <Suspense>
      <Companies />
    </Suspense>
  );
}
