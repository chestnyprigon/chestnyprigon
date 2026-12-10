"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import styles from "../china.module.css";

export default function ChinaListingError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("China listing detail failed to load", error);
  }, [error]);

  return <main className={styles.page}>
    <section className={styles.loadError} role="alert">
      <span className={styles.eyebrow}>КАТАЛОГ · КИТАЙ</span>
      <h1>Не удалось открыть объявление</h1>
      <p>Данные автомобиля временно недоступны. Повторите загрузку или вернитесь к каталогу.</p>
      <div><button type="button" onClick={() => reset()}><RefreshCw size={16} />Повторить загрузку</button><Link href="/catalog/china"><ArrowLeft size={16} />Каталог Китая</Link></div>
    </section>
  </main>;
}
