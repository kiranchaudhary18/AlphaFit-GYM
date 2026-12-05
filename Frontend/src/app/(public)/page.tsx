import { ArrowDown, ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { ResilientImage } from "@/components/common/resilient-image";
import { HomeSections } from "@/components/home/home-sections";

export default function Home() {
  return (
    <main className="flex-1" id="main-content">
      <section
        aria-labelledby="hero-heading"
        className="relative isolate flex min-h-[42rem] items-center overflow-hidden bg-charcoal py-16 text-fog laptop:min-h-[calc(100svh-4.5rem)] laptop:py-24"
      >
        <div className="absolute inset-0 -z-20 bg-charcoal">
          <ResilientImage
            alt="Rows of free weights inside a well-equipped gym"
            className="object-cover object-[58%_center] sm:object-center"
            fill
            fallbackLabel="AlphaFit Gym"
            priority
            sizes="100vw"
            src="/images/hero-gym.jpg"
          />
        </div>
        <div aria-hidden="true" className="hero-image-scrim absolute inset-0 -z-10" />
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 top-0 hidden w-1.5 bg-aloe laptop:block"
        />
        <Container className="relative z-10">
          <div className="max-w-4xl py-10 sm:py-16 laptop:py-20">
            <p className="animate-fade-in mb-6 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-fog/90 sm:text-sm">
              <span aria-hidden="true" className="h-px w-10 bg-aloe sm:w-14" />
              Train with purpose
            </p>
            <h1
              className="animate-slide-up max-w-4xl text-display text-fog"
              id="hero-heading"
            >
              BUILD YOUR STRENGTH.
              <span className="mt-2 block text-fog/85">DEFINE YOUR LIMITS.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-fog/90 sm:mt-8 sm:text-lg sm:leading-8 laptop:text-xl">
              Discover a better version of yourself with a fitness experience built
              around strength, consistency and progress.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:mt-10 sm:flex-row sm:items-center">
              <ButtonLink
                className="min-h-12 w-full px-6 text-sm sm:w-auto sm:text-base"
                href="/membership"
                size="lg"
              >
                Explore Membership
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <ButtonLink
                className="min-h-12 w-full px-6 text-sm sm:w-auto sm:text-base"
                href="/contact"
                size="lg"
                variant="outline-inverse"
              >
                Contact Us
              </ButtonLink>
            </div>
            <a
              className="transition-interactive mt-12 inline-flex items-center gap-2 text-sm font-semibold text-fog/80 hover:text-fog sm:mt-16"
              href="/about"
            >
              Discover AlphaFit
              <ArrowDown aria-hidden="true" className="size-4 text-aloe" />
            </a>
          </div>
        </Container>
      </section>

      <HomeSections />
    </main>
  );
}
