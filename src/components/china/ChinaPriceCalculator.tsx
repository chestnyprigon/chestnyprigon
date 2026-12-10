"use client";

import { useEffect, useState } from "react";
import { Calculator } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { DossierDestinationSelector } from "@/components/pricing/DossierDestinationSelector";
import type { ChinaTurnkeyDisplayQuote } from "@/lib/china/turnkey-pricing";
import styles from "./ChinaPriceCalculator.module.css";

type Currency = "USD" | "BYN" | "RUB" | "EUR";

function amount(value: number | null, currency: Currency) {
  if (value == null) return "Уточняется";
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

function lineAmount(line: ChinaTurnkeyDisplayQuote["lines"][number], currency: Currency) {
  if (line.amount !== null) return amount(line.amount, currency);
  if (line.range) return `${amount(line.range[0], currency)} – ${amount(line.range[1], currency)}`;
  return "Уточняется";
}

export function ChinaPriceCalculator({ skuId, initialDestination, initialCurrency }: { skuId: string; initialDestination: "by" | "ru"; initialCurrency: Currency }) {
  const search = useSearchParams();
  const urlDestination = search.get("destination");
  const destination: "by" | "ru" = urlDestination === "ru" || urlDestination === "by" ? urlDestination : initialDestination;
  const validCurrencies: Currency[] = destination === "by" ? ["USD", "BYN"] : ["RUB", "USD", "EUR"];
  const urlCurrency = search.get("currency")?.toUpperCase();
  const currency = validCurrencies.includes(urlCurrency as Currency)
    ? urlCurrency as Currency
    : validCurrencies.includes(initialCurrency) ? initialCurrency : destination === "ru" ? "RUB" : "USD";
  const [quote, setQuote] = useState<ChinaTurnkeyDisplayQuote | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setQuote(null);
    fetch(`/api/catalog/china/${encodeURIComponent(skuId)}/price`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destination: destination === "by" ? "BY" : "RU", currency }),
      signal: controller.signal,
    }).then(async (response) => {
      const payload = await response.json() as { quote?: ChinaTurnkeyDisplayQuote; error?: string };
      if (!response.ok || !payload.quote) throw new Error(payload.error || "Не удалось загрузить расчёт.");
      setQuote(payload.quote);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Не удалось загрузить расчёт.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [skuId, destination, currency]);

  const total = quote?.totalRange
    ? `${amount(quote.totalRange[0], currency)} – ${amount(quote.totalRange[1], currency)}`
    : quote?.total !== null && quote?.total !== undefined
      ? amount(quote.total, currency)
      : quote?.subtotalKnown != null ? `${amount(quote.subtotalKnown, currency)} · уточняется` : "Уточняется";

  return <section className={styles.calculator} aria-label="Расчёт автомобиля под ключ">
    <DossierDestinationSelector initialDestination={initialDestination} initialCurrency={initialCurrency} />
    <div className="dossier-total">
      <span>{quote?.totalRange ? "Диапазон предварительной цены под ключ" : "Предварительная цена под ключ"}</span>
      <strong>{total}</strong>
      <small>{destination === "ru" ? "с доставкой и оформлением в России" : "с доставкой и оформлением в Беларуси"}</small>
      {quote?.totalRange && destination === "by" ? <small className={styles.rangeNote}>Пока известен только год регистрации. Пошлину и утильсбор уточним по документам автомобиля.</small> : null}
    </div>
    <details className="dossier-calculation" open>
      <summary><Calculator size={15} />Расчёт цены <span>⌄</span></summary>
      <div className="dossier-client-table">
        {loading ? <p><span>Загружаем расчёт</span><b>…</b></p> : null}
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        {quote?.lines.map((line, index) => <p className={line.label === "Автомобиль" ? "is-emphasis" : ""} key={`${line.label}-${index}`}><span>{line.label}</span><b>{lineAmount(line, currency)}</b></p>)}
        {quote ? <>
          {quote.total !== null || quote.totalRange ? <p className="is-total"><span>Итого в {destination === "ru" ? "России" : "Беларуси"}</span><b>{total}</b></p> : null}
          {quote.total === null && !quote.totalRange ? <p className="is-total"><span>Окончательная сумма</span><b>Уточняется</b></p> : null}
          {!quote.complete ? <p className={styles.estimateNote}><span>Итоговую сумму подтвердим по документам автомобиля</span></p> : null}
          {quote.rateDate ? <small className="dossier-rate-note">Курс расчёта на {quote.rateDate}</small> : null}
        </> : null}
      </div>
    </details>
  </section>;
}
