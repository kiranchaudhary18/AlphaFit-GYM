"use client";

import { Dumbbell } from "lucide-react";
import { Container } from "@/components/ui/container";
import { RequireAuth } from "@/components/auth/require-auth";
import type { AuthUser } from "@/contexts/auth-context";

type AuthenticatedPlaceholderProps = {
  role: AuthUser["role"];
};

export function AuthenticatedPlaceholder({
  role,
}: AuthenticatedPlaceholderProps) {
  return (
    <RequireAuth roles={[role]}>
      <main className="flex-1 bg-fog py-16 sm:py-24" id="main-content">
        <Container>
          <section className="mx-auto grid max-w-2xl justify-items-center gap-5 rounded-card border border-border-brand bg-surface-raised px-6 py-10 text-center shadow-card sm:px-10 sm:py-14">
            <span className="grid size-14 place-items-center rounded-full bg-slate-blue text-fog">
              <Dumbbell aria-hidden="true" className="size-6" />
            </span>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-aloe">
              {role === "admin" ? "Admin account" : "Member account"}
            </p>
            <h1 className="text-heading-xl text-charcoal">
              Welcome, {role === "admin" ? "Admin" : "AlphaFit member"}.
            </h1>
            <p className="max-w-lg text-text-secondary">
              This temporary authenticated landing page confirms your session.
              The {role === "admin" ? "admin" : "member"} dashboard will be built
              in its scheduled step.
            </p>
          </section>
        </Container>
      </main>
    </RequireAuth>
  );
}
