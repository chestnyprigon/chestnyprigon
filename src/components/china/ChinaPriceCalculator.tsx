"use client";

import { Calculator } from "lucide-react";
import { DossierDestinationSelector } from "@/components/pricing/DossierDestinationSelector";
import { InfoTooltip } from "@/components/mobile-de/InfoTooltip";
import {
  display,
  lines,
  money,
  notice,
  type Currency,
  type Market,
  type Offer,
} from "@/lib/china/turnkey-pricing";
import styles from "./ChinaPriceCalculator.module.css";

export function ChinaPriceCalculator({
  offer,
  destination,
  currency,
  preferential,
  onPreferentialChange,
}: {
  offer: Offer;
  destination: Market;
  currency: Currency;
  preferential: boolean;
  onPreferentialChange: (value: boolean) => void;
}) {
  const full = offer.quote.full;
  const formatted = display(offer, destination, currency, preferential);
  const [amount, pair] = formatted.split(" (");
  return (
    <section className={styles.calculator} aria-label="Расчёт автомобиля">
      <DossierDestinationSelector
        initialDestination={destination}
        initialCurrency={currency}
      />
      <div className="dossier-total">
        <span>
          {full
            ? "Предварительная цена под ключ"
            : "Предварительная стоимость с доставкой"}
        </span>
        <strong className={destination === "by" ? "china-total-price" : undefined}>
          {amount}{" "}
          <InfoTooltip label="О предварительной цене">
            {notice(full)}
          </InfoTooltip>
        </strong>
        {pair && <small>({pair}</small>}
      </div>
      {destination === "by" && full ? (
        <div className="dossier-preferential-block">
          <label className="dossier-preferential">
            <input type="checkbox" checked={preferential} onChange={(event) => onPreferentialChange(event.target.checked)} />
            <span>Льготная растаможка 50% <b className={preferential ? "" : "is-off"}>{preferential ? "Включена" : "Выключена"}</b></span>
          </label>
        </div>
      ) : null}
      <details className="dossier-calculation" open>
        <summary>
          <Calculator size={15} />
          Расчёт цены <span>⌄</span>
        </summary>
        <div className="dossier-client-table">
          {lines(offer, destination, currency, preferential).map(({ label, amount }, i) => (
            <p className={i === 0 ? "is-emphasis" : undefined} key={label}>
              <span>{label}</span>
              <b>{money(amount, currency)}</b>
            </p>
          ))}
          <p className="is-emphasis">
            <span>{full ? "Итого" : "Итого без госплатежей"}</span>
            <b>{formatted.split(" (")[0]}</b>
          </p>
        </div>
      </details>
    </section>
  );
}
