"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CreditCard,
  Dumbbell,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  UsersRound,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";

type AdminShellProps = {
  children: ReactNode;
  websiteUrl?: string;
  logoutRedirectUrl?: string;
};

export function AdminShell({
  children,
  websiteUrl = "/",
  logoutRedirectUrl = "/",
}: AdminShellProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      await logout(() => {
        router.replace(logoutRedirectUrl);
        router.refresh();
      });
    } catch {
      setLogoutError("Unable to log out right now. Please try again.");
    }
  };

  const nav = (
    <nav aria-label="Admin navigation" className="grid gap-2 px-4 py-6">
      {[
        { label: "Gallery", icon: Images, target: "#gallery" },
        { label: "Members", icon: UsersRound, target: "#memberships" },
        { label: "Membership plans", icon: Dumbbell, target: "#plans" },
        { label: "Overview", icon: LayoutDashboard, target: "#overview" },
        { label: "Payments", icon: CreditCard, target: "#payments" },
        { label: "Payment QR settings", icon: Settings, target: "#settings" },
        { label: "Notifications", icon: MessageSquareText, target: "#notifications" },
      ].map(({ label, icon: Icon, target }) => (
        <a
          className="flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-semibold text-fog/75 transition-colors hover:bg-fog/10 hover:text-fog"
          href={target}
          key={target}
          onClick={() => setMenuOpen(false)}
        >
          <Icon aria-hidden="true" className="size-5" />
          {label}
        </a>
      ))}
    </nav>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link
        aria-label="AlphaFit Gym home"
        className="flex min-h-20 items-center gap-3 border-b border-fog/15 px-6"
        href={websiteUrl}
        onClick={() => setMenuOpen(false)}
      >
        <span className="grid size-10 place-items-center rounded-control bg-slate-blue text-fog">
          <Dumbbell aria-hidden="true" className="size-5" />
        </span>
        <span>
          <span className="block text-sm font-extrabold tracking-[0.16em] text-fog">
            ALPHAFIT
          </span>
          <span className="block text-xs text-fog/60">Admin workspace</span>
        </span>
      </Link>
      {nav}
      <div className="mt-auto grid gap-3 border-t border-fog/15 p-4">
        <Link
          className="flex min-h-11 items-center justify-between rounded-control px-3 text-sm font-medium text-fog/75 transition-colors hover:bg-fog/10 hover:text-fog"
          href={websiteUrl}
        >
          Back to Website
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </Link>
        <Button
          className="w-full justify-start text-fog hover:bg-fog/10"
          onClick={() => void handleLogout()}
          type="button"
          variant="ghost"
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
            aria-controls="admin-mobile-menu"
            aria-label="Close admin navigation"
            className="absolute inset-0 bg-charcoal/60"
            onClick={() => setMenuOpen(false)}
            type="button"
          />
          <aside
            className="relative z-10 h-full w-[min(20rem,85vw)] bg-charcoal shadow-card"
            id="admin-mobile-menu"
          >
            <Button
              aria-controls="admin-mobile-menu"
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
        <header className="sticky top-0 z-20 flex min-h-20 items-center justify-between gap-4 border-b border-border-brand bg-fog/95 px-4 backdrop-blur sm:px-7 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              aria-controls="admin-mobile-menu"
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
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-aloe">
                Administration
              </p>
              <h1 className="text-lg font-extrabold text-charcoal sm:text-xl">
                Gym management
              </h1>
            </div>
          </div>
          <div className="hidden text-right sm:block">
            <p className="max-w-48 truncate text-sm font-bold text-charcoal">
              {user?.fullName?.trim() || "AlphaFit administrator"}
            </p>
            <p className="max-w-48 truncate text-xs text-text-secondary">
              {user?.email || "Admin account"}
            </p>
          </div>
        </header>
        {logoutError ? (
          <div className="px-4 pt-4 sm:px-7 lg:px-10">
            <ErrorMessage message={logoutError} />
          </div>
        ) : null}
        <main className="mx-auto w-full max-w-[90rem] p-4 sm:p-7 lg:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}
