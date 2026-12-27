/**
 * Airport guide — DRAFT content for the owner's 9 airports, written from official pages
 * (fetched 27 Dec 2026). Part B of docs/specs/2026-12-27-airport-guide.md (owner decision 2).
 *
 * Every text here was drafted by an agent and must be re-checked by an admin against the page in
 * `sourceUrl`, in all four languages, before it is published. The seed writes these as unpublished
 * drafts only (`status` stays `draft`, `published` / `publishedAt` / `routeCheck` are never
 * touched) and only over airports that are still the untouched seed skeleton or this same draft,
 * so admin edits are never overwritten.
 *
 * Prices: `priceBasis: 'official'` = the amount is printed on the operator page in `sourceUrl`;
 * `'estimate'` = no official price was published (or the page could not be read), so the range is
 * a realistic approximation, flagged in the admin-only `adminNote`. Users always see every price
 * as a "təxmini" range (the UI adds the marker).
 *
 * No transit visa rules are drafted (users keep seeing "check the official site").
 *
 * Sources read (27 Dec 2026, one request per page, no bot challenge bypassed):
 * - airport.az: /en/transport/aero-express/, /en/transport/airport-taxi/, /en/airlines-directory/
 * - www.istairport.com: in-city public transport page, FAQ, departing passenger transport page
 * - hava.ist: home, timetable (fares load from s.hava.ist, which is not allowlisted → estimate)
 * - www.sabihagokcen.aero: transport, metro, taxi, Havabus, municipal bus, IST connection pages,
 *   airlines list; www.havabus.com: Taksim and Kadıköy line pages (official fares)
 * - www.rta.ae: nol fares, metro stations map + opening hours, public transport overview
 * - www.sharjahairport.ae: taxis, public transport pages
 * - www.dohahamadairport.com: taxi, bus, metro, limousine pages (no fares published)
 * - tbilisiairport.com: to & from the airport, bus, taxi pages (official fares), airlines list
 * Second pass (27 Dec 2026, hosts newly allowed by the owner):
 * - dubaiairports.ae: airline directory (terminal per airline), metro, bus and taxi pages
 * - metro.gov.az: airport connection page (H1 express bus)
 * - s.hava.ist: the fare API the hava.ist timetable page calls (official Havaist fares)
 * - kutaisi.aero: bus transfer, airport taxi, railway and FAQ pages, airline list
 * - www.dmt.gov.ae: home page (Abu Dhabi Taxi app); the ITC section answers "Request Rejected"
 *   (also after one retry) and was not bypassed
 * Third pass (27 Dec 2026): visitabudhabi.ae (Department of Culture and Tourism – Abu Dhabi):
 *   airport page (Terminal A, AUH Express) and Al Maryah Island page (A1 bus, taxi).
 * Not readable: www.zayedinternationalairport.ae (Cloudflare block, 403), www.itc.gov.ae,
 * www.metro.istanbul and www.qr.com.qa (connection reset), www.srta.gov.ae (script redirect to a
 * 404 page), www.georgianbus.com (redirects to georgianbus.com, not allowlisted), railway.ge (no
 * airport timetable or fares on the readable pages).
 */

export const AIRPORT_DRAFT_VERIFIED_AT = new Date('2026-12-27T00:00:00Z');
export const AIRPORT_DRAFT_VERIFIER = 'draft-agent';

/** Official hosts the owner allowed for airport drafts (sources must be on this list). */
export const AIRPORT_SOURCE_HOSTS = [
  'airport.az',
  'www.istairport.com',
  'www.sabihagokcen.aero',
  'www.dubaiairports.ae',
  'www.sharjahairport.ae',
  'www.zayedinternationalairport.ae',
  'www.dohahamadairport.com',
  'tbilisiairport.com',
  'www.bakubus.az',
  'hava.ist',
  'www.havabus.com',
  'www.metro.istanbul',
  'www.rta.ae',
  'www.qr.com.qa',
  'www.itc.gov.ae',
  'www.srta.gov.ae',
  // Added by the owner for the second pass (27 Dec 2026).
  'kutaisi.aero',
  'www.kutaisi.aero',
  'dubaiairports.ae',
  'metro.gov.az',
  's.hava.ist',
  'www.dmt.gov.ae',
  'dmt.gov.ae',
  'www.georgianbus.com',
  'railway.ge',
  'www.railway.ge',
  // Added for the third pass (27 Dec 2026).
  'visitabudhabi.ae',
] as const;

type L = { az: string; en: string; ru: string; tr: string };
const L = (az: string, en: string, ru: string, tr: string): L => ({ az, en, ru, tr });

export type PriceBasis = 'official' | 'estimate';

export interface AirportTransportDraft {
  kind: 'metro' | 'rail' | 'bus' | 'shuttle' | 'taxi' | 'other';
  title: L;
  text: L;
  /** Minor units (1,30 AZN → 130). */
  priceMin: number | null;
  priceMax: number | null;
  currency: string | null;
  durationMin: number | null;
  officialUrl: string | null;
  sourceUrl: string;
  /** Not stored: where the price comes from (estimates are listed in the admin note). */
  priceBasis: PriceBasis | null;
}

export interface AirportGuideDraft {
  code: string;
  officialUrl: string;
  sourceUrl: string;
  terminals: L | null;
  cityNote: L | null;
  /** Admin only (max 500): which prices / notes are estimates and what is missing. */
  adminNote: string;
  transport: AirportTransportDraft[];
}

/** Owner airports with no readable official source: only an admin note is written. */
export interface AirportSourceGap {
  code: string;
  adminNote: string;
}

// ---------- Sources ----------

const GYD_AIRLINES = 'https://airport.az/en/airlines-directory/';
const GYD_AERO = 'https://airport.az/en/transport/aero-express/';
const GYD_TAXI = 'https://airport.az/en/transport/airport-taxi/';
const BAKU_METRO_AIRPORT = 'https://metro.gov.az/en/airport-connection';
const HAVAIST_TIMES = 'https://hava.ist/sefer-saatleri.php';

const IST_TRANSPORT =
  'https://www.istairport.com/havalimani/havalimani-ulasim/sehir-ici/toplu-tasima-ile-ulasim';
const IST_TAXI =
  'https://www.istairport.com/ucuslar/havalimani-rehberleri/giden-yolcu-rehberi/hizmetler/ucretsiz-hizmetler/havalimani-ulasim';

const SAW_BASE = 'https://www.sabihagokcen.aero/yolcu-ve-ziyaretciler/ulasim-ve-otopark/ulasim';
const HAVABUS_TAKSIM = 'https://www.havabus.com/yolcuservisi/taksim-sabihagokcenhavalimani.aspx';
const HAVABUS_KADIKOY = 'https://www.havabus.com/yolcuservisi/kadikoy-sabihagokcenhavalimani.aspx';

const RTA_FARES = 'https://www.rta.ae/wps/portal/rta/ae/public-transport/Nol-Fares?lang=en';
const DXB_AIRLINES = 'https://dubaiairports.ae/airlines';
const DXB_METRO = 'https://dubaiairports.ae/transport/metro';
const DXB_BUS = 'https://dubaiairports.ae/transport/bus';
const DXB_TAXI = 'https://dubaiairports.ae/transport/taxi';

const AUH_VAD =
  'https://visitabudhabi.ae/en/plan-your-trip/travelling-to-abu-dhabi/abu-dhabi-international-airport';
const AUH_VAD_MARYAH = 'https://visitabudhabi.ae/en/where-to-go/islands/al-maryah-island';

const KUT_BASE = 'https://kutaisi.aero/en';
const KUT_FAQ = `${KUT_BASE}/faq`;
const KUT_BUS = `${KUT_BASE}/transport/bus-transfer`;
const KUT_TAXI = `${KUT_BASE}/transport/airport-taxi`;
const KUT_RAIL = `${KUT_BASE}/transport/railway`;

const SHJ_TAXIS = 'https://www.sharjahairport.ae/en/traveller/to-and-from-the-airport/taxis/';
const SHJ_TRANSPORT =
  'https://www.sharjahairport.ae/en/traveller/to-and-from-the-airport/transportation/';

const DOH_BASE = 'https://www.dohahamadairport.com/airport-guide/to-from-the-airport';

const TBS_TOFROM = 'https://tbilisiairport.com/en-EN/passenger-guide/to-from-the-airport';
const TBS_BUS = `${TBS_TOFROM}/page/bus`;
const TBS_TAXI = `${TBS_TOFROM}/page/taxi`;

// ---------- Drafts ----------

export const airportGuideDrafts: AirportGuideDraft[] = [
  {
    code: 'GYD',
    officialUrl: 'https://airport.az/en/',
    sourceUrl: GYD_AIRLINES,
    terminals: L(
      'Terminal 1 — beynəlxalq reyslərin əksəriyyəti. AZAL (Azerbaijan Airlines, J2) Terminal 1-in A zonasından uçur. Turkish Airlines, Qatar Airways, flydubai, Pegasus, Air Arabia və başqa xarici aviaşirkətlərin çoxu Terminal 1-in B zonasındadır. Terminal 2-dən Wizz Air, Israir, Arkia və FlyArystan uçur. Siyahı dəyişə bilər: terminalı biletinizdə və aviaşirkətdə yoxlayın.',
      'Terminal 1 handles most international flights. AZAL (Azerbaijan Airlines, J2) departs from Terminal 1, Zone A. Most foreign airlines, such as Turkish Airlines, Qatar Airways, flydubai, Pegasus and Air Arabia, use Terminal 1, Zone B. Wizz Air, Israir, Arkia and FlyArystan use Terminal 2. The list can change: check the terminal on your ticket and with your airline.',
      'Терминал 1 обслуживает большинство международных рейсов. AZAL (Azerbaijan Airlines, J2) вылетает из Терминала 1, зона A. Большинство иностранных авиакомпаний — Turkish Airlines, Qatar Airways, flydubai, Pegasus, Air Arabia и другие — в Терминале 1, зона B. Из Терминала 2 летают Wizz Air, Israir, Arkia и FlyArystan. Список может меняться: проверяйте терминал в билете и у авиакомпании.',
      'Uluslararası uçuşların çoğu Terminal 1’den yapılır. AZAL (Azerbaijan Airlines, J2) Terminal 1, A bölgesinden uçar. Turkish Airlines, Qatar Airways, flydubai, Pegasus ve Air Arabia gibi yabancı havayollarının çoğu Terminal 1, B bölgesindedir. Wizz Air, Israir, Arkia ve FlyArystan Terminal 2’yi kullanır. Liste değişebilir: terminali biletinizde ve havayolunuzda kontrol edin.',
    ),
    cityNote: L(
      'Bakıda beynəlxalq reyslər üçün əsas hava limanı budur.',
      'This is Baku’s main airport for international flights.',
      'Это главный аэропорт Баку для международных рейсов.',
      'Bakü’nün uluslararası uçuşlar için ana havalimanı burasıdır.',
    ),
    adminNote:
      'Agent draft 27 Dec 2026 (airport.az, metro.gov.az). Official: H1 Aeroexpress 1,30 AZN + BakuCard 2 AZN, ~30 min; metro/city bus 0,40–1,00 AZN. Interval differs: airport.az every 20 min, metro.gov.az every 15 min (text says 15–20). Estimate (not from official page): Baku Taxi 20–35 AZN, ~30 min. No other airport bus line published. City note from general knowledge.',
    transport: [
      {
        kind: 'bus',
        title: L(
          'H1 Aeroekspress avtobusu → 28 May (Dəmir yolu vağzalı)',
          'H1 Aeroexpress bus → 28 May (Railway Station)',
          'Автобус H1 Aeroexpress → 28 Мая (ж/д вокзал)',
          'H1 Aeroexpress otobüsü → 28 May (Tren Garı)',
        ),
        text: L(
          'Terminal 1 və Terminal 2-dən 28 May metro stansiyasına (Bakı Dəmir yolu vağzalı) gedir, yolda Suraxanı körpüsü və Koroğlu metro stansiyasında dayanır. 06:00–23:15 arası hər 15–20 dəqiqədən, gecə hər 45 dəqiqədən bir. Ödəniş BakıKart (terminal çıxışındakı avtomatlarda, kart 2 AZN; bir kartla bir neçə nəfər ödəyə bilər) və ya təmassız bank kartı ilə. Yol təxminən 30 dəqiqədir, tıxacdan asılıdır.',
          'Runs from Terminal 1 and Terminal 2 to 28 May metro station (Baku Railway Station), stopping at Surakhani bridge and Koroghlu metro station. Every 15–20 minutes from 06:00 to 23:15, every 45 minutes at night. Pay with a BakuCard (machines outside the terminal exits, card 2 AZN; one card can pay for a group) or a contactless bank card. About 30 minutes, depending on traffic.',
          'Идёт от Терминала 1 и Терминала 2 до станции метро «28 Мая» (Бакинский ж/д вокзал) с остановками у Сураханского моста и станции метро «Короглу». С 06:00 до 23:15 каждые 15–20 минут, ночью каждые 45 минут. Оплата картой BakuCard (автоматы у выходов из терминала, карта 2 AZN; одной картой может платить группа) или бесконтактной банковской картой. В пути около 30 минут, в зависимости от пробок.',
          'Terminal 1 ve Terminal 2’den 28 May metro istasyonuna (Bakü Tren Garı) gider; Surahanı köprüsü ve Koroğlu metro istasyonunda durur. 06:00–23:15 arası 15–20 dakikada bir, gece 45 dakikada bir. Ödeme BakıKart (terminal çıkışlarındaki makinelerde, kart 2 AZN; tek kartla bir grup ödeyebilir) veya temassız banka kartı ile. Yolculuk trafiğe göre yaklaşık 30 dakika.',
        ),
        priceMin: 130,
        priceMax: 130,
        currency: 'AZN',
        durationMin: 30,
        officialUrl: BAKU_METRO_AIRPORT,
        sourceUrl: GYD_AERO,
        priceBasis: 'official',
      },
      {
        kind: 'metro',
        title: L(
          'Metro (Koroğlu və ya 28 May stansiyasından)',
          'Metro (from Koroghlu or 28 May station)',
          'Метро (от станции «Короглу» или «28 Мая»)',
          'Metro (Koroğlu veya 28 May istasyonundan)',
        ),
        text: L(
          'Hava limanının yanında metro yoxdur: H1 avtobusu ilə Koroğlu və ya 28 May stansiyasına çatın və metroya keçin. Metro və şəhər avtobusları üçün bir gediş 0,40–1,00 AZN-dir, BakıKart ilə ödənilir. Yol vaxtı təyinat yerindən asılıdır; qiymət təxminidir.',
          'There is no metro at the airport: take the H1 bus to Koroghlu or 28 May station and change to the metro. One metro or city bus trip costs 0.40–1.00 AZN, paid with a BakuCard. Travel time depends on where you go; the price is approximate.',
          'У аэропорта нет метро: доедьте автобусом H1 до станции «Короглу» или «28 Мая» и пересядьте на метро. Поездка на метро или городском автобусе стоит 0,40–1,00 AZN, оплата картой BakuCard. Время в пути зависит от места назначения; цена примерная.',
          'Havalimanında metro yoktur: H1 otobüsüyle Koroğlu veya 28 May istasyonuna gidip metroya geçin. Metro veya şehir otobüsünde bir yolculuk 0,40–1,00 AZN’dir, BakıKart ile ödenir. Süre gideceğiniz yere bağlıdır; fiyat yaklaşıktır.',
        ),
        priceMin: 40,
        priceMax: 100,
        currency: 'AZN',
        durationMin: null,
        officialUrl: BAKU_METRO_AIRPORT,
        sourceUrl: GYD_AERO,
        priceBasis: 'official',
      },
      {
        kind: 'taxi',
        title: L(
          'Baku Taxi (rəsmi taksi)',
          'Baku Taxi (official taxi)',
          'Baku Taxi (официальное такси)',
          'Baku Taxi (resmi taksi)',
        ),
        text: L(
          'Baku Taxi dayanacağı Terminal 1-in çıxışındadır. Taksini Terminal 1-dəki köşkdən, 1000 nömrəli zəng mərkəzindən və ya tətbiqdən sifariş edə bilərsiniz. Qiymət məsafəyə görə hesablanır; şəhər mərkəzinə qiymət və vaxt təxminidir.',
          'The Baku Taxi stand is at the Terminal 1 exit. Book at the Baku Taxi booth in Terminal 1, through the 1000 call centre or in the app. The fare is calculated by distance; the price and time to the centre are approximate.',
          'Стоянка Baku Taxi — у выхода из Терминала 1. Заказать можно на стойке Baku Taxi в Терминале 1, по номеру 1000 или в приложении. Цена считается по расстоянию; цена и время до центра примерные.',
          'Baku Taxi durağı Terminal 1 çıkışındadır. Terminal 1’deki Baku Taxi kontuarından, 1000 çağrı merkezinden veya uygulamadan çağırabilirsiniz. Ücret mesafeye göre hesaplanır; merkeze fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 2000,
        priceMax: 3500,
        currency: 'AZN',
        durationMin: 30,
        officialUrl: GYD_TAXI,
        sourceUrl: GYD_TAXI,
        priceBasis: 'estimate',
      },
    ],
  },
  {
    code: 'IST',
    officialUrl: 'https://www.istairport.com/',
    sourceUrl: IST_TRANSPORT,
    terminals: L(
      'Bir böyük terminal binasıdır: beynəlxalq və daxili reyslər eyni binada, ayrı bölmələrdədir. Havaist və İETT avtobusları -2 mərtəbədəki nəqliyyat səviyyəsindən (Ulaşım Katı) yola düşür: gediş və ya gəliş mərtəbəsində girişlərin yanındakı liftlərlə -2-yə enin. Metro stansiyası hava limanının içindədir, yönləndirmələrə baxın.',
      'One large terminal building: international and domestic flights are in separate areas of the same building. Havaist and İETT buses leave from the transport level on floor -2 (Ulaşım Katı): take the lifts next to the entrances on the departures or arrivals floor. The metro station is inside the airport; follow the signs.',
      'Один большой терминал: международные и внутренние рейсы — в разных зонах одного здания. Автобусы Havaist и İETT отправляются с транспортного уровня на этаже -2 (Ulaşım Katı): спуститесь на лифтах у входов на этаже вылета или прилёта. Станция метро находится в аэропорту — идите по указателям.',
      'Tek büyük terminal binası: dış hatlar ve iç hatlar aynı binada, ayrı bölümlerdedir. Havaist ve İETT otobüsleri -2 Ulaşım Katı’ndan kalkar: giden veya gelen yolcu katındaki giriş kapılarının yanındaki asansörlerle -2’ye inin. Metro istasyonu havalimanının içindedir; yönlendirmeleri izleyin.',
    ),
    cityNote: L(
      'İstanbulun ikinci hava limanı Sabiha Gökçen (SAW) şəhərin Asiya tərəfindədir. İki hava limanı arasında Havaist avtobusu işləyir; yol tıxacdan asılı olaraq təxminən 1,5–2 saatdır.',
      'Istanbul’s second airport, Sabiha Gökçen (SAW), is on the Asian side. Havaist buses link the two airports; the ride takes about 1.5–2 hours depending on traffic.',
      'Второй аэропорт Стамбула — Сабиха Гёкчен (SAW) — на азиатской стороне. Между аэропортами ходит автобус Havaist; в пути примерно 1,5–2 часа, в зависимости от пробок.',
      'İstanbul’un ikinci havalimanı Sabiha Gökçen (SAW) Anadolu yakasındadır. İki havalimanı arasında Havaist otobüsü çalışır; yolculuk trafiğe göre yaklaşık 1,5–2 saattir.',
    ),
    adminNote:
      'Agent draft 27 Dec 2026 (istairport.com, hava.ist). Official: Havaist fares and average times per line from the s.hava.ist fare API used by the hava.ist timetable (Taksim 470, Sultanahmet 420, Aksaray 470, Kadıköy 515 TRY). Estimates (not from an official page): M11 metro 60–110 TRY ~35 min, taxi to Taksim 1300–2000 TRY ~60 min, IST↔SAW time. metro.istanbul refused the connection.',
    transport: [
      {
        kind: 'metro',
        title: L(
          'Metro M11 → Gayrettepe',
          'Metro M11 → Gayrettepe',
          'Метро M11 → Гайреттепе',
          'Metro M11 → Gayrettepe',
        ),
        text: L(
          'M11 xətti hava limanını Kağıthane və Gayrettepe ilə birləşdirir (Gayrettepedə M2 xəttinə keçid var). 2026-cı ilin iyunundan xətt Halkalıya qədər uzadılıb. Biletin qiymətini və ödəniş üsullarını stansiyada yoxlayın; aşağıdakı qiymət təxminidir.',
          'Line M11 links the airport with Kağıthane and Gayrettepe (change to line M2 at Gayrettepe). Since June 2026 the line also runs to Halkalı. Check the fare and ways to pay at the station; the price below is approximate.',
          'Линия M11 связывает аэропорт с Кягытхане и Гайреттепе (в Гайреттепе — пересадка на M2). С июня 2026 года линия продлена до Халкалы. Цену и способы оплаты уточняйте на станции; цена ниже примерная.',
          'M11 hattı havalimanını Kağıthane ve Gayrettepe’ye bağlar (Gayrettepe’de M2 hattına aktarma). Haziran 2026’dan beri hat Halkalı’ya kadar uzanır. Ücreti ve ödeme yöntemlerini istasyonda kontrol edin; aşağıdaki fiyat yaklaşıktır.',
        ),
        priceMin: 6000,
        priceMax: 11000,
        currency: 'TRY',
        durationMin: 35,
        officialUrl: null,
        sourceUrl: IST_TRANSPORT,
        priceBasis: 'estimate',
      },
      {
        kind: 'shuttle',
        title: L(
          'Havaist avtobusu → Taksim, Sultanahmet, Kadıköy',
          'Havaist bus → Taksim, Sultanahmet, Kadıköy',
          'Автобус Havaist → Таксим, Султанахмет, Кадыкёй',
          'Havaist otobüsü → Taksim, Sultanahmet, Kadıköy',
        ),
        text: L(
          'Havaist avtobusları -2 mərtəbədən (Ulaşım Katı) yola düşür. Hava limanından: Taksim (HVL-9, peron 16) 470 TRY, təxminən 90 dəq.; Sultanahmet (HVL-13, peron 11) 420 TRY, təxminən 110 dəq.; Aksaray (HVL-1) 470 TRY; Kadıköy (HVL-6, peron 14) 515 TRY, təxminən 120 dəq. Ödəniş avtobusda bank kartı ilə, satış məntəqələrində nağd və ya Havaist tətbiqində. Vaxt tıxacdan asılıdır.',
          'Havaist buses leave from floor -2 (Ulaşım Katı). From the airport: Taksim (HVL-9, platform 16) 470 TRY, about 90 min; Sultanahmet (HVL-13, platform 11) 420 TRY, about 110 min; Aksaray (HVL-1) 470 TRY; Kadıköy (HVL-6, platform 14) 515 TRY, about 120 min. Pay by bank card on board, in cash at ticket points or in the Havaist app. Times depend on traffic.',
          'Автобусы Havaist отправляются с этажа -2 (Ulaşım Katı). Из аэропорта: Таксим (HVL-9, перрон 16) 470 TRY, около 90 мин; Султанахмет (HVL-13, перрон 11) 420 TRY, около 110 мин; Аксарай (HVL-1) 470 TRY; Кадыкёй (HVL-6, перрон 14) 515 TRY, около 120 мин. Оплата банковской картой в автобусе, наличными в пунктах продажи или в приложении Havaist. Время зависит от пробок.',
          'Havaist otobüsleri -2 Ulaşım Katı’ndan kalkar. Havalimanından: Taksim (HVL-9, peron 16) 470 TRY, yaklaşık 90 dk; Sultanahmet (HVL-13, peron 11) 420 TRY, yaklaşık 110 dk; Aksaray (HVL-1) 470 TRY; Kadıköy (HVL-6, peron 14) 515 TRY, yaklaşık 120 dk. Ödeme araçta banka kartı ile, satış noktalarında nakit veya Havaist uygulamasından. Süre trafiğe bağlıdır.',
        ),
        priceMin: 42000,
        priceMax: 51500,
        currency: 'TRY',
        durationMin: 90,
        officialUrl: HAVAIST_TIMES,
        sourceUrl: HAVAIST_TIMES,
        priceBasis: 'official',
      },
      {
        kind: 'bus',
        title: L(
          'İETT şəhər avtobusları',
          'İETT city buses',
          'Городские автобусы İETT',
          'İETT otobüsleri',
        ),
        text: L(
          'İETT-nin 5 xətti hava limanını şəhərlə birləşdirir (məsələn, 4. Levent istiqaməti). Avtobuslar -2 mərtəbədən yola düşür və təkərli kreslo üçün uyğundur. Qiyməti İETT saytında yoxlayın.',
          'Five İETT lines link the airport with the city (for example to 4. Levent). Buses leave from floor -2 and are wheelchair accessible. Check the fare on the İETT website.',
          'Пять линий İETT связывают аэропорт с городом (например, до 4. Левент). Автобусы отправляются с этажа -2 и доступны для колясок. Цену уточняйте на сайте İETT.',
          'İETT’nin 5 hattı havalimanını şehre bağlar (örneğin 4. Levent). Otobüsler -2 kattan kalkar ve tekerlekli sandalyeye uygundur. Ücreti İETT sitesinde kontrol edin.',
        ),
        priceMin: null,
        priceMax: null,
        currency: null,
        durationMin: null,
        officialUrl: null,
        sourceUrl: IST_TRANSPORT,
        priceBasis: null,
      },
      {
        kind: 'taxi',
        title: L('Taksi', 'Taxi', 'Такси', 'Taksi'),
        text: L(
          'Hava limanından şəhərə Havalimanı Taksi Kooperativinin taksiləri işləyir. Qiymət taksometrlə hesablanır və tıxacdan çox asılıdır; Taksimə qiymət və vaxt təxminidir.',
          'Taxis of the airport taxi cooperative run from the airport to the city. The fare is metered and depends a lot on traffic; the price and time to Taksim are approximate.',
          'Из аэропорта в город возят такси аэропортового таксомоторного кооператива. Цена по счётчику и сильно зависит от пробок; цена и время до Таксима примерные.',
          'Havalimanından şehre Havalimanı Taksi Kooperatifi taksileri çalışır. Ücret taksimetreyle hesaplanır ve trafiğe çok bağlıdır; Taksim için fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 130000,
        priceMax: 200000,
        currency: 'TRY',
        durationMin: 60,
        officialUrl: null,
        sourceUrl: IST_TAXI,
        priceBasis: 'estimate',
      },
    ],
  },
  {
    code: 'SAW',
    officialUrl: 'https://www.sabihagokcen.aero/',
    sourceUrl: `${SAW_BASE}`,
    terminals: L(
      'Sabiha Gökçen İstanbulun Asiya tərəfində, Pendik/Kurtköydədir: Kadıköyə təxminən 40 km, Taksimə 50 km. Buradan Pegasus, AJet, AZAL, Qatar Airways, flydubai və başqa aviaşirkətlər uçur. Bütün ictimai nəqliyyat terminalın gəliş mərtəbəsinin qarşısından yola düşür; metro stansiyasının terminala girişi var.',
      'Sabiha Gökçen is on Istanbul’s Asian side, in Pendik/Kurtköy: about 40 km from Kadıköy and 50 km from Taksim. Pegasus, AJet, AZAL, Qatar Airways, flydubai and other airlines fly from here. All public transport leaves from in front of the arrivals floor; the metro station has an entrance from the terminal.',
      'Сабиха Гёкчен — на азиатской стороне Стамбула, в Пендике/Курткёе: около 40 км до Кадыкёя и 50 км до Таксима. Отсюда летают Pegasus, AJet, AZAL, Qatar Airways, flydubai и другие. Весь общественный транспорт отправляется от этажа прилёта; у станции метро есть вход из терминала.',
      'Sabiha Gökçen, İstanbul’un Anadolu yakasında, Pendik/Kurtköy’dedir: Kadıköy’e yaklaşık 40 km, Taksim’e 50 km. Buradan Pegasus, AJet, AZAL, Qatar Airways, flydubai ve diğer havayolları uçar. Tüm toplu taşıma gelen yolcu katının önünden kalkar; metro istasyonunun terminal girişi vardır.',
    ),
    cityNote: L(
      'İstanbul hava limanına (IST) Havaist avtobusu gedir: avtobus gəliş mərtəbəsinin açıq dayanacağından yola düşür. Yol tıxacdan asılı olaraq təxminən 1,5–2 saatdır.',
      'Havaist buses go to Istanbul Airport (IST) from the open car park on the arrivals floor. The ride takes about 1.5–2 hours depending on traffic.',
      'До аэропорта Стамбул (IST) ходит автобус Havaist — от открытой парковки на этаже прилёта. В пути примерно 1,5–2 часа, в зависимости от пробок.',
      'İstanbul Havalimanı’na (IST) Havaist otobüsü gider; gelen yolcu katı açık otoparkından kalkar. Yolculuk trafiğe göre yaklaşık 1,5–2 saattir.',
    ),
    adminNote:
      'Agent draft 27 Dec 2026 (sabihagokcen.aero, havabus.com). Official: Havabus Taksim 485 TRY ~1.5 h, Kadıköy 300 TRY ~60 min. Estimates (not from an official page): M4 metro 30–60 TRY ~60 min to Kadıköy, taxi 1200–2300 TRY ~60 min; SAW↔IST time. metro.istanbul refused the connection.',
    transport: [
      {
        kind: 'metro',
        title: L(
          'Metro M4 → Kadıköy',
          'Metro M4 → Kadıköy',
          'Метро M4 → Кадыкёй',
          'Metro M4 → Kadıköy',
        ),
        text: L(
          'Sabiha Gökçen stansiyası M4 Kadıköy–Tavşantepe xəttindədir; terminaldan birbaşa giriş var. Ayrılıkçeşmədə Marmaraya, Ünalanda metrobusa, Kadıköydə bərə və tramvaya keçmək olar. Qiymət və vaxt təxminidir.',
          'Sabiha Gökçen station is on line M4 Kadıköy–Tavşantepe, with a direct entrance from the terminal. Change to Marmaray at Ayrılık Çeşmesi, to the Metrobüs at Ünalan, and to ferries and the tram at Kadıköy. Price and time are approximate.',
          'Станция Sabiha Gökçen — на линии M4 Кадыкёй–Тавшантепе, вход прямо из терминала. Пересадки: на Marmaray в Айрылыкчешме, на метробус в Юналане, на паромы и трамвай в Кадыкёе. Цена и время примерные.',
          'Sabiha Gökçen istasyonu M4 Kadıköy–Tavşantepe hattındadır; terminalden doğrudan giriş vardır. Ayrılık Çeşmesi’nde Marmaray’a, Ünalan’da Metrobüs’e, Kadıköy’de vapur ve tramvaya aktarma yapılabilir. Fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 3000,
        priceMax: 6000,
        currency: 'TRY',
        durationMin: 60,
        officialUrl: null,
        sourceUrl: `${SAW_BASE}/metro`,
        priceBasis: 'estimate',
      },
      {
        kind: 'shuttle',
        title: L('Havabus → Taksim', 'Havabus → Taksim', 'Havabus → Таксим', 'Havabus → Taksim'),
        text: L(
          'Ağ Havabus avtobusları terminalın gəliş mərtəbəsi çıxışının qarşısından yola düşür və Taksimdə Gezi Parkı metro çıxışında dayanır. Yol təxminən 1,5 saatdır, tıxacdan asılıdır. Gecikən reyslər üçün 01:00–04:00 arası da avtobus var.',
          'White Havabus coaches leave from opposite the arrivals floor exit and stop at the Gezi Parkı metro exit in Taksim. About 1.5 hours, depending on traffic. There are also buses for delayed flights between 01:00 and 04:00.',
          'Белые автобусы Havabus отправляются напротив выхода с этажа прилёта, остановка в Таксиме — у выхода метро Gezi Parkı. В пути около 1,5 часа, в зависимости от пробок. Для задержанных рейсов есть автобусы и с 01:00 до 04:00.',
          'Beyaz Havabus otobüsleri gelen yolcu katı çıkışının karşısından kalkar, Taksim’de Gezi Parkı metro çıkışında durur. Trafiğe göre yaklaşık 1,5 saat. Rötarlı uçuşlar için 01:00–04:00 arası da sefer vardır.',
        ),
        priceMin: 48500,
        priceMax: 48500,
        currency: 'TRY',
        durationMin: 90,
        officialUrl: HAVABUS_TAKSIM,
        sourceUrl: HAVABUS_TAKSIM,
        priceBasis: 'official',
      },
      {
        kind: 'shuttle',
        title: L(
          'Havabus → Kadıköy',
          'Havabus → Kadıköy',
          'Havabus → Кадыкёй',
          'Havabus → Kadıköy',
        ),
        text: L(
          'Havabus Kadıköydə Rıhtım İETT dayanacaqlarında dayanır. Yol təxminən 60 dəqiqədir, tıxacdan asılıdır. Kadıköydən bərə ilə Avropa tərəfinə (Kabataş, Eminönü) keçmək olar.',
          'Havabus stops at the Rıhtım İETT bus stops in Kadıköy. About 60 minutes, depending on traffic. From Kadıköy, ferries cross to the European side (Kabataş, Eminönü).',
          'Havabus останавливается в Кадыкёе у остановок İETT Rıhtım. В пути около 60 минут, в зависимости от пробок. Из Кадыкёя на европейскую сторону (Кабаташ, Эминёню) ходят паромы.',
          'Havabus Kadıköy’de Rıhtım İETT duraklarında durur. Trafiğe göre yaklaşık 60 dakika. Kadıköy’den vapurla Avrupa yakasına (Kabataş, Eminönü) geçebilirsiniz.',
        ),
        priceMin: 30000,
        priceMax: 30000,
        currency: 'TRY',
        durationMin: 60,
        officialUrl: HAVABUS_KADIKOY,
        sourceUrl: HAVABUS_KADIKOY,
        priceBasis: 'official',
      },
      {
        kind: 'bus',
        title: L(
          'İETT avtobusları (E3, E10, 16S və b.)',
          'İETT buses (E3, E10, 16S and more)',
          'Автобусы İETT (E3, E10, 16S и др.)',
          'İETT otobüsleri (E3, E10, 16S vb.)',
        ),
        text: L(
          'E3 (4. Levent), E10 (Kadıköy), 16S (Uzunçayır metrobus), MR60 və 132H (Pendik YHT vağzalı) və başqa xətlər. Qiyməti İETT saytında yoxlayın.',
          'E3 (4. Levent), E10 (Kadıköy), 16S (Uzunçayır Metrobüs), MR60 and 132H (Pendik high-speed train station) and other lines. Check the fare on the İETT website.',
          'E3 (4. Левент), E10 (Кадыкёй), 16S (метробус Узунчайыр), MR60 и 132H (вокзал скоростных поездов Пендик) и другие линии. Цену уточняйте на сайте İETT.',
          'E3 (4. Levent), E10 (Kadıköy), 16S (Metrobüs Uzunçayır), MR60 ve 132H (Pendik YHT) ve diğer hatlar. Ücreti İETT sitesinde kontrol edin.',
        ),
        priceMin: null,
        priceMax: null,
        currency: null,
        durationMin: null,
        officialUrl: null,
        sourceUrl: `${SAW_BASE}/belediye-otobusu`,
        priceBasis: null,
      },
      {
        kind: 'taxi',
        title: L('Taksi', 'Taxi', 'Такси', 'Taksi'),
        text: L(
          'Hava limanında 24 saat taksi xidməti var (0 216 588 12 35). Qiymət taksometrlə hesablanır; Kadıköy və ya Taksimə qiymət və vaxt təxminidir.',
          'Taxis are available 24 hours (0 216 588 12 35). The fare is metered; the price and time to Kadıköy or Taksim are approximate.',
          'Такси работает круглосуточно (0 216 588 12 35). Цена по счётчику; цена и время до Кадыкёя или Таксима примерные.',
          'Havalimanında 7/24 taksi hizmeti vardır (0 216 588 12 35). Ücret taksimetreyle hesaplanır; Kadıköy veya Taksim için fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 120000,
        priceMax: 230000,
        currency: 'TRY',
        durationMin: 60,
        officialUrl: null,
        sourceUrl: `${SAW_BASE}/taksi`,
        priceBasis: 'estimate',
      },
    ],
  },
  {
    code: 'DXB',
    officialUrl: 'https://dubaiairports.ae/',
    sourceUrl: DXB_AIRLINES,
    terminals: L(
      'Terminal 1: AZAL (Azerbaijan Airlines, J2), Turkish Airlines, Qatar Airways, Pegasus, AJet, Air Astana, Uzbekistan Airways, Lufthansa, Saudia və başqa xarici aviaşirkətlərin çoxu. Terminal 2: flydubai, Wizz Air, Georgian Airways və başqaları. Terminal 3: Emirates (həmçinin Qantas, United, Air Canada); flydubai-ın bəzi reysləri də T3-dən. Metronun Qırmızı xəttinin stansiyaları T1 (R14) və T3 (R13) yanındadır. Siyahı dəyişə bilər: terminalı biletinizdə və aviaşirkətdə yoxlayın.',
      'Terminal 1: AZAL (Azerbaijan Airlines, J2), Turkish Airlines, Qatar Airways, Pegasus, AJet, Air Astana, Uzbekistan Airways, Lufthansa, Saudia and most other foreign airlines. Terminal 2: flydubai, Wizz Air, Georgian Airways and others. Terminal 3: Emirates (also Qantas, United, Air Canada); some flydubai flights use T3 too. Red Line metro stations are at T1 (R14) and T3 (R13). The list can change: check the terminal on your ticket and with your airline.',
      'Терминал 1: AZAL (Azerbaijan Airlines, J2), Turkish Airlines, Qatar Airways, Pegasus, AJet, Air Astana, Uzbekistan Airways, Lufthansa, Saudia и большинство других иностранных авиакомпаний. Терминал 2: flydubai, Wizz Air, Georgian Airways и другие. Терминал 3: Emirates (а также Qantas, United, Air Canada); часть рейсов flydubai тоже из T3. Станции Красной линии метро — у T1 (R14) и T3 (R13). Список может меняться: проверяйте терминал в билете и у авиакомпании.',
      'Terminal 1: AZAL (Azerbaijan Airlines, J2), Turkish Airlines, Qatar Airways, Pegasus, AJet, Air Astana, Uzbekistan Airways, Lufthansa, Saudia ve diğer yabancı havayollarının çoğu. Terminal 2: flydubai, Wizz Air, Georgian Airways ve diğerleri. Terminal 3: Emirates (ayrıca Qantas, United, Air Canada); bazı flydubai uçuşları da T3’ten. Kırmızı Hat metro istasyonları T1 (R14) ve T3 (R13) yanındadır. Liste değişebilir: terminali biletinizde ve havayolunuzda kontrol edin.',
    ),
    cityNote: L(
      'Dubayın ikinci hava limanı Al Maktoum (DWC) şəhərin cənubundadır; ora Ibn Battuta və Expo 2020 metro stansiyalarından RTA avtobusu və ya taksi ilə getmək olar. Qonşu Şarqa əmirliyinin hava limanı (SHJ) da yaxındır: biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Dubai’s second airport, Al Maktoum (DWC), is south of the city; reach it by RTA bus or taxi from Ibn Battuta or Expo 2020 metro stations. Sharjah Airport (SHJ) in the neighbouring emirate is also close: check which airport is on your ticket.',
      'Второй аэропорт Дубая — Аль-Мактум (DWC) — на юге города; туда ходят автобусы RTA и такси от станций метро Ibn Battuta и Expo 2020. Рядом и аэропорт соседнего эмирата Шарджа (SHJ): проверяйте, какой аэропорт указан в билете.',
      'Dubai’nin ikinci havalimanı Al Maktoum (DWC) şehrin güneyindedir; Ibn Battuta ve Expo 2020 metro istasyonlarından RTA otobüsü veya taksiyle gidilir. Komşu emirlikteki Şarika Havalimanı (SHJ) da yakındır: biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote:
      'Agent draft 27 Dec 2026 (dubaiairports.ae airline directory + transport pages, rta.ae). Official: metro 4–8.50 AED (red ticket), hours; taxi starting fare AED 25. Estimates (not from an official page): taxi total 60–100 AED ~25 min to Downtown, metro ~30 min. City note: DWC link from dubaiairports.ae; "south of the city" and SHJ from general knowledge.',
    transport: [
      {
        kind: 'metro',
        title: L(
          'Dubay metrosu, Qırmızı xətt',
          'Dubai Metro, Red Line',
          'Метро Дубая, Красная линия',
          'Dubai Metro, Kırmızı Hat',
        ),
        text: L(
          'Terminal 1 və Terminal 3-də Qırmızı xəttin stansiyaları var; bilet və nol kartı terminallardakı kassa və avtomatlarda satılır. Qiymət zonaların sayından asılıdır: nol Red Ticket ilə 4–8,50 AED, nol Silver kartla 3–7,50 AED. Metro bazar ertəsi–cümə axşamı və şənbə 05:00–00:00, cümə 05:00–01:00, bazar 08:00–00:00 işləyir. Mərkəzə (Downtown) vaxt təxminidir.',
          'Terminal 1 and Terminal 3 have Red Line stations; tickets and nol cards are sold at the ticket offices and machines in the terminals. The fare depends on how many zones you cross: 4–8.50 AED with a nol Red Ticket, 3–7.50 AED with a nol Silver card. The metro runs Monday–Thursday and Saturday 05:00–00:00, Friday 05:00–01:00, Sunday 08:00–00:00. The time to Downtown is approximate.',
          'У Терминала 1 и Терминала 3 есть станции Красной линии; билеты и карты nol продают в кассах и автоматах терминалов. Цена зависит от числа зон: 4–8,50 AED по nol Red Ticket, 3–7,50 AED по карте nol Silver. Метро работает пн–чт и в субботу 05:00–00:00, в пятницу 05:00–01:00, в воскресенье 08:00–00:00. Время до Даунтауна примерное.',
          'Terminal 1 ve Terminal 3’te Kırmızı Hat istasyonları vardır; bilet ve nol kartı terminallerdeki gişe ve makinelerde satılır. Ücret geçilen bölge sayısına bağlıdır: nol Red Ticket ile 4–8,50 AED, nol Silver kartla 3–7,50 AED. Metro pazartesi–perşembe ve cumartesi 05:00–00:00, cuma 05:00–01:00, pazar 08:00–00:00 çalışır. Downtown’a süre yaklaşıktır.',
        ),
        priceMin: 400,
        priceMax: 850,
        currency: 'AED',
        durationMin: 30,
        officialUrl: DXB_METRO,
        sourceUrl: RTA_FARES,
        priceBasis: 'official',
      },
      {
        kind: 'bus',
        title: L(
          'RTA şəhər avtobusları',
          'RTA city buses',
          'Городские автобусы RTA',
          'RTA şehir otobüsleri',
        ),
        text: L(
          'Avtobus dayanacaqları Terminal 1, 2 və 3-ün gəliş zonasındadır. Yalnız nol kartı ilə ödəniş, nağd qəbul edilmir; kartı terminallarda almaq və artırmaq olar. Marşrut və cədvəli RTA saytında yoxlayın.',
          'Bus stands are at Arrivals in Terminals 1, 2 and 3. Pay with a nol card only; cash is not accepted. You can buy and top up nol cards in the terminals. Check routes and times on the RTA website.',
          'Автобусные остановки — в зоне прилёта Терминалов 1, 2 и 3. Оплата только картой nol, наличные не принимают; карту можно купить и пополнить в терминалах. Маршруты и расписание смотрите на сайте RTA.',
          'Otobüs durakları Terminal 1, 2 ve 3’ün gelen yolcu bölümündedir. Yalnızca nol kartı ile ödeme, nakit kabul edilmez; kart terminallerde alınıp yüklenebilir. Hat ve saatleri RTA sitesinde kontrol edin.',
        ),
        priceMin: null,
        priceMax: null,
        currency: null,
        durationMin: null,
        officialUrl: DXB_BUS,
        sourceUrl: DXB_BUS,
        priceBasis: null,
      },
      {
        kind: 'taxi',
        title: L(
          'Taksi (Dubai Taxi)',
          'Taxi (Dubai Taxi)',
          'Такси (Dubai Taxi)',
          'Taksi (Dubai Taxi)',
        ),
        text: L(
          'Dubai Taxi (DTC) taksiləri hər terminalda ayrılmış dayanacaqlarda 24/7 gözləyir. Başlanğıc qiymət 25 AED-dir, üstünə məsafəyə görə ödəniş gəlir. Mərkəzə (Downtown) ümumi qiymət və vaxt təxminidir.',
          'Dubai Taxi (DTC) cars wait 24/7 at the taxi ranks of each terminal. The starting fare is AED 25, plus a charge by distance. The total price and time to Downtown are approximate.',
          'Такси Dubai Taxi (DTC) ждут круглосуточно на стоянках у каждого терминала. Посадка стоит 25 AED, далее оплата по расстоянию. Общая цена и время до Даунтауна примерные.',
          'Dubai Taxi (DTC) taksileri her terminaldeki taksi duraklarında 7/24 bekler. Açılış ücreti 25 AED’dir, üzerine mesafeye göre ücret eklenir. Downtown’a toplam fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 6000,
        priceMax: 10000,
        currency: 'AED',
        durationMin: 25,
        officialUrl: DXB_TAXI,
        sourceUrl: DXB_TAXI,
        priceBasis: 'estimate',
      },
    ],
  },
  {
    code: 'SHJ',
    officialUrl: 'https://www.sharjahairport.ae/en/',
    sourceUrl: SHJ_TRANSPORT,
    terminals: L(
      'Taksi dayanacaqları hər terminalın gəliş səviyyəsindədir. Air Arabia avtobusları hava limanından Dubay, Əbu-Dabi, Əl-Ayn və Ras-əl-Xeymaya gedir.',
      'Taxi stands are on the arrivals level of each terminal. Air Arabia coaches run from the airport to Dubai, Abu Dhabi, Al Ain and Ras Al Khaimah.',
      'Стоянки такси — на уровне прилёта каждого терминала. Автобусы Air Arabia ходят из аэропорта в Дубай, Абу-Даби, Аль-Айн и Рас-эль-Хайму.',
      'Taksi durakları her terminalin gelen yolcu katındadır. Air Arabia otobüsleri havalimanından Dubai, Abu Dabi, Al Ain ve Ras Al Hayme’ye gider.',
    ),
    cityNote: L(
      'Dubay Beynəlxalq Hava Limanı (DXB) yaxındır, amma ayrı hava limanıdır: biletinizdə SHJ yoxsa DXB yazıldığını yoxlayın. Dubaya Air Arabia avtobusu və ya taksi ilə getmək olar.',
      'Dubai International (DXB) is nearby but a different airport: check whether your ticket says SHJ or DXB. You can reach Dubai by Air Arabia coach or taxi.',
      'Аэропорт Дубая (DXB) рядом, но это другой аэропорт: проверяйте, SHJ или DXB указан в билете. До Дубая можно доехать автобусом Air Arabia или на такси.',
      'Dubai Uluslararası Havalimanı (DXB) yakındır ama ayrı bir havalimanıdır: biletinizde SHJ mi DXB mi yazdığını kontrol edin. Dubai’ye Air Arabia otobüsü veya taksiyle gidebilirsiniz.',
    ),
    adminNote:
      'Agent draft 27 Dec 2026 (sharjahairport.ae). Official: taxi airport surcharge AED 20; Air Arabia coach to Dubai Al Ghurair AED 20 (airport page may be dated, re-check with Air Arabia). Estimates: taxi to Sharjah centre 35–60 AED ~20 min, coach ~45 min. srta.gov.ae could not be read (404 after redirect): local buses not drafted.',
    transport: [
      {
        kind: 'taxi',
        title: L('Sharjah Taxi', 'Sharjah Taxi', 'Sharjah Taxi', 'Sharjah Taxi'),
        text: L(
          'Taksilər 24 saat işləyir, qiymət taksometrlə hesablanır; hava limanından başlayan hər səfərə 20 AED əlavə haqq gəlir. Ailə və yalnız qadınlar üçün taksilər də var. Sifariş: 600 525 252. Şarqa mərkəzinə ümumi qiymət və vaxt təxminidir.',
          'Taxis run 24 hours and are metered; every trip from the airport has an AED 20 airport surcharge. Family and ladies-only taxis are also available. Booking: 600 525 252. The total price and time to central Sharjah are approximate.',
          'Такси работают круглосуточно, по счётчику; к каждой поездке из аэропорта добавляется сбор 20 AED. Есть семейные и женские такси. Заказ: 600 525 252. Общая цена и время до центра Шарджи примерные.',
          'Taksiler 7/24 çalışır ve taksimetrelidir; havalimanından başlayan her yolculuğa 20 AED havalimanı ek ücreti eklenir. Aile ve yalnız kadınlar için taksiler de vardır. Rezervasyon: 600 525 252. Şarika merkezine toplam fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 3500,
        priceMax: 6000,
        currency: 'AED',
        durationMin: 20,
        officialUrl: SHJ_TAXIS,
        sourceUrl: SHJ_TAXIS,
        priceBasis: 'estimate',
      },
      {
        kind: 'shuttle',
        title: L(
          'Air Arabia avtobusu → Dubay (Al Ghurair Centre)',
          'Air Arabia coach → Dubai (Al Ghurair Centre)',
          'Автобус Air Arabia → Дубай (Al Ghurair Centre)',
          'Air Arabia otobüsü → Dubai (Al Ghurair Centre)',
        ),
        text: L(
          'Air Arabia avtobusları Dubayda Al Ghurair Centre-ə gedir: hava limanından 08:00–23:30, hava limanına 10:30–23:30. Bir istiqamət 20 AED. Cədvəli səfərdən əvvəl yoxlayın; yol vaxtı təxminidir.',
          'Air Arabia coaches go to Al Ghurair Centre in Dubai: from the airport 08:00–23:30, to the airport 10:30–23:30. AED 20 one way. Check the timetable before you travel; the travel time is approximate.',
          'Автобусы Air Arabia идут в Al Ghurair Centre в Дубае: из аэропорта 08:00–23:30, в аэропорт 10:30–23:30. В одну сторону 20 AED. Расписание проверяйте перед поездкой; время в пути примерное.',
          'Air Arabia otobüsleri Dubai’de Al Ghurair Centre’a gider: havalimanından 08:00–23:30, havalimanına 10:30–23:30. Tek yön 20 AED. Seyahatten önce saatleri kontrol edin; yolculuk süresi yaklaşıktır.',
        ),
        priceMin: 2000,
        priceMax: 2000,
        currency: 'AED',
        durationMin: 45,
        officialUrl: SHJ_TRANSPORT,
        sourceUrl: SHJ_TRANSPORT,
        priceBasis: 'official',
      },
    ],
  },
  {
    code: 'DOH',
    officialUrl: 'https://www.dohahamadairport.com/',
    sourceUrl: `${DOH_BASE}/metro`,
    terminals: L(
      'Həmad Beynəlxalq Hava Limanında sərnişinlər bir terminaldan istifadə edir. Gəliş zalında taksi pavilyonu solda, avtobus pavilyonu sağdadır; hava limanının öz metro stansiyası var.',
      'Passengers at Hamad International use one terminal. In the Arrivals Hall the taxi pavilion is on the left and the bus pavilion on the right; the airport has its own metro station.',
      'Пассажиры аэропорта Хамад пользуются одним терминалом. В зале прилёта павильон такси — слева, автобусный павильон — справа; у аэропорта есть своя станция метро.',
      'Hamad Uluslararası Havalimanı’nda yolcular tek terminal kullanır. Gelen yolcu salonunda taksi alanı solda, otobüs alanı sağdadır; havalimanının kendi metro istasyonu vardır.',
    ),
    cityNote: null,
    adminNote:
      'Agent draft 27 Dec 2026 (dohahamadairport.com). No fares on the airport pages: all prices are estimates (metro QAR 2–3 per trip, travel card extra; Karwa taxi 40–80 QAR) and all durations estimates. qr.com.qa refused the connection; metrotram.qa / karwa.qa / mowasalat are not allowlisted. No city note.',
    transport: [
      {
        kind: 'metro',
        title: L('Doha metrosu', 'Doha Metro', 'Метро Дохи', 'Doha Metrosu'),
        text: L(
          'Hava limanının metro stansiyası həftənin 7 günü işləyir və şəhərin mərkəzi, turistik və işgüzar rayonlarına gedir. İş saatlarını və xətt xəritəsini Doha Metro saytında (metrotram.qa) yoxlayın. Qiymət və vaxt təxminidir.',
          'The airport metro station runs 7 days a week and connects to the city’s central, tourist and business districts. Check opening hours and the line map on the Doha Metro website (metrotram.qa). Price and time are approximate.',
          'Станция метро в аэропорту работает 7 дней в неделю и связывает его с центром, туристическими и деловыми районами. Часы работы и схему линий смотрите на сайте Doha Metro (metrotram.qa). Цена и время примерные.',
          'Havalimanı metro istasyonu haftanın 7 günü çalışır ve şehrin merkezi, turistik ve iş bölgelerine bağlanır. Çalışma saatlerini ve hat haritasını Doha Metro sitesinde (metrotram.qa) kontrol edin. Fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 200,
        priceMax: 300,
        currency: 'QAR',
        durationMin: 20,
        officialUrl: `${DOH_BASE}/metro`,
        sourceUrl: `${DOH_BASE}/metro`,
        priceBasis: 'estimate',
      },
      {
        kind: 'taxi',
        title: L('Karwa taksisi', 'Karwa taxi', 'Такси Karwa', 'Karwa taksi'),
        text: L(
          'Rəsmi taksilər (Karwa, Mowasalat) gəliş zalının sol ucundakı taksi pavilyonundandır; yalnız oradan minin. Sedan və miniven seçmək olar. Əvvəlcədən Karwa tətbiqi və ya +974 800 8294 ilə sifariş etmək mümkündür. Mərkəzə qiymət və vaxt təxminidir.',
          'Official taxis (Karwa, run by Mowasalat) leave from the taxi pavilion at the left end of the Arrivals Hall; board only there. You can choose a sedan or a van. Advance booking via the Karwa app or +974 800 8294. The price and time to the centre are approximate.',
          'Официальные такси (Karwa, Mowasalat) — в павильоне такси в левом конце зала прилёта; садитесь только там. Можно выбрать седан или минивэн. Заранее — через приложение Karwa или по +974 800 8294. Цена и время до центра примерные.',
          'Resmi taksiler (Karwa, Mowasalat) gelen yolcu salonunun sol ucundaki taksi alanından kalkar; yalnızca oradan binin. Sedan veya minivan seçebilirsiniz. Önceden Karwa uygulaması veya +974 800 8294 ile rezervasyon yapılabilir. Merkeze fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 4000,
        priceMax: 8000,
        currency: 'QAR',
        durationMin: 25,
        officialUrl: `${DOH_BASE}/Taxi`,
        sourceUrl: `${DOH_BASE}/Taxi`,
        priceBasis: 'estimate',
      },
      {
        kind: 'bus',
        title: L(
          'Şəhər avtobusları (Mowasalat)',
          'City buses (Mowasalat)',
          'Городские автобусы (Mowasalat)',
          'Şehir otobüsleri (Mowasalat)',
        ),
        text: L(
          'Avtobuslar gəliş zalının sağındakı avtobus pavilyonundan yola düşür; baqaj üçün yer var. Marşrut xəritələri hava limanının saytındadır. Qiyməti rəsmi saytda yoxlayın.',
          'Buses leave from the bus pavilion to the right of the Arrivals Hall and have luggage space. Route maps are on the airport website. Check the fare on the official site.',
          'Автобусы отправляются из автобусного павильона справа от зала прилёта, есть место для багажа. Схемы маршрутов — на сайте аэропорта. Цену уточняйте на официальном сайте.',
          'Otobüsler gelen yolcu salonunun sağındaki otobüs alanından kalkar; bagaj yeri vardır. Hat haritaları havalimanı sitesindedir. Ücreti resmi sitede kontrol edin.',
        ),
        priceMin: null,
        priceMax: null,
        currency: null,
        durationMin: null,
        officialUrl: `${DOH_BASE}/bus`,
        sourceUrl: `${DOH_BASE}/bus`,
        priceBasis: null,
      },
    ],
  },
  {
    code: 'TBS',
    officialUrl: 'https://tbilisiairport.com/en-EN/',
    sourceUrl: TBS_TOFROM,
    terminals: L(
      'Tbilisi hava limanının bir sərnişin terminalı var; gəliş və gediş zalları eyni binadadır. AZAL (Azerbaijan Airlines) buradan uçan aviaşirkətlər siyahısındadır. Avtobus dayanacağı və taksilər gəliş zalının qarşısındadır.',
      'Tbilisi has one passenger terminal, with arrivals and departures in the same building. AZAL (Azerbaijan Airlines) is on the list of airlines flying here. The bus stop and taxis are in front of the Arrivals Hall.',
      'В Тбилиси один пассажирский терминал, залы прилёта и вылета в одном здании. AZAL (Azerbaijan Airlines) есть в списке авиакомпаний аэропорта. Автобусная остановка и такси — перед залом прилёта.',
      'Tiflis’te tek yolcu terminali vardır; gelen ve giden yolcu salonları aynı binadadır. AZAL (Azerbaijan Airlines) buradan uçan havayolları listesindedir. Otobüs durağı ve taksiler gelen yolcu salonunun önündedir.',
    ),
    cityNote: L(
      'Gürcüstanın digər beynəlxalq hava limanları Kutaisi (KUT, Tbilisidən təxminən 230 km qərbdə) və Batumidir. Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Georgia’s other international airports are Kutaisi (KUT, about 230 km west of Tbilisi) and Batumi. Check which airport is on your ticket.',
      'Другие международные аэропорты Грузии — Кутаиси (KUT, примерно в 230 км к западу от Тбилиси) и Батуми. Проверяйте, какой аэропорт указан в билете.',
      'Gürcistan’ın diğer uluslararası havalimanları Kutaisi (KUT, Tiflis’in yaklaşık 230 km batısında) ve Batum’dur. Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote:
      'Agent draft 27 Dec 2026 (tbilisiairport.com). Official: bus 337 1 GEL (90 min) + Metromoney card 2 GEL; taxi fixed 40 GEL to the centre (50 GEL suburbs), 20–30 min. Estimate: bus 337 ~50 min. City note (Kutaisi distance, Batumi) from general knowledge.',
    transport: [
      {
        kind: 'bus',
        title: L(
          '337 nömrəli avtobus → şəhər mərkəzi',
          'Bus 337 → city centre',
          'Автобус 337 → центр города',
          '337 numaralı otobüs → şehir merkezi',
        ),
        text: L(
          'Şəhər avtobusu gəliş zalının qarşısından Tbilisi mərkəzinə (Rustaveli prospekti, Azadlıq meydanı) və Vağzal meydanına gedir, 06:59–22:59 işləyir. 1 GEL ilə 90 dəqiqə limitsiz gediş (Metromoney kartı və ya bank kartı ilə). Metromoney kartı 2 GEL-dir, metro kassalarında satılır. Nağd və ya mobil tətbiqlə ödəsəniz, 90 dəqiqəlik paket işləmir. Yol vaxtı təxminidir.',
          'The city bus runs from in front of the Arrivals Hall to central Tbilisi (Rustaveli Avenue, Freedom Square) and Station Square, 06:59–22:59. 1 GEL gives 90 minutes of unlimited travel (with a Metromoney card or a bank card). The Metromoney card costs 2 GEL at metro ticket offices. Paying in cash or by mobile app does not give the 90-minute package. The travel time is approximate.',
          'Городской автобус идёт от зала прилёта в центр Тбилиси (проспект Руставели, площадь Свободы) и на Вокзальную площадь, 06:59–22:59. 1 GEL — 90 минут поездок без ограничений (картой Metromoney или банковской картой). Карта Metromoney стоит 2 GEL в кассах метро. При оплате наличными или через приложение 90-минутный пакет не действует. Время в пути примерное.',
          'Şehir otobüsü gelen yolcu salonunun önünden Tiflis merkezine (Rustaveli Caddesi, Özgürlük Meydanı) ve İstasyon Meydanı’na gider, 06:59–22:59 arası çalışır. 1 GEL ile 90 dakika sınırsız yolculuk (Metromoney kartı veya banka kartıyla). Metromoney kartı metro gişelerinde 2 GEL’dir. Nakit veya mobil uygulamayla ödemede 90 dakikalık paket geçerli değildir. Yolculuk süresi yaklaşıktır.',
        ),
        priceMin: 100,
        priceMax: 100,
        currency: 'GEL',
        durationMin: 50,
        officialUrl: TBS_BUS,
        sourceUrl: TBS_BUS,
        priceBasis: 'official',
      },
      {
        kind: 'taxi',
        title: L(
          'Taksi (sabit qiymət)',
          'Taxi (fixed fare)',
          'Такси (фиксированная цена)',
          'Taksi (sabit ücret)',
        ),
        text: L(
          'Taksilər gəliş zalının çıxışında, 24 saat işləyir. Şəhər mərkəzinə sabit qiymət 40 GEL, şəhərətrafı ərazilərə 50 GEL. Yol tıxacdan asılı olaraq təxminən 20–30 dəqiqədir.',
          'Taxis wait at the Arrivals Hall curb, 24 hours. Fixed fare to the city centre 40 GEL, to suburbs 50 GEL. The ride takes 20–30 minutes depending on traffic.',
          'Такси ждут у выхода из зала прилёта, круглосуточно. Фиксированная цена до центра 40 GEL, в пригороды 50 GEL. В пути 20–30 минут, в зависимости от пробок.',
          'Taksiler gelen yolcu salonu çıkışında 7/24 bekler. Şehir merkezine sabit ücret 40 GEL, banliyölere 50 GEL. Yolculuk trafiğe göre 20–30 dakikadır.',
        ),
        priceMin: 4000,
        priceMax: 4000,
        currency: 'GEL',
        durationMin: 25,
        officialUrl: TBS_TAXI,
        sourceUrl: TBS_TAXI,
        priceBasis: 'official',
      },
    ],
  },
  {
    code: 'AUH',
    officialUrl: 'https://www.zayedinternationalairport.ae/',
    sourceUrl: AUH_VAD,
    terminals: L(
      'Zayed beynəlxalq hava limanında uçuşlar Terminal A-dan həyata keçirilir; Terminal A Etihad Airways-in əsas bazasıdır (Əbu-Dabi turizm idarəsinin rəsmi saytına görə). Gəliş zalında, taksi dayanacağının yanında turist məlumat mərkəzi var. Terminalı biletinizdə və aviaşirkətdə yoxlayın.',
      'Departures at Zayed International Airport are from Terminal A, the main hub of Etihad Airways (according to the official site of Abu Dhabi’s tourism authority). A visitor information centre is in the arrivals hall next to the taxi stand. Check the terminal on your ticket and with your airline.',
      'Вылеты в аэропорту Заид выполняются из Терминала A — главного хаба Etihad Airways (по данным официального сайта туристического ведомства Абу-Даби). В зале прилёта рядом со стоянкой такси есть информационный центр для туристов. Проверяйте терминал в билете и у авиакомпании.',
      'Zayed Uluslararası Havalimanı’nda gidiş uçuşları Terminal A’dan yapılır; Terminal A, Etihad Airways’in ana üssüdür (Abu Dabi turizm otoritesinin resmî sitesine göre). Geliş salonunda taksi durağının yanında turist danışma merkezi vardır. Terminali biletinizden ve havayolunuzdan kontrol edin.',
    ),
    cityNote: null,
    adminNote:
      'Agent draft 27 Dec 2026 (visitabudhabi.ae, the official site of the Department of Culture and Tourism – Abu Dhabi). zayedinternationalairport.ae Cloudflare 403, itc.gov.ae / dmt.gov.ae ITC rejected, not bypassed. Official: A1 bus AED 4 via Hafilat card, ~50 min; taxi to Al Maryah AED 80–100 (tourism-board approximation); AUH Express to Ibn Battuta (Dubai) 24/7, no fare printed. Estimate (not from official page): AUH Express AED 25–35, ~70 min.',
    transport: [
      {
        kind: 'bus',
        title: L(
          'A1 hava limanı avtobusu → şəhər mərkəzi',
          'A1 airport bus → city centre',
          'Автобус A1 → центр города',
          'A1 havalimanı otobüsü → şehir merkezi',
        ),
        text: L(
          'A1 avtobusu hava limanından şəhər mərkəzinə (Al Zahiyah, Abu Dhabi Mall, Mərkəzi avtovağzal) gedir. Gediş Hafilat kartı ilə 4 AED-dir; yol təxminən 50 dəqiqə çəkir. Qiymət və vaxt təxminidir.',
          'The A1 bus runs from the airport to the city centre (Al Zahiyah, Abu Dhabi Mall, Central Bus Station). A ride costs AED 4 with a Hafilat card and takes about 50 minutes. Price and time are approximate.',
          'Автобус A1 идёт из аэропорта в центр города (Al Zahiyah, Abu Dhabi Mall, Центральный автовокзал). Проезд 4 AED по карте Hafilat, в пути около 50 минут. Цена и время примерные.',
          'A1 otobüsü havalimanından şehir merkezine (Al Zahiyah, Abu Dhabi Mall, Merkez Otogar) gider. Hafilat kartıyla ücret 4 AED, yolculuk yaklaşık 50 dakikadır. Fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 400,
        priceMax: 400,
        currency: 'AED',
        durationMin: 50,
        officialUrl: null,
        sourceUrl: AUH_VAD_MARYAH,
        priceBasis: 'official',
      },
      {
        kind: 'taxi',
        title: L('Taksi', 'Taxi', 'Такси', 'Taksi'),
        text: L(
          'Sayğaclı taksilər (hava limanı mikroavtobusları da), həmçinin Uber və Careem bütün gəliş çıxışlarında var. Əbu-Dabi turizm idarəsinin saytına görə Al Maryah adasına (mərkəz) yol təxminən 80–100 AED-dir. Taksini Abu Dhabi Taxi tətbiqində də sifariş etmək olar. Qiymət və vaxt təxminidir.',
          'Metered taxis (including airport vans), Uber and Careem wait outside all arrivals exits. According to Abu Dhabi’s tourism authority, the ride to Al Maryah Island (central Abu Dhabi) costs about AED 80–100. You can also book in the Abu Dhabi Taxi app. Price and time are approximate.',
          'Такси со счётчиком (в том числе минивэны аэропорта), Uber и Careem ждут у всех выходов из зала прилёта. По данным туристического ведомства Абу-Даби, поездка до острова Аль-Мария (центр) стоит около 80–100 AED. Такси можно заказать и в приложении Abu Dhabi Taxi. Цена и время примерные.',
          'Taksimetreli taksiler (havalimanı minibüsleri dahil), Uber ve Careem tüm geliş çıkışlarında bekler. Abu Dabi turizm otoritesine göre Al Maryah Adası’na (merkez) yolculuk yaklaşık 80–100 AED’dir. Taksiyi Abu Dhabi Taxi uygulamasından da çağırabilirsiniz. Fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 8000,
        priceMax: 10000,
        currency: 'AED',
        durationMin: 35,
        officialUrl: null,
        sourceUrl: AUH_VAD_MARYAH,
        priceBasis: 'official',
      },
      {
        kind: 'shuttle',
        title: L(
          'AUH Express → Dubay (Ibn Battuta)',
          'AUH Express → Dubai (Ibn Battuta)',
          'AUH Express → Дубай (Ibn Battuta)',
          'AUH Express → Dubai (Ibn Battuta)',
        ),
        text: L(
          'AUH Express avtobusu hava limanını Dubaydakı Ibn Battuta avtobus dayanacağı ilə birləşdirir; il boyu gecə-gündüz işləyir. Qiymət və vaxt təxminidir.',
          'The AUH Express shuttle links the airport with the Ibn Battuta bus station in Dubai; it runs 24/7 all year. Price and time are approximate.',
          'Шаттл AUH Express соединяет аэропорт с автостанцией Ibn Battuta в Дубае; работает круглосуточно весь год. Цена и время примерные.',
          'AUH Express servisi havalimanını Dubai’deki Ibn Battuta otobüs durağına bağlar; yıl boyunca 7/24 çalışır. Fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 2500,
        priceMax: 3500,
        currency: 'AED',
        durationMin: 70,
        officialUrl: null,
        sourceUrl: AUH_VAD,
        priceBasis: 'estimate',
      },
    ],
  },
  {
    code: 'KUT',
    officialUrl: `${KUT_BASE}`,
    sourceUrl: KUT_FAQ,
    terminals: L(
      'Kutaisi hava limanının bir sərnişin terminalı var. Buradan Wizz Air, Pegasus, FlyArystan, Belavia və başqa aviaşirkətlər uçur; daxili reyslərin biletini terminalda da almaq olar. Avtobus biletləri, SIM-kart və valyuta dəyişmə gəliş zalındadır (baqaj zonasından çıxandan sonra).',
      'Kutaisi has one passenger terminal. Wizz Air, Pegasus, FlyArystan, Belavia and other airlines fly from here; domestic flight tickets are also sold in the terminal. Bus tickets, SIM cards and currency exchange are in the arrivals hall (after the baggage claim area).',
      'В Кутаиси один пассажирский терминал. Отсюда летают Wizz Air, Pegasus, FlyArystan, Belavia и другие; билеты на внутренние рейсы тоже продают в терминале. Билеты на автобус, SIM-карты и обмен валюты — в зале прилёта (после зоны выдачи багажа).',
      'Kutaisi’de tek yolcu terminali vardır. Buradan Wizz Air, Pegasus, FlyArystan, Belavia ve diğer havayolları uçar; iç hat biletleri terminalde de satılır. Otobüs bileti, SIM kart ve döviz bürosu gelen yolcu salonundadır (bagaj alanından çıktıktan sonra).',
    ),
    cityNote: L(
      'Kutaisi şəhər mərkəzi maşınla təxminən 30 dəqiqəlikdir. Gürcüstanın digər beynəlxalq hava limanları Tbilisi (TBS, təxminən 230 km şərqdə) və Batumidir: biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Kutaisi city centre is about 30 minutes by car. Georgia’s other international airports are Tbilisi (TBS, about 230 km east) and Batumi: check which airport is on your ticket.',
      'До центра Кутаиси около 30 минут на машине. Другие международные аэропорты Грузии — Тбилиси (TBS, примерно в 230 км к востоку) и Батуми: проверяйте, какой аэропорт указан в билете.',
      'Kutaisi şehir merkezi arabayla yaklaşık 30 dakikadır. Gürcistan’ın diğer uluslararası havalimanları Tiflis (TBS, yaklaşık 230 km doğuda) ve Batum’dur: biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote:
      'Agent draft 27 Dec 2026 (kutaisi.aero). No fares on the airport site and georgianbus.com is not allowlisted (www redirects there): all bus prices/times are estimates — Kutaisi centre 5–10 GEL ~30 min, Tbilisi 20–35 GEL ~4 h, Batumi 20–35 GEL ~2.5 h. Taxi: only Bene Exclusive (premium) is listed, no price. Rail: Georgian Railway desk only; no station or timetable sourced. TBS distance general knowledge.',
    transport: [
      {
        kind: 'shuttle',
        title: L(
          'Avtobus → Kutaisi mərkəzi',
          'Bus → Kutaisi centre',
          'Автобус → центр Кутаиси',
          'Otobüs → Kutaisi merkezi',
        ),
        text: L(
          'Georgian Bus və Omnibus Express avtobusları uçuş cədvəlinə uyğun işləyir və Kutaisi şəhərinə də gedir. Bilet gəliş zalında, şirkətlərin saytında və ya dayanacaqda satılır. Georgian Bus: +995 555 397 387, Omnibus: +995 322 159 259 (24/7). Qiymət və vaxt təxminidir.',
          'Georgian Bus and Omnibus Express buses run to match the flight schedule and also go to Kutaisi city. Tickets are sold in the arrivals hall, on the companies’ websites or at the bus stop. Georgian Bus: +995 555 397 387, Omnibus: +995 322 159 259 (24/7). Price and time are approximate.',
          'Автобусы Georgian Bus и Omnibus Express ходят под расписание рейсов, в том числе в город Кутаиси. Билеты — в зале прилёта, на сайтах компаний или на остановке. Georgian Bus: +995 555 397 387, Omnibus: +995 322 159 259 (24/7). Цена и время примерные.',
          'Georgian Bus ve Omnibus Express otobüsleri uçuş saatlerine göre çalışır ve Kutaisi şehrine de gider. Bilet gelen yolcu salonunda, firmaların sitesinde veya durakta satılır. Georgian Bus: +995 555 397 387, Omnibus: +995 322 159 259 (7/24). Fiyat ve süre yaklaşıktır.',
        ),
        priceMin: 500,
        priceMax: 1000,
        currency: 'GEL',
        durationMin: 30,
        officialUrl: KUT_BUS,
        sourceUrl: KUT_FAQ,
        priceBasis: 'estimate',
      },
      {
        kind: 'shuttle',
        title: L('Avtobus → Tbilisi', 'Bus → Tbilisi', 'Автобус → Тбилиси', 'Otobüs → Tiflis'),
        text: L(
          'Georgian Bus və Omnibus Express hava limanından Tbilisiyə avtobus işlədir, cədvəl reyslərə uyğunlaşdırılıb. Bileti gəliş zalında və ya şirkətlərin saytında alın. Qiymət və vaxt (təxminən 4 saat) təxminidir.',
          'Georgian Bus and Omnibus Express run buses from the airport to Tbilisi, timed to the flights. Buy tickets in the arrivals hall or on the companies’ websites. Price and time (about 4 hours) are approximate.',
          'Georgian Bus и Omnibus Express возят из аэропорта в Тбилиси, расписание подстроено под рейсы. Билеты — в зале прилёта или на сайтах компаний. Цена и время (около 4 часов) примерные.',
          'Georgian Bus ve Omnibus Express havalimanından Tiflis’e otobüs çalıştırır, saatler uçuşlara göre ayarlanır. Bileti gelen yolcu salonundan veya firmaların sitesinden alın. Fiyat ve süre (yaklaşık 4 saat) yaklaşıktır.',
        ),
        priceMin: 2000,
        priceMax: 3500,
        currency: 'GEL',
        durationMin: 240,
        officialUrl: KUT_BUS,
        sourceUrl: KUT_FAQ,
        priceBasis: 'estimate',
      },
      {
        kind: 'shuttle',
        title: L('Avtobus → Batumi', 'Bus → Batumi', 'Автобус → Батуми', 'Otobüs → Batum'),
        text: L(
          'Georgian Bus və Omnibus Express hava limanından Batumiyə də avtobus işlədir. Bileti gəliş zalında və ya şirkətlərin saytında alın. Qiymət və vaxt (təxminən 2,5 saat) təxminidir.',
          'Georgian Bus and Omnibus Express also run buses from the airport to Batumi. Buy tickets in the arrivals hall or on the companies’ websites. Price and time (about 2.5 hours) are approximate.',
          'Georgian Bus и Omnibus Express возят из аэропорта и в Батуми. Билеты — в зале прилёта или на сайтах компаний. Цена и время (около 2,5 часа) примерные.',
          'Georgian Bus ve Omnibus Express havalimanından Batum’a da otobüs çalıştırır. Bileti gelen yolcu salonundan veya firmaların sitesinden alın. Fiyat ve süre (yaklaşık 2,5 saat) yaklaşıktır.',
        ),
        priceMin: 2000,
        priceMax: 3500,
        currency: 'GEL',
        durationMin: 150,
        officialUrl: KUT_BUS,
        sourceUrl: KUT_FAQ,
        priceBasis: 'estimate',
      },
      {
        kind: 'taxi',
        title: L(
          'Transfer (Bene Exclusive)',
          'Transfer (Bene Exclusive)',
          'Трансфер (Bene Exclusive)',
          'Transfer (Bene Exclusive)',
        ),
        text: L(
          'Bene Exclusive premium sinif maşınlarla bütün Gürcüstana transfer edir; masası gəliş zalındadır, 24/7. Qiyməti əvvəlcədən soruşun; vaxt təyinat yerindən asılıdır.',
          'Bene Exclusive offers premium-class transfers across Georgia; its desk is in the arrivals hall, 24/7. Ask for the price in advance; the time depends on where you go.',
          'Bene Exclusive — трансферы на машинах премиум-класса по всей Грузии; стойка в зале прилёта, круглосуточно. Цену уточняйте заранее; время зависит от места назначения.',
          'Bene Exclusive tüm Gürcistan’a premium sınıf araçlarla transfer yapar; masası gelen yolcu salonundadır, 7/24. Fiyatı önceden sorun; süre gideceğiniz yere bağlıdır.',
        ),
        priceMin: null,
        priceMax: null,
        currency: null,
        durationMin: null,
        officialUrl: KUT_TAXI,
        sourceUrl: KUT_TAXI,
        priceBasis: null,
      },
      {
        kind: 'rail',
        title: L(
          'Gürcüstan Dəmir Yolu (məlumat masası)',
          'Georgian Railway (information desk)',
          'Грузинская железная дорога (стойка)',
          'Gürcistan Demiryolları (bilgi masası)',
        ),
        text: L(
          'Gəliş zalında Gürcüstan Dəmir Yolunun (Georgian Railway) masası var, 24/7. Qatar cədvəli və biletlər üçün oradan və ya 1331 nömrəsindən soruşun.',
          'Georgian Railway has a desk in the arrivals hall, 24/7. Ask there or call 1331 about train times and tickets.',
          'В зале прилёта есть стойка Грузинской железной дороги (Georgian Railway), круглосуточно. Расписание поездов и билеты уточняйте там или по номеру 1331.',
          'Gelen yolcu salonunda Gürcistan Demiryolları (Georgian Railway) masası vardır, 7/24. Tren saatleri ve biletler için orada veya 1331 numarasından sorun.',
        ),
        priceMin: null,
        priceMax: null,
        currency: null,
        durationMin: null,
        officialUrl: 'https://www.railway.ge/en/',
        sourceUrl: KUT_RAIL,
        priceBasis: null,
      },
    ],
  },
];

/** Owner airports left without content (no readable allowlisted official page). */
export const airportSourceGaps: AirportSourceGap[] = [];
