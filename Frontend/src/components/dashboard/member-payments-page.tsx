"use client";

import { useEffect, useState } from "react";
import { CreditCard, ReceiptText } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ApiError, api } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorMessage } from "@/components/ui/error-message";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

type Payment = {
  id: string;
  membershipId: string | null;
  membershipPlanId: string;
  amount: number;
  currency: string;
  paymentMethod: "razorpay" | "upi_qr";
  transactionId: string | null;
  paymentDate: string | null;
  status: "pending" | "success" | "failed" | "cancelled" | "rejected";
  createdAt: string;
};

type PaymentsResponse = { payments: Payment[] };

const statusLabels: Record<Payment["status"], string> = {
  pending: "Pending",
  success: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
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

export function MemberPaymentsPage() {
  const { refreshUser } = useAuth();
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<PaymentsResponse & { status: string }>("/payments/my", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setPayments(data.payments);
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

  if (isLoading) {
    return (
      <div className="grid min-h-72 place-items-center" role="status">
        <LoadingSpinner label="Loading payment history" size="lg" />
      </div>
    );
  }

  if (hasError || !payments) {
    return (
      <div className="grid gap-4">
        <ErrorMessage message="Unable to load your information. Please try again." />
        <Button
          className="w-fit"
          onClick={() => {
            setHasError(false);
            setIsLoading(true);
            setReloadKey((key) => key + 1);
          }}
          variant="outline"
        >
          Try again
        </Button>
      </div>
    );
  }

  if (payments.length === 0) {
    return (
      <EmptyState
        description="Payments recorded for your membership will appear here."
        icon={<ReceiptText aria-hidden="true" className="size-8" />}
        title="No payment history available yet."
      />
    );
  }

  return (
    <div className="grid gap-6">
      <section className="rounded-card bg-charcoal p-6 text-fog shadow-card sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-fog/65">
          Account activity
        </p>
        <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">
          Payment history
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-fog/75">
          These records are loaded from your authenticated account. Payment
          status is shown exactly as confirmed by AlphaFit.
        </p>
      </section>

      <Card className="hidden overflow-hidden p-0 md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead className="bg-charcoal text-fog">
              <tr>
                <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider">Payment</th>
                <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider">Plan reference</th>
                <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider">Amount</th>
                <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider">Method</th>
                <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider">Date</th>
                <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr className="border-b border-border-brand last:border-0" key={payment.id}>
                  <td className="px-5 py-4">
                    <p className="font-bold text-charcoal">
                      {payment.transactionId || shortId(payment.id)}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-sm text-text-secondary">
                    {shortId(payment.membershipPlanId)}
                  </td>
                  <td className="px-5 py-4 font-bold text-charcoal">
                    {formatAmount(payment.amount, payment.currency)}
                  </td>
                  <td className="px-5 py-4 text-sm text-text-secondary">
                    {payment.paymentMethod === "upi_qr" ? "UPI" : "Razorpay"}
                  </td>
                  <td className="px-5 py-4 text-sm text-text-secondary">
                    {formatDate(payment.paymentDate ?? payment.createdAt)}
                  </td>
                  <td className="px-5 py-4">
                    <PaymentStatus status={payment.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div aria-label="Payment records" className="grid gap-4 md:hidden">
        {payments.map((payment) => (
          <Card className="grid gap-4 p-4" key={payment.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-text-secondary">Payment reference</p>
                <p className="mt-1 break-all font-bold text-charcoal">
                  {payment.transactionId || shortId(payment.id)}
                </p>
              </div>
              <PaymentStatus status={payment.status} />
            </div>
            <dl className="grid grid-cols-2 gap-3 border-t border-border-brand pt-3">
              <PaymentDetail label="Amount" value={formatAmount(payment.amount, payment.currency)} />
              <PaymentDetail
                label="Method"
                value={payment.paymentMethod === "upi_qr" ? "UPI" : "Razorpay"}
              />
              <PaymentDetail label="Plan reference" value={shortId(payment.membershipPlanId)} />
              <PaymentDetail
                label="Date"
                value={formatDate(payment.paymentDate ?? payment.createdAt)}
              />
            </dl>
          </Card>
        ))}
      </div>

      <p className="text-sm text-text-secondary">
        Showing up to 100 most recent payment records. Pagination and receipt
        downloads are not available in the payment API.
      </p>
    </div>
  );
}

function shortId(value: string) {
  return value.length > 12 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
}

function PaymentStatus({ status }: { status: Payment["status"] }) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
        status === "success"
          ? "border-aloe/30 bg-aloe/10 text-charcoal"
          : status === "pending"
            ? "border-slate-blue/30 bg-slate-blue/10 text-charcoal"
            : "border-border-brand bg-surface-raised text-text-secondary"
      }`}
    >
      <CreditCard aria-hidden="true" className="size-3.5" />
      {statusLabels[status]}
    </span>
  );
}

function PaymentDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-text-secondary">{label}</dt>
      <dd className="mt-1 break-words text-sm font-bold text-charcoal">{value}</dd>
    </div>
  );
}
