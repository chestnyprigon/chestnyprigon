export type MobileDeFilterField = "fuel_type" | "transmission" | "drive" | "body_type";

type FilterValue = { label: string; aliases: string[] };

const VALUES: Record<MobileDeFilterField, FilterValue[]> = {
  fuel_type: [
    { label: "Бензин", aliases: ["PETROL", "petrol", "Benzin", "Бензин"] },
    { label: "Дизель", aliases: ["DIESEL", "diesel", "Diesel", "Дизель"] },
    { label: "Гибрид", aliases: ["HYBRID", "hybrid", "Hybrid", "Гибрид"] },
    { label: "Подключаемый гибрид", aliases: ["PHEV", "phev", "Plug-in Hybrid", "Plug-In Hybrid", "Plug-in-Hybrid", "Подключаемый гибрид"] },
    { label: "Электро", aliases: ["ELECTRIC", "electric", "Elektro", "Электро", "Электрический двигатель", "Электричество"] },
    { label: "Другое", aliases: ["OTHER", "other", "Другое"] },
  ],
  transmission: [
    { label: "Автоматическая коробка передач", aliases: ["AUTOMATIC", "automatic", "Automatik", "automatik", "Automatisch", "Автоматическая коробка передач"] },
    { label: "Механическая коробка передач", aliases: ["MANUAL", "manual", "Manuell", "Schaltgetriebe", "Механическая коробка передач"] },
    { label: "Вариатор", aliases: ["CVT", "cvt", "Variomatic", "Вариатор"] },
    { label: "Роботизированная коробка передач", aliases: ["ROBOTIC", "robotic", "Doppelkupplungsgetriebe", "Робот", "Роботизированная коробка передач"] },
  ],
  drive: [
    { label: "Передний привод", aliases: ["FWD", "fwd", "Frontantrieb", "Vorderradantrieb", "Передний привод"] },
    { label: "Задний привод", aliases: ["RWD", "rwd", "Heckantrieb", "Hinterradantrieb", "Задний привод"] },
    { label: "Полный привод", aliases: ["AWD", "awd", "4WD", "4wd", "4x4", "Allrad", "Allradantrieb", "Полный привод"] },
  ],
  body_type: [
    { label: "SUV / внедорожник / пикап", aliases: ["SUV / внедорожник / пикап", "SUV/Geländewagen/Pickup", "suv/geländewagen/pickup"] },
    { label: "Седан", aliases: ["Седан", "Limousine"] },
    { label: "Универсал", aliases: ["Универсал", "Kombi"] },
    { label: "Малолитражный автомобиль", aliases: ["Малолитражный автомобиль", "Kleinwagen"] },
    { label: "Минивэн / микроавтобус", aliases: ["Минивэн / микроавтобус", "Van/Minibus", "Kombi, Kleinbus bis 9 Sitze", "Универсал / микроавтобус до 9 мест"] },
    { label: "Спорткар / купе", aliases: ["Спорткар / купе", "Sportwagen/Coupé", "Coupe", "Coupé", "Купе"] },
    { label: "Кабриолет / родстер", aliases: ["Кабриолет", "Кабриолет / родстер", "Cabrio", "Cabriolet", "Roadster"] },
    { label: "Фургон / спецтранспорт", aliases: [
      "Фургон", "Фургон с закрытым кузовом", "Высокий фургон", "Высокий длинный фургон",
      "Бортовой кузов", "Автомобиль для перевозки животных", "Автомобиль скорой помощи",
      "Мобильный торговый кузов", "Kastenwagen", "Kastenwagen hoch", "Kastenwagen lang",
      "Kastenwagen hoch/lang", "Pritsche", "Andere Nutzfahrzeuge",
    ] },
    { label: "Другой тип кузова", aliases: ["Другой тип кузова", "Andere", "Anderer Aufbau"] },
  ],
};

const key = (value: string) => value.trim().toLocaleLowerCase("de-DE").replace(/\s+/g, " ");

function definition(field: MobileDeFilterField, value: string) {
  const normalized = key(value).replace(/\s*\(демо-автомобиль\)$/i, "");
  return VALUES[field].find((item) => item.aliases.some((alias) => key(alias) === normalized) || key(item.label) === normalized);
}

export function isMobileDeDriveOption(value: string) {
  return Boolean(definition("drive", value));
}

export function canonicalMobileDeFilterValue(field: MobileDeFilterField, value: string) {
  const raw = value.trim();
  if (!raw) return "";
  const known = definition(field, raw);
  if (known) return known.label;
  if (field === "body_type") return raw.replace(/\s*\(демо-автомобиль\)$/i, "");
  return raw;
}

/** Return every known stored spelling so filters work before a data backfill. */
export function mobileDeFilterAliases(field: MobileDeFilterField, value: string) {
  const known = definition(field, value);
  if (!known) return [value.trim()];
  const aliases = [known.label, ...known.aliases];
  if (field === "body_type") {
    aliases.push(...aliases.flatMap((alias) => [`${alias} (демо-автомобиль)`, `${alias}, Vorführfahrzeug`, `${alias}, Tageszulassung`]));
  }
  return [...new Set(aliases)];
}

export function normalizeMobileDeFilterOptions(field: MobileDeFilterField, values: string[]) {
  return [...new Set(values.map((value) => canonicalMobileDeFilterValue(field, value)).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "ru"));
}
