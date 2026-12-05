"use client";

import { Dumbbell } from "lucide-react";
import Link from "next/link";
import { Container } from "@/components/ui/container";

const quickLinks = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Membership", href: "/membership" },
  { label: "Gallery", href: "/gallery" },
  { label: "Contact Us", href: "/contact" },
] as const;

export function Footer() {
  return (
    <footer className="bg-charcoal text-fog">
      <Container>
        <div className="grid gap-10 py-12 sm:grid-cols-2 sm:py-14 laptop:grid-cols-[1.4fr_1fr_1fr] laptop:gap-16">
          <div className="grid content-start gap-4">
            <Link
              aria-label="AlphaFit Gym home"
              className="transition-interactive inline-flex w-fit items-center gap-2 text-fog hover:text-fog/80"
              href="/"
            >
              <Dumbbell aria-hidden="true" className="size-6 text-aloe" strokeWidth={2.2} />
              <span className="text-lg font-extrabold tracking-[0.14em]">ALPHAFIT</span>
            </Link>
            <p className="max-w-md text-sm leading-7 text-fog/85">
              A focused space for training, building consistency, and moving toward your
              fitness goals.
            </p>
          </div>

          <div className="grid content-start gap-4">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-fog">
              Quick links
            </h2>
            <nav aria-label="Footer navigation" className="grid justify-items-start gap-2">
              {quickLinks.map(({ href, label }) => (
                <Link
                  className="transition-interactive py-1 text-sm text-fog/85 hover:text-fog hover:underline hover:decoration-slate-blue hover:underline-offset-4"
                  href={href}
                  key={href}
                >
                  {label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="grid content-start gap-4">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-fog">
              Follow Us
            </h2>
            <ul aria-label="AlphaFit social media" className="grid justify-items-start gap-3">
              <li className="inline-flex items-center gap-3 text-sm text-fog/85">
                <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24">
                  <defs>
                    <linearGradient id="instagram-brand" x1="3" x2="21" y1="21" y2="3">
                      <stop offset="0%" stopColor="#FFC107" />
                      <stop offset="50%" stopColor="#F50057" />
                      <stop offset="100%" stopColor="#833AB4" />
                    </linearGradient>
                  </defs>
                  <rect
                    height="17"
                    rx="5"
                    stroke="url(#instagram-brand)"
                    strokeWidth="2"
                    width="17"
                    x="3.5"
                    y="3.5"
                  />
                  <circle cx="12" cy="12" r="4" stroke="url(#instagram-brand)" strokeWidth="2" />
                  <circle cx="17.6" cy="6.7" fill="#F50057" r="1.2" />
                </svg>
                Instagram
              </li>
              <li className="inline-flex items-center gap-3 text-sm text-fog/85">
                <svg
                  aria-hidden="true"
                  className="size-5 text-[#0866FF]"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073c0 6.02 4.388 11.018 10.125 11.927v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.49 0-1.956.93-1.956 1.884v2.262h3.328l-.532 3.49h-2.796V24C19.612 23.091 24 18.093 24 12.073Z" />
                </svg>
                Facebook
              </li>
              <li className="inline-flex items-center gap-3 text-sm text-fog/85">
                <svg
                  aria-hidden="true"
                  className="size-5 text-[#FF0000]"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.532 12 3.532 12 3.532s-7.505 0-9.376.518A3.016 3.016 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.518 9.376.518 9.376.518s7.505 0 9.376-.518a3.016 3.016 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814ZM9.545 15.568V8.432L15.818 12l-6.273 3.568Z" />
                </svg>
                YouTube
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-fog/20 py-5 text-xs text-fog/75 sm:flex-row sm:items-center sm:justify-between">
          <p>© AlphaFit Gym. All rights reserved.</p>
          <p>Train with purpose.</p>
        </div>
      </Container>
    </footer>
  );
}
