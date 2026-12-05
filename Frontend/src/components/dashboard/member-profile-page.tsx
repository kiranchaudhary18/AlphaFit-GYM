"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { KeyRound, Pencil, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ApiError, api } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorMessage } from "@/components/ui/error-message";
import { Input } from "@/components/ui/input";
import {
  changePasswordSchema,
  profileUpdateSchema,
  type ChangePasswordValues,
  type ProfileUpdateValues,
} from "@/lib/profile-schemas";

type UserResponse = {
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    role: "user" | "admin";
    profileImage: string;
    isEmailVerified: boolean;
  };
};

function getFieldErrors(error: unknown) {
  const fieldErrors: Record<string, string> = {};
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) {
    return fieldErrors;
  }
  for (const detail of error.details) {
    if (
      detail &&
      typeof detail === "object" &&
      "field" in detail &&
      "message" in detail &&
      typeof detail.field === "string" &&
      typeof detail.message === "string"
    ) {
      fieldErrors[detail.field] = detail.message;
    }
  }
  return fieldErrors;
}

function getApiMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) {
    return "Unable to connect to AlphaFit. Please try again.";
  }
  if (error.statusCode === 401) return "Your session expired. Please sign in again.";
  if (error.statusCode === 403) return "This change is not permitted for your account.";
  if (
    error.statusCode === 400 &&
    error.message.toLowerCase().includes("current password")
  ) {
    return "Current password is incorrect.";
  }
  if (error.statusCode === 409) {
    const message = error.message.toLowerCase();
    if (message.includes("email")) return "That email address is already in use.";
    if (message.includes("mobile") || message.includes("phone")) {
      return "That mobile number is already in use.";
    }
  }
  return error.statusCode && error.statusCode >= 500
    ? "AlphaFit couldn't complete your request right now. Please try again later."
    : fallback;
}

function getInitials(name?: string) {
  return (
    name
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "AF"
  );
}

export function MemberProfilePage() {
  const { user, refreshUser } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const profileForm = useForm<ProfileUpdateValues>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      fullName: user?.fullName ?? "",
      phone: user?.phone ?? "",
    },
    mode: "onBlur",
  });
  const passwordForm = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
    mode: "onBlur",
  });

  const beginEditing = () => {
    profileForm.reset({
      fullName: user?.fullName ?? "",
      phone: user?.phone ?? "",
    });
    setProfileError(null);
    setProfileSuccess(null);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    profileForm.reset({
      fullName: user?.fullName ?? "",
      phone: user?.phone ?? "",
    });
    setProfileError(null);
    setIsEditing(false);
  };

  const saveProfile = profileForm.handleSubmit(async (values) => {
    setProfileError(null);
    setProfileSuccess(null);
    try {
      const { data } = await api.patch<UserResponse>("/auth/me", {
        fullName: values.fullName,
        phone: values.phone,
      });
      await refreshUser();
      profileForm.reset({
        fullName: data.user.fullName,
        phone: data.user.phone,
      });
      setIsEditing(false);
      setProfileSuccess("Your profile changes have been saved.");
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      if (fieldErrors.fullName) {
        profileForm.setError("fullName", { message: fieldErrors.fullName });
      }
      if (fieldErrors.phone) {
        profileForm.setError("phone", { message: fieldErrors.phone });
      }
      setProfileError(
        getApiMessage(error, "Unable to save profile changes. Please try again."),
      );
      if (error instanceof ApiError && error.statusCode === 401) {
        void refreshUser().catch(() => setProfileError("Your session could not be checked."));
      }
    }
  });

  const changePassword = passwordForm.handleSubmit(async (values) => {
    setPasswordError(null);
    setPasswordSuccess(null);
    try {
      await api.post("/auth/change-password", {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      });
      await refreshUser();
      passwordForm.reset();
      setPasswordSuccess("Your password has been changed successfully.");
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      for (const field of ["currentPassword", "newPassword", "confirmPassword"] as const) {
        if (fieldErrors[field]) {
          passwordForm.setError(field, { message: fieldErrors[field] });
        }
      }
      setPasswordError(
        getApiMessage(error, "Unable to change your password. Please try again."),
      );
      if (error instanceof ApiError && error.statusCode === 401) {
        void refreshUser().catch(() => setPasswordError("Your session could not be checked."));
      }
    }
  });

  return (
    <div className="grid gap-6">
      <section className="rounded-card bg-charcoal p-6 text-fog shadow-card sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-fog/65">
          Account settings
        </p>
        <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">My profile</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-fog/75">
          View and manage the contact details associated with your AlphaFit account.
        </p>
      </section>

      <Card className="grid gap-6 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-full bg-slate-blue text-lg font-bold text-fog">
              {getInitials(user?.fullName)}
            </span>
            <div>
              <h3 className="text-lg font-extrabold text-charcoal">
                {user?.fullName?.trim() || "AlphaFit member"}
              </h3>
              <p className="text-sm text-text-secondary">Member account</p>
            </div>
          </div>
          {!isEditing ? (
            <Button onClick={beginEditing} variant="outline">
              <Pencil aria-hidden="true" className="size-4" />
              Edit profile
            </Button>
          ) : null}
        </div>

        {profileSuccess ? (
          <p
            className="rounded-control border border-aloe/30 bg-aloe/10 px-4 py-3 text-sm font-semibold text-charcoal"
            role="status"
          >
            {profileSuccess}
          </p>
        ) : null}
        <ErrorMessage message={profileError} />

        {isEditing ? (
          <form className="grid gap-5 border-t border-border-brand pt-5" noValidate onSubmit={saveProfile}>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input
                autoComplete="name"
                error={profileForm.formState.errors.fullName?.message}
                id="profile-full-name"
                label="Full name"
                maxLength={100}
                required
                {...profileForm.register("fullName")}
              />
              <Input
                autoComplete="tel"
                error={profileForm.formState.errors.phone?.message}
                id="profile-phone"
                label="Mobile number"
                maxLength={20}
                required
                type="tel"
                {...profileForm.register("phone")}
              />
              <Input
                autoComplete="email"
                disabled
                id="profile-email-readonly"
                label="Email address"
                value={user?.email ?? ""}
              />
              <p className="self-end text-xs leading-5 text-text-secondary">
                Email editing is unavailable here because changing it clears its
                verification status, and no verification flow is provided by the
                backend.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={profileForm.formState.isSubmitting}
                loading={profileForm.formState.isSubmitting}
                loadingLabel="Saving changes"
                type="submit"
              >
                Save changes
              </Button>
              <Button
                disabled={profileForm.formState.isSubmitting}
                onClick={cancelEditing}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid gap-5 border-t border-border-brand pt-5 sm:grid-cols-2">
            <ProfileDetail
              icon={<UserRound aria-hidden="true" className="size-4" />}
              label="Full name"
              value={user?.fullName?.trim() || "Not provided"}
            />
            <ProfileDetail
              icon={<ShieldCheck aria-hidden="true" className="size-4" />}
              label="Email address"
              value={user?.email || "Not provided"}
              note={
                user?.isEmailVerified
                  ? "Email verified"
                  : "Email not verified"
              }
            />
            <ProfileDetail
              icon={<UserRound aria-hidden="true" className="size-4" />}
              label="Mobile number"
              value={user?.phone || "Not provided"}
            />
            <ProfileDetail
              icon={<ShieldCheck aria-hidden="true" className="size-4" />}
              label="Account role"
              value={user?.role === "admin" ? "Administrator" : "Member"}
            />
          </dl>
        )}
      </Card>

      <Card className="grid gap-5 p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-control bg-slate-blue/10 text-slate-blue">
            <KeyRound aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h3 className="text-lg font-extrabold text-charcoal">Change password</h3>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Your password is sent securely to AlphaFit and is never saved in this browser.
            </p>
          </div>
        </div>
        {passwordSuccess ? (
          <p
            className="rounded-control border border-aloe/30 bg-aloe/10 px-4 py-3 text-sm font-semibold text-charcoal"
            role="status"
          >
            {passwordSuccess}
          </p>
        ) : null}
        <ErrorMessage message={passwordError} />
        <form className="grid gap-5" noValidate onSubmit={changePassword}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input
              autoComplete="current-password"
              error={passwordForm.formState.errors.currentPassword?.message}
              id="current-password"
              label="Current password"
              required
              type="password"
              {...passwordForm.register("currentPassword")}
            />
            <span className="hidden sm:block" />
            <Input
              autoComplete="new-password"
              error={passwordForm.formState.errors.newPassword?.message}
              id="new-password"
              label="New password"
              required
              type="password"
              {...passwordForm.register("newPassword")}
            />
            <Input
              autoComplete="new-password"
              error={passwordForm.formState.errors.confirmPassword?.message}
              id="confirm-new-password"
              label="Confirm new password"
              required
              type="password"
              {...passwordForm.register("confirmPassword")}
            />
          </div>
          <Button
            className="w-full sm:w-fit"
            disabled={passwordForm.formState.isSubmitting}
            loading={passwordForm.formState.isSubmitting}
            loadingLabel="Changing password"
            type="submit"
          >
            Change password
          </Button>
        </form>
      </Card>

      <p className="text-xs leading-5 text-text-secondary">
        Account creation date is not included in the authenticated profile response.
      </p>
    </div>
  );
}

function ProfileDetail({
  icon,
  label,
  note,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  note?: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
        <span className="text-aloe">{icon}</span>
        {label}
      </dt>
      <dd className="mt-1 break-words font-bold text-charcoal">{value}</dd>
      {note ? <p className="mt-1 text-xs text-text-secondary">{note}</p> : null}
    </div>
  );
}
