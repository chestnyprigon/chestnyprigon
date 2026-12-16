import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { CatalogNavigation } from "@/components/mobile-de/CatalogNavigation";
import { ChinaGallery } from "@/components/china/ChinaGallery";
import { ChinaInquiry } from "@/components/china/ChinaInquiry";
import { ChinaPriceCalculator } from "@/components/china/ChinaPriceCalculator";
import { formatKm, getChinaCatalogListing } from "@/lib/china/catalog";
import { readCalculationPreference } from "@/lib/pricing/country-preference";
import { getChinaEngineDisplacementCc } from "@/lib/china/engine-displacement";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import styles from "./detail.module.css";
import catalogStyles from "@/components/mobile-de/MobileDeCatalog.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Автомобиль из Китая — Честный пригон",
  robots: { index: false, follow: false },
};

const shown = (value: unknown) =>
  value == null || value === "" ? "—" : String(value);
const inspectionLabel: Record<string, string> = {
  detailed_dongchedi_report: "Подробный отчёт осмотра доступен",
  detailed_third_party_report: "Есть подробный отчёт сторонней организации",
  no_detailed_report: "Подробный отчёт осмотра не предоставлен",
  partial_report_available: "Подробный отчёт осмотра не предоставлен",
  source_check_available: "Подробный отчёт осмотра не предоставлен",
  opaque_or_unrecognized: "Подробный отчёт осмотра не предоставлен",
};

function Specs({ car }: { car: ChinaCatalogDetail }) {
  const engineDisplacement =
    car.fuel_ru === "Электромобиль" ? null : getChinaEngineDisplacementCc(car);
  const rows: Array<[string, unknown]> = [
    ["Первая регистрация", car.registration_year],
    ["Пробег", formatKm(car.mileage_km)],
    [
      "Объём двигателя",
      engineDisplacement
        ? `${engineDisplacement.cc.toLocaleString("ru-RU")} см³`
        : null,
    ],
    [
      "Мощность",
      car.power_hp
        ? `${car.power_hp} л. с.`
        : car.power_kw
          ? `${car.power_kw} кВт`
          : null,
    ],
    ["Топливо", car.fuel_ru],
    ["Коробка передач", car.transmission_ru],
    ["Привод", car.drive_ru],
    ["Кузов", car.body_ru],
    ["Количество мест", car.seats],
    ["Запас хода", car.range_km ? `${car.range_km} км` : null],
    ["Город", car.city_ru],
  ];
  const visibleRows = rows.filter(([, value]) => value != null && value !== "");
  return (
    <>
      <div className="dossier-spec-cards">
        {visibleRows.slice(0, 4).map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{shown(value)}</b>
          </div>
        ))}
      </div>
      <div className="dossier-lines">
        {visibleRows.slice(4).map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{shown(value)}</b>
          </div>
        ))}
      </div>
    </>
  );
}

function Options({ car }: { car: ChinaCatalogDetail }) {
  if (!car.trim_options.length) return null;
  return (
    <div className="dossier-options">
      <details>
        <summary>
          <span>
            <b>Опции автомобиля</b>
            <small>{car.trim_options.length} пунктов</small>
          </span>
          <ChevronDown size={18} />
        </summary>
        <div>
          {car.trim_options.map((item, index) => (
            <article key={`${item.option_name}-${index}`}>
              <span className="equipment-mark">
                <Check size={13} />
              </span>
              <span>
                {item.option_name}
                {item.value_ru ? <small>{item.value_ru}</small> : null}
              </span>
            </article>
          ))}
        </div>
      </details>
    </div>
  );
}

export default async function ChinaListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!/^\d{1,24}$/.test(id)) notFound();
  const requestedReturn = search.returnTo;
  const original =
    typeof requestedReturn === "string" &&
    /^\/catalog\/china(?:\?[^#]*)?$/.test(requestedReturn)
      ? requestedReturn
      : "/catalog/china";
  const car = await getChinaCatalogListing(id);
  if (!car?.offer) notFound();
  const preference = await readCalculationPreference(search);
  const back = new URL(original, "https://chestnyprigon.com");
  if (back.searchParams.get("currency") !== preference.currency) {
    for (const field of ["price_min", "price_max", "page"])
      back.searchParams.delete(field);
  }
  back.searchParams.set("currency", preference.currency);
  back.searchParams.set("destination", preference.destination);
  const returnTo = back.pathname + back.search;
  const title =
    car.title_latin ||
    [car.brand_en, car.model_name_latin].filter(Boolean).join(" ") ||
    "China vehicle";
  const inspection = car.inspection;
  const reportStatus =
    inspection?.report_status || car.inspection_report_status;
  const reportLabel =
    inspectionLabel[reportStatus] || "Подробный отчёт осмотра не предоставлен";
  const report = inspection?.reviewed_report_ru;
  return (
    <main className={catalogStyles.page}>
      <CatalogNavigation active="china" />
      <div className={styles.wrap}>
        <div className={styles.back}>
          <Link href={`${returnTo}#china-listings`}>
            ← Вернуться к результатам
          </Link>
        </div>
        <div className={styles.title}>
          <p>АВТОМОБИЛЬ ИЗ КИТАЯ</p>
          <h1>{title}</h1>
          {car.trim_en ? <span>{car.trim_en}</span> : null}
        </div>
        <div className={styles.columns}>
          <section className={styles.media}>
            <ChinaGallery photos={car.photos} title={title} />
          </section>
          <aside className={`dossier-price ${styles.pricePanel}`}>
            <div className={styles.sourceRow}>
              <span>Источник Dongchedi</span>
              <a href={car.source_url} target="_blank" rel="noreferrer">
                Оригинал ↗
              </a>
            </div>
            <ChinaPriceCalculator
              offer={car.offer}
              destination={preference.destination}
              currency={preference.currency}
            />
            <ChinaInquiry
              car={{
                main_photo_url: car.main_photo_url,
                trim_en: car.trim_en,
                sku_id: car.sku_id,
                registration_year: car.registration_year,
                mileage_km: car.mileage_km,
                source_url: car.source_url,
                price_cny: car.price_cny,
                price_type_ru: car.price_type_ru,
              }}
              title={title}
              currency={preference.currency}
              destination={preference.destination}
              offer={car.offer}
            />
          </aside>
          <div className={styles.mainColumn}>
            <section className="dossier-card">
              <h2>Общие данные</h2>
              <Specs car={car} />
            </section>
            {car.trim_options.length ? (
              <section className="dossier-card">
                <h2>Комплектация и опции</h2>
                {car.trim_en ? (
                  <p className={styles.description}>
                    Комплектация: <b>{car.trim_en}</b>
                  </p>
                ) : null}
                <Options car={car} />
              </section>
            ) : null}
            <section className={styles.panel}>
              <h2>Осмотр и состояние</h2>
              <div className={styles.reportState}>
                <b>{report ? "Подробный отчёт Dongchedi" : reportLabel}</b>
                {inspection?.has_defect_imgs_evidence ||
                car.has_defect_imgs_evidence ? (
                  <span className={styles.finding}>Есть фото замечаний</span>
                ) : null}
              </div>
              {report ? (
                <div className={styles.inspectionReport}>
                  <p className={styles.reportNotice}>{report.sourceNotice}</p>
                  <div className={styles.reportTotals}>
                    {report.date ? <div><span>Дата отчёта</span><b>{report.date}</b></div> : null}
                    {report.totalChecks != null ? <div><span>Проверено пунктов</span><b>{report.totalChecks}</b></div> : null}
                    {report.totalScore != null ? <div><span>Общая оценка</span><b>{report.totalScore} / 10</b></div> : null}
                    <div><span>Замечаний в отчёте</span><b>{report.remarks}</b></div>
                  </div>
                  <h3>Результаты по разделам</h3>
                  <div className={styles.inspectionSections}>
                    {report.sections.map((section) => (
                      <article key={section.name}>
                        <strong>{section.name}</strong>
                        <div>
                          {section.passed != null ? <span>Без замечаний: <b>{section.passed}</b></span> : null}
                          {section.repaired != null && section.repaired > 0 ? <span>Устранено: <b>{section.repaired}</b></span> : null}
                          {section.remarks != null ? <span>Замечания: <b>{section.remarks}</b></span> : null}
                          {section.score != null ? <span>Оценка: <b>{section.score} / 10</b></span> : null}
                        </div>
                      </article>
                    ))}
                  </div>
                  {report.battery ? (
                    <div className={styles.batteryReport}>
                      <h3>Проверка батареи</h3>
                      <p>Оценка состояния: <b>{report.battery.score}%</b></p>
                      {report.battery.categories.map((item) => <span key={item.name}>{item.name}: <b>{item.score}%</b></span>)}
                    </div>
                  ) : null}
                  {report.evidencePhotos.length ? (
                    <>
                      <h3>Фотографии замечаний</h3>
                      <div className={styles.reportPhotos}>
                        {report.evidencePhotos.map((photo, index) => (
                          <a href={photo.url} target="_blank" rel="noreferrer" key={`${photo.url}-${index}`} aria-label={`${photo.category}, фото ${index + 1}`}>
                            <Image src={photo.url} alt={photo.category} width={320} height={220} unoptimized />
                            <span>{photo.category}</span>
                          </a>
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
