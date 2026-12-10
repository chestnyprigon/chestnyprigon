import Link from "next/link";
import { CatalogNavigation } from "@/components/mobile-de/CatalogNavigation";
import styles from "@/components/mobile-de/MobileDeCatalog.module.css";

export default function ChinaNotFound() {
  return <main className={styles.page}>
    <CatalogNavigation active="china" />
    <section className={styles.hero}><div><p className={styles.eyebrow}>КАТАЛОГ АВТОМОБИЛЕЙ · КИТАЙ</p><h1>Объявление<br />не найдено</h1><p>Источник мог снять автомобиль с продажи или обновить карточку.</p><Link className={styles.submit} href="/catalog/china">Вернуться к каталогу</Link></div></section>
  </main>;
}
