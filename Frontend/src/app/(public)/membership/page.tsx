import type { Metadata } from "next";
import { MembershipContent } from "@/components/membership/membership-content";

export const metadata: Metadata = {
  title: "Membership | AlphaFit Gym",
  description:
    "Explore AlphaFit Gym membership plans, services and trainer information.",
};

export default function MembershipPage() {
  return <MembershipContent />;
}
