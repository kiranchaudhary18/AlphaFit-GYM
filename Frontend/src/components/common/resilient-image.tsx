"use client";

import { Dumbbell, ImageOff } from "lucide-react";
import Image, { type ImageProps } from "next/image";
import { useState } from "react";

type ResilientImageProps = Omit<ImageProps, "onError"> & {
  fallbackLabel?: string;
  fallbackIcon?: "gym" | "unavailable";
};

export function ResilientImage({
  alt,
  className = "",
  fallbackIcon = "gym",
  fallbackLabel = "Fitness image unavailable",
  ...props
}: ResilientImageProps) {
  const [hasError, setHasError] = useState(false);
  const FallbackIcon = fallbackIcon === "gym" ? Dumbbell : ImageOff;

  return (
    <>
      {hasError ? (
        <div
          aria-label={fallbackLabel}
          className="absolute inset-0 grid place-items-center bg-charcoal text-fog"
          role="img"
        >
          <div className="grid justify-items-center gap-3 px-6 text-center">
            <FallbackIcon aria-hidden="true" className="size-10 text-aloe" />
            <span className="max-w-56 text-sm font-semibold">{fallbackLabel}</span>
          </div>
        </div>
      ) : null}
      <Image
        alt={hasError ? "" : alt}
        aria-hidden={hasError || undefined}
        className={`transition-opacity duration-300 motion-reduce:transition-none ${
          hasError ? "opacity-0" : "opacity-100"
        } ${className}`}
        onError={() => setHasError(true)}
        {...props}
      />
    </>
  );
}
