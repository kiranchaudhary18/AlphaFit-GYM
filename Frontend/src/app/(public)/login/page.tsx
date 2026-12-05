import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthPageShell } from "@/components/auth/auth-page-shell";

export const metadata: Metadata = {
  title: "Login | AlphaFit Gym",
  description: "Sign in to continue your AlphaFit Gym fitness journey.",
};

export default function LoginPage() {
  return (
    <AuthPageShell
      eyebrow="Your next session starts here"
      headline="YOUR FITNESS JOURNEY CONTINUES."
      supportingText="Welcome back to AlphaFit. Sign in and keep moving towards your goals."
    >
      <Suspense fallback={<p role="status">Preparing the sign-in form…</p>}>
        <AuthForm mode="login" />
      </Suspense>
    </AuthPageShell>
  );
}
