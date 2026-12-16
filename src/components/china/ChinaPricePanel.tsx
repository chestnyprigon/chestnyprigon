"use client";

import { useState } from "react";
import { ChinaInquiry } from "./ChinaInquiry";
import { ChinaPriceCalculator } from "./ChinaPriceCalculator";
import type { ChinaCatalogDetail } from "@/lib/china/types";
import type { Currency, Market, Offer } from "@/lib/china/turnkey-pricing";

export function ChinaPricePanel({
  offer,
  destination,
  currency,
  car,
  title,
}: {
  offer: Offer;
  destination: Market;
  currency: Currency;
  car: Pick<ChinaCatalogDetail, "sku_id" | "registration_year" | "mileage_km" | "source_url" | "price_cny" | "price_type_ru" | "main_photo_url" | "trim_en">;
  title: string;
}) {
  const [preferential, setPreferential] = useState(true);
  return (
    <>
      <ChinaPriceCalculator
        offer={offer}
        destination={destination}
        currency={currency}
        preferential={preferential}
        onPreferentialChange={setPreferential}
      />
      <ChinaInquiry
        car={car}
        title={title}
        currency={currency}
        destination={destination}
        offer={offer}
        preferential={preferential}
      />
    </>
  );
}
