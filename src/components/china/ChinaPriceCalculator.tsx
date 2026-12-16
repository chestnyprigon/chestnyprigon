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
}: {
  offer: Offer;
  destination: Market;
  currency: Currency;
}) {
  const full = offer.quote.full;
  const [amount, pair] = display(offer, destination, currency).split(" (");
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
        <strong>
          {amount}{" "}
          <InfoTooltip label="О предварительной цене">
            {notice(full)}
          </InfoTooltip>
        </strong>
        {pair && <small>({pair}</small>}
      </div>
      <details className="dossier-calculation" open>
        <summary>
          <Calculator size={15} />
          Расчёт цены <span>⌄</span>
        </summary>
        <div className="dossier-client-table">
          {lines(offer, destination, currency).map(({ label, amount }, i) => (
            <p className={i === 0 ? "is-emphasis" : undefined} key={label}>
              <span>{label}</span>
              <b>{money(amount, currency)}</b>
            </p>
          ))}
          <p className="is-emphasis">
            <span>{full ? "Итого" : "Итого без госплатежей"}</span>
            <b>{amount}</b>
          </p>
        </div>
      </details>
    </section>
  );
}
