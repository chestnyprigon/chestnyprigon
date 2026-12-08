begin;

alter table public.mobile_de_catalog_listings
  drop constraint if exists mobile_de_catalog_visibility_requires_approved_data,
  add constraint mobile_de_catalog_visibility_requires_approved_data check (
    not catalog_visible or (
      price_currency = 'EUR'
      and price_amount > 0
      and primary_image_url is not null
      and not is_new_vehicle
      and (
        (
          customer_cohort = 'mobile_de_fresh_2026'
          and first_registration_precision in ('year', 'month', 'day')
          and registration_year between 2022 and 2025
          and source_status in ('active', 'unknown')
          and proof_status = 'customer_selected'
          and (
            (
              transport_class = 'CAR' and pricing_mode = 'calculated' and mileage_km <= 100000
              and (
                (source_payload->>'collection_strategy' = 'STRATEGY_1_EU_4BRANDS'
                  and upper(make) in ('AUDI','VW','VOLKSWAGEN','BMW','MERCEDES','MERCEDES-BENZ')
                  and price_category_eligible
                  and (price_category is null or price_category in ('Sehr guter Preis', 'Guter Preis', 'Fairer Preis')))
                or model_group in ('Renault Megane','Peugeot 308','Peugeot 3008','Citroen Spacetourer','Citroen Grand C4 Spacetourer','SEAT Ateca','Opel Insignia')
              )
            )
            or
            (
              transport_class = 'VAN' and pricing_mode = 'manager_consultation'
              and mileage_km <= 150000 and fuel_type = 'DIESEL'
              and model_group in ('Mercedes-Benz Sprinter','Volkswagen Crafter','MAN TGE','Fiat Ducato')
            )
          )
        )
        or
        (
          customer_cohort = 'mobile_de_fresh_2026'
          and first_registration_precision in ('month', 'day')
          and registration_year between 2022 and 2025
          and source_status = 'active'
          and proof_status = 'customer_selected'
          and (nullif(btrim(body_type), '') is not null or source_payload->>'incomplete_specs_approval' = '2026-12-08')
          and (nullif(btrim(drive), '') is not null or source_payload->>'incomplete_specs_approval' = '2026-12-08')
          and (nullif(btrim(color), '') is not null or source_payload->>'incomplete_specs_approval' = '2026-12-08')
          and (nullif(btrim(transmission), '') is not null or source_payload->>'incomplete_specs_approval' = '2026-12-08')
          and (
            fuel_type in ('PETROL', 'DIESEL', 'HYBRID')
            or (fuel_type = 'OTHER' and pricing_mode = 'manager_consultation'
              and source_payload->>'incomplete_specs_manager_quote_approval' = '2026-12-08' and engine_cc > 0)
          )
          and source_payload->>'collection_strategy' in ('STRATEGY_1_EU_4BRANDS', 'STRATEGY_2_TARGETED_MODELS')
          and (
            (
              transport_class = 'CAR' and pricing_mode = 'calculated'
              and mileage_km <= 100000 and engine_cc > 0
              and (
                (
                  source_payload->>'collection_strategy' = 'STRATEGY_1_EU_4BRANDS'
                  and upper(make) in ('AUDI','VW','VOLKSWAGEN','BMW','MERCEDES','MERCEDES-BENZ')
                  and model is not null and price_category_eligible
                  and price_category in ('Sehr guter Preis', 'Guter Preis', 'Fairer Preis')
                )
                or
                (
                  source_payload->>'collection_strategy' = 'STRATEGY_2_TARGETED_MODELS'
                  and model_group in ('Renault Megane','Peugeot 308','Peugeot 3008','SEAT Ateca','Opel Insignia')
                )
              )
            )
            or
            (
              transport_class = 'CAR' and pricing_mode = 'manager_consultation'
              and mileage_km <= 100000
              and source_payload->>'collection_strategy' = 'STRATEGY_2_TARGETED_MODELS'
              and source_payload->>'incomplete_specs_manager_quote_approval' = '2026-12-08'
              and model_group in ('Renault Megane','Peugeot 308','Peugeot 3008','SEAT Ateca','Opel Insignia')
              and (
                (fuel_type in ('PETROL','DIESEL','HYBRID') and (engine_cc is null or engine_cc <= 10))
                or (fuel_type = 'OTHER' and engine_cc > 0)
                or (fuel_type = 'HYBRID' and engine_cc is null and source_id in ('60150724835968','59579898947584')
                  and nullif(source_payload->>'incomplete_specs_powertrain_evidence','') is not null)
              )
            )
            or
            (
              transport_class = 'VAN' and pricing_mode = 'manager_consultation'
              and mileage_km <= 100000
              and source_payload->>'collection_strategy' = 'STRATEGY_1_EU_4BRANDS'
              and upper(make) in ('AUDI','VW','VOLKSWAGEN','BMW','MERCEDES','MERCEDES-BENZ')
              and body_type in ('Van/Minibus', 'Другой тип кузова')
              and model_group in (
                'BMW 218 Active Tourer','BMW 220 Active Tourer','BMW 216 Active Tourer','BMW 225 Active Tourer','BMW 218 Gran Tourer','BMW 218',
                'Mercedes-Benz T-Klasse','Mercedes-Benz B 180','Mercedes-Benz B 200','Mercedes-Benz B 250',
                'Volkswagen Caddy','Volkswagen Caddy Maxi','Volkswagen Touran','Volkswagen Sharan'
              )
              and price_category_eligible
              and price_category in ('Sehr guter Preis', 'Guter Preis', 'Fairer Preis')
            )
            or
            (
              transport_class = 'VAN' and pricing_mode = 'manager_consultation'
              and mileage_km <= 150000
              and source_payload->>'collection_strategy' = 'STRATEGY_2_TARGETED_MODELS'
              and model_group in ('Mercedes-Benz Sprinter','Volkswagen Crafter','MAN TGE','Fiat Ducato')
              and fuel_type = 'DIESEL'
              and body_type in ('Cargo Van','Flatbed Truck','Box Truck','Light Commercial Vehicle','Minibus','Van/Minibus','Chassis Cab','Special Truck','Special Purpose Vehicle','Other','Wagon')
            )
            or
            (
              transport_class = 'VAN' and pricing_mode = 'manager_consultation'
              and mileage_km <= 100000
              and source_payload->>'collection_strategy' = 'STRATEGY_2_TARGETED_MODELS'
              and model_group = 'Citroen Spacetourer'
              and body_type in ('Van/Minibus','Wagon')
            )
          )
        )
        or
        (
          customer_cohort = 'customer_europe_2026'
          and first_registration_precision in ('year', 'month', 'day')
          and registration_year between 2022 and 2023
          and source_status in ('active', 'unknown')
          and proof_status = 'customer_selected'
          and (
            (transport_class = 'CAR' and mileage_km <= 100000)
            or (transport_class = 'VAN' and mileage_km <= 150000 and fuel_type = 'DIESEL')
          )
        )
        or
        (
          customer_cohort = 'legacy_proven'
          and first_registration_precision in ('month', 'day')
          and source_status = 'active'
          and proof_status = 'proven_verified'
          and registration_year between 2022 and 2025
          and power_ps <= 160
          and mileage_km <= 100000
          and price_category_eligible
          and (price_category is null or price_category in ('Sehr guter Preis', 'Guter Preis', 'Fairer Preis'))
        )
      )
    )
  );

commit;
