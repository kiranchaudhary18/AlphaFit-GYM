"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type UseFormReturn } from "react-hook-form";
import {
  ArrowLeft,
  CheckCircle2,
  Clipboard,
  CreditCard,
  Dumbbell,
  LockKeyhole,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { ApiError, api } from "@/services/api";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorMessage } from "@/components/ui/error-message";
import { Input } from "@/components/ui/input";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Select } from "@/components/ui/select";
import { upiPaymentSchema, type UpiPaymentValues } from "./checkout-schema";

type MembershipPlan = {
  _id: string;
  name: string;
  description?: string;
  durationInDays: number;
  price: number;
  benefits: string[];
  isActive: boolean;
};

type UpiConfig = {
  enabled: boolean;
  upiId: string;
  qrImage: string | null;
  instructions: string;
};

type PaymentRecord = {
  id: string;
  amount: number;
  currency: string;
  transactionId?: string | null;
  status: "pending" | "success" | "failed" | "cancelled" | "rejected";
  paymentMethod: "razorpay" | "upi_qr";
};

type RazorpayOrder = {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  receipt: string;
  paymentId: string;
};

type RazorpayVerificationResponse = {
  payment: PaymentRecord;
  membership: {
    id: string;
    startDate: string;
    endDate: string;
    status: "pending" | "scheduled" | "active" | "expired" | "cancelled";
  };
};

type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayFailure = {
  error?: {
    description?: string;
    metadata?: { order_id?: string };
  };
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpaySuccess) => void | Promise<void>;
  modal: { ondismiss: () => void };
  theme: { color: string };
};

type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", handler: (response: RazorpayFailure) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

type LoadState = "loading" | "ready" | "error";
type RazorpayState =
  | "idle"
  | "creating-order"
  | "opening"
  | "verifying"
  | "success"
  | "cancelled"
  | "failed";

const imageMimeTypes = ["image/jpeg", "image/png", "image/webp"];
const maxImageSize = 5 * 1024 * 1024;
const paymentStatusLabels: Record<PaymentRecord["status"], string> = {
  pending: "Pending verification",
  success: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};

let razorpayScriptPromise: Promise<void> | null = null;

function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject<void>(
      new Error("Online checkout is only available in a browser."),
    );
  }
  if (window.Razorpay) return Promise.resolve();
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (!script) {
      script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    }

    script.addEventListener(
      "load",
      () => {
        if (window.Razorpay) resolve();
        else reject(new Error("Razorpay checkout could not be initialized."));
      },
      { once: true },
    );
    script.addEventListener(
      "error",
      () => reject(new Error("Razorpay checkout could not be loaded.")),
      { once: true },
    );
  }).catch((error: unknown) => {
    razorpayScriptPromise = null;
    throw error;
  });
  return razorpayScriptPromise;
}

function formatPrice(amount: number, currency = "INR") {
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

function getErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) {
    return "Unable to connect to AlphaFit. Please check your connection and try again.";
  }
  if (error.statusCode === 401) return "Your session expired. Please sign in again.";
  if (error.statusCode === 403) return "This payment request was not permitted.";
  if (error.statusCode === 404) return "This membership plan is no longer available.";
  if (error.statusCode === 409 && error.message.toLowerCase().includes("utr")) {
    return "This UTR / transaction ID has already been submitted.";
  }
  if (error.statusCode === 409 && error.message.toLowerCase().includes("unavailable")) {
    return error.message;
  }
  if (error.statusCode === 400) {
    return "Please check your payment details and try again.";
  }
  if (error.statusCode === 413) return "The image must be 5 MB or smaller.";
  if (error.statusCode === 503) {
    return "This payment service is not configured right now. Please try another available method or contact AlphaFit.";
  }
  if (error.statusCode && error.statusCode >= 500) {
    return "AlphaFit couldn't complete your request right now. Please try again later.";
  }
  return fallback;
}

function toLocalDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function CheckoutHeader() {
  return (
    <header className="border-b border-border-brand bg-fog">
      <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          aria-label="AlphaFit Gym home"
          className="flex items-center gap-3"
          href="/"
        >
          <span className="grid size-10 place-items-center rounded-control bg-slate-blue text-fog">
            <Dumbbell aria-hidden="true" className="size-5" />
          </span>
          <span>
            <span className="block text-sm font-extrabold tracking-[0.16em] text-charcoal">
              ALPHAFIT
            </span>
            <span className="block text-xs text-text-secondary">Secure checkout</span>
          </span>
        </Link>
        <span className="hidden items-center gap-2 text-sm font-semibold text-text-secondary sm:flex">
          <LockKeyhole aria-hidden="true" className="size-4 text-aloe" />
          Secure payment
        </span>
      </div>
    </header>
  );
}

export function MembershipCheckoutPage() {
  const searchParams = useSearchParams();
  const planId = searchParams.get("planId") ?? "";
  const validPlanId = /^[a-f\d]{24}$/i.test(planId);
  const [plan, setPlan] = useState<MembershipPlan | null>(null);
  const [planLoadState, setPlanLoadState] = useState<LoadState>("loading");
  const [planError, setPlanError] = useState<string | null>(null);
  const [upiConfig, setUpiConfig] = useState<UpiConfig | null>(null);
  const [upiConfigError, setUpiConfigError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"razorpay" | "upi">(
    "razorpay",
  );
  const [razorpayState, setRazorpayState] = useState<RazorpayState>("idle");
  const [upiSubmitting, setUpiSubmitting] = useState(false);
  const [upiPayment, setUpiPayment] = useState<PaymentRecord | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedScreenshot, setSelectedScreenshot] = useState<File | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [copiedUpiId, setCopiedUpiId] = useState(false);
  const [verifiedResult, setVerifiedResult] =
    useState<RazorpayVerificationResponse | null>(null);
  const orderInProgress = useRef(false);
  const upiForm = useForm<UpiPaymentValues>({
    resolver: zodResolver(upiPaymentSchema),
    defaultValues: {
      upiApp: "google_pay",
      transactionId: "",
      paymentDate: toLocalDateTimeValue(new Date()),
      confirmDetails: false,
    },
    mode: "onBlur",
  });

  useEffect(() => {
    const controller = new AbortController();
    if (!validPlanId) {
      Promise.resolve().then(() => {
        if (controller.signal.aborted) return;
        setPlanError(
          planId
            ? "The selected plan ID is invalid."
            : "No membership plan was selected.",
        );
        setPlanLoadState("error");
      });
      return () => controller.abort();
    }

    api
      .get<{ plan: MembershipPlan }>(
        `/membership-plans/${encodeURIComponent(planId)}`,
        { signal: controller.signal },
      )
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setPlan(data.plan);
        setPlanLoadState("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setPlanError(
          error instanceof ApiError && error.statusCode === 404
            ? "This membership plan is no longer available."
            : "Unable to load this membership plan. Please try again.",
        );
        setPlanLoadState("error");
      });

    return () => controller.abort();
  }, [planId, validPlanId]);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<{ config: UpiConfig }>("/payments/upi/config", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setUpiConfig(data.config);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setUpiConfigError("UPI payment options could not be checked.");
        }
      });
    return () => controller.abort();
  }, []);

  const startRazorpay = async () => {
    if (!plan || orderInProgress.current || plan.price <= 0) return;
    orderInProgress.current = true;
    setActionError(null);
    setVerifiedResult(null);
    setRazorpayState("creating-order");

    let order: RazorpayOrder | null = null;
    try {
      const { data } = await api.post<{ order: RazorpayOrder }>(
        "/payments/razorpay/order",
        { membershipPlanId: plan._id },
      );
      order = data.order;
      setRazorpayState("opening");
      await loadRazorpayScript();
      if (!window.Razorpay) {
        throw new Error("Razorpay checkout could not be initialized.");
      }

      let completed = false;
      const cancelOrder = async (reason: string) => {
        if (completed) return;
        completed = true;
        try {
          await api.post("/payments/razorpay/cancel", {
            razorpay_order_id: order?.orderId,
          });
          setRazorpayState("cancelled");
          setActionError(reason);
        } catch (error) {
          setRazorpayState("failed");
          setActionError(
            error instanceof ApiError && error.statusCode === 409
              ? "The payment may have completed. Check your payment history before retrying."
              : "Checkout closed, but the payment status could not be confirmed. Check payment history before retrying.",
          );
        } finally {
          orderInProgress.current = false;
        }
      };

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "AlphaFit Gym",
        description: plan.name,
        order_id: order.orderId,
        theme: { color: "#3D4F5A" },
        modal: {
          ondismiss: () => {
            void cancelOrder("Checkout was closed. No payment confirmation was received.");
          },
        },
        handler: async (response) => {
          if (completed) return;
          completed = true;
          setRazorpayState("verifying");
          try {
            const verification = await api.post<RazorpayVerificationResponse>(
              "/payments/razorpay/verify",
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
            );
            setVerifiedResult(verification.data);
            setRazorpayState("success");
          } catch {
            setRazorpayState("failed");
            setActionError(
              "AlphaFit could not confirm this payment yet. No success is assumed; check your payment history or contact AlphaFit before retrying.",
            );
          } finally {
            orderInProgress.current = false;
          }
        },
      });

      checkout.on("payment.failed", (failure) => {
        const orderId =
          failure.error?.metadata?.order_id ?? order?.orderId ?? "";
        if (orderId && order && !completed) {
          void cancelOrder(
            "The payment was not completed. No membership activation was confirmed.",
          );
        }
      });
      checkout.open();
    } catch (error) {
      if (order) {
        try {
          await api.post("/payments/razorpay/cancel", {
            razorpay_order_id: order.orderId,
          });
        } catch {
          setActionError(
            "Checkout could not start and the order status could not be confirmed. Check payment history before retrying.",
          );
          setRazorpayState("failed");
          orderInProgress.current = false;
          return;
        }
      }
      setRazorpayState("failed");
      setActionError(
        error instanceof ApiError
          ? getErrorMessage(error, "Online payment could not be started.")
          : error instanceof Error && error.message.includes("Razorpay")
            ? "Razorpay checkout could not be loaded. Please try again or choose another available method."
            : "Online payment could not be started. Please try again.",
      );
      orderInProgress.current = false;
    }
  };

  const submitUpiPayment = upiForm.handleSubmit(async (values) => {
    if (!plan || !selectedScreenshot || upiSubmitting) return;
    setActionError(null);
    setScreenshotError(null);
    if (!imageMimeTypes.includes(selectedScreenshot.type)) {
      setScreenshotError("Upload a JPEG, PNG, or WebP payment screenshot.");
      return;
    }
    if (selectedScreenshot.size > maxImageSize) {
      setScreenshotError("The payment screenshot must be 5 MB or smaller.");
      return;
    }

    setUpiSubmitting(true);
    const body = new FormData();
    body.set("membershipPlanId", plan._id);
    body.set("amount", String(plan.price));
    body.set("upiApp", values.upiApp);
    body.set("transactionId", values.transactionId.trim().toUpperCase());
    body.set("paymentDate", new Date(values.paymentDate).toISOString());
    body.set("screenshot", selectedScreenshot);

    try {
      const { data } = await api.post<{ payment: PaymentRecord }>(
        "/payments/upi-submit",
        body,
      );
      setUpiPayment(data.payment);
      upiForm.reset({
        upiApp: values.upiApp,
        transactionId: values.transactionId,
        paymentDate: values.paymentDate,
        confirmDetails: false,
      });
      setSelectedScreenshot(null);
    } catch (error) {
      const message = getErrorMessage(error, "UPI payment details could not be submitted.");
      setActionError(message);
    } finally {
      setUpiSubmitting(false);
    }
  });

  const copyUpiId = async () => {
    if (!upiConfig?.upiId) return;
    try {
      await navigator.clipboard.writeText(upiConfig.upiId);
      setCopiedUpiId(true);
      window.setTimeout(() => setCopiedUpiId(false), 2000);
    } catch {
      setActionError("Could not copy the UPI ID. Please copy it manually.");
    }
  };

  const handleScreenshot = (file: File | null) => {
    setScreenshotError(null);
    setSelectedScreenshot(file);
  };

  if (planLoadState === "loading") {
    return (
      <main className="min-h-screen bg-fog">
        <CheckoutHeader />
        <div className="grid min-h-[65vh] place-items-center">
          <LoadingSpinner label="Loading selected membership plan" size="lg" />
        </div>
      </main>
    );
  }

  if (planLoadState === "error" || !plan) {
    return (
      <main className="min-h-screen bg-fog">
        <CheckoutHeader />
        <div className="mx-auto grid min-h-[60vh] max-w-2xl content-center gap-5 px-4 py-10 sm:px-6">
          <EmptyState
            action={<ButtonLink href="/membership">Return to membership plans</ButtonLink>}
            description={planError ?? "Choose an active plan before starting checkout."}
            icon={<Dumbbell aria-hidden="true" className="size-8" />}
            title="This plan is unavailable"
          />
        </div>
      </main>
    );
  }

  if (upiPayment) {
    return (
      <main className="min-h-screen bg-fog">
        <CheckoutHeader />
        <div className="mx-auto grid min-h-[65vh] max-w-3xl content-center gap-6 px-4 py-10 sm:px-6">
          <Card className="grid justify-items-center gap-4 p-6 text-center sm:p-10">
            <span className="grid size-14 place-items-center rounded-full bg-aloe/10 text-aloe">
              <CheckCircle2 aria-hidden="true" className="size-7" />
            </span>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-aloe">
              UPI submission received
            </p>
            <h1 className="text-2xl font-extrabold text-charcoal">
              {upiPayment.status === "pending"
                ? "Awaiting payment verification"
                : paymentStatusLabels[upiPayment.status]}
            </h1>
            <p className="max-w-xl text-sm leading-6 text-text-secondary">
              {upiPayment.status === "pending"
                ? "Your details were submitted. An AlphaFit administrator must verify the payment before any membership can activate."
                : "The payment status shown here is the status returned by AlphaFit."}
            </p>
            <dl className="grid w-full max-w-md gap-3 rounded-control bg-surface-raised p-4 text-left sm:grid-cols-2">
              <StatusDetail
                label="Submitted amount"
                value={formatPrice(upiPayment.amount, upiPayment.currency)}
              />
              <StatusDetail
                label="Payment status"
                value={paymentStatusLabels[upiPayment.status]}
              />
              <StatusDetail
                label="UTR / reference"
                value={upiPayment.transactionId || "Not returned"}
              />
              <StatusDetail label="Membership plan" value={plan.name} />
            </dl>
            <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <ButtonLink className="w-full sm:w-auto" href="/dashboard/payments">
                View Payment History
              </ButtonLink>
              <ButtonLink
                className="w-full sm:w-auto"
                href="/dashboard/membership"
                variant="outline"
              >
                View My Membership
              </ButtonLink>
            </div>
          </Card>
        </div>
      </main>
    );
  }

  const paymentIsInProgress = [
    "creating-order",
    "opening",
    "verifying",
  ].includes(razorpayState);

  return (
    <main className="min-h-screen bg-fog">
      <CheckoutHeader />
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <Link
          className="mb-6 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-slate-blue hover:underline"
          href="/membership"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to membership plans
        </Link>

        <div className="mb-8 max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-aloe">
            Complete your membership
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-charcoal sm:text-4xl">
            Secure checkout
          </h1>
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            Review the plan selected from AlphaFit and choose an available payment method.
          </p>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
          <Card className="grid gap-6 p-5 sm:p-7">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-aloe">
                Order summary
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-charcoal">
                {plan.name}
              </h2>
              {plan.description ? (
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-text-secondary">
                  {plan.description}
                </p>
              ) : null}
            </div>

            {plan.benefits.length > 0 ? (
              <ul className="grid gap-3 border-t border-border-brand pt-5">
                {plan.benefits.map((benefit, index) => (
                  <li
                    className="flex items-start gap-2.5 text-sm text-text-secondary"
                    key={`${plan._id}-${index}`}
                  >
                    <CheckCircle2
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-aloe"
                    />
                    {benefit}
                  </li>
                ))}
              </ul>
            ) : null}

            <dl className="grid gap-4 border-t border-border-brand pt-5">
              <StatusDetail
                label="Membership duration"
                value={`${plan.durationInDays} ${
                  plan.durationInDays === 1 ? "day" : "days"
                }`}
              />
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-sm font-semibold text-text-secondary">
                  Payable amount
                </dt>
                <dd className="text-2xl font-extrabold text-charcoal">
                  {formatPrice(plan.price)}
                </dd>
              </div>
            </dl>
            <p className="text-xs leading-5 text-text-secondary">
              Plan price is retrieved from AlphaFit. The payment server validates
              the current plan and amount again before recording a payment.
            </p>
          </Card>

          <section aria-labelledby="payment-method-heading" className="grid gap-5">
            <Card className="grid gap-5 p-5 sm:p-7">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.15em] text-aloe">
                  Payment method
                </p>
                <h2
                  className="mt-2 text-xl font-extrabold text-charcoal"
                  id="payment-method-heading"
                >
                  Choose how to pay
                </h2>
              </div>

              <div className="grid gap-3">
                <PaymentMethodChoice
                  checked={paymentMethod === "razorpay"}
                  description="Pay online using the secure Razorpay checkout."
                  disabled={plan.price <= 0}
                  id="payment-method-razorpay"
                  label="Razorpay · Online payment"
                  onChange={() => setPaymentMethod("razorpay")}
                />
                <PaymentMethodChoice
                  checked={paymentMethod === "upi"}
                  description={
                    upiConfig?.enabled
                      ? "Scan AlphaFit's official QR and submit payment details for verification."
                      : upiConfigError ??
                        "Manual UPI QR payment is currently unavailable."
                  }
                  disabled={!upiConfig?.enabled || plan.price <= 0}
                  id="payment-method-upi"
                  label="UPI QR · Manual verification"
                  onChange={() => setPaymentMethod("upi")}
                />
              </div>

              {plan.price <= 0 ? (
                <ErrorMessage message="Online and UPI payment APIs require a positive plan amount. Contact AlphaFit for assistance with this plan." />
              ) : null}
              <ErrorMessage message={actionError} />

              {verifiedResult && razorpayState === "success" ? (
                <PaymentVerified result={verifiedResult} planName={plan.name} />
              ) : paymentMethod === "razorpay" ? (
                <div className="grid gap-4">
                  <div className="flex items-start gap-3 rounded-control bg-slate-blue/10 p-4">
                    <ShieldCheck
                      aria-hidden="true"
                      className="mt-0.5 size-5 shrink-0 text-slate-blue"
                    />
                    <p className="text-sm leading-6 text-charcoal">
                      Membership is shown as successful only after AlphaFit verifies
                      the payment with Razorpay.
                    </p>
                  </div>
                  <Button
                    className="w-full"
                    disabled={paymentIsInProgress || plan.price <= 0}
                    loading={paymentIsInProgress}
                    loadingLabel={
                      razorpayState === "verifying"
                        ? "Verifying payment"
                        : "Opening secure checkout"
                    }
                    onClick={() => void startRazorpay()}
                    size="lg"
                    type="button"
                  >
                    <CreditCard aria-hidden="true" className="size-5" />
                    Pay {formatPrice(plan.price)} securely
                  </Button>
                </div>
              ) : (
                <UpiPaymentForm
                  config={upiConfig}
                  copyUpiId={() => void copyUpiId()}
                  copiedUpiId={copiedUpiId}
                  fileError={screenshotError}
                  file={selectedScreenshot}
                  onFileChange={handleScreenshot}
                  onSubmit={submitUpiPayment}
                  plan={plan}
                  form={upiForm}
                  submitting={upiSubmitting}
                />
              )}
            </Card>
          </section>
        </div>
      </div>
    </main>
  );
}

function PaymentMethodChoice({
  checked,
  description,
  disabled,
  id,
  label,
  onChange,
}: {
  checked: boolean;
  description: string;
  disabled: boolean;
  id: string;
  label: string;
  onChange: () => void;
}) {
  return (
    <label
      className={`flex min-h-20 items-start gap-3 rounded-control border p-4 transition-colors ${
        disabled
          ? "cursor-not-allowed border-border-brand opacity-55"
          : checked
            ? "cursor-pointer border-slate-blue bg-slate-blue/5"
            : "cursor-pointer border-border-brand hover:border-slate-blue/50"
      }`}
    >
      <input
        checked={checked}
        className="mt-1 size-4 accent-slate-blue"
        disabled={disabled}
        id={id}
        name="payment-method"
        onChange={onChange}
        type="radio"
      />
      <span className="min-w-0">
        <span className="block font-bold text-charcoal">{label}</span>
        <span className="mt-1 block text-sm leading-5 text-text-secondary">
          {description}
        </span>
      </span>
    </label>
  );
}

function UpiPaymentForm({
  config,
  copyUpiId,
  copiedUpiId,
  file,
  fileError,
  form,
  onFileChange,
  onSubmit,
  plan,
  submitting,
}: {
  config: UpiConfig | null;
  copyUpiId: () => void;
  copiedUpiId: boolean;
  file: File | null;
  fileError: string | null;
  form: UseFormReturn<UpiPaymentValues>;
  onFileChange: (file: File | null) => void;
  onSubmit: (event?: React.BaseSyntheticEvent) => Promise<void>;
  plan: MembershipPlan;
  submitting: boolean;
}) {
  if (!config?.enabled || !config.qrImage || !config.upiId) {
    return (
      <EmptyState
        description={
          config?.instructions ??
          "The official UPI QR details are not currently available."
        }
        icon={<CreditCard aria-hidden="true" className="size-7" />}
        title="UPI payment is unavailable"
      />
    );
  }

  const upiLink = `upi://pay?${new URLSearchParams({
    pa: config.upiId,
    pn: "AlphaFit Gym",
    am: plan.price.toFixed(2),
    cu: "INR",
    tn: plan.name,
  }).toString()}`;

  return (
    <div className="grid gap-5">
      <div className="grid justify-items-center gap-4 rounded-control border border-border-brand bg-surface-raised p-4 text-center">
        <Image
          alt="AlphaFit Gym official UPI payment QR code"
          className="size-56 rounded-control bg-white object-contain p-2"
          height={240}
          src={config.qrImage}
          unoptimized
          width={240}
        />
        <div>
          <p className="text-xs font-semibold text-text-secondary">Pay this exact amount</p>
          <p className="mt-1 text-2xl font-extrabold text-charcoal">
            {formatPrice(plan.price)}
          </p>
        </div>
        <div className="flex w-full items-center justify-between gap-3 rounded-control border border-border-brand bg-fog px-3 py-2">
          <span className="break-all text-left text-sm font-semibold text-charcoal">
            {config.upiId}
          </span>
          <Button
            aria-label={copiedUpiId ? "UPI ID copied" : "Copy UPI ID"}
            className="shrink-0"
            onClick={copyUpiId}
            type="button"
            variant="outline"
          >
            <Clipboard aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">{copiedUpiId ? "Copied" : "Copy"}</span>
          </Button>
        </div>
        <p className="text-sm leading-6 text-text-secondary">{config.instructions}</p>
        <a
          className="inline-flex min-h-11 w-full items-center justify-center rounded-control border border-border-strong px-4 text-sm font-semibold text-slate-blue hover:bg-fog sm:w-auto"
          href={upiLink}
        >
          Open UPI app
        </a>
      </div>

      <form className="grid gap-4" noValidate onSubmit={onSubmit}>
        <p className="text-sm font-bold text-charcoal">
          After paying, submit your transaction details
        </p>
        <Select
          error={form.formState.errors.upiApp?.message}
          id="upi-app"
          label="UPI application"
          required
          {...form.register("upiApp")}
        >
          <option value="google_pay">Google Pay</option>
          <option value="phonepe">PhonePe</option>
          <option value="paytm">Paytm</option>
          <option value="bhim">BHIM</option>
          <option value="other">Other UPI app</option>
        </Select>
        <Input
          autoComplete="off"
          error={form.formState.errors.transactionId?.message}
          id="upi-transaction-id"
          label="UTR / transaction reference"
          maxLength={32}
          placeholder="Enter 8–32 letters or numbers"
          required
          {...form.register("transactionId")}
        />
        <Input
          error={form.formState.errors.paymentDate?.message}
          id="upi-payment-date"
          label="Payment date and time"
          max={toLocalDateTimeValue(new Date())}
          required
          type="datetime-local"
          {...form.register("paymentDate")}
        />
        <div className="grid gap-1.5">
          <label className="text-sm font-semibold text-charcoal" htmlFor="upi-screenshot">
            Payment screenshot
          </label>
          <label
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-control border border-border-brand bg-fog px-4 py-3 text-sm text-charcoal focus-within:ring-2 focus-within:ring-slate-blue/30"
            htmlFor="upi-screenshot"
          >
            <Upload aria-hidden="true" className="size-5 shrink-0 text-slate-blue" />
            <span className="min-w-0 break-all">
              {file?.name ?? "Choose a JPEG, PNG, or WebP image (max 5 MB)"}
            </span>
          </label>
          <input
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            id="upi-screenshot"
            onChange={(event) =>
              onFileChange(event.currentTarget.files?.[0] ?? null)
            }
            type="file"
          />
          {fileError ? (
            <p className="text-sm font-medium text-charcoal" role="alert">
              {fileError}
            </p>
          ) : null}
        </div>

        <label className="flex items-start gap-3 rounded-control border border-border-brand p-3 text-sm leading-5 text-charcoal">
          <input
            className="mt-1 size-4 shrink-0 accent-slate-blue"
            type="checkbox"
            {...form.register("confirmDetails")}
          />
          <span>I confirm that the amount and UTR above match my UPI transaction.</span>
        </label>
        {form.formState.errors.confirmDetails?.message ? (
          <p className="text-sm font-medium text-charcoal" role="alert">
            {form.formState.errors.confirmDetails.message}
          </p>
        ) : null}

        <Button
          className="w-full"
          disabled={submitting}
          loading={submitting}
          loadingLabel="Submitting for verification"
          size="lg"
          type="submit"
        >
          Submit payment for verification
        </Button>
        <p className="text-xs leading-5 text-text-secondary">
          UPI submissions remain pending until an administrator independently
          verifies the transaction. A screenshot or UTR does not activate membership.
        </p>
      </form>
    </div>
  );
}

function PaymentVerified({
  planName,
  result,
}: {
  planName: string;
  result: RazorpayVerificationResponse;
}) {
  return (
    <section
      aria-label="Verified payment result"
      className="grid gap-4 rounded-control border border-aloe/30 bg-aloe/10 p-4"
      role="status"
    >
      <div className="flex items-center gap-3">
        <CheckCircle2 aria-hidden="true" className="size-6 shrink-0 text-aloe" />
        <div>
          <h3 className="font-extrabold text-charcoal">Payment verified</h3>
          <p className="text-sm text-text-secondary">
            AlphaFit confirmed this payment through the backend.
          </p>
        </div>
      </div>
      <dl className="grid gap-3 border-t border-aloe/20 pt-3 sm:grid-cols-2">
        <StatusDetail label="Plan" value={planName} />
        <StatusDetail
          label="Payment status"
          value={paymentStatusLabels[result.payment.status]}
        />
        <StatusDetail
          label="Membership status"
          value={result.membership.status}
        />
        <StatusDetail
          label="Membership ends"
          value={new Intl.DateTimeFormat("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }).format(new Date(result.membership.endDate))}
        />
      </dl>
      <ButtonLink className="w-fit" href="/dashboard/membership">
        View My Membership
      </ButtonLink>
    </section>
  );
}

function StatusDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-text-secondary">{label}</dt>
      <dd className="mt-1 break-words text-sm font-bold text-charcoal">{value}</dd>
    </div>
  );
}
