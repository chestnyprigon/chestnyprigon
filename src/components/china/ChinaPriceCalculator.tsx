"use client";

import { useEffect, useState } from "react";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import { formatCny } from "@/lib/china/format";
import type { ChinaTurnkeyQuote } from "@/lib/china/turnkey-pricing";
import styles from "./ChinaPriceCalculator.module.css";

function amount(value: number | null, currency: "USD" | "RUB" | "EUR" | "BYN") {
  if (value == null) return "Уточняется";
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export function ChinaPriceCalculator({ car }: { car: ChinaCatalogDetail }) {
  const [destination, setDestination] = useState<"BY" | "RU">("BY");
  const [quote, setQuote] = useState<ChinaTurnkeyQuote | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/catalog/china/${encodeURIComponent(car.sku_id)}/price`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ destination }), signal: controller.signal,
    }).then(async (response) => {
      const payload = await response.json() as { quote?: ChinaTurnkeyQuote; error?: string };
      if (!response.ok || !payload.quote) throw new Error(payload.error || "Не удалось загрузить расчёт.");
      setQuote(payload.quote);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Не удалось загрузить расчёт.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [car.sku_id, destination]);

  return <section className={styles.calculator} aria-labelledby="china-price-title">
    <header><div><span>КАТАЛОГ КИТАЯ</span><h2 id="china-price-title">Расчёт под ключ</h2></div><b>{formatCny(car.price_cny)}</b></header>
    <div className={styles.tabs} role="group" aria-label="Направление доставки">
      <button type="button" aria-pressed={destination === "BY"} onClick={() => { setDestination("BY"); setLoading(true); setError(""); setQuote(null); }}>До Минска</button>
      <button type="button" aria-pressed={destination === "RU"} onClick={() => { setDestination("RU"); setLoading(true); setError(""); setQuote(null); }}>До Москвы</button>
    </div>
    {loading ? <p className={styles.status}>Считаю по актуальным курсам валют…</p> : null}
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {quote ? <>
      <div className={styles.total}><span>{quote.complete ? "Итоговая оценка" : quote.totalRange ? "Ориентировочный диапазон" : "Известная часть расчёта"}</span><strong>{quote.totalRange ? `${amount(quote.totalRange[0], quote.currency)} – ${amount(quote.totalRange[1], quote.currency)}` : `${amount(quote.total ?? quote.subtotalKnown, quote.currency)}${quote.total !== null ? "" : " + уточнение"}`}</strong><small>{quote.complete ? "Предварительно, до проверки документов" : "Полная сумма пока не подтверждена"}</small></div>
      <dl className={styles.lines}>{quote.lines.map((line, index) => <div key={`${line.label}-${index}`}><dt>{line.label}{line.note ? <small>{line.note}</small> : null}</dt><dd>{amount(line.amount, line.currency)}</dd></div>)}</dl>
      {quote.missing.length ? <div className={styles.missing}><b>Нужно уточнить</b><ul>{quote.missing.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
      {quote.governmentRules ? <p className={styles.note}>{quote.governmentRules}</p> : null}
      {quote.assumptions.map((item) => <p className={styles.note} key={item}>{item}</p>)}
      {quote.rateDate ? <p className={styles.rate}>Курс НБРБ: {quote.rateDate}</p> : null}
    </> : null}
    <p className={styles.disclaimer}>Предварительный ориентир по данным объявления. Итог зависит от документов, даты регистрации, таможенной классификации и подтверждения тарифов перевозчика.</p>
  </section>;
}
