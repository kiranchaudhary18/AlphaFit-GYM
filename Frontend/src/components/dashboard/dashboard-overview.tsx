"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Dumbbell,
  Hourglass,
  UserRound,
} from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/auth-context";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorMessage } from "@/components/ui/error-message";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

type PlanSummary =
  | string
  | {
      _id?: string;
      id?: string;
      name?: string;
      durationInDays?: number;
    }
  | null;

type MembershipRecord = {
  id: string;
  startDate: string;
  endDate: string;
  status: "pending" | "scheduled" | "active" | "expired" | "cancelled";
  membershipPlanId: PlanSummary;
};

type MembershipResponse = {
  current: MembershipRecord | null;
  upcoming: MembershipRecord | null;
  latest: MembershipRecord | null;
};

type PaymentRecord = {
  id: string;
  amount: number;
  currency: string;
  paymentMethod: "razorpay" | "upi_qr";
  paymentDate: string | null;
  createdAt: string;
  status: "pending" | "success" | "failed" | "cancelled" | "rejected";
};

type PaymentsResponse = { payments: PaymentRecord[] };
type OverviewData = {
  membership: MembershipResponse;
  payments: PaymentsResponse;
};

const membershipStatusLabels: Record<MembershipRecord["status"], string> = {
  active: "Active",
  pending: "Pending",
  scheduled: "Scheduled",
  expired: "Expired",
  cancelled: "Cancelled",
};

const paymentStatusLabels: Record<PaymentRecord["status"], string> = {
  pending: "Pending",
  success: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};

function formatDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getPlanName(plan: PlanSummary) {
  if (plan && typeof plan === "object") return plan.name?.trim() || "Membership plan";
  return "Membership plan";
}

function getPlanDuration(plan: PlanSummary) {
  if (!plan || typeof plan !== "object" || !plan.durationInDays) return null;
  return `${plan.durationInDays} days`;
}

function formatAmount(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-IN")}`;
  }
}

function getDaysRemaining(endDate: string) {
  const timestamp = new Date(endDate).getTime();
  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) return null;
  return Math.ceil((timestamp - Date.now()) / 86_400_000);
}

function getStatusStyle(status: string) {
  if (status === "active" || status === "success") {
    return "border-aloe/30 bg-aloe/10 text-charcoal";
  }
  if (status === "pending" || status === "scheduled") {
    return "border-slate-blue/30 bg-slate-blue/10 text-charcoal";
  }
  return "border-border-brand bg-surface-raised text-text-secondary";
}

export function DashboardOverview() {
  const { user } = useAuth();
  const [data, setData] = useState<OverviewData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api.get<MembershipResponse & { status: string }>("/memberships/me", {
        signal: controller.signal,
      }),
      api.get<PaymentsResponse & { status: string }>("/payments/my", {
        signal: controller.signal,
      }),
    ])
      .then(([membershipResponse, paymentsResponse]) => {
        if (controller.signal.aborted) return;
        setData({
          membership: membershipResponse.data,
          payments: paymentsResponse.data,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setHasError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  if (isLoading) {
    return (
      <div className="grid min-h-72 place-items-center" role="status">
        <LoadingSpinner label="Loading your dashboard" size="lg" />
      </div>
    );
  }

  if (hasError || !data) {
    return (
      <div className="grid gap-4">
        <ErrorMessage message="Unable to load your information. Please try again." />
        <Button
          onClick={() => {
            setIsLoading(true);
            setHasError(false);
            setReloadKey((key) => key + 1);
          }}
          variant="outline"
        >
          Try again
        </Button>
      </div>
    );
  }

  const { current, upcoming, latest } = data.membership;
  const membership = current ?? upcoming ?? latest;
  const recentPayment = data.payments.payments[0] ?? null;
  const expiryDate = current ? formatDate(current.endDate) : null;
  const daysRemaining =
    current && current.endDate ? getDaysRemaining(current.endDate) : null;
  const planDuration = membership
    ? getPlanDuration(membership.membershipPlanId)
    : null;

  return (
    <div className="grid gap-6 sm:gap-8">
      <section className="relative overflow-hidden rounded-card bg-charcoal px-6 py-7 text-fog shadow-card sm:px-9 sm:py-9">
        <span
          aria-hidden="true"
          className="absolute -right-10 -top-14 size-56 rounded-full border-[32px] border-slate-blue/35"
        />
        <div className="relative z-10 max-w-2xl">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-fog/65">
            Keep building your momentum
          </p>
          <h2 className="text-2xl font-extrabold leading-tight sm:text-3xl">
            Welcome back, {user?.fullName?.trim() || "AlphaFit member"}!
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-fog/75 sm:text-base">
            Stay consistent, track your membership and keep moving towards your
            fitness goals.
          </p>
        </div>
      </section>

      <section aria-label="Account overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={<Dumbbell aria-hidden="true" className="size-5" />}
          label="Membership status"
          value={membership ? membershipStatusLabels[membership.status] : "No Active Membership"}
        />
        <SummaryCard
          icon={<CalendarDays aria-hidden="true" className="size-5" />}
          label="Membership plan"
          value={membership ? getPlanName(membership.membershipPlanId) : "No plan yet"}
        />
        <SummaryCard
          icon={<CreditCard aria-hidden="true" className="size-5" />}
          label="Recent payment"
          value={
            recentPayment
              ? formatAmount(recentPayment.amount, recentPayment.currency)
              : "No payments yet"
          }
        />
        <SummaryCard
          icon={<UserRound aria-hidden="true" className="size-5" />}
          label="Account"
          value="Member"
        />
      </section>

      <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <Card className="grid gap-5 p-5 sm:p-7" id="membership-summary">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-aloe">
                Membership
              </p>
              <h2 className="mt-1 text-xl font-extrabold text-charcoal">
                Your current plan
              </h2>
            </div>
            {membership ? (
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${getStatusStyle(membership.status)}`}
              >
                {membershipStatusLabels[membership.status]}
              </span>
            ) : null}
          </div>

          {membership ? (
            <div className="grid gap-5">
              <div>
                <p className="text-2xl font-extrabold text-charcoal">
                  {getPlanName(membership.membershipPlanId)}
                </p>
                {planDuration ? (
                  <p className="mt-1 text-sm text-text-secondary">{planDuration}</p>
                ) : null}
              </div>
              <div className="grid gap-4 border-t border-border-brand pt-4 sm:grid-cols-2">
                <MembershipDate label="Start date" value={formatDate(membership.startDate)} />
                <MembershipDate label="End date" value={formatDate(membership.endDate)} />
              </div>
            </div>
          ) : (
            <EmptyState
              action={
                <ButtonLink href="/membership">
                  Explore Membership Plans
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              }
              description="Choose a plan that fits your goals and training routine."
              icon={<Dumbbell aria-hidden="true" className="size-7" />}
              title="You haven't joined a membership plan yet."
            />
          )}
        </Card>

        <div className="grid gap-6">
          {current ? (
            <Card className="grid gap-4 p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-control bg-aloe/10 text-aloe">
                  <Clock3 aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-aloe">
                    Membership expiry
                  </p>
                  <h2 className="font-bold text-charcoal">Your active membership</h2>
                </div>
              </div>
              <p className="text-2xl font-extrabold text-charcoal">
                {expiryDate ?? "End date unavailable"}
              </p>
              {daysRemaining !== null ? (
                <p className="text-sm text-text-secondary">
                  {daysRemaining === 1
                    ? "1 day remaining"
                    : `${daysRemaining} days remaining`}
                </p>
              ) : null}
              {daysRemaining !== null && daysRemaining <= 7 ? (
                <p className="flex items-center gap-2 rounded-control bg-slate-blue/10 px-3 py-2 text-sm font-semibold text-charcoal">
                  <Hourglass aria-hidden="true" className="size-4 shrink-0 text-aloe" />
                  Your membership is nearing its end date.
                </p>
              ) : null}
            </Card>
          ) : null}

          <Card className="grid gap-4 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-aloe">
                  Payments
                </p>
                <h2 className="mt-1 text-lg font-extrabold text-charcoal">
                  Recent payment
                </h2>
              </div>
              <span className="grid size-10 place-items-center rounded-control bg-slate-blue/10 text-slate-blue">
                <CreditCard aria-hidden="true" className="size-5" />
              </span>
            </div>
            {recentPayment ? (
              <div className="grid gap-2">
                <p className="text-2xl font-extrabold text-charcoal">
                  {formatAmount(recentPayment.amount, recentPayment.currency)}
                </p>
                <p className="text-sm text-text-secondary">
                  {formatDate(recentPayment.paymentDate ?? recentPayment.createdAt) ??
                    "Payment date unavailable"}
                  {" · "}
                  {recentPayment.paymentMethod === "upi_qr" ? "UPI" : "Razorpay"}
                </p>
                <span
                  className={`mt-1 w-fit rounded-full border px-3 py-1 text-xs font-bold ${getStatusStyle(recentPayment.status)}`}
                >
                  {paymentStatusLabels[recentPayment.status]}
                </span>
              </div>
            ) : (
              <p className="rounded-control border border-dashed border-border-strong px-4 py-5 text-sm text-text-secondary">
                No payments yet.
              </p>
            )}
          </Card>
        </div>
      </section>

      <section aria-labelledby="quick-actions-title" className="grid gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-aloe">
            Make your next move
          </p>
          <h2 className="mt-1 text-xl font-extrabold text-charcoal" id="quick-actions-title">
            Quick actions
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <QuickAction
            description="Find a plan that works for you."
            href="/membership"
            icon={<Dumbbell aria-hidden="true" className="size-5" />}
            label="Explore plans"
          />
          <QuickAction
            description="Review your current membership."
            href="#membership-summary"
            icon={<CheckCircle2 aria-hidden="true" className="size-5" />}
            label="View membership"
          />
          <DisabledQuickAction
            description="Your full payment history is coming soon."
            icon={<CreditCard aria-hidden="true" className="size-5" />}
            label="Payment history"
          />
          <DisabledQuickAction
            description="Profile editing will be available soon."
            icon={<UserRound aria-hidden="true" className="size-5" />}
            label="Edit profile"
          />
        </div>
      </section>
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <Card className="grid min-w-0 gap-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-text-secondary">{label}</p>
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-slate-blue/10 text-slate-blue">
          {icon}
        </span>
      </div>
      <p className="break-words text-lg font-extrabold leading-snug text-charcoal">
        {value}
      </p>
    </Card>
  );
}

function MembershipDate({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs font-semibold text-text-secondary">{label}</p>
      <p className="mt-1 font-bold text-charcoal">{value ?? "Date unavailable"}</p>
    </div>
  );
}

function QuickAction({
  description,
  href,
  icon,
  label,
}: {
  description: string;
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      className="group flex min-h-28 items-start gap-3 rounded-card border border-border-brand bg-surface-raised p-4 shadow-card transition-transform hover:-translate-y-0.5 hover:border-slate-blue/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-blue"
      href={href}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-slate-blue/10 text-slate-blue">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-bold text-charcoal">{label}</span>
        <span className="mt-1 block text-sm leading-5 text-text-secondary">
          {description}
        </span>
      </span>
    </Link>
  );
}

function DisabledQuickAction({
  description,
  icon,
  label,
}: {
  description: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <div
      aria-disabled="true"
      className="flex min-h-28 items-start gap-3 rounded-card border border-border-brand bg-surface px-4 py-4 opacity-70"
      title="Available in a later step"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-aloe/10 text-aloe">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-bold text-charcoal">{label}</span>
        <span className="mt-1 block text-sm leading-5 text-text-secondary">
          {description}
        </span>
      </span>
    </div>
  );
}
