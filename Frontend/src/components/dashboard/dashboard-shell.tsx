"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CreditCard,
  Dumbbell,
  LogOut,
  Menu,
  UserRound,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";

const pageTitles: Record<string, string> = {
  "/dashboard": "My Membership",
  "/dashboard/membership": "My Membership",
  "/dashboard/payments": "Payment History",
  "/dashboard/profile": "My Profile",
};

const dashboardItems = [
  { href: "/dashboard/membership", label: "My Membership", icon: Dumbbell },
  { href: "/dashboard/payments", label: "Payment History", icon: CreditCard },
  { href: "/dashboard/profile", label: "My Profile", icon: UserRound },
];

function getInitials(name?: string) {
  const initials = name
    ?.trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return initials || "AF";
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const title = pageTitles[pathname] ?? "Dashboard";
  const initials = getInitials(user?.fullName);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      await logout(() => {
        router.replace("/");
        router.refresh();
      });
    } catch {
      setLogoutError("Unable to log out right now. Please try again.");
    }
  };

  const navigation = (
    <>
      {dashboardItems.map(({ href, icon: Icon, label }) => (
        <Link
          aria-current={pathname === href ? "page" : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-semibold transition-colors ${
            pathname === href
              ? "bg-slate-blue text-fog"
              : "text-fog/75 hover:bg-fog/10 hover:text-fog"
          }`}
          href={href}
          key={href}
          onClick={() => setMenuOpen(false)}
        >
            <Icon aria-hidden="true" className="size-5" />
            {label}
        </Link>
      ))}
    </>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link
        aria-label="AlphaFit member dashboard"
        className="flex min-h-20 items-center gap-3 border-b border-fog/15 px-6"
        href="/dashboard/membership"
        onClick={() => setMenuOpen(false)}
      >
        <span className="grid size-10 place-items-center rounded-control bg-slate-blue text-fog">
          <Dumbbell aria-hidden="true" className="size-5" />
        </span>
        <span>
          <span className="block text-sm font-extrabold tracking-[0.16em] text-fog">
            ALPHAFIT
          </span>
          <span className="block text-xs text-fog/60">Member portal</span>
        </span>
      </Link>

      <nav aria-label="Dashboard navigation" className="grid gap-2 px-4 py-6">
        <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-fog/45">
          Workspace
        </p>
        {navigation}
      </nav>

      <div className="mt-auto grid gap-3 border-t border-fog/15 p-4">
        <Button
          className="w-full justify-start"
          onClick={() => void handleLogout()}
          type="button"
          variant="primary"
        >
          <LogOut aria-hidden="true" className="size-4" />
          Log out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-fog text-charcoal lg:flex">
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 bg-charcoal lg:block">
        {sidebar}
      </aside>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close dashboard navigation"
            className="absolute inset-0 cursor-default bg-charcoal/60"
            onClick={() => setMenuOpen(false)}
            type="button"
          />
          <aside
            aria-label="Mobile dashboard menu"
            className="relative z-10 h-full w-[min(20rem,85vw)] bg-charcoal shadow-card"
            id="mobile-dashboard-menu"
          >
            <Button
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 z-10 text-fog hover:bg-fog/10"
              onClick={() => setMenuOpen(false)}
              type="button"
              variant="ghost"
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-border-brand bg-fog/95 backdrop-blur">
          <div className="flex min-h-20 items-center justify-between gap-4 px-4 sm:px-7 lg:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                aria-controls="mobile-dashboard-menu"
                aria-expanded={menuOpen}
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                className="lg:hidden"
                onClick={() => setMenuOpen((open) => !open)}
                type="button"
                variant="outline"
              >
                {menuOpen ? (
                  <X aria-hidden="true" className="size-5" />
                ) : (
                  <Menu aria-hidden="true" className="size-5" />
                )}
              </Button>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-aloe">
                  Member dashboard
                </p>
                <h1 className="truncate text-lg font-extrabold text-charcoal sm:text-xl">
                  {title}
                </h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="max-w-48 truncate text-sm font-bold text-charcoal">
                  {user?.fullName?.trim() || "AlphaFit member"}
                </p>
                <p className="max-w-48 truncate text-xs text-text-secondary">
                  {user?.email || "Member account"}
                </p>
              </div>
              <Link
                aria-label="Open My Profile"
                className="grid size-10 place-items-center rounded-full bg-slate-blue text-sm font-bold text-fog transition-colors hover:bg-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-blue"
                href="/dashboard/profile"
              >
                {initials}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8 lg:px-10">
          <ErrorMessage message={logoutError} />
          {children}
        </main>
      </div>
    </div>
  );
}
