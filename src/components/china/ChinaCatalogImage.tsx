"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { CarFront } from "lucide-react";
import styles from "./ChinaCatalogImage.module.css";

export function ChinaCatalogImage({
  src,
  fallbackSrcs = [],
  alt,
  className,
  eager = false,
}: {
  src: string | null;
  fallbackSrcs?: string[];
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const sources = [
    ...new Set(
      [src, ...fallbackSrcs].filter((url): url is string => Boolean(url)),
    ),
  ];
  const sourceKey = sources.join("\u0000");
  if (!sources.length)
    return (
      <span
        className={`${styles.fallback} ${className || ""}`}
        role="img"
        aria-label={`${alt} — изображение недоступно`}
      >
        <CarFront aria-hidden="true" />
      </span>
    );

  return (
    <ImageSequence
      key={sourceKey}
      sources={sources}
      alt={alt}
      className={className}
      eager={eager}
    />
  );
}

function ImageSequence({
  sources,
  alt,
  className,
  eager,
}: {
  sources: string[];
  alt: string;
  className?: string;
  eager: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const current = sources[attempt];

  if (!current)
    return (
      <span
        className={`${styles.fallback} ${className || ""}`}
        role="img"
        aria-label={`${alt} — изображение недоступно`}
      >
        <CarFront aria-hidden="true" />
      </span>
    );

  return (
    <img
      className={className}
      key={current}
      ref={(image) => {
        if (image?.complete && !image.naturalWidth)
          setAttempt((index) => (index === attempt ? index + 1 : index));
      }}
      src={current}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() =>
        setAttempt((index) => (index === attempt ? index + 1 : index))
      }
    />
  );
}
