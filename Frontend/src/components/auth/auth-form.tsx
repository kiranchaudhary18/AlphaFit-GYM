"use client";

import { useState, type FormEvent, type SetStateAction } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, UserRound } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/auth-context";
import {
  loginSchema,
  registerSchema,
  type LoginFormValues,
  type RegisterFormValues,
} from "@/lib/auth-schemas";
import { ApiError } from "@/services/api";
import {
  getAuthSwitchHref,
  getSafeAuthRedirect,
} from "@/utils/auth-redirect";

type AuthFormProps = {
  mode: "login" | "register";
  accountType?: "user" | "admin";
  memberLoginHref?: string;
};

export function AuthForm({
  mode,
  accountType = "user",
  memberLoginHref = "/login",
}: AuthFormProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { login, register } = useAuth();
  const safeRedirectTo = getSafeAuthRedirect({
    redirect: searchParams.get("redirect") ?? undefined,
    planId: searchParams.get("planId") ?? undefined,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [showForgotMessage, setShowForgotMessage] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isLogin = mode === "login";

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "", rememberMe: false },
    mode: "onBlur",
  });
  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
    mode: "onBlur",
  });

  const onLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setFormMessage(null);
    loginForm.clearErrors();
    const formData = new FormData(event.currentTarget);
    const result = loginSchema.safeParse({
      identifier: formData.get("identifier"),
      password: formData.get("password"),
      rememberMe: formData.get("rememberMe") === "on",
    });

    if (!result.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (field === "identifier" || field === "password") {
          nextErrors[field] = issue.message;
        }
      }
      setValidationErrors(nextErrors);
      return;
    }

    setValidationErrors({});
    setIsSubmitting(true);
    try {
      const authenticatedUser = await login({
        identifier: result.data.identifier,
        password: result.data.password,
        role: accountType,
      });
      router.replace(
        getPostAuthDestination(safeRedirectTo, authenticatedUser.role),
      );
    } catch (error) {
      setFormMessage(getAuthFailure(error, setValidationErrors));
    } finally {
      setIsSubmitting(false);
    }
  };
  const onRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setFormMessage(null);
    registerForm.clearErrors();
    const formData = new FormData(event.currentTarget);
    const result = registerSchema.safeParse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      password: formData.get("password"),
      confirmPassword: formData.get("confirmPassword"),
      acceptTerms: formData.get("acceptTerms") === "on",
    });

    if (!result.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (
          field === "fullName" ||
          field === "email" ||
          field === "phone" ||
          field === "password" ||
          field === "confirmPassword" ||
          field === "acceptTerms"
        ) {
          nextErrors[field] = issue.message;
        }
      }
      setValidationErrors(nextErrors);
      return;
    }

    setValidationErrors({});
    setIsSubmitting(true);
    try {
      const authenticatedUser = await register({
        fullName: result.data.fullName,
        email: result.data.email,
        phone: result.data.phone,
        password: result.data.password,
      });
      router.replace(
        getPostAuthDestination(safeRedirectTo, authenticatedUser.role),
      );
    } catch (error) {
      setFormMessage(getAuthFailure(error, setValidationErrors));
    } finally {
      setIsSubmitting(false);
    }
  };

  const clearValidationError = (field: string) => {
    setValidationErrors((current) => {
      const fieldsToClear =
        field === "password" || field === "confirmPassword"
          ? ["password", "confirmPassword"]
          : [field];
      if (!fieldsToClear.some((name) => current[name])) return current;
      const next = { ...current };
      fieldsToClear.forEach((name) => delete next[name]);
      return next;
    });
    setFormMessage(null);
  };

  const switchHref = getAuthSwitchHref(
    isLogin ? "/register" : "/login",
    safeRedirectTo,
  );
  const title = isLogin ? "Welcome back" : "Create your account";
  const intro = isLogin
    ? accountType === "admin"
      ? "Sign in to manage AlphaFit Gym."
      : "Sign in to continue your AlphaFit journey."
    : "A few details are all you need to get started.";

  return (
    <>
      <div className="mb-7">
        <div className="mb-3 flex items-center gap-2 text-slate-blue">
          {isLogin ? (
            <LockKeyhole aria-hidden="true" className="size-5" />
          ) : (
            <UserRound aria-hidden="true" className="size-5" />
          )}
          <p className="text-xs font-bold uppercase tracking-[0.16em]">
            {accountType === "admin" && isLogin
              ? "AlphaFit administration"
              : "AlphaFit account"}
          </p>
        </div>
        <h2 className="text-heading-xl text-charcoal">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-text-secondary">{intro}</p>
      </div>

      <div className="mb-6 rounded-control border border-border-brand bg-surface-raised px-4 py-3 text-sm leading-6 text-charcoal" role="status">
        {isLogin
          ? "Sign in securely to continue. Your password is never stored in this browser."
          : "Your account will be created through AlphaFit's secure registration service."}
      </div>

      {isLogin ? (
        <form className="grid gap-5" noValidate onSubmit={onLoginSubmit}>
          <Input
            autoComplete="username"
            error={validationErrors.identifier ?? loginForm.formState.errors.identifier?.message}
            id="login-identifier"
            label="Email address or mobile number"
            placeholder="you@example.com or +91 98765 43210"
            required
            type="text"
            {...loginForm.register("identifier", {
              onChange: () => clearValidationError("identifier"),
            })}
          />
          <div className="grid gap-2">
            <div className="relative">
              <Input
                autoComplete="current-password"
                className="pr-12"
                error={validationErrors.password ?? loginForm.formState.errors.password?.message}
                id="login-password"
                label="Password"
                placeholder="Enter your password"
                required
                type={showPassword ? "text" : "password"}
                {...loginForm.register("password", {
                  onChange: () => clearValidationError("password"),
                })}
              />
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-2 top-8 grid size-9 place-items-center rounded-control text-slate-blue hover:bg-slate-blue/10 focus-visible:outline-2 focus-visible:outline-slate-blue"
                onClick={() => setShowPassword((visible) => !visible)}
                suppressHydrationWarning
                type="button"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" className="size-5" />
                ) : (
                  <Eye aria-hidden="true" className="size-5" />
                )}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex min-h-10 items-center gap-2 text-sm text-charcoal">
                <input
                  className="size-4 accent-slate-blue"
                  disabled
                  suppressHydrationWarning
                  type="checkbox"
                  {...loginForm.register("rememberMe")}
                />
                Remember me (server-managed session)
              </label>
              <button
                className="min-h-10 text-sm font-bold text-slate-blue underline-offset-4 hover:underline"
                onClick={() => setShowForgotMessage((visible) => !visible)}
                suppressHydrationWarning
                type="button"
              >
                Forgot password?
              </button>
            </div>
            {showForgotMessage ? (
              <p className="rounded-control border border-border-brand bg-surface-raised px-3 py-2 text-sm text-charcoal" role="status">
                Password reset can be requested once the reset flow is connected.
                No reset email has been requested.
              </p>
            ) : null}
            <p className="text-xs leading-5 text-text-secondary">
              Session expiry is controlled by the server; persistent sign-in is not
              currently supported.
            </p>
          </div>
          <FormNotice message={formMessage} />
          <Button
            className="mt-1 min-h-12 w-full"
            disabled={isSubmitting}
            loading={isSubmitting}
            loadingLabel="Signing in"
            size="lg"
            type="submit"
          >
            Sign in
          </Button>
          {accountType === "admin" ? (
            <p className="text-center text-sm text-text-secondary">
              Not gym staff?{" "}
              <Link
                className="font-bold text-slate-blue underline-offset-4 hover:underline"
                href={memberLoginHref}
              >
                Member sign in
              </Link>
            </p>
          ) : isLogin ? (
            <>
              <p className="text-center text-sm text-text-secondary">
                New to AlphaFit?{" "}
                <Link
                  className="font-bold text-slate-blue underline-offset-4 hover:underline"
                  href={switchHref}
                >
                  Create an account
                </Link>
              </p>
              <p className="text-center text-xs text-text-secondary">
                Gym staff?{" "}
                <Link
                  className="font-semibold text-slate-blue underline-offset-4 hover:underline"
                  href={`${process.env.NEXT_PUBLIC_ADMIN_URL?.replace(/\/+$/, "") || "http://localhost:3001"}/admin/login`}
                >
                  Admin sign in
                </Link>
              </p>
            </>
          ) : (
            <p className="text-center text-sm text-text-secondary">
              Already have an account?{" "}
              <Link
                className="font-bold text-slate-blue underline-offset-4 hover:underline"
                href={switchHref}
              >
                Sign in
              </Link>
            </p>
          )}
        </form>
      ) : (
        <form className="grid gap-4" noValidate onSubmit={onRegisterSubmit}>
          <Input
            autoComplete="name"
            error={validationErrors.fullName ?? registerForm.formState.errors.fullName?.message}
            id="register-name"
            label="Full name"
            maxLength={100}
            placeholder="Your full name"
            required
            {...registerForm.register("fullName", {
              onChange: () => clearValidationError("fullName"),
            })}
          />
          <Input
            autoComplete="email"
            error={validationErrors.email ?? registerForm.formState.errors.email?.message}
            id="register-email"
            label="Email address"
            maxLength={254}
            placeholder="you@example.com"
            required
            type="email"
            {...registerForm.register("email", {
              onChange: () => clearValidationError("email"),
            })}
          />
          <Input
            autoComplete="tel"
            error={validationErrors.phone ?? registerForm.formState.errors.phone?.message}
            id="register-phone"
            label="Mobile number"
            maxLength={20}
            placeholder="+91 98765 43210"
            required
            type="tel"
            {...registerForm.register("phone", {
              onChange: () => clearValidationError("phone"),
            })}
          />
          <PasswordField
            autoComplete="new-password"
            error={validationErrors.password ?? registerForm.formState.errors.password?.message}
            id="register-password"
            label="Password"
            onToggle={() => setShowPassword((visible) => !visible)}
            placeholder="At least 8 characters"
            required
            show={showPassword}
            {...registerForm.register("password", {
              onChange: () => clearValidationError("password"),
            })}
          />
          <PasswordField
            autoComplete="new-password"
            error={validationErrors.confirmPassword ?? registerForm.formState.errors.confirmPassword?.message}
            id="register-confirm-password"
            label="Confirm password"
            onToggle={() => setShowConfirmation((visible) => !visible)}
            placeholder="Re-enter your password"
            required
            show={showConfirmation}
            {...registerForm.register("confirmPassword", {
              onChange: () => clearValidationError("confirmPassword"),
            })}
          />
          <div className="grid gap-1">
            <label className="flex min-h-11 items-start gap-2 text-sm leading-6 text-charcoal">
              <input
                className="mt-1 size-4 shrink-0 accent-slate-blue"
                suppressHydrationWarning
                type="checkbox"
                {...registerForm.register("acceptTerms", {
                  onChange: () => clearValidationError("acceptTerms"),
                })}
              />
              <span>
                I accept the terms and conditions.
              </span>
            </label>
            {(validationErrors.acceptTerms ??
              registerForm.formState.errors.acceptTerms?.message) ? (
              <p className="text-sm font-medium text-charcoal" role="alert">
                {validationErrors.acceptTerms ??
                  registerForm.formState.errors.acceptTerms?.message}
              </p>
            ) : null}
          </div>
          <FormNotice message={formMessage} />
          <Button
            className="mt-1 min-h-12 w-full"
            disabled={isSubmitting}
            loading={isSubmitting}
            loadingLabel="Creating account"
            size="lg"
            type="submit"
          >
            Create account
          </Button>
          <p className="text-center text-sm text-text-secondary">
            Already have an account?{" "}
            <Link
              className="font-bold text-slate-blue underline-offset-4 hover:underline"
              href={switchHref}
            >
              Sign in
            </Link>
          </p>
        </form>
      )}
    </>
  );
}

type PasswordFieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  error?: string;
  label: string;
  onToggle: () => void;
  show: boolean;
};

function PasswordField({
  autoComplete,
  error,
  id,
  label,
  onToggle,
  placeholder,
  required,
  show,
  ...registerProps
}: PasswordFieldProps) {
  return (
    <div className="relative">
      <Input
        autoComplete={autoComplete}
        className="pr-12"
        error={error}
        id={id}
        label={label}
        placeholder={placeholder}
        required={required}
        type={show ? "text" : "password"}
        {...registerProps}
      />
      <button
        aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        aria-pressed={show}
        className="absolute right-2 top-8 grid size-9 place-items-center rounded-control text-slate-blue hover:bg-slate-blue/10 focus-visible:outline-2 focus-visible:outline-slate-blue"
        onClick={onToggle}
        suppressHydrationWarning
        type="button"
      >
        {show ? (
          <EyeOff aria-hidden="true" className="size-5" />
        ) : (
          <Eye aria-hidden="true" className="size-5" />
        )}
      </button>
    </div>
  );
}

function FormNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      aria-live="polite"
      className="rounded-control border border-border-brand bg-surface-raised px-3 py-2 text-sm leading-6 text-charcoal"
      role="alert"
    >
      {message}
    </p>
  );
}

function getPostAuthDestination(
  redirect: string,
  role: "user" | "admin",
) {
  if (redirect === "/") {
    return role === "admin" ? "/admin" : "/dashboard/membership";
  }
  if (
    redirect === "/membership/checkout" ||
    redirect.startsWith("/membership/checkout?")
  ) {
    return role === "admin" ? "/admin" : redirect;
  }
  if (redirect === "/checkout" || redirect.startsWith("/checkout?")) {
    const legacyRedirect = redirect.replace(/^\/checkout/, "/membership/checkout");
    return role === "admin" ? "/admin" : legacyRedirect;
  }
  if (redirect === "/admin" || redirect.startsWith("/admin/")) {
    return role === "admin" ? redirect : "/dashboard/membership";
  }
  if (redirect === "/dashboard" || redirect.startsWith("/dashboard/")) {
    if (role === "admin") return "/admin";
    return redirect === "/dashboard" ? "/dashboard/membership" : redirect;
  }
  return redirect;
}

function getAuthFailure(
  error: unknown,
  setValidationErrors: (
    value: SetStateAction<Record<string, string>>,
  ) => void,
) {
  if (!(error instanceof ApiError)) {
    return error instanceof Error && error.message.includes("session could not")
      ? "Your account request completed, but AlphaFit could not verify the session. Please try signing in."
      : "We couldn't complete your request. Please try again.";
  }

  const fieldErrors: Record<string, string> = {};
  if (Array.isArray(error.details)) {
    for (const item of error.details) {
      if (
        item &&
        typeof item === "object" &&
        "field" in item &&
        "message" in item &&
        typeof item.field === "string" &&
        typeof item.message === "string"
      ) {
        fieldErrors[item.field] = item.message;
      }
    }
  }

  const lowerMessage = error.message.toLowerCase();
  if (error.statusCode === 409) {
    if (lowerMessage.includes("email")) {
      fieldErrors.email = "An account with this email already exists.";
    }
    if (lowerMessage.includes("phone") || lowerMessage.includes("mobile")) {
      fieldErrors.phone = "An account with this mobile number already exists.";
    }
    setValidationErrors(fieldErrors);
    return Object.keys(fieldErrors).length
      ? "Please use different account details."
      : "An account with these details already exists. Try signing in.";
  }

  if (error.statusCode === 400 && Object.keys(fieldErrors).length) {
    setValidationErrors(fieldErrors);
    return "Please check the highlighted fields and try again.";
  }
  if (error.statusCode === 401) {
    return "Invalid email, mobile number, or password.";
  }
  if (error.statusCode === 403) {
    return "This request was not permitted. Please try again or contact AlphaFit.";
  }
  if (error.statusCode === 429) {
    return "Too many attempts. Please wait a moment before trying again.";
  }
  if (error.statusCode === undefined) {
    return "We couldn't connect to AlphaFit. Check your connection and try again.";
  }
  return "AlphaFit couldn't complete your request right now. Please try again later.";
}
