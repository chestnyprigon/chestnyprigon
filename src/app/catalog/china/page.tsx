import { priceKey } from "@/lib/china/turnkey-pricing";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CarFront, Gauge } from "lucide-react";
import {
  CatalogNavigation,
  CatalogDirections,
} from "@/components/mobile-de/CatalogNavigation";
import { MobileDeFilterPanel } from "@/components/mobile-de/MobileDeFilterPanel";
import { ChinaCatalogImage } from "@/components/china/ChinaCatalogImage";
import { ChinaCatalogTurnkeyPrice } from "@/components/china/ChinaCatalogTurnkeyPrices";
import { ChinaFilterForm } from "./ChinaFilterForm";
import europeStyles from "@/components/mobile-de/MobileDeCatalog.module.css";
import { ChinaSortControl } from "./ChinaSortControl";
import {
  formatKm,
  getChinaCatalogFacets,
  getChinaCatalogPage,
} from "@/lib/china/catalog";
import { readCalculationPreference } from "@/lib/pricing/country-preference";
import type { ChinaCatalogListing } from "@/lib/china/types";
import styles from "./china.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Каталог автомобилей из Китая — Честный пригон",
  description:
    "Автомобили из Китая с фотографиями, комплектацией и расчётом доставки.",
  robots: { index: false, follow: false },
};

import {
  parseParams,
  SORTS,
  type PageFilters,
  type SearchParams,
} from "@/lib/china/filters";
function queryFor(
  filters: PageFilters,
  page: number,
  destination?: "by" | "ru",
  currency?: "USD" | "BYN" | "RUB" | "EUR",
) {
  const params = new URLSearchParams();
  const entries: Array<[string, string | number | undefined]> = [
    ["brand", filters.brand],
    ["model", filters.model],
    ["year_min", filters.registrationYearMin],
    ["year_max", filters.registrationYearMax],
    ["mileage_min", filters.mileageMin],
    ["mileage_max", filters.mileageMax],
    ["engine_min", filters.displacementMin],
    ["engine_max", filters.displacementMax],
    ["power_min", filters.powerMinHp],
    ["power_max", filters.powerMaxHp],
    ["price_min", filters.priceMin],
    ["price_max", filters.priceMax],
    ["fuel", filters.fuel],
    ["transmission", filters.transmission],
    ["drive", filters.drive],
    ["body_type", filters.bodyType],
    ["inspection", filters.inspectionReport],
    ["sort", filters.sort],
  ];
  for (const [key, value] of entries)
    if (
      value !== undefined &&
      value !== "" &&
      !(
        (key === "q" ||
          key === "brand" ||
          key === "model" ||
          key === "fuel" ||
          key === "transmission" ||
          key === "drive" ||
          key === "body_type" ||
          key === "price_class") &&
        value === ""
      )
    )
      params.set(key, String(value));
  if (page > 1) params.set("page", String(page));
  if (destination) params.set("destination", destination);
  if (currency) params.set("currency", currency);
  return `/catalog/china?${params.toString()}`;
}

function CatalogCard({
  car,
  returnTo,
  eager = false,
  currency,
  destination,
}: {
  car: ChinaCatalogListing;
  returnTo: string;
  eager?: boolean;
  currency: "USD" | "BYN" | "RUB" | "EUR";
  destination: "by" | "ru";
}) {
  const title = car.title_latin || car.model_name_latin || "China vehicle";
  const detailHref = `/catalog/china/${encodeURIComponent(car.sku_id)}?destination=${destination}&currency=${currency}&returnTo=${encodeURIComponent(returnTo)}`;
  const engine = car.displacement_cc
    ? `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(car.displacement_cc / 1000)} л`
    : null;
  const power = car.power_hp
    ? `${car.power_hp} л. с.`
    : car.power_kw
      ? `${car.power_kw} кВт`
      : null;
  return (
    <article className={`${styles.card} result-car`}>
      <Link
        prefetch={false}
        href={detailHref}
        className={`${styles.cardImage} result-car-media`}
        aria-label={`Открыть ${title}`}
      >
        <ChinaCatalogImage
          src={car.main_photo_url}
          fallbackSrcs={car.gallery_photo_urls}
          alt={title}
          eager={eager}
        />
      </Link>
      <div className="result-car-body">
        <div className={styles.cardMeta}>
          {car.brand_en || car.brand_ru}
          {car.city_ru ? ` · ${car.city_ru}` : ""}
        </div>
        <h2>
          <Link prefetch={false} className={styles.cardTitle} href={detailHref}>
            {title}
          </Link>
        </h2>
        {car.trim_en ? (
          <h3 className={styles.cardTrim}>{car.trim_en}</h3>
        ) : null}
        <div className="result-specs">
          {car.registration_year ? (
            <span>
              <CarFront aria-hidden="true" />
              {car.registration_year}
            </span>
          ) : null}
          {car.mileage_km != null ? (
            <span>
              <Gauge aria-hidden="true" />
              {formatKm(car.mileage_km)}
            </span>
          ) : null}
          {engine ? <span>{engine}</span> : null}
          {power ? <span>{power}</span> : null}
          {car.fuel_ru ? <span>{car.fuel_ru}</span> : null}
          {car.transmission_ru ? <span>{car.transmission_ru}</span> : null}
          {car.drive_ru ? <span>{car.drive_ru}</span> : null}
        </div>
        <footer>
          <ChinaCatalogTurnkeyPrice
            offer={car.offer}
            destination={destination}
            currency={currency}
          />
        </footer>
      </div>
    </article>
  );
}

export default async function ChinaCatalogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const rawSearchParams = await searchParams;
  const { filters, errors } = parseParams(rawSearchParams);
  const preference = await readCalculationPreference(rawSearchParams);
  const catalogFilters = {
    ...filters,
    priceKey: priceKey(preference.destination, preference.currency),
  };
  const preservedSortParams = Object.entries(rawSearchParams).reduce<
    Array<[string, string]>
  >((items, [key, value]) => {
    if (
      key !== "q" &&
      key !== "price_class" &&
      key !== "sort" &&
      key !== "page" &&
      typeof value === "string" &&
      value.length > 0
    )
      items.push([key, value]);
    return items;
  }, []);
  const result = errors.length
    ? {
        items: [],
        total: 0,
        page: 1,
        pageSize: 24,
        facets: await getChinaCatalogFacets(filters.brand),
      }
    : await getChinaCatalogPage(catalogFilters);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const resetHref = `/catalog/china?destination=${preference.destination}&currency=${preference.currency}`;

  return (
    <main className={europeStyles.page}>
      <CatalogNavigation active="china" />
      <section className={europeStyles.europeIntro}>
        <div className={europeStyles.europeIntroCopy}>
          <Link href="/">
            <ArrowLeft size={16} />
            На главную
          </Link>
          <p className={europeStyles.europeIntroKicker}>
            <span />
            Каталог автомобилей из Китая
          </p>
          <h1>
            Автомобили
            <br />
            из Китая
          </h1>
          <p>
            Фотографии, комплектации и предварительный расчёт доставки до Минска
            или Москвы.
          </p>
        </div>
        <div className={europeStyles.europeIntroStat}>
          <strong>
            {result.facets.ranges.count.toLocaleString("ru-RU")} авто
          </strong>
          <span>доступны в каталоге</span>
        </div>
      </section>
      <CatalogDirections active="china" preserveScroll />
      <div className={europeStyles.layout}>
        <MobileDeFilterPanel>
          <ChinaFilterForm
            key={JSON.stringify(catalogFilters)}
            resetHref={resetHref}
            initial={result.facets}
            filters={filters}
            total={result.total}
          >
            <input
              type="hidden"
              name="destination"
              value={preference.destination}
            />
            <input type="hidden" name="currency" value={preference.currency} />
            <input type="hidden" name="sort" value={filters.sort} />

            <div className={europeStyles.rangeGroups}>
              <div className={europeStyles.rangePair}>
                <label className={europeStyles.field}>
                  <span>Год от</span>
                  <input
                    type="number"
                    name="year_min"
                    min="2023"
                    max="2025"
                    defaultValue={filters.registrationYearMin}
                  />
                </label>
                <label className={europeStyles.field}>
                  <span>до</span>
                  <input
                    type="number"
                    name="year_max"
                    min="2023"
                    max="2025"
                    defaultValue={filters.registrationYearMax}
                  />
                </label>
              </div>
              <div className={europeStyles.rangePair}>
                <label className={europeStyles.field}>
                  <span>Пробег от, км</span>
                  <input
                    type="number"
                    name="mileage_min"
                    min="0"
                    max="150000"
                    defaultValue={filters.mileageMin}
                  />
                </label>
                <label className={europeStyles.field}>
                  <span>до</span>
                  <input
                    type="number"
                    name="mileage_max"
                    min="0"
                    max="150000"
                    defaultValue={filters.mileageMax}
                  />
                </label>
              </div>
              <div className={europeStyles.rangePair}>
                <label className={europeStyles.field}>
                  <span>Объём от, см³</span>
                  <input
                    type="number"
                    name="engine_min"
                    disabled={filters.fuel === "Электромобиль"}
                    min="0"
                    max="10000"
                    defaultValue={filters.displacementMin || ""}
                  />
                </label>
                <label className={europeStyles.field}>
                  <span>до</span>
                  <input
                    type="number"
                    name="engine_max"
                    disabled={filters.fuel === "Электромобиль"}
                    min="0"
                    max="10000"
                    defaultValue={
                      filters.displacementMax === 10000
                        ? ""
                        : filters.displacementMax
                    }
                  />
                </label>
              </div>
              <div className={europeStyles.rangePair}>
                <label className={europeStyles.field}>
                  <span>Мощность от, л. с.</span>
                  <input
                    type="number"
                    name="power_min"
                    min="0"
                    max="5000"
                    defaultValue={filters.powerMinHp || ""}
                  />
                </label>
                <label className={europeStyles.field}>
                  <span>до</span>
                  <input
                    type="number"
                    name="power_max"
                    min="0"
                    max="5000"
                    defaultValue={
                      filters.powerMaxHp === 5000 ? "" : filters.powerMaxHp
                    }
                  />
                </label>
              </div>
              <div className={europeStyles.rangePair}>
                <label className={europeStyles.field}>
                  <span>Цена от, {preference.currency}</span>
                  <input
                    type="number"
                    name="price_min"
                    min="0"
                    defaultValue={filters.priceMin || ""}
                  />
                </label>
                <label className={europeStyles.field}>
                  <span>до, {preference.currency}</span>
                  <input
                    type="number"
                    name="price_max"
                    min="0"
                    max="2000000000"
                    defaultValue={
                      filters.priceMax === 2_000_000_000 ? "" : filters.priceMax
                    }
                  />
                </label>
              </div>
            </div>
            {errors.length ? (
              <div className={styles.message} role="alert">
                <strong>Проверьте фильтры</strong>
                <p>{errors.join(" ")}</p>
              </div>
            ) : null}
          </ChinaFilterForm>
        </MobileDeFilterPanel>
        <section
          className={`${europeStyles.results} ${styles.listingAnchor}`}
          id="china-listings"
        >
          <div
            className={`${europeStyles.resultsHeading} ${styles.resultsSummary}`}
          >
            <div>
              <h2>Автомобили из Китая</h2>
              <small>
                {result.total.toLocaleString("ru-RU")} предложений · страница{" "}
                {result.page} / {totalPages}
              </small>
            </div>
            <ChinaSortControl
              className={styles.sortControl ?? ""}
              selected={filters.sort}
              options={SORTS}
              preservedParams={preservedSortParams}
            />
          </div>
          {errors.length ? null : result.items.length ? (
            <div className={europeStyles.cards}>
              {result.items.map((car, index) => (
                <CatalogCard
                  key={car.sku_id}
                  car={car}
                  returnTo={queryFor(
                    filters,
                    filters.page,
                    preference.destination,
                    preference.currency,
                  )}
                  currency={preference.currency}
                  destination={preference.destination}
                  eager={index < 3}
                />
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <strong>Нет автомобилей по выбранным параметрам</strong>
              <span>Измените фильтры или сбросьте их.</span>
            </div>
          )}
          {totalPages > 1 ? (
            <nav className={styles.nextPage} aria-label="Страницы каталога">
              {filters.page > 1 ? (
                <Link
                  prefetch={false}
                  href={`${queryFor(filters, filters.page - 1, preference.destination, preference.currency)}#china-listings`}
                >
                  ← Назад
                </Link>
              ) : (
                <span />
              )}
              <span>
                Страница {filters.page} из {totalPages}
              </span>
              {filters.page < totalPages ? (
                <Link
                  prefetch={false}
                  href={`${queryFor(filters, filters.page + 1, preference.destination, preference.currency)}#china-listings`}
                >
                  Следующая страница <b>→</b>
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </section>
      </div>
      <footer className={styles.footer}>
        <span>
          Цены показаны в выбранной валюте по официальному курсу. Итоговая
          стоимость зависит от доставки и оформления.
        </span>
        <span>Наличие и цену проверяем перед покупкой.</span>
      </footer>
    </main>
  );
}
