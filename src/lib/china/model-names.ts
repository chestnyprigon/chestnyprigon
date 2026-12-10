/** Canonical Latin names for Dongchedi series. Prefer established international model names. */
const CANONICAL_NAMES: Record<string, string> = {
  // Audi imports are still the same international model series.
  "Audi|75": "A4", "Audi|78": "A6",

  // BMW uses the English Series naming convention.
  "BMW|143": "1 Series", "BMW|24609": "2 Series", "BMW|131": "2 Series",
  "BMW|145": "3 Series", "BMW|118": "4 Series", "BMW|146": "5 Series", "BMW|120": "5 Series",
  "BMW|1639": "6 Series GT", "BMW|122": "7 Series", "BMW|1641": "8 Series",
  "BMW|1783": "X2", "BMW|126": "X3", "BMW|5451": "i5",

  // BYD international names and official English export spellings.
  "BYD|5290": "Destroyer 05", "BYD|5008": "Dolphin", "BYD|25399": "Sealion 06 DM",
  "BYD|25400": "Sealion 06 EV", "BYD|6068": "Sealion 07 EV", "BYD|5952": "Seagull",
  "BYD|5579": "Seal", "BYD|25137": "Seal 05 DM", "BYD|9824": "Seal 06 DM", "BYD|25587": "Seal 06 DM Touring",
  "BYD|25238": "Seal 06 EV", "BYD|10205": "Seal 06 GT", "BYD|20021": "Seal 07 DM",
  "BYD|6261": "Seal DM", "BYD|20012": "Song L DM", "BYD|8979": "Song L EV",
  "BYD|4865": "Song PLUS DM", "BYD|4540": "Song PLUS EV", "BYD|3504": "Song Pro DM",
  "BYD|24597": "Xia", "BYD|311": "Tang DM", "BYD|3077": "Tang EV", "BYD|25078": "Tang L DM",
  "BYD|25185": "Tang L EV", "BYD|4228": "Han DM", "BYD|4300": "Han EV",
  "BYD|25147": "Han L DM", "BYD|25187": "Han L EV", "BYD|1820": "Qin EV",
  "BYD|9796": "Qin L DM", "BYD|25076": "Qin L EV", "BYD|4802": "Qin PLUS DM",
  "BYD|4899": "Qin PLUS EV", "BYD|5248": "Yuan PLUS", "BYD|4981": "Yuan Pro", "BYD|9689": "Yuan UP",

  // Changan and sub-brand names.
  "Changan|6209": "Eado", "Changan|1455": "Eado", "Changan|5859": "Lumin",
  "Changan|6035": "Oshan X5 PLUS", "Changan|5439": "Oshan Z6",

  // Chery international model names.
  "Chery|1081": "Arrizo 5", "Chery|5852": "Arrizo 8", "Chery|25227": "Arrizo 8 PRO", "Chery|1092": "Tiggo 3x",
  "Chery|1738": "Tiggo 5x", "Chery|1094": "Tiggo 7", "Chery|5242": "Tiggo 7 PLUS",
  "Chery|2794": "Tiggo 8", "Chery|4711": "Tiggo 8 PLUS", "Chery|5520": "Tiggo 8 PRO",
  "Chery|6227": "Tiggo 9", "Chery|20032": "Tiggo 8L", "Chery|8985": "Fengyun A9L",
  "Chery|9436": "Fengyun T11", "Chery|9500": "Fengyun T9",

  // Dongfeng series; spell e-Pi in Latin characters.
  "Dongfeng|9349": "e-Pi 007", "Dongfeng|9828": "e-Pi 008", "Dongfeng|3365": "Yixuan",
  "Dongfeng|9261": "Nammi 01", "Dongfeng|25232": "Nammi 06", "Dongfeng|8788": "Haohan",

  // Ford international model names.
  "Ford|9350": "Bronco", "Ford|4231": "Bronco", "Ford|4617": "Bronco Sport", "Ford|574": "Transit",
  "Ford|579": "Mondeo", "Ford|5388": "Territory",
  "Ford|577": "Focus", "Ford|585": "Edge", "Ford|4284": "Explorer", "Ford|3334": "Escape",

  // Geely export names and Latin transliterations where no single global name is established.
  "Geely|6025": "Atlas L", "Geely|2928": "Binrui", "Geely|2975": "Binyue",
  "Geely|741": "Boyue", "Geely|10026": "Galaxy E5", "Geely|8858": "Galaxy E8",
  "Geely|8859": "Galaxy L6", "Geely|8830": "Galaxy L7", "Geely|24788": "Galaxy Starship 7 EM-i",
  "Geely|24937": "Cowboy", "Geely|4857": "Monjaro", "Geely|6148": "Panda", "Geely|3476": "Preface",
  "Geely|20154": "Xingyuan", "Geely|6211": "Haoyue L", "Geely|733": "Emgrand",
  "Geely|735": "Emgrand EV", "Geely|5284": "Emgrand L", "Geely|5872": "Emgrand L HiP",

  // Toyota model names; Wildlander is distinct from Venza.
  "Toyota|3068": "Avalon", "Toyota|2163": "Vellfire", "Toyota|5339": "Venza",
  "Toyota|538": "Vios", "Toyota|4172": "Wildlander", "Toyota|5858": "Granvia",
  "Toyota|535": "Camry", "Toyota|542": "Corolla", "Toyota|5382": "Corolla Cross",
  "Toyota|4840": "Crown Kluger", "Toyota|534": "Levin", "Toyota|548": "Land Cruiser",
  "Toyota|522": "Land Cruiser", "Toyota|547": "Land Cruiser Prado", "Toyota|5223": "Sienna",
  "Toyota|5369": "Frontlander", "Toyota|536": "Highlander", "Toyota|525": "Alphard",
  "Toyota|533": "Yaris L", "Toyota|8987": "bZ3X",

  // Volkswagen international spellings.
  "Volkswagen|409": "Bora", "Volkswagen|4160": "Viloran", "Volkswagen|410": "Golf",
  "Volkswagen|393": "Lavida", "Volkswagen|397": "Lamando", "Volkswagen|415": "Magotan",
  "Volkswagen|3142": "Magotan PHEV", "Volkswagen|398": "Passat", "Volkswagen|414": "Sagitar",
  "Volkswagen|5929": "Tavendor", "Volkswagen|2835": "Tayron", "Volkswagen|3131": "Tayron GTE",
  "Volkswagen|3437": "Talagon", "Volkswagen|2836": "Tharu", "Volkswagen|405": "Teramont",
  "Volkswagen|4078": "T-Cross", "Volkswagen|1977": "T-Roc", "Volkswagen|404": "Tiguan L",
  "Volkswagen|3001": "Tiguan L PHEV", "Volkswagen|4642": "Tiguan X", "Volkswagen|385": "Touareg",

  // Voyah uses its announced global model names where available.
  "Li Auto|6067": "MEGA",
  "Tesla|3762": "Model 3", "Tesla|4363": "Model Y",
  "Toyota|2567": "Crown", "Toyota|4912": "Granvia", "Toyota|521": "Land Cruiser Prado",
  "Voyah|25619": "Taishan PHEV", "Voyah|10177": "Courage", "Voyah|25647": "Passion L",
};

const CANONICAL_BY_SOURCE_NAME: Record<string, string> = {
  "Audi|A4 (импорт)":"A4", "Audi|A6 (импорт)":"A6",
  "BMW|1 серия":"1 Series", "BMW|2 серия":"2 Series", "BMW|2 серия (импорт)":"2 Series",
  "BMW|3 серия":"3 Series", "BMW|4 серия":"4 Series", "BMW|5 серия":"5 Series", "BMW|5 серия (импорт)":"5 Series",
  "BMW|6 серия GT":"6 Series GT", "BMW|7 серия":"7 Series", "BMW|8 серия":"8 Series",
  "BMW|X2 (импорт)":"X2", "BMW|X3 (импорт)":"X3", "BMW|i5 (импорт)":"i5",
  "BYD|Дестройер 05":"Destroyer 05", "BYD|Долфин":"Dolphin", "BYD|Си Лайон 06 DM":"Sealion 06 DM",
  "BYD|Seal 06 DM универсал":"Seal 06 DM Touring",
  "BYD|Си Лайон 06 EV":"Sealion 06 EV", "BYD|Си Лайон 07 EV":"Sealion 07 EV", "BYD|Сигал":"Seagull",
  "BYD|Сил":"Seal", "BYD|Сил 05 DM":"Seal 05 DM", "BYD|Сил 06 DM":"Seal 06 DM", "BYD|Сил 06 EV":"Seal 06 EV",
  "BYD|Сил 06 GT":"Seal 06 GT", "BYD|Сил 07 DM":"Seal 07 DM", "BYD|Сил DM":"Seal DM",
  "BYD|Сун L DM":"Song L DM", "BYD|Сун L EV":"Song L EV", "BYD|Сун PLUS DM":"Song PLUS DM",
  "BYD|Сун PLUS EV":"Song PLUS EV", "BYD|Сун Pro DM":"Song Pro DM", "BYD|Ся":"Xia",
  "BYD|Тан DM":"Tang DM", "BYD|Тан EV":"Tang EV", "BYD|Тан L DM":"Tang L DM", "BYD|Тан L EV":"Tang L EV",
  "BYD|Хань DM":"Han DM", "BYD|Хань EV":"Han EV", "BYD|Хань L DM":"Han L DM", "BYD|Хань L EV":"Han L EV",
  "BYD|Цинь EV":"Qin EV", "BYD|Цинь L DM":"Qin L DM", "BYD|Цинь L EV":"Qin L EV", "BYD|Цинь PLUS DM":"Qin PLUS DM",
  "BYD|Цинь PLUS EV":"Qin PLUS EV", "BYD|Юань PLUS":"Yuan PLUS", "BYD|Юань Pro":"Yuan Pro", "BYD|Юань UP":"Yuan UP",
  "Changan|Ида":"Eado", "Changan|Идо":"Eado", "Changan|Люмин":"Lumin", "Changan|Оушан X5 PLUS":"Oshan X5 PLUS", "Changan|Оушан Z6":"Oshan Z6",
  "Chery|Арризо 5":"Arrizo 5", "Chery|Арризо 8":"Arrizo 8", "Chery|Арризо 8 PRO":"Arrizo 8 PRO", "Chery|Тигго 3x":"Tiggo 3x", "Chery|Тигго 5x":"Tiggo 5x",
  "Chery|Тигго 7":"Tiggo 7", "Chery|Тигго 7 PLUS":"Tiggo 7 PLUS", "Chery|Тигго 8":"Tiggo 8", "Chery|Тигго 8 PLUS":"Tiggo 8 PLUS",
  "Chery|Тигго 8 PRO":"Tiggo 8 PRO", "Chery|Тигго 9":"Tiggo 9", "Chery|Тигго 8L":"Tiggo 8L",
  "Chery|Фэнъюнь A9L":"Fengyun A9L", "Chery|Фэнъюнь T11":"Fengyun T11", "Chery|Фэнъюнь T9":"Fengyun T9",
  "Dongfeng|eπ 007":"e-Pi 007", "Dongfeng|eπ008":"e-Pi 008", "Dongfeng|Исюань":"Yixuan", "Dongfeng|Намми 01":"Nammi 01",
  "Dongfeng|Намми 06":"Nammi 06", "Dongfeng|Хаохань":"Haohan",
  "Ford|Бронко":"Bronco", "Ford|Bronco (импорт)":"Bronco", "Ford|Bronco Sport (импорт)":"Bronco Sport",
  "Ford|Transit (новое поколение)":"Transit", "Ford|Мондео":"Mondeo", "Ford|Территори":"Territory", "Ford|Фокус":"Focus", "Ford|Эдж":"Edge",
  "Ford|Эксплорер":"Explorer", "Ford|Эскейп":"Escape",
  "Geely|Атлас L (Бо Юэ L)":"Atlas L", "Geely|Бинжуй":"Binrui", "Geely|Биньюэ":"Binyue", "Geely|Боюэ":"Boyue",
  "Geely|Гэлакси E5":"Galaxy E5", "Geely|Гэлакси E8":"Galaxy E8", "Geely|Гэлакси L6":"Galaxy L6", "Geely|Гэлакси L7":"Galaxy L7",
  "Geely|Гэлакси Старшип 7 EM-i":"Galaxy Starship 7 EM-i", "Geely|Каубой":"Cowboy", "Geely|Монджаро (Синъюэ L)":"Monjaro",
  "Geely|Панда":"Panda", "Geely|Синъюань":"Xingyuan", "Geely|Префейс (Синжуй)":"Preface", "Geely|Хаоюэ L":"Haoyue L", "Geely|Эмгранд":"Emgrand",
  "Geely|Эмгранд EV":"Emgrand EV", "Geely|Эмгранд L":"Emgrand L", "Geely|Эмгранд L HiP":"Emgrand L HiP",
  "Li Auto|МЕГА":"MEGA", "Tesla|Модель 3":"Model 3", "Tesla|Модель Y":"Model Y",
  "Toyota|Авалон":"Avalon", "Toyota|Crown (импорт)":"Crown", "Toyota|Granvia (импорт)":"Granvia",
  "Toyota|Land Cruiser Prado (импорт)":"Land Cruiser Prado", "Toyota|Веллфайр":"Vellfire", "Toyota|Венза":"Venza", "Toyota|Виос":"Vios", "Toyota|Вэнзэ":"Wildlander",
  "Toyota|Гранвия":"Granvia", "Toyota|Камри":"Camry", "Toyota|Королла":"Corolla", "Toyota|Королла Кросс":"Corolla Cross",
  "Toyota|Краун Клюгер":"Crown Kluger", "Toyota|Левин":"Levin", "Toyota|Ленд Крузер":"Land Cruiser", "Toyota|Ленд Крузер (импорт)":"Land Cruiser",
  "Toyota|Прадо":"Land Cruiser Prado", "Toyota|Сиенна":"Sienna", "Toyota|Фронтлендер":"Frontlander", "Toyota|Хайлендер":"Highlander",
  "Toyota|Эльфа":"Alphard", "Toyota|Ярис L":"Yaris L", "Toyota|бЗ3X":"bZ3X",
  "Volkswagen|Бора":"Bora", "Volkswagen|Вилоран":"Viloran", "Volkswagen|Гольф":"Golf", "Volkswagen|Лавида":"Lavida", "Volkswagen|Ламандо":"Lamando",
  "Volkswagen|Маготан":"Magotan", "Volkswagen|Маготан PHEV":"Magotan PHEV", "Volkswagen|Пассат":"Passat", "Volkswagen|Сагитар":"Sagitar",
  "Volkswagen|Тавендор":"Tavendor", "Volkswagen|Тайрон":"Tayron", "Volkswagen|Тайрон GTE":"Tayron GTE", "Volkswagen|Талагон":"Talagon",
  "Volkswagen|Тару":"Tharu", "Volkswagen|Терамонт":"Teramont", "Volkswagen|Ти-Кросс":"T-Cross", "Volkswagen|Ти-Рок":"T-Roc",
  "Volkswagen|Тигуан L":"Tiguan L", "Volkswagen|Тигуан L PHEV":"Tiguan L PHEV", "Volkswagen|Тигуан X":"Tiguan X", "Volkswagen|Туарег":"Touareg",
  "Voyah|Тайшань PHEV":"Taishan PHEV", "Voyah|Чжийнь":"Courage", "Voyah|Чжуйгуан L":"Passion L",
};

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а:"a", б:"b", в:"v", г:"g", д:"d", е:"e", ё:"yo", ж:"zh", з:"z", и:"i", й:"y", к:"k", л:"l", м:"m", н:"n", о:"o", п:"p", р:"r", с:"s", т:"t", у:"u", ф:"f", х:"kh", ц:"ts", ч:"ch", ш:"sh", щ:"shch", ы:"y", э:"e", ю:"yu", я:"ya", ь:"", ъ:"",
};

function transliterate(value: string): string {
  return [...value].map((character) => {
    const lower = character.toLocaleLowerCase("ru-RU");
    const replacement = CYRILLIC_TO_LATIN[lower];
    if (replacement === undefined) return character;
    return character === lower ? replacement : replacement ? replacement[0].toUpperCase() + replacement.slice(1) : "";
  }).join("").replace(/π/gi, "Pi").replace(/\(\s*import\s*\)/gi, "").replace(/\s+/g, " ").trim();
}

export function chinaModelName(brand: string, seriesId: string | number | null, sourceName: string | null | undefined): string {
  const key = `${brand}|${seriesId ?? ""}`;
  const name = CANONICAL_NAMES[key] || CANONICAL_BY_SOURCE_NAME[`${brand}|${sourceName || ""}`] || transliterate(sourceName || "");
  const latinName = name.replace(/[^\p{Script=Latin}\p{Number}\p{Punctuation}\p{Separator}]/gu, "").replace(/\s+/g, " ").trim();
  return latinName || (seriesId ? `Model ${seriesId}` : "Model");
}

export function chinaListingTitle(brand: string, model: string, year: number | null | undefined): string {
  return [brand, model, year].filter((part) => part !== null && part !== undefined && part !== "").join(" ");
}

export function chinaModelFacet<T extends { value: string; label: string }>(brand: string, item: T): T {
  return { ...item, label: chinaModelName(brand, null, item.value || item.label) };
}
