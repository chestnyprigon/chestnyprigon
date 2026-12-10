export type ChinaEngineCrosswalkSpec = {
  displacementCc: number;
  powerKw: number;
  powerHp: number;
  match: "engine_token" | "series_default";
};

type CrosswalkRule = {
  brand: string;
  seriesId: string;
  token?: string;
  fuel?: "ice" | "hybrid" | "diesel";
  year?: number;
  spec: ChinaEngineCrosswalkSpec;
};

// Source values are used first. These model/engine-family rules fill only missing fields.
// For generic trims with multiple outputs, the best-supported common China-market version
// is selected; precise engine-token matches take precedence over series defaults.
const RULES: CrosswalkRule[] = [
  { brand: "Toyota", seriesId: "530", token: "3.5L", fuel: "ice", spec: { displacementCc: 3456, powerKw: 202, powerHp: 275, match: "engine_token" } }, // Hiace 7GR-FKS
  { brand: "Toyota", seriesId: "525", token: "2.5L", fuel: "hybrid", spec: { displacementCc: 2487, powerKw: 140, powerHp: 190, match: "engine_token" } }, // Alphard A25A-FXS
  { brand: "Toyota", seriesId: "525", token: "2.5L", fuel: "ice", spec: { displacementCc: 2493, powerKw: 134, powerHp: 182, match: "engine_token" } }, // Alphard 2AR-FE
  { brand: "Toyota", seriesId: "2163", token: "2.5L", fuel: "hybrid", spec: { displacementCc: 2487, powerKw: 140, powerHp: 190, match: "engine_token" } }, // Vellfire A25A-FXS
  { brand: "Toyota", seriesId: "522", token: "3.5T", fuel: "ice", spec: { displacementCc: 3445, powerKw: 305, powerHp: 415, match: "engine_token" } }, // Land Cruiser 300 V35A-FTS
  { brand: "Toyota", seriesId: "522", token: "4.0L", fuel: "ice", spec: { displacementCc: 3956, powerKw: 202, powerHp: 275, match: "engine_token" } }, // Land Cruiser 300 1GR-FE
  { brand: "Toyota", seriesId: "522", token: "3.3T", spec: { displacementCc: 3346, powerKw: 227, powerHp: 309, match: "engine_token" } }, // Land Cruiser 300 F33A-FTV
  { brand: "Toyota", seriesId: "522", token: "2.8T", spec: { displacementCc: 2755, powerKw: 150, powerHp: 204, match: "engine_token" } }, // Land Cruiser 300 1GD-FTV
  { brand: "Toyota", seriesId: "522", token: "5.7L", spec: { displacementCc: 5663, powerKw: 284, powerHp: 386, match: "engine_token" } }, // Land Cruiser 200 3UR-FE
  { brand: "Toyota", seriesId: "522", token: "4.5T", spec: { displacementCc: 4461, powerKw: 144, powerHp: 196, match: "engine_token" } }, // Land Cruiser 200 1VD-FTV
  { brand: "Toyota", seriesId: "4351", token: "4.0L", fuel: "ice", spec: { displacementCc: 3956, powerKw: 170, powerHp: 231, match: "engine_token" } }, // Land Cruiser 70 1GR-FE
  { brand: "Toyota", seriesId: "4351", token: "2.8T", spec: { displacementCc: 2755, powerKw: 150, powerHp: 204, match: "engine_token" } }, // Land Cruiser 70 1GD-FTV
  { brand: "Toyota", seriesId: "4351", token: "4.5T", spec: { displacementCc: 4461, powerKw: 144, powerHp: 196, match: "engine_token" } }, // Land Cruiser 70 1VD-FTV
  { brand: "Toyota", seriesId: "523", token: "3.5T", spec: { displacementCc: 3445, powerKw: 290, powerHp: 389, match: "engine_token" } }, // Sequoia V35A-FTS combustion engine, not combined system output
  { brand: "Toyota", seriesId: "527", token: "3.5T", spec: { displacementCc: 3445, powerKw: 290, powerHp: 389, match: "engine_token" } }, // Tundra V35A-FTS combustion engine, not combined system output
  { brand: "Toyota", seriesId: "517", token: "4.0L", fuel: "ice", spec: { displacementCc: 3956, powerKw: 200, powerHp: 272, match: "engine_token" } }, // FJ Cruiser 1GR-FE
  { brand: "Toyota", seriesId: "549", token: "4.0L", fuel: "ice", spec: { displacementCc: 3956, powerKw: 171, powerHp: 232, match: "engine_token" } }, // Coaster 6GR-FE
  { brand: "Toyota", seriesId: "4912", token: "3.5L", fuel: "ice", spec: { displacementCc: 3456, powerKw: 221, powerHp: 301, match: "engine_token" } }, // Granvia 7GR-FKS
  { brand: "Toyota", seriesId: "5858", token: "3.5L", fuel: "ice", spec: { displacementCc: 3456, powerKw: 221, powerHp: 301, match: "engine_token" } }, // Granvia 7GR-FKS
  { brand: "Toyota", seriesId: "2130", fuel: "ice", spec: { displacementCc: 3956, powerKw: 201, powerHp: 270, match: "series_default" } }, // 4Runner Trail Edition 1GR-FE
  { brand: "Toyota", seriesId: "522", token: "3500", fuel: "ice", spec: { displacementCc: 3445, powerKw: 305, powerHp: 415, match: "engine_token" } }, // LC300 regional 3500 designation
  { brand: "Toyota", seriesId: "522", token: "4.0T", fuel: "ice", spec: { displacementCc: 3956, powerKw: 202, powerHp: 275, match: "engine_token" } }, // LC300 1GR-FE; source turbo marker is trim noise
  { brand: "Toyota", seriesId: "4351", token: "4.0T", fuel: "ice", spec: { displacementCc: 3956, powerKw: 170, powerHp: 231, match: "engine_token" } }, // LC70 1GR-FE
  { brand: "Toyota", seriesId: "523", token: "5.7L", spec: { displacementCc: 5663, powerKw: 280, powerHp: 381, match: "engine_token" } }, // Sequoia 3UR-FE V8
  { brand: "Toyota", seriesId: "523", spec: { displacementCc: 3445, powerKw: 290, powerHp: 389, match: "series_default" } }, // Sequoia 2023+ standard V35A-FTS
  { brand: "Toyota", seriesId: "548", token: "4.0L", spec: { displacementCc: 3956, powerKw: 202, powerHp: 275, match: "engine_token" } }, // Land Cruiser 4.0 V6 1GR-FE
  { brand: "Toyota", seriesId: "2163", token: "2.5T", fuel: "hybrid", spec: { displacementCc: 2487, powerKw: 140, powerHp: 190, match: "engine_token" } }, // Vellfire A25A-FXS; source trim suffix is not engine induction
  { brand: "Toyota", seriesId: "525", token: "2.5T", fuel: "ice", spec: { displacementCc: 2493, powerKw: 134, powerHp: 182, match: "engine_token" } }, // Alphard 2.5 gasoline
  { brand: "Toyota", seriesId: "2130", token: "4.0L", fuel: "ice", spec: { displacementCc: 3956, powerKw: 201, powerHp: 270, match: "engine_token" } }, // 4Runner 1GR-FE
  { brand: "Toyota", seriesId: "2735", fuel: "ice", spec: { displacementCc: 2998, powerKw: 285, powerHp: 382, match: "series_default" } }, // Supra 3.0 B58 Premium MT
  { brand: "Toyota", seriesId: "521", token: "2.7L", fuel: "ice", spec: { displacementCc: 2694, powerKw: 120, powerHp: 163, match: "engine_token" } }, // Land Cruiser Prado 2TR-FE
  { brand: "Toyota", seriesId: "521", token: "4.0L", fuel: "ice", spec: { displacementCc: 3956, powerKw: 202, powerHp: 275, match: "engine_token" } }, // Land Cruiser Prado 1GR-FE
  { brand: "Toyota", seriesId: "547", token: "2.7L", fuel: "ice", spec: { displacementCc: 2694, powerKw: 120, powerHp: 163, match: "engine_token" } }, // Land Cruiser Prado 2TR-FE
  { brand: "Toyota", seriesId: "547", token: "4.0L", fuel: "ice", spec: { displacementCc: 3956, powerKw: 202, powerHp: 275, match: "engine_token" } }, // Land Cruiser Prado 1GR-FE
  { brand: "BMW", seriesId: "145", token: "2.0T", fuel: "ice", spec: { displacementCc: 1998, powerKw: 135, powerHp: 184, match: "engine_token" } }, // 3 Series common 325i/325Li calibration for unnamed trim
  { brand: "BMW", seriesId: "2812", token: "2.0T", fuel: "ice", spec: { displacementCc: 1998, powerKw: 135, powerHp: 184, match: "engine_token" } }, // X3 common xDrive25i calibration for unnamed trim
  { brand: "BMW", seriesId: "148", token: "2.0T", fuel: "ice", spec: { displacementCc: 1998, powerKw: 150, powerHp: 204, match: "engine_token" } }, // X1 sDrive25Li
  { brand: "BMW", seriesId: "127", token: "3.0T", fuel: "ice", year: 2021, spec: { displacementCc: 2998, powerKw: 250, powerHp: 340, match: "engine_token" } }, // X6 xDrive40i B58
  { brand: "BMW", seriesId: "135", fuel: "ice", year: 2023, spec: { displacementCc: 2993, powerKw: 375, powerHp: 510, match: "series_default" } }, // M3 Touring S58
  { brand: "BMW", seriesId: "139", token: "4.4T", fuel: "ice", spec: { displacementCc: 4395, powerKw: 460, powerHp: 617, match: "engine_token" } }, // X5 M Competition S63
  { brand: "BMW", seriesId: "140", token: "4.4L", fuel: "ice", spec: { displacementCc: 4395, powerKw: 460, powerHp: 617, match: "engine_token" } }, // X6 M Competition S63
  { brand: "BMW", seriesId: "2825", token: "3.0T", year: 2021, spec: { displacementCc: 2998, powerKw: 250, powerHp: 340, match: "engine_token" } }, // X7 xDrive40i B58
  { brand: "BMW", seriesId: "2825", token: "3.0T", year: 2023, spec: { displacementCc: 2998, powerKw: 280, powerHp: 381, match: "engine_token" } }, // X7 xDrive40i B58 mild-hybrid update
  { brand: "Audi", seriesId: "1646", token: "3.0T", fuel: "hybrid", spec: { displacementCc: 2995, powerKw: 250, powerHp: 340, match: "engine_token" } }, // Q8 55 TFSI EA839
  { brand: "Audi", seriesId: "1684", token: "3.0T", fuel: "ice", spec: { displacementCc: 2995, powerKw: 260, powerHp: 354, match: "engine_token" } }, // S4 TFSI EA839
  { brand: "Audi", seriesId: "2963", token: "1.5T", fuel: "ice", spec: { displacementCc: 1498, powerKw: 118, powerHp: 160, match: "engine_token" } }, // Q2L 35 TFSI
  { brand: "Audi", seriesId: "96", token: "2.0T", fuel: "ice", spec: { displacementCc: 1984, powerKw: 140, powerHp: 190, match: "engine_token" } }, // A4L common 40 TFSI calibration
  { brand: "Audi", seriesId: "99", token: "2.0T", fuel: "ice", spec: { displacementCc: 1984, powerKw: 140, powerHp: 190, match: "engine_token" } }, // A6L common 40 TFSI calibration
  { brand: "Ford", seriesId: "568", token: "3.5T", fuel: "ice", spec: { displacementCc: 3497, powerKw: 298, powerHp: 400, match: "engine_token" } }, // F-150 EcoBoost standard calibration
  { brand: "Ford", seriesId: "571", token: "3.5T", fuel: "ice", spec: { displacementCc: 3497, powerKw: 335, powerHp: 450, match: "engine_token" } }, // F-150 Raptor
  { brand: "Ford", seriesId: "571", token: "5.2T", fuel: "ice", spec: { displacementCc: 5163, powerKw: 522, powerHp: 700, match: "engine_token" } }, // F-150 Raptor R
  { brand: "Ford", seriesId: "9350", token: "2.3T", fuel: "ice", spec: { displacementCc: 2261, powerKw: 224, powerHp: 300, match: "engine_token" } }, // Bronco 2.3 EcoBoost
  { brand: "Ford", seriesId: "9350", token: "2.7T", fuel: "ice", spec: { displacementCc: 2694, powerKw: 231, powerHp: 315, match: "engine_token" } }, // Bronco 2.7 EcoBoost
  { brand: "Ford", seriesId: "573", token: "2.0T", fuel: "ice", spec: { displacementCc: 1997, powerKw: 149, powerHp: 203, match: "engine_token" } }, // Tourneo 2.0T China-market common calibration
  { brand: "Ford", seriesId: "6157", token: "2.3T", fuel: "ice", spec: { displacementCc: 2261, powerKw: 190, powerHp: 258, match: "engine_token" } }, // Ranger China 2.3 EcoBoost gasoline
  { brand: "Ford", seriesId: "6157", token: "2.3T", fuel: "diesel", spec: { displacementCc: 2261, powerKw: 137, powerHp: 186, match: "engine_token" } }, // Ranger China 2.3 Puma diesel
  { brand: "Ford", seriesId: "6157", fuel: "ice", spec: { displacementCc: 2261, powerKw: 190, powerHp: 258, match: "series_default" } }, // Ranger Fox special edition 2.3 EcoBoost gasoline
  { brand: "Ford", seriesId: "4231", token: "2.3T", fuel: "ice", spec: { displacementCc: 2261, powerKw: 224, powerHp: 300, match: "engine_token" } }, // Bronco 2.3 EcoBoost
  { brand: "Ford", seriesId: "25603", token: "2.3T", fuel: "ice", spec: { displacementCc: 2261, powerKw: 224, powerHp: 300, match: "engine_token" } }, // Bronco 2.3 EcoBoost
  { brand: "Ford", seriesId: "4231", token: "2.0T", fuel: "ice", spec: { displacementCc: 1999, powerKw: 182, powerHp: 245, match: "engine_token" } }, // Bronco 2.0 EcoBoost
  { brand: "Ford", seriesId: "25603", token: "2.0T", fuel: "ice", spec: { displacementCc: 1999, powerKw: 182, powerHp: 245, match: "engine_token" } }, // Bronco 2.0 EcoBoost
  { brand: "Ford", seriesId: "9350", token: "2.0T", fuel: "ice", spec: { displacementCc: 1999, powerKw: 182, powerHp: 245, match: "engine_token" } }, // Bronco 2.0 EcoBoost
  { brand: "Ford", seriesId: "25603", token: "2.7T", fuel: "ice", spec: { displacementCc: 2694, powerKw: 231, powerHp: 315, match: "engine_token" } }, // Bronco 2.7 EcoBoost
  { brand: "Ford", seriesId: "567", token: "2.3T", fuel: "ice", spec: { displacementCc: 2261, powerKw: 231, powerHp: 315, match: "engine_token" } }, // Mustang EcoBoost 2.3
  { brand: "Ford", seriesId: "569", token: "3.5T", fuel: "ice", spec: { displacementCc: 3496, powerKw: 492, powerHp: 660, match: "engine_token" } }, // Ford GT 3.5 EcoBoost
  { brand: "Ford", seriesId: "575", token: "2.0T", fuel: "diesel", spec: { displacementCc: 1996, powerKw: 125, powerHp: 170, match: "engine_token" } }, // Transit EcoBlue
  { brand: "Ford", seriesId: "574", token: "2.2T", fuel: "diesel", spec: { displacementCc: 2198, powerKw: 114, powerHp: 155, match: "engine_token" } }, // Transit Duratorq
  { brand: "Ford", seriesId: "4617", token: "2.0T", fuel: "hybrid", spec: { displacementCc: 1999, powerKw: 180, powerHp: 245, match: "engine_token" } }, // Edge 2.0 EcoBoost combustion engine; not combined hybrid output
  { brand: "Ford", seriesId: "4617", token: "2.0T", fuel: "ice", spec: { displacementCc: 1999, powerKw: 180, powerHp: 245, match: "engine_token" } }, // Edge 2.0 EcoBoost
  { brand: "Volkswagen", seriesId: "393", token: "1.5L", fuel: "ice", spec: { displacementCc: 1498, powerKw: 83, powerHp: 113, match: "engine_token" } }, // Lavida EA211
  { brand: "Volkswagen", seriesId: "414", token: "300TSI", fuel: "ice", spec: { displacementCc: 1498, powerKw: 118, powerHp: 160, match: "engine_token" } }, // Sagitar 300TSI
  { brand: "Volkswagen", seriesId: "415", token: "2.0T", fuel: "ice", spec: { displacementCc: 1984, powerKw: 137, powerHp: 186, match: "engine_token" } }, // Magotan common 330TSI calibration for unnamed trim
  { brand: "Volkswagen", seriesId: "398", token: "2.0T", fuel: "ice", spec: { displacementCc: 1984, powerKw: 137, powerHp: 186, match: "engine_token" } }, // Passat common 330TSI calibration for unnamed trim
  { brand: "Volkswagen", seriesId: "405", token: "2.0T", fuel: "ice", spec: { displacementCc: 1984, powerKw: 137, powerHp: 186, match: "engine_token" } }, // Teramont common 330TSI calibration for unnamed trim
  { brand: "Chery", seriesId: "9436", fuel: "hybrid", spec: { displacementCc: 1499, powerKw: 115, powerHp: 156, match: "series_default" } }, // Fengyun T11 range-extender engine
  { brand: "Geely", seriesId: "24788", fuel: "hybrid", spec: { displacementCc: 1499, powerKw: 82, powerHp: 112, match: "series_default" } }, // Galaxy Starship 7 EM-i engine
  { brand: "Changan", seriesId: "3196", token: "1.5T", fuel: "ice", spec: { displacementCc: 1494, powerKw: 138, powerHp: 188, match: "engine_token" } }, // CS75 Plus Blue Whale 1.5T
  { brand: "Changan", seriesId: "9132", token: "1.5T", fuel: "hybrid", spec: { displacementCc: 1498, powerKw: 81, powerHp: 110, match: "engine_token" } }, // Qiyuan A06 JL473Q5 combustion engine; listing calls the hybrid trim 1.5T
  { brand: "Chery", seriesId: "1092", token: "1.5L", fuel: "ice", spec: { displacementCc: 1498, powerKw: 85, powerHp: 116, match: "engine_token" } }, // Tiggo 3x 1.5L
  { brand: "Chery", seriesId: "1094", token: "1.5T", fuel: "ice", spec: { displacementCc: 1498, powerKw: 115, powerHp: 156, match: "engine_token" } }, // Tiggo 7 1.5T
  { brand: "Chery", seriesId: "2794", token: "1.5T", fuel: "ice", spec: { displacementCc: 1498, powerKw: 115, powerHp: 156, match: "engine_token" } }, // Tiggo 8 1.5T
  { brand: "Chery", seriesId: "25545", fuel: "hybrid", spec: { displacementCc: 1499, powerKw: 115, powerHp: 156, match: "series_default" } }, // Fengyun X3L 1.5T range-extender engine
  { brand: "Li Auto", seriesId: "3059", token: "1.2T", fuel: "hybrid", spec: { displacementCc: 1199, powerKw: 96, powerHp: 131, match: "engine_token" } }, // Li ONE range-extender engine
];

function fuelFamily(value: string | null | undefined): "ice" | "hybrid" | "diesel" {
  if (/diesel|дизел|柴油/iu.test(value ?? "")) return "diesel";
  return /hybrid|phev|hev|гибрид|增程|混合|插电/iu.test(value ?? "") ? "hybrid" : "ice";
}

function trimEngineToken(value: string | null | undefined) {
  const text = (value ?? "").toUpperCase().replace(/\s+/gu, "");
  const tsi = text.match(/(?<!\d)(\d{3})(?:TSI|TFSI|TDI)/u);
  if (tsi) return `${tsi[1]}TSI`;
  if (/3500/u.test(text)) return "3500";
  const displacement = text.match(/(?<!\d)(\d+(?:\.\d+)?)(T|L)(?![A-Z])/u);
  if (displacement) return `${displacement[1]}${displacement[2]}`;
  return null;
}

export function resolveChinaEngineCrosswalk(input: {
  brand: string | null | undefined;
  seriesId: string | null | undefined;
  trim: string | null | undefined;
  fuel: string | null | undefined;
  year?: number | null;
}) {
  const brand = (input.brand ?? "").toLowerCase();
  const seriesId = input.seriesId ?? "";
  const token = trimEngineToken(input.trim);
  const fuel = fuelFamily(input.fuel);
  const matches = (rule: CrosswalkRule) => rule.brand.toLowerCase() === brand && rule.seriesId === seriesId && (rule.year === undefined || rule.year === input.year);
  return RULES.find((rule) => matches(rule) && rule.token === token && rule.fuel === fuel)?.spec
    ?? RULES.find((rule) => matches(rule) && rule.token === token && rule.fuel === undefined)?.spec
    ?? RULES.find((rule) => matches(rule) && !rule.token && rule.fuel === fuel)?.spec
    ?? RULES.find((rule) => matches(rule) && !rule.token && rule.fuel === undefined)?.spec
    ?? null;
}
