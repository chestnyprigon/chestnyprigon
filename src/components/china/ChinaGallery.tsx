"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { X } from "lucide-react";
import type { ChinaGalleryPhoto } from "@/lib/china/types";
import styles from "./ChinaGallery.module.css";

export function ChinaGallery({ photos, title }: { photos: ChinaGalleryPhoto[]; title: string }) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const list = photos.length ? [...photos].sort((a,b) => Number(b.is_main)-Number(a.is_main) || a.position-b.position) : [];
  const move = (delta: number) => setActive((value) => (value + delta + list.length) % list.length);
  const beginSwipe = (event: TouchEvent) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; };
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
      if (event.key === "ArrowRight" && list.length > 1) setActive((value) => (value + 1) % list.length);
      if (event.key === "ArrowLeft" && list.length > 1) setActive((value) => (value - 1 + list.length) % list.length);
    };
    window.addEventListener("keydown",keydown);
    return () => { document.body.style.overflow=previous; window.removeEventListener("keydown",keydown); };
  },[lightbox,list.length]);
  if (!list.length) return <div className={styles.empty}>Фотографии автомобиля пока недоступны</div>;
  const photo = (index: number, full = false) => <img src={list[index].photo_url} alt={`${title} — фото ${index+1}`} loading={full || index === active ? "eager" : "lazy"} referrerPolicy="no-referrer" />;
  return <div className={styles.gallery}>
    <div className={styles.main} onTouchStart={beginSwipe} onTouchEnd={endSwipe}>{photo(active)}<button type="button" onClick={() => setLightbox(true)} aria-label="Открыть фото на весь экран">Увеличить</button></div>
    <div className={styles.thumbnails}>{list.map((item,index)=><button type="button" key={`${item.position}-${item.photo_url}`} aria-pressed={index===active} aria-label={`Показать фото ${index+1}`} onClick={() => setActive(index)}>{photo(index)}</button>)}</div>
    {lightbox ? <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={`Фотографии ${title}`} onTouchStart={beginSwipe} onTouchEnd={endSwipe}><button type="button" className={styles.close} onClick={() => setLightbox(false)} aria-label="Закрыть"><X /></button>{photo(active,true)}</div> : null}
  </div>;
}
