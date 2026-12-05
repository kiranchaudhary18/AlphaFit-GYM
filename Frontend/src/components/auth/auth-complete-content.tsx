"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Dumbbell } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Container } from "@/components/ui/container";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { getSafeAuthRedirect } from "@/utils/auth-redirect";

export default function AuthCompleteContent() {
  const { user, isLoading } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const returnTo = getSafeAuthRedirect({
    redirect: searchParams.get("redirect") ?? undefined,
  });
  const selectedPlan = new URL(
    returnTo,
    "https://alphafit.invalid",
  ).searchParams.get("planId");

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, router, user]);

  if (isLoading || !user) {
    return (
      <main className="grid min-h-[50vh] flex-1 place-items-center" id="main-content">
        <LoadingSpinner label="Checking your session" size="lg" />
      </main>
    );
  }

  return (
    <main className="flex-1 bg-fog py-16 sm:py-24" id="main-content">
      <Container>
        <section className="mx-auto grid max-w-2xl justify-items-center gap-5 rounded-card border border-border-brand bg-surface-raised px-6 py-10 text-center shadow-card sm:px-10 sm:py-14">
          <span className="grid size-14 place-items-center rounded-full bg-slate-blue text-fog">
            <Dumbbell aria-hidden="true" className="size-6" />
          </span>
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-aloe">
            Signed in as {user.role}
          </p>
          <h1 className="text-heading-xl text-charcoal">
            Welcome to AlphaFit, {user.fullName}.
          </h1>
          <p className="max-w-lg text-text-secondary">
            {selectedPlan
              ? "Your selected membership plan has been kept for the upcoming checkout step. Checkout is not available yet."
              : user.role === "admin"
                ? "Your admin dashboard will be available in a later step."
                : "Your member dashboard will be available in a later step."}
          </p>
          <Link
            className="transition-interactive inline-flex min-h-11 items-center justify-center rounded-control bg-slate-blue px-5 font-semibold text-fog hover:bg-charcoal"
            href={selectedPlan ? "/membership" : "/"}
          >
            {selectedPlan ? "Return to membership plans" : "Go to homepage"}
          </Link>
        </section>
      </Container>
    </main>
  );
}
