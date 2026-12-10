import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogNavigation } from "@/components/mobile-de/CatalogNavigation";
import { ChinaGallery } from "@/components/china/ChinaGallery";
import { ChinaInquiry } from "@/components/china/ChinaInquiry";
import { ChinaPriceCalculator } from "@/components/china/ChinaPriceCalculator";
import { formatKm, getChinaCatalogListing } from "@/lib/china/catalog";
import { readCalculationPreference } from "@/lib/pricing/country-preference";
import { formatChinaDisplayPrice, getChinaPriceRate } from "@/lib/china/display-price";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import styles from "./detail.module.css";
import catalogStyles from "@/components/mobile-de/MobileDeCatalog.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Автомобиль из Китая — Честный пригон", robots: { index: false, follow: false } };

const shown = (value: unknown) => value == null || value === "" ? "—" : String(value);
const inspectionLabel: Record<string, string> = {
  detailed_dongchedi_report: "Подробный отчёт осмотра доступен",
  detailed_third_party_report: "Подробный отчёт осмотра не предоставлен",
  no_detailed_report: "Подробный отчёт осмотра не предоставлен",
  partial_report_available: "Подробный отчёт осмотра не предоставлен",
  source_check_available: "Подробный отчёт осмотра не предоставлен",
  opaque_or_unrecognized: "Подробный отчёт осмотра не предоставлен",
};

function Specs({ car }: { car: ChinaCatalogDetail }) {
  const rows: Array<[string, unknown]> = [
    ["Марка", car.brand_ru], ["Модель", car.model_name_latin], ["Первая регистрация", car.registration_year],
    ["Пробег", formatKm(car.mileage_km)], ["Тип двигателя", car.fuel_ru], ["Рабочий объём", car.displacement_cc ? `${car.displacement_cc} см³` : null],
    ["Мощность", car.power_hp ? `${car.power_hp} л. с.` : car.power_kw ? `${car.power_kw} кВт` : null],
    ["Коробка передач", car.transmission_ru], ["Привод", car.drive_ru], ["Кузов", car.body_ru],
    ["Мест", car.seats], ["Запас хода", car.range_km ? `${car.range_km} км` : null], ["Город", car.city_ru],
  ];
  return <dl className={styles.specs}>{rows.filter(([, value]) => value != null && value !== "").map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{shown(value)}</dd></div>)}</dl>;
}

function Options({ car }: { car: ChinaCatalogDetail }) {
  if (!car.trim_options.length) return <p className={styles.muted}>Комплектация не указана.</p>;
  const grouped = car.trim_options.reduce((result, item) => {
    const category = item.category_ru || "Другое";
    const items = result.get(category) || [];
    items.push(item);
    result.set(category, items);
    return result;
  }, new Map<string, ChinaCatalogDetail["trim_options"]>());
  return <div className={styles.optionGroups}>{Array.from(grouped, ([category, items]) => <details key={category}>
    <summary>{category} · {items.length}</summary>
    <ul>{items.map((item, index) => <li key={`${item.option_name}-${index}`}><span>{item.option_name}</span>{item.value_ru ? <b>{item.value_ru}</b> : null}</li>)}</ul>
  </details>)}</div>;
}

export default async function ChinaListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!/^\d{1,24}$/.test(id)) notFound();
  const requestedReturn = search.returnTo;
  const returnTo = typeof requestedReturn === "string" && /^\/catalog\/china(?:\?[^#]*)?$/.test(requestedReturn)
    ? requestedReturn : "/catalog/china";
  const car = await getChinaCatalogListing(id);
  if (!car) notFound();
  const preference = await readCalculationPreference(search);
  const priceRate = await getChinaPriceRate(preference.destination, preference.currency);
  const displayPrice = formatChinaDisplayPrice(car.price_cny, priceRate?.factor, preference.currency);
  const title = car.title_latin || [car.brand_en, car.model_name_latin].filter(Boolean).join(" ") || "China vehicle";
  const inspection = car.inspection;
  const reportStatus = inspection?.report_status || car.inspection_report_status;
  const reportLabel = inspectionLabel[reportStatus] || "Подробный отчёт осмотра не предоставлен";
  const displayTags = car.tags.flatMap((tag) => {
    let label = tag.translation_ru;
    if (/оценка проверки|балл проверки|inspection score|dongchedi score/i.test(label)) return [];
    if (/\bCNY\b/i.test(label)) {
      if (!priceRate) return [];
      label = label.replace(/([\d,]+(?:\s[\d,]+)*(?:\.\d+)?)\s*CNY/gi, (_match, raw: string) => {
        const amount = Number(raw.replace(/[\s,]/g, "")) * priceRate.factor;
        return new Intl.NumberFormat("ru-RU", { style: "currency", currency: preference.currency, maximumFractionDigits: 0 }).format(amount);
      });
    }
    return [{ ...tag, translation_ru: label }];
  });

  return <main className={catalogStyles.page}>
    <CatalogNavigation active="china" />
    <div className={styles.wrap}>
      <div className={styles.back}><Link href={returnTo}>← Вернуться к результатам</Link></div>
      <div className={styles.title}><p>АВТОМОБИЛЬ ИЗ КИТАЯ · DONGCHEDI</p><h1>{title}</h1>{car.trim_en ? <span>{car.trim_en}</span> : null}</div>
      <div className={styles.columns}>
        <div className={styles.mainColumn}>
          <section className={styles.media}><ChinaGallery photos={car.photos} title={title} /></section>
          {displayTags.length ? <section className={styles.panel}><h2>Особенности объявления</h2><div className={styles.tags}>{displayTags.map((tag, index) => <span key={`${tag.category}-${index}`}>{tag.translation_ru}</span>)}</div></section> : null}
        </div>
        <aside className={styles.details}>
          <section className={`${styles.panel} ${styles.pricePanel}`}><div className={styles.sourceRow}><span>ИСТОЧНИК · DONGCHEDI</span><a href={car.source_url} target="_blank" rel="noreferrer">Объявление ↗</a></div><h2 className={styles.priceTitle}>{title}</h2>{car.trim_en ? <p className={styles.trim}>{car.trim_en}</p> : null}<ChinaPriceCalculator skuId={car.sku_id} initialDestination={preference.destination} initialCurrency={preference.currency} /><ChinaInquiry car={{ sku_id: car.sku_id, registration_year: car.registration_year, mileage_km: car.mileage_km, source_url: car.source_url, price_cny: car.price_cny, price_type_ru: car.price_type_ru }} title={title} currency={preference.currency} destination={preference.destination} displayPrice={displayPrice} /></section>
          <section className={styles.panel}><h2>Характеристики автомобиля</h2><Specs car={car} /></section>
          <section className={styles.panel}><h2>Комплектация и опции</h2>{car.trim_en ? <p className={styles.trim}>Комплектация: <b>{car.trim_en}</b></p> : null}<Options car={car} /></section>
          <section className={styles.panel}><h2>Осмотр и состояние</h2><div className={styles.reportState}><b>{reportLabel}</b>{inspection?.has_defect_imgs_evidence || car.has_defect_imgs_evidence ? <span className={styles.finding}>Есть фото замечаний</span> : null}</div></section>
        </aside>
      </div>
      <footer className={styles.source}><a href={car.source_url} target="_blank" rel="noreferrer">Открыть объявление на Dongchedi ↗</a></footer>
    </div>
  </main>;
}
