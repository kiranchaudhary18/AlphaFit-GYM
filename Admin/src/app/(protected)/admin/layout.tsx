import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { RequireAuth } from "@/components/auth/require-auth";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

const websiteUrl =
  process.env.NEXT_PUBLIC_WEBSITE_URL?.replace(/\/+$/, "") ||
  "http://localhost:3000";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-fog">
          <LoadingSpinner label="Checking your admin session" size="lg" />
        </main>
      }
    >
      <RequireAuth roles={["admin"]}>
        <AdminShell websiteUrl={websiteUrl} logoutRedirectUrl="/admin/login">
          {children}
        </AdminShell>
      </RequireAuth>
    </Suspense>
  );
}
