"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import {
  Activity,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Dumbbell,
  Images,
  RefreshCw,
  Trash2,
  Upload,
  UsersRound,
} from "lucide-react";
import { api, ApiError } from "@/services/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorMessage } from "@/components/ui/error-message";
import { Input } from "@/components/ui/input";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Plan = {
  _id: string;
  name: string;
  description: string;
  durationInDays: number;
  price: number;
  benefits: string[];
  isActive: boolean;
};

type GalleryImage = {
  _id: string;
  imageUrl: string;
  title: string;
  category: string;
  createdAt: string;
};

type MemberSummary = {
  _id: string;
  fullName: string;
  email: string;
  phone: string;
};

type Membership = {
  id: string;
  userId: MemberSummary | string;
  membershipPlanId: Pick<Plan, "_id" | "name" | "durationInDays" | "price"> | string;
  startDate: string;
  endDate: string;
  status: "pending" | "scheduled" | "active" | "expired" | "cancelled";
};

type MembershipSummary = {
  active: number;
  expiredNotRenewed: number;
};

type Payment = {
  id: string;
  user?: MemberSummary;
  membershipPlanId: Pick<Plan, "_id" | "name" | "durationInDays"> | string;
  paymentMethod: "razorpay" | "upi_qr";
  amount: number;
  currency: string;
  transactionId: string | null;
  screenshot: string | null;
  upiApp: string | null;
  status: "pending" | "success" | "failed" | "cancelled" | "rejected";
  createdAt: string;
  paymentDate: string | null;
  rejectionReason: string;
};

type Notification = {
  _id: string;
  title: string;
  message: string;
  channel: string;
  status: string;
  createdAt: string;
  userId?: Pick<MemberSummary, "fullName" | "email">;
};

type StatsResponse = {
  stats: {
    totalRegisteredUsers: number;
    totalActiveMembers: number;
    totalExpiredMemberships: number;
    totalPendingManualQrPayments: number;
    totalSuccessfulPayments: number;
    totalFailedPayments: number;
    totalRevenue: number;
  };
};

const money = (amount: number, currency = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);

const date = (value?: string | null) => {
  if (!value) return "Not available";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Not available"
    : new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(parsed);
};

const planName = (plan: Membership["membershipPlanId"] | Payment["membershipPlanId"]) =>
  typeof plan === "object" && plan ? plan.name : "Plan details unavailable";

const planTermLabel = (durationInDays: number) => {
  if (durationInDays >= 28 && durationInDays <= 31) return "Monthly";
  if (durationInDays >= 360 && durationInDays <= 366) return "Yearly";
  return `${durationInDays} days`;
};

const apiMessage = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

const statusClass = (status: string) =>
  status === "active" || status === "success" || status === "sent"
    ? "aloe"
    : status === "pending" || status === "scheduled"
      ? "primary"
      : "outline";

export function AdminDashboard() {
  return (
    <div className="grid gap-8">
      <section id="gallery" className="scroll-mt-24">
        <SectionHeading
          eyebrow="Website content"
          title="Gallery images"
          description="Add images to the public gallery or remove images that should no longer appear."
        />
        <GalleryPanel />
      </section>
      <section id="memberships" className="scroll-mt-24">
        <SectionHeading
          eyebrow="Member access"
          title="Members and memberships"
          description="See active memberships and members whose latest membership has expired without renewal. Filter the list by the membership plan they selected."
        />
        <MembershipsPanel />
      </section>
      <section id="plans" className="scroll-mt-24">
        <SectionHeading
          eyebrow="Plan catalogue"
          title="Membership plans"
          description="Create plans, update their details, and control which plans members can purchase."
        />
        <PlansPanel />
      </section>
      <section id="overview" className="scroll-mt-24">
        <SectionHeading
          eyebrow="Operations overview"
          title="Gym management overview"
          description="Review current gym activity and payment summary."
        />
        <OverviewPanel />
      </section>
      <section id="payments" className="scroll-mt-24">
        <SectionHeading
          eyebrow="Payment operations"
          title="Payment review"
          description="Review submitted UPI payments. Only approve a transaction after confirming it was received."
        />
        <PaymentsPanel />
      </section>
      <section id="settings" className="scroll-mt-24">
        <SectionHeading
          eyebrow="Checkout settings"
          title="Manual UPI"
          description="Configure the UPI ID and QR code used by the manual payment flow."
        />
        <UpiSettingsPanel />
      </section>
      <section id="notifications" className="scroll-mt-24">
        <SectionHeading
          eyebrow="Scheduled operations"
          title="Membership reminders"
          description="Review notification records and run the membership-expiry scan when needed."
        />
        <NotificationsPanel />
      </section>
      <p className="text-sm leading-6 text-text-secondary">
        User account creation, editing, and blocking are not available in the
        current backend API, so this workspace does not offer those actions.
      </p>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-aloe">
        {eyebrow}
      </p>
      <h2 className="mt-1 text-2xl font-extrabold text-charcoal">{title}</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">
        {description}
      </p>
    </div>
  );
}

function PanelState({
  loading,
  error,
  retry,
  children,
}: {
  loading: boolean;
  error: string | null;
  retry: () => void;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <Card className="grid min-h-40 place-items-center">
        <LoadingSpinner label="Loading admin data" />
      </Card>
    );
  }
  if (error) {
    return (
      <Card className="grid gap-4">
        <ErrorMessage message={error} />
        <Button className="w-fit" onClick={retry} variant="outline">
          <RefreshCw aria-hidden="true" className="size-4" />
          Try again
        </Button>
      </Card>
    );
  }
  return <>{children}</>;
}

function OverviewPanel() {
  const [stats, setStats] = useState<StatsResponse["stats"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<StatsResponse>("/dashboard/stats", { signal: controller.signal })
      .then(({ data }) => {
        setStats(data.stats);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(apiMessage(cause, "Dashboard data could not be loaded."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  return (
    <PanelState
      error={error}
      loading={loading}
      retry={() => {
        setError(null);
        setLoading(true);
        setReload((value) => value + 1);
      }}
    >
      {stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric icon={<UsersRound />} label="Registered accounts" value={stats.totalRegisteredUsers} />
          <Metric icon={<Dumbbell />} label="Active memberships" value={stats.totalActiveMembers} />
          <Metric icon={<Clock3 />} label="UPI awaiting review" value={stats.totalPendingManualQrPayments} />
          <Metric icon={<CircleDollarSign />} label="Verified revenue" value={money(stats.totalRevenue)} />
          <Metric icon={<CheckCircle2 />} label="Successful payments" value={stats.totalSuccessfulPayments} />
          <Metric icon={<Activity />} label="Expired memberships" value={stats.totalExpiredMemberships} />
          <Metric icon={<CreditCard />} label="Failed payments" value={stats.totalFailedPayments} />
        </div>
      ) : null}
    </PanelState>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <Card className="flex items-start gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-control bg-slate-blue/10 text-slate-blue">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-text-secondary">{label}</p>
        <p className="mt-1 break-words text-xl font-extrabold text-charcoal">{value}</p>
      </div>
    </Card>
  );
}

const emptyPlan = {
  name: "",
  description: "",
  durationInDays: "",
  price: "",
  benefits: "",
  isActive: true,
};

function PlansPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [form, setForm] = useState(emptyPlan);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<{ plans: Plan[] }>("/admin/membership-plans", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        setPlans(data.plans);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(apiMessage(cause, "Membership plans could not be loaded."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const submitPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const body = {
      name: form.name.trim(),
      description: form.description.trim(),
      durationInDays: Number(form.durationInDays),
      price: Number(form.price),
      benefits: form.benefits
        .split("\n")
        .map((benefit) => benefit.trim())
        .filter(Boolean),
      isActive: form.isActive,
    };
    try {
      if (editingId) {
        const { data } = await api.patch<{ plan: Plan }>(
          `/admin/membership-plans/${editingId}`,
          body,
        );
        setPlans((items) => items.map((item) => item._id === editingId ? data.plan : item));
        setNotice("Membership plan updated.");
      } else {
        const { data } = await api.post<{ plan: Plan }>(
          "/admin/membership-plans",
          body,
        );
        setPlans((items) => [data.plan, ...items]);
        setNotice("Membership plan created.");
      }
      setForm(emptyPlan);
      setEditingId(null);
    } catch (cause) {
      setError(apiMessage(cause, "Membership plan could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (plan: Plan) => {
    setEditingId(plan._id);
    setForm({
      name: plan.name,
      description: plan.description || "",
      durationInDays: String(plan.durationInDays),
      price: String(plan.price),
      benefits: plan.benefits.join("\n"),
      isActive: plan.isActive,
    });
    setNotice(null);
    setError(null);
  };

  return (
    <PanelState
      error={loading ? null : error}
      loading={loading}
      retry={() => {
        setLoading(true);
        setReload((value) => value + 1);
      }}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]">
        <Card>
          <h3 className="text-lg font-extrabold text-charcoal">
            {editingId ? "Edit membership plan" : "Create a plan"}
          </h3>
          <form className="mt-4 grid gap-3" onSubmit={(event) => void submitPlan(event)}>
            <Input
              label="Plan name"
              maxLength={100}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
              value={form.name}
            />
            <Textarea
              label="Description"
              maxLength={2000}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              value={form.description}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Duration (days)"
                min={1}
                onChange={(event) => setForm({ ...form, durationInDays: event.target.value })}
                required
                type="number"
                value={form.durationInDays}
              />
              <Input
                label="Price (INR)"
                min={0}
                onChange={(event) => setForm({ ...form, price: event.target.value })}
                required
                step="0.01"
                type="number"
                value={form.price}
              />
            </div>
            <Textarea
              hint="Enter one benefit per line."
              label="Benefits"
              onChange={(event) => setForm({ ...form, benefits: event.target.value })}
              value={form.benefits}
            />
            <label className="flex items-center gap-2 text-sm font-medium text-charcoal">
              <input
                checked={form.isActive}
                onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                type="checkbox"
              />
              Available for purchase
            </label>
            {error ? <ErrorMessage message={error} /> : null}
            {notice ? <p className="text-sm font-semibold text-aloe" role="status">{notice}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button loading={saving} type="submit">
                {editingId ? "Save plan" : "Create plan"}
              </Button>
              {editingId ? (
                <Button
                  onClick={() => {
                    setEditingId(null);
                    setForm(emptyPlan);
                  }}
                  type="button"
                  variant="outline"
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          </form>
        </Card>
        <div className="grid content-start gap-3">
          {plans.length ? plans.map((plan) => (
            <Card className="flex flex-wrap items-center justify-between gap-4" key={plan._id}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-charcoal">{plan.name}</h3>
                  <Badge variant={plan.isActive ? "aloe" : "outline"}>
                    {plan.isActive ? "Available" : "Hidden"}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-text-secondary">
                  {plan.durationInDays} days · {money(plan.price)}
                </p>
              </div>
              <Button onClick={() => startEditing(plan)} size="sm" variant="outline">
                Edit
              </Button>
            </Card>
          )) : (
            <Card><p className="text-sm text-text-secondary">No membership plans found.</p></Card>
          )}
        </div>
      </div>
    </PanelState>
  );
}

function MembershipsPanel() {
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [summary, setSummary] = useState<MembershipSummary | null>(null);
  const [userId, setUserId] = useState("");
  const [planId, setPlanId] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const queryParams = new URLSearchParams();
    if (statusFilter) queryParams.set("status", statusFilter);
    if (statusFilter === "expired") queryParams.set("notRenewed", "true");
    if (planFilter) queryParams.set("membershipPlanId", planFilter);
    const query = queryParams.size ? `?${queryParams.toString()}` : "";
    const summaryQuery = planFilter
      ? `?membershipPlanId=${encodeURIComponent(planFilter)}`
      : "";
    void Promise.all([
      api.get<{ memberships: Membership[] }>(`/admin/memberships${query}`, { signal: controller.signal }),
      api.get<{ summary: MembershipSummary }>(`/admin/memberships/summary${summaryQuery}`, { signal: controller.signal }),
      api.get<{ plans: Plan[] }>("/admin/membership-plans", { signal: controller.signal }),
    ])
      .then(([membershipResponse, summaryResponse, planResponse]) => {
        setMemberships(membershipResponse.data.memberships);
        setSummary(summaryResponse.data.summary);
        setPlans(planResponse.data.plans);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(apiMessage(cause, "Membership records could not be loaded."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload, statusFilter, planFilter]);

  const createMembership = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusyId("create");
    try {
      await api.post("/admin/memberships", {
        userId: userId.trim(),
        membershipPlanId: planId,
      });
      setNotice("Manual membership created.");
      setUserId("");
      setPlanId("");
      setReload((value) => value + 1);
    } catch (cause) {
      setError(apiMessage(cause, "Manual membership could not be created."));
    } finally {
      setBusyId(null);
    }
  };

  const mutateMembership = async (
    membership: Membership,
    action: "extend" | "cancel",
  ) => {
    let body: { reason?: string } | undefined;
    if (action === "cancel") {
      const reason = window.prompt("Enter the cancellation reason (optional):");
      if (reason === null) return;
      body = reason.trim() ? { reason: reason.trim() } : {};
    }
    setBusyId(membership.id);
    setError(null);
    setNotice(null);
    try {
      await api.post(`/admin/memberships/${membership.id}/${action}`, body);
      setNotice(action === "extend" ? "Membership extended." : "Membership cancelled.");
      setReload((value) => value + 1);
    } catch (cause) {
      setError(apiMessage(cause, "Membership action could not be completed."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="grid gap-5">
      <Card>
        <h3 className="text-lg font-extrabold text-charcoal">Assign a membership manually</h3>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          Use the member’s account ID. The backend verifies the account and plan before creating the record.
        </p>
        <form className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(event) => void createMembership(event)}>
          <Input
            label="Member account ID"
            onChange={(event) => setUserId(event.target.value)}
            placeholder="MongoDB user ID"
            required
            value={userId}
          />
          <Select
            label="Plan"
            onChange={(event) => setPlanId(event.target.value)}
            required
            value={planId}
          >
            <option value="">Choose a plan</option>
            {plans.map((plan) => <option key={plan._id} value={plan._id}>{plan.name}</option>)}
          </Select>
          <div className="self-end">
            <Button loading={busyId === "create"} type="submit">Assign</Button>
          </div>
        </form>
      </Card>
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-lg font-extrabold text-charcoal">Membership records</h3>
          <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-2">
            <Select
              label="Filter membership plan"
              onChange={(event) => {
                setLoading(true);
                setPlanFilter(event.target.value);
              }}
              value={planFilter}
            >
              <option value="">All membership types</option>
              {plans.map((plan) => (
                <option key={plan._id} value={plan._id}>
                  {plan.name} · {planTermLabel(plan.durationInDays)}
                </option>
              ))}
            </Select>
            <Select
              label="Filter status"
              onChange={(event) => {
                setLoading(true);
                setStatusFilter(event.target.value);
              }}
              value={statusFilter}
            >
              <option value="">All statuses</option>
              {["pending", "scheduled", "active", "expired", "cancelled"].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </Select>
          </div>
        </div>
        {summary ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Metric
              icon={<Activity aria-hidden="true" className="size-5" />}
              label="Active memberships"
              value={summary.active}
            />
            <Metric
              icon={<Clock3 aria-hidden="true" className="size-5" />}
              label="Expired, not renewed"
              value={summary.expiredNotRenewed}
            />
          </div>
        ) : null}
        {error ? <div className="mt-4"><ErrorMessage message={error} /></div> : null}
        {notice ? <p className="mt-3 text-sm font-semibold text-aloe" role="status">{notice}</p> : null}
        {loading ? (
          <div className="grid min-h-32 place-items-center"><LoadingSpinner label="Loading memberships" /></div>
        ) : memberships.length ? (
          <div className="mt-4 grid gap-3">
            {memberships.map((membership) => {
              const member = typeof membership.userId === "object" ? membership.userId : null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-control border border-border-brand p-4" key={membership.id}>
                  <div className="min-w-0">
                    <p className="font-bold text-charcoal">{member?.fullName || "Member record"}</p>
                    <p className="break-all text-xs text-text-secondary">
                      {member?.email || String(membership.userId)}
                      {member?.phone ? ` · ${member.phone}` : ""} · {planName(membership.membershipPlanId)}
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      {date(membership.startDate)} – {date(membership.endDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={statusClass(membership.status)}>{membership.status}</Badge>
                    {["active", "expired"].includes(membership.status) ? (
                      <Button
                        disabled={busyId === membership.id}
                        onClick={() => void mutateMembership(membership, "extend")}
                        size="sm"
                        variant="outline"
                      >
                        Extend
                      </Button>
                    ) : null}
                    {["active", "pending", "scheduled"].includes(membership.status) ? (
                      <Button
                        disabled={busyId === membership.id}
                        onClick={() => void mutateMembership(membership, "cancel")}
                        size="sm"
                        variant="outline"
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : <p className="mt-4 text-sm text-text-secondary">No membership records match this filter.</p>}
      </Card>
    </div>
  );
}

function PaymentsPanel() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const statuses = statusFilter
      ? [statusFilter]
      : ["pending", "success", "failed", "cancelled", "rejected"];
    void Promise.all(
      statuses.map((status) =>
        api.get<{ payments: Payment[] }>(
          `/admin/payments?status=${encodeURIComponent(status)}`,
          { signal: controller.signal },
        ),
      ),
    )
      .then((responses) => {
        setPayments(responses.flatMap(({ data }) => data.payments));
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(apiMessage(cause, "Payments could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload, statusFilter]);

  const review = async (payment: Payment, action: "approve" | "reject") => {
    let body: { confirmedReceived: true } | { reason: string };
    if (action === "approve") {
      if (!window.confirm("Confirm that you checked and received this UPI transaction?")) return;
      body = { confirmedReceived: true };
    } else {
      const reason = window.prompt("Enter a reason for rejecting this payment:");
      if (reason === null) return;
      if (reason.trim().length < 3) {
        setError("Enter a rejection reason with at least 3 characters.");
        return;
      }
      body = { reason: reason.trim() };
    }
    setBusyId(payment.id);
    setError(null);
    setNotice(null);
    try {
      await api.patch(`/admin/payments/${payment.id}/${action}`, body);
      setNotice(action === "approve" ? "Payment approved and membership activation recorded." : "Payment rejected.");
      setReload((value) => value + 1);
    } catch (cause) {
      setError(apiMessage(cause, "Payment review could not be completed."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-lg font-extrabold text-charcoal">Payment records</h3>
        <Select
          label="Filter status"
          onChange={(event) => {
            setLoading(true);
            setStatusFilter(event.target.value);
          }}
          value={statusFilter}
        >
          <option value="pending">Pending</option>
          <option value="">All statuses</option>
          {["success", "failed", "cancelled", "rejected"].map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </Select>
      </div>
      {error ? <div className="mt-4"><ErrorMessage message={error} /></div> : null}
      {notice ? <p className="mt-3 text-sm font-semibold text-aloe" role="status">{notice}</p> : null}
      {loading ? (
        <div className="grid min-h-32 place-items-center"><LoadingSpinner label="Loading payments" /></div>
      ) : payments.length ? (
        <div className="mt-4 grid gap-3">
          {payments.map((payment) => (
            <div className="grid gap-4 rounded-control border border-border-brand p-4 lg:grid-cols-[minmax(0,1fr)_auto]" key={payment.id}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-charcoal">{payment.user?.fullName || "Member"}</p>
                  <Badge variant={statusClass(payment.status)}>{payment.status}</Badge>
                  <span className="text-xs text-text-secondary">{payment.paymentMethod}</span>
                </div>
                <p className="mt-1 break-all text-xs text-text-secondary">
                  {payment.user?.email || "No email"} · {planName(payment.membershipPlanId)}
                </p>
                <p className="mt-1 text-sm font-semibold text-charcoal">
                  {money(payment.amount, payment.currency)} · {date(payment.paymentDate || payment.createdAt)}
                </p>
                {payment.transactionId ? (
                  <p className="mt-1 break-all text-xs text-text-secondary">
                    UTR: {payment.transactionId} {payment.upiApp ? `· ${payment.upiApp}` : ""}
                  </p>
                ) : null}
                {payment.rejectionReason ? (
                  <p className="mt-1 text-xs text-text-secondary">Reason: {payment.rejectionReason}</p>
                ) : null}
                {payment.screenshot ? (
                  <a
                    className="mt-2 inline-block text-sm font-semibold text-slate-blue underline"
                    href={payment.screenshot}
                    rel="noreferrer"
                    target="_blank"
                  >
                    View submitted screenshot
                  </a>
                ) : null}
              </div>
              {payment.status === "pending" && payment.paymentMethod === "upi_qr" ? (
                <div className="flex flex-wrap items-start gap-2">
                  <Button
                    disabled={busyId === payment.id}
                    onClick={() => void review(payment, "approve")}
                    size="sm"
                  >
                    Approve
                  </Button>
                  <Button
                    disabled={busyId === payment.id}
                    onClick={() => void review(payment, "reject")}
                    size="sm"
                    variant="outline"
                  >
                    Reject
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : <p className="mt-4 text-sm text-text-secondary">No payment records match this filter.</p>}
    </Card>
  );
}

type UpiConfig = {
  enabled: boolean;
  upiId: string;
  qrImage: string | null;
  instructions: string;
};

function UpiSettingsPanel() {
  const [config, setConfig] = useState<UpiConfig | null>(null);
  const [upiId, setUpiId] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [qrImage, setQrImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<{ config: UpiConfig }>("/admin/payments/upi-config", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        setConfig(data.config);
        setUpiId(data.config.upiId || "");
        setEnabled(data.config.enabled);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(apiMessage(cause, "UPI settings could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const body = new FormData();
    body.set("upiId", upiId.trim());
    body.set("manualQrEnabled", String(enabled));
    if (qrImage) body.set("qrImage", qrImage);
    try {
      const { data } = await api.put<{ config: UpiConfig }>(
        "/admin/payments/upi-config",
        body,
      );
      setConfig(data.config);
      setEnabled(data.config.enabled);
      setQrImage(null);
      setNotice("Manual UPI settings saved.");
    } catch (cause) {
      setError(apiMessage(cause, "UPI settings could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PanelState
      error={loading ? null : error}
      loading={loading}
      retry={() => {
        setLoading(true);
        setReload((value) => value + 1);
      }}
    >
      <Card>
        <form className="grid max-w-2xl gap-4" onSubmit={(event) => void save(event)}>
          <p className="text-sm leading-6 text-text-secondary">
            Current checkout status: <strong>{config?.enabled ? "Enabled" : "Disabled"}</strong>.
            {config?.qrImage ? " A QR code is configured." : " No QR code is available in the current settings response."}
          </p>
          <Input
            autoComplete="off"
            label="UPI ID"
            onChange={(event) => setUpiId(event.target.value)}
            placeholder="name@bank"
            value={upiId}
          />
          <Input
            accept="image/jpeg,image/png,image/webp"
            label="QR image"
            onChange={(event) => setQrImage(event.target.files?.[0] ?? null)}
            type="file"
          />
          <label className="flex items-center gap-2 text-sm font-medium text-charcoal">
            <input
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              type="checkbox"
            />
            Enable manual UPI checkout
          </label>
          <p className="text-xs leading-5 text-text-secondary">
            Enabling requires a valid UPI ID and QR image. Uploading a replacement is required if the existing image is not returned by the API.
          </p>
          {error ? <ErrorMessage message={error} /> : null}
          {notice ? <p className="text-sm font-semibold text-aloe" role="status">{notice}</p> : null}
          <Button className="w-fit" loading={saving} type="submit">Save settings</Button>
        </form>
      </Card>
    </PanelState>
  );
}

function NotificationsPanel() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<{ notifications: Notification[] }>("/admin/notifications?page=1&limit=20", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        setNotifications(data.notifications);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(apiMessage(cause, "Notifications could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const runExpiryScan = async () => {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post<{ message: string }>("/admin/notifications/membership-expiry/run");
      setNotice(data.message);
      setReload((value) => value + 1);
    } catch (cause) {
      setError(apiMessage(cause, "Membership reminder scan could not be run."));
    } finally {
      setRunning(false);
    }
  };

  return (
    <PanelState
      error={loading ? null : error}
      loading={loading}
      retry={() => {
        setLoading(true);
        setReload((value) => value + 1);
      }}
    >
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-extrabold text-charcoal">Recent notifications</h3>
          <Button loading={running} onClick={() => void runExpiryScan()}>
            Run expiry scan
          </Button>
        </div>
        {error ? <div className="mt-4"><ErrorMessage message={error} /></div> : null}
        {notice ? <p className="mt-3 text-sm font-semibold text-aloe" role="status">{notice}</p> : null}
        <div className="mt-4 grid gap-3">
          {notifications.length ? notifications.map((item) => (
            <div className="rounded-control border border-border-brand p-4" key={item._id}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-charcoal">{item.title}</p>
                <Badge variant={statusClass(item.status)}>{item.status}</Badge>
                <span className="text-xs text-text-secondary">{item.channel}</span>
              </div>
              <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
              <p className="mt-1 text-xs text-text-secondary">
                {item.userId?.fullName || "Member"} · {date(item.createdAt)}
              </p>
            </div>
          )) : <p className="text-sm text-text-secondary">No notifications found.</p>}
        </div>
      </Card>
    </PanelState>
  );
}

function GalleryPanel() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<{ gallery: GalleryImage[] }>("/gallery/admin", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        setImages(data.gallery);
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(apiMessage(cause, "Gallery images could not be loaded."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const uploadImage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    setUploading(true);
    setActionError(null);
    setNotice(null);
    try {
      await api.post("/gallery/admin", body);
      form.reset();
      setNotice("Gallery image added and published.");
      setLoading(true);
      setReload((value) => value + 1);
    } catch (cause) {
      setActionError(apiMessage(cause, "Gallery image could not be uploaded."));
    } finally {
      setUploading(false);
    }
  };

  const deleteImage = async (image: GalleryImage) => {
    if (!window.confirm("Delete this image from the public gallery?")) return;
    setDeletingId(image._id);
    setActionError(null);
    setNotice(null);
    try {
      await api.delete(`/gallery/admin/${encodeURIComponent(image._id)}`);
      setImages((current) => current.filter((item) => item._id !== image._id));
      setNotice("Gallery image deleted.");
    } catch (cause) {
      setActionError(apiMessage(cause, "Gallery image could not be deleted."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid gap-5">
      <Card>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void uploadImage(event)}>
          <label className="grid gap-1.5 text-sm font-semibold text-charcoal sm:col-span-2">
            Image
            <input
              accept="image/jpeg,image/png,image/webp"
              className="min-h-11 w-full rounded-control border border-border-brand bg-fog px-3 py-2 text-sm text-charcoal file:mr-3 file:rounded-control file:border-0 file:bg-slate-blue file:px-3 file:py-2 file:font-semibold file:text-fog"
              name="image"
              required
              type="file"
            />
            <span className="text-xs font-normal text-text-secondary">
              JPEG, PNG or WebP; maximum 5 MB.
            </span>
          </label>
          <Input
            label="Image title (optional)"
            maxLength={200}
            name="title"
            placeholder="Describe this photo"
          />
          <Input
            label="Category (optional)"
            maxLength={100}
            name="category"
            placeholder="General"
          />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button loading={uploading} type="submit">
              <Upload aria-hidden="true" className="size-4" />
              Upload image
            </Button>
          </div>
        </form>
        {actionError ? <div className="mt-4"><ErrorMessage message={actionError} /></div> : null}
        {notice ? <p className="mt-3 text-sm font-semibold text-aloe" role="status">{notice}</p> : null}
      </Card>

      <PanelState
        error={loading ? null : loadError}
        loading={loading}
        retry={() => {
          setLoadError(null);
          setLoading(true);
          setReload((value) => value + 1);
        }}
      >
        {images.length === 0 ? (
          <Card className="grid justify-items-center gap-2 py-10 text-center">
            <Images aria-hidden="true" className="size-8 text-aloe" />
            <p className="font-bold text-charcoal">No gallery images yet</p>
            <p className="text-sm text-text-secondary">
              Upload an image above to publish it on the website.
            </p>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {images.map((image) => (
              <Card className="min-w-0 p-3" key={image._id}>
                <div className="relative aspect-[4/3] overflow-hidden rounded-control bg-charcoal">
                  <Image
                    alt={image.title || "AlphaFit Gym gallery photo"}
                    className="object-cover"
                    fill
                    sizes="(min-width: 80rem) 30vw, (min-width: 40rem) 45vw, 100vw"
                    src={image.imageUrl}
                  />
                </div>
                <div className="mt-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-bold text-charcoal">
                      {image.title || "Untitled image"}
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      {image.category || "general"}
                    </p>
                  </div>
                  <Button
                    aria-label={`Delete ${image.title || "gallery image"}`}
                    loading={deletingId === image._id}
                    onClick={() => void deleteImage(image)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </PanelState>
    </div>
  );
}
