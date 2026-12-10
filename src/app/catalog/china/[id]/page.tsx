import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogNavigation, CatalogDirections } from "@/components/mobile-de/CatalogNavigation";
import { ChinaGallery } from "@/components/china/ChinaGallery";
import { ChinaInquiry } from "@/components/china/ChinaInquiry";
import { ChinaPriceCalculator } from "@/components/china/ChinaPriceCalculator";
import { formatCny, formatKm, getChinaCatalogListing } from "@/lib/china/catalog";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import styles from "./detail.module.css";
import catalogStyles from "@/components/mobile-de/MobileDeCatalog.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Автомобиль из Китая — Честный пригон", robots: { index: false, follow: false } };

const shown = (value: unknown) => value == null || value === "" ? "—" : String(value);
const inspectionLabel: Record<string, string> = {
  detailed_dongchedi_report: "Полный отчёт Dongchedi доступен",
  detailed_third_party_report: "Есть отдельные сведения сторонней проверки, полного отчёта нет",
  no_detailed_report: "Полный отчёт осмотра не предоставлен",
  partial_report_available: "Есть частичные сведения об осмотре, полного отчёта нет",
  source_check_available: "Источник показывает отдельные сведения проверки, полного отчёта нет",
  opaque_or_unrecognized: "Формат сведений об осмотре не удалось определить",
};

function Specs({ car }: { car: ChinaCatalogDetail }) {
  const rows: Array<[string, unknown]> = [
    ["Марка", car.brand_ru], ["Модель", car.model_name_latin], ["Первая регистрация", car.registration_year],
    ["Пробег", formatKm(car.mileage_km)], ["Тип двигателя", car.fuel_ru], ["Рабочий объём", car.displacement_cc ? `${car.displacement_cc} см³` : null],
    ["Мощность", car.power_hp ? `${car.power_hp} л. с.` : car.power_kw ? `${car.power_kw} кВт` : null],
    ["Коробка передач", car.transmission_ru], ["Привод", car.drive_ru], ["Кузов", car.body_ru],
    ["Мест", car.seats], ["Запас хода по данным источника", car.range_km ? `${car.range_km} км` : null], ["Город", car.city_ru],
  ];
  return <dl className={styles.specs}>{rows.filter(([, value]) => value != null && value !== "").map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{shown(value)}</dd></div>)}</dl>;
}

function Options({ car }: { car: ChinaCatalogDetail }) {
  if (!car.trim_options.length) return <p className={styles.muted}>Справочник оснащения для этой модели и комплектации пока не сопоставлен.</p>;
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
  const title = car.title_latin || [car.brand_en, car.model_name_latin].filter(Boolean).join(" ") || "China vehicle";
  const checkedAt = car.source_last_checked_at || car.source_checked_at;
  const inspection = car.inspection;
  const reportStatus = inspection?.report_status || car.inspection_report_status;
  const reportLabel = inspectionLabel[reportStatus] || inspection?.display_label_ru || car.inspection_display_label || "Статус осмотра не указан";

  return <main className={catalogStyles.page}>
    <CatalogNavigation active="china" />
    <section className={catalogStyles.hero}>
      <div><p className={catalogStyles.eyebrow}>КАТАЛОГ АВТОМОБИЛЕЙ · КИТАЙ · {car.sku_id}</p><h1>{title}</h1><p>{[car.brand_ru, car.city_ru, car.registration_year ? `регистрация ${car.registration_year}` : null, formatKm(car.mileage_km)].filter(Boolean).join(" · ")}</p></div>
      <aside className={catalogStyles.heroNote}><span>ОСНОВНАЯ ЦЕНА ИСТОЧНИКА · CNY</span><strong>{formatCny(car.price_cny)}</strong><small>{car.price_type_ru || "Полная цена объявления"}. Не включает перевозку, пошлины и оформление.</small>{car.has_finance_offer ? <small>В объявлении также есть отдельное предложение финансирования.</small> : null}</aside>
    </section>
    <CatalogDirections active="china" />
    <div className={styles.wrap}>
      <div className={styles.back}><Link href={returnTo}>← Вернуться к результатам</Link><span>Данные источника обновляются отдельно; наличие и цена требуют подтверждения.</span></div>
      <div className={styles.columns}>
        <section className={styles.media}><ChinaGallery photos={car.photos} title={title} /><p className={styles.mediaNote}>Фотографии предоставлены источником объявления.</p></section>
        <aside className={styles.details}>
          <section className={styles.panel}><ChinaPriceCalculator car={car} /><h2>Характеристики автомобиля</h2><Specs car={car} /><ChinaInquiry car={car} title={title} /></section>
          <section className={styles.panel}><h2>Комплектация и опции</h2><p className={styles.note}>Здесь показаны справочные заводские характеристики сопоставленной комплектации. Они не подтверждают наличие каждой опции на конкретном подержанном автомобиле.</p>{car.trim_en ? <p className={styles.trim}>Комплектация источника: <b>{car.trim_en}</b>{car.trim_match_status ? <small> · сопоставление: {car.trim_match_status}</small> : null}</p> : null}<Options car={car} /></section>
          <section className={styles.panel}><h2>Осмотр и состояние</h2><div className={styles.reportState}><b>{reportLabel}</b>{inspection?.source_provider && inspection.source_provider !== "none" ? <span>Источник отчёта: {inspection.source_provider}</span> : null}{inspection?.report_date_raw ? <span>Дата отчёта: {inspection.report_date_raw}</span> : null}{inspection?.has_defect_imgs_evidence || car.has_defect_imgs_evidence ? <span className={styles.finding}>Источник содержит отдельные фото замечаний</span> : null}</div><p className={styles.note}>{inspection?.source_notice_ru || "Отсутствие подробного отчёта не означает, что автомобиль не имеет повреждений. Данные осмотра источника не являются независимой оценкой."}</p></section>
        </aside>
      </div>
      {car.tags.length ? <section className={styles.panel}><h2>Метки объявления</h2><div className={styles.tags}>{car.tags.map((tag, index) => <span key={`${tag.category}-${index}`}>{tag.translation_ru}</span>)}</div><p className={styles.muted}>Это формулировки источника или продавца, а не независимое подтверждение характеристик.</p></section> : null}
      <footer className={styles.source}><span>Источник: Dongchedi · ID {car.sku_id}{checkedAt ? ` · проверено ${new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(checkedAt))} UTC` : ""}</span><a href={car.source_url} target="_blank" rel="noreferrer">Открыть объявление у источника ↗</a></footer>
    </div>
  </main>;
}
