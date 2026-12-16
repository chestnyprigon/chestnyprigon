"use client";

import { type FormEvent, useState } from "react";
import { display, lines, type Offer } from "@/lib/china/turnkey-pricing";
import { ArrowRight, Check, X } from "lucide-react";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import styles from "./ChinaInquiry.module.css";

type InquiryVehicle = Pick<
  ChinaCatalogDetail,
  | "sku_id"
  | "registration_year"
  | "mileage_km"
  | "source_url"
  | "price_cny"
  | "price_type_ru"
  | "main_photo_url"
  | "trim_en"
>;

export function ChinaInquiry({
  car,
  title,
  currency,
  destination: initialDestination,
  offer,
  preferential = true,
}: {
  car: InquiryVehicle;
  title: string;
  currency: "USD" | "BYN" | "RUB" | "EUR";
  destination: "by" | "ru";
  offer: Offer;
  preferential?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const destination = initialDestination.toUpperCase();
  const displayPrice = display(offer, initialDestination, currency, preferential);
  const action = offer.quote.full ? "Оставить заявку" : "Получить расчёт";
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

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
          name: fields.get("name"),
          phone: fields.get("phone"),
          message: fields.get("message"),
          source: "vehicle",
          vehicleSnapshot: {
            source: "Dongchedi",
            photo: car.main_photo_url,
            trim: car.trim_en,
            sourceId: car.sku_id,
            title,
            firstRegistration: car.registration_year,
            mileageKm: car.mileage_km,
            sourceUrl: car.source_url,
            displayPrice,
            displayCurrency: currency,
            priceType: car.price_type_ru,
          },
          calculationSnapshot: {
            type: "catalog_china",
            source: "China",
            destination,
            includesGovernment: offer.quote.full,
            lines: lines(offer, initialDestination, currency, preferential),
            preferential,
            rateDate: offer.quote.date,
            sourcePriceCny: car.price_cny,
            displayPrice,
            displayCurrency: currency,
            sourcePriceLabel: car.price_type_ru,
          },
          pageUrl: window.location.href,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(result.error || "Не удалось отправить заявку.");
      setSent(true);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Попробуйте ещё раз.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        className="dossier-lead"
        type="button"
        onClick={() => {
          setOpen(true);
          setSent(false);
          setError("");
        }}
      >
        {action} <ArrowRight size={17} />
      </button>
      {open ? (
        <div
          className="consult-modal-backdrop"
          onMouseDown={() => setOpen(false)}
        >
          <div
            className={`consult-modal ${styles.modal}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="china-inquiry-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="consult-close"
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Закрыть"
            >
              <X />
            </button>
            {sent ? (
              <div className="lead-success">
                <Check />
                <b>Заявка принята</b>
                <span>Мы свяжемся с вами по этому автомобилю.</span>
              </div>
            ) : (
              <>
                <header className="vehicle-lead-heading">
                  <p className="premium-kicker">
                    <span />
                    Запрос по автомобилю из Китая
                  </p>
                  <h2 id="china-inquiry-title">{title}</h2>
                  {displayPrice || car.registration_year ? (
                    <p>
                      {displayPrice ? `Цена ${displayPrice}` : null}
                      {displayPrice && car.registration_year ? " · " : null}
                      {car.registration_year || null}
                    </p>
                  ) : null}
                </header>
                <form className="vehicle-lead-form" onSubmit={submit}>
                  <p>
                    {destination === "RU"
                      ? "Россия · Москва"
                      : "Беларусь · Минск"}
                  </p>
                  <div className="vehicle-lead-grid">
                    <label>
                      <span>Ваше имя</span>
                      <input
                        name="name"
                        placeholder="Например, Евгений"
                        autoComplete="name"
                        required
                        minLength={2}
                      />
                    </label>
                    <label>
                      <span>Телефон</span>
                      <input
                        name="phone"
                        placeholder="+375 (__) ___-__-__"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        minLength={6}
                      />
                    </label>
                  </div>
                  <label>
                    <span>
                      Комментарий <i>необязательно</i>
                    </span>
                    <textarea
                      name="message"
                      placeholder="Ваш вопрос по автомобилю"
                      rows={3}
                      maxLength={1000}
                    />
                  </label>
                  <footer>
                    <small>
                      Отправляя заявку, вы соглашаетесь с обработкой
                      персональных данных.
                    </small>
                    <button type="submit" disabled={sending}>
                      {sending ? "Отправляем…" : action} <ArrowRight />
                    </button>
                  </footer>
                  {error ? (
                    <p className="vehicle-lead-error" role="alert">
                      {error}
                    </p>
                  ) : null}
                </form>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
