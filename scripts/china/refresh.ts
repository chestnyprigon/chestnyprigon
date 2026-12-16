import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { fetchCbrRates } from "../../src/lib/pricing/cbr-rates";
import { fetchNbrbChinaRates } from "../../src/lib/pricing/nbrb-rates";
import {
  customsDutyEur,
  vehicleAgeBand,
} from "../../src/lib/pricing/chestny-prigon-profile";
import { EUROPE_BELARUS_PRICING_PROFILE as profile } from "../../src/lib/pricing/europe-belarus";
import { estimatedPower } from "../../src/lib/pricing/russia-vehicle-pricing";
import { chinaModelName } from "../../src/lib/china/model-names";
import type { Offer, Quote } from "../../src/lib/china/turnkey-pricing";
import type { Database } from "../../src/lib/supabase/database.types";
import { calculateTks } from "./tks/calculate";
import specs from "./specs.json";

type Car = Database["public"]["Views"]["china_catalog_public_listings"]["Row"];
const dictionary: Record<
  string,
  {
    peak?: number;
    engine?: number;
    rated?: number;
    box?: string;
    body?: string;
    drive?: string;
    trim?: string;
  }
> = specs;
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);
async function refresh() {
  const [rub, by] = await Promise.all([fetchCbrRates(), fetchNbrbChinaRates()]);
  if (!rub) throw Error("CBR unavailable");
  const now = new Date(),
    stamp = now.toISOString();
  function build(c: Car): Offer {
    const spec = dictionary[c.car_id ?? ""] ?? {};
    const model = chinaModelName(
      c.brand_name_en,
      c.series_id,
      c.series_name_latin,
    )
      .replace(/ (Import|Overseas)$/i, "")
      .replace(c.brand_id === 3 ? / (PHEV|Electric)$/ : /$^/, "");
    const body = c.body_ru || spec.body || null,
      fuel = c.fuel_ru;
    const ev = fuel === "Электромобиль";
    const kw =
      c.power_kw ||
      (ev ? spec.peak || spec.rated : null) ||
      (c.power_hp ? c.power_hp / 1.3596216173 : null);
    const hp = c.power_hp || (kw ? Math.round(kw * 1.3596216173) : null);
    const rawDrive = c.drive_ru || spec.drive;
    const drive =
      rawDrive?.match(/^(Передний|Задний|Полный)/)?.[1] || rawDrive || null;
    const box = c.transmission_ru || spec.box || "";
    const gearbox = /редуктор/i.test(box)
      ? "Редуктор"
      : /робот/i.test(box)
        ? "Робот"
        : /DHT/i.test(box)
          ? "Гибридная DHT"
          : /бесступенчатая/i.test(box)
            ? "Электронная e-CVT"
            : /автоматическая/i.test(box)
              ? "Автоматическая"
              : /механическая/i.test(box)
                ? "Механическая"
                : box || null;
    const special =
      ev ||
      !fuel ||
      !body ||
      !kw ||
      !c.displacement_cc ||
      /пикап|автобус|фургон|грузов|коммерч/i.test(body) ||
      (body === "Минивэн" &&
        (!c.seats ||
          c.seats > 9 ||
          /Vito|Sprinter|Hiace|Transit/i.test(model)));
    const quote: Quote = {
      date: by.rateDate,
      rates: { usd: rub!.USD, eur: rub!.EUR, byn: by.usdByn },
      full: !special,
      ru: [],
      by: [],
    };
    for (const d of ["ru", "by"] as const) {
      const ru = d === "ru",
        usd = ru ? rub!.USD : 1,
        eur = ru ? rub!.EUR : by.eurByn / by.usdByn;
      const price = Number(c.price_cny) * (ru ? rub!.CNY : by.usdPerCny);
      quote[d].push(
        ["Автомобиль", price],
        ["Доставка до Хоргоса с пакетом", 1650 * usd],
        ["Доставка Хоргос — " + (ru ? "Москва" : "Минск"), 2500 * usd],
        ["Комиссия", price * 0.02],
        ["Услуги компании", 500 * usd],
        ["СВХ и декларант", 150 * eur],
      );
      if (special) continue;
      if (ru) {
        const seq = /увеличенным запасом/.test(fuel),
          plug = /Подзаряжаемый/.test(fuel);
        const powertrain = seq
          ? "hybrid_sequential"
          : plug
            ? "hybrid_phev"
            : /гибрид/i.test(fuel)
              ? "hybrid_parallel"
              : "ice";
        const power = estimatedPower({
          source: "china",
          sourceId: c.sku_id,
          brand: c.brand_name_en,
          model,
          engineCc: c.displacement_cc,
          fuelType: powertrain,
          powerKw: kw,
          enginePowerKw: spec.engine || kw,
          electricPeakKw: spec.peak,
        });
        const t = calculateTks(
          {
            calculationDate: stamp,
            vehicle: {
              price: { amount: price, currency: "RUB" },
              firstRegistration: { year: c.registration_year! },
              engineCc: c.displacement_cc,
              powertrain,
              hybridTopology: plug ? "parallel" : undefined,
              power: { ...power, confidence: "ESTIMATED" },
            },
          },
          {
            rubPerUnit: { RUB: 1, EUR: eur, USD: usd, KRW: 0, KZT: 0 },
            effectiveDate: stamp.slice(0, 10),
            fetchedAt: stamp,
            source: "CBR",
          },
        );
        quote.ru.push(["Таможенная пошлина", t.dutyRub]);
        if (t.exciseRub) quote.ru.push(["Акциз", t.exciseRub]);
        if (t.vatRub) quote.ru.push(["НДС", t.vatRub]);
        quote.ru.push(
          ["Утилизационный сбор", t.recyclingFeeRub],
          ["Таможенное оформление", t.customsProcessingFeeRub],
        );
        if (
          Math.abs(
            quote.ru.slice(6).reduce((s, x) => s + x[1], 0) -
              t.officialSubtotalRub,
          ) > 0.01
        )
          throw Error(c.sku_id);
      } else {
        const ageBand = vehicleAgeBand(c.registration_year + "-01-01", now);
        const duty = customsDutyEur({
          ageBand,
          priceEur: price / eur,
          engineCc: c.displacement_cc,
          preferential: true,
        });
        if (!duty) throw Error(c.sku_id);
        quote.by.push(
          ["Таможенная пошлина", duty * eur],
          [
            "Утилизационный сбор",
            (ageBand === "up_to_three_years"
              ? profile.recyclingFeeByn.upToThreeYears
              : profile.recyclingFeeByn.overThreeYears) / by.usdByn,
          ],
          ["Таможенное оформление", 40 * eur],
        );
        const standardDuty = customsDutyEur({
          ageBand,
          priceEur: price / eur,
          engineCc: c.displacement_cc,
          preferential: false,
        });
        if (!standardDuty) throw Error(c.sku_id);
        quote.byWithoutPreferential = [
          ["Автомобиль", price],
          ["Доставка до Хоргоса с пакетом", 1650],
          ["Доставка Хоргос — Минск", 2500],
          ["Комиссия", price * 0.02],
          ["Услуги компании", 500],
          ["СВХ и декларант", 150 * eur],
          ["Таможенная пошлина", standardDuty * eur],
          [
            "Утилизационный сбор",
            (ageBand === "up_to_three_years"
              ? profile.recyclingFeeByn.upToThreeYears
              : profile.recyclingFeeByn.overThreeYears) / by.usdByn,
          ],
          ["Таможенное оформление", 40 * eur],
        ];
      }
    }
    const sum = (rows: Quote["by"]) => rows.reduce((s, [, n]) => s + n, 0);
    const r = sum(quote.ru),
      b = sum(quote.by);
    if (!Number.isFinite(r + b) || Math.min(r, b) <= 0) throw Error(c.sku_id);
    return {
      sku_id: c.sku_id,
      model,
      body,
      fuel,
      hp,
      gearbox,
      drive,
      trim_label: c.trim_name_latin || spec.trim || null,
      quote,
      by_usd: Math.round(b),
      by_byn: Math.round(b * by.usdByn),
      ru_rub: Math.round(r),
      ru_usd: Math.round(r / rub!.USD),
      ru_eur: Math.round(r / rub!.EUR),
    };
  }
  const offers: Offer[] = [];
  let last = "";
  for (;;) {
    const { data, error } = await db
      .from("china_catalog_public_listings")
      .select(
        "sku_id,brand_id,brand_name_en,series_id,series_name_latin,car_id,power_kw,power_hp,displacement_cc,fuel_ru,body_ru,seats,price_cny,registration_year,drive_ru,transmission_ru,trim_name_latin",
      )
      .gt("sku_id", last)
      .order("sku_id")
      .limit(1000);
    if (error) throw error;
    if (!data.length) break;
    offers.push(...data.map((c) => build(c as Car)));
    last = data.at(-1)!.sku_id;
  }
  console.log({
    count: offers.length,
    full: offers.filter((x) => x.quote.full).length,
    missing: ["hp", "fuel", "body", "drive", "gearbox", "trim_label"].map(
      (k) => [k, offers.filter((x) => !x[k as keyof Offer]).length],
    ),
    models: new Set(offers.map((x) => x.model)).size,
  });
  const { count, error: countError } = await db
    .from("china_catalog_public_listings")
    .select("sku_id", { count: "exact", head: true });
  if (
    countError ||
    !count ||
    offers.length !== count ||
    new Set(offers.map((o) => o.sku_id)).size !== count
  )
    throw Error("Incomplete China refresh");
  if (process.argv.includes("--apply"))
    for (let i = 0; i < offers.length; i += 500) {
      const { error } = await db
        .from("china_offers")
        .upsert(
          offers.slice(i, i + 500).map((o) => ({ ...o, updated_at: stamp })),
        );
      if (error) throw error;
    }
}
refresh().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
