"use client";

import { CatalogPrice } from "./CatalogPrice";

import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  ChevronDown,
  Filter,
  Gauge,
  Menu,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CatalogDirections } from "@/components/mobile-de/CatalogNavigation";
import type { CatalogCar, CarFuel } from "@/data/cars";
import type { CatalogPage, CatalogSearch } from "@/lib/catalog/load-catalog";
import {
  ENGINE_MAX_OPTIONS,
  ENGINE_MIN_OPTIONS,
  POWER_PS_OPTIONS,
  YEAR_OPTIONS,
} from "@/lib/catalog/filter-options";
import { useCatalogFilterCount } from "@/hooks/use-catalog-filter-count";
import { CATALOG_MAX_MILEAGE_KM, catalogYearFrom, catalogYearTo } from "@/lib/catalog/catalog-rules";
import { formatBelarusCurrencyPair, formatKrwAsUsd } from "@/lib/pricing/display";
import { trackMetrikaGoal } from "@/lib/analytics/metrika";
import { formatCatalogPower } from "@/lib/catalog/display-power";
import { vehicleDisplayName } from "@/lib/mobile-de/models";
import { InfoTooltip } from "@/components/mobile-de/InfoTooltip";
import { formatRussiaTotal } from "@/lib/pricing/russia-pricing";
import { russiaPriceStateLabel } from "@/lib/pricing/russia-price-snapshot-state";
import { PriceFilterInput } from "@/components/catalog/PriceFilterInput";

const fuels: Array<"Все" | CarFuel> = ["Все", "Бензин", "Дизель", "Гибрид", "Газ"];
const transmissions = ["Все", "Автомат", "Механика", "Вариатор"] as const;
const drives = ["Все", "Полный", "Передний", "Задний", "2WD"] as const;
const bodyTypes = ["Все", "SUV", "RV", "Минивэн", "Компакт", "Гольф-класс", "Средний класс", "Представительский класс"] as const;
const accidentFilters = ["Все", "Без ДТП", "Есть страховые случаи"] as const;
const distance = new Intl.NumberFormat("ru-RU");

function freshnessDate(car: CatalogCar) {
  const value = car.sourceUpdatedAt ?? car.publishedAt ?? car.lastSeenAt;
  if (!value) return "Дата уточняется";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return "Дата уточняется";
  return `Обновлено ${new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short" }).format(parsed)}`;
}

function historyBadge(car: CatalogCar) {
  if (car.accidents?.accidentCount) return { label: `Страховые случаи: ${car.accidents.accidentCount}`, tone: "is-alert" };
  if (car.accidents?.available) return { label: "Без ДТП", tone: "is-clear" };
  return { label: "Нет данных Encar", tone: "is-neutral" };
}

function historyText(car: CatalogCar) {
  const accidents = car.accidents;
  if (accidents?.accidentCount) {
    const payouts = accidents.ownAccidentCostKrw + accidents.otherAccidentCostKrw;
    return `Страховые случаи: ${accidents.accidentCount} · выплаты ${formatKrwAsUsd(payouts, car.calculation.krwPerUsd)}`;
  }
  if (accidents?.available) return "Без ДТП по отчёту Encar · страховых выплат нет";
  return "Нет данных по страховым случаям";
}

function catalogPrice(car: CatalogCar, destination: "BY" | "RU", currency: "USD" | "BYN" | "RUB" | "EUR") {
  if (destination === "RU") {
    if (!car.russiaCalculation) return russiaPriceStateLabel(car.russiaPriceSnapshot?.status, false);
    return formatRussiaTotal(car.russiaCalculation, currency === "BYN" ? "RUB" : currency);
  }
  return car.calculation.calculationAvailable ? formatBelarusCurrencyPair(car.price, car.calculation.rates, currency === "BYN" ? "BYN" : "USD") : "Расчёт уточняется";
}

export function PremiumCatalog({ catalog, initialSearch, destination, currency, priceConversionUnavailable = false }: { catalog: CatalogPage; initialSearch: CatalogSearch; destination: "BY" | "RU"; currency: "USD" | "BYN" | "RUB" | "EUR"; priceConversionUnavailable?: boolean }) {
  const { cars } = catalog;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialSearch.query ?? "");
  const [brand, setBrand] = useState(initialSearch.brand ?? "Все");
  const [model, setModel] = useState(initialSearch.model ?? "Все");
  const [trim, setTrim] = useState(initialSearch.trim ?? "Все");
  const [fuel, setFuel] = useState<(typeof fuels)[number]>((initialSearch.fuel as (typeof fuels)[number]) ?? "Все");
  const [yearFrom, setYearFrom] = useState(String(initialSearch.yearFrom ?? catalogYearFrom()));
  const [yearTo, setYearTo] = useState(String(initialSearch.yearTo ?? catalogYearTo()));
  const [minEngine, setMinEngine] = useState(String(initialSearch.minEngine ?? 0));
  const [maxEngine, setMaxEngine] = useState(String(initialSearch.maxEngine ?? 8000));
  const [minPowerPs, setMinPowerPs] = useState(String(initialSearch.minPowerPs ?? 0));
  const [maxPowerPs, setMaxPowerPs] = useState(String(initialSearch.maxPowerPs ?? ""));
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") ?? "0");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") ?? "");
  const [minMileage, setMinMileage] = useState(String(initialSearch.minMileage ?? 0));
  const [maxMileage, setMaxMileage] = useState(String(initialSearch.maxMileage ?? CATALOG_MAX_MILEAGE_KM));
  const [transmission, setTransmission] = useState<(typeof transmissions)[number]>((initialSearch.transmission as (typeof transmissions)[number]) ?? "Все");
  const [drive, setDrive] = useState<(typeof drives)[number]>((initialSearch.drive as (typeof drives)[number]) ?? "Все");
  const [bodyType, setBodyType] = useState<(typeof bodyTypes)[number]>((initialSearch.bodyType as (typeof bodyTypes)[number]) ?? "Все");
  const [accidentFilter, setAccidentFilter] = useState<(typeof accidentFilters)[number]>(initialSearch.accidents === "clear" ? "Без ДТП" : initialSearch.accidents === "with" ? "Есть страховые случаи" : "Все");
  const [sort, setSort] = useState(initialSearch.sort ?? "newest");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modelOptions, setModelOptions] = useState<string[]>(catalog.models);
  const [brandOptions, setBrandOptions] = useState<string[]>(catalog.brands);
  const [trimOptions, setTrimOptions] = useState<string[]>([]);
  const { total: matchingTotal, exact: matchingTotalExact, pending: isCounting } = useCatalogFilterCount({
    q: query.trim(),
    brand: brand === "Все" ? "" : brand,
    model: model === "Все" ? "" : model,
    trim: trim === "Все" ? "" : trim,
    fuel: fuel === "Все" ? "" : fuel,
    yearFrom, yearTo, minEngine, maxEngine, minPowerPs, maxPowerPs, minPrice, maxPrice, minMileage, maxMileage,
    transmission: transmission === "Все" ? "" : transmission,
    drive: drive === "Все" ? "" : drive,
    bodyType: bodyType === "Все" ? "" : bodyType,
    accidents: accidentFilter === "Без ДТП" ? "clear" : accidentFilter === "Есть страховые случаи" ? "with" : "",
    destination: destination.toLowerCase(), currency,
  }, catalog.total, catalog.totalExact);
  const models = useMemo(() => ["Все", ...new Set([...modelOptions, ...cars.filter((car) => brand === "Все" || car.brand === brand).map((car) => car.model)])], [brand, cars, modelOptions]);
  const detailHref = (id: string) => {
    const queryString = searchParams.toString();
    const returnTo = `${pathname}${queryString ? `?${queryString}` : ""}`;
    const destinationQuery = searchParams.get("destination") ?? destination.toLowerCase();
    const currencyQuery = searchParams.get("currency") ?? currency;
    return `/catalog/${id}?returnTo=${encodeURIComponent(returnTo)}&destination=${destinationQuery}&currency=${currencyQuery}`;
  };
  const prefetchCard = (href: string) => router.prefetch(href);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    const controller = new AbortController();
    const selectedBrand = brand === "Все" ? "" : brand;
    const selectedModel = model === "Все" ? "" : model;
    const params = new URLSearchParams();
    if (selectedBrand) params.set("brand", selectedBrand);
    if (selectedModel) params.set("model", selectedModel);
    fetch(`/api/catalog/filter-options${params.size ? `?${params.toString()}` : ""}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((payload: { brands?: unknown; models?: unknown; trims?: unknown } | null) => {
        if (!selectedBrand && Array.isArray(payload?.brands)) setBrandOptions(payload.brands.filter((item): item is string => typeof item === "string"));
        if (selectedBrand && !selectedModel && Array.isArray(payload?.models)) setModelOptions(payload.models.filter((item): item is string => typeof item === "string"));
        if (selectedBrand && selectedModel && Array.isArray(payload?.trims)) setTrimOptions(payload.trims.filter((item): item is string => typeof item === "string"));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [brand, model]);

  const visible = cars;

  const applySearch = (page = 1, override?: { sort?: "newest" | "price-asc" | "price-desc" }) => {
    const params = new URLSearchParams();
    params.set("destination", destination.toLowerCase());
    params.set("currency", currency);
    const add = (key: string, value: string, fallback: string) => { if (value && value !== fallback) params.set(key, value); };
    add("q", query.trim(), ""); add("brand", brand, "Все"); add("model", model, "Все"); add("trim", trim, "Все"); add("fuel", fuel, "Все");
    add("yearFrom", yearFrom, String(catalogYearFrom())); add("yearTo", yearTo, String(catalogYearTo())); add("minEngine", minEngine, "0"); add("maxEngine", maxEngine, "8000"); add("minPrice", minPrice, "0"); add("maxPrice", maxPrice, ""); add("minMileage", minMileage, "0"); add("maxMileage", maxMileage, String(CATALOG_MAX_MILEAGE_KM));
    add("minPowerPs", minPowerPs, "0"); add("maxPowerPs", maxPowerPs, "");
    add("transmission", transmission, "Все"); add("drive", drive, "Все"); add("bodyType", bodyType, "Все"); add("sort", override?.sort ?? sort, "newest");
    if (accidentFilter === "Без ДТП") params.set("accidents", "clear");
    if (accidentFilter === "Есть страховые случаи") params.set("accidents", "with");
    if (page > 1) params.set("page", String(page));
    trackMetrikaGoal("filter_apply", { source: "catalog", brand, model, fuel, accident_filter: accidentFilter });
    router.push(`/catalog${params.size ? `?${params.toString()}` : ""}`);
    setFiltersOpen(false);
  };

  const reset = () => {
    setQuery("");
    setBrand("Все");
    setModel("Все");
    setTrim("Все");
    setFuel("Все");
    setYearFrom(String(catalogYearFrom()));
    setYearTo(String(catalogYearTo()));
    setMinEngine("0");
    setMaxEngine("8000");
    setMinPowerPs("0");
    setMaxPowerPs("");
    setMinPrice("0");
    setMaxPrice("");
    setMinMileage("0");
    setMaxMileage(String(CATALOG_MAX_MILEAGE_KM));
    setTransmission("Все");
    setDrive("Все");
    setBodyType("Все");
    setAccidentFilter("Все");
    setSort("newest");
    router.push("/catalog");
  };
  return (
    <main className="catalog-page">
      <header className="catalog-header">
        <Link className="premium-brand" href="/" aria-label="На главную"><span className="premium-brand-art"><Image className="premium-brand-mark" src="/assets/logo-header-dark.png" alt="Честный пригон" width={2172} height={724} priority /></span></Link>
        <nav className={menuOpen ? "catalog-nav is-open" : "catalog-nav"}><Link href="/">Главная</Link><a className="is-active" href="#catalog-list">Каталог</a><Link href="/#services">Услуги</Link><Link href="/#reviews">Отзывы</Link><Link href="/#contacts">Контакты</Link></nav>
        <Link className="premium-header-cta" href="/#contacts">Получить консультацию <ArrowRight size={16} /></Link>
        <button className="premium-menu-button" type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Меню">{menuOpen ? <X /> : <Menu />}</button>
      </header>

      <section className="catalog-intro">
        <div><Link href="/"><ArrowLeft size={15} />На главную</Link><p className="premium-kicker"><span />Каталог Южной Кореи</p><h1>Авто из Кореи<br />под ключ</h1><p>Проверенные объявления Encar с подробной карточкой, опциями и предварительной стоимостью под ключ.</p></div>
        <div className="catalog-intro-stat"><strong>{matchingTotalExact ? `${matchingTotal} авто` : "Автомобили из Кореи"}</strong><span>прошли автоматическую проверку</span><small>Исключаем аренду, такси и коммерческий транспорт. Историю ДТП и страховых выплат показываем открыто.</small></div>
      </section>

      <div className="catalog-direction-home"><CatalogDirections preserveScroll /></div>
      <section className="catalog-workspace" id="catalog-list">
        <button className="mobile-filter-trigger" type="button" onClick={() => setFiltersOpen(!filtersOpen)}><Filter size={17} />Фильтры <ChevronDown size={16} /></button>
        <aside className={filtersOpen ? "catalog-filters is-open" : "catalog-filters"}>
          <div className="filter-title"><span><SlidersHorizontal size={18} />Фильтры</span><button type="button" onClick={reset}>Сбросить</button></div>
          <label className="filter-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Марка или модель" /></label>
          <fieldset><legend>Марка</legend><div className="filter-pills">{["Все", ...brandOptions].map((item) => <button className={brand === item ? "is-selected" : ""} type="button" key={item} onClick={() => { setBrand(item); setModel("Все"); setTrim("Все"); setModelOptions([]); setTrimOptions([]); }}>{item}</button>)}</div></fieldset>
          {brand !== "Все" ? <label className="filter-select"><span>Модель</span><select value={model} onChange={(event) => { setModel(event.target.value); setTrim("Все"); setTrimOptions([]); }}><option value="Все">Все модели</option>{models.filter((item) => item !== "Все").map((item) => <option key={item} value={item}>{item}</option>)}</select></label> : null}
          {brand !== "Все" && model !== "Все" ? <label className="filter-select"><span>Комплектация</span><select value={trim} onChange={(event) => setTrim(event.target.value)}><option value="Все">Все комплектации</option>{trimOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select></label> : null}
          <div className="filter-pair"><label className="filter-select"><span>Год от</span><select value={yearFrom} onChange={(event) => setYearFrom(event.target.value)}>{YEAR_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label className="filter-select"><span>до</span><select value={yearTo} onChange={(event) => setYearTo(event.target.value)}>{YEAR_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div>
          <div className="filter-pair"><label className="filter-select"><span>Объём от</span><select value={minEngine} onChange={(event) => setMinEngine(event.target.value)}><option value="0">Любой</option>{ENGINE_MIN_OPTIONS.filter(Boolean).map((item) => <option key={item} value={item}>{(item / 1_000).toFixed(1)} л</option>)}</select></label><label className="filter-select"><span>до</span><select value={maxEngine} onChange={(event) => setMaxEngine(event.target.value)}>{ENGINE_MAX_OPTIONS.map((item) => <option key={item} value={item}>{item === 8_000 ? "Любой" : `${(item / 1_000).toFixed(1)} л`}</option>)}</select></label></div>
          <div className="filter-pair"><label className="filter-select"><span>Мощность от, л. с.</span><select value={minPowerPs} onChange={(event) => setMinPowerPs(event.target.value)}><option value="0">Любая</option>{POWER_PS_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label className="filter-select"><span>Мощность до, л. с.</span><select value={maxPowerPs} onChange={(event) => setMaxPowerPs(event.target.value)}><option value="">Любая</option>{POWER_PS_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div>
          {priceConversionUnavailable && <p role="alert">Курс для ценового фильтра временно недоступен. Поиск выполнен без ограничения по цене.</p>}
          <div className="filter-pair"><label className="filter-select"><span>Цена от, {currency}</span><PriceFilterInput className="filter-number-input" placeholder="Любая" value={minPrice === "0" ? "" : minPrice} onChange={(value) => setMinPrice(value || "0")} /></label><label className="filter-select"><span>Цена до, {currency}</span><PriceFilterInput className="filter-number-input" placeholder="Любая" value={maxPrice} onChange={(value) => setMaxPrice(value)} /></label></div>
          <div className="filter-pair"><label className="filter-select"><span>Пробег от, км</span><input className="filter-number-input" type="number" inputMode="numeric" min="0" step="1000" placeholder="Любой" value={minMileage === "0" ? "" : minMileage} onChange={(event) => setMinMileage(event.target.value || "0")} /></label><label className="filter-select"><span>Пробег до, км</span><input className="filter-number-input" type="number" inputMode="numeric" min="0" step="1000" placeholder="Любой" value={maxMileage === String(CATALOG_MAX_MILEAGE_KM) ? "" : maxMileage} onChange={(event) => setMaxMileage(event.target.value || String(CATALOG_MAX_MILEAGE_KM))} /></label></div>
          <fieldset><legend>Тип двигателя</legend><div className="filter-pills">{fuels.map((item) => <button className={fuel === item ? "is-selected" : ""} type="button" key={item} onClick={() => setFuel(item)}>{item}</button>)}</div></fieldset>
          <fieldset><legend>Коробка передач</legend><div className="filter-pills">{transmissions.map((item) => <button className={transmission === item ? "is-selected" : ""} type="button" key={item} onClick={() => setTransmission(item)}>{item}</button>)}</div></fieldset>
          <fieldset><legend>Привод</legend><div className="filter-pills">{drives.map((item) => <button className={drive === item ? "is-selected" : ""} type="button" key={item} onClick={() => setDrive(item)}>{item}</button>)}</div></fieldset>
          <fieldset><legend>Кузов</legend><div className="filter-pills">{bodyTypes.map((item) => <button className={bodyType === item ? "is-selected" : ""} type="button" key={item} onClick={() => setBodyType(item)}>{item}</button>)}</div></fieldset>
          <fieldset><legend>История Encar</legend><div className="filter-pills">{accidentFilters.map((item) => <button className={accidentFilter === item ? "is-selected" : ""} type="button" key={item} onClick={() => setAccidentFilter(item)}>{item}</button>)}</div></fieldset>
          <button className="apply-filters" type="button" onClick={() => applySearch()}>{isCounting ? "Подсчитываем…" : matchingTotalExact ? `Показать ${matchingTotal} авто` : "Показать автомобили"} <ArrowRight size={16} /></button>
        </aside>

        <div className="catalog-results">
          <div className="results-toolbar"><div><strong>{matchingTotalExact ? `${matchingTotal} автомобилей` : "Каталог автомобилей"}</strong><span>{matchingTotalExact ? `Показано ${visible.length} из ${matchingTotal}` : `Показано ${visible.length} объявлений`} · Encar · проверка перед публикацией</span></div><label>Сортировка<select value={sort} onChange={(event) => { const nextSort = event.target.value as "newest" | "price-asc" | "price-desc"; setSort(nextSort); applySearch(1, { sort: nextSort }); }}><option value="newest">Сначала новые</option><option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option></select></label></div>
          {visible.length ? <div className="catalog-result-grid">{visible.map((car) => { const badge = historyBadge(car); const href = detailHref(car.id); const warm = () => prefetchCard(href); const openCard = () => { trackMetrikaGoal("vehicle_view", { vehicle_id: car.id, brand: car.brand, model: car.model, source: "catalog" }); router.push(href); }; return <article className="result-car" key={car.id} role="link" tabIndex={0} onPointerEnter={warm} onTouchStart={warm} onClick={(event) => { if (!(event.target as HTMLElement).closest("a, .info-tooltip")) openCard(); }} onKeyDown={(event) => { if ((event.target as HTMLElement).closest("a, .info-tooltip")) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openCard(); } }}>
            <Link prefetch={false} onPointerEnter={warm} onFocus={warm} onTouchStart={warm} className="result-car-media" href={href}><Image src={car.images[0]} alt={`${car.brand} ${car.model}`} fill unoptimized={car.images[0].startsWith("https://ci.encar.com/")} sizes="(max-width: 760px) 100vw, 33vw" /><span className={`result-history-badge ${badge.tone}`}>{badge.label}</span></Link>
            <div className="result-car-body"><p><span className={`card-history-meta ${badge.tone}`}>{historyText(car)}</span><small className="listing-freshness">{freshnessDate(car)}</small></p><h2><Link prefetch={false} onFocus={warm} href={href}>{vehicleDisplayName(car.brand, car.model).name}</Link></h2><h3>{car.trim}</h3><div className="result-specs"><span><CarFront />{car.year}</span><span><Gauge />{distance.format(car.mileage)} км</span><span>{car.engine}</span>{formatCatalogPower(car.powerPs, car.electric30MinKw) ? <span>{formatCatalogPower(car.powerPs, car.electric30MinKw)} <InfoTooltip label="Об источнике данных о мощности">Данные о мощности взяты из открытых источников и могут отличаться.</InfoTooltip></span> : null}<span>{car.fuel}</span><span>{car.drive}</span></div><p className="result-history-desktop"><span className={`card-history-meta ${badge.tone}`}>{historyText(car)}</span></p><footer><div><CatalogPrice price={catalogPrice(car, destination, currency)} info="Расчёт предварительный. Итоговую стоимость уточнит менеджер." />{destination !== "RU" && !car.calculation.calculationAvailable && <small>{car.calculation.unavailableReason}</small>}</div></footer></div>
          </article>; })}</div> : <div className="catalog-no-results"><Search /><h2>Подходящих автомобилей не найдено</h2><p>Измените параметры или сбросьте фильтры.</p><button type="button" onClick={reset}>Сбросить фильтры</button></div>}
          {visible.length > 0 && (catalog.page > 1 || catalog.hasMore) ? <div className="catalog-pagination">{catalog.page > 1 ? <button type="button" onClick={() => applySearch(catalog.page - 1)}><ArrowLeft size={16} />Предыдущие</button> : null}<span>Страница {catalog.page}</span>{catalog.hasMore ? <button type="button" onClick={() => applySearch(catalog.page + 1)}>Следующие {catalog.perPage} авто <ArrowRight size={16} /></button> : null}</div> : null}
        </div>
      </section>

      <section className="catalog-consult"><div><p className="premium-kicker"><span />Не нашли подходящий вариант?</p><h2>Подберём автомобиль<br />под ваш запрос</h2><p>Оставьте критерии — менеджер подготовит персональную подборку.</p></div><Link href="/#contacts">Получить подборку <ArrowRight /></Link></section>
      <footer className="catalog-simple-footer"><Link href="/">ЧЕСТНЫЙ <em>ПРИГОН</em></Link><span>Автомобили из Кореи с доставкой в Беларусь</span><a href="tel:+375447543987">+375 (44) 754-39-87</a></footer>

    </main>
  );
}
