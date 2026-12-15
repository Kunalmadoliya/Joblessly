import { Suspense } from "react";
import { CompanyView } from "@/components/company-view";

export const metadata = { title: "Company" };

export default function Page() {
  return (
    <Suspense>
      <CompanyView />
    </Suspense>
  );
}
