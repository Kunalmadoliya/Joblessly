import { Suspense } from "react";
import { Billing } from "@/components/billing";

export const metadata = { title: "Plan" };
export default function Page() {
  return (
    <Suspense>
      <Billing />
    </Suspense>
  );
}
