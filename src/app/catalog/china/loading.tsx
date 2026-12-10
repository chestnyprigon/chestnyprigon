import { CatalogNavigation } from "@/components/mobile-de/CatalogNavigation";
import styles from "@/components/mobile-de/MobileDeCatalog.module.css";

export default function ChinaCatalogLoading() {
  return <main className={styles.page} aria-busy="true">
    <CatalogNavigation active="china" />
    <section className={styles.hero}><div><p className={styles.eyebrow}>КАТАЛОГ АВТОМОБИЛЕЙ · КИТАЙ</p><h1>Автомобили<br />из Китая</h1><p role="status">Загружаем сохранённые объявления…</p></div></section>
  </main>;
}
