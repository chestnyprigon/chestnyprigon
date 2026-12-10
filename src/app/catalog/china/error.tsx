"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import styles from "./china.module.css";

export default function ChinaCatalogError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("China catalogue failed to load", error);
  }, [error]);

  return <main className={styles.page}>
    <section className={styles.loadError} role="alert">
      <span className={styles.eyebrow}>КАТАЛОГ · КИТАЙ</span>
      <h1>Не удалось загрузить объявления</h1>
      <p>Каталог временно не получил данные. Повторите загрузку или вернитесь к списку позже.</p>
      <div><button type="button" onClick={() => reset()}><RefreshCw size={16} />Повторить загрузку</button><Link href="/catalog"><ArrowLeft size={16} />Каталог Кореи</Link></div>
    </section>
  </main>;
}
