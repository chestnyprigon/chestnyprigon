import "server-only";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import type { ChinaCatalogDetail, ChinaCatalogFacets, ChinaCatalogFilters, ChinaCatalogPage } from "./types";
import { chinaListingTitle, chinaModelFacet, chinaModelName } from "./model-names";

const execFile = promisify(execFileCallback);
const DEFAULT_DB_PATH = "/Users/koredigital/Developer/mobile.de/cars.china.publication.db";
const PAGE_SIZE = 24;

function normalizeLocalFacets(facets: ChinaCatalogFacets, brand = ""): ChinaCatalogFacets {
  const prices = new Map<string, ChinaCatalogFacets["priceClasses"][number]>();
  for (const item of facets.priceClasses) {
    const label = item.value === "cash_price_negotiable" ? "Цена обсуждается" : "Фиксированная полная цена";
    const current = prices.get(item.value);
    prices.set(item.value, { value: item.value, label, count: (current?.count || 0) + (item.count || 0) });
  }
  return {
    ...facets,
    models: brand ? facets.models.map((item) => chinaModelFacet(brand, item)) : [],
    priceClasses: [...prices.values()],
  };
}

const PYTHON = String.raw`
import sqlite3, json, sys
db, mode, arg = sys.argv[1:4]
conn = sqlite3.connect('file:' + db + '?mode=ro', uri=True)
conn.row_factory = sqlite3.Row
def rows(sql, args=()): return [dict(r) for r in conn.execute(sql, args)]
def row(sql, args=()):
    result = conn.execute(sql, args).fetchone()
    return dict(result) if result else None
def facets(brand=''):
    brands = rows('''SELECT brand_en AS value,brand_ru AS label,count(*) AS count
      FROM publication_candidates_localized GROUP BY brand_en,brand_ru ORDER BY brand_ru''')
    scoped = rows('''SELECT series_ru AS value,series_ru AS label,count(*) AS count
      FROM publication_candidates_localized WHERE (?='' OR brand_en=? COLLATE NOCASE) AND series_ru IS NOT NULL
      GROUP BY series_ru ORDER BY series_ru''', (brand,brand))
    fuels = rows('''SELECT fuel_ru AS value,fuel_ru AS label FROM publication_candidates_localized
      WHERE (?='' OR brand_en=? COLLATE NOCASE) AND fuel_ru IS NOT NULL GROUP BY fuel_ru ORDER BY fuel_ru''',(brand,brand))
    transmissions = rows('''SELECT transmission_ru AS value,transmission_ru AS label FROM publication_candidates_localized
      WHERE (?='' OR brand_en=? COLLATE NOCASE) AND transmission_ru IS NOT NULL GROUP BY transmission_ru ORDER BY transmission_ru''',(brand,brand))
    drives = rows('''SELECT drive_ru AS value,drive_ru AS label FROM publication_candidates_localized
      WHERE (?='' OR brand_en=? COLLATE NOCASE) AND drive_ru IS NOT NULL GROUP BY drive_ru ORDER BY drive_ru''',(brand,brand))
    bodies = rows('''SELECT body_ru AS value,body_ru AS label FROM publication_candidates_localized
      WHERE (?='' OR brand_en=? COLLATE NOCASE) AND body_ru IS NOT NULL GROUP BY body_ru ORDER BY body_ru''',(brand,brand))
    prices = rows('''SELECT price_class AS value,price_type_ru AS label,count(*) AS count
      FROM publication_candidates_localized WHERE (?='' OR brand_en=? COLLATE NOCASE)
      GROUP BY price_class,price_type_ru ORDER BY price_class''',(brand,brand))
    inspections = rows('''SELECT CASE WHEN inspection_report_status = 'detailed_dongchedi_report' THEN 'with' ELSE 'without' END AS value,
      CASE WHEN inspection_report_status = 'detailed_dongchedi_report' THEN 'Полный отчёт Dongchedi' ELSE 'Без полного отчёта' END AS label,
      count(*) AS count FROM publication_candidates_localized WHERE (?='' OR brand_en=? COLLATE NOCASE) GROUP BY value,label ORDER BY value''',(brand,brand))
    run = row("SELECT value FROM preparation_meta WHERE key='run'")
    meta = json.loads(run['value']) if run else {}
    scoped_ranges = row('''SELECT count(*) AS count,min(price_cny) AS priceMin,max(price_cny) AS priceMax,
      min(registration_year) AS yearMin,max(registration_year) AS yearMax FROM publication_candidates_localized
      WHERE (?='' OR brand_en=? COLLATE NOCASE)''',(brand,brand))
    return {'brands':brands,'models':scoped,'fuels':fuels,'transmissions':transmissions,
      'drives':drives,'bodyTypes':bodies,'priceClasses':prices,'inspectionReports':inspections,
      'ranges':scoped_ranges,
      'preparedAt':meta.get('prepared_at_utc')}
if mode == 'facets':
    print(json.dumps(facets(arg),ensure_ascii=False))
elif mode == 'list':
    f = json.loads(arg); where=[]; values=[]
    for column,key,operator in [('brand_en','brand','='),('series_ru','model','='),('registration_year','registrationYearMin','>='),
      ('registration_year','registrationYearMax','<='),('mileage_km','mileageMin','>='),('mileage_km','mileageMax','<='),
      ('displacement_cc','displacementMin','>='),('displacement_cc','displacementMax','<='),('power_hp','powerMinHp','>='),('power_hp','powerMaxHp','<='),
      ('price_cny','priceMin','>='),('price_cny','priceMax','<='),('fuel_ru','fuel','='),('transmission_ru','transmission','='),
      ('drive_ru','drive','='),('body_ru','bodyType','='),('price_class','priceClass','=')]:
        if f.get(key) not in (None,''):
            if key in ('displacementMin','powerMinHp') and f[key] == 0: continue
            if key == 'displacementMax' and f[key] == 10000: continue
            if key == 'powerMaxHp' and f[key] == 5000: continue
            where.append(column+' '+operator+' ?'+(' COLLATE NOCASE' if key == 'brand' else '')); values.append(f[key])
    if f.get('inspectionReport'):
        if f['inspectionReport']=='with': where.append("inspection_report_status='detailed_dongchedi_report'")
        elif f['inspectionReport']=='without': where.append("(inspection_report_status IS NULL OR inspection_report_status!='detailed_dongchedi_report')")
    if f.get('query'):
        where.append('(title_ru LIKE ? OR series_ru LIKE ? OR brand_ru LIKE ?)')
        pattern='%'+f['query']+'%'; values.extend([pattern,pattern,pattern])
    clause=(' WHERE '+' AND '.join(where)) if where else ''
    total=conn.execute('SELECT count(*) FROM publication_candidates_localized'+clause,values).fetchone()[0]
    order={'newest':'r.brand_position ASC,(SELECT source_last_checked_at FROM prepared_cars pc WHERE pc.sku_id=publication_candidates_localized.sku_id) DESC,sku_id ASC','price-asc':'price_cny ASC,sku_id ASC',
      'price-desc':'price_cny DESC,sku_id ASC','mileage-asc':'mileage_km ASC,sku_id ASC'}.get(f.get('sort'),'registration_year DESC,sku_id ASC')
    items=rows('''WITH filtered AS (SELECT sku_id FROM publication_candidates_localized'''+clause+'''), ranked AS (
      SELECT f.sku_id,row_number() OVER (PARTITION BY c.brand_en ORDER BY pc.source_last_checked_at DESC,c.sku_id ASC) brand_position
      FROM filtered f JOIN publication_candidates_localized c USING(sku_id)
      LEFT JOIN prepared_cars pc USING(sku_id)
    ) SELECT sku_id,source_url,brand_en,brand_ru,series_id,series_ru,title_ru,trim_en,trim_match_status,
      registration_year,mileage_km,price_cny,price_class,price_type_ru,has_finance_offer,fuel_ru,displacement_cc,
      power_kw,power_hp,transmission_ru,drive_ru,seats,body_ru,range_km,city_ru,car_id,main_photo_url,photos_count,
      inspection_report_status,inspection_display_label,inspection_source_provider,has_defect_imgs_evidence
      FROM publication_candidates_localized JOIN ranked r USING(sku_id)'''+clause+' ORDER BY '+order+' LIMIT ? OFFSET ?',values+values+[f['pageSize'],(f['page']-1)*f['pageSize']])
    for car in items: car['has_finance_offer']=bool(car['has_finance_offer']); car['has_defect_imgs_evidence']=bool(car['has_defect_imgs_evidence'])
    if items:
        placeholders=','.join('?' for _ in items)
        checked={r['sku_id']:r['source_last_checked_at'] for r in rows('SELECT sku_id,source_last_checked_at FROM prepared_cars WHERE sku_id IN ('+placeholders+')',[x['sku_id'] for x in items])}
        photo_rows=rows('SELECT sku_id,photo_url FROM prepared_photos WHERE sku_id IN ('+placeholders+') ORDER BY is_main DESC,position ASC',[x['sku_id'] for x in items])
        photos={}
        for photo in photo_rows:
            urls=photos.setdefault(photo['sku_id'],[])
            if photo['photo_url'] and photo['photo_url'] not in urls and len(urls)<5: urls.append(photo['photo_url'])
        for car in items:
            car['source_checked_at']=checked.get(car['sku_id'])
            car['gallery_photo_urls']=photos.get(car['sku_id'],[])
    print(json.dumps({'items':items,'total':total,'page':f['page'],'pageSize':f['pageSize'],'facets':facets(f.get('brand',''))},ensure_ascii=False))
elif mode == 'detail':
    sku=arg; car=row('SELECT * FROM publication_candidates_localized WHERE sku_id=?',(sku,))
    if car:
        car['photos']=rows('''SELECT position,photo_url,category_ru,is_main AS is_main FROM prepared_photos
          WHERE sku_id=? ORDER BY is_main DESC,position''',(sku,))
        for photo in car['photos']: photo['is_main']=bool(photo['is_main'])
        car['trim_options']=rows('''SELECT category_ru,option_name,value_ru FROM publication_trim_options
          WHERE car_id=? ORDER BY category_ru,option_name''',(car['car_id'],)) if car.get('car_id') else []
        car['tags']=[]
        car['inspection']=row('''SELECT report_status,display_label_ru,source_provider,report_date_raw,
          has_defect_imgs_evidence,source_notice_ru FROM prepared_inspection_summary WHERE sku_id=?''',(sku,))
        if car['inspection']: car['inspection']['has_defect_imgs_evidence']=bool(car['inspection']['has_defect_imgs_evidence'])
        checked=row('SELECT source_last_checked_at FROM prepared_cars WHERE sku_id=?',(sku,))
        car['source_last_checked_at']=checked['source_last_checked_at'] if checked else None
    print(json.dumps(car,ensure_ascii=False))
conn.close()
`;

async function run<T>(mode: "facets" | "list" | "detail", value = ""): Promise<T> {
  const dbPath = process.env.CHINA_CATALOG_DB_PATH?.trim() || DEFAULT_DB_PATH;
  try {
    const { stdout } = await execFile("python3", ["-c", PYTHON, dbPath, mode, value], { maxBuffer: 12 * 1024 * 1024 });
    return JSON.parse(stdout) as T;
  } catch (error) {
    console.error("[china-catalog] Local staging read failed", error instanceof Error ? error.message : "unknown error");
    throw new Error("Не удалось получить данные локального каталога Китая.");
  }
}

export async function getLocalChinaFacets(brand?: string): Promise<ChinaCatalogFacets> {
  const result = await run<ChinaCatalogFacets>("facets", brand || "");
  return normalizeLocalFacets(result, brand || "");
}

export async function getLocalChinaListings(filters: ChinaCatalogFilters): Promise<ChinaCatalogPage> {
  const page = Math.max(1, Math.min(10_000, Math.trunc(filters.page || 1)));
  const args = { ...filters, page, pageSize: PAGE_SIZE };
  const result = await run<ChinaCatalogPage>("list", JSON.stringify(args));
  const items = result.items.map((car) => {
    const model_name_latin = chinaModelName(car.brand_en, car.series_id, car.series_ru);
    return { ...car, model_name_latin, title_latin: chinaListingTitle(car.brand_en, model_name_latin, car.registration_year) };
  });
  return { ...result, items, facets: normalizeLocalFacets(result.facets, filters.brand || "") };
}

export async function getLocalChinaListing(skuId: string): Promise<ChinaCatalogDetail | null> {
  const car = await run<ChinaCatalogDetail | null>("detail", skuId);
  if (!car) return null;
  const model_name_latin = chinaModelName(car.brand_en, car.series_id, car.series_ru);
  return { ...car, model_name_latin, title_latin: chinaListingTitle(car.brand_en, model_name_latin, car.registration_year) };
}

export type { ChinaCatalogDetail, ChinaCatalogFacet, ChinaCatalogFacets, ChinaCatalogFilters, ChinaCatalogListing, ChinaCatalogPage } from "./types";
