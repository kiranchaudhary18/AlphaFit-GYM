import type { ReactNode } from "react";
import { Dumbbell } from "lucide-react";
import Link from "next/link";
import { ResilientImage } from "@/components/common/resilient-image";
import { Container } from "@/components/ui/container";

type AuthPageShellProps = {
  children: ReactNode;
  eyebrow: string;
  homeHref?: string;
  headline: string;
  supportingText: string;
};

export function AuthPageShell({
  children,
  eyebrow,
  homeHref = "/",
  headline,
  supportingText,
}: AuthPageShellProps) {
  return (
    <main className="flex-1 bg-fog py-8 sm:py-12 laptop:py-16" id="main-content">
      <Container>
        <div className="mx-auto grid max-w-6xl overflow-hidden rounded-card border border-border-brand bg-fog shadow-card laptop:min-h-[42rem] laptop:grid-cols-2">
          <aside className="relative isolate hidden min-h-[42rem] overflow-hidden bg-charcoal text-fog laptop:block">
            <div className="absolute inset-0 -z-20">
              <ResilientImage
                alt="Dumbbells in a spacious gym training area"
                className="object-cover object-center"
                fill
                fallbackLabel="Train with purpose"
                priority
                sizes="(min-width: 64rem) 50vw, 100vw"
                src="/images/hero-gym.jpg"
              />
            </div>
            <div
              aria-hidden="true"
              className="hero-image-scrim absolute inset-0 -z-10"
            />
            <div className="relative flex h-full flex-col justify-between p-10 desktop:p-14">
              <Link
                aria-label="AlphaFit Gym home"
                className="inline-flex w-fit items-center gap-3 text-fog"
                href={homeHref}
              >
                <span className="grid size-11 place-items-center rounded-control border border-fog/30 bg-charcoal/35">
                  <Dumbbell aria-hidden="true" className="size-5 text-fog" />
                </span>
                <span className="text-sm font-extrabold tracking-[0.18em]">
                  ALPHAFIT
                </span>
              </Link>
              <div className="max-w-lg pb-8">
                <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-fog/80">
                  <span aria-hidden="true" className="h-px w-10 bg-aloe" />
                  {eyebrow}
                </p>
                <h1 className="text-display text-fog">{headline}</h1>
                <p className="mt-6 max-w-md text-base leading-7 text-fog/85">
                  {supportingText}
                </p>
                <span
                  aria-hidden="true"
                  className="mt-8 block h-1 w-16 bg-aloe"
                />
              </div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-fog/65">
                Train with purpose
              </p>
            </div>
          </aside>

          <section className="grid content-center px-5 py-9 sm:px-10 sm:py-12 laptop:px-12 desktop:px-16">
            <div className="mb-7 laptop:hidden">
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-aloe">
                {eyebrow}
              </p>
              <h1 className="text-heading-xl text-charcoal">{headline}</h1>
              <p className="mt-3 text-sm leading-6 text-text-secondary">
                {supportingText}
              </p>
            </div>
            {children}
          </section>
        </div>
      </Container>
    </main>
  );
}
