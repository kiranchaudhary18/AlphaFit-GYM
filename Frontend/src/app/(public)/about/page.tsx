import type { Metadata } from "next";
import {
  ArrowRight,
  Camera,
  MapPin,
  UserRound,
} from "lucide-react";
import { ResilientImage } from "@/components/common/resilient-image";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeading } from "@/components/ui/section-heading";

export const metadata: Metadata = {
  title: "About Us | AlphaFit Gym",
  description:
    "Learn about AlphaFit Gym’s philosophy, mission and vision for steady, purposeful progress.",
};

const values = [
  {
    title: "Our philosophy",
    description:
      "Make room for steady progress. Every session is an opportunity to build strength at your own pace.",
  },
  {
    title: "Our mission",
    description:
      "Encourage a more active, confident life through consistent, purposeful training.",
  },
  {
    title: "Our vision",
    description:
      "Be a welcoming place where people can pursue their own definition of strength and progress.",
  },
];

export default function AboutPage() {
  return (
    <main className="flex-1" id="main-content">
      <section
        aria-labelledby="about-intro-heading"
        className="overflow-hidden bg-fog py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="grid items-center gap-10 laptop:grid-cols-[1.05fr_0.95fr] laptop:gap-16">
            <div className="relative order-2 laptop:order-1">
              <div
                aria-hidden="true"
                className="absolute -bottom-4 -left-4 h-2/3 w-2/3 bg-aloe sm:-bottom-5 sm:-left-5"
              />
              <figure className="relative aspect-[4/3] overflow-hidden bg-charcoal shadow-card laptop:aspect-[4/5]">
                <ResilientImage
                  alt="Athlete preparing for a barbell strength exercise"
                  className="object-cover object-center"
                  fill
                  fallbackLabel="Strength training"
                  sizes="(min-width: 64rem) 44vw, 100vw"
                  src="/images/about-training.jpg"
                />
              </figure>
            </div>
            <div className="order-1 grid gap-6 laptop:order-2">
              <SectionHeading
                description="AlphaFit Gym is a place to focus on your own progress. We believe strength grows through consistent effort, purposeful movement and the confidence to keep showing up."
                eyebrow="About AlphaFit"
                headingId="about-intro-heading"
                level={1}
                title="MORE THAN A GYM. A STRONGER YOU."
              />
              <p className="max-w-2xl text-sm leading-7 text-text-secondary">
                Your training journey is personal. AlphaFit’s approach is to make
                space for steady effort and progress that feels meaningful to you.
              </p>
              <ButtonLink className="mt-1 w-fit" href="/membership" size="lg">
                Explore membership
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
            </div>
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="about-values-heading"
        className="bg-surface-raised py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="mb-10 sm:mb-12">
            <SectionHeading
              description="These are the principles AlphaFit has shared about how it approaches training and progress."
              eyebrow="What guides us"
              headingId="about-values-heading"
              title="OUR PURPOSE"
            />
          </div>
          <div className="grid gap-4 laptop:grid-cols-3">
            {values.map((value, index) => (
              <article
                className="grid content-start gap-5 rounded-card border border-border-brand bg-fog p-6 shadow-card sm:p-8"
                key={value.title}
              >
                <span className="text-sm font-extrabold tracking-[0.16em] text-slate-blue">
                  0{index + 1}
                </span>
                <h3 className="text-heading-lg text-charcoal">{value.title}</h3>
                <p className="text-sm leading-7 text-text-secondary">
                  {value.description}
                </p>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="about-founder-heading"
        className="bg-fog py-12 sm:py-16"
      >
        <Container>
          <div className="rounded-card border border-border-brand bg-surface-raised p-7 shadow-card sm:p-9 laptop:p-11">
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6 laptop:grid-cols-[14rem_minmax(0,1fr)] laptop:gap-8">
              <div
                aria-label="Founder photo to be added"
                className="grid aspect-square w-full place-items-center rounded-card bg-charcoal text-fog"
                role="img"
              >
                <UserRound aria-hidden="true" className="size-8 text-aloe sm:size-12 laptop:size-16" />
              </div>
              <div className="grid min-w-0 gap-2 sm:gap-4 laptop:min-h-56 laptop:content-center laptop:border-l laptop:border-border-brand laptop:pl-10">
                <h2 className="text-lg font-extrabold text-charcoal sm:text-heading-xl" id="about-founder-heading">
                  FOUNDER
                </h2>
                <p className="break-words text-base font-bold text-slate-blue sm:text-lg">Nikul Chaudhary</p>
                <p className="text-xs leading-5 text-text-secondary sm:text-sm sm:leading-6">
                  AlphaFit Gym started: Date to be added
                </p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="about-location-heading"
        className="bg-fog py-12 sm:py-16"
      >
        <Container>
          <div className="rounded-card border border-border-brand bg-surface-raised p-4 shadow-card sm:p-6 laptop:p-8">
            <div className="flex items-center gap-4 sm:gap-6">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-charcoal text-aloe sm:size-14">
                <MapPin aria-hidden="true" className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-charcoal">
                  Find us
                </p>
                <h2
                  className="mt-1 text-lg font-extrabold leading-tight text-charcoal sm:text-heading-xl"
                  id="about-location-heading"
                >
                  OUR LOCATION
                </h2>
                <p className="mt-1 text-xs font-semibold leading-5 text-slate-blue sm:text-sm">
                  Address to be confirmed
                </p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="about-facilities-heading"
        className="bg-fog py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="mb-10 sm:mb-12">
            <SectionHeading
              description="We’ll showcase AlphaFit’s facilities when verified gym photographs and details are available."
              eyebrow="Inside the gym"
              headingId="about-facilities-heading"
              title="FACILITIES"
            />
          </div>
          <EmptyState
            description="There are no published facility photographs or descriptions yet."
            icon={<Camera className="size-8" />}
            title="Facility details are being prepared"
          />
        </Container>
      </section>

    </main>
  );
}
