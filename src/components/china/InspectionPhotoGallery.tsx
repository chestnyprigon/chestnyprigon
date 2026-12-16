"use client";

import Image from "next/image";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import type { ChinaInspectionSummary } from "@/lib/china/types";
import styles from "./InspectionPhotoGallery.module.css";

type Photo = NonNullable<ChinaInspectionSummary["reviewed_report_ru"]>["evidencePhotos"][number];

function PhotoSection({ title, photos }: { title: string; photos: Photo[] }) {
  const [active, setActive] = useState(0);
  const touchX = useRef<number | null>(null);
  const select = (index: number) => setActive((index + photos.length) % photos.length);
  const onTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    touchX.current = event.changedTouches[0]?.clientX ?? null;
  };
  const onTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchX.current;
    const end = event.changedTouches[0]?.clientX;
    touchX.current = null;
    if (start == null || end == null || Math.abs(end - start) < 40) return;
    select(active + (end < start ? 1 : -1));
  };

  return (
    <details className={styles.section}>
      <summary>
        <span>{title}<small>{photos.length} фото</small></span>
        <ChevronDown size={17} aria-hidden="true" />
      </summary>
      <div className={styles.gallery}>
        <div className={styles.hero} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <a href={photos[active]?.url} target="_blank" rel="noreferrer" aria-label="Открыть фотографию в полном размере">
            <Image src={photos[active]!.url} alt={`${title}, фото ${active + 1}`} width={960} height={640} unoptimized priority={false} />
          </a>
          {photos.length > 1 ? (
            <>
              <button type="button" className={`${styles.arrow} ${styles.previous}`} onClick={() => select(active - 1)} aria-label="Предыдущее фото"><ChevronLeft size={21} /></button>
              <button type="button" className={`${styles.arrow} ${styles.next}`} onClick={() => select(active + 1)} aria-label="Следующее фото"><ChevronRight size={21} /></button>
              <span className={styles.counter}>{active + 1} / {photos.length}</span>
            </>
          ) : null}
        </div>
        {photos.length > 1 ? (
          <div className={styles.thumbnails} aria-label={`Миниатюры: ${title}`}>
            {photos.map((photo, index) => (
              <button type="button" key={`${photo.url}-${index}`} onClick={() => select(index)} aria-label={`Показать фото ${index + 1}`} aria-current={active === index ? "true" : undefined}>
                <Image src={photo.url} alt="" width={112} height={76} unoptimized />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </details>
  );
}

export function InspectionPhotoGallery({ photos }: { photos: Photo[] }) {
  if (!photos.length) return null;
  const groups = new Map<string, Photo[]>();
  for (const photo of photos) {
    const group = groups.get(photo.category) || [];
    group.push(photo);
    groups.set(photo.category, group);
  }
  return (
    <details className={styles.root}>
      <summary className={styles.rootSummary}>
        <span><b>Фотографии замечаний</b><small>{photos.length} фото в отчёте</small></span>
        <ChevronDown size={19} aria-hidden="true" />
      </summary>
      <div className={styles.sections}>
        {[...groups.entries()].map(([title, items]) => <PhotoSection key={title} title={title} photos={items} />)}
      </div>
    </details>
  );
}
