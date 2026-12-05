import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthPageShell } from "@/components/auth/auth-page-shell";

const websiteUrl =
  process.env.NEXT_PUBLIC_WEBSITE_URL?.replace(/\/+$/, "") ||
  "http://localhost:3000";

export const metadata: Metadata = {
  title: "Admin Sign In | AlphaFit Gym",
  description: "Secure sign in for AlphaFit Gym administrators.",
};

export default function AdminLoginPage() {
  return (
    <AuthPageShell
      eyebrow="Secure administration"
      headline="ALPHAFIT GYM MANAGEMENT."
      homeHref={websiteUrl}
      supportingText="Authorized gym staff can sign in to manage memberships, payments, and gym operations."
    >
      <Suspense fallback={<p role="status">Preparing the admin sign-in form…</p>}>
        <AuthForm
          accountType="admin"
          memberLoginHref={`${websiteUrl}/login`}
          mode="login"
        />
      </Suspense>
    </AuthPageShell>
  );
}
