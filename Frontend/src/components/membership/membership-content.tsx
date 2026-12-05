"use client";

import {
  ArrowRight,
  Check,
  Clock3,
  Dumbbell,
  RefreshCw,
  UsersRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/auth-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorMessage } from "@/components/ui/error-message";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { SectionHeading } from "@/components/ui/section-heading";

type MembershipPlan = {
  _id: string;
  name: string;
  description?: string;
  durationInDays: number;
  price: number;
  benefits: string[];
};

type MembershipPlansResponse = {
  plans: MembershipPlan[];
};

const formatPrice = (price: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(price);

const getErrorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Membership plans could not be loaded. Please try again.";

function MembershipContent() {
  const router = useRouter();
  const {
    isAuthenticated,
    isLoading: isSessionLoading,
    sessionError,
  } = useAuth();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [joiningPlanId, setJoiningPlanId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<MembershipPlansResponse>("/membership-plans", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setPlans(data.plans);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(getErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const joinPlan = (planId: string) => {
    if (isSessionLoading) return;
    setJoiningPlanId(planId);
    setJoinError(null);
    const membershipPath = `/dashboard/membership?planId=${encodeURIComponent(planId)}`;

    if (sessionError) {
      setJoinError(sessionError);
      setJoiningPlanId(null);
      return;
    }
    if (isAuthenticated) {
      router.push(membershipPath);
    } else {
      router.push(`/login?redirect=${encodeURIComponent(membershipPath)}`);
    }
  };

  const retryLoadingPlans = () => {
    setIsLoading(true);
    setLoadError(null);
    void api
      .get<MembershipPlansResponse>("/membership-plans")
      .then(({ data }) => {
        setPlans(data.plans);
      })
      .catch((error: unknown) => {
        setLoadError(getErrorMessage(error));
      })
      .finally(() => setIsLoading(false));
  };

  return (
    <main className="flex-1" id="main-content">
      <section
        aria-labelledby="membership-plans-heading"
        className="scroll-mt-24 bg-fog py-16 sm:py-20 laptop:py-24"
        id="membership-plans"
      >
        <Container>
          <div className="mb-10 flex flex-col gap-6 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              description="Choose the plan that fits your training goals. Plan details and pricing are provided by AlphaFit Gym."
              eyebrow="Find your fit"
              headingId="membership-plans-heading"
              title="MEMBERSHIP PLANS"
            />
            <nav aria-label="Membership page sections" className="flex flex-wrap gap-2">
              <a
                className="transition-interactive rounded-control border border-border-brand px-3 py-2 text-sm font-semibold text-charcoal hover:border-slate-blue hover:text-slate-blue"
                href="#services"
              >
                Services
              </a>
              <a
                className="transition-interactive rounded-control border border-border-brand px-3 py-2 text-sm font-semibold text-charcoal hover:border-slate-blue hover:text-slate-blue"
                href="#trainers"
              >
                Trainers
              </a>
            </nav>
          </div>

          {isLoading ? (
            <div
              aria-live="polite"
              className="flex min-h-56 items-center justify-center gap-3 text-charcoal"
              role="status"
            >
              <LoadingSpinner label="Loading membership plans" size="lg" />
              <span className="font-semibold">Loading membership plans…</span>
            </div>
          ) : loadError ? (
            <div className="mx-auto grid max-w-xl justify-items-center gap-4 py-8 text-center">
              <ErrorMessage message={loadError} />
              <Button
                onClick={retryLoadingPlans}
                type="button"
                variant="outline"
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                Try again
              </Button>
            </div>
          ) : plans.length === 0 ? (
            <EmptyState
              description="There are no active membership plans to display right now. Please check back later."
              icon={<Dumbbell className="size-8" />}
              title="Membership plans are coming soon"
            />
          ) : (
            <div className="grid items-stretch gap-5 tablet:grid-cols-2 laptop:grid-cols-3">
              {plans.map((plan) => (
                <Card
                  className="group flex h-full flex-col transition-interactive hover:-translate-y-1 hover:border-slate-blue hover:shadow-card"
                  key={plan._id}
                >
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-heading-lg text-charcoal">{plan.name}</h3>
                      <Badge variant="aloe">Membership</Badge>
                    </div>
                    {plan.description ? (
                      <p className="mt-3 min-h-12 text-sm leading-6 text-text-secondary">
                        {plan.description}
                      </p>
                    ) : null}
                    <p className="mt-6 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-charcoal">
                      <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                        {formatPrice(plan.price)}
                      </span>
                      <span className="text-sm font-medium text-text-secondary">
                        / plan
                      </span>
                    </p>
                    <p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-text-secondary">
                      <Clock3 aria-hidden="true" className="size-4 text-aloe" />
                      {plan.durationInDays}{" "}
                      {plan.durationInDays === 1 ? "day" : "days"}
                    </p>
                    {plan.benefits.length > 0 ? (
                      <ul className="mt-6 grid gap-3 border-t border-border-brand pt-5">
                        {plan.benefits.map((benefit, index) => (
                          <li
                            className="flex items-start gap-2.5 text-sm leading-6 text-text-secondary"
                            key={`${plan._id}-${index}`}
                          >
                            <Check
                              aria-hidden="true"
                              className="mt-1 size-4 shrink-0 text-aloe"
                            />
                            <span>{benefit}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <Button
                    className="mt-7 w-full"
                    disabled={joiningPlanId !== null || isSessionLoading}
                    loading={joiningPlanId === plan._id || isSessionLoading}
                    loadingLabel={isSessionLoading ? "Checking session" : "Opening"}
                    onClick={() => joinPlan(plan._id)}
                    type="button"
                  >
                    {isAuthenticated ? "View in My Membership" : "Sign in to continue"}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Button>
                </Card>
              ))}
            </div>
          )}

          {joinError ? (
            <div className="mx-auto mt-6 max-w-xl">
              <ErrorMessage message={joinError} />
            </div>
          ) : null}
        </Container>
      </section>

      <section
        aria-labelledby="services-heading"
        className="scroll-mt-24 border-t border-border-brand bg-surface-raised py-16 sm:py-20 laptop:py-24"
        id="services"
      >
        <Container>
          <div className="mb-10 sm:mb-12">
            <SectionHeading
              description="Explore the training and amenities available at AlphaFit Gym."
              eyebrow="Train your way"
              headingId="services-heading"
              title="OUR SERVICES"
            />
          </div>
          <EmptyState
            description="Service information will appear here when it is available."
            icon={<Dumbbell className="size-8" />}
            title="No services to display yet"
          />
        </Container>
      </section>

      <section
        aria-labelledby="trainers-heading"
        className="scroll-mt-24 bg-fog py-16 sm:py-20 laptop:py-24"
        id="trainers"
      >
        <Container>
          <div className="mb-10 sm:mb-12">
            <SectionHeading
              description="Meet the people who can support your training journey."
              eyebrow="People behind your progress"
              headingId="trainers-heading"
              title="OUR TRAINERS"
            />
          </div>
          <EmptyState
            description="Trainer profiles will appear here when they are available."
            icon={<UsersRound className="size-8" />}
            title="No trainer profiles to display yet"
          />
        </Container>
      </section>
    </main>
  );
}

export { MembershipContent };
