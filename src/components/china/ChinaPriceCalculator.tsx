"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import type { ChinaTurnkeyQuote } from "@/lib/china/turnkey-pricing";
import styles from "./ChinaPriceCalculator.module.css";

function amount(value: number | null, currency: "USD" | "RUB" | "EUR" | "BYN") {
  if (value == null) return "Уточняется";
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export function ChinaPriceCalculator({ car, initialDestination, initialCurrency }: { car: ChinaCatalogDetail; initialDestination: "by" | "ru"; initialCurrency: "USD" | "BYN" | "RUB" | "EUR" }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [destination, setDestination] = useState<"BY" | "RU">(initialDestination === "ru" ? "RU" : "BY");
  const [currency, setCurrency] = useState(initialCurrency);
  const [quote, setQuote] = useState<ChinaTurnkeyQuote | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const allowedCurrencies = destination === "BY" ? ["USD", "BYN"] as const : ["RUB", "USD", "EUR"] as const;
  function persistPreference(nextDestination: "BY" | "RU", nextCurrency: "USD" | "BYN" | "RUB" | "EUR") {
    document.cookie = `cp_destination=${nextDestination === "BY" ? "by" : "ru"}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.cookie = `cp_currency=${nextCurrency}; Path=/; Max-Age=31536000; SameSite=Lax`;
    const params = new URLSearchParams(search.toString());
    params.set("destination", nextDestination === "BY" ? "by" : "ru");
    params.set("currency", nextCurrency);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/catalog/china/${encodeURIComponent(car.sku_id)}/price`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ destination, currency }), signal: controller.signal,
    }).then(async (response) => {
      const payload = await response.json() as { quote?: ChinaTurnkeyQuote; error?: string };
      if (!response.ok || !payload.quote) throw new Error(payload.error || "Не удалось загрузить расчёт.");
      setQuote(payload.quote);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Не удалось загрузить расчёт.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [car.sku_id, destination, currency]);

  return <section className={styles.calculator} aria-labelledby="china-price-title">
    <header><div><span>КАТАЛОГ КИТАЯ</span><h2 id="china-price-title">Расчёт под ключ</h2></div></header>
    <div className={styles.tabs} role="group" aria-label="Направление доставки">
      <button type="button" aria-pressed={destination === "BY"} onClick={() => { const nextCurrency = currency === "RUB" || currency === "EUR" ? "USD" : currency; setDestination("BY"); setCurrency(nextCurrency); persistPreference("BY", nextCurrency); setLoading(true); setError(""); setQuote(null); }}>До Минска</button>
      <button type="button" aria-pressed={destination === "RU"} onClick={() => { const nextCurrency = currency === "BYN" ? "RUB" : currency; setDestination("RU"); setCurrency(nextCurrency); persistPreference("RU", nextCurrency); setLoading(true); setError(""); setQuote(null); }}>До Москвы</button>
    </div>
    <label className={styles.currency}><span>Валюта расчёта</span><select value={currency} onChange={(event) => { const nextCurrency = event.target.value as typeof currency; setCurrency(nextCurrency); persistPreference(destination, nextCurrency); setLoading(true); setError(""); setQuote(null); }}>{allowedCurrencies.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
    {loading ? <p className={styles.status}>Считаю по актуальным курсам валют…</p> : null}
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {quote ? <>
      <div className={styles.total}><span>{quote.complete ? "Итоговая оценка" : quote.totalRange ? "Ориентировочный диапазон" : "Известная часть расчёта"}</span><strong>{quote.totalRange ? `${amount(quote.totalRange[0], quote.currency)} – ${amount(quote.totalRange[1], quote.currency)}` : `${amount(quote.total ?? quote.subtotalKnown, quote.currency)}${quote.total !== null ? "" : " + уточнение"}`}</strong><small>{quote.complete ? "Предварительно, до проверки документов" : "Полная сумма пока не подтверждена"}</small></div>
      <dl className={styles.lines}>{quote.lines.map((line, index) => <div key={`${line.label}-${index}`}><dt>{line.label}{line.note ? <small>{line.note}</small> : null}</dt><dd>{amount(line.amount, line.currency)}</dd></div>)}</dl>
      {quote.missing.length ? <div className={styles.missing}><b>Нужно уточнить</b><ul>{quote.missing.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
      {quote.rateDate ? <p className={styles.rate}>Расчёт по курсу на {quote.rateDate}</p> : null}
    </> : null}
    <p className={styles.disclaimer}>Итоговая сумма предварительная. Перед покупкой проверяем документы и стоимость доставки.</p>
  </section>;
}
