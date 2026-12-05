import { Suspense, type ReactNode } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-fog">
          <LoadingSpinner label="Checking your session" size="lg" />
        </main>
      }
    >
      <RequireAuth roles={["user"]}>
        <DashboardShell>{children}</DashboardShell>
      </RequireAuth>
    </Suspense>
  );
}
