import type { Metadata } from "next";
import { GalleryContent } from "@/components/gallery/gallery-content";

export const metadata: Metadata = {
  title: "Gallery | AlphaFit Gym",
  description: "Explore the AlphaFit Gym photo gallery.",
};

export default function GalleryPage() {
  return <GalleryContent />;
}
