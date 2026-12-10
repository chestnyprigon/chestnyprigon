"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { ChinaGalleryPhoto } from "@/lib/china/types";
import styles from "./ChinaGallery.module.css";

export function ChinaGallery({ photos, title }: { photos: ChinaGalleryPhoto[]; title: string }) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const list = photos.length ? [...photos].sort((a,b) => Number(b.is_main)-Number(a.is_main) || a.position-b.position) : [];
  const move = (delta: number) => setActive((value) => (value + delta + list.length) % list.length);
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
    <div className={styles.main}>{photo(active)}<button type="button" onClick={() => setLightbox(true)} aria-label="Открыть фото на весь экран">Увеличить</button></div>
    {list.length > 1 ? <div className={styles.controls}><button type="button" onClick={() => move(-1)} aria-label="Предыдущее фото"><ChevronLeft /></button><span>{active+1} / {list.length}</span><button type="button" onClick={() => move(1)} aria-label="Следующее фото"><ChevronRight /></button></div> : null}
    <div className={styles.thumbnails}>{list.map((item,index)=><button type="button" key={`${item.position}-${item.photo_url}`} aria-pressed={index===active} aria-label={`Показать фото ${index+1}`} onClick={() => setActive(index)}>{photo(index)}</button>)}</div>
    {lightbox ? <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={`Фотографии ${title}`}><button type="button" className={styles.close} onClick={() => setLightbox(false)} aria-label="Закрыть"><X /></button>{photo(active,true)}<div className={styles.controls}><button type="button" onClick={() => move(-1)} aria-label="Предыдущее фото"><ChevronLeft /></button><span>{active+1} / {list.length}</span><button type="button" onClick={() => move(1)} aria-label="Следующее фото"><ChevronRight /></button></div></div> : null}
  </div>;
}
