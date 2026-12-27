/**
 * Airport guide — DRAFT content for the 34 AZAL route candidates (third pass, 27 Dec 2026, owner
 * request: "AZAL uçduğu bütün limanlar"). Same rules as `airport-guide-drafts.ts`:
 *
 * - Written by an agent from official airport-operator and official transport-operator pages only
 *   (no Wikipedia, maps or blogs). An admin re-checks every text against `sourceUrl` in all four
 *   languages before publishing; the seed never publishes and never touches `routeCheck` (it stays
 *   `needed` until an admin confirms the AZAL route on azal.az).
 * - Prices: `'official'` = printed on the page in `sourceUrl`; `'estimate'` = not published or not
 *   readable, a realistic range listed in the admin-only note as "Estimate (not from official
 *   page)". Users always see prices as "təxmini" ranges.
 * - No transit or visa wording; no transit rules.
 * - Every admin note starts with the seeded AZAL route note, so the route check stays visible.
 * - Airports with no readable official page get only an admin note (`azalSourceGaps`).
 *
 * Second pass (27 Dec 2026): PKX (english.beijing.gov.cn), ADB (izmir.bel.tr), TAS (uzbekistan.travel)
 * and TLV (gov.il transport guide) drafted from other official sources; the 7 domestic airports
 * stay gaps (no Azerbaijani government page describes their ground transport).
 *
 * Not readable (never bypassed): azal.az (Cloudflare challenge), www.parisaeroport.fr (Incapsula),
 * tfl.gov.uk ("Verification required"), www.aerobusbcn.com (redirect to a host not allowed), the
 * operator pages listed per airport in the admin notes.
 */
import { AZAL_ROUTE_NOTE } from '@travelapp/core';
import type {
  AirportGuideDraft,
  AirportSourceGap,
  AirportTransportDraft,
} from './airport-guide-drafts';

/** Official hosts used by the AZAL drafts (source and official links), allowed by the owner. */
export const AZAL_SOURCE_HOSTS = [
  'aeroexpress.ru',
  'ber.berlin-airport.de',
  'english.beijing.gov.cn',
  'nn-airport.kz',
  'uzairports.com',
  'uzbekistan.travel',
  'www.adnanmenderesairport.com',
  'www.adr.it',
  'www.aena.es',
  'www.antalya-airport.aero',
  'www.batumiairport.com',
  'www.bdia.com.cn',
  'www.cityairporttrain.com',
  'www.delhimetrorail.com',
  'www.dpp.cz',
  'www.ego.gov.tr',
  'www.esenbogaairport.com',
  'www.gov.il',
  'www.heathrow.com',
  'www.heathrowexpress.com',
  'www.iaa.gov.il',
  'www.izmir.bel.tr',
  'www.lignesdazur.com',
  'www.malpensaexpress.it',
  'www.milanomalpensa-airport.com',
  'www.newdelhiairport.in',
  'www.nice.aeroport.fr',
  'www.oebb.at',
  'www.prg.aero',
  'www.tibahairports.com',
  'www.tmb.cat',
  'www.trenitalia.com',
  'www.viennaairport.com',
  'www.vnukovo.ru',
] as const;

type L = { az: string; en: string; ru: string; tr: string };
const L = (az: string, en: string, ru: string, tr: string): L => ({ az, en, ru, tr });

/** One transport row (prices in minor units). */
const row = (
  kind: AirportTransportDraft['kind'],
  title: L,
  text: L,
  price: [min: number, max: number, currency: string] | null,
  durationMin: number | null,
  officialUrl: string | null,
  sourceUrl: string,
  priceBasis: AirportTransportDraft['priceBasis'],
): AirportTransportDraft => ({
  kind,
  title,
  text,
  priceMin: price ? price[0] : null,
  priceMax: price ? price[1] : null,
  currency: price ? price[2] : null,
  durationMin,
  officialUrl,
  sourceUrl,
  priceBasis: price ? priceBasis : null,
});

const note = (text: string) => `${AZAL_ROUTE_NOTE}. ${text}`;

const TAXI = L('Taksi', 'Taxi', 'Такси', 'Taksi');

// ---------- Sources ----------

const LHR_RAIL = 'https://www.heathrow.com/transport-and-directions/by-rail-or-train';
const LHR_TAXI = 'https://www.heathrow.com/transport-and-directions/by-taxi-or-mini-cab';
const LHR_BLOG = 'https://www.heathrow.com/heathrow-blog/central-asia-from-heathrow';
const HEX_FARES = 'https://www.heathrowexpress.com/ticket-fares';

const BER_PT = 'https://ber.berlin-airport.de/en/getting-here/public-transport.html';
const BER_TAXI = 'https://ber.berlin-airport.de/en/getting-here/taxi.html';

const PRG_MHD = 'https://www.prg.aero/mhd-autobusem-na-letiste';
const PRG_AE = 'https://www.prg.aero/airport-express';
const DPP_FARES = 'https://www.dpp.cz/jizdne/cenik-jizdneho';
const DPP_AE = 'https://www.dpp.cz/cestovani/doprava-na-letiste/linka-ae';

const BCN_BASE = 'https://www.aena.es/en/josep-tarradellas-barcelona-el-prat';
const BCN_BUS = `${BCN_BASE}/getting-there/bus.html`;
const BCN_TRAINS = `${BCN_BASE}/getting-there/trains.html`;
const BCN_TAXI = `${BCN_BASE}/getting-there/taxi.html`;
const TMB_AIRPORT = 'https://www.tmb.cat/en/visit-barcelona/public-transport/metro-airport';
const TMB_TICKET = 'https://www.tmb.cat/en/barcelona-fares-metro-bus/aeroport-ticket';

const PKX_GUIDE = 'https://english.beijing.gov.cn/specials/beijingservice/pkx/trafficsix/';
const PKX_GUIDE_FARE =
  'https://english.beijing.gov.cn/livinginbeijing/transportation/airport/202610/t20261027_4919736.html';
const ADB_IBB = 'https://www.izmir.bel.tr/tr/ulasim-hizmetleri/18/81';
const TAS_TIPS = 'https://uzbekistan.travel/en/i/travel-tips/';
const TLV_GUIDE =
  'https://www.gov.il/BlobFolder/generalpage/general_tuota/he/transportation_en.pdf';

// ---------- Drafts ----------

export const azalGuideDrafts: AirportGuideDraft[] = [
  // ----- London Heathrow -----
  {
    code: 'LHR',
    officialUrl: 'https://www.heathrow.com/',
    sourceUrl: LHR_BLOG,
    terminals: L(
      'Hitrounun 4 işləyən terminalı var: 2, 3, 4 və 5. Hitrounun öz saytına görə AZAL (Azerbaijan Airlines) Bakı reyslərini Terminal 4-dən edir. Terminallar arasında pulsuz qatar və avtobuslar işləyir. Terminal dəyişə bilər: biletinizi və aviaşirkəti yoxlayın.',
      'Heathrow has four working terminals: 2, 3, 4 and 5. According to Heathrow’s own website, AZAL (Azerbaijan Airlines) flies to Baku from Terminal 4. Free trains and buses link the terminals. Terminals can change: check your ticket and the airline.',
      'В Хитроу четыре действующих терминала: 2, 3, 4 и 5. По данным сайта Хитроу, AZAL (Azerbaijan Airlines) летает в Баку из Терминала 4. Между терминалами ходят бесплатные поезда и автобусы. Терминал может измениться: проверяйте билет и авиакомпанию.',
      'Heathrow’un 4 aktif terminali vardır: 2, 3, 4 ve 5. Heathrow’un kendi sitesine göre AZAL (Azerbaijan Airlines) Bakü uçuşlarını Terminal 4’ten yapar. Terminaller arasında ücretsiz tren ve otobüs vardır. Terminal değişebilir: biletinizi ve havayolunu kontrol edin.',
    ),
    cityNote: L(
      'Londonun başqa hava limanları da var: Qətvik (LGW), Stansted (STN), Lüton (LTN), London City (LCY) və Sautend (SEN). Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'London has other airports too: Gatwick (LGW), Stansted (STN), Luton (LTN), London City (LCY) and Southend (SEN). Check which airport is on your ticket.',
      'В Лондоне есть и другие аэропорты: Гатвик (LGW), Станстед (STN), Лутон (LTN), Лондон-Сити (LCY) и Саутенд (SEN). Проверяйте, какой аэропорт указан в билете.',
      'Londra’nın başka havalimanları da vardır: Gatwick (LGW), Stansted (STN), Luton (LTN), London City (LCY) ve Southend (SEN). Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (heathrow.com, heathrowexpress.com; tfl.gov.uk asks for a bot check, not bypassed). Official: AZAL T4 (Heathrow blog); Heathrow Express £10 advance–£26 single, 15 min; Elizabeth line <40 min; Piccadilly <1 h. Estimate (not from official page): Elizabeth line £13–16, Piccadilly £5–6, black cab £70–110 ~60 min. City note from general knowledge.',
    ),
    transport: [
      row(
        'rail',
        L(
          'Heathrow Express → Paddington',
          'Heathrow Express → Paddington',
          'Heathrow Express → Паддингтон',
          'Heathrow Express → Paddington',
        ),
        L(
          'Ən sürətli yol: Terminal 2–3 və Terminal 5-dən London Paddington stansiyasına hər 15 dəqiqədən bir, Terminal 2–3-dən təxminən 15 dəqiqə. Terminal 4-dən gəlirsinizsə, əvvəl pulsuz qatarla Terminal 2–3-ə keçin. Standart sinif birtərəfli bilet 26 £, 30 gün əvvəl alınan endirimli bilet 10 £-dan. Qiymət təxminidir, dəyişə bilər.',
          'The fastest way: trains from Terminals 2–3 and Terminal 5 to London Paddington every 15 minutes, about 15 minutes from Terminals 2–3. From Terminal 4, first take the free train to Terminals 2–3. A Standard single is £26; advance tickets bought 30+ days ahead from £10. The price is approximate and can change.',
          'Самый быстрый путь: поезда от Терминалов 2–3 и Терминала 5 до London Paddington каждые 15 минут, от Терминалов 2–3 около 15 минут. Из Терминала 4 сначала доедьте бесплатным поездом до Терминалов 2–3. Билет в одну сторону (Standard) £26; при покупке за 30+ дней — от £10. Цена примерная и может меняться.',
          'En hızlı yol: Terminal 2–3 ve Terminal 5’ten London Paddington’a 15 dakikada bir tren, Terminal 2–3’ten yaklaşık 15 dakika. Terminal 4’ten önce ücretsiz trenle Terminal 2–3’e geçin. Standart tek yön bilet £26; 30+ gün önceden alınan indirimli bilet £10’dan başlar. Fiyat yaklaşıktır, değişebilir.',
        ),
        [1000, 2600, 'GBP'],
        15,
        'https://www.heathrowexpress.com/',
        HEX_FARES,
        'official',
      ),
      row(
        'rail',
        L('Elizabeth line', 'Elizabeth line', 'Elizabeth line', 'Elizabeth line'),
        L(
          'Elizabeth line qatarları hava limanından Paddington, Bond Street, Tottenham Court Road, Farringdon və Liverpool Street stansiyalarına gedir; mərkəzə 40 dəqiqədən az. Ödəniş təmassız bank kartı və ya Oyster ilə. Qiymət təxminidir.',
          'Elizabeth line trains run from the airport to Paddington, Bond Street, Tottenham Court Road, Farringdon and Liverpool Street; under 40 minutes to central London. Pay with a contactless bank card or Oyster. The price is approximate.',
          'Поезда Elizabeth line идут из аэропорта до Paddington, Bond Street, Tottenham Court Road, Farringdon и Liverpool Street; до центра меньше 40 минут. Оплата бесконтактной банковской картой или Oyster. Цена примерная.',
          'Elizabeth line trenleri havalimanından Paddington, Bond Street, Tottenham Court Road, Farringdon ve Liverpool Street’e gider; merkeze 40 dakikadan az. Ödeme temassız banka kartı veya Oyster ile. Fiyat yaklaşıktır.',
        ),
        [1300, 1600, 'GBP'],
        40,
        null,
        LHR_RAIL,
        'estimate',
      ),
      row(
        'metro',
        L(
          'Metro: Piccadilly xətti',
          'Underground: Piccadilly line',
          'Метро: линия Piccadilly',
          'Metro: Piccadilly hattı',
        ),
        L(
          'Ən ucuz yol: Piccadilly xətti bütün terminallardan mərkəzə (Leicester Square, Piccadilly Circus, King’s Cross St. Pancras) gedir, təxminən 1 saatdan az. Ödəniş təmassız bank kartı və ya Oyster ilə. Qiymət təxminidir.',
          'The cheapest way: the Piccadilly line runs from all terminals to central London (Leicester Square, Piccadilly Circus, King’s Cross St. Pancras) in under an hour. Pay with a contactless bank card or Oyster. The price is approximate.',
          'Самый дешёвый путь: линия Piccadilly идёт от всех терминалов в центр (Leicester Square, Piccadilly Circus, King’s Cross St. Pancras) меньше чем за час. Оплата бесконтактной банковской картой или Oyster. Цена примерная.',
          'En ucuz yol: Piccadilly hattı tüm terminallerden merkeze (Leicester Square, Piccadilly Circus, King’s Cross St. Pancras) bir saatten kısa sürede gider. Ödeme temassız banka kartı veya Oyster ile. Fiyat yaklaşıktır.',
        ),
        [500, 600, 'GBP'],
        55,
        null,
        LHR_RAIL,
        'estimate',
      ),
      row(
        'taxi',
        L(
          'Qara taksi (black cab)',
          'Black cab',
          'Чёрное такси (black cab)',
          'Siyah taksi (black cab)',
        ),
        L(
          'Londonun lisenziyalı qara taksiləri hər terminalın qarşısındakı dayanacaqda gözləyir; hamısı təkərli kreslo üçün uyğundur. Qiymət sayğacla hesablanır; mərkəzə qiymət və vaxt təxminidir.',
          'London’s licensed black cabs wait at the ranks outside each terminal; all are wheelchair accessible. The fare is metered; the price and time to the centre are approximate.',
          'Лицензированные чёрные такси Лондона ждут на стоянках у каждого терминала; все доступны для колясок. Цена по счётчику; цена и время до центра примерные.',
          'Londra’nın lisanslı siyah taksileri her terminalin önündeki duraklarda bekler; hepsi tekerlekli sandalyeye uygundur. Ücret taksimetreyle; merkeze fiyat ve süre yaklaşıktır.',
        ),
        [7000, 11000, 'GBP'],
        60,
        null,
        LHR_TAXI,
        'estimate',
      ),
    ],
  },
  // ----- Berlin Brandenburg -----
  {
    code: 'BER',
    officialUrl: 'https://ber.berlin-airport.de/en.html',
    sourceUrl: BER_PT,
    terminals: L(
      'BER-də iki terminal var: Terminal 1 (əsas bina) və ondan bir neçə dəqiqəlik piyada məsafədəki Terminal 2. Qatar stansiyası Terminal 1-in altındadır. Hansı terminaldan uçduğunuzu biletinizdə və aviaşirkətdə yoxlayın.',
      'BER has two terminals: Terminal 1 (the main building) and Terminal 2, a few minutes’ walk away. The railway station is below Terminal 1. Check your terminal on your ticket and with the airline.',
      'В BER два терминала: Терминал 1 (основное здание) и Терминал 2 в нескольких минутах пешком. Ж/д станция находится под Терминалом 1. Терминал вылета проверяйте в билете и у авиакомпании.',
      'BER’de iki terminal vardır: Terminal 1 (ana bina) ve birkaç dakika yürüme mesafesindeki Terminal 2. Tren istasyonu Terminal 1’in altındadır. Hangi terminalden uçtuğunuzu biletinizde ve havayolunda kontrol edin.',
    ),
    cityNote: L(
      'BER Berlinin yeganə beynəlxalq hava limanıdır (köhnə Tegel və Schönefeld bağlanıb). Hava limanı C tarif zonasındadır: şəhər mərkəzinə ABC bileti lazımdır.',
      'BER is Berlin’s only international airport (the old Tegel and Schönefeld have closed). The airport is in fare zone C: you need an ABC ticket to the city centre.',
      'BER — единственный международный аэропорт Берлина (старые Тегель и Шёнефельд закрыты). Аэропорт в тарифной зоне C: до центра нужен билет ABC.',
      'BER, Berlin’in tek uluslararası havalimanıdır (eski Tegel ve Schönefeld kapandı). Havalimanı C tarife bölgesindedir: şehir merkezine ABC bileti gerekir.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (ber.berlin-airport.de). Official: ABC ticket needed, FEX Hbf ~23 min every 15 min (04–01), S-Bahn S9/S85, buses X7/X71/BER2. Estimate (not from official page): ABC single €4.70–5.20 (bvg.de not read), S9 ~40–45 min, taxi €50–75 ~40 min. Old airports closed: general knowledge.',
    ),
    transport: [
      row(
        'rail',
        L(
          'Airport Express (FEX) → Berlin Hauptbahnhof',
          'Airport Express (FEX) → Berlin Hauptbahnhof',
          'Airport Express (FEX) → Berlin Hauptbahnhof',
          'Airport Express (FEX) → Berlin Hauptbahnhof',
        ),
        L(
          'FEX qatarı Terminal 1-in altındakı stansiyadan Berlin Hauptbahnhof-a təxminən 23 dəqiqəyə gedir, 04:00–01:00 arası hər 15 dəqiqədən bir. ABC bileti lazımdır, regional qatarlar da (RE, RB) eyni biletlə gedir. Qiymət təxminidir.',
          'The FEX train runs from the station below Terminal 1 to Berlin Hauptbahnhof in about 23 minutes, every 15 minutes from 04:00 to 01:00. You need an ABC ticket; regional trains (RE, RB) take the same ticket. The price is approximate.',
          'Поезд FEX идёт от станции под Терминалом 1 до Berlin Hauptbahnhof примерно 23 минуты, каждые 15 минут с 04:00 до 01:00. Нужен билет ABC; региональные поезда (RE, RB) — по тому же билету. Цена примерная.',
          'FEX treni Terminal 1’in altındaki istasyondan Berlin Hauptbahnhof’a yaklaşık 23 dakikada gider, 04:00–01:00 arası 15 dakikada bir. ABC bileti gerekir; bölgesel trenler (RE, RB) de aynı biletle gider. Fiyat yaklaşıktır.',
        ),
        [470, 520, 'EUR'],
        23,
        null,
        BER_PT,
        'estimate',
      ),
      row(
        'rail',
        L('S-Bahn S9 / S85', 'S-Bahn S9 / S85', 'S-Bahn S9 / S85', 'S-Bahn S9 / S85'),
        L(
          'S9 və S85 şəhər qatarları hava limanından Ostkreuz, Schöneweide və mərkəzə (S9 Alexanderplatz və Friedrichstraße üzərindən) gedir. Bilet eynidir: ABC. Qiymət və vaxt təxminidir.',
          'S-Bahn lines S9 and S85 run from the airport to Ostkreuz, Schöneweide and the centre (S9 via Alexanderplatz and Friedrichstraße). Same ticket: ABC. Price and time are approximate.',
          'Городские поезда S9 и S85 идут из аэропорта до Ostkreuz, Schöneweide и в центр (S9 через Alexanderplatz и Friedrichstraße). Билет тот же: ABC. Цена и время примерные.',
          'S9 ve S85 şehir trenleri havalimanından Ostkreuz, Schöneweide ve merkeze (S9 Alexanderplatz ve Friedrichstraße üzerinden) gider. Bilet aynıdır: ABC. Fiyat ve süre yaklaşıktır.',
        ),
        [470, 520, 'EUR'],
        45,
        null,
        BER_PT,
        'estimate',
      ),
      row(
        'bus',
        L(
          'Ekspress avtobuslar X7, X71, BER2',
          'Express buses X7, X71, BER2',
          'Экспресс-автобусы X7, X71, BER2',
          'Ekspres otobüsler X7, X71, BER2',
        ),
        L(
          'X7 və X71 avtobusları Rudow metro stansiyasına (U7) gedir; BER2 Potsdama gedir (əlavə ödənişlə). Avtobuslar Terminal 1-in gəliş səviyyəsindən (E0) yola düşür. Gecə avtobusları A4 və A6–7 dayanacaqlarından. Qiymət təxminidir.',
          'Buses X7 and X71 go to Rudow underground station (U7); BER2 goes to Potsdam (with a surcharge). Buses leave from the arrivals level (E0) of Terminal 1. Night buses use stops A4 and A6–7. The price is approximate.',
          'Автобусы X7 и X71 идут до станции метро Rudow (U7); BER2 — в Потсдам (с доплатой). Автобусы отправляются с уровня прилёта (E0) Терминала 1. Ночные автобусы — с остановок A4 и A6–7. Цена примерная.',
          'X7 ve X71 otobüsleri Rudow metro istasyonuna (U7) gider; BER2 Potsdam’a gider (ek ücretli). Otobüsler Terminal 1’in geliş katından (E0) kalkar. Gece otobüsleri A4 ve A6–7 duraklarından. Fiyat yaklaşıktır.',
        ),
        [470, 520, 'EUR'],
        null,
        null,
        BER_PT,
        'estimate',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Taksilər Terminal 1-in qarşısında gözləyir. Qaydaya görə sürücü sizi Berlinin istənilən ünvanına aparmalıdır. Qiymət sayğacla hesablanır; mərkəzə qiymət və vaxt təxminidir.',
          'Taxis wait in front of Terminal 1. By the rules, the driver must take you to any address in Berlin. The fare is metered; the price and time to the centre are approximate.',
          'Такси ждут перед Терминалом 1. По правилам водитель обязан отвезти вас по любому адресу в Берлине. Цена по счётчику; цена и время до центра примерные.',
          'Taksiler Terminal 1’in önünde bekler. Kurallara göre sürücü sizi Berlin’in her adresine götürmek zorundadır. Ücret taksimetreyle; merkeze fiyat ve süre yaklaşıktır.',
        ),
        [5000, 7500, 'EUR'],
        40,
        null,
        BER_TAXI,
        'estimate',
      ),
    ],
  },
  // ----- Prague -----
  {
    code: 'PRG',
    officialUrl: 'https://www.prg.aero/',
    sourceUrl: PRG_MHD,
    terminals: L(
      'Praqa hava limanının iki sərnişin terminalı var: Terminal 1 (Şengen zonasından kənar reyslər) və Terminal 2 (Şengen zonası daxilindəki reyslər). Bakı reysləri adətən Terminal 1-dən olur; terminalı biletinizdə yoxlayın. Şəhər avtobusları hər iki terminalda dayanır.',
      'Prague airport has two passenger terminals: Terminal 1 (flights outside the Schengen area) and Terminal 2 (flights within the Schengen area). Flights to Baku normally use Terminal 1; check the terminal on your ticket. City buses stop at both terminals.',
      'В аэропорту Праги два пассажирских терминала: Терминал 1 (рейсы за пределы Шенгенской зоны) и Терминал 2 (рейсы внутри Шенгена). Рейсы в Баку обычно из Терминала 1; проверяйте терминал в билете. Городские автобусы останавливаются у обоих терминалов.',
      'Prag havalimanının iki yolcu terminali vardır: Terminal 1 (Schengen dışı uçuşlar) ve Terminal 2 (Schengen içi uçuşlar). Bakü uçuşları genellikle Terminal 1’dendir; terminali biletinizde kontrol edin. Şehir otobüsleri iki terminalde de durur.',
    ),
    cityNote: L(
      'Praqanın başqa beynəlxalq sərnişin hava limanı yoxdur.',
      'Prague has no other international passenger airport.',
      'Других международных пассажирских аэропортов в Праге нет.',
      'Prag’ın başka uluslararası yolcu havalimanı yoktur.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (prg.aero, dpp.cz). Official: bus 59 ~15 min, 100 ~18 min, night 907/910 ~50 min; PID 90-min ticket 50 CZK (46 in app); Airport Express 200 CZK, ~40 min, every 20–30 min. T1/T2 Schengen split and Baku via T1: general knowledge, verify. Estimate (not from official page): taxi 600–900 CZK ~30 min (prg.aero taxi page: access denied).',
    ),
    transport: [
      row(
        'bus',
        L(
          'Şəhər avtobusu 59 / 100 + metro',
          'City bus 59 / 100 + metro',
          'Городской автобус 59 / 100 + метро',
          'Şehir otobüsü 59 / 100 + metro',
        ),
        L(
          '59 nömrəli avtobus Nádraží Veleslavín metro stansiyasına (A xətti) təxminən 15 dəqiqəyə, 100 nömrəli avtobus Zličín stansiyasına (B xətti) təxminən 18 dəqiqəyə gedir, hər bir neçə dəqiqədən. Bileti mindən əvvəl alın: dayanacaqdakı avtomatdan və ya PID Lítačka tətbiqindən. 90 dəqiqəlik PID bileti 50 CZK (tətbiqdə 46 CZK) avtobus və metroya keçidlə etibarlıdır. Mərkəzə ümumi vaxt təxminidir.',
          'Bus 59 goes to Nádraží Veleslavín metro station (line A) in about 15 minutes, bus 100 to Zličín station (line B) in about 18 minutes, every few minutes. Buy the ticket before boarding: at the stop machine or in the PID Lítačka app. A 90-minute PID ticket costs 50 CZK (46 CZK in the app) and covers the bus and metro. The total time to the centre is approximate.',
          'Автобус 59 идёт до станции метро Nádraží Veleslavín (линия A) примерно 15 минут, автобус 100 — до станции Zličín (линия B) примерно 18 минут, каждые несколько минут. Билет купите до посадки: в автомате на остановке или в приложении PID Lítačka. Билет PID на 90 минут стоит 50 CZK (46 CZK в приложении) и действует на автобус и метро. Общее время до центра примерное.',
          '59 numaralı otobüs Nádraží Veleslavín metro istasyonuna (A hattı) yaklaşık 15 dakikada, 100 numaralı otobüs Zličín istasyonuna (B hattı) yaklaşık 18 dakikada gider, birkaç dakikada bir. Bileti binmeden önce alın: duraktaki makineden veya PID Lítačka uygulamasından. 90 dakikalık PID bileti 50 CZK (uygulamada 46 CZK), otobüs ve metroda geçerlidir. Merkeze toplam süre yaklaşıktır.',
        ),
        [4600, 5000, 'CZK'],
        45,
        'https://www.dpp.cz/',
        DPP_FARES,
        'official',
      ),
      row(
        'shuttle',
        L(
          'Airport Express (AE) → Praha hlavní nádraží',
          'Airport Express (AE) → Prague main station',
          'Airport Express (AE) → Главный вокзал Праги',
          'Airport Express (AE) → Prag Ana Garı',
        ),
        L(
          'AE avtobusu hava limanından Praqanın mərkəzi dəmir yolu vağzalına (Hlavní nádraží) Hradčanská metro stansiyası üzərindən gedir, təxminən 40 dəqiqə, hər 20–30 dəqiqədən (gecə 60 dəqiqədən) bir. Adi PID biletləri keçmir: böyüklər üçün 200 CZK, uşaqlar (6–15) 100 CZK; bilet sürücüdən (kartla da) və ya infomərkəzdən alınır. Vaxt təxminidir.',
          'The AE bus runs from the airport to Prague main railway station (Hlavní nádraží) via Hradčanská metro station, about 40 minutes, every 20–30 minutes (every 60 at night). Regular PID tickets are not valid: adults 200 CZK, children (6–15) 100 CZK; buy from the driver (card accepted) or at an info centre. The time is approximate.',
          'Автобус AE идёт из аэропорта до главного ж/д вокзала Праги (Hlavní nádraží) через станцию метро Hradčanská, около 40 минут, каждые 20–30 минут (ночью раз в 60 минут). Обычные билеты PID не действуют: взрослый 200 CZK, детский (6–15) 100 CZK; билет у водителя (можно картой) или в инфоцентре. Время примерное.',
          'AE otobüsü havalimanından Prag Ana Garı’na (Hlavní nádraží) Hradčanská metro istasyonu üzerinden gider, yaklaşık 40 dakika, 20–30 dakikada bir (gece 60 dakikada bir). Normal PID biletleri geçmez: yetişkin 200 CZK, çocuk (6–15) 100 CZK; bilet şoförden (kartla da) veya bilgi merkezinden alınır. Süre yaklaşıktır.',
        ),
        [20000, 20000, 'CZK'],
        40,
        DPP_AE,
        DPP_AE,
        'official',
      ),
      row(
        'bus',
        L(
          'Gecə avtobusları 907 / 910',
          'Night buses 907 / 910',
          'Ночные автобусы 907 / 910',
          'Gece otobüsleri 907 / 910',
        ),
        L(
          '22:00–05:00 arası 907 (Anděl, Hlavní nádraží, Náměstí Republiky) və 910 (I.P. Pavlova, Karlovo náměstí) gecə avtobusları işləyir, mərkəzdən təxminən 50 dəqiqə. Adi PID bileti keçərlidir; qiymət təxminidir.',
          'From 22:00 to 05:00 night buses 907 (Anděl, Hlavní nádraží, Náměstí Republiky) and 910 (I.P. Pavlova, Karlovo náměstí) run, about 50 minutes from the centre. Regular PID tickets are valid; the price is approximate.',
          'С 22:00 до 05:00 ходят ночные автобусы 907 (Anděl, Hlavní nádraží, Náměstí Republiky) и 910 (I.P. Pavlova, Karlovo náměstí), около 50 минут от центра. Действует обычный билет PID; цена примерная.',
          '22:00–05:00 arası 907 (Anděl, Hlavní nádraží, Náměstí Republiky) ve 910 (I.P. Pavlova, Karlovo náměstí) gece otobüsleri çalışır, merkezden yaklaşık 50 dakika. Normal PID bileti geçerlidir; fiyat yaklaşıktır.',
        ),
        [4600, 5000, 'CZK'],
        50,
        PRG_MHD,
        DPP_FARES,
        'official',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Taksi və Uber üçün gəliş zalında işarələnmiş yerlər var. Qiyməti əvvəlcədən soruşun və ya tətbiqdə baxın; mərkəzə qiymət və vaxt təxminidir.',
          'There are marked pick-up points for taxis and Uber at arrivals. Ask the price in advance or check it in the app; the price and time to the centre are approximate.',
          'Для такси и Uber в зоне прилёта есть отмеченные места посадки. Цену уточняйте заранее или в приложении; цена и время до центра примерные.',
          'Gelen yolcu alanında taksi ve Uber için işaretli yerler vardır. Fiyatı önceden sorun veya uygulamada bakın; merkeze fiyat ve süre yaklaşıktır.',
        ),
        [60000, 90000, 'CZK'],
        30,
        null,
        PRG_AE,
        'estimate',
      ),
    ],
  },
  // ----- Barcelona -----
  {
    code: 'BCN',
    officialUrl: `${BCN_BASE}.html`,
    sourceUrl: BCN_BUS,
    terminals: L(
      'Barselona hava limanının iki terminalı var: T1 və T2 (T2A, T2B, T2C). Terminallar arasında 24 saat pulsuz avtobus işləyir. AZAL hava limanının aviaşirkətlər siyahısındadır, amma terminal göstərilməyib: biletinizdə yoxlayın.',
      'Barcelona airport has two terminals: T1 and T2 (T2A, T2B, T2C). A free 24-hour bus links the terminals. AZAL is on the airport’s airline list, but no terminal is given: check your ticket.',
      'В аэропорту Барселоны два терминала: T1 и T2 (T2A, T2B, T2C). Между ними круглосуточно ходит бесплатный автобус. AZAL есть в списке авиакомпаний аэропорта, но терминал не указан: проверяйте билет.',
      'Barselona havalimanının iki terminali vardır: T1 ve T2 (T2A, T2B, T2C). Terminaller arasında 24 saat ücretsiz otobüs çalışır. AZAL havalimanının havayolu listesinde var, ancak terminal belirtilmemiş: biletinizi kontrol edin.',
    ),
    cityNote: L(
      'Bəzi ucuz aviaşirkətlər “Barselona” adı ilə Girona (GRO) və ya Reus (REU) hava limanlarına uçur; onlar şəhərdən xeyli uzaqdır. Biletinizdə BCN yazıldığını yoxlayın.',
      'Some low-cost airlines fly to Girona (GRO) or Reus (REU) under the name “Barcelona”; both are far from the city. Check that your ticket says BCN.',
      'Некоторые лоукостеры летают под названием «Барселона» в Жирону (GRO) или Реус (REU); оба далеко от города. Проверьте, что в билете указан BCN.',
      'Bazı düşük maliyetli havayolları “Barselona” adıyla Girona (GRO) veya Reus (REU) havalimanlarına uçar; ikisi de şehre uzaktır. Biletinizde BCN yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (aena.es, tmb.cat). Aena times/fares load by script; aerobusbcn.com not allowed. Official: L9 Sud from T1/T2, ~30 min to the city, Airport ticket required; Aerobús, R2 Nord, bus 46, taxi ranks. Estimate (not from official page): Airport ticket €5.90–6.50, Aerobús €7–8 ~35 min, R2 €5–6 ~25 min, taxi €35–45 ~30 min. GRO/REU note general knowledge.',
    ),
    transport: [
      row(
        'shuttle',
        L(
          'Aerobús → Plaça de Catalunya',
          'Aerobús → Plaça de Catalunya',
          'Aerobús → Plaça de Catalunya',
          'Aerobús → Plaça de Catalunya',
        ),
        L(
          'Rəsmi hava limanı avtobusu Aerobús T1 və T2-nin gəliş zallarından şəhər mərkəzinə (Plaça d’Espanya, Plaça de Catalunya) gedir. Bilet dayanacaqdakı satış məntəqəsində və ya onlayn alınır. Qiymət və vaxt təxminidir.',
          'The official airport bus Aerobús runs from the T1 and T2 arrivals halls to the city centre (Plaça d’Espanya, Plaça de Catalunya). Buy tickets at the stop or online. Price and time are approximate.',
          'Официальный автобус аэропорта Aerobús идёт от залов прилёта T1 и T2 в центр (Plaça d’Espanya, Plaça de Catalunya). Билет — в кассе на остановке или онлайн. Цена и время примерные.',
          'Resmi havalimanı otobüsü Aerobús, T1 ve T2 geliş salonlarından şehir merkezine (Plaça d’Espanya, Plaça de Catalunya) gider. Bilet duraktaki satış noktasından veya internetten alınır. Fiyat ve süre yaklaşıktır.',
        ),
        [700, 800, 'EUR'],
        35,
        null,
        BCN_BUS,
        'estimate',
      ),
      row(
        'metro',
        L('Metro L9 Sud', 'Metro L9 Sud', 'Метро L9 Sud', 'Metro L9 Sud'),
        L(
          'L9 Sud xətti Aeroport T1 və Aeroport T2 stansiyalarından Zona Universitària-ya qədər gedir; şəhərə təxminən 30 dəqiqə. Hava limanı stansiyalarında hər bilet keçmir: xüsusi “Airport ticket” (Bitllet Aeroport) lazımdır. Qiymət təxminidir.',
          'Line L9 Sud runs from Aeroport T1 and Aeroport T2 stations to Zona Universitària; about 30 minutes to the city. Not every ticket is valid at the airport stations: you need the special Airport ticket (Bitllet Aeroport). The price is approximate.',
          'Линия L9 Sud идёт от станций Aeroport T1 и Aeroport T2 до Zona Universitària; до города около 30 минут. На станциях аэропорта действуют не все билеты: нужен специальный Airport ticket (Bitllet Aeroport). Цена примерная.',
          'L9 Sud hattı Aeroport T1 ve Aeroport T2 istasyonlarından Zona Universitària’ya gider; şehre yaklaşık 30 dakika. Havalimanı istasyonlarında her bilet geçmez: özel Airport ticket (Bitllet Aeroport) gerekir. Fiyat yaklaşıktır.',
        ),
        [590, 650, 'EUR'],
        30,
        TMB_TICKET,
        TMB_AIRPORT,
        'estimate',
      ),
      row(
        'rail',
        L(
          'Rodalies R2 Nord qatarı',
          'Rodalies train R2 Nord',
          'Электричка Rodalies R2 Nord',
          'Rodalies R2 Nord treni',
        ),
        L(
          'R2 Nord qatarı T2 terminalındakı stansiyadan Barcelona-Sants və Passeig de Gràcia stansiyalarına gedir. T1-dən gəlirsinizsə, pulsuz avtobusla T2-yə keçin. Qiymət və vaxt təxminidir.',
          'The R2 Nord train runs from the station at Terminal T2 to Barcelona-Sants and Passeig de Gràcia. From T1, take the free bus to T2 first. Price and time are approximate.',
          'Поезд R2 Nord идёт от станции у терминала T2 до Barcelona-Sants и Passeig de Gràcia. Из T1 сначала доедьте бесплатным автобусом до T2. Цена и время примерные.',
          'R2 Nord treni T2 terminalindeki istasyondan Barcelona-Sants ve Passeig de Gràcia’ya gider. T1’den geliyorsanız önce ücretsiz otobüsle T2’ye geçin. Fiyat ve süre yaklaşıktır.',
        ),
        [500, 600, 'EUR'],
        25,
        null,
        BCN_TRAINS,
        'estimate',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Taksi dayanacaqları T1, T2A, T2B və T2C-nin gəliş zallarının qarşısındadır. Barselonada rəsmi taksi qara-sarı rəngdədir. Qiymət sayğacla; mərkəzə qiymət və vaxt təxminidir.',
          'Taxi ranks are opposite the arrivals halls of T1, T2A, T2B and T2C. Official Barcelona taxis are black and yellow. The fare is metered; the price and time to the centre are approximate.',
          'Стоянки такси — напротив залов прилёта T1, T2A, T2B и T2C. Официальное такси Барселоны — чёрно-жёлтое. Цена по счётчику; цена и время до центра примерные.',
          'Taksi durakları T1, T2A, T2B ve T2C geliş salonlarının karşısındadır. Barselona’da resmi taksi siyah-sarıdır. Ücret taksimetreyle; merkeze fiyat ve süre yaklaşıktır.',
        ),
        [3500, 4500, 'EUR'],
        30,
        null,
        BCN_TAXI,
        'estimate',
      ),
    ],
  },
  // ----- Vienna -----
  {
    code: 'VIE',
    officialUrl: 'https://www.viennaairport.com/',
    sourceUrl: 'https://www.viennaairport.com/passagiere/flughafen/fluglinien',
    terminals: L(
      'Vyana hava limanında qeydiyyat Terminal 1, 1A və 3-də aparılır. Hava limanının aviaşirkətlər siyahısına görə AZAL (Azerbaijan Airlines) Terminal 1-dən, 173–196 nömrəli qeydiyyat masalarından uçur. Siyahı dəyişə bilər: biletinizi və aviaşirkəti yoxlayın.',
      'Check-in at Vienna airport is in Terminals 1, 1A and 3. According to the airport’s airline list, AZAL (Azerbaijan Airlines) uses Terminal 1, check-in counters 173–196. The list can change: check your ticket and the airline.',
      'Регистрация в аэропорту Вены — в Терминалах 1, 1A и 3. По списку авиакомпаний аэропорта AZAL (Azerbaijan Airlines) работает в Терминале 1, стойки регистрации 173–196. Список может меняться: проверяйте билет и авиакомпанию.',
      'Viyana havalimanında check-in Terminal 1, 1A ve 3’te yapılır. Havalimanının havayolu listesine göre AZAL (Azerbaijan Airlines) Terminal 1’i, 173–196 numaralı check-in kontuarlarını kullanır. Liste değişebilir: biletinizi ve havayolunu kontrol edin.',
    ),
    cityNote: L(
      'Vyananın başqa beynəlxalq hava limanı yoxdur. Bəzi ucuz aviaşirkətlər “Vyana” adı ilə Bratislavaya (BTS, təxminən 1 saatlıq yol) uçur: biletinizdə VIE yazıldığını yoxlayın.',
      'Vienna has no other international airport. Some low-cost airlines sell Bratislava (BTS, about an hour away) as “Vienna”: check that your ticket says VIE.',
      'Другого международного аэропорта в Вене нет. Некоторые лоукостеры продают Братиславу (BTS, около часа езды) как «Вену»: проверьте, что в билете указан VIE.',
      'Viyana’nın başka uluslararası havalimanı yoktur. Bazı düşük maliyetli havayolları Bratislava’yı (BTS, yaklaşık bir saatlik yol) “Viyana” diye satar: biletinizde VIE yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (viennaairport.com). Official: AZAL T1 counters 173–196; CAT €14.90 one way, 21 min, every 12–15 min (05:30–23:37); S7 to Wien Mitte 25 min every 30 min and Railjet to Hauptbahnhof 15 min, from €4.10; Vienna Airport Bus to Schwedenplatz ~20 min. Estimate (not from official page): bus €9–11, taxi €40–55 ~25 min. BTS note general knowledge.',
    ),
    transport: [
      row(
        'rail',
        L(
          'S-Bahn S7 / Railjet (ÖBB)',
          'S-Bahn S7 / Railjet (ÖBB)',
          'S-Bahn S7 / Railjet (ÖBB)',
          'S-Bahn S7 / Railjet (ÖBB)',
        ),
        L(
          'Ən ucuz yol: S7 qatarı Wien Mitte-yə təxminən 25 dəqiqəyə, Railjet Wien Hauptbahnhof-a təxminən 15 dəqiqəyə gedir, hər biri təxminən 30 dəqiqədən bir. Bilet 4,10 €-dan başlayır və Vyananın bütün ictimai nəqliyyatında keçərlidir. ÖBB kassası və avtomatlar gəliş zalındadır. Qiymət təxminidir.',
          'The cheapest way: the S7 train to Wien Mitte takes about 25 minutes, the Railjet to Wien Hauptbahnhof about 15 minutes, each about every 30 minutes. Tickets start at €4.10 and include the whole Vienna public transport network. The ÖBB ticket office and machines are in the arrivals hall. The price is approximate.',
          'Самый дешёвый путь: поезд S7 до Wien Mitte — около 25 минут, Railjet до Wien Hauptbahnhof — около 15 минут, каждый примерно раз в 30 минут. Билет от €4,10, действует во всём общественном транспорте Вены. Касса ÖBB и автоматы — в зале прилёта. Цена примерная.',
          'En ucuz yol: S7 treni Wien Mitte’ye yaklaşık 25 dakikada, Railjet Wien Hauptbahnhof’a yaklaşık 15 dakikada gider, her biri yaklaşık 30 dakikada bir. Bilet €4,10’dan başlar ve Viyana’nın tüm toplu taşımasında geçerlidir. ÖBB gişesi ve makineler geliş salonundadır. Fiyat yaklaşıktır.',
        ),
        [410, 410, 'EUR'],
        25,
        'https://www.oebb.at/',
        'https://www.viennaairport.com/passagiere/anreise__parken/s-bahn',
        'official',
      ),
      row(
        'rail',
        L(
          'City Airport Train (CAT) → Wien Mitte',
          'City Airport Train (CAT) → Wien Mitte',
          'City Airport Train (CAT) → Wien Mitte',
          'City Airport Train (CAT) → Wien Mitte',
        ),
        L(
          'CAT dayanmadan Wien Mitte-yə (U3/U4 metro xətləri) təxminən 21 dəqiqəyə gedir, 07:00–19:00 arası hər 12 dəqiqədən, qalan vaxt hər 15 dəqiqədən bir, 05:30–23:37. Birtərəfli bilet 14,90 €, gediş-gəliş 24,90 €; bilet gəliş zalındakı CAT kassasından və ya onlayn. Qiymət təxminidir.',
          'The CAT runs non-stop to Wien Mitte (metro lines U3/U4) in about 21 minutes, every 12 minutes from 07:00 to 19:00 and every 15 minutes otherwise, 05:30–23:37. One way €14.90, return €24.90; tickets at the CAT desk in arrivals or online. The price is approximate.',
          'CAT идёт без остановок до Wien Mitte (метро U3/U4) около 21 минут, с 07:00 до 19:00 каждые 12 минут, в остальное время каждые 15 минут, 05:30–23:37. В одну сторону €14,90, туда и обратно €24,90; билеты на стойке CAT в зале прилёта или онлайн. Цена примерная.',
          'CAT duraksız olarak Wien Mitte’ye (U3/U4 metro hatları) yaklaşık 21 dakikada gider, 07:00–19:00 arası 12 dakikada bir, diğer saatlerde 15 dakikada bir, 05:30–23:37. Tek yön €14,90, gidiş-dönüş €24,90; bilet geliş salonundaki CAT gişesinden veya internetten. Fiyat yaklaşıktır.',
        ),
        [1490, 1490, 'EUR'],
        21,
        'https://www.cityairporttrain.com/',
        'https://www.viennaairport.com/passagiere/anreise__parken/city_airport_train_cat',
        'official',
      ),
      row(
        'shuttle',
        L(
          'Vienna Airport Bus → Schwedenplatz',
          'Vienna Airport Bus → Schwedenplatz',
          'Vienna Airport Bus → Schwedenplatz',
          'Vienna Airport Bus → Schwedenplatz',
        ),
        L(
          'Vienna Airport Bus avtobusları şəhər mərkəzinə (Morzinplatz/Schwedenplatz) təxminən 20 dəqiqəyə, həmçinin Hauptbahnhof və Westbahnhof-a gedir; təxminən hər 30 dəqiqədən bir. Qiymət təxminidir.',
          'Vienna Airport Bus runs to the city centre (Morzinplatz/Schwedenplatz) in about 20 minutes, and also to Hauptbahnhof and Westbahnhof, about every 30 minutes. The price is approximate.',
          'Автобусы Vienna Airport Bus идут в центр (Morzinplatz/Schwedenplatz) примерно 20 минут, а также до Hauptbahnhof и Westbahnhof, примерно каждые 30 минут. Цена примерная.',
          'Vienna Airport Bus otobüsleri şehir merkezine (Morzinplatz/Schwedenplatz) yaklaşık 20 dakikada, ayrıca Hauptbahnhof ve Westbahnhof’a gider; yaklaşık 30 dakikada bir. Fiyat yaklaşıktır.',
        ),
        [900, 1100, 'EUR'],
        20,
        null,
        'https://www.viennaairport.com/passagiere/anreise__parken/busverbindungen',
        'estimate',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Taksi dayanacağı gəliş zalının qarşısındadır; “City Transfer” masaları gəliş zalındadır. Zalda sizə yaxınlaşıb taksi təklif edənlərdən imtina edin. Mərkəzə qiymət və vaxt təxminidir.',
          'The taxi rank is right outside arrivals; “City Transfer” desks are in the arrivals hall. Turn down people who offer you a taxi inside the hall. The price and time to the centre are approximate.',
          'Стоянка такси — у выхода из зала прилёта; стойки «City Transfer» — в зале прилёта. Не соглашайтесь на такси, если вам предлагают его прямо в зале. Цена и время до центра примерные.',
          'Taksi durağı geliş salonunun hemen önündedir; “City Transfer” kontuarları geliş salonundadır. Salonda size yaklaşıp taksi teklif edenleri reddedin. Merkeze fiyat ve süre yaklaşıktır.',
        ),
        [4000, 5500, 'EUR'],
        25,
        null,
        'https://www.viennaairport.com/passagiere/anreise__parken/taxis__limousinen',
        'estimate',
      ),
    ],
  },
  // ----- Nice -----
  {
    code: 'NCE',
    officialUrl: 'https://www.nice.aeroport.fr/',
    sourceUrl: 'https://www.nice.aeroport.fr/acces/transports-en-commun',
    terminals: L(
      'Nitsa hava limanının iki terminalı var: Terminal 1 və Terminal 2. Aralarında pulsuz tramvay (2 və B xətləri) işləyir. AZAL-ın terminalı hava limanının saytında göstərilməyib: biletinizdə yoxlayın.',
      'Nice airport has two terminals: Terminal 1 and Terminal 2, linked free of charge by tram lines 2 and B. The airport website does not name AZAL’s terminal: check your ticket.',
      'В аэропорту Ниццы два терминала: Терминал 1 и Терминал 2, между ними бесплатно ходит трамвай (линии 2 и B). Терминал AZAL на сайте аэропорта не указан: проверяйте билет.',
      'Nice havalimanının iki terminali vardır: Terminal 1 ve Terminal 2; aralarında ücretsiz tramvay (2 ve B hatları) çalışır. AZAL’ın terminali havalimanının sitesinde belirtilmemiş: biletinizi kontrol edin.',
    ),
    cityNote: L(
      'Nitsa hava limanı Kann və Monako üçün də əsas hava limanıdır. Kann–Mandelye hava limanı yalnız biznes təyyarələri üçündür.',
      'Nice airport is also the main airport for Cannes and Monaco. Cannes–Mandelieu airport serves business aviation only.',
      'Аэропорт Ниццы — основной и для Канн и Монако. Аэропорт Канны–Мандельё принимает только бизнес-авиацию.',
      'Nice havalimanı Cannes ve Monako için de ana havalimanıdır. Cannes–Mandelieu havalimanı yalnızca iş jetlerine hizmet verir.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (nice.aeroport.fr). Official: tram L2 to centre (Jean Médecin) <30 min every 7–8 min; AERO return ticket €10; taxi fixed fares 2026 Nice-Centre €32, Monaco €95, Cannes €85; TER from Nice Saint-Augustin (7 min walk from T1) every 15 min. Estimate (not from official page): tram single €1.70–2.00, TER €2–5 ~10 min. Cannes-Mandelieu note general knowledge.',
    ),
    transport: [
      row(
        'other',
        L(
          'Tramvay 2 → şəhər mərkəzi',
          'Tram line 2 → city centre',
          'Трамвай линии 2 → центр города',
          'Tramvay 2 → şehir merkezi',
        ),
        L(
          '2 nömrəli tramvay Terminal 1 və Terminal 2-dən şəhər mərkəzinə (Jean Médecin stansiyası) 30 dəqiqədən az vaxta və limana (Port Lympia) gedir, iş günləri təxminən hər 7–8 dəqiqədən bir. Bilet stansiyadakı avtomatlarda (sikkə, bank kartı) və ya Lignes d’Azur Tickets tətbiqində; AERO gediş-gəliş bileti 10 €. Birdəfəlik biletin qiyməti təxminidir.',
          'Tram line 2 runs from Terminal 1 and Terminal 2 to the city centre (Jean Médecin) in under 30 minutes and to the port (Port Lympia), about every 7–8 minutes on weekdays. Buy tickets at the station machines (coins, bank cards) or in the Lignes d’Azur Tickets app; the AERO return ticket is €10. The single-ticket price is approximate.',
          'Трамвай линии 2 идёт от Терминала 1 и Терминала 2 в центр (станция Jean Médecin) меньше чем за 30 минут и в порт (Port Lympia), по будням примерно каждые 7–8 минут. Билеты — в автоматах на станции (монеты, банковские карты) или в приложении Lignes d’Azur Tickets; билет AERO туда и обратно — €10. Цена разового билета примерная.',
          '2 numaralı tramvay Terminal 1 ve Terminal 2’den şehir merkezine (Jean Médecin) 30 dakikadan kısa sürede ve limana (Port Lympia) gider, hafta içi yaklaşık 7–8 dakikada bir. Bilet istasyondaki makinelerden (bozuk para, banka kartı) veya Lignes d’Azur Tickets uygulamasından; AERO gidiş-dönüş bileti €10. Tek biletin fiyatı yaklaşıktır.',
        ),
        [170, 200, 'EUR'],
        30,
        'https://www.lignesdazur.com/',
        'https://www.nice.aeroport.fr/acces/transports-en-commun',
        'estimate',
      ),
      row(
        'rail',
        L(
          'TER qatarı (Nice Saint-Augustin stansiyası)',
          'TER train (Nice Saint-Augustin station)',
          'Поезд TER (станция Nice Saint-Augustin)',
          'TER treni (Nice Saint-Augustin istasyonu)',
        ),
        L(
          'Nice Saint-Augustin stansiyası Terminal 1-dən (A0 çıxışı) piyada təxminən 7 dəqiqədir. Qatarlar iş günləri 05:50–22:00 arası hər 15 dəqiqədən, sonra 23:30-a qədər hər 30 dəqiqədən bir Nice-Ville, Kann və Monako istiqamətində gedir. Bilet ter.sncf.com və ya SNCF Connect-də. Qiymət və vaxt təxminidir.',
          'Nice Saint-Augustin station is about a 7-minute walk from Terminal 1 (exit A0). On weekdays trains run every 15 minutes from 05:50 to 22:00, then every 30 minutes until 23:30, towards Nice-Ville, Cannes and Monaco. Tickets on ter.sncf.com or SNCF Connect. Price and time are approximate.',
          'Станция Nice Saint-Augustin — примерно 7 минут пешком от Терминала 1 (выход A0). По будням поезда ходят каждые 15 минут с 05:50 до 22:00, затем каждые 30 минут до 23:30 — в сторону Nice-Ville, Канн и Монако. Билеты на ter.sncf.com или в SNCF Connect. Цена и время примерные.',
          'Nice Saint-Augustin istasyonu Terminal 1’den (A0 çıkışı) yürüyerek yaklaşık 7 dakikadır. Hafta içi trenler 05:50–22:00 arası 15 dakikada bir, sonra 23:30’a kadar 30 dakikada bir Nice-Ville, Cannes ve Monako yönüne gider. Bilet ter.sncf.com veya SNCF Connect’ten. Fiyat ve süre yaklaşıktır.',
        ),
        [200, 500, 'EUR'],
        10,
        null,
        'https://www.nice.aeroport.fr/acces/trains',
        'estimate',
      ),
      row(
        'taxi',
        L(
          'Taksi (sabit qiymət)',
          'Taxi (fixed fare)',
          'Такси (фиксированная цена)',
          'Taksi (sabit ücret)',
        ),
        L(
          'Taksi dayanacaqları Terminal 1 (A1 qapısı) və Terminal 2 (A3 qapısı) qarşısındadır. Hava limanından sabit qiymətlər (2026): Nitsa mərkəzi 32 €, Kann 85 €, Monako 95 €. 25 €-dan yuxarı gedişdə qəbz mütləqdir. Qiymət təxminidir, dəyişə bilər.',
          'Taxi ranks are outside Terminal 1 (door A1) and Terminal 2 (door A3). Fixed fares from the airport (2026): Nice centre €32, Cannes €85, Monaco €95. A receipt is required for rides over €25. The price is approximate and can change.',
          'Стоянки такси — у Терминала 1 (выход A1) и Терминала 2 (выход A3). Фиксированные цены из аэропорта (2026): центр Ниццы €32, Канны €85, Монако €95. При поездке дороже €25 чек обязателен. Цена примерная и может меняться.',
          'Taksi durakları Terminal 1 (A1 kapısı) ve Terminal 2 (A3 kapısı) önündedir. Havalimanından sabit ücretler (2026): Nice merkez €32, Cannes €85, Monako €95. €25 üzeri yolculukta fiş zorunludur. Fiyat yaklaşıktır, değişebilir.',
        ),
        [3200, 3200, 'EUR'],
        20,
        null,
        'https://www.nice.aeroport.fr/acces/taxis',
        'official',
      ),
    ],
  },
  // ----- Milan Malpensa -----
  {
    code: 'MXP',
    officialUrl: 'https://www.milanomalpensa-airport.com/',
    sourceUrl: 'https://www.milanomalpensa-airport.com/en/from-to/by-train',
    terminals: L(
      'Malpensanın iki terminalı var: Terminal 1 və Terminal 2. Aralarında pulsuz avtobus işləyir; Malpensa Express qatarı hər iki terminalda dayanır. AZAL-ın terminalını biletinizdə və aviaşirkətdə yoxlayın.',
      'Malpensa has two terminals: Terminal 1 and Terminal 2, linked by a free shuttle bus; the Malpensa Express train stops at both. Check AZAL’s terminal on your ticket and with the airline.',
      'В Мальпенсе два терминала: Терминал 1 и Терминал 2, между ними бесплатный автобус; поезд Malpensa Express останавливается у обоих. Терминал AZAL проверяйте в билете и у авиакомпании.',
      'Malpensa’nın iki terminali vardır: Terminal 1 ve Terminal 2; aralarında ücretsiz servis otobüsü çalışır, Malpensa Express treni ikisinde de durur. AZAL’ın terminalini biletinizde ve havayolunda kontrol edin.',
    ),
    cityNote: L(
      'Malpensa Milandan təxminən 50 km uzaqdadır. Milanın başqa hava limanları: Linate (LIN, şəhərə yaxın) və Berqamo Orio al Serio (BGY). Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Malpensa is about 50 km from Milan. Milan’s other airports are Linate (LIN, close to the city) and Bergamo Orio al Serio (BGY). Check which airport is on your ticket.',
      'Мальпенса — примерно в 50 км от Милана. Другие аэропорты Милана: Линате (LIN, рядом с городом) и Бергамо Орио-аль-Серио (BGY). Проверяйте, какой аэропорт указан в билете.',
      'Malpensa, Milano’ya yaklaşık 50 km uzaklıktadır. Milano’nun diğer havalimanları Linate (LIN, şehre yakın) ve Bergamo Orio al Serio’dur (BGY). Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (milanomalpensa-airport.com, malpensaexpress.it). Official: Malpensa Express €15 to Centrale (~51 min) or Cadorna (~37 min); buses to Centrale every ~20 min (4 operators), bus area T1 level -1. Estimate (not from official page): bus €10–13 ~50–60 min; taxi fixed fare €110–120 (taxi page body loads by script; search snippet says €114). Distance 49 km from the operator page.',
    ),
    transport: [
      row(
        'rail',
        L(
          'Malpensa Express → Milano Centrale / Cadorna',
          'Malpensa Express → Milano Centrale / Cadorna',
          'Malpensa Express → Milano Centrale / Cadorna',
          'Malpensa Express → Milano Centrale / Cadorna',
        ),
        L(
          'Qatar Terminal 1 və Terminal 2-dən Milano Cadorna-ya (təxminən 37 dəqiqə) və Porta Garibaldi üzərindən Milano Centrale-yə (təxminən 51 dəqiqə) gedir. Birtərəfli bilet 15 €. Qatarlar təxminən hər 30 dəqiqədən bir; ilk və son qatar saatlarını malpensaexpress.it-də yoxlayın. Qiymət təxminidir.',
          'Trains run from Terminal 1 and Terminal 2 to Milano Cadorna (about 37 minutes) and via Porta Garibaldi to Milano Centrale (about 51 minutes). A single ticket is €15. Trains run about every 30 minutes; check the first and last train on malpensaexpress.it. The price is approximate.',
          'Поезда идут от Терминала 1 и Терминала 2 до Milano Cadorna (около 37 минут) и через Porta Garibaldi до Milano Centrale (около 51 минуты). Билет в одну сторону €15. Поезда примерно каждые 30 минут; первый и последний поезд смотрите на malpensaexpress.it. Цена примерная.',
          'Trenler Terminal 1 ve Terminal 2’den Milano Cadorna’ya (yaklaşık 37 dakika) ve Porta Garibaldi üzerinden Milano Centrale’ye (yaklaşık 51 dakika) gider. Tek yön bilet €15. Trenler yaklaşık 30 dakikada bir; ilk ve son tren saatlerini malpensaexpress.it’te kontrol edin. Fiyat yaklaşıktır.',
        ),
        [1500, 1500, 'EUR'],
        40,
        'https://www.malpensaexpress.it/en/',
        'https://www.malpensaexpress.it/en/lines-and-timetable/most-searched-lines/malpensa-aeroporto-t1-milano-centrale-route/',
        'official',
      ),
      row(
        'shuttle',
        L(
          'Avtobus → Milano Centrale',
          'Bus → Milano Centrale',
          'Автобус → Milano Centrale',
          'Otobüs → Milano Centrale',
        ),
        L(
          'Dörd şirkət (Terravision, Malpensa Bus Express, Malpensa Shuttle, Caronte) Milano Centrale vağzalına avtobus işlədir, ümumilikdə təxminən hər 20 dəqiqədən bir. Avtobusların çoxu Terminal 1-in -1 səviyyəsindəki avtobus zonasından yola düşür. Qiymət və vaxt təxminidir.',
          'Four companies (Terravision, Malpensa Bus Express, Malpensa Shuttle, Caronte) run buses to Milano Centrale station, together about every 20 minutes. Most buses leave from the bus area on level -1 of Terminal 1. Price and time are approximate.',
          'Четыре компании (Terravision, Malpensa Bus Express, Malpensa Shuttle, Caronte) возят до вокзала Milano Centrale, вместе примерно каждые 20 минут. Большинство автобусов отправляется из автобусной зоны на уровне -1 Терминала 1. Цена и время примерные.',
          'Dört firma (Terravision, Malpensa Bus Express, Malpensa Shuttle, Caronte) Milano Centrale garına otobüs çalıştırır, toplamda yaklaşık 20 dakikada bir. Otobüslerin çoğu Terminal 1’in -1 katındaki otobüs alanından kalkar. Fiyat ve süre yaklaşıktır.',
        ),
        [1000, 1300, 'EUR'],
        55,
        null,
        'https://www.milanomalpensa-airport.com/en/from-to/by-bus',
        'estimate',
      ),
      row(
        'taxi',
        L(
          'Taksi (sabit qiymət)',
          'Taxi (fixed fare)',
          'Такси (фиксированная цена)',
          'Taksi (sabit ücret)',
        ),
        L(
          'Malpensadan Milanın istənilən ünvanına taksi üçün sabit qiymət tətbiq olunur. Rəsmi taksiləri terminalın qarşısındakı dayanacaqdan götürün. Qiymət və vaxt təxminidir.',
          'Taxis from Malpensa to any address in Milan charge a fixed fare. Take official taxis from the rank outside the terminal. Price and time are approximate.',
          'Такси из Мальпенсы до любого адреса в Милане — по фиксированной цене. Садитесь в официальное такси на стоянке у терминала. Цена и время примерные.',
          'Malpensa’dan Milano’daki her adrese taksi için sabit ücret uygulanır. Resmi taksileri terminal önündeki duraktan alın. Fiyat ve süre yaklaşıktır.',
        ),
        [11000, 12000, 'EUR'],
        50,
        null,
        'https://www.milanomalpensa-airport.com/en/from-to/by-taxi',
        'estimate',
      ),
    ],
  },
  // ----- Rome Fiumicino -----
  {
    code: 'FCO',
    officialUrl: 'https://www.adr.it/',
    sourceUrl: 'https://www.trenitalia.com/en/connections/leonardo-express.html',
    terminals: null,
    cityNote: L(
      'Romanın ikinci hava limanı Ciampino (CIA) əsasən ucuz aviaşirkətlərə xidmət edir. Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Rome’s second airport, Ciampino (CIA), mostly serves low-cost airlines. Check which airport is on your ticket.',
      'Второй аэропорт Рима — Чампино (CIA) — обслуживает в основном лоукостеры. Проверяйте, какой аэропорт указан в билете.',
      'Roma’nın ikinci havalimanı Ciampino (CIA) çoğunlukla düşük maliyetli havayollarına hizmet verir. Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (trenitalia.com). adr.it shows a Cloudflare challenge (not bypassed): no terminals, buses or taxi page drafted. Official: Leonardo Express €14, 32 min, every 15 min (some 30), ticket valid 90 min; FL1 to Tiburtina 48 min, every 15 min (30 on Sundays). Estimate (not from official page): FL1 €8. Taxi not drafted (no readable official page). CIA note general knowledge.',
    ),
    transport: [
      row(
        'rail',
        L(
          'Leonardo Express → Roma Termini',
          'Leonardo Express → Roma Termini',
          'Leonardo Express → Roma Termini',
          'Leonardo Express → Roma Termini',
        ),
        L(
          'Dayanmadan Roma Termini vağzalına təxminən 32 dəqiqəyə gedir, təxminən hər 15 dəqiqədən (bəzi saatlarda 30 dəqiqədən) bir. Birtərəfli bilet 14 €; turniketdə təmassız bank kartı ilə də ödəmək olar. Bilet təsdiqdən sonra 90 dəqiqə keçərlidir. Qiymət təxminidir.',
          'Non-stop to Roma Termini in about 32 minutes, about every 15 minutes (every 30 at some times). A single ticket is €14; you can also tap a contactless bank card at the turnstiles. The ticket is valid for 90 minutes after validation. The price is approximate.',
          'Без остановок до вокзала Roma Termini около 32 минут, примерно каждые 15 минут (в некоторые часы раз в 30 минут). Билет в одну сторону €14; можно оплатить бесконтактной картой прямо на турникете. Билет действует 90 минут после валидации. Цена примерная.',
          'Duraksız olarak Roma Termini’ye yaklaşık 32 dakikada gider, yaklaşık 15 dakikada bir (bazı saatlerde 30 dakikada bir). Tek yön bilet €14; turnikede temassız banka kartıyla da ödenebilir. Bilet onaylandıktan sonra 90 dakika geçerlidir. Fiyat yaklaşıktır.',
        ),
        [1400, 1400, 'EUR'],
        32,
        'https://www.trenitalia.com/en/connections/leonardo-express.html',
        'https://www.trenitalia.com/en/connections/leonardo-express.html',
        'official',
      ),
      row(
        'rail',
        L(
          'Regional qatar FL1 → Roma Tiburtina',
          'Regional train FL1 → Roma Tiburtina',
          'Региональный поезд FL1 → Roma Tiburtina',
          'Bölgesel tren FL1 → Roma Tiburtina',
        ),
        L(
          'FL1 qatarı hava limanından Trastevere, Ostiense və Tiburtina stansiyalarına gedir; Tiburtinaya təxminən 48 dəqiqə. İş günləri hər 15, bazar və bayram günləri hər 30 dəqiqədən bir. Leonardo Express-dən ucuzdur, amma Termini-yə getmir. Qiymət təxminidir.',
          'The FL1 train runs from the airport to Trastevere, Ostiense and Tiburtina stations; about 48 minutes to Tiburtina. Every 15 minutes on working days, every 30 on Sundays and holidays. Cheaper than the Leonardo Express, but it does not go to Termini. The price is approximate.',
          'Поезд FL1 идёт из аэропорта до станций Trastevere, Ostiense и Tiburtina; до Tiburtina около 48 минут. По будням каждые 15 минут, в воскресенье и праздники каждые 30. Дешевле Leonardo Express, но до Termini не идёт. Цена примерная.',
          'FL1 treni havalimanından Trastevere, Ostiense ve Tiburtina istasyonlarına gider; Tiburtina’ya yaklaşık 48 dakika. Hafta içi 15, pazar ve tatil günleri 30 dakikada bir. Leonardo Express’ten ucuzdur ama Termini’ye gitmez. Fiyat yaklaşıktır.',
        ),
        [800, 800, 'EUR'],
        48,
        null,
        'https://www.trenitalia.com/en/services/connections-to-and-from-rome-fiumicino-airport.html',
        'estimate',
      ),
    ],
  },
  // ----- Ankara Esenboğa -----
  {
    code: 'ESB',
    officialUrl: 'https://www.esenbogaairport.com/',
    sourceUrl: 'https://www.ego.gov.tr/tr/sayfa/2118/esenboga-hava-alanina-ulasim',
    terminals: null,
    cityNote: null,
    adminNote: note(
      'Agent draft 27 Dec 2026 (ego.gov.tr). esenbogaairport.com loads its content by script from cms.tav.aero (not drafted). Official: EGO bus 442 AŞTİ–Kızılay–Havalimanı, 150 TL (ego.gov.tr fares page), free cards valid, no student fare; taxis 24/7 at domestic and international arrivals/departures floors. Estimate (not from official page): bus ~45 min; taxi to Kızılay 900–1300 TRY ~35 min. Terminals and city note left empty.',
    ),
    transport: [
      row(
        'bus',
        L(
          'EGO avtobusu 442 → Kızılay / AŞTİ',
          'EGO bus 442 → Kızılay / AŞTİ',
          'Автобус EGO 442 → Кызылай / AŞTİ',
          'EGO otobüsü 442 → Kızılay / AŞTİ',
        ),
        L(
          '442 nömrəli EGO avtobusu hava limanından 15 Temmuz Kızılay Milli İrade Meydanı və AŞTİ avtovağzalına gedir. Gediş haqqı 150 TL-dir; ödəniş kartla (serbest kart), tələbə tarifi yoxdur. Hərəkət saatlarını EGO saytında yoxlayın; yol vaxtı təxminidir.',
          'EGO bus 442 runs from the airport to 15 Temmuz Kızılay Milli İrade Square and AŞTİ bus station. The fare is 150 TL, paid by card (serbest kart); there is no student fare. Check departure times on the EGO website; the travel time is approximate.',
          'Автобус EGO 442 идёт из аэропорта до площади 15 Temmuz Kızılay Milli İrade и автовокзала AŞTİ. Проезд 150 TL, оплата картой (serbest kart), студенческого тарифа нет. Расписание смотрите на сайте EGO; время в пути примерное.',
          '442 numaralı EGO otobüsü havalimanından 15 Temmuz Kızılay Milli İrade Meydanı ve AŞTİ’ye gider. Ücret 150 TL’dir; serbest kartlar geçerlidir, öğrenci tarifesi yoktur. Hareket saatlerini EGO sitesinde kontrol edin; yolculuk süresi yaklaşıktır.',
        ),
        [15000, 15000, 'TRY'],
        45,
        'https://www.ego.gov.tr/tr/sayfa/2118/esenboga-hava-alanina-ulasim',
        'https://www.ego.gov.tr/tr/sayfa/2098/tasima-ucretleri',
        'official',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Taksilər iç və dış hat gəliş və gediş mərtəbələrindəki ayrılmış yerlərdə 24 saat xidmət göstərir. Qiymət sayğacla; Kızılay-a qiymət və vaxt təxminidir.',
          'Taxis serve 24/7 from the marked areas on the domestic and international arrivals and departures floors. The fare is metered; the price and time to Kızılay are approximate.',
          'Такси работают круглосуточно в отведённых зонах на этажах прилёта и вылета внутренних и международных линий. Цена по счётчику; цена и время до Кызылая примерные.',
          'Taksiler iç ve dış hat geliş ve gidiş katlarındaki ayrılmış alanlarda 7/24 hizmet verir. Ücret taksimetreyle; Kızılay’a fiyat ve süre yaklaşıktır.',
        ),
        [90000, 130000, 'TRY'],
        35,
        null,
        'https://www.ego.gov.tr/tr/sayfa/2118/esenboga-hava-alanina-ulasim',
        'estimate',
      ),
    ],
  },
  // ----- Antalya -----
  {
    code: 'AYT',
    officialUrl: 'https://www.antalya-airport.aero/',
    sourceUrl:
      'https://www.antalya-airport.aero/passengers-visitors/transportation/buses-and-mass-transport',
    terminals: L(
      'Antalya hava limanında üç sərnişin terminalı var: 1-ci Beynəlxalq Terminal, Daxili Terminal (1-ci Beynəlxalq Terminalla birləşik) və 2-ci Beynəlxalq Terminal. 1-ci və 2-ci beynəlxalq terminallar arası təxminən 2,5 km-dir; aralarında pulsuz dairəvi avtobus işləyir (dayanacaqlar gediş bölməsinin qarşısında). AZAL-ın terminalını biletinizdə yoxlayın.',
      'Antalya airport has three passenger terminals: International Terminal 1, the Domestic Terminal (connected to International Terminal 1) and International Terminal 2. Terminals 1 and 2 are about 2.5 km apart, linked by a free ring shuttle (stops in front of departures). Check AZAL’s terminal on your ticket.',
      'В аэропорту Антальи три пассажирских терминала: Международный терминал 1, Внутренний терминал (соединён с Международным терминалом 1) и Международный терминал 2. Между терминалами 1 и 2 около 2,5 км, ходит бесплатный кольцевой автобус (остановки у зоны вылета). Терминал AZAL проверяйте в билете.',
      'Antalya havalimanında üç yolcu terminali vardır: 1. Dış Hatlar Terminali, İç Hatlar Terminali (1. Dış Hatlar ile bağlantılı) ve 2. Dış Hatlar Terminali. 1. ve 2. dış hatlar arası yaklaşık 2,5 km’dir; aralarında ücretsiz ring servisi çalışır (duraklar giden yolcu bölümünün önünde). AZAL’ın terminalini biletinizde kontrol edin.',
    ),
    cityNote: L(
      'Hava limanı Antalya mərkəzindən maşınla təxminən 20 dəqiqəlikdir. Alanya istiqaməti üçün daha yaxın Gazipaşa-Alanya hava limanı (GZP) da var.',
      'The airport is about 20 minutes by car from central Antalya. For Alanya there is also the closer Gazipaşa-Alanya airport (GZP).',
      'Аэропорт примерно в 20 минутах езды от центра Антальи. Для Алании есть и более близкий аэропорт Газипаша-Аланья (GZP).',
      'Havalimanı Antalya merkezine arabayla yaklaşık 20 dakikadır. Alanya için daha yakın Gazipaşa-Alanya havalimanı (GZP) da vardır.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (antalya-airport.aero). Official: AntRay tram Airport–Meydan–Fatih, city buses (times in Antalyakart app, 0242 606 07 07), free ring shuttle T1↔T2, taxis at all arrival exits, ~20 min by car. No fares published. Estimate (not from official page): tram/bus 30–45 TRY ~35–40 min, taxi to centre 600–900 TRY ~25 min. GZP note general knowledge; AZAL terminal not in readable list.',
    ),
    transport: [
      row(
        'other',
        L(
          'AntRay tramvayı → Meydan / Fatih',
          'AntRay tram → Meydan / Fatih',
          'Трамвай AntRay → Meydan / Fatih',
          'AntRay tramvayı → Meydan / Fatih',
        ),
        L(
          'AntRay tramvayı Hava limanı–Meydan–Fatih xəttində işləyir: şəhər mərkəzinə və Antalya şəhərlərarası avtovağzalına gedir. Ödəniş Antalyakart ilə. Qiymət və vaxt təxminidir.',
          'The AntRay tram runs on the Airport–Meydan–Fatih line, to the city centre and Antalya intercity bus station. Pay with Antalyakart. Price and time are approximate.',
          'Трамвай AntRay ходит по линии Аэропорт–Meydan–Fatih: в центр города и на междугородний автовокзал Антальи. Оплата картой Antalyakart. Цена и время примерные.',
          'AntRay tramvayı Havalimanı–Meydan–Fatih hattında çalışır; şehir merkezine ve Antalya Otogarı’na gider. Ödeme Antalyakart ile. Fiyat ve süre yaklaşıktır.',
        ),
        [3000, 4500, 'TRY'],
        40,
        null,
        'https://www.antalya-airport.aero/passengers-visitors/transportation/buses-and-mass-transport',
        'estimate',
      ),
      row(
        'bus',
        L('Şəhər avtobusları', 'City buses', 'Городские автобусы', 'Şehir otobüsleri'),
        L(
          'Şəhər avtobusları hava limanından Antalya mərkəzinə və avtovağzala gedir. Hərəkət saatlarını Antalyakart tətbiqində və ya 0242 606 07 07 nömrəsindən öyrənin. Qiymət təxminidir.',
          'City buses run from the airport to central Antalya and the bus station. Find times in the Antalyakart app or on 0242 606 07 07. The price is approximate.',
          'Городские автобусы идут из аэропорта в центр Антальи и на автовокзал. Расписание — в приложении Antalyakart или по номеру 0242 606 07 07. Цена примерная.',
          'Şehir otobüsleri havalimanından Antalya merkezine ve otogara gider. Saatleri Antalyakart uygulamasından veya 0242 606 07 07’den öğrenin. Fiyat yaklaşıktır.',
        ),
        [3000, 4500, 'TRY'],
        null,
        null,
        'https://www.antalya-airport.aero/passengers-visitors/transportation/buses-and-mass-transport',
        'estimate',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Taksi dayanacaqları bütün terminalların gəliş çıxışlarının qarşısındadır; sürücülərin hava limanı vəsiqəsi var. Taksi dayanacağının yanında qiymət lövhəsi asılıb. Mərkəzə qiymət və vaxt təxminidir.',
          'Taxi ranks are in front of the arrivals exits of all terminals; drivers wear airport ID tags. A fare board is posted near the taxi rank. The price and time to the centre are approximate.',
          'Стоянки такси — у выходов из зон прилёта всех терминалов; у водителей есть удостоверения аэропорта. Рядом со стоянкой висит табло с ценами. Цена и время до центра примерные.',
          'Taksi durakları tüm terminallerin geliş çıkışlarının önündedir; sürücülerin havalimanı kimlik kartı vardır. Taksi durağının yanında ücret tabelası bulunur. Merkeze fiyat ve süre yaklaşıktır.',
        ),
        [60000, 90000, 'TRY'],
        25,
        null,
        'https://www.antalya-airport.aero/passengers-visitors/transportation/taxis',
        'estimate',
      ),
    ],
  },
  // ----- Batumi -----
  {
    code: 'BUS',
    officialUrl: 'https://www.batumiairport.com/',
    sourceUrl: 'https://www.batumiairport.com/en-EN/passenger-guide/to-from-the-airport/page/bus',
    terminals: L(
      'Batumi hava limanının bir sərnişin terminalı var. Avtobus dayanacağı və taksilər terminalın çıxışındadır.',
      'Batumi airport has one passenger terminal. The bus stop and taxis are at the terminal exit.',
      'В аэропорту Батуми один пассажирский терминал. Остановка автобуса и такси — у выхода из терминала.',
      'Batum havalimanının tek yolcu terminali vardır. Otobüs durağı ve taksiler terminal çıkışındadır.',
    ),
    cityNote: L(
      'Gürcüstanın digər beynəlxalq hava limanları Kutaisi (KUT) və Tbilisidir (TBS). Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Georgia’s other international airports are Kutaisi (KUT) and Tbilisi (TBS). Check which airport is on your ticket.',
      'Другие международные аэропорты Грузии — Кутаиси (KUT) и Тбилиси (TBS). Проверяйте, какой аэропорт указан в билете.',
      'Gürcistan’ın diğer uluslararası havalimanları Kutaisi (KUT) ve Tiflis’tir (TBS). Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (batumiairport.com). Official: municipal bus No10 Airport–Batumi Centre, stop in front of the terminal, ~20 min, 0.30 GEL (as printed; looks old — verify); taxi 10–15 min to the centre. Estimate (not from official page): taxi 15–25 GEL.',
    ),
    transport: [
      row(
        'bus',
        L(
          '10 nömrəli şəhər avtobusu → Batumi mərkəzi',
          'City bus No10 → Batumi centre',
          'Городской автобус №10 → центр Батуми',
          '10 numaralı şehir otobüsü → Batum merkezi',
        ),
        L(
          'Batuminin 10 nömrəli bələdiyyə avtobusu Hava limanı–Batumi mərkəzi marşrutu ilə gedir. Dayanacaq terminalın qarşısındadır, mərkəzə təxminən 20 dəqiqə. Hava limanının saytında gediş haqqı 0,30 GEL göstərilib; qiymət təxminidir, yerində yoxlayın.',
          'Batumi municipal bus No10 runs on the Airport–Batumi Centre route. The stop is in front of the terminal, about 20 minutes to the centre. The airport website gives the fare as 0.30 GEL; the price is approximate, check it locally.',
          'Муниципальный автобус №10 ходит по маршруту Аэропорт–центр Батуми. Остановка перед терминалом, до центра около 20 минут. На сайте аэропорта проезд указан 0,30 GEL; цена примерная, уточняйте на месте.',
          'Batum’un 10 numaralı belediye otobüsü Havalimanı–Batum Merkez güzergâhında çalışır. Durak terminalin önündedir, merkeze yaklaşık 20 dakika. Havalimanı sitesinde ücret 0,30 GEL yazıyor; fiyat yaklaşıktır, yerinde kontrol edin.',
        ),
        [30, 30, 'GEL'],
        20,
        null,
        'https://www.batumiairport.com/en-EN/passenger-guide/to-from-the-airport/page/bus',
        'official',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Taksilər terminaldan çıxan kimi gözləyir; şəhər mərkəzinə təxminən 10–15 dəqiqəlik yoldur. Qiyməti əvvəlcədən razılaşdırın; qiymət təxminidir.',
          'Taxis wait right at the terminal exit; the ride to the city centre takes about 10–15 minutes. Agree on the price first; the price is approximate.',
          'Такси ждут сразу у выхода из терминала; до центра около 10–15 минут. Договоритесь о цене заранее; цена примерная.',
          'Taksiler terminal çıkışında bekler; şehir merkezine yaklaşık 10–15 dakikalık yoldur. Ücreti önceden konuşun; fiyat yaklaşıktır.',
        ),
        [1500, 2500, 'GEL'],
        15,
        null,
        'https://www.batumiairport.com/en-EN/passenger-guide/to-from-the-airport/page/taxi',
        'estimate',
      ),
    ],
  },
  // ----- Medina -----
  {
    code: 'MED',
    officialUrl: 'https://www.tibahairports.com/',
    sourceUrl: 'https://www.tibahairports.com/en-EN/passenger-guide/to-from-the-airport/page/taxi',
    terminals: null,
    cityNote: null,
    adminNote: note(
      'Agent draft 27 Dec 2026 (tibahairports.com). Official: airport taxi fare table by area — Central Haram area 20 km 75 SAR (5 seats) / 90 SAR (7 seats); Quba 60/75; Airport Road 50/65. Ride apps (Careem, Jeeny) and shuttle buses listed, bus page 404. Estimate (not from official page): ~30 min to the Haram. Terminals not drafted.',
    ),
    transport: [
      row(
        'taxi',
        L(
          'Hava limanı taksisi (sabit tarif)',
          'Airport taxi (fixed fares)',
          'Такси аэропорта (фиксированные цены)',
          'Havalimanı taksisi (sabit tarife)',
        ),
        L(
          'Hava limanının taksi tarifi əraziyə görədir. Məscidi-Nəbəvi ətrafı (Mərkəzi Hərəm ərazisi, təxminən 20 km): 5 nəfərlik maşın 75 SAR, 7 nəfərlik 90 SAR. Quba məhəllələri: 60 / 75 SAR. Careem və Jeeny tətbiqləri də işləyir. Qiymət və vaxt təxminidir.',
          'Airport taxi fares depend on the area. Central Haram area (about 20 km): 75 SAR for a 5-seat car, 90 SAR for a 7-seat car. Quba neighbourhoods: 60 / 75 SAR. Careem and Jeeny apps also work. Price and time are approximate.',
          'Цены такси аэропорта зависят от района. Район Центрального Харама (около 20 км): 75 SAR за 5-местную машину, 90 SAR за 7-местную. Районы Куба: 60 / 75 SAR. Работают также приложения Careem и Jeeny. Цена и время примерные.',
          'Havalimanı taksi ücreti bölgeye göredir. Merkez Harem bölgesi (yaklaşık 20 km): 5 kişilik araç 75 SAR, 7 kişilik 90 SAR. Kuba mahalleleri: 60 / 75 SAR. Careem ve Jeeny uygulamaları da çalışır. Fiyat ve süre yaklaşıktır.',
        ),
        [7500, 9000, 'SAR'],
        30,
        'https://www.tibahairports.com/en-EN/passenger-guide/to-from-the-airport',
        'https://www.tibahairports.com/en-EN/passenger-guide/to-from-the-airport/page/taxi',
        'official',
      ),
    ],
  },
  // ----- Astana -----
  {
    code: 'NQZ',
    officialUrl: 'https://nn-airport.kz/',
    sourceUrl: 'https://nn-airport.kz/pages/bus',
    terminals: null,
    cityNote: null,
    adminNote: note(
      'Agent draft 27 Dec 2026 (nn-airport.kz, Kazakh pages). Official: buses No10 (from the airport 06:40–22:24, every 5–7 min) and No12 (07:50–22:30, every 15 min); Region Taxi +7 701 555 55 55. Estimate (not from official page): bus fare 150–250 KZT, ~45–60 min; taxi 3000–5000 KZT ~25 min. Terminals not drafted.',
    ),
    transport: [
      row(
        'bus',
        L(
          'Şəhər avtobusları 10 və 12',
          'City buses 10 and 12',
          'Городские автобусы 10 и 12',
          'Şehir otobüsleri 10 ve 12',
        ),
        L(
          '10 nömrəli avtobus hava limanından 06:40–22:24 arası hər 5–7 dəqiqədən, 12 nömrəli avtobus 07:50–22:30 arası hər 15 dəqiqədən bir şəhərə gedir. Ödəniş nəqliyyat kartı və ya bank kartı ilə. Qiymət və vaxt təxminidir.',
          'Bus 10 leaves the airport for the city every 5–7 minutes from 06:40 to 22:24, bus 12 every 15 minutes from 07:50 to 22:30. Pay with a transport card or bank card. Price and time are approximate.',
          'Автобус 10 идёт из аэропорта в город с 06:40 до 22:24 каждые 5–7 минут, автобус 12 — с 07:50 до 22:30 каждые 15 минут. Оплата транспортной или банковской картой. Цена и время примерные.',
          '10 numaralı otobüs havalimanından şehre 06:40–22:24 arası 5–7 dakikada bir, 12 numaralı otobüs 07:50–22:30 arası 15 dakikada bir gider. Ödeme ulaşım kartı veya banka kartıyla. Fiyat ve süre yaklaşıktır.',
        ),
        [15000, 25000, 'KZT'],
        50,
        null,
        'https://nn-airport.kz/pages/bus',
        'estimate',
      ),
      row(
        'taxi',
        L('Region Taxi', 'Region Taxi', 'Region Taxi', 'Region Taxi'),
        L(
          'Hava limanında vahid taksi xidməti Region Taxi işləyir: +7 701 555 55 55. Şəhər mərkəzinə qiymət və vaxt təxminidir.',
          'The airport’s single taxi service is Region Taxi: +7 701 555 55 55. The price and time to the city centre are approximate.',
          'В аэропорту работает единая служба такси Region Taxi: +7 701 555 55 55. Цена и время до центра примерные.',
          'Havalimanında tek taksi hizmeti Region Taxi’dir: +7 701 555 55 55. Şehir merkezine fiyat ve süre yaklaşıktır.',
        ),
        [300000, 500000, 'KZT'],
        25,
        null,
        'https://nn-airport.kz/pages/taxi',
        'estimate',
      ),
    ],
  },
  // ----- Delhi -----
  {
    code: 'DEL',
    officialUrl: 'https://www.newdelhiairport.in/',
    sourceUrl: 'https://www.newdelhiairport.in/to-and-from-airport/metro',
    terminals: L(
      'Dehli hava limanının üç terminalı var: T1, T2 və T3. Hava limanının saytına görə Airport Express (narıncı xətt) metrosu Terminal 2–3-ə, Magenta xətti Terminal 1-ə gəlir. Hansı terminaldan uçduğunuzu biletinizdə yoxlayın.',
      'Delhi airport has three terminals: T1, T2 and T3. According to the airport website, the Airport Express (Orange Line) metro serves Terminals 2–3 and the Magenta Line serves Terminal 1. Check your terminal on your ticket.',
      'В аэропорту Дели три терминала: T1, T2 и T3. По данным сайта аэропорта, метро Airport Express (оранжевая линия) подходит к Терминалам 2–3, линия Magenta — к Терминалу 1. Терминал проверяйте в билете.',
      'Delhi havalimanının üç terminali vardır: T1, T2 ve T3. Havalimanı sitesine göre Airport Express (Turuncu Hat) metrosu Terminal 2–3’e, Magenta Hattı Terminal 1’e gelir. Hangi terminalden uçtuğunuzu biletinizde kontrol edin.',
    ),
    cityNote: null,
    adminNote: note(
      'Agent draft 27 Dec 2026 (newdelhiairport.in). Official: Airport Express (Orange Line) at T2/T3, Magenta Line at T1, trains every ~5 min (live widget); prepaid / fixed-rate taxis and Uber, Ola, Rapido at all terminals 24/7. Estimate (not from official page): Orange Line to New Delhi station ₹50–75 ~20 min; taxi ₹500–900 ~45 min. AZAL terminal not stated.',
    ),
    transport: [
      row(
        'metro',
        L(
          'Metro: Airport Express (narıncı xətt)',
          'Metro: Airport Express (Orange Line)',
          'Метро: Airport Express (оранжевая линия)',
          'Metro: Airport Express (Turuncu Hat)',
        ),
        L(
          'Airport Express xətti Terminal 2–3-dən Dwarka Sektor 21, Shivaji Stadium və New Delhi dəmir yolu stansiyasına gedir. Terminal 1-də Magenta xətti var. Qatarlar təxminən hər 5 dəqiqədən bir. Qiymət və vaxt təxminidir; cədvəli delhimetrorail.com-da yoxlayın.',
          'The Airport Express line runs from Terminals 2–3 to Dwarka Sector 21, Shivaji Stadium and New Delhi railway station. Terminal 1 has the Magenta Line. Trains run about every 5 minutes. Price and time are approximate; check times on delhimetrorail.com.',
          'Линия Airport Express идёт от Терминалов 2–3 до Dwarka Sector 21, Shivaji Stadium и ж/д вокзала New Delhi. У Терминала 1 — линия Magenta. Поезда примерно каждые 5 минут. Цена и время примерные; расписание на delhimetrorail.com.',
          'Airport Express hattı Terminal 2–3’ten Dwarka Sektör 21, Shivaji Stadium ve New Delhi tren istasyonuna gider. Terminal 1’de Magenta Hattı vardır. Trenler yaklaşık 5 dakikada bir. Fiyat ve süre yaklaşıktır; saatleri delhimetrorail.com’da kontrol edin.',
        ),
        [5000, 7500, 'INR'],
        20,
        'https://www.delhimetrorail.com/',
        'https://www.newdelhiairport.in/to-and-from-airport/metro',
        'estimate',
      ),
      row(
        'taxi',
        L(
          'Taksi və tətbiq maşınları',
          'Taxis and app cabs',
          'Такси и машины по приложению',
          'Taksi ve uygulama araçları',
        ),
        L(
          'Hər üç terminalda gəliş qapılarının qarşısında 24 saat əvvəlcədən ödənişli (prepaid) və sabit qiymətli taksilər, həmçinin Uber, Ola və Rapido var. Mərkəzə qiymət və vaxt təxminidir.',
          'At all three terminals there are 24/7 prepaid and fixed-rate taxis outside the arrival gates, plus Uber, Ola and Rapido. The price and time to the centre are approximate.',
          'У всех трёх терминалов, у выходов из зоны прилёта, круглосуточно работают предоплаченные и такси с фиксированной ценой, а также Uber, Ola и Rapido. Цена и время до центра примерные.',
          'Üç terminalde de geliş kapılarının önünde 7/24 ön ödemeli ve sabit ücretli taksiler ile Uber, Ola ve Rapido vardır. Merkeze fiyat ve süre yaklaşıktır.',
        ),
        [50000, 90000, 'INR'],
        45,
        null,
        'https://www.newdelhiairport.in/to-and-from-airport/cab-or-taxi',
        'estimate',
      ),
    ],
  },
  // ----- Moscow Vnukovo -----
  {
    code: 'VKO',
    officialUrl: 'https://www.vnukovo.ru/',
    sourceUrl: 'https://aeroexpress.ru/',
    terminals: null,
    cityNote: L(
      'Moskvanın başqa beynəlxalq hava limanları Şeremetyevo (SVO), Domodedovo (DME) və Jukovskidir (ZIA). Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Moscow’s other international airports are Sheremetyevo (SVO), Domodedovo (DME) and Zhukovsky (ZIA). Check which airport is on your ticket.',
      'Другие международные аэропорты Москвы — Шереметьево (SVO), Домодедово (DME) и Жуковский (ZIA). Проверяйте, какой аэропорт указан в билете.',
      'Moskova’nın diğer uluslararası havalimanları Şeremetyevo (SVO), Domodedovo (DME) ve Jukovski’dir (ZIA). Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (aeroexpress.ru home page). vnukovo.ru shows a script loader page (bot check, not bypassed): no terminals or taxi drafted. Official: Aeroexpress train to VKO from 450 RUB, ticket valid 90 days. Estimate (not from official page): from Kievsky station, ~35–40 min; upper price 700 RUB. City note general knowledge.',
    ),
    transport: [
      row(
        'rail',
        L(
          'Aeroekspress qatarı → Kiyev vağzalı',
          'Aeroexpress train → Kievsky station',
          'Аэроэкспресс → Киевский вокзал',
          'Aeroexpress treni → Kiyevski Garı',
        ),
        L(
          'Aeroekspress qatarı Vnukovo hava limanını Moskvanın Kiyev vağzalı ilə birləşdirir. Bilet 450 rubldan başlayır və seçilən tarixdən 90 gün keçərlidir; bileti aeroexpress.ru-da, tətbiqdə və ya kassada alın. Qiymət, cədvəl və yol vaxtı təxminidir.',
          'The Aeroexpress train links Vnukovo airport with Moscow’s Kievsky station. Tickets start at 450 RUB and are valid for 90 days from the chosen date; buy on aeroexpress.ru, in the app or at the ticket office. Price, timetable and travel time are approximate.',
          'Аэроэкспресс связывает аэропорт Внуково с Киевским вокзалом Москвы. Билет от 450 ₽, действует 90 дней с выбранной даты; купить можно на aeroexpress.ru, в приложении или в кассе. Цена, расписание и время в пути примерные.',
          'Aeroexpress treni Vnukovo havalimanını Moskova’nın Kiyevski Garı’na bağlar. Bilet 450 RUB’dan başlar ve seçilen tarihten itibaren 90 gün geçerlidir; aeroexpress.ru’dan, uygulamadan veya gişeden alın. Fiyat, sefer saatleri ve süre yaklaşıktır.',
        ),
        [45000, 70000, 'RUB'],
        40,
        'https://aeroexpress.ru/',
        'https://aeroexpress.ru/',
        'estimate',
      ),
    ],
  },
  // ----- Second pass (27 Dec 2026): other official sources where the airport site was blocked -----
  // ----- Beijing Daxing -----
  {
    code: 'PKX',
    officialUrl: 'https://www.bdia.com.cn/',
    sourceUrl: PKX_GUIDE,
    terminals: L(
      'Pekin Daxing hava limanının bir sərnişin terminalı var (Pekin şəhər hökumətinin rəsmi saytına görə). Terminal çox böyükdür: girişinizi və qeydiyyat zonasını biletinizdə və aviaşirkətdə yoxlayın.',
      'Beijing Daxing has one passenger terminal (according to the Beijing municipal government’s official site). It is very large: check your entrance and check-in area on your ticket and with the airline.',
      'В аэропорту Пекин Дасин один пассажирский терминал (по данным официального сайта правительства Пекина). Он очень большой: проверяйте вход и зону регистрации в билете и у авиакомпании.',
      'Pekin Daxing’in tek bir yolcu terminali vardır (Pekin belediyesinin resmî sitesine göre). Terminal çok büyüktür: girişinizi ve check-in alanını biletinizden ve havayolundan kontrol edin.',
    ),
    cityNote: L(
      'Pekinin ikinci beynəlxalq hava limanı Paytaxt hava limanıdır (PEK). Biletinizdə hansı hava limanının yazıldığını yoxlayın.',
      'Beijing’s other international airport is Capital Airport (PEK). Check which airport is on your ticket.',
      'Второй международный аэропорт Пекина — Шоуду (PEK). Проверяйте, какой аэропорт указан в билете.',
      'Pekin’in diğer uluslararası havalimanı Capital Havalimanı’dır (PEK). Biletinizde hangi havalimanı yazdığını kontrol edin.',
    ),
    adminNote: note(
      'Agent draft 27 Dec 2026 (english.beijing.gov.cn; bdia.com.cn script-only, bjsubway.com refused). Official: Daxing Airport Express Caoqiao–airport 35 CNY, 19 min; tickets with ID at self-service machines. Estimate (not from official page): taxi to the centre 100–150 CNY, ~50–60 min. City note from general knowledge.',
    ),
    transport: [
      row(
        'rail',
        L(
          'Daxing Airport Express → Caoqiao',
          'Daxing Airport Express → Caoqiao',
          'Daxing Airport Express → Цаоцяо',
          'Daxing Airport Express → Caoqiao',
        ),
        L(
          'Ekspress metro xətti hava limanını Caoqiao stansiyası ilə 19 dəqiqəyə birləşdirir; orada 10-cu və 19-cu metro xətlərinə keçmək olar. Bir gediş adətən 35 yuandır. Bileti şəxsiyyət sənədi ilə avtomatlardan almaq olar; bəzi aviaşirkətlər endirimli bilet təklif edir. Qiymət və vaxt təxminidir.',
          'The express metro line links the airport with Caoqiao station in 19 minutes, where you can change to the city metro. A one-way ticket normally costs 35 yuan. Buy it with your ID at the self-service machines; some airlines offer discounted tickets. Price and time are approximate.',
          'Экспресс-линия метро связывает аэропорт со станцией Цаоцяо за 19 минут, там пересадка на городское метро. Билет в одну сторону обычно стоит 35 юаней. Его покупают по документу в автоматах; некоторые авиакомпании дают скидки. Цена и время примерные.',
          'Ekspres metro hattı havalimanını 19 dakikada Caoqiao istasyonuna bağlar; burada şehir metrosuna aktarma yapılır. Tek yön bilet normalde 35 yuandır. Bilet kimlikle otomatlardan alınır; bazı havayolları indirim sunar. Fiyat ve süre yaklaşıktır.',
        ),
        [3500, 3500, 'CNY'],
        19,
        null,
        PKX_GUIDE_FARE,
        'official',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Hava limanında taksi və onlayn maşın sifarişi xidmətləri var. Şəhər mərkəzinə qiymət və vaxt təxminidir.',
          'Taxis and online car-hailing are available at the airport. The price and time to the city centre are approximate.',
          'В аэропорту есть такси и онлайн-заказ машин. Цена и время до центра примерные.',
          'Havalimanında taksi ve çevrim içi araç çağırma hizmetleri vardır. Şehir merkezine fiyat ve süre yaklaşıktır.',
        ),
        [10000, 15000, 'CNY'],
        55,
        null,
        PKX_GUIDE,
        'estimate',
      ),
    ],
  },
  // ----- İzmir -----
  {
    code: 'ADB',
    officialUrl: 'https://www.adnanmenderesairport.com/',
    sourceUrl: ADB_IBB,
    terminals: null,
    cityNote: null,
    adminNote: note(
      'Agent draft 27 Dec 2026 (izmir.bel.tr public transport page; airport site redirects off the allowlist, izban.com.tr / eshot.gov.tr refused). Official: bus 202 from Gazi Osmanpaşa Bulvarı, 206 via Şirinyer; İZBAN airport stop; bus fare by airport tariff (2 kontör). Estimate (not from official page): bus 40–80 TRY ~50 min; İZBAN 20–40 TRY ~30 min; taxi 600–900 TRY ~25 min. Havaş not drafted.',
    ),
    transport: [
      row(
        'bus',
        L(
          'ESHOT avtobusu 202 / 206',
          'ESHOT bus 202 / 206',
          'Автобус ESHOT 202 / 206',
          'ESHOT otobüsü 202 / 206',
        ),
        L(
          '202 nömrəli hava limanı avtobusu Cumhuriyet meydanı yaxınlığındakı Gazi Osmanpaşa bulvarı dayanacağından Konak və sahil yolu ilə gedir; 206 nömrəli avtobus Şirinyer aktarma mərkəzindən gəlir. Ödəniş elektron kartla hava limanı tarifi ilə. Qiymət və vaxt təxminidir.',
          'Airport bus 202 starts at the Gazi Osmanpaşa Bulvarı stop near Cumhuriyet Square and runs via Konak and the coast road; bus 206 comes from the Şirinyer transfer centre. Pay with the electronic card at the airport fare. Price and time are approximate.',
          'Автобус 202 в аэропорт отправляется от остановки Gazi Osmanpaşa Bulvarı у площади Cumhuriyet и идёт через Конак и набережную; автобус 206 — от пересадочного узла Şirinyer. Оплата электронной картой по тарифу аэропорта. Цена и время примерные.',
          '202 numaralı havalimanı otobüsü Cumhuriyet Meydanı yakınındaki Gazi Osmanpaşa Bulvarı durağından kalkar, Konak ve sahil yolu üzerinden gider; 206 numaralı otobüs Şirinyer Aktarma Merkezi’nden gelir. Ödeme elektronik kartla havalimanı tarifesinden. Fiyat ve süre yaklaşıktır.',
        ),
        [4000, 8000, 'TRY'],
        50,
        null,
        ADB_IBB,
        'estimate',
      ),
      row(
        'rail',
        L(
          'İZBAN şəhərətrafı qatarı',
          'İZBAN suburban train',
          'Пригородный поезд İZBAN',
          'İZBAN banliyö treni',
        ),
        L(
          'İZBAN qatarının hava limanında dayanacağı var. Metrodan Hilal, Halkapınar və ya Alsancak stansiyasında İZBAN-a keçib cənub istiqamətini seçin. Qiymət gedilən dayanacağa görədir; kartda kifayət qədər balans olmalıdır. Qiymət və vaxt təxminidir.',
          'The İZBAN suburban train has an airport stop. From the metro, change to İZBAN at Hilal, Halkapınar or Alsancak and take the southbound train. The fare depends on the stop; your card needs enough balance. Price and time are approximate.',
          'У пригородного поезда İZBAN есть остановка в аэропорту. С метро пересаживайтесь на İZBAN на станциях Hilal, Halkapınar или Alsancak, направление — на юг. Цена зависит от остановки; на карте должно быть достаточно средств. Цена и время примерные.',
          'İZBAN banliyö treninin havalimanında durağı vardır. Metrodan Hilal, Halkapınar veya Alsancak’ta İZBAN’a aktarma yapıp güney yönünü seçin. Ücret gidilen durağa göredir; kartta yeterli bakiye olmalıdır. Fiyat ve süre yaklaşıktır.',
        ),
        [2000, 4000, 'TRY'],
        30,
        null,
        ADB_IBB,
        'estimate',
      ),
      row(
        'taxi',
        TAXI,
        L(
          'Hava limanından şəhərin hər yerinə taksi ilə getmək olar. Konak və Alsancak istiqamətinə qiymət və vaxt təxminidir.',
          'Taxis go from the airport to every part of the city. The price and time to Konak and Alsancak are approximate.',
          'Из аэропорта такси довезёт в любую часть города. Цена и время до Конака и Алсанджака примерные.',
          'Havalimanından şehrin her yerine taksiyle gidilebilir. Konak ve Alsancak yönüne fiyat ve süre yaklaşıktır.',
        ),
        [60000, 90000, 'TRY'],
        25,
        null,
        ADB_IBB,
        'estimate',
      ),
    ],
  },
  // ----- Tashkent -----
  {
    code: 'TAS',
    officialUrl: 'https://uzairports.com/',
    sourceUrl: TAS_TIPS,
    terminals: null,
    cityNote: null,
    adminNote: note(
      'Agent draft 27 Dec 2026 (uzbekistan.travel, national tourism portal: taxi apps Yandex Taxi / MyTaxi; uzairports.com script-only). No airport bus or metro details on a readable official page. Estimate (not from official page): taxi to the centre 40 000–70 000 UZS, ~20 min. Terminals not drafted.',
    ),
    transport: [
      row(
        'taxi',
        TAXI,
        L(
          'Daşkənddə taksini Yandex Taxi və MyTaxi tətbiqləri ilə sifariş etmək olar; rəsmi taksilərdə “TAXI” nişanı var. Küçədə tutulan taksidə qiyməti əvvəlcədən razılaşdırın. Şəhər mərkəzinə qiymət və vaxt təxminidir.',
          'In Tashkent you can order a taxi in the Yandex Taxi and MyTaxi apps; official taxis carry a “TAXI” sign. In a street taxi agree the price first. The price and time to the city centre are approximate.',
          'В Ташкенте такси можно заказать в приложениях Yandex Taxi и MyTaxi; у официальных такси есть знак «TAXI». С уличным такси договоритесь о цене заранее. Цена и время до центра примерные.',
          'Taşkent’te taksi Yandex Taxi ve MyTaxi uygulamalarından çağrılabilir; resmî taksilerde “TAXI” işareti vardır. Sokakta binilen takside fiyatı önceden konuşun. Şehir merkezine fiyat ve süre yaklaşıktır.',
        ),
        [4000000, 7000000, 'UZS'],
        20,
        null,
        TAS_TIPS,
        'estimate',
      ),
    ],
  },
  // ----- Tel Aviv -----
  {
    code: 'TLV',
    officialUrl: 'https://www.iaa.gov.il/en/',
    sourceUrl: TLV_GUIDE,
    terminals: null,
    cityNote: null,
    adminNote: note(
      'Agent draft 27 Dec 2026 (gov.il transportation guide PDF: taxis metered, up to +25% 21:01–05:29, Sabbath and holidays, airport surcharge; iaa.gov.il and rail.co.il bot checks, not bypassed). Estimate (not from official page): taxi to central Tel Aviv 150–220 ILS, ~25 min. Train and terminals not drafted.',
    ),
    transport: [
      row(
        'taxi',
        TAXI,
        L(
          'İsraildə taksilər sayğacla işləməlidir. Gecə 21:01–05:29 arası, şənbə və bayram günlərində sürücü qiymətə 25%-ə qədər əlavə edə bilər; hava limanından gedişlərə əlavə haqq var. Tel-Əviv mərkəzinə qiymət və vaxt təxminidir.',
          'Taxis in Israel must use the meter. A surcharge of up to 25% applies at night (21:01–05:29), on the Sabbath and on holidays; trips from the airport carry a surcharge. The price and time to central Tel Aviv are approximate.',
          'Такси в Израиле должны работать по счётчику. Ночью (21:01–05:29), в шаббат и праздники водитель может добавить до 25%; за поездку из аэропорта берут доплату. Цена и время до центра Тель-Авива примерные.',
          'İsrail’de taksiler taksimetre kullanmak zorundadır. Gece 21:01–05:29 arası, Şabat ve bayramlarda şoför ücrete %25’e kadar ek yapabilir; havalimanından yolculuklara ek ücret uygulanır. Tel Aviv merkezine fiyat ve süre yaklaşıktır.',
        ),
        [15000, 22000, 'ILS'],
        25,
        null,
        TLV_GUIDE,
        'estimate',
      ),
    ],
  },
];

/** AZAL candidates with no readable official source (also after the second pass): only the admin note is written. */
export const azalSourceGaps: AirportSourceGap[] = [
  ...(
    [
      [
        'NAJ',
        'No official Nakhchivan airport website found on an allowed host; AZAL pages (azal.az) show a Cloudflare challenge (not bypassed). Add terminals and ground transport from an official source by hand. Second pass: web search found no ground-transport page on nk.gov.az or azertag.az.',
      ],
      [
        'GNJ',
        'Regional airport; airport.az has no Ganja page and azal.az shows a Cloudflare challenge (not bypassed). No official source for terminals or ground transport. Second pass: web search of ganja-ih.gov.az, mincom.gov.az and ayna.gov.az found no airport bus or taxi page.',
      ],
      [
        'GBB',
        'Regional airport; airport.az has no Gabala page and azal.az shows a Cloudflare challenge (not bypassed). No official source for terminals or ground transport. Second pass: qebele-ih.gov.az airport page has history only (opened 17 Nov 2011, international status), no terminals or transport.',
      ],
      [
        'LLK',
        'Regional airport; airport.az has no Lankaran page and azal.az shows a Cloudflare challenge (not bypassed). No official source for terminals or ground transport. Second pass: web search of lenkeran-ih.gov.az and mincom.gov.az found nothing on airport transport.',
      ],
      [
        'ZTU',
        'Regional airport; airport.az has no Zagatala page and azal.az shows a Cloudflare challenge (not bypassed). No official source for terminals or ground transport. Second pass: web search of zaqatala-ih.gov.az and mincom.gov.az found nothing on airport transport.',
      ],
      [
        'FZL',
        'Regional airport; airport.az has no Fuzuli page and azal.az shows a Cloudflare challenge (not bypassed). No official source for terminals or ground transport. Second pass: mincom.gov.az bus news (Baku–Fuzuli intercity route, online tickets) has no airport transfer details.',
      ],
      [
        'ZZE',
        'Regional airport; airport.az has no Zangilan page and azal.az shows a Cloudflare challenge (not bypassed). No official source for terminals or ground transport. Second pass: web search (president.az, mincom.gov.az) found only opening and construction news, no transport.',
      ],
      [
        'BJV',
        'Official TAV Milas-Bodrum airport site not found on an allowed host; www.bodrum-airport.com is NOT official (a travel agency site, not used). havas.net confirms airport buses but routes/fares load by script.',
      ],
      [
        'JED',
        'kaia.sa answers 403; hhr.sa refused the connection; sar.com.sa answers 401. No official page read: add terminals (AZAL terminal), Haramain train and SAPTCO bus by hand. Second pass: visitsaudi.com Haramain pages load by script (no text).',
      ],
      [
        'LED',
        'pulkovoairport.ru accepted the connection but sent nothing (timeout, twice). Nothing drafted: add terminals, bus 39 / K39 and taxi by hand.',
      ],
      [
        'ALA',
        'alaport.com (TAV) loads its content by script from cms.tav.aero; the page body was empty. Nothing drafted: add terminals, buses and taxi by hand.',
      ],
      [
        'FRU',
        'airport.kg loads by script (empty body); bishkek.gov.kg redirects to www.bishkek.gov.kg (not allowed). Nothing drafted: add bus 153 and taxi by hand. Second pass: www.bishkek.gov.kg has no readable airport page.',
      ],
      [
        'CDG',
        'parisaeroport.fr shows an Incapsula bot check and ratp.fr answers 403 (not bypassed). Nothing drafted: add terminals (AZAL terminal), RER B, Roissybus and the taxi fixed fare by hand. Second pass: iledefrance-mobilites.fr and parisjetaime.com show Cloudflare blocks; not bypassed.',
      ],
      [
        'BEG',
        'beg.aero answers 403 (Cloudflare); gsp.rs has no airport line page. Nothing drafted: add bus A1 / 72 and taxi by hand. Second pass: tob.rs (Belgrade tourist board) connection closed on every try.',
      ],
      [
        'URC',
        'No official Urumqi Tianshan airport website found on an allowed host. Nothing drafted: add terminals, metro line 1 and taxi by hand.',
      ],
    ] as const
  ).map(([code, why]) => ({
    code,
    adminNote: note(`Agent pass 27 Dec 2026: no readable official source. ${why}`),
  })),
];
