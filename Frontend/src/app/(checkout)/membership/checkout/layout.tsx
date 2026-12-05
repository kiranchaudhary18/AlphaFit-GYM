import { Suspense, type ReactNode } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

export const instant = false;

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-fog">
          <LoadingSpinner label="Checking your session" size="lg" />
        </main>
      }
    >
      <RequireAuth roles={["user"]}>
        <div className="min-h-screen bg-fog">{children}</div>
      </RequireAuth>
    </Suspense>
  );
}
