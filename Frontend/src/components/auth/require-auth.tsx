"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAuth, type AuthUser } from "@/contexts/auth-context";

type RequireAuthProps = {
  children: ReactNode;
  roles?: AuthUser["role"][];
};

export function RequireAuth({ children, roles }: RequireAuthProps) {
  const { isAuthenticated, isLoading, isLogoutRedirecting, user } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const requiredRoles = roles?.join(":");
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (isLogoutRedirecting) return;
    if (!isAuthenticated) {
      const currentPath = `${pathname}${queryString ? `?${queryString}` : ""}`;
      const loginPath = pathname.startsWith("/admin") ? "/admin/login" : "/login";
      router.replace(
        `${loginPath}?${new URLSearchParams({ redirect: currentPath })}`,
      );
      return;
    }
    if (
      requiredRoles &&
      user &&
      !requiredRoles.split(":").includes(user.role)
    ) {
      router.replace(user.role === "admin" ? "/admin" : "/dashboard");
    }
  }, [
    isAuthenticated,
    isLoading,
    isLogoutRedirecting,
    pathname,
    queryString,
    requiredRoles,
    router,
    user,
  ]);

  const userHasRole =
    !requiredRoles || (user && requiredRoles.split(":").includes(user.role));
  if (isLoading || isLogoutRedirecting || !isAuthenticated || !userHasRole) {
    return (
      <div className="grid min-h-64 place-items-center" role="status">
        <LoadingSpinner label="Checking your session" size="lg" />
      </div>
    );
  }

  return children;
}
