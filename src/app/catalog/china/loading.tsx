import { CatalogNavigation } from "@/components/mobile-de/CatalogNavigation";
import styles from "./china.module.css";

export default function ChinaCatalogLoading() {
  return <main className={styles.page} aria-busy="true" aria-label="Загружаем каталог автомобилей из Китая">
    <CatalogNavigation active="china" />
    <section className={styles.loadState}>
      <span className={styles.eyebrow}>КАТАЛОГ АВТОМОБИЛЕЙ · КИТАЙ</span>
      <h1>Загружаем каталог</h1>
      <p>Получаем актуальные предложения и фотографии автомобилей.</p>
      <div className={styles.loadCards} aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <div key={index}><span /><b /><i /></div>)}</div>
    </section>
  </main>;
}
