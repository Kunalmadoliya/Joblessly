import { Suspense } from "react";
import { Today } from "@/components/today";

export const metadata = { title: "Today" };

export default function Page() {
  return (
    <Suspense>
      <Today />
    </Suspense>
  );
}
