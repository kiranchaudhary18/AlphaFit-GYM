import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthPageShell } from "@/components/auth/auth-page-shell";

export const metadata: Metadata = {
  title: "Register | AlphaFit Gym",
  description: "Create an AlphaFit Gym account and start your fitness journey.",
};

export default function RegisterPage() {
  return (
    <AuthPageShell
      eyebrow="Make your first move"
      headline="START YOUR STRONGER JOURNEY."
      supportingText="Create your AlphaFit account and take the first step towards your fitness goals."
    >
      <Suspense fallback={<p role="status">Preparing the registration form…</p>}>
        <AuthForm mode="register" />
      </Suspense>
    </AuthPageShell>
  );
}
