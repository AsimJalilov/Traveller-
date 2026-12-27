/**
 * Airport guide — DRAFT content for the owner's Europe list (93 airports, `group: europe`;
 * fourth pass, 27 Dec 2026, owner request: "bütün Avropa üzrə hava limanları"). Same rules as
 * `airport-guide-drafts.ts` and `airport-guide-drafts-azal.ts`:
 *
 * - Written by an agent from official airport-operator and official transport-operator /
 *   authority pages only (no Wikipedia, maps, blogs or agencies). An admin re-checks every text
 *   against `sourceUrl` in all four languages before publishing; the seed never publishes.
 * - Prices: `'official'` = printed on the page in `sourceUrl`; `'estimate'` = not published or not
 *   readable, a realistic range listed in the admin-only note as "Estimate (not from official
 *   page)". Users always see prices as "təxmini" ranges. Durations are approximate unless the note
 *   says they were printed.
 * - No transit or visa wording; no transit rules; no route check (the Europe list has none).
 * - Every admin note starts with the seeded Europe list note.
 * - Airports with no readable official page get only an admin note (`europeSourceGaps`) with the
 *   reason (bot checks, script-only pages, hosts that refuse the connection — never bypassed).
 *
 * The 4-language texts are built from short sentence templates (`row`, `terms`) so the same facts
 * read the same way in az / en / ru / tr; airport-specific details go in `extra`.
 */
import { EUROPE_LIST_NOTE } from '@travelapp/core';
import type {
  AirportGuideDraft,
  AirportSourceGap,
  AirportTransportDraft,
  PriceBasis,
} from './airport-guide-drafts';

type L = { az: string; en: string; ru: string; tr: string };
type Lang = keyof L;
const LANGS: Lang[] = ['az', 'en', 'ru', 'tr'];
const L = (az: string, en: string, ru: string, tr: string): L => ({ az, en, ru, tr });
/** A name that is the same in every language, or a localized one. */
type Txt = string | L;
const pick = (v: Txt, l: Lang) => (typeof v === 'string' ? v : v[l]);
const map = (f: (l: Lang) => string): L => L(f('az'), f('en'), f('ru'), f('tr'));

// ---------- Sentence templates ----------

type Mode = 'rail' | 'metro' | 'tram' | 'bus' | 'shuttle' | 'taxi' | 'ferry';
type Ticket = 'machine' | 'driver' | 'contactless' | 'online' | 'office';

const OPEN: Record<Exclude<Mode, 'taxi'>, (to: string) => L> = {
  rail: (to) =>
    L(
      `Qatar hava limanından ${to} istiqamətinə gedir`,
      `Trains run from the airport to ${to}`,
      `Поезд идёт из аэропорта до ${to}`,
      `Tren havalimanından ${to} yönüne gider`,
    ),
  metro: (to) =>
    L(
      `Metro hava limanından ${to} istiqamətinə gedir`,
      `The metro runs from the airport to ${to}`,
      `Метро идёт из аэропорта до ${to}`,
      `Metro havalimanından ${to} yönüne gider`,
    ),
  tram: (to) =>
    L(
      `Tramvay hava limanından ${to} istiqamətinə gedir`,
      `The tram runs from the airport to ${to}`,
      `Трамвай идёт из аэропорта до ${to}`,
      `Tramvay havalimanından ${to} yönüne gider`,
    ),
  bus: (to) =>
    L(
      `Şəhər avtobusu hava limanından ${to} istiqamətinə gedir`,
      `The public bus runs from the airport to ${to}`,
      `Городской автобус идёт из аэропорта до ${to}`,
      `Şehir otobüsü havalimanından ${to} yönüne gider`,
    ),
  shuttle: (to) =>
    L(
      `Hava limanı avtobusu ${to} istiqamətinə gedir`,
      `The airport bus runs to ${to}`,
      `Автобус-экспресс аэропорта идёт до ${to}`,
      `Havalimanı otobüsü ${to} yönüne gider`,
    ),
  ferry: (to) =>
    L(
      `Bərə ${to} istiqamətinə gedir`,
      `The ferry runs to ${to}`,
      `Паром идёт до ${to}`,
      `Feribot ${to} yönüne gider`,
    ),
};

const TRIP = (min: number) =>
  L(
    `; yol təxminən ${min} dəqiqə çəkir.`,
    `; the trip takes about ${min} minutes.`,
    `; в пути около ${min} минут.`,
    `; yolculuk yaklaşık ${min} dakika sürer.`,
  );
const EVERY = (n: number) =>
  L(
    `Təxminən hər ${n} dəqiqədən bir işləyir.`,
    `It runs about every ${n} minutes.`,
    `Ходит примерно каждые ${n} минут.`,
    `Yaklaşık ${n} dakikada bir sefer vardır.`,
  );
const TICKET: Record<Ticket, L> = {
  machine: L(
    'Bileti stansiyadakı avtomatdan və ya kassadan alın.',
    'Buy the ticket from the machine or ticket office at the station.',
    'Билет можно купить в автомате или кассе на станции.',
    'Bileti istasyondaki otomattan veya gişeden alın.',
  ),
  driver: L(
    'Bileti sürücüdən və ya dayanacaqdakı avtomatdan almaq olar.',
    'Tickets are sold by the driver or at the machine at the stop.',
    'Билет продаёт водитель или автомат на остановке.',
    'Bilet şoförden veya duraktaki otomattan alınabilir.',
  ),
  contactless: L(
    'Təmassız bank kartı ilə ödəmək olar.',
    'You can pay with a contactless bank card.',
    'Можно оплатить бесконтактной банковской картой.',
    'Temassız banka kartıyla ödeme yapılabilir.',
  ),
  online: L(
    'Bileti əvvəlcədən onlayn və ya tətbiqdə almaq olar.',
    'Tickets can be bought in advance online or in the app.',
    'Билет можно купить заранее онлайн или в приложении.',
    'Bilet önceden internetten veya uygulamadan alınabilir.',
  ),
  office: L(
    'Bileti gəliş zalındakı satış məntəqəsindən almaq olar.',
    'Tickets are sold at the desk in the arrivals hall.',
    'Билет продаётся на стойке в зале прилёта.',
    'Bilet geliş salonundaki satış noktasından alınabilir.',
  ),
};
const CLOSE = L(
  'Qiymət və vaxt təxminidir, dəyişə bilər.',
  'Price and time are approximate and can change.',
  'Цена и время примерные и могут меняться.',
  'Fiyat ve süre yaklaşıktır, değişebilir.',
);
const CLOSE_TIME = L(
  'Vaxt təxminidir.',
  'The time is approximate.',
  'Время примерное.',
  'Süre yaklaşıktır.',
);
const TAXI_RANK = L(
  'Rəsmi taksi dayanacağı gəliş zalının çıxışındadır; yalnız dayanacaqdakı lisenziyalı taksilərə minin.',
  'Official taxis wait at the rank outside arrivals; take only licensed taxis from the rank.',
  'Официальные такси ждут на стоянке у выхода из зала прилёта; садитесь только в лицензированные такси со стоянки.',
  'Resmi taksiler geliş salonunun çıkışındaki durakta bekler; yalnızca duraktaki lisanslı taksilere binin.',
);
const TAXI_METER = (to: string) =>
  L(
    `Qiymət sayğacla hesablanır; ${to} istiqamətinə`,
    `The fare is metered; to ${to}`,
    `Оплата по счётчику; до ${to}`,
    `Ücret taksimetreyle hesaplanır; ${to} yönüne`,
  );
const TAXI_FIXED = (to: string) =>
  L(
    `${to} üçün sabit tarif var; yol`,
    `There is a fixed fare to ${to}; the trip`,
    `До ${to} действует фиксированный тариф; в пути`,
    `${to} için sabit tarife vardır; yolculuk`,
  );
const TAXI_TRIP = (min: number | null, fixed: boolean) =>
  min === null
    ? L('.', '.', '.', '.')
    : fixed
      ? L(
          ` təxminən ${min} dəqiqə çəkir.`,
          ` takes about ${min} minutes.`,
          ` около ${min} минут.`,
          ` yaklaşık ${min} dakika sürer.`,
        )
      : L(
          ` yol təxminən ${min} dəqiqə çəkir.`,
          ` the trip takes about ${min} minutes.`,
          ` в пути около ${min} минут.`,
          ` yolculuk yaklaşık ${min} dakika sürer.`,
        );

const MODE_KIND: Record<Mode, AirportTransportDraft['kind']> = {
  rail: 'rail',
  metro: 'metro',
  tram: 'other',
  bus: 'bus',
  shuttle: 'shuttle',
  taxi: 'taxi',
  ferry: 'other',
};

const TAXI = L('Taksi', 'Taxi', 'Такси', 'Taksi');

interface RowSpec {
  mode: Mode;
  /** Shown title (proper names stay as they are). Taxi rows default to "Taksi". */
  title?: Txt;
  /** Where it goes ("Paddington", "the city centre"…). */
  to: Txt;
  min: number | null;
  every?: number;
  /** Major units, e.g. [4.5, 5, 'EUR']. */
  price?: [min: number, max: number, currency: string];
  basis?: PriceBasis;
  ticket?: Ticket[];
  /** Taxi only: a fixed fare to `to`. */
  fixed?: boolean;
  extra?: L;
  official?: string | null;
  source: string;
  /** Short label for the admin note (defaults to the English title). */
  tag?: string;
}

const CENTRE = L('şəhər mərkəzi', 'the city centre', 'центра города', 'şehir merkezi');

function row(s: RowSpec): AirportTransportDraft {
  const text = map((l) => {
    const to = pick(s.to, l);
    const parts: string[] = [];
    if (s.mode === 'taxi') {
      parts.push(TAXI_RANK[l]);
      parts.push((s.fixed ? TAXI_FIXED(to) : TAXI_METER(to))[l] + TAXI_TRIP(s.min, !!s.fixed)[l]);
    } else {
      parts.push(OPEN[s.mode](to)[l] + (s.min === null ? '.' : TRIP(s.min)[l]));
      if (s.every) parts.push(EVERY(s.every)[l]);
    }
    if (s.extra) parts.push(s.extra[l]);
    for (const t of s.ticket ?? []) parts.push(TICKET[t][l]);
    parts.push((s.price ? CLOSE : CLOSE_TIME)[l]);
    return parts.join(' ');
  });
  const title = s.title ?? (s.mode === 'taxi' ? TAXI : s.to);
  const minor = (v: number) => Math.round(v * 100);
  return {
    kind: MODE_KIND[s.mode],
    title: map((l) => pick(title, l)),
    text,
    priceMin: s.price ? minor(s.price[0]) : null,
    priceMax: s.price ? minor(s.price[1]) : null,
    currency: s.price ? s.price[2] : null,
    durationMin: s.min,
    officialUrl: s.official ?? null,
    sourceUrl: s.source,
    priceBasis: s.price ? (s.basis ?? 'estimate') : null,
  };
}

const ruTerminals = (n: number) =>
  n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'терминала' : 'терминалов';

/** Terminal text: one terminal (`null` names) or a list, plus optional details. */
function terms(names: string[] | null, extra?: L): L {
  return map((l) => {
    const parts: string[] = [];
    if (!names || names.length < 2) {
      parts.push(
        L(
          'Hava limanının bir sərnişin terminalı var.',
          'The airport has one passenger terminal.',
          'В аэропорту один пассажирский терминал.',
          'Havalimanının tek yolcu terminali vardır.',
        )[l],
      );
    } else {
      const n = names.length;
      const list = names.join(', ');
      parts.push(
        L(
          `Hava limanının ${n} terminalı var: ${list}.`,
          `The airport has ${n} terminals: ${list}.`,
          `В аэропорту ${n} ${ruTerminals(n)}: ${list}.`,
          `Havalimanının ${n} terminali vardır: ${list}.`,
        )[l],
      );
    }
    if (extra) parts.push(extra[l]);
    if (names && names.length > 1)
      parts.push(
        L(
          'Terminal aviaşirkətə görə dəyişir: biletinizi yoxlayın.',
          'The terminal depends on the airline: check your ticket.',
          'Терминал зависит от авиакомпании: проверяйте билет.',
          'Terminal havayoluna göre değişir: biletinizi kontrol edin.',
        )[l],
      );
    return parts.join(' ');
  });
}

const money = (t: AirportTransportDraft) => {
  if (t.priceMin === null || t.priceMax === null) return '';
  const f = (v: number) => String(v / 100);
  return t.priceMin === t.priceMax
    ? `${t.currency} ${f(t.priceMin)}`
    : `${t.currency} ${f(t.priceMin)}–${f(t.priceMax)}`;
};

interface AirportSpec {
  official: string;
  source: string;
  terminals: L | null;
  cityNote?: L | null;
  /** Hosts read, what was blocked, which facts are printed (kept short: the note is ≤ 500). */
  note: string;
  rows: RowSpec[];
  tags?: string[];
}

/** Builds a draft; the admin note lists official and estimated prices from the rows. */
function ap(code: string, s: AirportSpec): AirportGuideDraft {
  const transport = s.rows.map(row);
  const label = (i: number) => s.rows[i]?.tag ?? transport[i]?.title.en ?? '';
  const priced = (b: PriceBasis) =>
    transport
      .map((t, i) => (t.priceBasis === b ? `${label(i)} ${money(t)}` : ''))
      .filter(Boolean)
      .join('; ');
  const official = priced('official');
  const estimate = priced('estimate');
  const adminNote = [
    `${EUROPE_LIST_NOTE}. Agent draft 27 Dec 2026 (${s.note})`,
    official && `Official: ${official}`,
    estimate && `Estimate (not from official page): ${estimate}`,
  ]
    .filter(Boolean)
    .join('. ');
  return {
    code,
    officialUrl: s.official,
    sourceUrl: s.source,
    terminals: s.terminals,
    cityNote: s.cityNote ?? null,
    adminNote: `${adminNote}.`,
    transport,
  };
}

// =====================================================================================
// Spain (www.aena.es — "How to get there" pages per airport, official fares where printed)
// =====================================================================================

const AENA = 'https://www.aena.es/en';
const MAD = `${AENA}/adolfo-suarez-madrid-barajas`;
const AGP = `${AENA}/malaga-costa-del-sol`;
const PMI = `${AENA}/palma-de-mallorca`;
const ALC = `${AENA}/alicante-elche-miguel-hernandez`;
const VLC = `${AENA}/valencia`;
const IBZ = `${AENA}/ibiza`;
const SVQ = `${AENA}/sevilla`;
const BIO = `${AENA}/bilbao`;
const LPA = `${AENA}/gran-canaria`;
const TFS = `${AENA}/tenerife-sur`;
const ACE = `${AENA}/cesar-manrique-lanzarote`;

const AENA_TAXI_NOTE = L(
  'Hava limanının saytı terminaldakı rəsmi dayanacaqdan başqa yerdə taksi təklif edənlərdən uzaq durmağı tövsiyə edir.',
  'The airport advises avoiding drivers who offer rides anywhere other than the official rank.',
  'Аэропорт советует не садиться к водителям, которые предлагают поездку не на официальной стоянке.',
  'Havalimanı, resmi durak dışında yolculuk teklif eden sürücülerden uzak durmayı önerir.',
);

const spain: AirportGuideDraft[] = [
  ap('MAD', {
    official: `${MAD}.html`,
    source: `${MAD}/getting-there/underground.html`,
    terminals: terms(
      ['T1', 'T2', 'T3', 'T4', 'T4S'],
      L(
        'T1, T2 və T3 bir-birinə yaxındır; T4 və onun peyki T4S ayrıca binadır. Terminallar arasında pulsuz avtobus işləyir.',
        'T1, T2 and T3 are next to each other; T4 and its satellite T4S are a separate building. A free bus links the terminals.',
        'T1, T2 и T3 расположены рядом; T4 и его сателлит T4S — отдельное здание. Между терминалами ходит бесплатный автобус.',
        'T1, T2 ve T3 yan yanadır; T4 ve uydusu T4S ayrı bir binadır. Terminaller arasında ücretsiz otobüs çalışır.',
      ),
    ),
    note: 'aena.es getting-there pages: metro, trains, bus, taxi; fares printed by Aena. Times not printed except 24 h for line 203',
    rows: [
      {
        mode: 'shuttle',
        title: 'Airport Express 203 → Atocha',
        to: 'Atocha',
        min: 40,
        price: [5, 5, 'EUR'],
        basis: 'official',
        extra: L(
          '24 saat işləyir; T1, T2 və T4-dən dayanır. Ödəniş avtobusda; sürücü ən çox 20 €-luq əskinas qəbul edir.',
          'It runs 24 hours and stops at T1, T2 and T4. Pay on board; the driver gives change for notes up to €20.',
          'Работает круглосуточно, останавливается у T1, T2 и T4. Оплата в автобусе; водитель даёт сдачу с купюр до 20 €.',
          '24 saat çalışır; T1, T2 ve T4’te durur. Ödeme otobüste; şoför en fazla 20 € banknota para üstü verir.',
        ),
        source: `${MAD}/getting-there/bus.html`,
      },
      {
        mode: 'metro',
        title: L(
          'Metro, 8-ci xətt → Nuevos Ministerios',
          'Metro line 8 → Nuevos Ministerios',
          'Метро, линия 8 → Nuevos Ministerios',
          'Metro 8 hattı → Nuevos Ministerios',
        ),
        to: 'Nuevos Ministerios',
        min: 25,
        price: [4.5, 5, 'EUR'],
        basis: 'official',
        extra: L(
          'Stansiyalar T1-T2-T3 (Terminal 2) və T4-dədir; metro 06:05–02:00 işləyir. A zonası bileti 1,50–2 €, hava limanı stansiyasına giriş-çıxış üçün 3 € əlavə ödəniş var. Bilet təmassız Multi kartına yazılır (kart ayrıca 2,50 €).',
          'Stations are at T1-T2-T3 (in Terminal 2) and T4; the metro runs 06:05–02:00. A zone A ticket is €1.50–2 plus a €3 airport supplement. Tickets are loaded on the contactless Multi card (the card itself costs €2.50).',
          'Станции есть у T1-T2-T3 (в Терминале 2) и у T4; метро работает 06:05–02:00. Билет зоны A 1,50–2 € плюс доплата аэропорта 3 €. Билеты записываются на бесконтактную карту Multi (сама карта 2,50 €).',
          'İstasyonlar T1-T2-T3 (Terminal 2’de) ve T4’tedir; metro 06:05–02:00 arası çalışır. A bölgesi bileti 1,50–2 € ve 3 € havalimanı ek ücreti. Biletler temassız Multi karta yüklenir (kartın kendisi 2,50 €).',
        ),
        ticket: ['machine'],
        source: `${MAD}/getting-there/underground.html`,
        tag: 'Metro L8 (incl. €3 supplement)',
      },
      {
        mode: 'rail',
        title: L(
          'Cercanías C1 qatarı (T4)',
          'Cercanías train C1 (T4)',
          'Электричка Cercanías C1 (T4)',
          'Cercanías C1 treni (T4)',
        ),
        to: 'Chamartín, Atocha, Príncipe Pío',
        min: 25,
        price: [1.7, 2.6, 'EUR'],
        basis: 'official',
        extra: L(
          'Stansiya yalnız Terminal T4-dədir (-1 mərtəbə). Hava limanından gələn AVE sürət qatarı biletləri olan sərnişinlər üçün pulsuzdur.',
          'The station is only at Terminal T4 (floor -1). It is free for passengers holding an AVE high-speed train ticket linked to their flight.',
          'Станция есть только у Терминала T4 (этаж -1). Бесплатно для пассажиров с билетом на скоростной поезд AVE, связанным с рейсом.',
          'İstasyon yalnızca Terminal T4’tedir (-1. kat). Uçuşa bağlı AVE hızlı tren bileti olanlar için ücretsizdir.',
        ),
        ticket: ['machine'],
        source: `${MAD}/getting-there/trains.html`,
      },
      {
        mode: 'taxi',
        to: L(
          'M-30 halqasının içi',
          'anywhere inside the M-30 ring road',
          'любой точки внутри кольца M-30',
          'M-30 çevre yolunun içi',
        ),
        min: 30,
        fixed: true,
        price: [33, 33, 'EUR'],
        basis: 'official',
        extra: L(
          'Rəsmi taksilər ağ rəngdədir, qapısında qırmızı zolaq və Madrid gerbi var. Sabit tarifə əlavə ödəniş qoşulmur.',
          'Official taxis are white with a red stripe and the Madrid coat of arms on the doors. No supplements are added to the fixed fare.',
          'Официальные такси белые, с красной полосой и гербом Мадрида на дверях. К фиксированному тарифу доплаты не добавляются.',
          'Resmi taksiler beyazdır, kapılarında kırmızı şerit ve Madrid arması vardır. Sabit tarifeye ek ücret eklenmez.',
        ),
        source: `${MAD}/getting-there/taxi.html`,
        tag: 'Taxi fixed fare',
      },
    ],
  }),

  ap('AGP', {
    official: `${AGP}.html`,
    source: `${AGP}/getting-there/trains.html`,
    terminals: terms(
      ['T1', 'T2', 'T3'],
      L(
        'Terminallar bir-birinə bağlıdır, piyada keçmək olar.',
        'The terminals are connected and can be reached on foot.',
        'Терминалы соединены между собой, между ними можно пройти пешком.',
        'Terminaller birbirine bağlıdır, yürüyerek geçilebilir.',
      ),
    ),
    note: 'aena.es trains, bus, taxi pages; train times and bus fare printed. Taxi tariffs printed (fare 4 min €17.37), trip price estimated',
    rows: [
      {
        mode: 'rail',
        title: L(
          'Cercanías C1 qatarı',
          'Cercanías train C1',
          'Электричка Cercanías C1',
          'Cercanías C1 treni',
        ),
        to: 'Málaga Centro Alameda',
        min: 12,
        price: [1.8, 2.7, 'EUR'],
        extra: L(
          'María Zambrano (AVE qatarları) stansiyasına 8 dəqiqə, Fuengirolaya 34 dəqiqə.',
          'María Zambrano station (AVE trains) is 8 minutes away, Fuengirola 34 minutes.',
          'До вокзала María Zambrano (поезда AVE) 8 минут, до Фуэнхиролы 34 минуты.',
          'María Zambrano istasyonuna (AVE trenleri) 8 dakika, Fuengirola’ya 34 dakika.',
        ),
        ticket: ['machine'],
        source: `${AGP}/getting-there/trains.html`,
      },
      {
        mode: 'shuttle',
        title: 'Express Line A → Málaga centro',
        to: 'Málaga centro',
        min: 20,
        price: [4, 4, 'EUR'],
        basis: 'official',
        extra: L(
          'Dayanacaq 0-cı mərtəbədə, gəliş zalının qarşısındadır. Baqaj pulsuzdur; bileti avtobusda nağd və ya kartla alın.',
          'The stop is on floor 0, outside arrivals. Luggage is free; pay on board in cash or by card.',
          'Остановка на этаже 0, у зала прилёта. Багаж бесплатно; оплата в автобусе наличными или картой.',
          'Durak 0. katta, geliş salonunun önündedir. Bagaj ücretsizdir; ödeme otobüste nakit veya kartla.',
        ),
        source: `${AGP}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: CENTRE,
        min: 15,
        price: [20, 30, 'EUR'],
        extra: AENA_TAXI_NOTE,
        source: `${AGP}/getting-there/taxi.html`,
      },
    ],
  }),

  ap('PMI', {
    official: `${PMI}.html`,
    source: `${PMI}/getting-there/bus.html`,
    terminals: terms(null),
    note: 'aena.es bus and taxi pages; EMT A1 and taxi fares only linked, not printed',
    rows: [
      {
        mode: 'shuttle',
        title: 'EMT A1 → Palma',
        to: L('Palma mərkəzi', 'Palma centre', 'центра Пальмы', 'Palma merkezi'),
        min: 30,
        price: [5, 5, 'EUR'],
        extra: L(
          'Dayanacaqlar gəliş (0) və gediş (2) mərtəbələrindədir. Avtobus A2 S’Arenal çimərlik zonasına gedir.',
          'Stops are on the arrivals (0) and departures (2) floors. Bus A2 goes to the S’Arenal beach area.',
          'Остановки на этажах прилёта (0) и вылета (2). Автобус A2 идёт в пляжный район S’Arenal.',
          'Duraklar geliş (0) ve gidiş (2) katlarındadır. A2 otobüsü S’Arenal plaj bölgesine gider.',
        ),
        source: `${PMI}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: L('Palma mərkəzi', 'Palma centre', 'центра Пальмы', 'Palma merkezi'),
        min: 20,
        price: [25, 35, 'EUR'],
        extra: AENA_TAXI_NOTE,
        source: `${PMI}/getting-there/taxi.html`,
      },
    ],
  }),

  ap('ALC', {
    official: `${ALC}.html`,
    source: `${ALC}/how-to-get-there/bus.html`,
    terminals: terms(null),
    note: 'aena.es bus and taxi pages; airport taxi supplement €4.25 printed; C6 fare only linked',
    rows: [
      {
        mode: 'shuttle',
        title: 'C6 Alicante Aerobus',
        to: L('Alikante mərkəzi', 'Alicante centre', 'центра Аликанте', 'Alicante merkezi'),
        min: 30,
        price: [3.85, 5, 'EUR'],
        extra: L(
          'Hər gün işləyir, dəmiryol vağzalında dayanır; Alfonso X El Sabio və Plaza de los Luceros dayanacaqlarında tramvaya keçmək olar.',
          'It runs every day and stops at the railway station; change to the tram at Alfonso X El Sabio and Plaza de los Luceros.',
          'Ходит ежедневно, останавливается у вокзала; на остановках Alfonso X El Sabio и Plaza de los Luceros можно пересесть на трамвай.',
          'Her gün çalışır, tren garında durur; Alfonso X El Sabio ve Plaza de los Luceros duraklarında tramvaya aktarma yapılabilir.',
        ),
        source: `${ALC}/how-to-get-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: L('Alikante mərkəzi', 'Alicante centre', 'центра Аликанте', 'Alicante merkezi'),
        min: 20,
        price: [25, 35, 'EUR'],
        extra: L(
          'Rəsmi taksilərin üzərində yaşıl zolaq və Elçe gerbi var. Hava limanından gedişlərə 4,25 € əlavə ödəniş daxildir.',
          'Official taxis have a green stripe and the Elche coat of arms. Airport trips include a €4.25 supplement.',
          'У официальных такси зелёная полоса и герб Эльче. В поездки из аэропорта входит доплата 4,25 €.',
          'Resmi taksilerde yeşil şerit ve Elche arması vardır. Havalimanı yolculuklarına 4,25 € ek ücret dahildir.',
        ),
        source: `${ALC}/how-to-get-there/taxi.html`,
      },
    ],
  }),

  ap('VLC', {
    official: `${VLC}.html`,
    source: `${VLC}/como-llegar/underground.html`,
    terminals: terms(null),
    note: 'aena.es metro, bus, taxi pages; metro frequency and Metrobus 150 fare printed; metro fare only linked',
    rows: [
      {
        mode: 'metro',
        title: L(
          'Metrovalencia, 3-cü və 5-ci xətlər',
          'Metrovalencia lines 3 and 5',
          'Metrovalencia, линии 3 и 5',
          'Metrovalencia 3 ve 5 hatları',
        ),
        to: L('Valensiya mərkəzi', 'Valencia centre', 'центра Валенсии', 'Valencia merkezi'),
        min: 25,
        every: 15,
        price: [2.5, 5, 'EUR'],
        extra: L(
          'Stansiya regional uçuşlar terminalının birinci mərtəbəsindədir. Həftəsonu qatarlar təxminən 20 dəqiqədən bir gedir.',
          'The station is on the ground floor of the regional flights terminal. At weekends trains run about every 20 minutes.',
          'Станция на первом этаже терминала региональных рейсов. В выходные поезда ходят примерно раз в 20 минут.',
          'İstasyon bölgesel uçuşlar terminalinin zemin katındadır. Hafta sonu trenler yaklaşık 20 dakikada bir gelir.',
        ),
        ticket: ['machine'],
        source: `${VLC}/como-llegar/underground.html`,
      },
      {
        mode: 'bus',
        title: 'Metrobus 150',
        to: L('Valensiya mərkəzi', 'Valencia centre', 'центра Валенсии', 'Valencia merkezi'),
        min: 45,
        price: [4.8, 4.8, 'EUR'],
        basis: 'official',
        extra: L(
          'Mislata, Quart de Poblet və Manisesdə dayanır. Bazar günləri və bayramlarda hava limanına reys yoxdur.',
          'It stops in Mislata, Quart de Poblet and Manises. No service to the airport on Sundays and holidays.',
          'Останавливается в Мислате, Кварт-де-Поблет и Манисесе. По воскресеньям и праздникам в аэропорт не ходит.',
          'Mislata, Quart de Poblet ve Manises’te durur. Pazar ve tatil günleri havalimanına sefer yoktur.',
        ),
        source: `${VLC}/arriving/bus.html`,
      },
      {
        mode: 'taxi',
        to: L('Valensiya mərkəzi', 'Valencia centre', 'центра Валенсии', 'Valencia merkezi'),
        min: 20,
        price: [20, 30, 'EUR'],
        source: `${VLC}/como-llegar/taxi.html`,
      },
    ],
  }),

  ap('IBZ', {
    official: `${IBZ}.html`,
    source: `${IBZ}/getting-there/bus.html`,
    terminals: terms(null),
    note: 'aena.es bus and taxi pages; taxi tariffs printed (€1.21/km, €4 start, €2 airport supplement), trip price estimated; bus fares only linked (Alsa)',
    rows: [
      {
        mode: 'shuttle',
        title: 'AERO3 → Ibiza',
        to: L('İbisa şəhəri', 'Ibiza town', 'города Ибица', 'İbiza şehri'),
        min: 20,
        price: [3.5, 5, 'EUR'],
        extra: L(
          'AERO1 San Antonio-ya, AERO4 Santa Eulària-ya, AERO5 Playa d’en Bossa-ya gedir; bəziləri yalnız mövsümdə işləyir.',
          'AERO1 goes to San Antonio, AERO4 to Santa Eulària and AERO5 to Playa d’en Bossa; some run only in season.',
          'AERO1 идёт в Сан-Антонио, AERO4 в Санта-Эулалию, AERO5 в Playa d’en Bossa; некоторые ходят только в сезон.',
          'AERO1 San Antonio’ya, AERO4 Santa Eulària’ya, AERO5 Playa d’en Bossa’ya gider; bazıları yalnızca sezonda çalışır.',
        ),
        source: `${IBZ}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: L('İbisa şəhəri', 'Ibiza town', 'города Ибица', 'İbiza şehri'),
        min: 15,
        price: [20, 30, 'EUR'],
        extra: L(
          'Çamadan pulsuz daşınır. Yayda taksi sayı artırılır.',
          'Suitcases are carried free. More taxis work in summer.',
          'Чемоданы перевозятся бесплатно. Летом такси больше.',
          'Valizler ücretsiz taşınır. Yazın taksi sayısı artar.',
        ),
        source: `${IBZ}/getting-there/taxi.html`,
      },
    ],
  }),

  ap('SVQ', {
    official: `${SVQ}.html`,
    source: `${SVQ}/getting-there/bus.html`,
    terminals: terms(null),
    note: 'aena.es bus and taxi pages; EA bus €6 single / €8 return and taxi flat airport fare €26 (fare 4) / €29 (fare 5) printed',
    rows: [
      {
        mode: 'shuttle',
        title: 'Tussam EA (Especial Aeropuerto)',
        to: L('Sevilya mərkəzi', 'Seville centre', 'центра Севильи', 'Sevilla merkezi'),
        min: 35,
        price: [6, 6, 'EUR'],
        basis: 'official',
        extra: L(
          'Şəhərə 04:30–00:05 arası gedir. Gediş-dönüş bileti (yalnız eyni gün) 8 €; avtobusda bank kartı ilə ödəmək olar.',
          'Buses to the city run 04:30–00:05. A return ticket (same day only) is €8; you can pay by bank card on board.',
          'В город автобусы ходят 04:30–00:05. Билет туда-обратно (только в тот же день) 8 €; в автобусе можно платить банковской картой.',
          'Şehre 04:30–00:05 arası sefer vardır. Gidiş-dönüş bileti (yalnızca aynı gün) 8 €; otobüste banka kartıyla ödenebilir.',
        ),
        source: `${SVQ}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: L('Sevilya şəhəri', 'the city of Seville', 'Севильи', 'Sevilla şehri'),
        min: 20,
        fixed: true,
        price: [26, 29, 'EUR'],
        basis: 'official',
        extra: L(
          'İş günləri 07:00–21:00 26 €, gecə, həftəsonu və bayramlarda 29 €; çamadan və gecə üçün əlavə ödəniş yoxdur.',
          'Working days 07:00–21:00 €26; nights, weekends and holidays €29; no extra for luggage or night time.',
          'По будням 07:00–21:00 — 26 €, ночью, в выходные и праздники — 29 €; доплат за багаж и ночное время нет.',
          'Hafta içi 07:00–21:00 26 €, gece, hafta sonu ve tatillerde 29 €; bagaj ve gece için ek ücret yoktur.',
        ),
        source: `${SVQ}/getting-there/taxi.html`,
        tag: 'Taxi flat fare',
      },
    ],
  }),

  ap('BIO', {
    official: `${BIO}.html`,
    source: `${BIO}/getting-there/bus.html`,
    terminals: terms(null),
    note: 'aena.es bus and taxi pages; Bizkaibus A3247 timetable (every 15 min) and approximate taxi fares (Bilbao €27 / €30 holidays) printed; bus fare only linked',
    rows: [
      {
        mode: 'shuttle',
        title: 'Bizkaibus A3247 → Bilbao',
        to: L(
          'Bilbao (Termibus, Gran Vía)',
          'Bilbao (Termibus, Gran Vía)',
          'Бильбао (Termibus, Gran Vía)',
          'Bilbao (Termibus, Gran Vía)',
        ),
        min: 20,
        every: 15,
        price: [3, 3.5, 'EUR'],
        extra: L(
          'Hava limanından 06:10–23:40 arası gedir. Gəliş mərtəbəsində Bizkaibus kassası var; Barik kartı orada doldurmaq olar.',
          'Buses leave the airport 06:10–23:40. There is a Bizkaibus desk on the arrivals floor where you can top up a Barik card.',
          'Из аэропорта автобусы ходят 06:10–23:40. На этаже прилёта есть касса Bizkaibus, где можно пополнить карту Barik.',
          'Havalimanından 06:10–23:40 arası sefer vardır. Geliş katında Bizkaibus gişesi var; Barik kart orada doldurulabilir.',
        ),
        source: `${BIO}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: 'Bilbao',
        min: 20,
        price: [27, 30, 'EUR'],
        basis: 'official',
        extra: L(
          'Hava limanı saytında Bilbaoya təxmini qiymət: iş günü 27 €, bayram günü 30 €.',
          'The airport lists an approximate fare to Bilbao: €27 on working days, €30 on holidays.',
          'Аэропорт указывает примерную цену до Бильбао: 27 € в будни, 30 € в праздники.',
          'Havalimanı Bilbao için yaklaşık ücret verir: iş günü 27 €, tatil günü 30 €.',
        ),
        source: `${BIO}/getting-there/taxi.html`,
      },
    ],
  }),

  ap('LPA', {
    official: `${LPA}.html`,
    source: `${LPA}/getting-there/bus.html`,
    terminals: terms(null),
    note: 'aena.es bus and taxi pages; Global line 1 fare €2.30 to San Telmo and taxi tariffs (€3.85 start, €1.35/km, €2.10 airport) printed; trip price estimated',
    rows: [
      {
        mode: 'bus',
        title: 'Global 1 → Las Palmas (San Telmo)',
        to: 'Las Palmas de Gran Canaria (San Telmo)',
        min: 30,
        every: 20,
        price: [2.3, 2.3, 'EUR'],
        basis: 'official',
        extra: L(
          'Dayanacaq 1-ci mərtəbədə, gediş zonasındadır. Eyni xətt cənubda Puerto de Mogán-a da gedir (6,80 €).',
          'The stop is on floor 1, by departures. The same line also goes south to Puerto de Mogán (€6.80).',
          'Остановка на этаже 1, у зоны вылета. Эта же линия идёт на юг до Пуэрто-де-Моган (6,80 €).',
          'Durak 1. katta, gidiş bölümündedir. Aynı hat güneyde Puerto de Mogán’a da gider (6,80 €).',
        ),
        source: `${LPA}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: 'Las Palmas',
        min: 25,
        price: [30, 40, 'EUR'],
        extra: AENA_TAXI_NOTE,
        source: `${LPA}/getting-there/taxi.html`,
      },
    ],
  }),

  ap('TFS', {
    official: `${TFS}.html`,
    source: `${TFS}/getting-there/bus.html`,
    terminals: terms(null),
    cityNote: L(
      'Tenerifenin iki hava limanı var: cənubda Tenerife Sur (TFS) və şimalda, Santa Kruza yaxın Tenerife Norte (TFN). Aralarında 343 nömrəli avtobus təxminən 50 dəqiqəyə gedir.',
      'Tenerife has two airports: Tenerife Sur (TFS) in the south and Tenerife Norte (TFN) in the north, near Santa Cruz. Bus 343 links them in about 50 minutes.',
      'На Тенерифе два аэропорта: Тенерифе-Сур (TFS) на юге и Тенерифе-Норте (TFN) на севере, рядом с Санта-Крусом. Автобус 343 связывает их примерно за 50 минут.',
      'Tenerife’nin iki havalimanı vardır: güneyde Tenerife Sur (TFS) ve kuzeyde, Santa Cruz’a yakın Tenerife Norte (TFN). 343 numaralı otobüs ikisini yaklaşık 50 dakikada bağlar.',
    ),
    note: 'aena.es bus and taxi pages; TITSA lines listed (10, 40, 343, 711), fares and taxi prices only linked',
    rows: [
      {
        mode: 'bus',
        title: 'TITSA 10 → Santa Cruz',
        to: 'Santa Cruz de Tenerife',
        min: 60,
        price: [6, 10, 'EUR'],
        extra: L(
          'Dayanacaq 0-cı mərtəbədə, gəliş zalının qarşısındadır. TITSA-nın Ten+ kartı ilə gediş ucuzlaşır.',
          'The stop is on floor 0, outside arrivals. Fares are lower with TITSA’s Ten+ card.',
          'Остановка на этаже 0, у зала прилёта. С картой TITSA Ten+ проезд дешевле.',
          'Durak 0. katta, geliş salonunun önündedir. TITSA’nın Ten+ kartıyla yolculuk daha ucuzdur.',
        ),
        source: `${TFS}/getting-there/bus.html`,
      },
      {
        mode: 'bus',
        title: 'TITSA 40 → Los Cristianos, Costa Adeje',
        to: 'Los Cristianos, Costa Adeje',
        min: 25,
        price: [2, 4, 'EUR'],
        source: `${TFS}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: 'Los Cristianos',
        min: 20,
        price: [25, 35, 'EUR'],
        extra: AENA_TAXI_NOTE,
        source: `${TFS}/getting-there/taxi.html`,
      },
    ],
  }),

  ap('ACE', {
    official: `${ACE}.html`,
    source: `${ACE}/getting-there/bus.html`,
    terminals: terms(
      ['T1', 'T2'],
      L(
        'Beynəlxalq uçuşlar adətən T1-dən, adalararası uçuşlar T2-dən olur.',
        'International flights usually use T1, inter-island flights T2.',
        'Международные рейсы обычно из T1, межостровные — из T2.',
        'Uluslararası uçuşlar genellikle T1’den, adalar arası uçuşlar T2’den yapılır.',
      ),
    ),
    note: 'aena.es bus and taxi pages; line 22 (10 min, weekdays) / 23 (weekends) times and taxi tariffs (€3.85 start, €1.35/km, €2.10 airport) printed; fares estimated',
    rows: [
      {
        mode: 'bus',
        title: L(
          'Avtobus 22 / 23 → Arrecife',
          'Bus 22 / 23 → Arrecife',
          'Автобус 22 / 23 → Arrecife',
          'Otobüs 22 / 23 → Arrecife',
        ),
        to: 'Arrecife',
        min: 10,
        price: [1.5, 2, 'EUR'],
        extra: L(
          '22 nömrəli xətt iş günləri 40–50 dəqiqədən bir, 23 nömrəli xətt həftəsonu saatda bir işləyir.',
          'Line 22 runs on working days every 40–50 minutes; line 23 runs at weekends about once an hour.',
          'Линия 22 ходит по будням раз в 40–50 минут, линия 23 — по выходным примерно раз в час.',
          '22 numaralı hat iş günleri 40–50 dakikada bir, 23 numaralı hat hafta sonu saatte bir çalışır.',
        ),
        source: `${ACE}/getting-there/bus.html`,
      },
      {
        mode: 'taxi',
        to: 'Arrecife',
        min: 10,
        price: [12, 20, 'EUR'],
        extra: AENA_TAXI_NOTE,
        source: `${ACE}/getting-there/taxi.html`,
      },
    ],
  }),
];

// =====================================================================================
// United Kingdom and Ireland
// =====================================================================================

const LONDON_NOTE = (here: string) =>
  L(
    `Londonun bir neçə hava limanı var: Hitrou (LHR), Qətvik (LGW), Stansted (STN), Lüton (LTN), London City (LCY) və Sautend (SEN). ${here} Biletinizdə hansı hava limanının yazıldığını yoxlayın.`,
    `London has several airports: Heathrow (LHR), Gatwick (LGW), Stansted (STN), Luton (LTN), London City (LCY) and Southend (SEN). ${here} Check which airport is on your ticket.`,
    `В Лондоне несколько аэропортов: Хитроу (LHR), Гатвик (LGW), Станстед (STN), Лутон (LTN), Лондон-Сити (LCY) и Саутенд (SEN). ${here} Проверяйте, какой аэропорт указан в билете.`,
    `Londra’nın birkaç havalimanı vardır: Heathrow (LHR), Gatwick (LGW), Stansted (STN), Luton (LTN), London City (LCY) ve Southend (SEN). ${here} Biletinizde hangi havalimanı yazdığını kontrol edin.`,
  );
const londonNote = (az: string, en: string, ru: string, tr: string) => {
  const n = LONDON_NOTE('');
  const add = L(az, en, ru, tr);
  return map((l) => n[l].replace('  ', ` ${add[l]} `));
};

const LGW = 'https://www.gatwickairport.com/transport-options';
const STN = 'https://www.stanstedairport.com/getting-to-and-from';
const LTN = 'https://www.london-luton.co.uk/to-and-from-lla';
const MAN = 'https://www.manchesterairport.co.uk/getting-to-and-from';
const DUB = 'https://www.dublinairport.com/to-from-the-airport';

const ukIe: AirportGuideDraft[] = [
  ap('LGW', {
    official: 'https://www.gatwickairport.com/',
    source: `${LGW}/train.html`,
    terminals: terms(
      ['North Terminal', 'South Terminal'],
      L(
        'Dəmiryol stansiyası South Terminal-dadır; North Terminal-dan pulsuz şatl qatarı 2 dəqiqəyə gəlir.',
        'The railway station is at the South Terminal; the free shuttle from the North Terminal takes 2 minutes.',
        'Железнодорожная станция у South Terminal; бесплатный шаттл от North Terminal идёт 2 минуты.',
        'Tren istasyonu South Terminal’dedir; North Terminal’den ücretsiz servis treni 2 dakika sürer.',
      ),
    ),
    cityNote: londonNote(
      'Qətvik şəhərdən təxminən 45 km cənubdadır.',
      'Gatwick is about 45 km south of the city.',
      'Гатвик примерно в 45 км к югу от города.',
      'Gatwick şehrin yaklaşık 45 km güneyindedir.',
    ),
    note: 'gatwickairport.com train/coach/taxi pages, gatwickexpress.com; Gatwick Express 30 min twice an hour (airport) and family single £40 printed; adult fares not printed',
    rows: [
      {
        mode: 'rail',
        title: 'Gatwick Express → Victoria',
        to: 'London Victoria',
        min: 30,
        price: [20, 23, 'GBP'],
        extra: L(
          'Dayanacaqsız qatardır. Bileti onlayn əvvəlcədən alanda 10 % endirim var.',
          'It is a non-stop train. Booking online in advance saves 10%.',
          'Поезд без остановок. При покупке онлайн заранее скидка 10 %.',
          'Duraksız trendir. İnternetten önceden alınca %10 indirim vardır.',
        ),
        ticket: ['contactless', 'machine'],
        official: 'https://www.gatwickexpress.com/',
        source: `${LGW}/train.html`,
      },
      {
        mode: 'rail',
        title: 'Thameslink / Southern',
        to: 'London Bridge, Blackfriars, St Pancras, Victoria',
        min: 35,
        price: [12, 20, 'GBP'],
        extra: L(
          'Ucuz variant: adi şəhərətrafı qatarlar. Londona qədər təmassız kart və Oyster keçir.',
          'A cheaper option: regular commuter trains. Contactless and Oyster are valid to London.',
          'Вариант дешевле: обычные пригородные поезда. До Лондона действуют бесконтактная карта и Oyster.',
          'Daha ucuz seçenek: normal banliyö trenleri. Londra’ya kadar temassız kart ve Oyster geçerlidir.',
        ),
        ticket: ['machine'],
        source: `${LGW}/train.html`,
      },
      {
        mode: 'shuttle',
        title: 'National Express',
        to: 'London Victoria Coach Station',
        min: 90,
        price: [10, 20, 'GBP'],
        ticket: ['online'],
        source: `${LGW}/coach-bus.html`,
      },
      {
        mode: 'taxi',
        to: L('London mərkəzi', 'central London', 'центра Лондона', 'Londra merkezi'),
        min: 75,
        price: [100, 150, 'GBP'],
        extra: L(
          'Hava limanının rəsmi taksi tərəfdaşı Airport Cars Gatwick-dir; əvvəlcədən sifariş etmək olar.',
          'The airport’s official taxi partner is Airport Cars Gatwick; you can book in advance.',
          'Официальный партнёр аэропорта по такси — Airport Cars Gatwick; можно заказать заранее.',
          'Havalimanının resmi taksi ortağı Airport Cars Gatwick’tir; önceden rezervasyon yapılabilir.',
        ),
        source: `${LGW}/taxi.html`,
      },
    ],
  }),

  ap('STN', {
    official: 'https://www.stanstedairport.com/',
    source: `${STN}/stansted-to-london/`,
    terminals: terms(null),
    cityNote: londonNote(
      'Stansted şəhərdən təxminən 55 km şimal-şərqdədir.',
      'Stansted is about 55 km north-east of the city.',
      'Станстед примерно в 55 км к северо-востоку от города.',
      'Stansted şehrin yaklaşık 55 km kuzeydoğusundadır.',
    ),
    note: 'stanstedairport.com London, Stansted Express and taxi pages; Stansted Express every 15 min, from £9.90 (advance £9.45), 50 min to Liverpool Street and National Express from £5 printed; stanstedexpress.com bot check',
    rows: [
      {
        mode: 'rail',
        title: 'Stansted Express → Liverpool Street',
        to: 'London Liverpool Street',
        min: 50,
        every: 15,
        price: [9.9, 25, 'GBP'],
        basis: 'official',
        extra: L(
          'Tottenham Hale və Stratford stansiyalarında da dayanır. Bileti əvvəlcədən alanda daha ucuzdur.',
          'It also stops at Tottenham Hale and Stratford. Tickets are cheaper in advance.',
          'Останавливается также в Tottenham Hale и Stratford. Заранее билеты дешевле.',
          'Tottenham Hale ve Stratford’da da durur. Önceden alınan biletler daha ucuzdur.',
        ),
        ticket: ['online', 'machine'],
        source: `${STN}/by-stansted-express/`,
        tag: 'Stansted Express (from £9.90; upper bound estimated)',
      },
      {
        mode: 'shuttle',
        title: 'National Express',
        to: L('London mərkəzi', 'central London', 'центра Лондона', 'Londra merkezi'),
        min: 90,
        price: [5, 18, 'GBP'],
        basis: 'official',
        extra: L(
          'Avtobuslar 24 saat işləyir, Londonun mərkəzində 15 dayanacağı var. Əvvəlcədən alınan bilet 5 £-dan başlayır.',
          'Coaches run 24 hours and have 15 stops in central London. Advance tickets start at £5.',
          'Автобусы ходят круглосуточно, в центре Лондона 15 остановок. Заранее билеты от £5.',
          'Otobüsler 24 saat çalışır, Londra merkezinde 15 durağı vardır. Önceden alınan bilet £5’tan başlar.',
        ),
        ticket: ['online'],
        source: `${STN}/stansted-to-london/`,
        tag: 'National Express (from £5; upper bound estimated)',
      },
      {
        mode: 'taxi',
        to: L('London mərkəzi', 'central London', 'центра Лондона', 'Londra merkezi'),
        min: 75,
        price: [110, 160, 'GBP'],
        source: `${STN}/by-taxi/`,
      },
    ],
  }),

  ap('LTN', {
    official: 'https://www.london-luton.co.uk/',
    source: `${LTN}/trains/luton-dart`,
    terminals: terms(null),
    cityNote: londonNote(
      'Lüton şəhərdən təxminən 55 km şimaldadır.',
      'Luton is about 55 km north of the city.',
      'Лутон примерно в 55 км к северу от города.',
      'Luton şehrin yaklaşık 55 km kuzeyindedir.',
    ),
    note: 'london-luton.co.uk DART, coach and taxi pages; Luton DART £4.90, 4 min, every 5–15 min printed; train and coach fares not printed',
    rows: [
      {
        mode: 'rail',
        title: 'Luton DART + Thameslink',
        to: 'St Pancras, Farringdon, Blackfriars',
        min: 40,
        price: [4.9, 4.9, 'GBP'],
        basis: 'official',
        extra: L(
          'Əvvəl avtomatik DART qatarı ilə 4 dəqiqəyə Luton Airport Parkway stansiyasına gedin (5–15 dəqiqədən bir), sonra Londona Thameslink qatarına minin. Qiymət yalnız DART üçündür (birtərəfli 4,90 £); qatar bileti ayrıca alınır.',
          'Take the automatic DART to Luton Airport Parkway station in 4 minutes (every 5–15 minutes), then a Thameslink train to London. The price is for the DART only (£4.90 single); the train ticket is extra.',
          'Сначала автоматический DART за 4 минуты до станции Luton Airport Parkway (каждые 5–15 минут), затем поезд Thameslink до Лондона. Цена только за DART (£4.90 в одну сторону); билет на поезд отдельно.',
          'Önce otomatik DART ile 4 dakikada Luton Airport Parkway istasyonuna gidin (5–15 dakikada bir), sonra Londra’ya Thameslink trenine binin. Fiyat yalnızca DART içindir (tek yön £4.90); tren bileti ayrıca alınır.',
        ),
        ticket: ['machine'],
        source: `${LTN}/trains/luton-dart`,
        tag: 'Luton DART only',
      },
      {
        mode: 'shuttle',
        title: L('Londona avtobus', 'Coaches to London', 'Автобусы в Лондон', 'Londra otobüsleri'),
        to: 'London Victoria',
        min: 90,
        price: [6, 15, 'GBP'],
        ticket: ['online'],
        source: `${LTN}/bus-and-coach/to-from-london`,
      },
      {
        mode: 'taxi',
        to: L('London mərkəzi', 'central London', 'центра Лондона', 'Londra merkezi'),
        min: 75,
        price: [100, 150, 'GBP'],
        extra: L(
          'Taksi dayanacağı terminalın yanında, Bus Bay A-dan bir az irəlidədir.',
          'The taxi rank is next to the terminal, just past Bus Bay A.',
          'Стоянка такси у терминала, сразу за Bus Bay A.',
          'Taksi durağı terminalin yanında, Bus Bay A’nın hemen ilerisindedir.',
        ),
        source: `${LTN}/taxi`,
      },
    ],
  }),

  ap('MAN', {
    official: 'https://www.manchesterairport.co.uk/',
    source: `${MAN}/by-train/`,
    terminals: L(
      'Hava limanında bir neçə terminal var; terminalınızı biletinizdə yoxlayın. Dəmiryol və tramvay stansiyası (The Station) terminalların ortasındadır, piyada 5–15 dəqiqə.',
      'The airport has several terminals; check yours on your ticket. The rail and tram station (The Station) is in the middle of the terminals, a 5–15 minute walk.',
      'В аэропорту несколько терминалов; свой проверяйте в билете. Ж/д и трамвайная станция (The Station) находится между терминалами, 5–15 минут пешком.',
      'Havalimanında birkaç terminal vardır; kendi terminalinizi biletinizde kontrol edin. Tren ve tramvay istasyonu (The Station) terminallerin ortasındadır, yürüyerek 5–15 dakika.',
    ),
    note: 'manchesterairport.co.uk train, tram and taxi pages; train to Piccadilly ~20 min every 10 min and tram every 12 min printed; fares not printed (tfgm.com not read)',
    rows: [
      {
        mode: 'rail',
        title: 'Train → Manchester Piccadilly',
        to: 'Manchester Piccadilly',
        min: 20,
        every: 10,
        price: [5, 8, 'GBP'],
        extra: L(
          'Qatarları TransPennine Express və Northern işlədir; sonuncu qatar təxminən 01:34-də gedir.',
          'Trains are run by TransPennine Express and Northern; the last one leaves around 01:34.',
          'Поезда TransPennine Express и Northern; последний уходит около 01:34.',
          'Trenleri TransPennine Express ve Northern işletir; son tren yaklaşık 01:34’te kalkar.',
        ),
        ticket: ['machine'],
        source: `${MAN}/by-train/`,
      },
      {
        mode: 'tram',
        title: 'Metrolink',
        to: 'Manchester Victoria',
        min: 50,
        every: 12,
        price: [3, 5, 'GBP'],
        ticket: ['contactless', 'machine'],
        source: `${MAN}/by-tram/`,
      },
      {
        mode: 'taxi',
        to: L(
          'Mançester mərkəzi',
          'Manchester city centre',
          'центра Манчестера',
          'Manchester merkezi',
        ),
        min: 25,
        price: [30, 45, 'GBP'],
        extra: L(
          'Lisenziyalı “black cab” taksilərinin dayanacaqları hər terminalın qarşısındadır; sifariş lazım deyil.',
          'Licensed “black cab” ranks are outside each terminal; no booking needed.',
          'Стоянки лицензированных «black cab» у каждого терминала; заказ не нужен.',
          'Lisanslı “black cab” durakları her terminalin önündedir; rezervasyon gerekmez.',
        ),
        source: `${MAN}/by-taxi/`,
      },
    ],
  }),

  ap('EDI', {
    official: 'https://www.edinburghairport.com/',
    source: 'https://www.lothianbuses.com/our-services/airport-buses/',
    terminals: null,
    note: 'edinburghairport.com Cloudflare check (not bypassed); Airlink from lothianbuses.com: 24/7, up to every 10 min, £6.00 printed. Terminals not drafted; edinburghtrams.com not allowed (tram not drafted)',
    rows: [
      {
        mode: 'shuttle',
        title: 'Airlink 100',
        to: L(
          'Edinburq mərkəzi (George Street)',
          'Edinburgh city centre (George Street)',
          'центра Эдинбурга (George Street)',
          'Edinburgh merkezi (George Street)',
        ),
        min: 30,
        every: 10,
        price: [6, 6, 'GBP'],
        basis: 'official',
        extra: L(
          'Ekspress avtobus 24 saat işləyir; gecə 20 dəqiqədən bir gedir.',
          'The express bus runs 24/7; at night about every 20 minutes.',
          'Экспресс работает круглосуточно; ночью примерно раз в 20 минут.',
          'Ekspres otobüs 7/24 çalışır; gece yaklaşık 20 dakikada bir.',
        ),
        ticket: ['contactless'],
        official: 'https://www.lothianbuses.com/our-services/airport-buses/',
        source: 'https://www.lothianbuses.com/our-services/airport-buses/',
      },
    ],
  }),

  ap('BFS', {
    official: 'https://www.belfastairport.com/',
    source: 'https://www.translink.co.uk/using-translink/airport-services',
    terminals: null,
    note: 'belfastairport.com Cloudflare check (not bypassed); translink.co.uk airport services page (fares not printed for the Airport Express). Terminals not drafted',
    rows: [
      {
        mode: 'shuttle',
        title: 'Airport Express 300',
        to: L(
          'Belfast mərkəzi (Europa Buscentre)',
          'Belfast city centre (Europa Buscentre)',
          'центра Белфаста (Europa Buscentre)',
          'Belfast merkezi (Europa Buscentre)',
        ),
        min: 40,
        price: [8, 10, 'GBP'],
        extra: L(
          'Bilet avtomatı hava limanındakı avtobus dayanacağındadır.',
          'The ticket machine is at the airport bus stop.',
          'Билетный автомат на автобусной остановке аэропорта.',
          'Bilet otomatı havalimanı otobüs durağındadır.',
        ),
        source: 'https://www.translink.co.uk/using-translink/airport-services',
      },
    ],
  }),

  ap('DUB', {
    official: 'https://www.dublinairport.com/',
    source: `${DUB}/by-taxi`,
    terminals: terms(['Terminal 1', 'Terminal 2']),
    note: 'dublinairport.com bus and taxi pages; taxi €30–45 to the city and per-km rates printed; bus fares not printed',
    rows: [
      {
        mode: 'shuttle',
        title: L(
          'Ekspress avtobuslar (Dublin Express, Aircoach)',
          'Express coaches (Dublin Express, Aircoach)',
          'Экспресс-автобусы (Dublin Express, Aircoach)',
          'Ekspres otobüsler (Dublin Express, Aircoach)',
        ),
        to: L('Dublin mərkəzi', 'Dublin city centre', 'центра Дублина', 'Dublin merkezi'),
        min: 35,
        price: [8, 10, 'EUR'],
        ticket: ['online'],
        source: `${DUB}/by-bus`,
      },
      {
        mode: 'bus',
        title: 'Dublin Bus 16 / 41 (TFI)',
        to: L('Dublin mərkəzi', 'Dublin city centre', 'центра Дублина', 'Dublin merkezi'),
        min: 50,
        price: [2, 3, 'EUR'],
        ticket: ['contactless'],
        source: `${DUB}/by-bus`,
      },
      {
        mode: 'taxi',
        to: L('Dublin mərkəzi', 'Dublin city centre', 'центра Дублина', 'Dublin merkezi'),
        min: 30,
        price: [30, 45, 'EUR'],
        basis: 'official',
        extra: L(
          'Bazar ertəsi–şənbə 08:00–20:00 tarif 1,32 €/km, qalan vaxt 1,81–2,20 €/km.',
          'Monday–Saturday 08:00–20:00 the rate is €1.32/km; at other times €1.81–2.20/km.',
          'Пн–сб 08:00–20:00 тариф 1,32 €/км, в остальное время 1,81–2,20 €/км.',
          'Pazartesi–cumartesi 08:00–20:00 ücret 1,32 €/km, diğer saatlerde 1,81–2,20 €/km.',
        ),
        source: `${DUB}/by-taxi`,
      },
    ],
  }),
];

// =====================================================================================
// France, Benelux, Switzerland
// =====================================================================================

const PARIS_NOTE = L(
  'Parisin əsas hava limanları Şarl de Qoll (CDG) və Orlidir (ORY). Bove (BVA) şəhərdən təxminən 85 km uzaqdadır, ucuz aviaşirkətlər “Paris” adı ilə ora uçur. Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
  'Paris’s main airports are Charles de Gaulle (CDG) and Orly (ORY). Beauvais (BVA) is about 85 km from the city; low-cost airlines fly there under the name “Paris”. Check which airport is on your ticket.',
  'Основные аэропорты Парижа — Шарль-де-Голль (CDG) и Орли (ORY). Бове (BVA) примерно в 85 км от города, лоукостеры летают туда под названием «Париж». Проверяйте, какой аэропорт указан в билете.',
  'Paris’in ana havalimanları Charles de Gaulle (CDG) ve Orly’dir (ORY). Beauvais (BVA) şehre yaklaşık 85 km uzaklıktadır; düşük maliyetli havayolları oraya “Paris” adıyla uçar. Biletinizde hangi havalimanı yazdığını kontrol edin.',
);

const BVA = 'https://www.aeroportparisbeauvais.com/acces-et-parking';
const LYS = 'https://www.lyonaeroports.com';
const MRS = 'https://www.marseille.aeroport.fr/parkings-et-acces/acces';
const TLS = 'https://www.toulouse.aeroport.fr/transports-et-acces';
const BOD = 'https://www.bordeaux.aeroport.fr/acces-transports';
const EIN = 'https://www.eindhovenairport.nl/nl';
const GVA = 'https://www.gva.ch/fr/passagers/acces-et-transports';

const westEurope: AirportGuideDraft[] = [
  ap('BVA', {
    official: 'https://www.aeroportparisbeauvais.com/',
    source: `${BVA}/navette-aerobus-paris-aeroport`,
    terminals: terms(['T1', 'T2']),
    cityNote: PARIS_NOTE,
    note: 'aeroportparisbeauvais.com Aérobus and taxi pages; Aérobus A01 €17.90 online / €18 on site, from 1 h 15, taxi to Paris ~€185 day / €230 night printed',
    rows: [
      {
        mode: 'shuttle',
        title: 'Aérobus A01 → Paris Porte Maillot',
        to: 'Paris Porte Maillot',
        min: 75,
        price: [17.9, 18, 'EUR'],
        basis: 'official',
        extra: L(
          'Avtobus hər reysdən təxminən 20 dəqiqə sonra yola düşür və günün son reyslərini gözləyir. Onlayn bilet 17,90 €, yerində 18 €; hava limanında nağd və ya kartla ödəmək olar.',
          'A bus leaves about 20 minutes after each landing and waits for the last flights of the day. Online €17.90, on site €18; at the airport you can pay cash or card.',
          'Автобус уходит примерно через 20 минут после каждой посадки и ждёт последние рейсы дня. Онлайн 17,90 €, на месте 18 €; в аэропорту можно платить наличными или картой.',
          'Otobüs her inişten yaklaşık 20 dakika sonra kalkar ve günün son uçuşlarını bekler. İnternetten 17,90 €, yerinde 18 €; havalimanında nakit veya kartla ödenebilir.',
        ),
        ticket: ['online'],
        source: `${BVA}/navette-aerobus-paris-aeroport`,
      },
      {
        mode: 'taxi',
        to: 'Paris',
        min: 90,
        price: [185, 230, 'EUR'],
        basis: 'official',
        extra: L(
          'Gündüz təxminən 185 €, gecə, bazar günü və bayramlarda təxminən 230 €. Bove dəmiryol vağzalına taksi təxminən 10 dəqiqə, 17–21 €.',
          'About €185 by day and €230 at night, on Sundays and holidays. A taxi to Beauvais railway station takes about 10 minutes, €17–21.',
          'Днём около 185 €, ночью, в воскресенье и праздники около 230 €. Такси до вокзала Бове — около 10 минут, 17–21 €.',
          'Gündüz yaklaşık 185 €, gece, pazar ve tatillerde yaklaşık 230 €. Beauvais tren garına taksi yaklaşık 10 dakika, 17–21 €.',
        ),
        source: `${BVA}/taxi`,
      },
    ],
  }),

  ap('LYS', {
    official: `${LYS}/`,
    source: `${LYS}/transport-aeroport-lyon-centre-ville`,
    terminals: terms(['Terminal 1', 'Terminal 2']),
    note: 'lyonaeroports.com transport and taxi pages, rhonexpress.fr; Rhônexpress 30 min every 15 min 04:25–00:00 and indicative taxi fares (Lyon centre ~€70 day / ~€95 night) printed; tram fare not printed (store.lyonaeroports.com not allowed)',
    rows: [
      {
        mode: 'tram',
        title: 'Rhônexpress → Part-Dieu',
        to: 'Lyon Part-Dieu',
        min: 30,
        every: 15,
        price: [16, 17.5, 'EUR'],
        extra: L(
          'Ekspress tramvay hava limanının TGV stansiyasından (terminallardan 2 dəqiqə) 04:25–00:00 arası gedir; Vaulx-en-Velin La Soie və Meyzieu-da dayanır. 12 yaşadək uşaqlar pulsuzdur.',
          'The express tram leaves the airport’s TGV station (2 minutes from the terminals) 04:25–00:00 and stops at Vaulx-en-Velin La Soie and Meyzieu. Children under 12 ride free.',
          'Экспресс-трамвай отходит от станции TGV аэропорта (2 минуты от терминалов) с 04:25 до 00:00, останавливается в Vaulx-en-Velin La Soie и Meyzieu. Дети до 12 лет бесплатно.',
          'Ekspres tramvay havalimanının TGV istasyonundan (terminallere 2 dakika) 04:25–00:00 arası kalkar; Vaulx-en-Velin La Soie ve Meyzieu’de durur. 12 yaş altı ücretsizdir.',
        ),
        ticket: ['machine', 'online'],
        official: 'https://www.rhonexpress.fr/',
        source: 'https://www.rhonexpress.fr/',
      },
      {
        mode: 'taxi',
        to: L('Lion mərkəzi', 'Lyon centre', 'центра Лиона', 'Lyon merkezi'),
        min: 35,
        price: [70, 95, 'EUR'],
        basis: 'official',
        extra: L(
          'Hava limanının saytına görə Lion mərkəzinə gündüz təxminən 70 €, gecə (19:00–07:00, bazar və bayram) təxminən 95 €.',
          'According to the airport, Lyon centre is about €70 by day and €95 at night (19:00–07:00, Sundays and holidays).',
          'По данным аэропорта, до центра Лиона днём около 70 €, ночью (19:00–07:00, воскресенье и праздники) около 95 €.',
          'Havalimanına göre Lyon merkezine gündüz yaklaşık 70 €, gece (19:00–07:00, pazar ve tatil) yaklaşık 95 €.',
        ),
        source: `${LYS}/services/taxi`,
      },
    ],
  }),

  ap('MRS', {
    official: 'https://www.marseille.aeroport.fr/',
    source: `${MRS}/bus/marseille-gare-st-charles`,
    terminals: terms(['Terminal 1', 'Terminal 2']),
    note: 'marseille.aeroport.fr bus, train and taxi pages; shuttle to Saint-Charles every 10 min (07:00–20:00), 30–50 min, and 5 min shuttle to the Vitrolles station printed; fares only linked',
    rows: [
      {
        mode: 'shuttle',
        title: 'Navette → Marseille Saint-Charles',
        to: 'Marseille Gare Saint-Charles',
        min: 40,
        every: 10,
        price: [10, 11, 'EUR'],
        extra: L(
          'Gündüz 10 dəqiqədən bir, səhər tezdən və axşam 20 dəqiqədən bir gedir; yol tıxacdan asılı olaraq 30–50 dəqiqədir. Kassa bağlı olanda bileti sürücüdən alın.',
          'Every 10 minutes by day, every 20 minutes early and late; the trip takes 30–50 minutes depending on traffic. When the desk is closed, buy from the driver.',
          'Днём каждые 10 минут, рано утром и вечером каждые 20 минут; в пути 30–50 минут в зависимости от пробок. Когда касса закрыта, билет у водителя.',
          'Gündüz 10 dakikada bir, sabah erken ve akşam 20 dakikada bir; yolculuk trafiğe göre 30–50 dakika. Gişe kapalıyken bilet şoförden alınır.',
        ),
        source: `${MRS}/bus/marseille-gare-st-charles`,
      },
      {
        mode: 'rail',
        title: 'Navette + TER (Vitrolles Aéroport Marseille Provence)',
        to: 'Vitrolles Aéroport Marseille Provence',
        min: 5,
        price: [5, 9, 'EUR'],
        extra: L(
          'Pulsuz şatl 5 dəqiqəyə dəmiryol stansiyasına aparır; oradan TER qatarları Marselə və Ekse gedir.',
          'A shuttle takes 5 minutes to the railway station; from there TER trains go to Marseille and Aix.',
          'Шаттл за 5 минут довозит до ж/д станции; оттуда поезда TER идут в Марсель и Экс.',
          'Servis 5 dakikada tren istasyonuna götürür; oradan TER trenleri Marsilya ve Aix’e gider.',
        ),
        source: `${MRS}/trains`,
        tag: 'TER train (shuttle + train)',
      },
      {
        mode: 'taxi',
        to: L('Marsel mərkəzi', 'Marseille centre', 'центра Марселя', 'Marsilya merkezi'),
        min: 30,
        price: [55, 70, 'EUR'],
        source: `${MRS}/taxis`,
      },
    ],
  }),

  ap('TLS', {
    official: 'https://www.toulouse.aeroport.fr/',
    source: `${TLS}/transports-en-commun`,
    terminals: terms(null),
    note: 'toulouse.aeroport.fr public transport and taxi pages; Navette €9 (card on board), every 15 min, 20–40 min, and taxi fixed zone fares €15 / €26 / €37 / €47 printed. Page says tram T2 closed until end 2026 for metro line C: re-check',
    rows: [
      {
        mode: 'shuttle',
        title: 'Navette Aéroport',
        to: L('Tuluza mərkəzi', 'Toulouse centre', 'центра Тулузы', 'Toulouse merkezi'),
        min: 30,
        every: 15,
        price: [9, 9, 'EUR'],
        basis: 'official',
        extra: L(
          'Avtobusda bank kartı ilə ödəmək olar.',
          'You can pay by bank card on board.',
          'В автобусе можно платить банковской картой.',
          'Otobüste banka kartıyla ödeme yapılabilir.',
        ),
        source: `${TLS}/transports-en-commun`,
      },
      {
        mode: 'taxi',
        to: 'Toulouse',
        min: 25,
        fixed: true,
        price: [15, 47, 'EUR'],
        basis: 'official',
        extra: L(
          'Tuluzanın zonalarına sabit qiymətlər: 15, 26, 37 və 47 €; zonanı sürücüdən soruşun.',
          'Fixed prices by Toulouse zone: €15, €26, €37 and €47; ask the driver which zone applies.',
          'Фиксированные цены по зонам Тулузы: 15, 26, 37 и 47 €; уточните зону у водителя.',
          'Toulouse bölgelerine sabit fiyatlar: 15, 26, 37 ve 47 €; bölgeyi şoföre sorun.',
        ),
        source: `${TLS}/taxis`,
        tag: 'Taxi zone fares',
      },
    ],
  }),

  ap('BOD', {
    official: 'https://www.bordeaux.aeroport.fr/',
    source: BOD,
    terminals: terms(
      ['Hall A', 'Hall B', 'Hall billi'],
      L(
        'Hollar arasında keçid binadan çöldən gedir.',
        'To change halls, walk outside the building.',
        'Между залами нужно пройти снаружи здания.',
        'Holler arasında bina dışından geçilir.',
      ),
    ),
    note: 'bordeaux.aeroport.fr access page; tram F (direct, ~35 min to Hôtel de Ville, 45 min to Saint-Jean) and 30 min direct shuttle to Saint-Jean printed; fares not printed',
    rows: [
      {
        mode: 'tram',
        title: L('Tramvay F', 'Tram F', 'Трамвай F', 'Tramvay F'),
        to: 'Hôtel de Ville',
        min: 35,
        price: [1.9, 2.1, 'EUR'],
        extra: L(
          'Birbaşa xəttdir; Saint-Jean vağzalına təxminən 45 dəqiqə.',
          'It is a direct line; about 45 minutes to Saint-Jean station.',
          'Прямая линия; до вокзала Saint-Jean около 45 минут.',
          'Direkt hattır; Saint-Jean garına yaklaşık 45 dakika.',
        ),
        ticket: ['machine'],
        source: BOD,
      },
      {
        mode: 'shuttle',
        title: 'Navette → Gare Saint-Jean',
        to: 'Gare Saint-Jean',
        min: 30,
        price: [8, 9, 'EUR'],
        source: BOD,
      },
      {
        mode: 'taxi',
        to: L('Bordo mərkəzi', 'Bordeaux centre', 'центра Бордо', 'Bordeaux merkezi'),
        min: 25,
        price: [40, 55, 'EUR'],
        source: BOD,
      },
    ],
  }),

  ap('EIN', {
    official: 'https://www.eindhovenairport.nl/',
    source: `${EIN}/openbaar-vervoer`,
    terminals: terms(null),
    note: 'eindhovenairport.nl public transport and taxi pages; buses 400/401 several times an hour from Eindhoven Centraal (north side) and taxi 15–20 min to the centre printed; fares not printed',
    rows: [
      {
        mode: 'bus',
        title: 'Hermes 400 / 401 → Eindhoven Centraal',
        to: 'Eindhoven Centraal',
        min: 25,
        price: [4, 5, 'EUR'],
        extra: L(
          'Saatda bir neçə dəfə gedir; vağzalda dayanacaq şimal tərəfdədir (mərkəz tərəfində deyil). NS qatar bileti ilə istənilən stansiyadan “Eindhoven Airport”a bilet almaq olar.',
          'Several buses an hour; at the station the stop is on the north side (not the centre side). You can buy an NS train ticket from any station to “Eindhoven Airport”.',
          'Несколько автобусов в час; на вокзале остановка с северной стороны (не со стороны центра). Билет NS можно купить с любой станции до «Eindhoven Airport».',
          'Saatte birkaç sefer vardır; garda durak kuzey tarafındadır (merkez tarafında değil). NS tren biletini herhangi bir istasyondan “Eindhoven Airport”a alabilirsiniz.',
        ),
        ticket: ['contactless'],
        source: `${EIN}/openbaar-vervoer`,
      },
      {
        mode: 'taxi',
        to: L('Eyndhoven mərkəzi', 'Eindhoven centre', 'центра Эйндховена', 'Eindhoven merkezi'),
        min: 18,
        price: [30, 40, 'EUR'],
        source: `${EIN}/met-de-taxi`,
      },
    ],
  }),

  ap('CRL', {
    official: 'https://www.brussels-charleroi-airport.com/',
    source: 'https://www.brussels-charleroi-airport.com/',
    terminals: terms(null),
    cityNote: L(
      'Şarlrua hava limanı Brüsseldən təxminən 55 km cənubdadır; Brüsselin əsas hava limanı Zaventemdir (BRU). Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Charleroi airport is about 55 km south of Brussels; Brussels’ main airport is Zaventem (BRU). Check which airport is on your ticket.',
      'Аэропорт Шарлеруа примерно в 55 км к югу от Брюсселя; главный аэропорт Брюсселя — Завентем (BRU). Проверяйте, какой аэропорт указан в билете.',
      'Charleroi havalimanı Brüksel’in yaklaşık 55 km güneyindedir; Brüksel’in ana havalimanı Zaventem’dir (BRU). Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    note: 'brussels-charleroi-airport.com home page (Flibco shuttle, belgiantrain.be linked); fares and times not printed',
    rows: [
      {
        mode: 'shuttle',
        title: 'Flibco → Bruxelles-Midi',
        to: 'Bruxelles-Midi / Brussel-Zuid',
        min: 55,
        price: [15, 20, 'EUR'],
        ticket: ['online'],
        source: 'https://www.brussels-charleroi-airport.com/',
      },
    ],
  }),

  ap('LUX', {
    official: 'https://www.lux-airport.lu/',
    source: 'https://www.lux-airport.lu/parking-transport/bus/',
    terminals: terms(null),
    note: 'lux-airport.lu bus and tram page (“my journey is a free ride”: public transport in Luxembourg is free); times not printed',
    rows: [
      {
        mode: 'tram',
        title: L('Tramvay və avtobus', 'Tram and bus', 'Трамвай и автобус', 'Tramvay ve otobüs'),
        to: 'Kirchberg, Gare Centrale',
        min: 25,
        extra: L(
          'Lüksemburqda ictimai nəqliyyat pulsuzdur: bilet lazım deyil (birinci sinif qatar istisnadır).',
          'Public transport in Luxembourg is free: no ticket is needed (except first class on trains).',
          'Общественный транспорт в Люксембурге бесплатный: билет не нужен (кроме первого класса в поездах).',
          'Lüksemburg’da toplu taşıma ücretsizdir: bilet gerekmez (trenlerde birinci sınıf hariç).',
        ),
        official: 'https://www.mobiliteit.lu/',
        source: 'https://www.lux-airport.lu/parking-transport/bus/',
        tag: 'Tram/bus free',
      },
      {
        mode: 'taxi',
        to: L(
          'Lüksemburq mərkəzi',
          'Luxembourg city centre',
          'центра Люксембурга',
          'Lüksemburg merkezi',
        ),
        min: 15,
        price: [30, 40, 'EUR'],
        source: 'https://www.lux-airport.lu/parking-transport/',
      },
    ],
  }),

  ap('GVA', {
    official: 'https://www.gva.ch/',
    source: `${GVA}/bus-cars-et-navettes/transports-publics-genevois`,
    terminals: terms(
      ['Terminal 1', 'Terminal 2'],
      L(
        'Dəmiryol stansiyası terminalın içindədir. Hava limanının Fransa sektoru da var.',
        'The railway station is inside the terminal. The airport also has a French sector.',
        'Ж/д станция находится в здании терминала. У аэропорта есть и французский сектор.',
        'Tren istasyonu terminalin içindedir. Havalimanının bir de Fransa sektörü vardır.',
      ),
    ),
    note: 'gva.ch access, train and TPG pages; free transport card (zone 10, incl. train to Cornavin) and bus intervals printed',
    rows: [
      {
        mode: 'rail',
        title: L(
          'Qatar → Genève-Cornavin',
          'Train → Genève-Cornavin',
          'Поезд → Genève-Cornavin',
          'Tren → Genève-Cornavin',
        ),
        to: 'Genève-Cornavin',
        min: 7,
        extra: L(
          'Baqaj zalındakı avtomatdan pulsuz nəqliyyat kartı götürün: o, 10-cu zonada (Cenevrə) ictimai nəqliyyatı, o cümlədən Cornavin-ə qatarı pulsuz edir.',
          'Take the free transport card from the machine in the baggage hall: it covers public transport in zone 10 (Geneva), including the train to Cornavin.',
          'Возьмите бесплатную транспортную карту в автомате в зале выдачи багажа: она даёт бесплатный проезд в зоне 10 (Женева), включая поезд до Cornavin.',
          'Bagaj salonundaki otomattan ücretsiz ulaşım kartını alın: 10. bölgede (Cenevre) toplu taşımayı, Cornavin treni dahil, ücretsiz yapar.',
        ),
        official: 'https://www.sbb.ch/',
        source: `${GVA}/bus-cars-et-navettes/transports-publics-genevois`,
        tag: 'Train with free transport card',
      },
      {
        mode: 'bus',
        title: 'TPG 5 / 10 / 23 / 28',
        to: L('Cenevrə mərkəzi', 'Geneva centre', 'центра Женевы', 'Cenevre merkezi'),
        min: 25,
        extra: L(
          'Pulsuz nəqliyyat kartı avtobuslarda da keçərlidir. Pik saatlarda şəhər xətləri 8–15 dəqiqədən bir gedir.',
          'The free transport card is valid on buses too. City lines run every 8–15 minutes at peak times.',
          'Бесплатная карта действует и в автобусах. В час пик городские линии ходят каждые 8–15 минут.',
          'Ücretsiz ulaşım kartı otobüslerde de geçerlidir. Yoğun saatlerde şehir hatları 8–15 dakikada bir gelir.',
        ),
        source: `${GVA}/bus-cars-et-navettes/transports-publics-genevois`,
        tag: 'Bus with free transport card',
      },
      {
        mode: 'taxi',
        to: L('Cenevrə mərkəzi', 'Geneva centre', 'центра Женевы', 'Cenevre merkezi'),
        min: 15,
        price: [35, 50, 'CHF'],
        source: 'https://www.gva.ch/en/passengers/access-and-transport',
      },
    ],
  }),

  ap('BSL', {
    official: 'https://www.euroairport.com/',
    source: 'https://www.euroairport.com/transports',
    terminals: terms(
      null,
      L(
        'Hava limanı Fransa ərazisindədir və Fransa və İsveçrə sektorlarına bölünür; Bazelə avtobuslar Fransa tərəfindən, İsveçrə sektorundan yola düşür.',
        'The airport is on French soil and is split into a French and a Swiss sector; buses to Basel leave from the Swiss sector.',
        'Аэропорт находится на территории Франции и разделён на французский и швейцарский секторы; автобусы в Базель отходят из швейцарского сектора.',
        'Havalimanı Fransa topraklarındadır ve Fransa ile İsviçre sektörlerine ayrılır; Basel otobüsleri İsviçre sektöründen kalkar.',
      ),
    ),
    cityNote: L(
      'EuroAirport üç şəhərə xidmət edir: Bazel (İsveçrə), Mülhauz (Fransa) və Frayburq (Almaniya).',
      'EuroAirport serves three cities: Basel (Switzerland), Mulhouse (France) and Freiburg (Germany).',
      'Евроаэропорт обслуживает три города: Базель (Швейцария), Мюлуз (Франция) и Фрайбург (Германия).',
      'EuroAirport üç şehre hizmet verir: Basel (İsviçre), Mulhouse (Fransa) ve Freiburg (Almanya).',
    ),
    note: 'euroairport.com transport page; bus 50 to Basel SBB every 7–10 min (~20 min) and shuttle to Saint-Louis SNCF every 15–30 min (10–15 min, SMS ticket €3) printed; bus 50 fare not printed',
    rows: [
      {
        mode: 'bus',
        title: 'BVB 50 → Basel SBB',
        to: 'Basel SBB',
        min: 20,
        every: 8,
        price: [4.7, 5.5, 'CHF'],
        extra: L(
          'Avtobus 04:30–00:00 arası işləyir.',
          'The bus runs 04:30–00:00.',
          'Автобус ходит 04:30–00:00.',
          'Otobüs 04:30–00:00 arası çalışır.',
        ),
        ticket: ['driver'],
        source: 'https://www.euroairport.com/transports',
      },
      {
        mode: 'shuttle',
        title: 'Navette → Saint-Louis SNCF',
        to: 'Saint-Louis (SNCF)',
        min: 12,
        price: [3, 3, 'EUR'],
        basis: 'official',
        extra: L(
          'Stansiyadan Mülhauz, Kolmar və Strasburqa birbaşa qatarlar 30 dəqiqədən bir gedir. Bileti SMS ilə də almaq olar.',
          'From the station, direct trains go to Mulhouse, Colmar and Strasbourg every 30 minutes. You can also buy the ticket by SMS.',
          'Со станции прямые поезда в Мюлуз, Кольмар и Страсбург каждые 30 минут. Билет можно купить и по SMS.',
          'İstasyondan Mulhouse, Colmar ve Strazburg’a 30 dakikada bir direkt tren vardır. Bilet SMS ile de alınabilir.',
        ),
        source: 'https://www.euroairport.com/transports',
      },
    ],
  }),
];

// =====================================================================================
// Germany and Poland
// =====================================================================================

const FRA = 'https://www.frankfurt-airport.com/de/anreise-parken/an-und-abreise';
const DUS = 'https://www.dus.com/de-de/anreisen';
const HAM = 'https://www.hamburg-airport.de/de/anreisen-parken/an-und-abreise-zum-airport-35172';
const CGN = 'https://www.koeln-bonn-airport.de/fluggaeste/an-abreise/bahn-bus.html';
const HAJ = 'https://www.hannover-airport.de/verkehrsanbindung/anreise/';
const WAW = 'https://lotnisko-chopina.pl/en/to-and-from-the-airport/';
const KRK = 'https://krakowairport.pl/en/passenger/transport-en/directions/from-to-krakow-airport';
const GDN = 'https://www.airport.gdansk.pl/przed-podroza/dojazd-na-lotnisko';
const KTW = 'https://www.katowice-airport.com/pl/dla-pasazera/dojazd';

const DE_TAXI = L(
  'Taksi dayanacaqları terminalların gəliş mərtəbəsində, çıxışların qarşısındadır.',
  'Taxi ranks are outside the exits on the arrivals level.',
  'Стоянки такси у выходов на уровне прилёта.',
  'Taksi durakları geliş katında, çıkışların önündedir.',
);

const dePl: AirportGuideDraft[] = [
  ap('FRA', {
    official: 'https://www.frankfurt-airport.com/',
    source: `${FRA}/mit-der-bahn.html`,
    terminals: terms(
      ['Terminal 1', 'Terminal 2', 'Terminal 3'],
      L(
        'Regional qatar stansiyası Terminal 1-in altındadır (A, B, C sahələri). Terminal 3-ə (G, H, J) SkyLine qatarı ilə 10–15 dəqiqəyə çatmaq olar.',
        'The regional train station is under Terminal 1 (areas A, B, C). Terminal 3 (G, H, J) is 10–15 minutes away by the SkyLine train.',
        'Станция региональных поездов под Терминалом 1 (зоны A, B, C). До Терминала 3 (G, H, J) 10–15 минут на поезде SkyLine.',
        'Bölgesel tren istasyonu Terminal 1’in altındadır (A, B, C alanları). Terminal 3’e (G, H, J) SkyLine treniyle 10–15 dakikada ulaşılır.',
      ),
    ),
    note: 'frankfurt-airport.com rail page; S8/S9 every 10 min, ~12 min to the Hauptbahnhof printed; fares only linked (DB / RMV)',
    rows: [
      {
        mode: 'rail',
        title: 'S-Bahn S8 / S9 → Hauptbahnhof',
        to: 'Frankfurt Hauptbahnhof',
        min: 12,
        every: 10,
        price: [6, 7, 'EUR'],
        extra: L(
          'Regional qatarlar RB58, RE59, RE2 və RE3 də eyni stansiyadan gedir.',
          'Regional trains RB58, RE59, RE2 and RE3 leave from the same station.',
          'С той же станции идут региональные поезда RB58, RE59, RE2 и RE3.',
          'Aynı istasyondan RB58, RE59, RE2 ve RE3 bölgesel trenleri de kalkar.',
        ),
        ticket: ['machine'],
        source: `${FRA}/mit-der-bahn.html`,
      },
      {
        mode: 'taxi',
        to: L(
          'Frankfurt mərkəzi',
          'Frankfurt city centre',
          'центра Франкфурта',
          'Frankfurt merkezi',
        ),
        min: 25,
        price: [40, 60, 'EUR'],
        extra: DE_TAXI,
        source: `${FRA}.html`,
      },
    ],
  }),

  ap('MUC', {
    official: 'https://www.munich-airport.de/',
    source: 'https://www.munich-airport.de/an-abreise-89966',
    terminals: terms(['Terminal 1', 'Terminal 2']),
    note: 'munich-airport.de arrival page (S1 / S8 MVV and Lufthansa Express Bus named; details load by script); all fares and times estimated',
    rows: [
      {
        mode: 'rail',
        title: 'S-Bahn S1 / S8',
        to: L(
          'Münhen mərkəzi (Marienplatz, Hauptbahnhof)',
          'Munich centre (Marienplatz, Hauptbahnhof)',
          'центра Мюнхена (Marienplatz, Hauptbahnhof)',
          'Münih merkezi (Marienplatz, Hauptbahnhof)',
        ),
        min: 40,
        price: [13, 15, 'EUR'],
        ticket: ['machine', 'online'],
        source: 'https://www.munich-airport.de/an-abreise-89966',
      },
      {
        mode: 'shuttle',
        title: 'Lufthansa Express Bus',
        to: 'München Hauptbahnhof',
        min: 45,
        price: [12, 13, 'EUR'],
        source: 'https://www.munich-airport.de/an-abreise-89966',
      },
      {
        mode: 'taxi',
        to: L('Münhen mərkəzi', 'Munich city centre', 'центра Мюнхена', 'Münih merkezi'),
        min: 40,
        price: [90, 110, 'EUR'],
        extra: DE_TAXI,
        source: 'https://www.munich-airport.de/taxi-service-point-700868',
      },
    ],
  }),

  ap('DUS', {
    official: 'https://www.dus.com/',
    source: `${DUS}/bus-und-bahn`,
    terminals: terms(
      ['A', 'B', 'C'],
      L(
        'A, B və C bir terminal binasının sahələridir; SkyTrain hava limanını uzaq məsafə qatar stansiyası ilə birləşdirir.',
        'A, B and C are areas of one terminal building; the SkyTrain links it with the long-distance railway station.',
        'A, B и C — зоны одного здания терминала; SkyTrain связывает его с вокзалом дальних поездов.',
        'A, B ve C tek bir terminal binasının bölümleridir; SkyTrain onu uzun mesafe tren istasyonuna bağlar.',
      ),
    ),
    note: 'dus.com bus/rail and taxi pages; U80 to the Hauptbahnhof every 20–30 min (04:00–01:00) and taxi times (~20 min to the Hauptbahnhof) printed; fares not printed',
    rows: [
      {
        mode: 'tram',
        title: 'Rheinbahn U80 → Hauptbahnhof',
        to: 'Düsseldorf Hauptbahnhof',
        min: 25,
        every: 20,
        price: [3.3, 3.8, 'EUR'],
        extra: L(
          'Köçürməsiz gedir; Köhnə şəhər üçün Heinrich-Heine-Allee, Königsallee üçün Steinstraße/Königsallee dayanacağında düşün. Bileti qatarın içində kartla almaq olar.',
          'No change needed; for the Old Town get off at Heinrich-Heine-Allee, for the Königsallee at Steinstraße/Königsallee. Tickets can be bought on board by card.',
          'Без пересадок; до Старого города — остановка Heinrich-Heine-Allee, до Кёнигсаллее — Steinstraße/Königsallee. Билет можно купить в вагоне картой.',
          'Aktarmasız gider; Eski Şehir için Heinrich-Heine-Allee, Königsallee için Steinstraße/Königsallee durağında inin. Bilet trende kartla alınabilir.',
        ),
        source: `${DUS}/bus-und-bahn`,
      },
      {
        mode: 'taxi',
        to: 'Düsseldorf Hauptbahnhof',
        min: 20,
        price: [30, 40, 'EUR'],
        extra: DE_TAXI,
        source: `${DUS}/taxi`,
      },
    ],
  }),

  ap('HAM', {
    official: 'https://www.hamburg-airport.de/',
    source: HAM,
    terminals: terms(['Terminal 1', 'Terminal 2']),
    note: 'hamburg-airport.de arrival page; S1 every 10 min, 25 min to the Hauptbahnhof and taxi ranks / card payment printed; fares not printed',
    rows: [
      {
        mode: 'rail',
        title: 'S-Bahn S1 → Hauptbahnhof',
        to: 'Hamburg Hauptbahnhof',
        min: 25,
        every: 10,
        price: [3.5, 4, 'EUR'],
        extra: L(
          'Stansiyaya Terminal 1 və 2-nin gəliş mərtəbəsindən liftlə və eskalatorla düşmək olar.',
          'Reach the station from the arrivals level of Terminals 1 and 2 by lift or escalator.',
          'На станцию можно спуститься с уровня прилёта Терминалов 1 и 2 на лифте или эскалаторе.',
          'İstasyona Terminal 1 ve 2’nin geliş katından asansör ve yürüyen merdivenle inilir.',
        ),
        ticket: ['machine'],
        source: HAM,
      },
      {
        mode: 'taxi',
        to: L('Hamburq mərkəzi', 'Hamburg city centre', 'центра Гамбурга', 'Hamburg merkezi'),
        min: 25,
        price: [30, 40, 'EUR'],
        extra: L(
          'Taksidə nağd və ya bank kartı ilə ödəmək olar.',
          'You can pay cash or by card in the taxi.',
          'В такси можно платить наличными или картой.',
          'Taksite nakit veya kartla ödeme yapılabilir.',
        ),
        source: HAM,
      },
    ],
  }),

  ap('CGN', {
    official: 'https://www.koeln-bonn-airport.de/',
    source: CGN,
    terminals: terms(['Terminal 1', 'Terminal 2']),
    note: 'koeln-bonn-airport.de rail/bus page (own ICE station next to both terminals, S-Bahn and buses around the clock); fares and times not printed',
    rows: [
      {
        mode: 'rail',
        title: 'S-Bahn S19 / RE → Köln Hbf',
        to: 'Köln Hauptbahnhof',
        min: 15,
        price: [3, 4, 'EUR'],
        extra: L(
          'Hava limanının öz qatar stansiyası hər iki terminalın yanındadır; Bonna avtobus da gedir.',
          'The airport’s own station is next to both terminals; buses also go to Bonn.',
          'Своя ж/д станция аэропорта рядом с обоими терминалами; в Бонн идут и автобусы.',
          'Havalimanının kendi tren istasyonu iki terminalin yanındadır; Bonn’a otobüs de gider.',
        ),
        ticket: ['machine'],
        source: CGN,
      },
      {
        mode: 'taxi',
        to: L('Köln mərkəzi', 'Cologne city centre', 'центра Кёльна', 'Köln merkezi'),
        min: 20,
        price: [35, 45, 'EUR'],
        extra: DE_TAXI,
        source: CGN,
      },
    ],
  }),

  ap('HAJ', {
    official: 'https://www.hannover-airport.de/',
    source: HAJ,
    terminals: terms(['Terminal A', 'Terminal B', 'Terminal C']),
    note: 'hannover-airport.de arrival page; S5 ~18 min to the Hauptbahnhof (station under Terminal C) and taxi ~30 min to the centre printed; fares not printed',
    rows: [
      {
        mode: 'rail',
        title: 'S-Bahn S5 → Hauptbahnhof',
        to: 'Hannover Hauptbahnhof',
        min: 18,
        price: [3.5, 4.5, 'EUR'],
        extra: L(
          'Stansiya Terminal C-nin altındadır; A və B terminallarına bir neçə dəqiqəlik yoldur.',
          'The station is under Terminal C; Terminals A and B are a few minutes’ walk.',
          'Станция под Терминалом C; до терминалов A и B несколько минут пешком.',
          'İstasyon Terminal C’nin altındadır; A ve B terminallerine birkaç dakikalık yürüme mesafesi.',
        ),
        ticket: ['machine'],
        source: HAJ,
      },
      {
        mode: 'taxi',
        to: L('Hannover mərkəzi', 'Hanover city centre', 'центра Ганновера', 'Hannover merkezi'),
        min: 30,
        price: [30, 40, 'EUR'],
        extra: DE_TAXI,
        source: HAJ,
      },
    ],
  }),

  ap('WAW', {
    official: 'https://lotnisko-chopina.pl/en/',
    source: WAW,
    terminals: terms(null),
    note: 'lotnisko-chopina.pl transport page; ~30 min to Centrum by bus/SKM (75-min ticket) and taxi ~PLN 50 to the centre printed; ticket price not printed',
    rows: [
      {
        mode: 'rail',
        title: 'SKM / Koleje Mazowieckie',
        to: 'Warszawa Centralna, Śródmieście',
        min: 25,
        price: [4.4, 7, 'PLN'],
        extra: L(
          'Yeraltı stansiya terminalın yanındadır. Ən azı 75 dəqiqəlik bilet alın; eyni bilet şəhər avtobuslarında da keçərlidir.',
          'The underground station is next to the terminal. Buy at least a 75-minute ticket; it is valid on city buses too.',
          'Подземная станция рядом с терминалом. Покупайте билет минимум на 75 минут; он действует и в городских автобусах.',
          'Yeraltı istasyonu terminalin yanındadır. En az 75 dakikalık bilet alın; şehir otobüslerinde de geçerlidir.',
        ),
        ticket: ['machine'],
        source: WAW,
      },
      {
        mode: 'bus',
        title: L(
          'Şəhər avtobusu 175',
          'City bus 175',
          'Городской автобус 175',
          'Şehir otobüsü 175',
        ),
        to: 'Centrum',
        min: 30,
        price: [4.4, 7, 'PLN'],
        ticket: ['machine'],
        source: WAW,
      },
      {
        mode: 'taxi',
        to: L('Varşava mərkəzi', 'Warsaw city centre', 'центра Варшавы', 'Varşova merkezi'),
        min: 25,
        price: [50, 50, 'PLN'],
        basis: 'official',
        extra: L(
          'Hava limanı yalnız lisenziyalı taksilərdən istifadə etməyi tövsiyə edir; tariflər pəncərədə yazılmalıdır.',
          'The airport advises using only licensed taxis; fares must be shown in the window.',
          'Аэропорт советует пользоваться только лицензированными такси; тарифы должны быть указаны на окне.',
          'Havalimanı yalnızca lisanslı taksileri önerir; ücretler camda yazılı olmalıdır.',
        ),
        source: WAW,
      },
    ],
  }),

  ap('KRK', {
    official: 'https://krakowairport.pl/en',
    source: KRK,
    terminals: terms(null),
    note: 'krakowairport.pl transport page; buses 209, 300 and night 902 and ticket machine at the stop printed; fares not printed; train not described on the page read',
    rows: [
      {
        mode: 'bus',
        title: L(
          'Avtobus 209 / 300 (gecə 902)',
          'Bus 209 / 300 (night 902)',
          'Автобус 209 / 300 (ночной 902)',
          'Otobüs 209 / 300 (gece 902)',
        ),
        to: L('Krakov mərkəzi', 'Kraków centre', 'центра Кракова', 'Krakow merkezi'),
        min: 40,
        price: [6, 8, 'PLN'],
        extra: L(
          'Bileti dayanacaqdakı avtomatdan nağd və ya kartla alın və avtobusa minəndə təsdiqləyin.',
          'Buy the ticket at the machine at the stop (cash or card) and validate it when you board.',
          'Купите билет в автомате на остановке (наличные или карта) и прокомпостируйте при входе.',
          'Bileti duraktaki otomattan nakit veya kartla alın ve otobüse binince onaylatın.',
        ),
        source: KRK,
      },
      {
        mode: 'taxi',
        to: L('Krakov mərkəzi', 'Kraków centre', 'центра Кракова', 'Krakow merkezi'),
        min: 25,
        price: [80, 120, 'PLN'],
        source: KRK,
      },
    ],
  }),

  ap('GDN', {
    official: 'https://www.airport.gdansk.pl/',
    source: `${GDN}/autobus`,
    terminals: terms(null),
    note: 'airport.gdansk.pl bus, train and taxi pages; city bus single ticket PLN 4.80 printed; train via Gdańsk Wrzeszcz (change) described; train fare and taxi price not printed',
    rows: [
      {
        mode: 'bus',
        title: L('Şəhər avtobusu', 'City bus', 'Городской автобус', 'Şehir otobüsü'),
        to: L('Qdansk mərkəzi', 'Gdańsk centre', 'центра Гданьска', 'Gdańsk merkezi'),
        min: 35,
        price: [4.8, 4.8, 'PLN'],
        basis: 'official',
        extra: L(
          'Dayanacaqlar terminalın qarşısında, P1 dayanacağının yanındadır; avtobuslar Sopota da gedir.',
          'Stops are opposite the terminal, by car park P1; buses also go to Sopot.',
          'Остановки напротив терминала, у парковки P1; автобусы идут и в Сопот.',
          'Duraklar terminalin karşısında, P1 otoparkının yanındadır; otobüsler Sopot’a da gider.',
        ),
        ticket: ['driver'],
        source: `${GDN}/autobus`,
      },
      {
        mode: 'rail',
        title: 'PKM / SKM',
        to: 'Gdańsk Główny',
        min: 35,
        price: [4, 6, 'PLN'],
        extra: L(
          'Gdańsk Wrzeszcz stansiyasında SKM qatarına keçmək lazımdır (3-cü platforma).',
          'Change to an SKM train at Gdańsk Wrzeszcz (platform 3).',
          'Нужна пересадка на поезд SKM на станции Gdańsk Wrzeszcz (платформа 3).',
          'Gdańsk Wrzeszcz istasyonunda SKM trenine aktarma gerekir (3. peron).',
        ),
        ticket: ['machine', 'online'],
        source: `${GDN}/pociag`,
      },
      {
        mode: 'taxi',
        to: L('Qdansk mərkəzi', 'Gdańsk centre', 'центра Гданьска', 'Gdańsk merkezi'),
        min: 25,
        price: [60, 90, 'PLN'],
        source: `${GDN}/taxi`,
      },
    ],
  }),

  ap('KTW', {
    official: 'https://www.katowice-airport.com/',
    source: `${KTW}/pociag`,
    terminals: terms(['Terminal A', 'Terminal B', 'Terminal C']),
    cityNote: L(
      'Hava limanı Katovitse mərkəzindən təxminən 30 km şimaldadır (Pıjoviçe).',
      'The airport is about 30 km north of Katowice centre (Pyrzowice).',
      'Аэропорт примерно в 30 км к северу от центра Катовице (Пыжовице).',
      'Havalimanı Katowice merkezinin yaklaşık 30 km kuzeyindedir (Pyrzowice).',
    ),
    note: 'katowice-airport.com train, bus and taxi pages; S9 rail line via Pyrzowice Lotnisko printed; bus and taxi details load by script; fares estimated',
    rows: [
      {
        mode: 'rail',
        title: L('Qatar S9', 'Train S9', 'Поезд S9', 'Tren S9'),
        to: 'Katowice',
        min: 50,
        price: [10, 15, 'PLN'],
        ticket: ['machine', 'online'],
        source: `${KTW}/pociag`,
      },
      {
        mode: 'shuttle',
        title: L(
          'Avtobus → Katovitse',
          'Bus → Katowice',
          'Автобус → Катовице',
          'Otobüs → Katowice',
        ),
        to: 'Katowice',
        min: 45,
        price: [12, 25, 'PLN'],
        source: `${KTW}/autobus`,
      },
      {
        mode: 'taxi',
        to: L('Katovitse mərkəzi', 'Katowice centre', 'центра Катовице', 'Katowice merkezi'),
        min: 30,
        price: [150, 200, 'PLN'],
        source: `${KTW}/taxi`,
      },
    ],
  }),
];

// =====================================================================================
// Italy, Malta, Cyprus, Portugal, Greece
// =====================================================================================

const NAP = 'https://www.aeroportodinapoli.it/it';
const BLQ = 'https://www.bologna-airport.it/da-e-per-l-aeroporto/trasporti-da-e-per-l-aeroporto';
const OASA = 'https://www.oasa.gr/en/tickets/prices-of-products/';

const southEurope: AirportGuideDraft[] = [
  ap('NAP', {
    official: 'https://www.aeroportodinapoli.it/',
    source: `${NAP}/in-bus`,
    terminals: terms(null),
    note: 'aeroportodinapoli.it bus and taxi pages; Alibus ~15 min to Stazione Centrale and shared taxi (Taxi Collettivo) €6 per person printed; Alibus fare and fixed taxi fares only linked',
    rows: [
      {
        mode: 'shuttle',
        title: 'Alibus → Stazione Centrale, Molo Beverello',
        to: 'Napoli Centrale (Piazza Garibaldi), Molo Beverello',
        min: 15,
        price: [5, 5, 'EUR'],
        extra: L(
          'Stazione Centrale-yə təxminən 15 dəqiqə; sonra limana (adalara bərələr, Molo Beverello) gedir. Bileti gəliş zalındakı avtomatlardan və ya onlayn almaq olar.',
          'About 15 minutes to the Central Station; it then continues to the port (island ferries, Molo Beverello). Tickets are sold at machines in arrivals or online.',
          'До Центрального вокзала около 15 минут; дальше идёт в порт (паромы на острова, Molo Beverello). Билеты в автоматах в зоне прилёта или онлайн.',
          'Merkez Gar’a yaklaşık 15 dakika; sonra limana (ada feribotları, Molo Beverello) devam eder. Bilet geliş alanındaki otomatlardan veya internetten alınır.',
        ),
        source: `${NAP}/in-bus`,
      },
      {
        mode: 'taxi',
        title: L(
          'Ortaq taksi (Taxi Collettivo)',
          'Shared taxi (Taxi Collettivo)',
          'Общее такси (Taxi Collettivo)',
          'Paylaşımlı taksi (Taxi Collettivo)',
        ),
        to: 'Stazione Centrale, Molo Beverello',
        min: 20,
        price: [6, 6, 'EUR'],
        basis: 'official',
        extra: L(
          'Adambaşı 6 €, baqaj daxil; taksi ilk 3 sərnişin gələndən 15 dəqiqə sonra yola düşür. Adi taksilər üçün mərkəzə əvvəlcədən müəyyən edilmiş sabit tariflər var.',
          '€6 per person including luggage; it leaves 15 minutes after the first 3 passengers arrive. Regular taxis have set fixed fares to the centre.',
          '6 € с человека, багаж включён; отправляется через 15 минут после прихода первых 3 пассажиров. У обычных такси есть фиксированные тарифы до центра.',
          'Kişi başı 6 €, bagaj dahil; ilk 3 yolcu geldikten 15 dakika sonra kalkar. Normal taksilerin merkeze belirlenmiş sabit tarifeleri vardır.',
        ),
        source: `${NAP}/taxi`,
        tag: 'Shared taxi per person',
      },
    ],
  }),

  ap('BLQ', {
    official: 'https://www.bologna-airport.it/',
    source: `${BLQ}/treno-per-il-centro-citta/?idC=62594`,
    terminals: terms(null),
    note: 'bologna-airport.it Marconi Express, bus and taxi pages; Marconi Express 7 min, every 7–15 min, and night shuttle ~30 min printed; fares not printed',
    rows: [
      {
        mode: 'rail',
        title: 'Marconi Express → Bologna Centrale',
        to: 'Bologna Centrale',
        min: 7,
        every: 15,
        price: [11, 13, 'EUR'],
        extra: L(
          'Monorels qatarı Bolonya mərkəzi stansiyasına 7 dəqiqəyə çatır; gecə saatlarında onun yerinə avtobus işləyir.',
          'The monorail reaches Bologna Centrale in 7 minutes; at night a shuttle bus runs instead.',
          'Монорельс доезжает до Bologna Centrale за 7 минут; ночью вместо него ходит автобус.',
          'Monoray treni Bologna Centrale’ye 7 dakikada ulaşır; gece saatlerinde yerine servis otobüsü çalışır.',
        ),
        ticket: ['machine', 'online'],
        source: `${BLQ}/treno-per-il-centro-citta/?idC=62594`,
      },
      {
        mode: 'taxi',
        to: L('Bolonya mərkəzi', 'Bologna centre', 'центра Болоньи', 'Bologna merkezi'),
        min: 15,
        price: [20, 25, 'EUR'],
        source: `${BLQ}/taxi/?idC=62439`,
      },
    ],
  }),

  ap('MLA', {
    official: 'https://maltairport.com/',
    source: 'https://maltairport.com/transport/',
    terminals: terms(null),
    note: 'maltairport.com transport page; Airport Direct TD4 to Valletta and Malta Taxi as the official taxi service named; fares not printed',
    rows: [
      {
        mode: 'shuttle',
        title: 'Airport Direct TD4 → Valletta',
        to: 'Valletta',
        min: 25,
        price: [2.5, 3, 'EUR'],
        extra: L(
          'Eyni xətt Qozoya gedən sürətli bərə dayanacağına da gedir.',
          'The same line also goes to the Gozo fast ferry.',
          'Эта же линия идёт к быстрому парому на Гозо.',
          'Aynı hat Gozo hızlı feribotuna da gider.',
        ),
        source: 'https://maltairport.com/transport/',
      },
      {
        mode: 'taxi',
        to: 'Valletta',
        min: 20,
        price: [20, 25, 'EUR'],
        extra: L(
          'Maltanın rəsmi taksi xidməti Malta Taxi-dir.',
          'The official taxi service of the islands is Malta Taxi.',
          'Официальная служба такси островов — Malta Taxi.',
          'Adaların resmi taksi hizmeti Malta Taxi’dir.',
        ),
        source: 'https://maltairport.com/transport/',
      },
    ],
  }),

  ap('LCA', {
    official: 'https://www.hermesairports.com/',
    source: 'https://www.hermesairports.com/prepare-your-journey/fly-in/public-transportation',
    terminals: terms(null),
    cityNote: L(
      'Larnaka hava limanı Nikosiya və Limasol üçün də əsas hava limanıdır; hər ikisinə birbaşa avtobus gedir.',
      'Larnaka airport is also the main airport for Nicosia and Limassol; direct buses go to both.',
      'Аэропорт Ларнаки — основной и для Никосии и Лимасола; в оба города идут прямые автобусы.',
      'Larnaka havalimanı Lefkoşa ve Limasol için de ana havalimanıdır; ikisine de direkt otobüs vardır.',
    ),
    note: 'hermesairports.com public transport page; Kapnos Airport Shuttle, Limassol Airport Express and 24 h taxi area (Level 0) named; fares and times not printed',
    rows: [
      {
        mode: 'shuttle',
        title: 'Kapnos Airport Shuttle → Nicosia',
        to: L('Nikosiya', 'Nicosia', 'Никосии', 'Lefkoşa'),
        min: 45,
        price: [8, 10, 'EUR'],
        source: 'https://www.hermesairports.com/prepare-your-journey/fly-in/public-transportation',
      },
      {
        mode: 'shuttle',
        title: 'Limassol Airport Express',
        to: L('Limasol', 'Limassol', 'Лимасола', 'Limasol'),
        min: 50,
        price: [9, 10, 'EUR'],
        source: 'https://www.hermesairports.com/prepare-your-journey/fly-in/public-transportation',
      },
      {
        mode: 'taxi',
        to: L('Larnaka mərkəzi', 'Larnaka centre', 'центра Ларнаки', 'Larnaka merkezi'),
        min: 15,
        price: [15, 25, 'EUR'],
        extra: L(
          'Taksilər gəliş zalından çıxanda sağ tərəfdə, 0 səviyyəsində 24 saat gözləyir.',
          'Taxis wait 24 hours on the right as you leave arrivals, on Level 0.',
          'Такси круглосуточно ждут справа от выхода из зала прилёта, на уровне 0.',
          'Taksiler geliş salonundan çıkınca sağda, 0. katta 24 saat bekler.',
        ),
        source: 'https://www.hermesairports.com/prepare-your-journey/fly-in/public-transportation',
      },
    ],
  }),

  ap('LIS', {
    official: 'https://www.aeroportolisboa.pt/',
    source: 'https://www.metrolisboa.pt/en/lisboa-by-metro-from-airport/',
    terminals: null,
    note: 'aeroportolisboa.pt (ANA) Incapsula bot check, not bypassed; metro from metrolisboa.pt: Red line Aeroporto → Saldanha, €1.92 per trip printed. Terminals and taxi not drafted',
    rows: [
      {
        mode: 'metro',
        title: L(
          'Metro, Qırmızı xətt',
          'Metro Red line',
          'Метро, красная линия',
          'Metro Kırmızı hat',
        ),
        to: 'Saldanha, Alameda, Baixa-Chiado',
        min: 25,
        price: [1.92, 1.92, 'EUR'],
        basis: 'official',
        extra: L(
          'Stansiya Terminal 1-in gəliş zalından çıxanda, örtülü yolun sonundadır. Mərkəzə getmək üçün Saldanha və ya Alameda-da başqa xəttə keçin.',
          'The station is a short covered walk from the Terminal 1 arrivals exit. For the centre, change lines at Saldanha or Alameda.',
          'Станция в нескольких минутах по крытому переходу от выхода из зала прилёта Терминала 1. В центр — с пересадкой на Saldanha или Alameda.',
          'İstasyon Terminal 1 geliş çıkışından kısa, üstü kapalı bir yürüme mesafesindedir. Merkeze gitmek için Saldanha veya Alameda’da hat değiştirin.',
        ),
        ticket: ['machine'],
        official: 'https://www.metrolisboa.pt/en/',
        source: 'https://www.metrolisboa.pt/en/lisboa-by-metro-from-airport/',
      },
    ],
  }),

  ap('OPO', {
    official: 'https://www.aeroportoporto.pt/',
    source: 'https://www.metrodoporto.pt/',
    terminals: null,
    note: 'aeroportoporto.pt (ANA) Incapsula bot check, not bypassed; metrodoporto.pt names line Trindade–Aeroporto; fare and time not printed. Terminals and taxi not drafted',
    rows: [
      {
        mode: 'metro',
        title: L(
          'Metro, E xətti (bənövşəyi)',
          'Metro line E (violet)',
          'Метро, линия E (фиолетовая)',
          'Metro E hattı (mor)',
        ),
        to: 'Trindade',
        min: 30,
        price: [2, 3, 'EUR'],
        extra: L(
          'Bilet üçün təkrar doldurulan Andante kartı lazımdır.',
          'You need a rechargeable Andante card for the ticket.',
          'Для проезда нужна пополняемая карта Andante.',
          'Bilet için yeniden yüklenebilir Andante kart gerekir.',
        ),
        ticket: ['machine'],
        source: 'https://www.metrodoporto.pt/',
      },
    ],
  }),

  ap('ATH', {
    official: 'https://www.aia.gr/',
    source: OASA,
    terminals: null,
    note: 'aia.gr Cloudflare check, not bypassed; oasa.gr fares page: Airport Express bus €5.50, Metro airport ticket €9 (return €16, valid 90 min on all OASA transport) printed; X95 line name general knowledge. Terminals and taxi not drafted',
    rows: [
      {
        mode: 'metro',
        title: L('Metro, 3-cü xətt', 'Metro line 3', 'Метро, линия 3', 'Metro 3 hattı'),
        to: 'Syntagma, Monastiraki',
        min: 40,
        price: [9, 9, 'EUR'],
        basis: 'official',
        extra: L(
          'Hava limanı metro bileti 90 dəqiqə ərzində bütün şəhər nəqliyyatında keçərlidir; gediş-dönüş bileti 16 €-dur. Eyni bilet şəhərətrafı qatarda da keçir.',
          'The airport metro ticket is valid for 90 minutes on all city transport; a return ticket is €16. It is also valid on the suburban railway.',
          'Билет метро до аэропорта действует 90 минут на всём городском транспорте; туда-обратно 16 €. Действует и в пригородном поезде.',
          'Havalimanı metro bileti 90 dakika boyunca tüm şehir ulaşımında geçerlidir; gidiş-dönüş 16 €. Banliyö treninde de geçerlidir.',
        ),
        ticket: ['machine', 'contactless'],
        source: OASA,
      },
      {
        mode: 'shuttle',
        title: 'Airport Express X95 → Syntagma',
        to: 'Syntagma',
        min: 60,
        price: [5.5, 5.5, 'EUR'],
        basis: 'official',
        extra: L(
          'Ekspress avtobus bileti yalnız bir gediş üçündür; adi şəhər biletləri bu xətlərdə keçmir.',
          'An express bus ticket is valid for one trip only; ordinary city tickets are not valid on these lines.',
          'Билет на экспресс-автобус действует на одну поездку; обычные городские билеты на этих линиях не действуют.',
          'Ekspres otobüs bileti tek yolculuk içindir; normal şehir biletleri bu hatlarda geçmez.',
        ),
        source: OASA,
      },
    ],
  }),
];

// =====================================================================================
// Nordics, Baltics, Balkans, Romania
// =====================================================================================

const ARN = 'https://www.swedavia.com/arlanda';
const GOT = 'https://www.swedavia.com/landvetter';
const OSL = 'https://www.avinor.no/en/airport/oslo/info';
const BGO = 'https://www.avinor.no/en/airport/bergen/info';
const TIA = 'https://www.tirana-airport.com/en/transport-and-directions';
const SWEDAVIA_TAXI = L(
  'Yalnız hava limanının təsdiq etdiyi taksiləri (“Approved Taxi” lövhələri) seçin; başlamazdan əvvəl qiyməti sürücüdən soruşun.',
  'Choose only airport-approved taxis (“Approved Taxi” signs); ask the driver for the price before you start.',
  'Выбирайте только такси, одобренные аэропортом (указатели «Approved Taxi»); перед поездкой уточните цену у водителя.',
  'Yalnızca havalimanının onayladığı taksileri (“Approved Taxi” levhaları) seçin; yola çıkmadan fiyatı şoföre sorun.',
);
const NORWAY_TAXI = L(
  'Taksi dayanacağı gəliş zalının qarşısındadır; terminalın yanındakı avtomatda taksini sifariş edib qiyməti əvvəlcədən görmək olar. Sürücü qiyməti yola çıxmadan deməlidir.',
  'The taxi rank is outside arrivals; at the booking machine next to the terminal you can order a taxi and see the price first. Drivers must give the price before the trip.',
  'Стоянка такси у зала прилёта; в автомате у терминала можно заказать такси и заранее увидеть цену. Водитель обязан назвать цену до поездки.',
  'Taksi durağı geliş salonunun önündedir; terminalin yanındaki makineden taksi çağırıp fiyatı önceden görebilirsiniz. Şoför fiyatı yolculuktan önce söylemelidir.',
);

const northEast: AirportGuideDraft[] = [
  ap('ARN', {
    official: `${ARN}/`,
    source: `${ARN}/trains/`,
    terminals: terms(
      ['Terminal 2', 'Terminal 5'],
      L(
        'Terminallar arasında Arlanda Express qatarı ilə pulsuz getmək olar (1 dəqiqə).',
        'You can ride the Arlanda Express between the terminals for free (1 minute).',
        'Между терминалами можно бесплатно проехать на Arlanda Express (1 минута).',
        'Terminaller arasında Arlanda Express ile ücretsiz gidilebilir (1 dakika).',
      ),
    ),
    cityNote: L(
      'Bəzi ucuz aviaşirkətlər “Stokholm” adı ilə Skavsta (NYO) və ya Vesterosa (VST) uçur; onlar şəhərdən 100 km-dən çox uzaqdadır.',
      'Some low-cost airlines fly to Skavsta (NYO) or Västerås (VST) under the name “Stockholm”; both are over 100 km from the city.',
      'Некоторые лоукостеры летают под названием «Стокгольм» в Скавсту (NYO) или Вестерос (VST); оба более чем в 100 км от города.',
      'Bazı düşük maliyetli havayolları “Stockholm” adıyla Skavsta (NYO) veya Västerås’a (VST) uçar; ikisi de şehre 100 km’den fazla uzaklıktadır.',
    ),
    note: 'swedavia.com trains, buses and taxi pages; Arlanda Express 18 min, regional trains 38 min with SEK 157 station fee, approved taxi max SEK 825 (1–4 people) printed; train fares not printed',
    rows: [
      {
        mode: 'rail',
        title: 'Arlanda Express → Stockholm C',
        to: 'Stockholm Central',
        min: 18,
        price: [330, 340, 'SEK'],
        extra: L(
          'Dayanacaqsız ekspress qatardır.',
          'It is a non-stop express train.',
          'Экспресс без остановок.',
          'Duraksız ekspres trendir.',
        ),
        ticket: ['contactless', 'online'],
        source: `${ARN}/trains/`,
      },
      {
        mode: 'rail',
        title: L(
          'Regional qatar (SJ, Vy) / SL',
          'Regional train (SJ, Vy) / SL',
          'Региональный поезд (SJ, Vy) / SL',
          'Bölgesel tren (SJ, Vy) / SL',
        ),
        to: 'Stockholm Central',
        min: 38,
        price: [157, 200, 'SEK'],
        basis: 'official',
        extra: L(
          'Arlanda Central stansiyasında (SkyCity) minib-düşənlər 157 SEK stansiya haqqı ödəyir; bilet qiymətinə daxil deyilsə, onu SkyCity-dəki turniketdə ödəyin. Qiymətin yuxarı həddi təxminidir.',
          'Passengers using Arlanda Central (SkyCity) pay a SEK 157 station fee; if it is not in your ticket, pay it at the gates in SkyCity. The upper price is an estimate.',
          'Пассажиры на станции Arlanda Central (SkyCity) платят станционный сбор 157 SEK; если он не входит в билет, оплатите его у турникетов в SkyCity. Верхняя граница цены примерная.',
          'Arlanda Central’da (SkyCity) inip binenler 157 SEK istasyon ücreti öder; biletinize dahil değilse SkyCity’deki turnikelerde ödeyin. Üst fiyat tahminidir.',
        ),
        source: `${ARN}/trains/`,
        tag: 'Regional train incl. SEK 157 station fee (upper bound estimated)',
      },
      {
        mode: 'taxi',
        to: 'Stockholm',
        min: 40,
        fixed: true,
        price: [825, 825, 'SEK'],
        basis: 'official',
        extra: L(
          'Bu, təsdiqli taksilər üçün işarələnmiş zonada ən yüksək qiymətdir (1–4 nəfər; 5–8 nəfər 1 300 SEK).',
          'This is the maximum price within the marked zone with approved taxis (1–4 people; 5–8 people SEK 1,300).',
          'Это максимальная цена в отмеченной зоне для одобренных такси (1–4 человека; 5–8 человек 1 300 SEK).',
          'Bu, onaylı taksilerle işaretli bölge içindeki en yüksek fiyattır (1–4 kişi; 5–8 kişi 1.300 SEK).',
        ),
        source: `${ARN}/taxi/`,
        tag: 'Approved taxi max price in zone',
      },
    ],
  }),

  ap('GOT', {
    official: `${GOT}/`,
    source: `${GOT}/bus/`,
    terminals: terms(null),
    note: 'swedavia.com bus and taxi pages; airport bus 20 min to central Gothenburg and approved taxi max SEK 725 (1–4 people) in the zone printed; bus fare not printed',
    rows: [
      {
        mode: 'shuttle',
        title: 'Flygbussarna → Göteborg',
        to: L('Göteborq mərkəzi', 'central Gothenburg', 'центра Гётеборга', 'Göteborg merkezi'),
        min: 20,
        price: [120, 135, 'SEK'],
        extra: L(
          'Dayanacaq qeydiyyat zalının qarşısında, terminalın yanındadır.',
          'The stop is outside the check-in hall, next to the terminal.',
          'Остановка у зала регистрации, рядом с терминалом.',
          'Durak check-in salonunun önünde, terminalin yanındadır.',
        ),
        ticket: ['online', 'contactless'],
        source: `${GOT}/bus/`,
      },
      {
        mode: 'taxi',
        to: L('Göteborq', 'Gothenburg', 'Гётеборга', 'Göteborg'),
        min: 25,
        fixed: true,
        price: [725, 725, 'SEK'],
        basis: 'official',
        extra: SWEDAVIA_TAXI,
        source: `${GOT}/taxi2/`,
        tag: 'Approved taxi max price in zone',
      },
    ],
  }),

  ap('OSL', {
    official: 'https://www.avinor.no/en/airport/oslo/',
    source: `${OSL}/public-transportation/`,
    terminals: terms(null),
    cityNote: L(
      'Bəzi aviaşirkətlər “Oslo” adı ilə Torp (TRF) hava limanına uçur; o, şəhərdən təxminən 110 km uzaqdadır.',
      'Some airlines fly to Torp (TRF) under the name “Oslo”; it is about 110 km from the city.',
      'Некоторые авиакомпании летают под названием «Осло» в аэропорт Торп (TRF); он примерно в 110 км от города.',
      'Bazı havayolları “Oslo” adıyla Torp (TRF) havalimanına uçar; şehre yaklaşık 110 km uzaklıktadır.',
    ),
    note: 'avinor.no public transport and taxi pages; train ~20 min to the centre and taxi ~40 min, upfront prices printed; fares only linked (Flytoget, Vy, Ruter)',
    rows: [
      {
        mode: 'rail',
        title: 'Flytoget → Oslo S',
        to: 'Oslo S',
        min: 20,
        price: [230, 240, 'NOK'],
        ticket: ['contactless', 'online'],
        source: `${OSL}/public-transportation/`,
      },
      {
        mode: 'rail',
        title: L(
          'Vy regional qatarı',
          'Vy regional train',
          'Региональный поезд Vy',
          'Vy bölgesel treni',
        ),
        to: 'Oslo S',
        min: 23,
        price: [120, 140, 'NOK'],
        ticket: ['machine', 'online'],
        source: `${OSL}/public-transportation/`,
      },
      {
        mode: 'taxi',
        to: 'Oslo S',
        min: 40,
        price: [700, 1000, 'NOK'],
        extra: NORWAY_TAXI,
        source: `${OSL}/Taxi/`,
      },
    ],
  }),

  ap('BGO', {
    official: 'https://www.avinor.no/en/airport/bergen/',
    source: `${BGO}/public-transportation/`,
    terminals: terms(null),
    note: 'avinor.no public transport and taxi pages; Bybanen line 1 (lower floor, tickets via Skyss app / SMS / machine), airport bus and taxi ~18 min (16 km) printed; fares only linked',
    rows: [
      {
        mode: 'tram',
        title: L(
          'Bybanen, 1-ci xətt',
          'Bybanen light rail, line 1',
          'Скоростной трамвай Bybanen, линия 1',
          'Bybanen hafif raylı, 1. hat',
        ),
        to: L('Bergen mərkəzi', 'Bergen centre', 'центра Бергена', 'Bergen merkezi'),
        min: 45,
        price: [45, 60, 'NOK'],
        extra: L(
          'Dayanacaq terminalın aşağı mərtəbəsindədir. Bileti “Skyss Billett” tətbiqində, SMS ilə və ya platformadakı avtomatdan alın.',
          'The stop is on the lower floor of the terminal. Buy tickets in the “Skyss Billett” app, by SMS or at the platform machine.',
          'Остановка на нижнем этаже терминала. Билет — в приложении «Skyss Billett», по SMS или в автомате на платформе.',
          'Durak terminalin alt katındadır. Bileti “Skyss Billett” uygulamasından, SMS ile veya perondaki otomattan alın.',
        ),
        source: `${BGO}/public-transportation/`,
      },
      {
        mode: 'shuttle',
        title: 'Flybussen',
        to: L('Bergen avtovağzalı', 'Bergen bus station', 'автовокзала Бергена', 'Bergen otogarı'),
        min: 30,
        price: [140, 170, 'NOK'],
        source: `${BGO}/public-transportation/`,
      },
      {
        mode: 'taxi',
        to: L('Bergen mərkəzi', 'Bergen centre', 'центра Бергена', 'Bergen merkezi'),
        min: 18,
        price: [450, 600, 'NOK'],
        extra: NORWAY_TAXI,
        source: `${BGO}/taxi/`,
      },
    ],
  }),

  ap('TLL', {
    official: 'https://airport.ee/en/',
    source: 'https://airport.ee/en/public-transport/',
    terminals: terms(null),
    note: 'airport.ee public transport and taxi pages; trams and city buses from the transport centre at the north end of the terminal, bus 47 printed; fares and times not printed',
    rows: [
      {
        mode: 'tram',
        title: L('Tramvay 4', 'Tram 4', 'Трамвай 4', 'Tramvay 4'),
        to: L('Tallin mərkəzi', 'Tallinn centre', 'центра Таллина', 'Tallinn merkezi'),
        min: 15,
        price: [1.5, 2, 'EUR'],
        extra: L(
          'Tramvay və avtobuslar terminalın şimal (şəhər) tərəfindəki nəqliyyat mərkəzindən gedir; gəliş zalından eskalator və ya liftlə çıxın.',
          'Trams and buses leave from the transport centre at the north (city) end of the terminal; take the escalator or lift from arrivals.',
          'Трамваи и автобусы отходят от транспортного центра в северной (городской) части терминала; из зала прилёта — эскалатор или лифт.',
          'Tramvay ve otobüsler terminalin kuzey (şehir) ucundaki ulaşım merkezinden kalkar; geliş salonundan yürüyen merdiven veya asansörle çıkın.',
        ),
        ticket: ['contactless'],
        source: 'https://airport.ee/en/public-transport/',
      },
      {
        mode: 'taxi',
        to: L('Tallin mərkəzi', 'Tallinn centre', 'центра Таллина', 'Tallinn merkezi'),
        min: 15,
        price: [10, 15, 'EUR'],
        extra: L(
          'Taksilər terminalın qarşısında dayanır; hava limanının rəsmi taksi tərəfdaşları var, taksi tətbiqlə də çağırmaq olar.',
          'Taxis wait right in front of the terminal; the airport has official taxi partners, and you can also order by app.',
          'Такси стоят прямо перед терминалом; у аэропорта есть официальные партнёры-такси, можно вызвать и через приложение.',
          'Taksiler terminalin hemen önünde bekler; havalimanının resmi taksi ortakları vardır, uygulamayla da çağrılabilir.',
        ),
        source: 'https://airport.ee/en/taxi/',
      },
    ],
  }),

  ap('TIA', {
    official: 'https://www.tirana-airport.com/',
    source: `${TIA}/15/By-Bus`,
    terminals: terms(null),
    note: 'tirana-airport.com bus, taxi and shuttle pages; bus 400 ALL / €4.50, every hour 24/7, ~30 min, and official taxi (AHA) ~2,200 ALL, 20–25 min printed',
    rows: [
      {
        mode: 'shuttle',
        title: L(
          'Tirana – Hava limanı avtobusu',
          'Tirana – Airport bus',
          'Автобус Тирана – аэропорт',
          'Tiran – Havalimanı otobüsü',
        ),
        to: L(
          'Tirana mərkəzi (Opera və Balet Teatrının arxası)',
          'Tirana centre (behind the Opera and Ballet Theatre)',
          'центра Тираны (за Театром оперы и балета)',
          'Tiran merkezi (Opera ve Bale Tiyatrosu’nun arkası)',
        ),
        min: 30,
        every: 60,
        price: [400, 400, 'ALL'],
        basis: 'official',
        extra: L(
          'Avtobus 24 saat, hər tam saatda yola düşür; qiymət 400 lek və ya 4,50 €.',
          'The bus runs 24/7, leaving every full hour; the fare is 400 lek or €4.50.',
          'Автобус ходит круглосуточно, каждый час ровно; проезд 400 леков или 4,50 €.',
          'Otobüs 7/24, her saat başı kalkar; ücret 400 lek veya 4,50 €.',
        ),
        source: `${TIA}/15/By-Bus`,
      },
      {
        mode: 'taxi',
        to: L('Tirana mərkəzi', 'Tirana centre', 'центра Тираны', 'Tiran merkezi'),
        min: 25,
        price: [2200, 2200, 'ALL'],
        basis: 'official',
        extra: L(
          'Rəsmi taksiləri Auto Holiday Albania (AHA) işlədir; üzərində “TAXI Tirana Airport” yazılıb. Onlayn əvvəlcədən sifariş etmək olar.',
          'Official taxis are run by Auto Holiday Albania (AHA) and branded “TAXI Tirana Airport”. You can book online in advance.',
          'Официальные такси — Auto Holiday Albania (AHA), с надписью «TAXI Tirana Airport». Можно заказать онлайн заранее.',
          'Resmi taksileri Auto Holiday Albania (AHA) işletir; üzerinde “TAXI Tirana Airport” yazar. İnternetten önceden rezervasyon yapılabilir.',
        ),
        source: `${TIA}/13/By-Taxi`,
      },
    ],
  }),

  ap('TGD', {
    official: 'https://montenegroairports.com/',
    source: 'https://montenegroairports.com/aerodrom-podgorica/parking-i-prevoz/',
    terminals: terms(null),
    note: 'montenegroairports.com Podgorica parking and transport page; buses to the Podgorica bus station (BTC Zeta, MS Tours, Zejdin; tickets on board or online) and taxi operator named; fares not printed',
    rows: [
      {
        mode: 'bus',
        title: L(
          'Avtobus → Podqoritsa avtovağzalı',
          'Bus → Podgorica bus station',
          'Автобус → автовокзал Подгорицы',
          'Otobüs → Podgorica otogarı',
        ),
        to: L(
          'Podqoritsa avtovağzalı',
          'Podgorica bus station',
          'автовокзала Подгорицы',
          'Podgorica otogarı',
        ),
        min: 20,
        price: [3, 5, 'EUR'],
        extra: L(
          'Dayanacaq terminalın qarşısındadır. Bileti avtobusda və ya onlayn almaq olar; Ulsinə də avtobus var.',
          'The stop is in front of the terminal. Buy tickets on board or online; there is also a bus to Ulcinj.',
          'Остановка перед терминалом. Билет в автобусе или онлайн; есть автобус и в Улцинь.',
          'Durak terminalin önündedir. Bilet otobüste veya internetten alınır; Ulcinj’e de otobüs vardır.',
        ),
        source: 'https://montenegroairports.com/aerodrom-podgorica/parking-i-prevoz/',
      },
      {
        mode: 'taxi',
        to: L('Podqoritsa mərkəzi', 'Podgorica centre', 'центра Подгорицы', 'Podgorica merkezi'),
        min: 20,
        price: [10, 15, 'EUR'],
        source: 'https://montenegroairports.com/aerodrom-podgorica/parking-i-prevoz/',
      },
    ],
  }),

  ap('OTP', {
    official: 'https://www.bucharestairports.ro/',
    source: 'https://www.cfrcalatori.ro/bucuresti-nord-aeroport-henri-coanda/',
    terminals: null,
    note: 'bucharestairports.ro Cloudflare check, not bypassed; train from cfrcalatori.ro: București Nord, daily, 20–25 min, 7.00 lei (14 lei from the conductor) printed. Terminals, buses and taxi not drafted',
    rows: [
      {
        mode: 'rail',
        title: L(
          'CFR qatarı → București Nord',
          'CFR train → București Nord',
          'Поезд CFR → București Nord',
          'CFR treni → București Nord',
        ),
        to: 'București Nord',
        min: 25,
        price: [7, 7, 'RON'],
        basis: 'official',
        extra: L(
          'Bileti kassadan, avtomatdan, onlayn və ya qatarda təmassız terminaldan əvvəlcədən alın: konduktordan bilet 14 ley olur.',
          'Buy the ticket before boarding (desk, machine, online or the contactless terminal on the train): from the conductor it costs 14 lei.',
          'Купите билет до посадки (касса, автомат, онлайн или бесконтактный терминал в поезде): у кондуктора он стоит 14 леев.',
          'Bileti binmeden önce alın (gişe, otomat, internet veya trendeki temassız terminal): kondüktörden 14 ley tutar.',
        ),
        ticket: ['online'],
        official: 'https://www.cfrcalatori.ro/',
        source: 'https://www.cfrcalatori.ro/bucuresti-nord-aeroport-henri-coanda/',
      },
    ],
  }),
];

// =====================================================================================

/** Every Europe-list draft (country batches, in the order they were written). */
export const europeGuideDrafts: AirportGuideDraft[] = [
  ...spain,
  ...ukIe,
  ...westEurope,
  ...dePl,
  ...southEurope,
  ...northEast,
];

/** Europe-list airports with no readable official source: only the admin note is written. */
export const europeSourceGaps: AirportSourceGap[] = (
  [
    ['BHX', 'birminghamairport.co.uk shows a Cloudflare check; not bypassed.'],
    ['BRS', 'bristolairport.co.uk shows a Cloudflare check; not bypassed.'],
    ['GLA', 'glasgowairport.com shows a Cloudflare check; not bypassed.'],
    ['ORY', 'parisaeroport.fr shows an Incapsula bot check; not bypassed.'],
    ['NTE', 'nantes.aeroport.fr shows a Cloudflare check; not bypassed.'],
    ['AMS', 'schiphol.nl shows a bot check ("checking your connection"); not bypassed.'],
    ['BRU', 'brusselsairport.be answers Access Denied (403).'],
    [
      'ZRH',
      'flughafen-zuerich.ch loads transport content by script only; no readable transport page found.',
    ],
    ['STR', 'flughafen-stuttgart.de answers Akamai Access Denied.'],
    ['BTS', 'bts.aero shows a Cloudflare check; not bypassed.'],
    ['BUD', 'bud.hu renders content by script only; no readable page.'],
    [
      'LJU',
      'fraport-slovenija.si is the company site without transport details; the passenger site lju-airport.si was not on the allowlist.',
    ],
    ['ZAG', 'zagreb-airport.hr: connection reset on every try.'],
    ['SPU', 'split-airport.hr: connection reset on every try.'],
    ['PRN', 'airportpristina.com: connection reset on every try.'],
    ['SOF', 'sofia-airport.eu: connection reset on every try.'],
    ['CIA', 'adr.it (Aeroporti di Roma) returns an empty bot-check response; not bypassed.'],
    ['LIN', 'milanolinate-airport.com transport page loads by script only (empty text).'],
    ['BGY', 'milanbergamoairport.it shows a Cloudflare check; not bypassed.'],
    ['VCE', 'veniceairport.it answers Access Denied.'],
    ['CTA', 'aeroporto.catania.it renders by script only; no readable transport page.'],
    ['PMO', 'aeroportodipalermo.it shows a Cloudflare check; not bypassed.'],
    ['BRI', 'aeroportidipuglia.it bus page answers 404; no other readable transport page.'],
    ['PSA', 'pisa-airport.com: connection reset on every try.'],
    ['FAO', 'aeroportofaro.pt (ANA) shows an Incapsula bot check; not bypassed.'],
    ['FNC', 'aeroportomadeira.pt (ANA) shows an Incapsula bot check; not bypassed.'],
    ['SKG', 'skg-airport.gr: transport page not found (old path 404, menu link not readable).'],
    ['RHO', 'rho-airport.gr: transport section is an in-page script tab; no readable text.'],
    ['HER', 'heraklion-airport.gr shows a maintenance page / 404.'],
    [
      'CPH',
      'cph.dk answers Access Denied; m.dk not reachable from this session, dsb.dk has no airport page in text.',
    ],
    ['HEL', 'finavia.fi transport page not found (404); hsl.fi answers 403.'],
    ['KEF', 'kefairport.is renders transport by script only; no readable page.'],
    [
      'RIX',
      'riga-airport.com shows a Cloudflare check and rigassatiksme.lv answers 403; not bypassed.',
    ],
    ['VNO', 'vilnius-airport.lt answers 403.'],
    ['KIV', 'airport.md answers 404.'],
    ['MSQ', 'airport.by: connection failed on every try.'],
    ['KBP', 'kbp.aero bus page has no readable text (script / empty editor content).'],
    ['SJJ', 'sarajevo-airport.ba bus page has no readable text (script only).'],
    ['SKP', 'airports.com.mk (TAV) renders by script only; no readable page.'],
    [
      'TIV',
      'montenegroairports.com Tivat transport link redirects to the Podgorica page; no Tivat details.',
    ],
  ] as (readonly [code: string, why: string])[]
).map(([code, why]) => ({
  code,
  adminNote: `${EUROPE_LIST_NOTE}. Agent pass 27 Dec 2026: no readable official source. ${why}`,
}));

/** Official hosts used by the Europe drafts (source and official links), allowed by the owner. */
export const EUROPE_SOURCE_HOSTS = [
  'airport.ee',
  'krakowairport.pl',
  'lotnisko-chopina.pl',
  'maltairport.com',
  'montenegroairports.com',
  'www.aena.es',
  'www.aeroportodinapoli.it',
  'www.aeroportolisboa.pt',
  'www.aeroportoporto.pt',
  'www.aeroportparisbeauvais.com',
  'www.aia.gr',
  'www.airport.gdansk.pl',
  'www.avinor.no',
  'www.belfastairport.com',
  'www.bologna-airport.it',
  'www.bordeaux.aeroport.fr',
  'www.brussels-charleroi-airport.com',
  'www.bucharestairports.ro',
  'www.cfrcalatori.ro',
  'www.dublinairport.com',
  'www.dus.com',
  'www.edinburghairport.com',
  'www.eindhovenairport.nl',
  'www.euroairport.com',
  'www.frankfurt-airport.com',
  'www.gatwickairport.com',
  'www.gatwickexpress.com',
  'www.gva.ch',
  'www.hamburg-airport.de',
  'www.hannover-airport.de',
  'www.hermesairports.com',
  'www.katowice-airport.com',
  'www.koeln-bonn-airport.de',
  'www.london-luton.co.uk',
  'www.lothianbuses.com',
  'www.lux-airport.lu',
  'www.lyonaeroports.com',
  'www.manchesterairport.co.uk',
  'www.marseille.aeroport.fr',
  'www.metrodoporto.pt',
  'www.metrolisboa.pt',
  'www.mobiliteit.lu',
  'www.munich-airport.de',
  'www.oasa.gr',
  'www.rhonexpress.fr',
  'www.sbb.ch',
  'www.stanstedairport.com',
  'www.swedavia.com',
  'www.tirana-airport.com',
  'www.toulouse.aeroport.fr',
  'www.translink.co.uk',
] as const;

export { LANGS as EUROPE_DRAFT_LANGS };
