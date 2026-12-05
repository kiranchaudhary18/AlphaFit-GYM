"use client";

import { Camera } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { api } from "@/services/api";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorMessage } from "@/components/ui/error-message";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";

type GalleryImage = {
  _id: string;
  imageUrl: string;
  title: string;
  category: string;
};

type GalleryResponse = {
  gallery: GalleryImage[];
};

export function GalleryContent() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<GalleryResponse>("/gallery", { signal: controller.signal })
      .then(({ data }) => {
        setImages(data.gallery);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Gallery images could not be loaded. Please try again.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  return (
    <main className="flex-1" id="main-content">
      <section
        aria-labelledby="gallery-heading"
        className="bg-fog py-16 sm:py-20 laptop:py-24"
      >
        <Container>
          <div className="mb-10 border-b border-border-brand pb-9 sm:mb-12 sm:pb-11">
            <SectionHeading
              description="A closer look at the AlphaFit Gym experience. New photographs appear here when the team publishes them."
              eyebrow="Inside AlphaFit"
              headingId="gallery-heading"
              level={1}
              title="OUR GALLERY"
            />
          </div>

          {loading ? (
            <div
              aria-live="polite"
              className="flex min-h-56 items-center justify-center gap-3 text-charcoal"
              role="status"
            >
              <LoadingSpinner label="Loading gallery images" size="lg" />
              <span className="font-semibold">Loading gallery…</span>
            </div>
          ) : error ? (
            <div className="mx-auto grid max-w-xl justify-items-center gap-4 py-8 text-center">
              <ErrorMessage message={error} />
              <Button
                onClick={() => {
                  setLoading(true);
                  setReload((value) => value + 1);
                }}
                type="button"
                variant="outline"
              >
                Try again
              </Button>
            </div>
          ) : images.length === 0 ? (
            <EmptyState
              description="There are no gallery images to display yet. Please check back when the gallery is available."
              icon={<Camera className="size-8" />}
              title="The gallery is being prepared"
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 laptop:grid-cols-3">
              {images.map((image) => (
                <figure
                  className="group overflow-hidden rounded-card border border-border-brand bg-surface shadow-card"
                  key={image._id}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-charcoal">
                    <Image
                      alt={image.title || "AlphaFit Gym gallery photo"}
                      className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                      fill
                      sizes="(min-width: 64rem) 33vw, (min-width: 40rem) 50vw, 100vw"
                      src={image.imageUrl}
                    />
                  </div>
                  {image.title ? (
                    <figcaption className="px-4 py-3 text-sm font-semibold text-charcoal">
                      {image.title}
                    </figcaption>
                  ) : null}
                </figure>
              ))}
            </div>
          )}
        </Container>
      </section>
    </main>
  );
}
