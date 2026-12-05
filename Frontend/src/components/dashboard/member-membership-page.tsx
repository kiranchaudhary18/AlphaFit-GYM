"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Dumbbell,
  Hourglass,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ApiError, api } from "@/services/api";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorMessage } from "@/components/ui/error-message";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

type Plan = {
  _id?: string;
  id?: string;
  name?: string;
  description?: string;
  durationInDays?: number;
  price?: number;
  benefits?: string[];
};

type AvailablePlan = {
  _id: string;
  name: string;
  description?: string;
  durationInDays: number;
  price: number;
  benefits: string[];
};

type Membership = {
  id: string;
  startDate: string;
  endDate: string;
  status: "pending" | "scheduled" | "active" | "expired" | "cancelled";
  paymentId: string | null;
  membershipPlanId: Plan | string | null;
};

type MembershipResponse = {
  current: Membership | null;
  upcoming: Membership | null;
  latest: Membership | null;
};

type Payment = {
  id: string;
  membershipId: string | null;
  status: "pending" | "success" | "failed" | "cancelled" | "rejected";
  amount: number;
  currency: string;
  paymentMethod: "razorpay" | "upi_qr";
  paymentDate: string | null;
};

type PaymentResponse = { payments: Payment[] };

const membershipStatus: Record<Membership["status"], string> = {
  active: "Active",
  pending: "Pending",
  scheduled: "Scheduled",
  expired: "Expired",
  cancelled: "Cancelled",
};

const paymentStatus: Record<Payment["status"], string> = {
  pending: "Pending verification",
  success: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};

function formatDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function getPlan(plan: Membership["membershipPlanId"]) {
  return plan && typeof plan === "object" ? plan : null;
}

function getDaysRemaining(endDate: string) {
  const timestamp = new Date(endDate).getTime();
  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) return null;
  return Math.ceil((timestamp - Date.now()) / 86_400_000);
}

function formatPrice(price: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(price);
}

export function MemberMembershipPage() {
  const { refreshUser } = useAuth();
  const searchParams = useSearchParams();
  const selectedPlanId = searchParams.get("planId");
  const [membershipData, setMembershipData] = useState<MembershipResponse | null>(
    null,
  );
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [availablePlans, setAvailablePlans] = useState<AvailablePlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [plansError, setPlansError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api.get<MembershipResponse & { status: string }>("/memberships/me", {
        signal: controller.signal,
      }),
      api.get<PaymentResponse & { status: string }>("/payments/my", {
        signal: controller.signal,
      }),
    ])
      .then(([membershipResponse, paymentResponse]) => {
        if (controller.signal.aborted) return;
        setMembershipData(membershipResponse.data);
        setPayments(paymentResponse.data.payments);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.statusCode === 401) {
          void refreshUser().catch(() => setHasError(true));
        }
        setHasError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [refreshUser, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<{ plans: AvailablePlan[] }>("/membership-plans", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        setAvailablePlans(data.plans);
        setPlansError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPlansError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPlansLoading(false);
      });
    return () => controller.abort();
  }, []);

  if (isLoading) {
    return (
      <div className="grid min-h-72 place-items-center" role="status">
        <LoadingSpinner label="Loading your membership" size="lg" />
      </div>
    );
  }

  if (hasError || !membershipData || !payments) {
    return (
      <PageError
        onRetry={() => {
          setHasError(false);
          setIsLoading(true);
          setReloadKey((key) => key + 1);
        }}
      />
    );
  }

  const membership =
    membershipData.current ?? membershipData.upcoming ?? membershipData.latest;
  if (!membership) {
    return (
      <div className="grid gap-8">
        <EmptyState
          description="You can review the plans below and choose one to continue to secure checkout. Your membership activates only after the backend confirms payment."
          icon={<Dumbbell aria-hidden="true" className="size-8" />}
          title="You haven't joined a membership plan yet."
        />
        <AvailablePlans
          error={plansError}
          loading={plansLoading}
          plans={availablePlans}
          selectedPlanId={selectedPlanId}
          onRetry={() => {
            setPlansLoading(true);
            setPlansError(false);
            void api
              .get<{ plans: AvailablePlan[] }>("/membership-plans")
              .then(({ data }) => setAvailablePlans(data.plans))
              .catch(() => setPlansError(true))
              .finally(() => setPlansLoading(false));
          }}
        />
      </div>
    );
  }

  const plan = getPlan(membership.membershipPlanId);
  const relatedPayment =
    payments.find((payment) => payment.id === membership.paymentId) ??
    payments.find((payment) => payment.membershipId === membership.id) ??
    null;
  const daysRemaining =
    membership.status === "active" ? getDaysRemaining(membership.endDate) : null;
  const statusLabel = membershipStatus[membership.status];

  return (
    <div className="grid gap-8">
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-card bg-charcoal p-6 text-fog shadow-card sm:p-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-fog/65">
            Membership details
          </p>
          <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {plan?.name?.trim() || "Your membership"}
          </h2>
          <p className="mt-3 text-sm leading-6 text-fog/75">
            Your membership state and dates are shown as confirmed by AlphaFit.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full border border-fog/25 px-4 py-2 text-sm font-bold ${
            membership.status === "active"
              ? "bg-aloe/20 text-fog"
              : "bg-slate-blue/30 text-fog"
          }`}
        >
          {membership.status === "active" ? (
            <CheckCircle2 aria-hidden="true" className="size-4" />
          ) : (
            <Clock3 aria-hidden="true" className="size-4" />
          )}
          {statusLabel}
        </span>
      </section>

      <section aria-label="Membership information" className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <Card className="grid gap-6 p-5 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-control bg-slate-blue/10 text-slate-blue">
              <Dumbbell aria-hidden="true" className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-aloe">
                Selected plan
              </p>
              <h3 className="mt-1 break-words text-xl font-extrabold text-charcoal">
                {plan?.name?.trim() || "Plan details unavailable"}
              </h3>
              {plan?.description ? (
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-secondary">
                  {plan.description}
                </p>
              ) : null}
            </div>
          </div>

          <dl className="grid gap-4 border-t border-border-brand pt-5 sm:grid-cols-2">
            <Detail label="Plan price" value={formatPlanPrice(plan?.price)} />
            <Detail
              label="Plan duration"
              value={
                plan?.durationInDays
                  ? `${plan.durationInDays} days`
                  : "Not provided"
              }
            />
            <Detail
              label="Membership start"
              value={formatDate(membership.startDate) ?? "Date unavailable"}
            />
            <Detail
              label="Membership end"
              value={formatDate(membership.endDate) ?? "Date unavailable"}
            />
          </dl>

          {plan?.benefits && plan.benefits.length > 0 ? (
            <div className="border-t border-border-brand pt-5">
              <h4 className="font-bold text-charcoal">Plan benefits</h4>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {plan.benefits.map((benefit, index) => (
                  <li
                    className="flex items-start gap-2 text-sm text-text-secondary"
                    key={`${benefit}-${index}`}
                  >
                    <CheckCircle2
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-aloe"
                    />
                    {benefit}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>

        <div className="grid content-start gap-5">
          <Card className="grid gap-4 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-control bg-aloe/10 text-aloe">
                <CalendarDays aria-hidden="true" className="size-5" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-aloe">
                  Status
                </p>
                <h3 className="font-extrabold text-charcoal">{statusLabel}</h3>
              </div>
            </div>
            <p className="text-sm leading-6 text-text-secondary">
              {membership.status === "pending"
                ? relatedPayment?.status === "pending"
                  ? "Your payment is awaiting verification. This membership is not active."
                  : "This membership has not been activated. Please contact AlphaFit if you need an update."
                : membership.status === "scheduled"
                  ? "This membership is scheduled to begin on its confirmed start date."
                  : membership.status === "active"
                    ? "Your membership is currently active according to AlphaFit records."
                    : membership.status === "expired"
                      ? "This membership has ended. Explore plans to view current options."
                      : "This membership is not currently active."}
            </p>
          </Card>

          {membership.status === "active" ? (
            <Card className="grid gap-3 p-5 sm:p-6">
              <div className="flex items-center gap-3 text-aloe">
                <Hourglass aria-hidden="true" className="size-5" />
                <h3 className="font-bold text-charcoal">Membership expiry</h3>
              </div>
              <p className="text-xl font-extrabold text-charcoal">
                {formatDate(membership.endDate) ?? "End date unavailable"}
              </p>
              {daysRemaining !== null ? (
                <p className="text-sm text-text-secondary">
                  {daysRemaining === 1
                    ? "1 day remaining"
                    : `${daysRemaining} days remaining`}
                </p>
              ) : null}
              {daysRemaining !== null && daysRemaining <= 7 ? (
                <p className="rounded-control bg-slate-blue/10 px-3 py-2 text-sm font-semibold text-charcoal">
                  Your membership is nearing its end date.
                </p>
              ) : null}
            </Card>
          ) : null}

          {relatedPayment ? (
            <Card className="grid gap-3 p-5 sm:p-6">
              <div className="flex items-center gap-2 text-slate-blue">
                <CreditCard aria-hidden="true" className="size-5" />
                <h3 className="font-bold text-charcoal">Related payment</h3>
              </div>
              <p className="text-sm text-text-secondary">
                {paymentStatus[relatedPayment.status]} ·{" "}
                {relatedPayment.paymentMethod === "upi_qr" ? "UPI" : "Razorpay"}
              </p>
            </Card>
          ) : null}

          <p className="text-xs leading-5 text-text-secondary">
            Renewal eligibility is not provided by the membership service. No
            membership is activated from this page.
          </p>
          <Link
            className="text-sm font-bold text-slate-blue underline-offset-4 hover:underline"
            href="/dashboard/payments"
          >
            View payment history
          </Link>
        </div>
      </section>
      <AvailablePlans
        error={plansError}
        loading={plansLoading}
        plans={availablePlans}
        selectedPlanId={selectedPlanId}
        onRetry={() => {
          setPlansLoading(true);
          setPlansError(false);
          void api
            .get<{ plans: AvailablePlan[] }>("/membership-plans")
            .then(({ data }) => setAvailablePlans(data.plans))
            .catch(() => setPlansError(true))
            .finally(() => setPlansLoading(false));
        }}
      />
    </div>
  );
}

function AvailablePlans({
  error,
  loading,
  plans,
  selectedPlanId,
  onRetry,
}: {
  error: boolean;
  loading: boolean;
  plans: AvailablePlan[];
  selectedPlanId: string | null;
  onRetry: () => void;
}) {
  return (
    <section aria-labelledby="available-plans-title" className="grid gap-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-aloe">
          Find your fit
        </p>
        <h2
          className="mt-1 text-2xl font-extrabold text-charcoal"
          id="available-plans-title"
        >
          Available membership plans
        </h2>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          Review current plan details and continue to checkout when you are ready.
        </p>
      </div>
      {loading ? (
        <div className="grid min-h-40 place-items-center" role="status">
          <LoadingSpinner label="Loading available membership plans" />
        </div>
      ) : error ? (
        <div className="grid gap-4">
          <ErrorMessage message="Unable to load current membership plans. Please try again." />
          <Button className="w-fit" onClick={onRetry} variant="outline">
            Try again
          </Button>
        </div>
      ) : plans.length === 0 ? (
        <EmptyState
          description="There are no active membership plans available right now. Please check back later."
          icon={<Dumbbell aria-hidden="true" className="size-7" />}
          title="No plans are currently available"
        />
      ) : (
        <div className="grid items-stretch gap-5 tablet:grid-cols-2 laptop:grid-cols-3">
          {plans.map((plan) => {
            const isSelected = selectedPlanId === plan._id;
            return (
              <Card
                className={`flex h-full flex-col ${
                  isSelected ? "border-2 border-slate-blue shadow-card" : ""
                }`}
                key={plan._id}
              >
                <div className="flex flex-1 flex-col">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="text-heading-lg text-charcoal">{plan.name}</h3>
                    <Badge variant={isSelected ? "primary" : "aloe"}>
                      {isSelected ? "Selected plan" : "Available"}
                    </Badge>
                  </div>
                  {plan.description ? (
                    <p className="mt-3 text-sm leading-6 text-text-secondary">
                      {plan.description}
                    </p>
                  ) : null}
                  <p className="mt-5 text-3xl font-extrabold text-charcoal">
                    {formatPrice(plan.price)}
                    <span className="ml-2 text-sm font-medium text-text-secondary">
                      / plan
                    </span>
                  </p>
                  <p className="mt-2 text-sm font-semibold text-text-secondary">
                    {plan.durationInDays}{" "}
                    {plan.durationInDays === 1 ? "day" : "days"}
                  </p>
                  {plan.benefits.length ? (
                    <ul className="mt-5 grid gap-2 border-t border-border-brand pt-4">
                      {plan.benefits.map((benefit, index) => (
                        <li
                          className="text-sm leading-6 text-text-secondary"
                          key={`${plan._id}-${index}`}
                        >
                          <span className="mr-2 text-aloe" aria-hidden="true">
                            ✓
                          </span>
                          {benefit}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <ButtonLink
                  className="mt-6 w-full"
                  href={`/membership/checkout?planId=${encodeURIComponent(plan._id)}`}
                >
                  Continue to payment
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-text-secondary">{label}</dt>
      <dd className="mt-1 break-words font-bold text-charcoal">{value}</dd>
    </div>
  );
}

function formatPlanPrice(price?: number) {
  if (typeof price !== "number" || !Number.isFinite(price)) return "Not provided";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(price);
}

function PageError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="grid gap-4">
      <ErrorMessage message="Unable to load your information. Please try again." />
      <Button className="w-fit" onClick={onRetry} variant="outline">
        Try again
      </Button>
    </div>
  );
}
