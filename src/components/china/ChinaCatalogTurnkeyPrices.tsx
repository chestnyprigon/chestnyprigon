"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import styles from "@/app/catalog/china/china.module.css";

type Currency = "USD" | "BYN" | "RUB" | "EUR";
type PriceMap = Record<string, number | null>;
const PriceContext = createContext<PriceMap | null>(null);

export function ChinaCatalogPriceProvider({ skuIds, destination, currency, children }: {
  skuIds: string[];
  destination: "by" | "ru";
  currency: Currency;
  children: ReactNode;
}) {
  const [result, setResult] = useState<{ key: string; prices: PriceMap }>({ key: "", prices: {} });
  const idsKey = skuIds.join(",");
  const key = `${destination}|${currency}|${idsKey}`;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/catalog/china/prices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skuIds: idsKey.split(","), destination: destination === "by" ? "BY" : "RU", currency }),
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("Turnkey prices unavailable");
      const payload = await response.json() as { prices?: PriceMap };
      setResult({ key, prices: payload.prices ?? {} });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, prices: {} });
    });
    return () => controller.abort();
  }, [key, idsKey, destination, currency]);

  return <PriceContext.Provider value={result.key === key ? result.prices : null}>{children}</PriceContext.Provider>;
}

export function ChinaCatalogTurnkeyPrice({ skuId, currency }: { skuId: string; currency: Currency }) {
  const prices = useContext(PriceContext);
  const value = prices?.[skuId];
  if (!prices) return <div className={styles.turnkeyPricePlaceholder} aria-hidden="true" />;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  const formatted = new Intl.NumberFormat("ru-RU", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);

  return <div className={styles.turnkeyPrice}>
    <span>Предварительная цена под ключ</span>
    <strong>{formatted}</strong>
  </div>;
}
