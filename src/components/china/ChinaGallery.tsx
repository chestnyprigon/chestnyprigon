"use client";
/* eslint-disable @next/next/no-img-element */
import {
  useCallback,
  useMemo,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
} from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { ChinaGalleryPhoto } from "@/lib/china/types";
import styles from "./ChinaGallery.module.css";

export function ChinaGallery({
  photos,
  title,
}: {
  photos: ChinaGalleryPhoto[];
  title: string;
}) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());
  const failedUrlsRef = useRef<Set<string>>(new Set());
  const touchStartX = useRef<number | null>(null);
  const list = useMemo(
    () =>
      photos.length
        ? [...photos].sort(
            (a, b) =>
              Number(b.is_main) - Number(a.is_main) || a.position - b.position,
          )
        : [],
    [photos],
  );
  const move = useCallback(
    (delta: number) =>
      setActive((value) => {
        for (let i = 1; i <= list.length; i++) {
          const index = (value + delta * i + list.length) % list.length;
          if (!failedUrlsRef.current.has(list[index].photo_url)) return index;
        }
        return value;
      }),
    [list],
  );
  const handleImageError = (url: string) => {
    if (failedUrlsRef.current.has(url)) return;
    const nextFailed = new Set(failedUrlsRef.current);
    nextFailed.add(url);
    failedUrlsRef.current = nextFailed;
    setFailedUrls(nextFailed);
    setActive((current) => {
      if (list[current]?.photo_url !== url) return current;
      const nextAvailable = list.findIndex(
        (item, index) => index !== current && !nextFailed.has(item.photo_url),
      );
      return nextAvailable >= 0 ? nextAvailable : current;
    });
  };
  const beginSwipe = (event: TouchEvent) => {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };
  const endSwipe = (event: TouchEvent) => {
    const start = touchStartX.current;
    const end = event.changedTouches[0]?.clientX;
    touchStartX.current = null;
    if (start === null || end === undefined || list.length < 2) return;
    const distance = end - start;
    if (Math.abs(distance) >= 48) move(distance < 0 ? 1 : -1);
  };
  useEffect(() => {
    if (!lightbox) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowRight" && list.length > 1) move(1);
      if (event.key === "ArrowLeft" && list.length > 1) move(-1);
    };
    window.addEventListener("keydown", keydown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", keydown);
    };
  }, [lightbox, list.length, move]);
  if (!list.length)
    return (
      <div className={styles.empty}>Фотографии автомобиля пока недоступны</div>
    );
  const photo = (index: number, full = false) => {
    const item = list[index];
    if (failedUrls.has(item.photo_url))
      return (
        <span
          className={styles.unavailable}
          role="img"
          aria-label={`${title} — фото недоступно`}
        >
          Фото недоступно
        </span>
      );
    return (
      <img
        src={item.photo_url}
        alt={`${title} — фото ${index + 1}`}
        loading={full || index === active ? "eager" : "lazy"}
        referrerPolicy="no-referrer"
        ref={(image) => {
          if (image?.complete && image.naturalWidth === 0)
            handleImageError(item.photo_url);
        }}
        onError={() => handleImageError(item.photo_url)}
      />
    );
  };
  const allImagesFailed = list.every((item) => failedUrls.has(item.photo_url));
  return (
    <div className={styles.gallery}>
      <div
        className={styles.main}
        onTouchStart={beginSwipe}
        onTouchEnd={endSwipe}
      >
        {allImagesFailed ? (
          <span
            className={styles.unavailable}
            role="img"
            aria-label={`${title} — фотографии недоступны`}
          >
            Фотографии автомобиля временно недоступны
          </span>
        ) : (
          photo(active)
        )}
        {!allImagesFailed ? (
          <>
            <button
              type="button"
              className={styles.enlarge}
              onClick={() => setLightbox(true)}
              aria-label="Открыть фото на весь экран"
            >
              Увеличить
            </button>
            {list.length > 1 ? (
              <div className={styles.webArrows}>
                <button
                  type="button"
                  onClick={() => move(-1)}
                  aria-label="Предыдущее фото"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  onClick={() => move(1)}
                  aria-label="Следующее фото"
                >
                  <ChevronRight />
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
      <div className={styles.thumbnails}>
        {list.map((item, index) =>
          failedUrls.has(item.photo_url) ? null : (
            <button
              type="button"
              key={`${item.position}-${item.photo_url}`}
              aria-pressed={index === active}
              aria-label={`Показать фото ${index + 1}`}
              onClick={() => setActive(index)}
            >
              {photo(index)}
            </button>
          ),
        )}
      </div>
      {lightbox && !allImagesFailed ? (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`Фотографии ${title}`}
          onTouchStart={beginSwipe}
          onTouchEnd={endSwipe}
        >
          <button
            type="button"
            className={styles.close}
            onClick={() => setLightbox(false)}
            aria-label="Закрыть"
          >
            <X />
          </button>
          {photo(active, true)}
        </div>
      ) : null}
    </div>
  );
}
