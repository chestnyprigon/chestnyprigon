"use client";

import { useEffect, useState } from "react";
import { Calculator } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { DossierDestinationSelector } from "@/components/pricing/DossierDestinationSelector";
import { InfoTooltip } from "@/components/mobile-de/InfoTooltip";
import type { ChinaTurnkeyDisplayQuote } from "@/lib/china/turnkey-pricing";
import styles from "./ChinaPriceCalculator.module.css";

type Currency = "USD" | "BYN" | "RUB" | "EUR";

function amount(value: number, currency: Currency) {
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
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
  const requestKey = `${skuId}|${destination}|${currency}`;
  const [request, setRequest] = useState<{ key: string; quote: ChinaTurnkeyDisplayQuote | null; error: string; loading: boolean }>({ key: "", quote: null, error: "", loading: true });

  useEffect(() => {
    const controller = new AbortController();
    const key = `${skuId}|${destination}|${currency}`;
    fetch(`/api/catalog/china/${encodeURIComponent(skuId)}/price`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destination: destination === "by" ? "BY" : "RU", currency }),
      signal: controller.signal,
    }).then(async (response) => {
      const payload = await response.json() as { quote?: ChinaTurnkeyDisplayQuote; error?: string };
      if (!response.ok || !payload.quote) throw new Error(payload.error || "Не удалось загрузить расчёт.");
      setRequest({ key, quote: payload.quote, error: "", loading: false });
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setRequest({ key, quote: null, error: cause instanceof Error ? cause.message : "Не удалось загрузить расчёт.", loading: false });
    });
    return () => controller.abort();
  }, [skuId, destination, currency]);

  const currentRequest = request.key === requestKey ? request : null;
  const quote = currentRequest?.quote ?? null;
  const error = currentRequest?.error ?? "";
  const loading = currentRequest?.loading ?? true;
  const completeQuote = quote?.complete && quote.total !== null;

  return <section className={styles.calculator} aria-label="Расчёт автомобиля под ключ">
    <DossierDestinationSelector initialDestination={initialDestination} initialCurrency={initialCurrency} />
    {loading ? <p><span>Загружаем расчёт</span><b>…</b></p> : null}
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {completeQuote ? <>
      <div className="dossier-total">
        <span>Предварительная цена под ключ</span>
        <strong>{amount(quote.total!, currency)}<InfoTooltip label="Пояснение к предварительной цене">Предварительный расчёт по данным объявления и выбранной комплектации.</InfoTooltip></strong>
        <small>{destination === "ru" ? "с доставкой и оформлением в России" : "с доставкой и оформлением в Беларуси"}</small>
      </div>
      <details className="dossier-calculation" open>
        <summary><Calculator size={15} />Расчёт цены <span>⌄</span></summary>
        <div className="dossier-client-table">
          {quote.lines.filter((line) => line.amount !== null).map((line, index) => <p className={line.label === "Автомобиль" ? "is-emphasis" : ""} key={`${line.label}-${index}`}><span>{line.label}</span><b>{amount(line.amount!, currency)}</b></p>)}
          {quote.rateDate ? <small className="dossier-rate-note">Курс расчёта на {quote.rateDate}</small> : null}
        </div>
      </details>
    </> : null}
  </section>;
}
