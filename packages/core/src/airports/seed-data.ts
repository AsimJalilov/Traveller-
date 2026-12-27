/**
 * Airports seeded as hidden drafts (owner decision 1, 27 Dec 2026): the 9 owner-picked airports
 * plus a **candidate** list of AZAL (Azerbaijan Airlines) destinations from Baku, written from
 * general knowledge because azal.az sits behind a bot challenge (never bypassed). Only codes,
 * city codes, country, time zone and names; no terminals, transport, prices or transit rules.
 * Every candidate gets `routeCheck = needed` and the admin note below, so an admin confirms or
 * deletes it by hand before it can be published.
 */
import type { LocalizedText } from '../checklist/checklist';

export const AZAL_ROUTE_NOTE = 'AZAL route — verify on azal.az';
/** Admin note on the owner's Europe list (main airports of every European country). */
export const EUROPE_LIST_NOTE = 'Europe list — guide content pending';

/** owner: the owner's 9 · azal: AZAL route candidate · europe: owner's Europe list (no route check). */
export type AirportSeedGroup = 'owner' | 'azal' | 'europe';

/** Picked by the owner (routeCheck stays null whether or not AZAL flies there). */
export const OWNER_AIRPORT_CODES = ['GYD', 'IST', 'SAW', 'DXB', 'SHJ', 'AUH', 'DOH', 'TBS', 'KUT'];

export interface AirportSeed {
  code: string;
  cityCode: string;
  countryCode: string;
  timeZone: string;
  city: Required<LocalizedText>;
  name: Required<LocalizedText>;
  /** AZAL candidate (not one of the owner's 9): seeded with routeCheck = needed. */
  azalCandidate: boolean;
  group: AirportSeedGroup;
}

type L4 = [az: string, en: string, ru: string, tr: string];

const generic = ([az, en, ru, tr]: L4): Required<LocalizedText> => ({
  az: `${az} hava limanı`,
  en: `${en} Airport`,
  ru: `Аэропорт ${ru}`,
  tr: `${tr} Havalimanı`,
});
const l4 = ([az, en, ru, tr]: L4): Required<LocalizedText> => ({ az, en, ru, tr });

/** [code, city code, country, time zone, city names, proper airport names (else "{city} Airport")] */
const ROWS: [string, string, string, string, L4, L4?][] = [
  // Owner's 9
  [
    'GYD',
    'BAK',
    'AZ',
    'Asia/Baku',
    ['Bakı', 'Baku', 'Баку', 'Bakü'],
    [
      'Heydər Əliyev Beynəlxalq Aeroportu',
      'Heydar Aliyev International Airport',
      'Международный аэропорт Гейдар Алиев',
      'Haydar Aliyev Uluslararası Havalimanı',
    ],
  ],
  ['IST', 'IST', 'TR', 'Europe/Istanbul', ['İstanbul', 'Istanbul', 'Стамбул', 'İstanbul']],
  [
    'SAW',
    'IST',
    'TR',
    'Europe/Istanbul',
    ['İstanbul', 'Istanbul', 'Стамбул', 'İstanbul'],
    [
      'Sabiha Gökçen hava limanı',
      'Sabiha Gökçen Airport',
      'Аэропорт Сабиха Гёкчен',
      'Sabiha Gökçen Havalimanı',
    ],
  ],
  ['DXB', 'DXB', 'AE', 'Asia/Dubai', ['Dubay', 'Dubai', 'Дубай', 'Dubai']],
  ['SHJ', 'SHJ', 'AE', 'Asia/Dubai', ['Şarqa', 'Sharjah', 'Шарджа', 'Şarika']],
  ['AUH', 'AUH', 'AE', 'Asia/Dubai', ['Əbu-Dabi', 'Abu Dhabi', 'Абу-Даби', 'Abu Dabi']],
  [
    'DOH',
    'DOH',
    'QA',
    'Asia/Qatar',
    ['Doha', 'Doha', 'Доха', 'Doha'],
    [
      'Həməd Beynəlxalq Aeroportu',
      'Hamad International Airport',
      'Международный аэропорт Хамад',
      'Hamad Uluslararası Havalimanı',
    ],
  ],
  ['TBS', 'TBS', 'GE', 'Asia/Tbilisi', ['Tbilisi', 'Tbilisi', 'Тбилиси', 'Tiflis']],
  ['KUT', 'KUT', 'GE', 'Asia/Tbilisi', ['Kutaisi', 'Kutaisi', 'Кутаиси', 'Kutaisi']],
  // AZAL candidates — domestic
  ['NAJ', 'NAJ', 'AZ', 'Asia/Baku', ['Naxçıvan', 'Nakhchivan', 'Нахичевань', 'Nahçıvan']],
  ['GNJ', 'GNJ', 'AZ', 'Asia/Baku', ['Gəncə', 'Ganja', 'Гянджа', 'Gence']],
  ['GBB', 'GBB', 'AZ', 'Asia/Baku', ['Qəbələ', 'Gabala', 'Габала', 'Gebele']],
  ['LLK', 'LLK', 'AZ', 'Asia/Baku', ['Lənkəran', 'Lankaran', 'Ленкорань', 'Lenkeran']],
  ['ZTU', 'ZTU', 'AZ', 'Asia/Baku', ['Zaqatala', 'Zagatala', 'Закатала', 'Zakatala']],
  ['FZL', 'FZL', 'AZ', 'Asia/Baku', ['Füzuli', 'Fuzuli', 'Физули', 'Füzuli']],
  ['ZZE', 'ZZE', 'AZ', 'Asia/Baku', ['Zəngilan', 'Zangilan', 'Зангилан', 'Zengilan']],
  // AZAL candidates — international
  [
    'ESB',
    'ANK',
    'TR',
    'Europe/Istanbul',
    ['Ankara', 'Ankara', 'Анкара', 'Ankara'],
    [
      'Ankara Esenboğa hava limanı',
      'Ankara Esenboğa Airport',
      'Аэропорт Анкара Эсенбога',
      'Ankara Esenboğa Havalimanı',
    ],
  ],
  ['AYT', 'AYT', 'TR', 'Europe/Istanbul', ['Antalya', 'Antalya', 'Анталья', 'Antalya']],
  [
    'ADB',
    'IZM',
    'TR',
    'Europe/Istanbul',
    ['İzmir', 'Izmir', 'Измир', 'İzmir'],
    [
      'İzmir Adnan Menderes hava limanı',
      'Izmir Adnan Menderes Airport',
      'Аэропорт Измир Аднан Мендерес',
      'İzmir Adnan Menderes Havalimanı',
    ],
  ],
  ['BJV', 'BJV', 'TR', 'Europe/Istanbul', ['Bodrum', 'Bodrum', 'Бодрум', 'Bodrum']],
  ['BUS', 'BUS', 'GE', 'Asia/Tbilisi', ['Batumi', 'Batumi', 'Батуми', 'Batum']],
  ['JED', 'JED', 'SA', 'Asia/Riyadh', ['Ciddə', 'Jeddah', 'Джидда', 'Cidde']],
  ['MED', 'MED', 'SA', 'Asia/Riyadh', ['Mədinə', 'Medina', 'Медина', 'Medine']],
  [
    'TLV',
    'TLV',
    'IL',
    'Asia/Jerusalem',
    ['Təl-Əviv', 'Tel Aviv', 'Тель-Авив', 'Tel Aviv'],
    [
      'Ben-Qurion hava limanı',
      'Ben Gurion Airport',
      'Аэропорт Бен-Гурион',
      'Ben Gurion Havalimanı',
    ],
  ],
  [
    'VKO',
    'MOW',
    'RU',
    'Europe/Moscow',
    ['Moskva', 'Moscow', 'Москва', 'Moskova'],
    ['Vnukovo hava limanı', 'Vnukovo Airport', 'Аэропорт Внуково', 'Vnukovo Havalimanı'],
  ],
  [
    'LED',
    'LED',
    'RU',
    'Europe/Moscow',
    ['Sankt-Peterburq', 'Saint Petersburg', 'Санкт-Петербург', 'St. Petersburg'],
    ['Pulkovo hava limanı', 'Pulkovo Airport', 'Аэропорт Пулково', 'Pulkovo Havalimanı'],
  ],
  ['NQZ', 'NQZ', 'KZ', 'Asia/Almaty', ['Astana', 'Astana', 'Астана', 'Astana']],
  ['ALA', 'ALA', 'KZ', 'Asia/Almaty', ['Almatı', 'Almaty', 'Алматы', 'Almatı']],
  ['TAS', 'TAS', 'UZ', 'Asia/Tashkent', ['Daşkənd', 'Tashkent', 'Ташкент', 'Taşkent']],
  [
    'FRU',
    'FRU',
    'KG',
    'Asia/Bishkek',
    ['Bişkek', 'Bishkek', 'Бишкек', 'Bişkek'],
    [
      'Manas Beynəlxalq Aeroportu',
      'Manas International Airport',
      'Международный аэропорт Манас',
      'Manas Uluslararası Havalimanı',
    ],
  ],
  [
    'LHR',
    'LON',
    'GB',
    'Europe/London',
    ['London', 'London', 'Лондон', 'Londra'],
    ['Hitrou hava limanı', 'Heathrow Airport', 'Аэропорт Хитроу', 'Heathrow Havalimanı'],
  ],
  [
    'CDG',
    'PAR',
    'FR',
    'Europe/Paris',
    ['Paris', 'Paris', 'Париж', 'Paris'],
    [
      'Şarl de Qoll hava limanı',
      'Charles de Gaulle Airport',
      'Аэропорт Шарль-де-Голль',
      'Charles de Gaulle Havalimanı',
    ],
  ],
  [
    'FCO',
    'ROM',
    'IT',
    'Europe/Rome',
    ['Roma', 'Rome', 'Рим', 'Roma'],
    [
      'Roma Fyumiçino hava limanı',
      'Rome Fiumicino Airport',
      'Аэропорт Рим Фьюмичино',
      'Roma Fiumicino Havalimanı',
    ],
  ],
  [
    'MXP',
    'MIL',
    'IT',
    'Europe/Rome',
    ['Milan', 'Milan', 'Милан', 'Milano'],
    [
      'Milan Malpensa hava limanı',
      'Milan Malpensa Airport',
      'Аэропорт Милан Мальпенса',
      'Milano Malpensa Havalimanı',
    ],
  ],
  ['BCN', 'BCN', 'ES', 'Europe/Madrid', ['Barselona', 'Barcelona', 'Барселона', 'Barselona']],
  ['VIE', 'VIE', 'AT', 'Europe/Vienna', ['Vyana', 'Vienna', 'Вена', 'Viyana']],
  ['PRG', 'PRG', 'CZ', 'Europe/Prague', ['Praqa', 'Prague', 'Прага', 'Prag']],
  [
    'BER',
    'BER',
    'DE',
    'Europe/Berlin',
    ['Berlin', 'Berlin', 'Берлин', 'Berlin'],
    [
      'Berlin Brandenburq hava limanı',
      'Berlin Brandenburg Airport',
      'Аэропорт Берлин-Бранденбург',
      'Berlin Brandenburg Havalimanı',
    ],
  ],
  ['NCE', 'NCE', 'FR', 'Europe/Paris', ['Nitsa', 'Nice', 'Ницца', 'Nice']],
  ['BEG', 'BEG', 'RS', 'Europe/Belgrade', ['Belqrad', 'Belgrade', 'Белград', 'Belgrad']],
  [
    'PKX',
    'BJS',
    'CN',
    'Asia/Shanghai',
    ['Pekin', 'Beijing', 'Пекин', 'Pekin'],
    [
      'Pekin Daxing hava limanı',
      'Beijing Daxing International Airport',
      'Международный аэропорт Пекин Дасин',
      'Pekin Daxing Uluslararası Havalimanı',
    ],
  ],
  ['URC', 'URC', 'CN', 'Asia/Shanghai', ['Urumçi', 'Urumqi', 'Урумчи', 'Urumçi']],
  [
    'DEL',
    'DEL',
    'IN',
    'Asia/Kolkata',
    ['Dehli', 'Delhi', 'Дели', 'Delhi'],
    [
      'İndira Qandi Beynəlxalq Aeroportu',
      'Indira Gandhi International Airport',
      'Международный аэропорт имени Индиры Ганди',
      'Indira Gandhi Uluslararası Havalimanı',
    ],
  ],
];

/**
 * The owner's Europe list (27 Dec 2026): each European country's capital airport(s) plus the
 * other main airports (about 5 million passengers a year or more), from general knowledge.
 * Hidden drafts with names only; no AZAL route check (owner-chosen), content drafted later
 * from official sources. Countries without an airport (AD, LI, MC, SM, VA) are left out;
 * Türkiye, Georgia and Russia are covered by the lists above.
 */
const EUROPE_ROWS: [string, string, string, string, L4, L4?][] = [
  // Albania
  [
    'TIA',
    'TIA',
    'AL',
    'Europe/Tirane',
    ['Tirana', 'Tirana', 'Тирана', 'Tiran'],
    [
      'Tirana Beynəlxalq Aeroportu',
      'Tirana International Airport',
      'Международный аэропорт Тирана',
      'Tiran Uluslararası Havalimanı',
    ],
  ],
  // Austria (VIE above)
  // Belarus
  [
    'MSQ',
    'MSQ',
    'BY',
    'Europe/Minsk',
    ['Minsk', 'Minsk', 'Минск', 'Minsk'],
    [
      'Minsk Milli Aeroportu',
      'Minsk National Airport',
      'Национальный аэропорт Минск',
      'Minsk Ulusal Havalimanı',
    ],
  ],
  // Belgium
  ['BRU', 'BRU', 'BE', 'Europe/Brussels', ['Brüssel', 'Brussels', 'Брюссель', 'Brüksel']],
  [
    'CRL',
    'BRU',
    'BE',
    'Europe/Brussels',
    ['Brüssel', 'Brussels', 'Брюссель', 'Brüksel'],
    [
      'Brüssel Cənub Şarlerua hava limanı',
      'Brussels South Charleroi Airport',
      'Аэропорт Брюссель-Юг Шарлеруа',
      'Brüksel Güney Charleroi Havalimanı',
    ],
  ],
  // Bosnia and Herzegovina
  ['SJJ', 'SJJ', 'BA', 'Europe/Sarajevo', ['Sarayevo', 'Sarajevo', 'Сараево', 'Saraybosna']],
  // Bulgaria
  ['SOF', 'SOF', 'BG', 'Europe/Sofia', ['Sofiya', 'Sofia', 'София', 'Sofya']],
  // Croatia
  ['ZAG', 'ZAG', 'HR', 'Europe/Zagreb', ['Zaqreb', 'Zagreb', 'Загреб', 'Zagreb']],
  ['SPU', 'SPU', 'HR', 'Europe/Zagreb', ['Split', 'Split', 'Сплит', 'Split']],
  // Cyprus
  ['LCA', 'LCA', 'CY', 'Asia/Nicosia', ['Larnaka', 'Larnaca', 'Ларнака', 'Larnaka']],
  // Czechia (PRG above) · Denmark
  ['CPH', 'CPH', 'DK', 'Europe/Copenhagen', ['Kopenhagen', 'Copenhagen', 'Копенгаген', 'Kopenhag']],
  // Estonia
  ['TLL', 'TLL', 'EE', 'Europe/Tallinn', ['Tallin', 'Tallinn', 'Таллин', 'Tallinn']],
  // Finland
  ['HEL', 'HEL', 'FI', 'Europe/Helsinki', ['Helsinki', 'Helsinki', 'Хельсинки', 'Helsinki']],
  // France (CDG, NCE above)
  [
    'ORY',
    'PAR',
    'FR',
    'Europe/Paris',
    ['Paris', 'Paris', 'Париж', 'Paris'],
    [
      'Paris Orli hava limanı',
      'Paris Orly Airport',
      'Аэропорт Париж-Орли',
      'Paris Orly Havalimanı',
    ],
  ],
  [
    'BVA',
    'PAR',
    'FR',
    'Europe/Paris',
    ['Paris', 'Paris', 'Париж', 'Paris'],
    [
      'Paris Bove hava limanı',
      'Paris Beauvais Airport',
      'Аэропорт Париж-Бове',
      'Paris Beauvais Havalimanı',
    ],
  ],
  ['LYS', 'LYS', 'FR', 'Europe/Paris', ['Lion', 'Lyon', 'Лион', 'Lyon']],
  ['MRS', 'MRS', 'FR', 'Europe/Paris', ['Marsel', 'Marseille', 'Марсель', 'Marsilya']],
  ['TLS', 'TLS', 'FR', 'Europe/Paris', ['Tuluza', 'Toulouse', 'Тулуза', 'Toulouse']],
  ['BOD', 'BOD', 'FR', 'Europe/Paris', ['Bordo', 'Bordeaux', 'Бордо', 'Bordeaux']],
  ['NTE', 'NTE', 'FR', 'Europe/Paris', ['Nant', 'Nantes', 'Нант', 'Nantes']],
  // Germany (BER above)
  ['FRA', 'FRA', 'DE', 'Europe/Berlin', ['Frankfurt', 'Frankfurt', 'Франкфурт', 'Frankfurt']],
  ['MUC', 'MUC', 'DE', 'Europe/Berlin', ['Münhen', 'Munich', 'Мюнхен', 'Münih']],
  ['DUS', 'DUS', 'DE', 'Europe/Berlin', ['Düsseldorf', 'Düsseldorf', 'Дюссельдорф', 'Düsseldorf']],
  ['HAM', 'HAM', 'DE', 'Europe/Berlin', ['Hamburq', 'Hamburg', 'Гамбург', 'Hamburg']],
  ['STR', 'STR', 'DE', 'Europe/Berlin', ['Ştutqart', 'Stuttgart', 'Штутгарт', 'Stuttgart']],
  [
    'CGN',
    'CGN',
    'DE',
    'Europe/Berlin',
    ['Köln', 'Cologne', 'Кёльн', 'Köln'],
    [
      'Köln/Bonn hava limanı',
      'Cologne Bonn Airport',
      'Аэропорт Кёльн/Бонн',
      'Köln/Bonn Havalimanı',
    ],
  ],
  ['HAJ', 'HAJ', 'DE', 'Europe/Berlin', ['Hannover', 'Hanover', 'Ганновер', 'Hannover']],
  // Greece
  [
    'ATH',
    'ATH',
    'GR',
    'Europe/Athens',
    ['Afina', 'Athens', 'Афины', 'Atina'],
    [
      'Afina Beynəlxalq Aeroportu',
      'Athens International Airport',
      'Международный аэропорт Афины',
      'Atina Uluslararası Havalimanı',
    ],
  ],
  ['SKG', 'SKG', 'GR', 'Europe/Athens', ['Saloniki', 'Thessaloniki', 'Салоники', 'Selanik']],
  ['HER', 'HER', 'GR', 'Europe/Athens', ['İrakliyon', 'Heraklion', 'Ираклион', 'Kandiye']],
  ['RHO', 'RHO', 'GR', 'Europe/Athens', ['Rodos', 'Rhodes', 'Родос', 'Rodos']],
  // Hungary
  [
    'BUD',
    'BUD',
    'HU',
    'Europe/Budapest',
    ['Budapeşt', 'Budapest', 'Будапешт', 'Budapeşte'],
    [
      'Budapeşt Ferenc List hava limanı',
      'Budapest Ferenc Liszt Airport',
      'Аэропорт Будапешт имени Ференца Листа',
      'Budapeşte Ferenc Liszt Havalimanı',
    ],
  ],
  // Iceland
  [
    'KEF',
    'REK',
    'IS',
    'Atlantic/Reykjavik',
    ['Reykyavik', 'Reykjavík', 'Рейкьявик', 'Reykjavik'],
    [
      'Keflavik Beynəlxalq Aeroportu',
      'Keflavík International Airport',
      'Международный аэропорт Кефлавик',
      'Keflavik Uluslararası Havalimanı',
    ],
  ],
  // Ireland
  ['DUB', 'DUB', 'IE', 'Europe/Dublin', ['Dublin', 'Dublin', 'Дублин', 'Dublin']],
  // Italy (FCO, MXP above)
  [
    'CIA',
    'ROM',
    'IT',
    'Europe/Rome',
    ['Roma', 'Rome', 'Рим', 'Roma'],
    [
      'Roma Çampino hava limanı',
      'Rome Ciampino Airport',
      'Аэропорт Рим Чампино',
      'Roma Ciampino Havalimanı',
    ],
  ],
  [
    'LIN',
    'MIL',
    'IT',
    'Europe/Rome',
    ['Milan', 'Milan', 'Милан', 'Milano'],
    [
      'Milan Linate hava limanı',
      'Milan Linate Airport',
      'Аэропорт Милан Линате',
      'Milano Linate Havalimanı',
    ],
  ],
  [
    'BGY',
    'MIL',
    'IT',
    'Europe/Rome',
    ['Milan', 'Milan', 'Милан', 'Milano'],
    [
      'Milan Berqamo hava limanı',
      'Milan Bergamo Airport',
      'Аэропорт Милан Бергамо',
      'Milano Bergamo Havalimanı',
    ],
  ],
  [
    'VCE',
    'VCE',
    'IT',
    'Europe/Rome',
    ['Venesiya', 'Venice', 'Венеция', 'Venedik'],
    [
      'Venesiya Marko Polo hava limanı',
      'Venice Marco Polo Airport',
      'Аэропорт Венеция Марко Поло',
      'Venedik Marco Polo Havalimanı',
    ],
  ],
  ['NAP', 'NAP', 'IT', 'Europe/Rome', ['Neapol', 'Naples', 'Неаполь', 'Napoli']],
  ['CTA', 'CTA', 'IT', 'Europe/Rome', ['Kataniya', 'Catania', 'Катания', 'Katanya']],
  ['BLQ', 'BLQ', 'IT', 'Europe/Rome', ['Bolonya', 'Bologna', 'Болонья', 'Bologna']],
  ['PMO', 'PMO', 'IT', 'Europe/Rome', ['Palermo', 'Palermo', 'Палермо', 'Palermo']],
  ['BRI', 'BRI', 'IT', 'Europe/Rome', ['Bari', 'Bari', 'Бари', 'Bari']],
  ['PSA', 'PSA', 'IT', 'Europe/Rome', ['Piza', 'Pisa', 'Пиза', 'Pisa']],
  // Kosovo
  ['PRN', 'PRN', 'XK', 'Europe/Belgrade', ['Priştina', 'Pristina', 'Приштина', 'Priştine']],
  // Latvia
  ['RIX', 'RIX', 'LV', 'Europe/Riga', ['Riqa', 'Riga', 'Рига', 'Riga']],
  // Lithuania
  ['VNO', 'VNO', 'LT', 'Europe/Vilnius', ['Vilnüs', 'Vilnius', 'Вильнюс', 'Vilnius']],
  // Luxembourg
  [
    'LUX',
    'LUX',
    'LU',
    'Europe/Luxembourg',
    ['Lüksemburq', 'Luxembourg', 'Люксембург', 'Lüksemburg'],
  ],
  // Malta
  [
    'MLA',
    'MLA',
    'MT',
    'Europe/Malta',
    ['Malta', 'Malta', 'Мальта', 'Malta'],
    [
      'Malta Beynəlxalq Aeroportu',
      'Malta International Airport',
      'Международный аэропорт Мальта',
      'Malta Uluslararası Havalimanı',
    ],
  ],
  // Moldova
  [
    'KIV',
    'KIV',
    'MD',
    'Europe/Chisinau',
    ['Kişinyov', 'Chișinău', 'Кишинёв', 'Kişinev'],
    [
      'Kişinyov Beynəlxalq Aeroportu',
      'Chișinău International Airport',
      'Международный аэропорт Кишинёв',
      'Kişinev Uluslararası Havalimanı',
    ],
  ],
  // Montenegro
  ['TGD', 'TGD', 'ME', 'Europe/Podgorica', ['Podqoritsa', 'Podgorica', 'Подгорица', 'Podgorica']],
  ['TIV', 'TIV', 'ME', 'Europe/Podgorica', ['Tivat', 'Tivat', 'Тиват', 'Tivat']],
  // Netherlands
  [
    'AMS',
    'AMS',
    'NL',
    'Europe/Amsterdam',
    ['Amsterdam', 'Amsterdam', 'Амстердам', 'Amsterdam'],
    [
      'Amsterdam Sxiphol hava limanı',
      'Amsterdam Airport Schiphol',
      'Аэропорт Амстердам Схипхол',
      'Amsterdam Schiphol Havalimanı',
    ],
  ],
  ['EIN', 'EIN', 'NL', 'Europe/Amsterdam', ['Eyndhoven', 'Eindhoven', 'Эйндховен', 'Eindhoven']],
  // North Macedonia
  ['SKP', 'SKP', 'MK', 'Europe/Skopje', ['Skopye', 'Skopje', 'Скопье', 'Üsküp']],
  // Norway
  [
    'OSL',
    'OSL',
    'NO',
    'Europe/Oslo',
    ['Oslo', 'Oslo', 'Осло', 'Oslo'],
    [
      'Oslo Qardermuen hava limanı',
      'Oslo Gardermoen Airport',
      'Аэропорт Осло Гардермуэн',
      'Oslo Gardermoen Havalimanı',
    ],
  ],
  ['BGO', 'BGO', 'NO', 'Europe/Oslo', ['Bergen', 'Bergen', 'Берген', 'Bergen']],
  // Poland
  [
    'WAW',
    'WAW',
    'PL',
    'Europe/Warsaw',
    ['Varşava', 'Warsaw', 'Варшава', 'Varşova'],
    [
      'Varşava Şopen hava limanı',
      'Warsaw Chopin Airport',
      'Аэропорт Варшава имени Шопена',
      'Varşova Chopin Havalimanı',
    ],
  ],
  ['KRK', 'KRK', 'PL', 'Europe/Warsaw', ['Krakov', 'Kraków', 'Краков', 'Krakow']],
  ['GDN', 'GDN', 'PL', 'Europe/Warsaw', ['Qdansk', 'Gdańsk', 'Гданьск', 'Gdańsk']],
  ['KTW', 'KTW', 'PL', 'Europe/Warsaw', ['Katovitse', 'Katowice', 'Катовице', 'Katowice']],
  // Portugal
  ['LIS', 'LIS', 'PT', 'Europe/Lisbon', ['Lissabon', 'Lisbon', 'Лиссабон', 'Lizbon']],
  ['OPO', 'OPO', 'PT', 'Europe/Lisbon', ['Portu', 'Porto', 'Порту', 'Porto']],
  ['FAO', 'FAO', 'PT', 'Europe/Lisbon', ['Faru', 'Faro', 'Фару', 'Faro']],
  [
    'FNC',
    'FNC',
    'PT',
    'Atlantic/Madeira',
    ['Funşal (Madeyra)', 'Funchal (Madeira)', 'Фуншал (Мадейра)', 'Funchal (Madeira)'],
  ],
  // Romania
  [
    'OTP',
    'BUH',
    'RO',
    'Europe/Bucharest',
    ['Buxarest', 'Bucharest', 'Бухарест', 'Bükreş'],
    [
      'Buxarest Henri Koandə hava limanı',
      'Bucharest Henri Coandă Airport',
      'Аэропорт Бухарест имени Анри Коанды',
      'Bükreş Henri Coandă Havalimanı',
    ],
  ],
  // Serbia (BEG above) · Slovakia
  [
    'BTS',
    'BTS',
    'SK',
    'Europe/Bratislava',
    ['Bratislava', 'Bratislava', 'Братислава', 'Bratislava'],
  ],
  // Slovenia
  ['LJU', 'LJU', 'SI', 'Europe/Ljubljana', ['Lyublyana', 'Ljubljana', 'Любляна', 'Ljubljana']],
  // Spain (BCN above)
  [
    'MAD',
    'MAD',
    'ES',
    'Europe/Madrid',
    ['Madrid', 'Madrid', 'Мадрид', 'Madrid'],
    [
      'Madrid Barajas hava limanı',
      'Madrid-Barajas Airport',
      'Аэропорт Мадрид-Барахас',
      'Madrid Barajas Havalimanı',
    ],
  ],
  ['AGP', 'AGP', 'ES', 'Europe/Madrid', ['Malaqa', 'Málaga', 'Малага', 'Malaga']],
  [
    'PMI',
    'PMI',
    'ES',
    'Europe/Madrid',
    ['Palma (Malyorka)', 'Palma (Mallorca)', 'Пальма (Майорка)', 'Palma (Mallorca)'],
  ],
  ['ALC', 'ALC', 'ES', 'Europe/Madrid', ['Alikante', 'Alicante', 'Аликанте', 'Alicante']],
  ['VLC', 'VLC', 'ES', 'Europe/Madrid', ['Valensiya', 'Valencia', 'Валенсия', 'Valensiya']],
  ['IBZ', 'IBZ', 'ES', 'Europe/Madrid', ['İbitsa', 'Ibiza', 'Ибица', 'İbiza']],
  ['SVQ', 'SVQ', 'ES', 'Europe/Madrid', ['Sevilya', 'Seville', 'Севилья', 'Sevilla']],
  ['BIO', 'BIO', 'ES', 'Europe/Madrid', ['Bilbao', 'Bilbao', 'Бильбао', 'Bilbao']],
  [
    'LPA',
    'LPA',
    'ES',
    'Atlantic/Canary',
    ['Qran-Kanariya', 'Gran Canaria', 'Гран-Канария', 'Gran Canaria'],
  ],
  [
    'TFS',
    'TCI',
    'ES',
    'Atlantic/Canary',
    ['Tenerife', 'Tenerife', 'Тенерифе', 'Tenerife'],
    [
      'Tenerife Cənub hava limanı',
      'Tenerife South Airport',
      'Аэропорт Тенерифе-Юг',
      'Tenerife Güney Havalimanı',
    ],
  ],
  ['ACE', 'ACE', 'ES', 'Atlantic/Canary', ['Lansarote', 'Lanzarote', 'Лансароте', 'Lanzarote']],
  // Sweden
  [
    'ARN',
    'STO',
    'SE',
    'Europe/Stockholm',
    ['Stokholm', 'Stockholm', 'Стокгольм', 'Stockholm'],
    [
      'Stokholm Arlanda hava limanı',
      'Stockholm Arlanda Airport',
      'Аэропорт Стокгольм-Арланда',
      'Stockholm Arlanda Havalimanı',
    ],
  ],
  ['GOT', 'GOT', 'SE', 'Europe/Stockholm', ['Göteborq', 'Gothenburg', 'Гётеборг', 'Göteborg']],
  // Switzerland
  ['ZRH', 'ZRH', 'CH', 'Europe/Zurich', ['Sürix', 'Zurich', 'Цюрих', 'Zürih']],
  ['GVA', 'GVA', 'CH', 'Europe/Zurich', ['Cenevrə', 'Geneva', 'Женева', 'Cenevre']],
  [
    'BSL',
    'BSL',
    'CH',
    'Europe/Zurich',
    ['Bazel', 'Basel', 'Базель', 'Basel'],
    [
      'Bazel-Mülhauzen Avroaeroportu',
      'EuroAirport Basel-Mulhouse-Freiburg',
      'Евроаэропорт Базель-Мюлуз-Фрайбург',
      'Basel-Mulhouse EuroAirport',
    ],
  ],
  // Ukraine
  [
    'KBP',
    'IEV',
    'UA',
    'Europe/Kyiv',
    ['Kiyev', 'Kyiv', 'Киев', 'Kiev'],
    [
      'Kiyev Borispol hava limanı',
      'Kyiv Boryspil Airport',
      'Аэропорт Киев Борисполь',
      'Kiev Boryspil Havalimanı',
    ],
  ],
  // United Kingdom (LHR above)
  [
    'LGW',
    'LON',
    'GB',
    'Europe/London',
    ['London', 'London', 'Лондон', 'Londra'],
    ['Qetvik hava limanı', 'Gatwick Airport', 'Аэропорт Гатвик', 'Gatwick Havalimanı'],
  ],
  [
    'STN',
    'LON',
    'GB',
    'Europe/London',
    ['London', 'London', 'Лондон', 'Londra'],
    ['Stansted hava limanı', 'Stansted Airport', 'Аэропорт Станстед', 'Stansted Havalimanı'],
  ],
  [
    'LTN',
    'LON',
    'GB',
    'Europe/London',
    ['London', 'London', 'Лондон', 'Londra'],
    ['Luton hava limanı', 'Luton Airport', 'Аэропорт Лутон', 'Luton Havalimanı'],
  ],
  ['MAN', 'MAN', 'GB', 'Europe/London', ['Mançester', 'Manchester', 'Манчестер', 'Manchester']],
  ['EDI', 'EDI', 'GB', 'Europe/London', ['Edinburq', 'Edinburgh', 'Эдинбург', 'Edinburgh']],
  ['BHX', 'BHX', 'GB', 'Europe/London', ['Birminhem', 'Birmingham', 'Бирмингем', 'Birmingham']],
  ['BRS', 'BRS', 'GB', 'Europe/London', ['Bristol', 'Bristol', 'Бристоль', 'Bristol']],
  ['GLA', 'GLA', 'GB', 'Europe/London', ['Qlazqo', 'Glasgow', 'Глазго', 'Glasgow']],
  ['BFS', 'BFS', 'GB', 'Europe/London', ['Belfast', 'Belfast', 'Белфаст', 'Belfast']],
];

/**
 * Main arrival city of a destination country for the airport guide only (capital, or the main
 * airport city where the capital has none, e.g. CH → ZRH, CY → LCA). Search keeps using
 * `DESTINATION_AIRPORTS`, which wins where both are set.
 */
export const GUIDE_MAIN_CITY: Readonly<Record<string, string>> = {
  AL: 'TIA',
  AT: 'VIE',
  BA: 'SJJ',
  BE: 'BRU',
  BG: 'SOF',
  CH: 'ZRH',
  CY: 'LCA',
  CZ: 'PRG',
  DK: 'CPH',
  EE: 'TLL',
  ES: 'MAD',
  FI: 'HEL',
  FR: 'PAR',
  GR: 'ATH',
  HR: 'ZAG',
  HU: 'BUD',
  IE: 'DUB',
  IS: 'REK',
  LT: 'VNO',
  LU: 'LUX',
  LV: 'RIX',
  ME: 'TGD',
  MK: 'SKP',
  MT: 'MLA',
  NL: 'AMS',
  NO: 'OSL',
  PL: 'WAW',
  PT: 'LIS',
  RO: 'BUH',
  SE: 'STO',
  SI: 'LJU',
  SK: 'BTS',
  UA: 'IEV',
  XK: 'PRN',
};

const toSeed =
  (group: (code: string) => AirportSeedGroup) =>
  ([code, cityCode, countryCode, timeZone, city, proper]: (typeof ROWS)[number]): AirportSeed => {
    const g = group(code);
    return {
      code,
      cityCode,
      countryCode,
      timeZone,
      city: l4(city),
      name: proper ? l4(proper) : generic(city),
      azalCandidate: g === 'azal',
      group: g,
    };
  };

/** Owner's 9 + AZAL candidates + the Europe list (each code once; earlier lists win). */
export const AIRPORT_SEED: readonly AirportSeed[] = [
  ...ROWS.map(toSeed((code) => (OWNER_AIRPORT_CODES.includes(code) ? 'owner' : 'azal'))),
  ...EUROPE_ROWS.filter(([code]) => !ROWS.some((r) => r[0] === code)).map(toSeed(() => 'europe')),
];
