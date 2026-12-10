"use client";

import { type FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, X } from "lucide-react";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import styles from "./ChinaInquiry.module.css";

type InquiryVehicle = Pick<ChinaCatalogDetail, "sku_id" | "registration_year" | "mileage_km" | "source_url" | "price_cny" | "price_type_ru">;

export function ChinaInquiry({ car, title, currency, destination: initialDestination, displayPrice }: { car: InquiryVehicle; title: string; currency: "USD" | "BYN" | "RUB" | "EUR"; destination: "by" | "ru"; displayPrice: string }) {
  const search = useSearchParams();
  const [open, setOpen] = useState(false);
  const [destination, setDestination] = useState<"BY" | "RU">(initialDestination === "ru" ? "RU" : "BY");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const value = search.get("destination");
    if (value === "by" || value === "ru") setDestination(value === "ru" ? "RU" : "BY");
  }, [search]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fields.get("name"), phone: fields.get("phone"), message: fields.get("message"), source: "vehicle",
          vehicleSnapshot: {
            source: "Dongchedi", sourceId: car.sku_id, title, firstRegistration: car.registration_year,
            mileageKm: car.mileage_km, sourceUrl: car.source_url, displayPrice, displayCurrency: currency, priceType: car.price_type_ru,
          },
          calculationSnapshot: {
            type: "manager_consultation", source: "China", destination,
            sourcePriceCny: car.price_cny, displayPrice, displayCurrency: currency, sourcePriceLabel: car.price_type_ru,
            note: "Стоимость доставки, пошлин и оформления запрошена у менеджера; итог не рассчитан автоматически.",
          },
          pageUrl: window.location.href,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Не удалось отправить заявку.");
      setSent(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Попробуйте ещё раз.");
    } finally {
      setSending(false);
    }
  }

  return <>
    <button className={styles.button} type="button" onClick={() => { setOpen(true); setSent(false); setError(""); }}>
      Запросить расчёт доставки <ArrowRight size={17} />
    </button>
    {open ? <div className="consult-modal-backdrop" onMouseDown={() => setOpen(false)}>
      <div className={`consult-modal ${styles.modal}`} role="dialog" aria-modal="true" aria-labelledby="china-inquiry-title" onMouseDown={(event) => event.stopPropagation()}>
        <button className="consult-close" type="button" onClick={() => setOpen(false)} aria-label="Закрыть"><X /></button>
        {sent ? <div className="lead-success"><Check /><b>Заявка принята</b><span>Менеджер уточнит стоимость доставки и оформления этого автомобиля.</span></div> : <>
          <header className="vehicle-lead-heading"><p className="premium-kicker"><span />Запрос по автомобилю из Китая</p><h2 id="china-inquiry-title">{title}</h2><p>Цена {displayPrice} · {car.registration_year || "год не указан"}</p><small>Итоговая стоимость будет рассчитана менеджером после уточнения маршрута и параметров оформления.</small></header>
          <form className="vehicle-lead-form" onSubmit={submit}>
            <label><span>Куда планируется доставка</span><select value={destination} onChange={(event) => setDestination(event.target.value as "BY" | "RU")}><option value="BY">Беларусь</option><option value="RU">Россия</option></select></label>
            <div className="vehicle-lead-grid"><label><span>Ваше имя</span><input name="name" placeholder="Например, Евгений" autoComplete="name" required minLength={2} /></label><label><span>Телефон</span><input name="phone" placeholder="+375 (__) ___-__-__" inputMode="tel" autoComplete="tel" required minLength={6} /></label></div>
            <label><span>Комментарий <i>необязательно</i></span><textarea name="message" placeholder="Ваш вопрос по автомобилю" rows={3} maxLength={1000} /></label>
            <footer><small>Отправляя заявку, вы соглашаетесь с обработкой персональных данных.</small><button type="submit" disabled={sending}>{sending ? "Отправляем…" : "Запросить расчёт"} <ArrowRight /></button></footer>
            {error ? <p className="vehicle-lead-error" role="alert">{error}</p> : null}
          </form>
        </>}
      </div>
    </div> : null}
  </>;
}
