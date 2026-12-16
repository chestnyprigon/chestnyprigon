import { InfoTooltip } from "@/components/mobile-de/InfoTooltip";
import {
  display,
  notice,
  type Offer,
  type Currency,
  type Market,
} from "@/lib/china/turnkey-pricing";
import styles from "@/app/catalog/china/china.module.css";

export function ChinaCatalogTurnkeyPrice({
  offer,
  currency,
  destination,
}: {
  offer?: Offer;
  currency: Currency;
  destination: Market;
}) {
  if (!offer) return null;
  const [amount, pair] = display(offer, destination, currency).split(" (");
  return (
    <div className={styles.turnkeyPrice}>
      <strong>
        <span>{amount}</span>{" "}
        <InfoTooltip label="О предварительной цене">
          {notice(offer.quote.full)}
        </InfoTooltip>
      </strong>
      {pair && <small>({pair}</small>}
    </div>
  );
}
