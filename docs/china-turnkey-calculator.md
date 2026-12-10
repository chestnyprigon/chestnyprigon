# China catalog turnkey calculator

The China listing page has a local-only price calculator with routes to Minsk and Moscow. It reads the current normalized China listing, obtains daily official exchange rates, and keeps commercial charges separate from government estimates. It does not write a price snapshot to SQLite or Supabase.

## Client tariffs

| Item | Amount | Route |
|---|---:|---|
| Vehicle delivery to Horgos, package included | USD 1,650 | Minsk and Moscow |
| Transfer commission | 2% of vehicle price only | Minsk and Moscow |
| Service | USD 500 | Minsk and Moscow |
| Horgos to Minsk | USD 2,500 | Minsk |
| Horgos to Moscow | USD 2,500 | Moscow; same provisional tariff as Minsk, per client instruction |

The 2% commission base is an explicit implementation assumption because only the rate was supplied. It does not include freight.

## Minsk

- Vehicle price and dollar-denominated commercial charges use official NBRB CNY, USD and EUR rates.
- The preliminary duty uses the same preferential 50% profile and displacement/age formula currently used in the Korea and Europe catalog calculations. Since the local China data contains only the registration year, both ends of that year are evaluated. If the age band changes during the year, the UI shows a range instead of a single duty.
- The Belarus utilization fee uses the age-based BYN values currently configured in the Europe catalog. The fixed EUR 400 value in the Korea profile is a retained legacy client tariff and is not added as another government payment here.
- EUR 150 for SVH/declarant and EUR 40 customs processing follow the existing Korea calculation profile.
- EV import treatment is not estimated with the ICE displacement formula. The quote remains incomplete and names the missing classification decision.

The result is a preliminary profile estimate. It requires confirmation of the vehicle's customs classification, first-registration date, and eligibility for the preferential rate before a purchase.

## Moscow

- The listing's CNY price converts to RUB using the CBR daily CNY rate. USD freight and service charges convert using CBR USD; the SVH/declarant amount uses CBR EUR.
- The statutory estimate delegates to the existing Vehicle Power TKS calculator. Listing power is marked estimated and the first-registration date is year-only.
- Horgos-to-Moscow freight uses the same provisional USD 2,500 tariff as the Minsk route, per client instruction.
- If TKS is not configured or does not return a result, the missing government calculation is reported.

## Files

- Server calculation: `src/lib/china/turnkey-pricing.ts`
- Calculator UI: `src/components/china/ChinaPriceCalculator.tsx`
- API: `src/app/api/catalog/china/[id]/price/route.ts`
- Rate readers: `src/lib/pricing/nbrb-rates.ts`, `src/lib/pricing/cbr-rates.ts`

The API is rate-limited in process memory and returns `Cache-Control: no-store`. The configured default source remains the local prepared publication database while running the local catalog.
