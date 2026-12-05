import type { Metadata } from "next";
import { ContactForm } from "@/components/contact/contact-form";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";

export const metadata: Metadata = {
  title: "Contact Us | AlphaFit Gym",
  description: "Get in touch with the AlphaFit Gym team.",
};

export default function ContactPage() {
  return (
    <main className="flex-1" id="main-content">
      <section
        aria-labelledby="contact-heading"
        className="bg-fog py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="mb-10 max-w-3xl sm:mb-12">
            <SectionHeading
              description="Have a question? We’re glad you’re here. Find our published contact details or send us a message using the form."
              eyebrow="We’re here to help"
              headingId="contact-heading"
              level={1}
              title="CONTACT ALPHAFIT"
            />
          </div>

          <div className="grid gap-8 laptop:grid-cols-[0.8fr_1.2fr] laptop:gap-12">
            <aside
              aria-labelledby="contact-information-heading"
              className="relative grid content-start gap-5 overflow-hidden rounded-card border border-charcoal bg-charcoal p-6 text-fog sm:p-8"
            >
              <span
                aria-hidden="true"
                className="absolute -right-10 -top-10 size-40 rounded-full border-[18px] border-aloe/35"
              />
              <div className="relative grid gap-3">
                <p className="text-sm font-bold uppercase tracking-[0.14em] text-fog/75">
                  Contact information
                </p>
                <h2
                  className="text-heading-lg text-fog"
                  id="contact-information-heading"
                >
                  Let’s start a conversation.
                </h2>
                <p className="text-sm leading-7 text-fog/80">
                  We’ll share our contact details here when they are published by
                  AlphaFit Gym.
                </p>
              </div>
              <div
                aria-live="polite"
                className="relative rounded-control border border-fog/20 bg-fog/5 px-4 py-4 text-sm leading-6 text-fog/90"
                role="status"
              >
                Public phone, email and address details are not currently available.
              </div>
              <span
                aria-hidden="true"
                className="relative h-1 w-16 bg-aloe"
              />
            </aside>

            <ContactForm />
          </div>
        </Container>
      </section>
    </main>
  );
}
