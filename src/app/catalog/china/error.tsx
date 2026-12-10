"use client";

import Link from "next/link";
import { useEffect } from "react";
import { CatalogNavigation } from "@/components/mobile-de/CatalogNavigation";
import styles from "@/components/mobile-de/MobileDeCatalog.module.css";

export default function ChinaCatalogError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("China catalogue route failed"); }, []);
  return <main className={styles.page}>
    <CatalogNavigation active="china" />
    <section className={styles.hero}><div className={styles.message} role="alert"><strong>Не удалось загрузить каталог Китая</strong><p>Попробуйте ещё раз. Если проблема повторится, сообщите нам.</p><button className={styles.submit} type="button" onClick={reset}>Повторить загрузку</button><Link className={styles.backLink} href="/">На главную</Link></div></section>
  </main>;
}
