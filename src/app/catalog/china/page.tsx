import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CarFront, Gauge } from "lucide-react";
import { CatalogNavigation, CatalogDirections } from "@/components/mobile-de/CatalogNavigation";
import { MobileDeFilterPanel } from "@/components/mobile-de/MobileDeFilterPanel";
import { ChinaCatalogImage } from "@/components/china/ChinaCatalogImage";
import { CatalogPrice } from "@/components/catalog/CatalogPrice";
import { ChinaBrandModelFields, ChinaFilterForm } from "./ChinaFilterForm";
import { convertRoundedDisplayPriceBoundToBase } from "@/lib/pricing/catalog-price-filter";
import europeStyles from "@/components/mobile-de/MobileDeCatalog.module.css";
import { ChinaSortControl } from "./ChinaSortControl";
import { formatKm, getChinaCatalogFacets, getChinaCatalogPage } from "@/lib/china/catalog";
import { formatChinaDisplayPrice, getChinaPriceRate } from "@/lib/china/display-price";
import { readCalculationPreference } from "@/lib/pricing/country-preference";
import type { ChinaCatalogFilters, ChinaCatalogListing } from "@/lib/china/types";
import styles from "./china.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Каталог автомобилей из Китая — Честный пригон",
  description: "Автомобили из Китая с фотографиями, комплектацией и расчётом доставки.",
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;
type PageFilters = ChinaCatalogFilters & { page: number };
const SORTS = [["newest","Сначала недавно проверенные"],["price-asc","Сначала дешевле"],["price-desc","Сначала дороже"],["mileage-asc","Сначала с меньшим пробегом"]] as const;
const PRICE_CLASSES = [["fixed_cash_price","Фиксированная полная цена"],["cash_price_negotiable","Цена обсуждается"]] as const;
const INSPECTION_FILTERS = [["with","С полным отчётом Dongchedi"],["without","Без полного отчёта"]] as const;
function parseParams(params: SearchParams): { filters: PageFilters; errors: string[] } {
  const errors: string[] = [];
  const read = (key: string) => {
    const value = params[key];
    if (Array.isArray(value)) { errors.push(`Параметр «${key}» должен быть указан один раз.`); return ""; }
    return value?.trim() || "";
  };
  const integer = (key: string, fallback: number, min: number, max: number) => {
    const value = read(key);
    if (!value) return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) { errors.push(`Проверьте значение фильтра «${key}».`); return fallback; }
    return parsed;
  };
  const sortRaw = read("sort");
  const priceRaw = read("price_class");
  const inspectionRaw = read("inspection");
  const sort = SORTS.some(([value]) => value === sortRaw) ? sortRaw as PageFilters["sort"] : "newest";
  if (sortRaw && sort !== sortRaw) errors.push("Выберите доступную сортировку.");
  const priceClass = PRICE_CLASSES.some(([value]) => value === priceRaw) ? priceRaw as PageFilters["priceClass"] : undefined;
  if (priceRaw && priceClass !== priceRaw) errors.push("Выберите доступный тип основной цены.");
  const inspectionReport = INSPECTION_FILTERS.some(([value]) => value === inspectionRaw) ? inspectionRaw as PageFilters["inspectionReport"] : undefined;
  if (inspectionRaw && inspectionReport !== inspectionRaw) errors.push("Выберите доступный вариант отчёта осмотра.");
  const boundedText = (key: string) => {
    const item = read(key);
    if (item.length > 100 || /[\x00-\x1f]/.test(item)) { errors.push(`Проверьте значение фильтра «${key}».`); return ""; }
    return item;
  };
  const query = boundedText("q");
  const brand = boundedText("brand"), model = boundedText("model");
  const filters: PageFilters = {
    brand, model, query,
    registrationYearMin: integer("year_min", 2023, 1900, 2100),
    registrationYearMax: integer("year_max", 2025, 1900, 2100),
    mileageMin: integer("mileage_min", 0, 0, 1_000_000),
    mileageMax: integer("mileage_max", 150000, 0, 1_000_000),
    displacementMin: integer("engine_min", 0, 0, 10000),
    displacementMax: integer("engine_max", 10000, 0, 10000),
    powerMinHp: integer("power_min", 0, 0, 5000),
    powerMaxHp: integer("power_max", 5000, 0, 5000),
    priceMin: integer("price_min", 0, 0, 2_000_000_000),
    priceMax: integer("price_max", 2_000_000_000, 0, 2_000_000_000),
    fuel: boundedText("fuel"), transmission: boundedText("transmission"), drive: boundedText("drive"), bodyType: boundedText("body_type"),
    priceClass, inspectionReport, sort, page: integer("page", 1, 1, 10_000),
  };
  if (filters.model && !filters.brand) errors.push("Сначала выберите марку, затем модель.");
  if (filters.registrationYearMin! > filters.registrationYearMax!) errors.push("Год «от» не должен превышать год «до».");
  if (filters.mileageMin! > filters.mileageMax!) errors.push("Пробег «от» не должен превышать пробег «до».");
  if (filters.displacementMin! > filters.displacementMax!) errors.push("Объём двигателя «от» не должен превышать «до».");
  if (filters.powerMinHp! > filters.powerMaxHp!) errors.push("Мощность «от» не должна превышать «до».");
  if (filters.priceMin! > filters.priceMax!) errors.push("Цена «от» не должна превышать цену «до».");
  return { filters, errors };
}

function queryFor(filters: PageFilters, page: number, destination?: "by" | "ru", currency?: "USD" | "BYN" | "RUB" | "EUR") {
  const params = new URLSearchParams();
  const entries: Array<[string,string | number | undefined]> = [
    ["q",filters.query], ["brand",filters.brand], ["model",filters.model], ["year_min",filters.registrationYearMin], ["year_max",filters.registrationYearMax],
    ["mileage_min",filters.mileageMin], ["mileage_max",filters.mileageMax], ["engine_min",filters.displacementMin], ["engine_max",filters.displacementMax],
    ["power_min",filters.powerMinHp], ["power_max",filters.powerMaxHp], ["price_min",filters.priceMin], ["price_max",filters.priceMax],
    ["fuel",filters.fuel], ["transmission",filters.transmission], ["drive",filters.drive], ["body_type",filters.bodyType], ["price_class",filters.priceClass], ["inspection",filters.inspectionReport], ["sort",filters.sort],
  ];
  for (const [key,value] of entries) if (value !== undefined && value !== "" && !((key === "q" || key === "brand" || key === "model" || key === "fuel" || key === "transmission" || key === "drive" || key === "body_type" || key === "price_class") && value === "")) params.set(key,String(value));
  if (page > 1) params.set("page",String(page));
  if (destination) params.set("destination", destination);
  if (currency) params.set("currency", currency);
  return `/catalog/china?${params.toString()}`;
}

function CatalogCard({ car, returnTo, eager = false, priceFactor, currency, destination }: { car: ChinaCatalogListing; returnTo: string; eager?: boolean; priceFactor: number | null; currency: "USD" | "BYN" | "RUB" | "EUR"; destination: "by" | "ru" }) {
  const title = car.title_latin || car.model_name_latin || "China vehicle";
  const detailHref = `/catalog/china/${encodeURIComponent(car.sku_id)}?destination=${destination}&currency=${currency}&returnTo=${encodeURIComponent(returnTo)}`;
  const engine = car.displacement_cc ? `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(car.displacement_cc / 1000)} л` : null;
  const power = car.power_hp ? `${car.power_hp} л. с.` : car.power_kw ? `${car.power_kw} кВт` : null;
  const price = formatChinaDisplayPrice(car.price_cny, priceFactor, currency);
  const priceInfo = "Цена объявления Dongchedi, пересчитанная из CNY в выбранную валюту.";
  return <article className={`${styles.card} result-car`}>
    <Link prefetch={false} href={detailHref} className={`${styles.cardImage} result-car-media`} aria-label={`Открыть ${title}`}>
      <ChinaCatalogImage src={car.main_photo_url} fallbackSrcs={car.gallery_photo_urls} alt={title} eager={eager} />
    </Link>
    <div className="result-car-body">
      <div className={styles.cardMeta}>{car.brand_en || car.brand_ru}{car.city_ru ? ` · ${car.city_ru}` : ""}</div>
      <h2><Link prefetch={false} className={styles.cardTitle} href={detailHref}>{title}</Link></h2>
      {car.trim_en ? <h3 className={styles.cardTrim}>{car.trim_en}</h3> : null}
      <div className="result-specs">
        {car.registration_year ? <span><CarFront aria-hidden="true" />{car.registration_year}</span> : null}
        {car.mileage_km != null ? <span><Gauge aria-hidden="true" />{formatKm(car.mileage_km)}</span> : null}
        {engine ? <span>{engine}</span> : null}
        {power ? <span>{power}</span> : null}
        {car.fuel_ru ? <span>{car.fuel_ru}</span> : null}
        {car.transmission_ru ? <span>{car.transmission_ru}</span> : null}
        {car.drive_ru ? <span>{car.drive_ru}</span> : null}
      </div>
      <footer>
        <div>{price ? <CatalogPrice price={price} info={priceInfo} /> : null}</div>
      </footer>
    </div>
  </article>;
}

export default async function ChinaCatalogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const rawSearchParams = await searchParams;
  const { filters, errors } = parseParams(rawSearchParams);
  const preference = await readCalculationPreference(rawSearchParams);
  const priceRate = await getChinaPriceRate(preference.destination, preference.currency);
  const priceFactor = priceRate?.factor ?? null;
  const cnyPriceMin = filters.priceMin && priceFactor ? convertRoundedDisplayPriceBoundToBase(filters.priceMin, priceFactor, "min") : filters.priceMin;
  const cnyPriceMax = filters.priceMax !== undefined && filters.priceMax !== 2_000_000_000 && priceFactor ? convertRoundedDisplayPriceBoundToBase(filters.priceMax, priceFactor, "max") : filters.priceMax;
  const catalogFilters = {
    ...filters,
    priceMin: priceFactor ? cnyPriceMin : undefined,
    priceMax: priceFactor ? cnyPriceMax : undefined,
  };
  const preservedSortParams = Object.entries(rawSearchParams).reduce<Array<[string, string]>>((items, [key, value]) => {
    if (key !== "sort" && key !== "page" && typeof value === "string" && value.length > 0) items.push([key, value]);
    return items;
  }, []);
  const result = errors.length
    ? { items: [], total: 0, page: 1, pageSize: 24, facets: await getChinaCatalogFacets(filters.brand) }
    : await getChinaCatalogPage(catalogFilters);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const resetHref = `/catalog/china?destination=${preference.destination}&currency=${preference.currency}`;

  return <main className={europeStyles.page}>
    <CatalogNavigation active="china" />
    <section className={europeStyles.europeIntro}>
      <div className={europeStyles.europeIntroCopy}>
        <Link href="/"><ArrowLeft size={16} />На главную</Link>
        <p className={europeStyles.europeIntroKicker}><span />Каталог автомобилей из Китая</p>
        <h1>Автомобили<br />из Китая</h1>
        <p>Фотографии, комплектации и предварительный расчёт доставки до Минска или Москвы.</p>
      </div>
      <div className={europeStyles.europeIntroStat}><strong>{result.facets.ranges.count.toLocaleString("ru-RU")} авто</strong><span>доступны в каталоге</span></div>
    </section>
    <CatalogDirections active="china" preserveScroll />
    <div className={europeStyles.layout}>
      <MobileDeFilterPanel>
        <ChinaFilterForm key={JSON.stringify(filters)} resetHref={resetHref}>
          <input type="hidden" name="destination" value={preference.destination} /><input type="hidden" name="currency" value={preference.currency} />
          <input type="hidden" name="sort" value={filters.sort} />
          <label className={europeStyles.field}><span>Марка или модель</span><input type="search" name="q" defaultValue={filters.query} placeholder="Например, BYD Song" maxLength={100} /></label>
          <ChinaBrandModelFields brands={result.facets.brands} initialBrand={result.facets.brands.find(({ value }) => value.toLowerCase() === filters.brand?.toLowerCase())?.value ?? filters.brand ?? ""} initialModel={filters.model || ""} initialModels={result.facets.models} />
          <div className={europeStyles.rangeGroups}><div className={europeStyles.rangePair}><label className={europeStyles.field}><span>Регистрация от</span><input type="number" name="year_min" min="1900" max="2100" defaultValue={filters.registrationYearMin} /></label><label className={europeStyles.field}><span>до</span><input type="number" name="year_max" min="1900" max="2100" defaultValue={filters.registrationYearMax} /></label></div>
            <div className={europeStyles.rangePair}><label className={europeStyles.field}><span>Пробег от, км</span><input type="number" name="mileage_min" min="0" defaultValue={filters.mileageMin} /></label><label className={europeStyles.field}><span>до</span><input type="number" name="mileage_max" min="0" defaultValue={filters.mileageMax} /></label></div>
            <div className={europeStyles.rangePair}><label className={europeStyles.field}><span>Объём от, см³</span><input type="number" name="engine_min" min="0" max="10000" defaultValue={filters.displacementMin || ""} /></label><label className={europeStyles.field}><span>до</span><input type="number" name="engine_max" min="0" max="10000" defaultValue={filters.displacementMax === 10000 ? "" : filters.displacementMax} /></label></div>
            <div className={europeStyles.rangePair}><label className={europeStyles.field}><span>Мощность от, л. с.</span><input type="number" name="power_min" min="0" max="5000" defaultValue={filters.powerMinHp || ""} /></label><label className={europeStyles.field}><span>до</span><input type="number" name="power_max" min="0" max="5000" defaultValue={filters.powerMaxHp === 5000 ? "" : filters.powerMaxHp} /></label></div>
            <div className={europeStyles.rangePair}><label className={europeStyles.field}><span>Цена от, {preference.currency}</span><input type="number" name="price_min" min="0" defaultValue={filters.priceMin || ""} disabled={!priceFactor} /></label><label className={europeStyles.field}><span>до, {preference.currency}</span><input type="number" name="price_max" min="0" max="2000000000" defaultValue={filters.priceMax === 2_000_000_000 ? "" : filters.priceMax} disabled={!priceFactor} /></label></div></div>
          {!priceFactor ? <p className={europeStyles.filterFootnote}>Курс временно недоступен. Цены и фильтр по цене обновятся позже.</p> : null}
          <label className={europeStyles.field}><span>Основная цена</span><select name="price_class" defaultValue={filters.priceClass || ""}><option value="">Все типы</option>{PRICE_CLASSES.map(([value,label]) => { const facet = result.facets.priceClasses.find((item) => item.value === value); return <option value={value} key={value}>{label}{facet?.count !== undefined ? ` · ${facet.count.toLocaleString("ru-RU")}` : ""}</option>; })}</select></label>
          <label className={europeStyles.field}><span>Подробный отчёт осмотра</span><select name="inspection" defaultValue={filters.inspectionReport || ""}><option value="">Неважно · {result.facets.ranges.count.toLocaleString("ru-RU")}</option>{INSPECTION_FILTERS.map(([value,label]) => { const facet = result.facets.inspectionReports.find((item) => item.value === value); return <option value={value} key={value}>{label}{facet?.count !== undefined ? ` · ${facet.count.toLocaleString("ru-RU")}` : ""}</option>; })}</select></label>
          <div className={europeStyles.dictionaryGrid}><label className={europeStyles.field}><span>Тип двигателя</span><select name="fuel" defaultValue={filters.fuel}><option value="">Любой</option>{result.facets.fuels.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
            <label className={europeStyles.field}><span>Коробка передач</span><select name="transmission" defaultValue={filters.transmission}><option value="">Любая</option>{result.facets.transmissions.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
            <label className={europeStyles.field}><span>Привод</span><select name="drive" defaultValue={filters.drive}><option value="">Любой</option>{result.facets.drives.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
            <label className={europeStyles.field}><span>Кузов</span><select name="body_type" defaultValue={filters.bodyType}><option value="">Любой</option>{result.facets.bodyTypes.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label></div>
          <button className={europeStyles.submit} type="submit">Показать автомобили <ArrowRight size={16} /></button>
          {errors.length ? <div className={styles.message} role="alert"><strong>Проверьте фильтры</strong><p>{errors.join(" ")}</p></div> : null}
        </ChinaFilterForm>
      </MobileDeFilterPanel>
      <section className={`${europeStyles.results} ${styles.listingAnchor}`} id="china-listings">
        <div className={`${europeStyles.resultsHeading} ${styles.resultsSummary}`}>
          <div><h2>Автомобили из Китая</h2><small>{result.total.toLocaleString("ru-RU")} предложений · страница {result.page} / {totalPages}</small></div>
          <ChinaSortControl className={styles.sortControl ?? ""} selected={filters.sort} options={SORTS} preservedParams={preservedSortParams} />
        </div>
        {errors.length ? null : result.items.length ? <div className={europeStyles.cards}>{result.items.map((car, index) => <CatalogCard key={car.sku_id} car={car} returnTo={queryFor(filters, filters.page, preference.destination, preference.currency)} priceFactor={priceFactor} currency={preference.currency} destination={preference.destination} eager={index < 3} />)}</div> : <div className={styles.empty}><strong>Нет автомобилей по выбранным параметрам</strong><span>Измените фильтры или сбросьте их.</span></div>}
        {totalPages > 1 ? <nav className={styles.nextPage} aria-label="Страницы каталога">
          {filters.page > 1 ? <Link prefetch={false} href={`${queryFor(filters,filters.page-1,preference.destination,preference.currency)}#china-listings`}>← Назад</Link> : <span />}
          <span>Страница {filters.page} из {totalPages}</span>
          {filters.page < totalPages ? <Link prefetch={false} href={`${queryFor(filters,filters.page+1,preference.destination,preference.currency)}#china-listings`}>Следующая страница <b>→</b></Link> : <span />}
        </nav> : null}
      </section>
    </div>
    <footer className={styles.footer}><span>Цены показаны в выбранной валюте по официальному курсу. Итоговая стоимость зависит от доставки и оформления.</span><span>Наличие и цену проверяем перед покупкой.</span></footer>
  </main>;
}
