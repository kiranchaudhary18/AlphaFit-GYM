"use client";

import { Dumbbell, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { useAuth } from "@/contexts/auth-context";

const navigationLinks = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Membership", href: "/membership" },
  { label: "Gallery", href: "/gallery" },
  { label: "Contact Us", href: "/contact" },
] as const;

const accountLinks = [
  { label: "Login", href: "/login" },
  { label: "Register", href: "/register" },
] as const;

function isActiveLink(pathname: string, href: string, activeHash: string) {
  if (href === "/") return pathname === "/" && activeHash !== "about";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function navigationClass(active: boolean) {
  return `transition-interactive inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-semibold ${
    active
      ? "border-slate-blue text-slate-blue"
      : "border-transparent text-charcoal hover:border-aloe hover:text-slate-blue"
  }`;
}

function MobileNavigationLink({
  href,
  active,
  children,
  onNavigate,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
  onNavigate: () => void;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={`transition-interactive flex min-h-12 items-center border-l-2 px-4 text-base font-semibold ${
        active
          ? "border-slate-blue bg-surface-raised text-slate-blue"
          : "border-transparent text-charcoal hover:border-aloe hover:bg-surface-raised"
      }`}
      href={href}
      onClick={onNavigate}
    >
      {children}
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [activeHash, setActiveHash] = useState("");
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      await logout();
      router.replace("/login");
    } catch {
      setLogoutError("We couldn't sign you out. Please try again.");
    }
  };

  useEffect(() => {
    const updateHash = () => setActiveHash(window.location.hash.slice(1));
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, [pathname]);

  return (
    <header className="sticky top-0 z-50 border-b border-border-brand bg-fog/95 backdrop-blur-md">
      <Container>
        <div className="flex min-h-[4.5rem] items-center justify-between gap-5">
          <Link
            aria-label="AlphaFit Gym home"
            className="transition-interactive inline-flex shrink-0 items-center gap-2 text-charcoal hover:text-slate-blue"
            href="/"
          >
            <Dumbbell aria-hidden="true" className="size-6 text-aloe" strokeWidth={2.2} />
            <span className="text-lg font-extrabold tracking-[0.14em] sm:text-xl">
              ALPHAFIT
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-5 laptop:flex">
            {navigationLinks.map(({ href, label }) => {
              const active = isActiveLink(pathname, href, activeHash);
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={navigationClass(active)}
                  href={href}
                  key={href}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 laptop:flex">
            {isLoading ? (
              <span className="px-3 text-sm text-text-secondary" role="status">
                Checking session…
              </span>
            ) : isAuthenticated && user ? (
              <>
                <Link
                  className="max-w-40 truncate px-2 text-sm font-semibold text-charcoal hover:text-slate-blue"
                  href={
                    user.role === "admin"
                      ? process.env.NEXT_PUBLIC_ADMIN_URL?.replace(/\/+$/, "") ||
                        "http://localhost:3001"
                      : "/dashboard"
                  }
                >
                  {user.fullName}
                </Link>
                <Button onClick={() => void handleLogout()} type="button" variant="outline">
                  Log out
                </Button>
              </>
            ) : (
              <>
                <Link
                  className="transition-interactive inline-flex min-h-10 items-center px-3 text-sm font-semibold text-charcoal hover:text-slate-blue"
                  href="/login"
                >
                  Login
                </Link>
                <Link
                  className="transition-interactive inline-flex min-h-9 items-center justify-center rounded-control bg-slate-blue px-3 text-sm font-semibold text-fog hover:bg-charcoal"
                  href="/register"
                >
                  Register
                </Link>
              </>
            )}
          </div>

          <MobileNavigation
            activeHash={activeHash}
            authenticated={isAuthenticated}
            isLoading={isLoading}
            key={pathname}
            logoutError={logoutError}
            onLogout={() => void handleLogout()}
            pathname={pathname}
            userName={user?.fullName}
          />
        </div>
      </Container>
      {logoutError ? (
        <p className="border-t border-border-brand bg-surface-raised px-4 py-2 text-center text-sm text-charcoal" role="alert">
          {logoutError}
        </p>
      ) : null}
    </header>
  );
}

function MobileNavigation({
  activeHash,
  authenticated,
  isLoading,
  logoutError,
  onLogout,
  pathname,
  userName,
}: {
  activeHash: string;
  authenticated: boolean;
  isLoading: boolean;
  logoutError: string | null;
  onLogout: () => void;
  pathname: string;
  userName?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <Button
        aria-controls="mobile-primary-navigation"
        aria-expanded={menuOpen}
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        className="laptop:hidden"
        onClick={() => setMenuOpen((isOpen) => !isOpen)}
        size="sm"
        variant="ghost"
      >
        {menuOpen ? (
          <X aria-hidden="true" className="size-6" />
        ) : (
          <Menu aria-hidden="true" className="size-6" />
        )}
      </Button>
      <nav
        aria-label="Mobile navigation"
        className={`${menuOpen ? "grid" : "hidden"} absolute left-0 right-0 top-full gap-1 border-b border-border-brand bg-fog px-4 pb-4 pt-3 shadow-card laptop:hidden`}
        id="mobile-primary-navigation"
      >
        {navigationLinks.map(({ href, label }) => (
          <MobileNavigationLink
            active={isActiveLink(pathname, href, activeHash)}
            href={href}
            key={href}
            onNavigate={closeMenu}
          >
            {label}
          </MobileNavigationLink>
        ))}
        {isLoading ? (
          <p className="px-4 py-3 text-sm text-text-secondary" role="status">
            Checking session…
          </p>
        ) : authenticated ? (
          <div className="grid gap-2 px-1 pt-3">
            <p className="px-3 py-2 text-sm font-semibold text-charcoal">
              Signed in as {userName}
            </p>
            <Button
              className="w-full"
              onClick={onLogout}
              type="button"
              variant="outline"
            >
              Log out
            </Button>
            {logoutError ? (
              <p className="px-2 text-sm text-charcoal" role="alert">
                {logoutError}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 px-1 pt-3">
            {accountLinks.map(({ href, label }) => (
              <Link
                className={
                  label === "Register"
                    ? "transition-interactive inline-flex min-h-11 items-center justify-center rounded-control bg-slate-blue px-4 text-sm font-semibold text-fog hover:bg-charcoal"
                    : "transition-interactive inline-flex min-h-11 items-center justify-center rounded-control border border-border-strong px-4 text-sm font-semibold text-slate-blue hover:bg-surface-raised"
                }
                href={href}
                key={href}
                onClick={closeMenu}
              >
                {label}
              </Link>
            ))}
          </div>
        )}
      </nav>
    </>
  );
}
