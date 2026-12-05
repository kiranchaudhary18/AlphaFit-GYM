import type { ReactNode } from "react";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";

type PublicLayoutProps = {
  children: ReactNode;
};

export function PublicLayout({ children }: PublicLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        className="sr-only fixed left-4 top-4 z-[60] rounded-control bg-charcoal px-4 py-2 text-fog focus:not-sr-only"
        href="#main-content"
      >
        Skip to content
      </a>
      <Navbar />
      {children}
      <Footer />
    </div>
  );
}
