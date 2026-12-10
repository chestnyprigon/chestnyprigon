"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import styles from "./ChinaCatalogImage.module.css";

export function ChinaCatalogImage({ src, alt, className, eager = false }: { src: string | null; alt: string; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className={`${styles.fallback} ${className || ""}`} role="img" aria-label={alt}>Фотография временно недоступна</span>;
  return <img className={className} src={src} alt={alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}
