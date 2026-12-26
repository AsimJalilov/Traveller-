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

export const AIRPORT_SEED: readonly AirportSeed[] = ROWS.map(
  ([code, cityCode, countryCode, timeZone, city, proper]) => ({
    code,
    cityCode,
    countryCode,
    timeZone,
    city: l4(city),
    name: proper ? l4(proper) : generic(city),
    azalCandidate: !OWNER_AIRPORT_CODES.includes(code),
  }),
);
