import {
  ArrowRight,
  Camera,
  Dumbbell,
  MessageSquareQuote,
} from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeading } from "@/components/ui/section-heading";

const principles = [
  {
    title: "Progress at your pace",
    description:
      "Every session is an opportunity to build strength at your own pace.",
  },
  {
    title: "Consistency over shortcuts",
    description:
      "We believe strength grows through consistent effort and purposeful movement.",
  },
  {
    title: "Your definition of strength",
    description:
      "Pursue your own definition of strength and progress in a welcoming place.",
  },
];

export function HomeSections() {
  return (
    <>
      <section
        aria-labelledby="home-services-heading"
        className="border-t border-border-brand bg-fog py-16 sm:py-20 laptop:py-24"
        id="services"
      >
        <Container>
          <div className="mb-10 sm:mb-12">
            <SectionHeading
              description="We’ll share the training services available at AlphaFit when verified details are published."
              eyebrow="Train your way"
              headingId="home-services-heading"
              title="OUR SERVICES"
            />
          </div>
          <EmptyState
            description="Service information is not available yet. Contact AlphaFit or explore membership options for current details."
            icon={<Dumbbell className="size-8" />}
            title="Services are being updated"
            action={
              <ButtonLink href="/membership" size="sm">
                Explore membership
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
            }
          />
        </Container>
      </section>

      <section
        aria-labelledby="home-why-heading"
        className="bg-surface-raised py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="mb-10 max-w-3xl sm:mb-12">
            <SectionHeading
              description="Our approach is rooted in the values AlphaFit has shared: consistency, purposeful movement and personal progress."
              eyebrow="The AlphaFit approach"
              headingId="home-why-heading"
              title="WHY ALPHAFIT"
            />
          </div>
          <div className="grid gap-4 laptop:grid-cols-3">
            {principles.map((principle, index) => (
              <article
                className="relative grid content-start gap-5 overflow-hidden rounded-card border border-border-brand bg-fog p-6 shadow-card sm:p-8"
                key={principle.title}
              >
                <span className="text-sm font-extrabold tracking-[0.16em] text-slate-blue">
                  0{index + 1}
                </span>
                <h3 className="text-heading-lg text-charcoal">{principle.title}</h3>
                <p className="text-sm leading-7 text-text-secondary">
                  {principle.description}
                </p>
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 h-1 w-16 bg-aloe"
                />
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="home-testimonials-heading"
        className="bg-fog py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="mb-10 sm:mb-12">
            <SectionHeading
              description="We only publish member feedback that has been provided and approved for display."
              eyebrow="Member reviews"
              headingId="home-testimonials-heading"
              title="TESTIMONIALS"
            />
          </div>
          <EmptyState
            description="There are no approved testimonials to display yet."
            icon={<MessageSquareQuote className="size-8" />}
            title="Reviews are coming soon"
          />
        </Container>
      </section>

      <section
        aria-labelledby="home-gallery-heading"
        className="border-t border-border-brand bg-surface-raised py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="mb-10 flex flex-col gap-5 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              description="See the gym when verified gallery photographs are available."
              eyebrow="Inside AlphaFit"
              headingId="home-gallery-heading"
              title="GALLERY"
            />
            <Link
              className="transition-interactive inline-flex min-h-11 items-center gap-2 self-start text-sm font-bold text-slate-blue hover:text-charcoal sm:self-auto"
              href="/gallery"
            >
              Visit gallery
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <EmptyState
            description="No published gallery images are available yet."
            icon={<Camera className="size-8" />}
            title="The gallery is being prepared"
          />
        </Container>
      </section>

    </>
  );
}
