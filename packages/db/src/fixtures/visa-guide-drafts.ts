import { SCHENGEN_STATES } from './insurance-requirements';

/**
 * Visa application guide — DRAFT content written from official pages (25 Dec 2026).
 *
 * Every text here was drafted by an agent from the official page in `sourceUrl` and must be
 * re-checked by an admin against that page, in all four languages, before it is published.
 * The seed writes these as unpublished drafts only (never `published`), and only over records
 * that are still the untouched seed skeleton, so admin edits are never overwritten.
 *
 * Where the official source was silent or could not be read, the text is the marker
 * `DRAFT — needs admin input` (canPublish refuses it). Sample values belong to the fictional
 * person "Nümunə Nümunəyev" and pass `validateSampleValue`.
 *
 * Sources read (25 Dec 2026, one request per page, robots.txt respected):
 * - www.gov.uk (Content API): /standard-visitor, /apply-to-come-to-the-uk,
 *   /guidance/visa-processing-times-applications-outside-the-uk,
 *   /government/publications/visitor-visa-guide-to-supporting-documents/…
 * - home-affairs.ec.europa.eu: /policies/schengen/schengen-visas/applying-schengen-visa_en
 * - eur-lex.europa.eu: Regulation (EC) No 810/2009 (Visa Code), consolidated 2 Feb 2020
 * - travel.state.gov: refused (HTTP 403, also after one retry) → US content needs admin input.
 *
 * National ministry pages (26 Dec 2026, owner-allowed hosts in NATIONAL_SOURCE_HOSTS): drafted
 * from vm.ee (EE), um.fi (FI), www.gov.si (SI); partial from dofi.ibz.be (BE),
 * vistoperitalia.esteri.it (IT) and the www.exteriores.gob.es London consulate page (ES). The
 * other states could not be read or gave no facts (reason in each record); France-Visas is
 * never read.
 */

export const GUIDE_DRAFT_VERIFIED_AT = new Date('2026-12-25T00:00:00Z');
export const GUIDE_DRAFT_VERIFIER = 'draft:agent';

type L = { az: string; en: string; ru: string; tr: string };
const L = (az: string, en: string, ru: string, tr: string): L => ({ az, en, ru, tr });

/** Contains DRAFT, so `canPublish` refuses a record until an admin replaces it. */
const NEEDS = 'DRAFT — needs admin input';
/** Placeholder in all four languages for content the official source did not give. */
export const needsInput = (why: string): L => ({
  az: `${NEEDS}: ${why}`,
  en: `${NEEDS}: ${why}`,
  ru: `${NEEDS}: ${why}`,
  tr: `${NEEDS}: ${why}`,
});

// ---------- Official sources ----------

// GOV.UK guides are watched through the Content API, which answers for the guide's base path
// only (a part path redirects), so items point at the guide that contains the part.
const UK_GUIDE = 'https://www.gov.uk/standard-visitor';
const UK_APPLY_PART = 'https://www.gov.uk/standard-visitor/apply-standard-visitor-visa';
const UK_HOW_TO = 'https://www.gov.uk/apply-to-come-to-the-uk';
const UK_DOCS =
  'https://www.gov.uk/government/publications/visitor-visa-guide-to-supporting-documents/guide-to-supporting-documents-visiting-the-uk';
const UK_TIMES = 'https://www.gov.uk/guidance/visa-processing-times-applications-outside-the-uk';

const EU_APPLY =
  'https://home-affairs.ec.europa.eu/policies/schengen/schengen-visas/applying-schengen-visa_en';
const VISA_CODE =
  'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02009R0810-20200202';
const EU_FORM_PDF =
  'https://home-affairs.ec.europa.eu/document/download/5fe79baa-2d46-4b65-84ec-ea2e9b5ab1d6_en?filename=Visa%20Application%20Form.pdf';

const US_VISITOR = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html';

// ---------- Shapes (match the admin editor / GuideInput) ----------

export interface DraftStep {
  title: L;
  text: L;
  officialUrl: string | null;
  /** Null for an item that only the owner's text states. */
  sourceUrl: string | null;
  /** "owner:2026-12-26" when the wording is the owner's. */
  verifiedBy?: string | null;
}
export interface DraftMistake {
  wrong: L;
  right: L;
  sourceUrl: string;
}
export interface DraftFee {
  category: L;
  amountCents: number | null;
  currency: string | null;
  processingText: L;
  sourceUrl: string;
  /** Admin-only note (shown in the editor, never to users). */
  adminNote?: string | null;
}
export interface DraftDocument {
  label: L;
  description: L | null;
  required: boolean;
  /** Null for practical advice that no official page states. */
  sourceUrl: string | null;
  /** official = required by an official source; practical = advice from experience. */
  kind?: 'official' | 'practical';
  verifiedBy?: string | null;
}
export interface DraftGuide {
  target: { groupCode: string } | { destinationCode: string };
  formCode: 'schengen_c' | 'us_ds160' | 'uk_visitor' | null;
  intro: L;
  officialApplyUrl: string | null;
  feesSourceUrl: string | null;
  sourceUrl: string;
  steps: DraftStep[];
  mistakes: DraftMistake[];
  fees: DraftFee[];
  documents: DraftDocument[];
}
export interface DraftField {
  section: L;
  fieldRef: string;
  officialLabel: string;
  meaning: L;
  whatToWrite: L;
  sampleValue: string | null;
  tip: L | null;
  sourceUrl: string | null;
  verifiedBy?: string | null;
}
export interface DraftForm {
  code: 'schengen_c' | 'us_ds160' | 'uk_visitor';
  intro: L;
  officialFormUrl: string | null;
  sourceUrl: string;
  fields: DraftField[];
}

// =====================================================================================
// Owner content (26 Dec 2026)
// =====================================================================================
//
// The owner supplied plain-language Azerbaijani text for the Schengen documents and form and
// for the UK online application, A to Z. It is merged with the official sources above:
// - an item an official page states keeps that page as `sourceUrl`; where the owner's wording
//   was used for it, `verifiedBy` is OWNER_VERIFIER (shown to admins only);
// - an item only the owner states is `kind: 'practical'` (documents) or has `sourceUrl: null`
//   (steps and fields), and is presented as advice, never as an official rule;
// - where the owner's text differs from GOV.UK or the Visa Code, the official value is used and
//   the difference is in an admin-only fee note;
// - legal and history questions never tell people what to answer: "answer truthfully; if it
//   does not apply to you, choose NO".

export const OWNER_VERIFIER = 'owner:2026-12-26';

// Immigration Rules, Part Suitability: deception (false information, false documents or not
// disclosing relevant facts) is a mandatory refusal ground and can lead to a re-entry ban.
const UK_SUITABILITY =
  'https://www.gov.uk/guidance/immigration-rules/immigration-rules-part-suitability';
const UK_VAC = 'https://www.gov.uk/find-a-visa-application-centre';

const own = <T extends object>(item: T): T & { verifiedBy: string } => ({
  ...item,
  verifiedBy: OWNER_VERIFIER,
});

// ---------- Schengen documents: official requirements, then practical tips ----------

const SCHENGEN_DOCUMENTS: DraftDocument[] = [
  own({
    kind: 'official' as const,
    label: L(
      'Ərizə forması — doldurulmuş və imzalanmış',
      'Application form — completed and signed',
      'Анкета — заполненная и подписанная',
      'Başvuru formu — doldurulmuş ve imzalanmış',
    ),
    description: L(
      'Vahid Şengen ərizə forması. Hər ərizəçi formanı özü imzalayır; azyaşlı üçün valideyn və ya qanuni qəyyum imzalayır. Necə dolduracağınızı aşağıdakı "Formu necə doldurmalı" bölməsində tapa bilərsiniz.',
      'The harmonised Schengen application form. Each applicant signs their own form; for a minor, a parent or legal guardian signs. See "How to fill in the form" below.',
      'Единая шенгенская анкета. Каждый заявитель подписывает свою анкету; за несовершеннолетнего подписывает родитель или законный опекун. Как заполнять — в разделе «Как заполнить анкету» ниже.',
      'Ortak Schengen başvuru formu. Her başvuru sahibi kendi formunu imzalar; reşit olmayan için ebeveyn veya yasal vasi imzalar. Nasıl doldurulacağı aşağıdaki "Form nasıl doldurulur" bölümündedir.',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L('Xarici pasport', 'Passport', 'Загранпаспорт', 'Pasaport'),
    description: L(
      'Şengendən çıxış tarixindən ən azı 3 ay sonra da etibarlı olmalı, ən azı 2 boş səhifəsi olmalı və son 10 ildə verilmiş olmalıdır. Çoxgirişli viza üçün son səfərdən çıxışdan ən azı 3 ay sonra da etibarlı olmalıdır.',
      'Valid at least 3 months after you leave the Schengen area, with at least 2 blank pages, issued within the previous 10 years. For a multiple-entry visa, valid at least 3 months after you leave the last country visited.',
      'Действует не менее 3 месяцев после выезда из Шенгена, есть минимум 2 чистые страницы, выдан в последние 10 лет. Для многократной визы — не менее 3 месяцев после выезда из последней страны поездки.',
      'Schengen’den çıkıştan en az 3 ay sonrasına kadar geçerli, en az 2 boş sayfalı ve son 10 yılda verilmiş olmalıdır. Çok girişli vize için son ziyaret edilen ülkeden çıkıştan en az 3 ay sonrasına kadar geçerli olmalıdır.',
    ),
    required: true,
    sourceUrl: EU_APPLY,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Biometrik fotoşəkil (ICAO standartı)',
      'Biometric photo (ICAO standard)',
      'Биометрическое фото (стандарт ICAO)',
      'Biyometrik fotoğraf (ICAO standardı)',
    ),
    description: L(
      'Rəsmi tələb: ICAO standartlarına uyğun fotoşəkil. Barmaq izləri müraciəti təqdim edərkən götürülür (bəzi kateqoriyalar, məsələn 12 yaşdan kiçik uşaqlar, azaddır).',
      'Official requirement: a photo that meets ICAO standards. Fingerprints are taken when you submit the application (some groups, for example children under 12, are exempt).',
      'Официальное требование: фото по стандартам ICAO. Отпечатки пальцев снимают при подаче заявления (некоторые категории, например дети до 12 лет, освобождены).',
      'Resmî koşul: ICAO standartlarına uygun fotoğraf. Parmak izleri başvuru sırasında alınır (bazı gruplar, örneğin 12 yaş altı çocuklar, muaftır).',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Səyahət tibbi sığortası (ən azı 30 000 €)',
      'Travel medical insurance (at least €30,000)',
      'Медицинская страховка для поездки (не менее 30 000 €)',
      'Seyahat sağlık sigortası (en az 30.000 €)',
    ),
    description: L(
      'Təcili tibbi yardım, xəstəxana müalicəsi və tibbi səbəbdən (o cümlədən ölüm halında) vətənə qaytarılmanı əhatə etməli; bütün Şengen ölkələrində və bütün səfər müddətində etibarlı olmalıdır.',
      'Must cover urgent medical care, emergency hospital treatment and repatriation for medical reasons (including death); valid in all Schengen states for the whole stay.',
      'Должна покрывать неотложную помощь, экстренную госпитализацию и репатриацию по медицинским причинам (включая смерть); действует во всех странах Шенгена на весь срок поездки.',
      'Acil tıbbi bakım, acil hastane tedavisi ve tıbbi nedenle (ölüm dahil) ülkeye geri dönüşü kapsamalı; tüm Schengen ülkelerinde ve tüm kalış süresince geçerli olmalıdır.',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Səfərin məqsədi və marşrut',
      'Purpose of the journey and itinerary',
      'Цель поездки и маршрут',
      'Seyahat amacı ve güzergâh',
    ),
    description: L(
      'Turizm üçün: təşkil olunmuş tur bronu və ya səfər planını (marşrutu) göstərən başqa sənəd.',
      'For tourism: confirmation of an organised trip booking or another document showing your travel plans (itinerary).',
      'Для туризма: подтверждение брони тура или другой документ о планах поездки (маршрут).',
      'Turizm için: organize tur rezervasyonu veya seyahat planını (güzergâhı) gösteren başka bir belge.',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Yaşayış yeri: hotel rezervasiyası və ya dəvət',
      'Accommodation: hotel reservation or invitation',
      'Проживание: бронь отеля или приглашение',
      'Konaklama: otel rezervasyonu veya davet',
    ),
    description: L(
      'Qalacağınız oteldən və ya digər yerdən sənəd (rezervasiya), ya da sizi qəbul edən şəxsin dəvəti. Alternativ olaraq yaşayışı ödəmək üçün kifayət qədər vəsaitin sübutu.',
      'A document from the hotel or other place where you will stay (reservation), or an invitation from your host. Alternatively, proof of enough means to pay for accommodation.',
      'Документ от отеля или другого места проживания (бронь) или приглашение принимающей стороны. Либо подтверждение средств на проживание.',
      'Kalacağınız otel veya başka yerden belge (rezervasyon) ya da ev sahibinizin daveti. Alternatif olarak konaklamayı karşılayacak yeterli paranın kanıtı.',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Aviabilet bronu (gediş-dönüş)',
      'Flight reservation (return ticket)',
      'Бронь авиабилета (туда и обратно)',
      'Uçak bileti rezervasyonu (gidiş-dönüş)',
    ),
    description: L(
      'Geri qayıtmaq niyyətinizi göstərən sənəd kimi gediş-dönüş və ya dairəvi bilet bronu.',
      'A reservation of a return or round-trip ticket, as evidence that you intend to return.',
      'Бронь билета туда и обратно или кругового маршрута — как подтверждение намерения вернуться.',
      'Geri dönme niyetinizin kanıtı olarak gidiş-dönüş veya tur bileti rezervasyonu.',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'İş yerindən arayış və ya e-gov çıxarışı (əmək haqqı ilə)',
      'Employer letter or e-gov extract (with salary)',
      'Справка с работы или выписка e-gov (с зарплатой)',
      'İşyerinden yazı veya e-gov dökümü (maaşla)',
    ),
    description: L(
      'Rəsmi tələb: iş və ya peşə statusunuzun sübutu (geri qayıtmaq niyyətinin göstəricisi). Təcrübədə işçilər iş yerindən arayış və ya e-gov portalından əmək haqqı göstərilən çıxarış təqdim edir.',
      'Official requirement: proof of employment or professional status (evidence that you intend to return). In practice employees give a letter from the employer or an e-gov portal extract showing the salary.',
      'Официальное требование: подтверждение работы или профессионального статуса (признак намерения вернуться). На практике работники подают справку с работы или выписку с портала e-gov с указанием зарплаты.',
      'Resmî koşul: iş veya mesleki durum kanıtı (geri dönme niyetinin göstergesi). Uygulamada çalışanlar işyerinden yazı veya e-gov portalından maaşı gösteren döküm sunar.',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Bank çıxarışı — maliyyə vəsaiti',
      'Bank statements — means of subsistence',
      'Банковская выписка — средства на поездку',
      'Banka dökümü — geçim parası',
    ),
    description: L(
      'Rəsmi tələb: həm qalma müddəti, həm də geri qayıtmaq üçün kifayət qədər vəsaitin sübutu, məsələn bank çıxarışları. Təcrübədə maaş kartından son 6 ayın çıxarışı, digər kartlardan arayış və çıxarış verilir — hər ikisi bankın imzası və möhürü ilə.',
      'Official requirement: proof of enough means for the whole stay and the return journey, for example bank statements. In practice people give a 6-month statement of the salary card plus a certificate and statement for other cards, both signed and stamped by the bank.',
      'Официальное требование: подтверждение достаточных средств на весь срок и на обратную дорогу, например банковские выписки. На практике подают выписку по зарплатной карте за последние 6 месяцев и справку и выписку по другим картам — обе с подписью и печатью банка.',
      'Resmî koşul: tüm kalış ve dönüş için yeterli paranın kanıtı, örneğin banka dökümleri. Uygulamada maaş kartının son 6 aylık dökümü ile diğer kartların yazı ve dökümü verilir; ikisi de banka imzalı ve mühürlü olur.',
    ),
    required: true,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Nikah və uşaqların doğum şəhadətnamələri',
      'Marriage and children’s birth certificates',
      'Свидетельства о браке и о рождении детей',
      'Evlilik ve çocukların doğum belgeleri',
    ),
    description: L(
      'Ailə bağları geri qayıtmaq niyyətinin sübutlarından biridir. Şəhadətnamələri tərcüməsi ilə birlikdə təqdim edin.',
      'Family ties are one way to show that you intend to return. Give the certificates together with their translations.',
      'Семейные связи — одно из подтверждений намерения вернуться. Подавайте свидетельства вместе с переводом.',
      'Aile bağları geri dönme niyetinin kanıtlarından biridir. Belgeleri çevirileriyle birlikte verin.',
    ),
    required: false,
    sourceUrl: VISA_CODE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Daşınmaz əmlak və ya digər aktivlər (varsa)',
      'Real estate or other assets (if any)',
      'Недвижимость или другие активы (если есть)',
      'Taşınmaz mülk veya diğer varlıklar (varsa)',
    ),
    description: L(
      'Daşınmaz əmlakın çıxarışı və ya müntəzəm gəlir gətirən digər aktivlərin sübutu.',
      'An extract for real estate you own, or proof of other assets that bring a regular income.',
      'Выписка о недвижимости или подтверждение других активов с регулярным доходом.',
      'Taşınmaz mülk dökümü veya düzenli gelir getiren diğer varlıkların kanıtı.',
    ),
    required: false,
    sourceUrl: VISA_CODE,
  }),
  {
    kind: 'official',
    label: L(
      'Azyaşlı valideynsiz səyahət edirsə: valideyn razılığı',
      'If a minor travels without parents: parental consent',
      'Если несовершеннолетний едет без родителей: согласие родителей',
      'Reşit olmayan ebeveynsiz seyahat ediyorsa: ebeveyn izni',
    ),
    description: null,
    required: false,
    sourceUrl: VISA_CODE,
  },
  // ---- Practical tips (owner's experience; not official requirements) ----
  own({
    kind: 'practical' as const,
    label: L(
      '2 ədəd Şengen üçün biometrik foto',
      '2 biometric photos for Schengen',
      '2 биометрических фото для Шенгена',
      'Schengen için 2 adet biyometrik fotoğraf',
    ),
    description: L(
      'Rəsmi tələb bir fotodur; ehtiyat üçün 2 ədəd hazırlamaq rahatdır.',
      'The official requirement is one photo; having 2 ready is convenient.',
      'Официально нужно одно фото; удобно иметь 2 про запас.',
      'Resmî koşul bir fotoğraftır; yedek olarak 2 adet hazırlamak pratiktir.',
    ),
    required: false,
    sourceUrl: null,
  }),
  own({
    kind: 'practical' as const,
    label: L(
      'Pasport və şəxsiyyət vəsiqəsinin surətləri',
      'Copies of the passport and ID card',
      'Копии паспорта и удостоверения личности',
      'Pasaport ve kimlik kartı kopyaları',
    ),
    description: L(
      'Pasportun əsas səhifəsinin, viza və möhürlər olan səhifələrin və şəxsiyyət vəsiqəsinin surətləri.',
      'Copies of the passport’s main page, the pages with visas and stamps, and the ID card.',
      'Копии главной страницы паспорта, страниц с визами и штампами и удостоверения личности.',
      'Pasaportun ana sayfasının, vize ve damga olan sayfaların ve kimlik kartının kopyaları.',
    ),
    required: false,
    sourceUrl: null,
  }),
  own({
    kind: 'practical' as const,
    label: L(
      'Şirkət sahibləri üçün: VÖEN, vergi bəyannaməsi, hesab çıxarışı',
      'For company owners: tax ID (VÖEN), tax returns, account statement',
      'Для владельцев компаний: ИНН (VÖEN), налоговые декларации, выписка по счёту',
      'Şirket sahipleri için: vergi numarası (VÖEN), vergi beyannameleri, hesap dökümü',
    ),
    description: L(
      'VÖEN, son rübün vergi bəyannamələri və VÖEN-ə bağlı hesabdan son 6 ayın çıxarışı.',
      'The VÖEN (tax identification number), the tax returns for the last quarter and a 6-month statement of the account linked to the VÖEN.',
      'VÖEN (идентификационный номер налогоплательщика), налоговые декларации за последний квартал и выписка за 6 месяцев по счёту, привязанному к VÖEN.',
      'VÖEN (vergi kimlik numarası), son çeyreğin vergi beyannameleri ve VÖEN’e bağlı hesabın son 6 aylık dökümü.',
    ),
    required: false,
    sourceUrl: null,
  }),
  own({
    kind: 'practical' as const,
    label: L(
      'Hesabdakı qalıq: təxminən 5 000–6 000 AZN',
      'Account balance: about 5,000–6,000 AZN',
      'Остаток на счёте: около 5 000–6 000 AZN',
      'Hesap bakiyesi: yaklaşık 5.000–6.000 AZN',
    ),
    description: L(
      'Təcrübədə hesabda təxminən 5 000–6 000 AZN qalıq olması tövsiyə olunur. Məbləği səfər müddətinizə və aylıq gəlirinizə uyğunlaşdırın. Bu rəsmi minimum deyil.',
      'From experience, a balance of about 5,000–6,000 AZN is advisable. Adjust the amount to the length of your trip and your monthly income. This is not an official minimum.',
      'По опыту рекомендуется остаток около 5 000–6 000 AZN. Соотнесите сумму с длительностью поездки и ежемесячным доходом. Это не официальный минимум.',
      'Deneyime göre hesapta yaklaşık 5.000–6.000 AZN bakiye olması önerilir. Tutarı seyahat sürenize ve aylık gelirinize göre ayarlayın. Bu resmî bir alt sınır değildir.',
    ),
    required: false,
    sourceUrl: null,
  }),
  own({
    kind: 'practical' as const,
    label: L(
      'Adınıza avtomobil varsa: texpasportun surəti',
      'If you own a car: copy of its registration certificate',
      'Если у вас есть автомобиль: копия техпаспорта',
      'Adınıza araç varsa: ruhsat kopyası',
    ),
    description: null,
    required: false,
    sourceUrl: null,
  }),
  own({
    kind: 'practical' as const,
    label: L(
      'Azərbaycan dilində sənədlərin tərcüməsi',
      'Translating documents in Azerbaijani',
      'Перевод документов на азербайджанском',
      'Azerbaycanca belgelerin çevirisi',
    ),
    description: L(
      'Azərbaycan dilində olan arayış, çıxarış və şəhadətnamələri ingilis dilinə tərcümə edib notarial təsdiq etdirin. Tərcümə mərkəzinin qırmızı möhürü və lenti varsa, notarial təsdiq lazım olmaya bilər. Konsulluğun tələbini yoxlayın.',
      'Have certificates, statements and other documents in Azerbaijani translated into English and notarised. If the translation centre adds its red stamp and ribbon, notarisation may not be needed. Check what the consulate asks for.',
      'Справки, выписки и свидетельства на азербайджанском переведите на английский и заверьте у нотариуса. Если у бюро переводов есть красная печать и лента, нотариальное заверение может не понадобиться. Уточните требование консульства.',
      'Azerbaycanca yazı, döküm ve belgeleri İngilizceye çevirtip noterden onaylatın. Çeviri merkezinin kırmızı mührü ve kurdelesi varsa noter onayı gerekmeyebilir. Konsolosluğun istediğini kontrol edin.',
    ),
    required: false,
    sourceUrl: null,
  }),
];

// ---------- Schengen form: owner's plain-language explanations (Annex I field order) ----------

/** Owner's "what to write" for the Annex I fields, by position in the form's field list. */
const SCHENGEN_FIELD_TEXT: Record<number, L> = {
  0: L(
    'Soyadınızı pasportdakı kimi yazın.',
    'Write your surname as in your passport.',
    'Напишите фамилию как в паспорте.',
    'Soyadınızı pasaporttaki gibi yazın.',
  ),
  1: L(
    'Əvvəlki soyadınız varsa (məsələn, nikahdan əvvəlki), onu yazın; yoxdursa boş qoyun.',
    'If you had a previous surname (for example, before marriage), write it; otherwise leave it empty.',
    'Если была прежняя фамилия (например, до брака), укажите её; иначе оставьте пустым.',
    'Önceki bir soyadınız varsa (örneğin evlilikten önceki), yazın; yoksa boş bırakın.',
  ),
  2: L(
    'Adınızı pasportdakı kimi yazın.',
    'Write your first name as in your passport.',
    'Напишите имя как в паспорте.',
    'Adınızı pasaporttaki gibi yazın.',
  ),
  3: L(
    'Doğum tarixinizi gün-ay-il ardıcıllığı ilə yazın.',
    'Write your date of birth as day-month-year.',
    'Укажите дату рождения в формате день-месяц-год.',
    'Doğum tarihinizi gün-ay-yıl sırasıyla yazın.',
  ),
  4: L(
    'Doğulduğunuz şəhərin və ya rayonun adını yazın.',
    'Write the name of the town or district where you were born.',
    'Укажите город или район рождения.',
    'Doğduğunuz şehrin veya ilçenin adını yazın.',
  ),
  5: L(
    'Doğulduğunuz ölkənin adını yazın.',
    'Write the country where you were born.',
    'Укажите страну рождения.',
    'Doğduğunuz ülkenin adını yazın.',
  ),
  6: L(
    'Current nationality — hazırda vətəndaşı olduğunuz ölkə. Nationality at birth, if different — doğulanda başqa ölkənin vətəndaşı idinizsə, onu yazın. Other nationalities — başqa vətəndaşlığınız varsa, onu yazın.',
    'Current nationality — the country you are a citizen of now. Nationality at birth, if different — the country you were a citizen of at birth, if it was another one. Other nationalities — any other citizenship you hold.',
    'Current nationality — страна, гражданином которой вы являетесь сейчас. Nationality at birth, if different — гражданство при рождении, если было другим. Other nationalities — другие гражданства, если есть.',
    'Current nationality — şu anki vatandaşlığınız. Nationality at birth, if different — doğumda başka bir ülkenin vatandaşıysanız o ülke. Other nationalities — varsa diğer vatandaşlıklarınız.',
  ),
  7: L(
    'Kişi üçün Male, qadın üçün Female işarələyin.',
    'Tick Male or Female.',
    'Отметьте Male (мужской) или Female (женский).',
    'Erkek için Male, kadın için Female işaretleyin.',
  ),
  8: L(
    'Ailə vəziyyətinizi seçin: subay (Single), evli (Married) və s. "Other" seçsəniz, izah edin.',
    'Choose your civil status: Single, Married and so on. If "Other", explain.',
    'Выберите семейное положение: Single (холост/не замужем), Married (в браке) и т. д. При "Other" поясните.',
    'Medeni durumunuzu seçin: bekâr (Single), evli (Married) vb. "Other" ise açıklayın.',
  ),
  9: L(
    'Yalnız azyaşlı üçün: valideynin və ya qanuni qəyyumun soyadı, adı, ünvanı (ərizəçidən fərqlidirsə), telefon nömrəsi, e-poçtu və vətəndaşlığı.',
    'Only for a minor: the parent’s or legal guardian’s surname, first name, address (if different from the applicant’s), telephone number, e-mail and nationality.',
    'Только для несовершеннолетнего: фамилия, имя, адрес (если отличается от адреса заявителя), телефон, e-mail и гражданство родителя или законного опекуна.',
    'Yalnızca reşit olmayan için: ebeveynin veya yasal vasinin soyadı, adı, adresi (başvuru sahibininkinden farklıysa), telefonu, e-postası ve vatandaşlığı.',
  ),
  10: L(
    'Buraya FİN kodunuzu yazın — şəxsiyyət vəsiqənizdə göstərilən fərdi identifikasiya nömrəsi (FİN).',
    'Write your FIN code here — the personal identification number (FIN) shown on your Azerbaijani ID card.',
    'Укажите здесь FIN-код — персональный идентификационный номер (FIN), указанный в удостоверении личности.',
    'Buraya FİN kodunuzu yazın — kimlik kartınızda yazan kişisel kimlik numarası (FIN).',
  ),
  11: L(
    'Adi xarici pasportunuz varsa, Ordinary passport seçin.',
    'If you have an ordinary passport, choose Ordinary passport.',
    'Если у вас обычный загранпаспорт, выберите Ordinary passport.',
    'Normal (umuma mahsus) pasaportunuz varsa Ordinary passport seçin.',
  ),
  12: L(
    'Pasportunuzun nömrəsini dəqiq yazın.',
    'Write your passport number exactly.',
    'Точно укажите номер паспорта.',
    'Pasaport numaranızı tam olarak yazın.',
  ),
  13: L(
    'Pasportdakı verilmə tarixini yazın. Pasport son 10 ildə verilmiş olmalıdır.',
    'Write the date of issue from your passport. It must have been issued within the previous 10 years.',
    'Укажите дату выдачи из паспорта. Паспорт должен быть выдан в последние 10 лет.',
    'Pasaporttaki veriliş tarihini yazın. Pasaport son 10 yıl içinde verilmiş olmalıdır.',
  ),
  14: L(
    'Pasportun son istifadə tarixini yazın. Şengendən çıxışdan ən azı 3 ay sonra da etibarlı olmalıdır.',
    'Write the passport’s expiry date. It must be at least 3 months after you leave the Schengen area.',
    'Укажите дату окончания срока паспорта. Она должна быть минимум на 3 месяца позже выезда из Шенгена.',
    'Pasaportun son geçerlilik tarihini yazın. Schengen’den çıkıştan en az 3 ay sonra olmalıdır.',
  ),
  15: L(
    'Pasportu verən ölkənin adını yazın.',
    'Write the country that issued your passport.',
    'Укажите страну, выдавшую паспорт.',
    'Pasaportunuzu veren ülkenin adını yazın.',
  ),
  16: L(
    'AB, AİZ və ya İsveçrə vətəndaşı olan ailə üzvünüz varsa, onun şəxsi məlumatlarını yazın. Yoxdursa boş qoyun.',
    'If you have a family member who is an EU, EEA or Swiss citizen, enter their personal data. Otherwise leave it empty.',
    'Если у вас есть член семьи — гражданин ЕС, ЕЭЗ или Швейцарии, укажите его данные. Иначе оставьте пустым.',
    'AB, AEA veya İsviçre vatandaşı bir aile üyeniz varsa kişisel bilgilerini yazın. Yoksa boş bırakın.',
  ),
  17: L(
    'AB, AİZ və ya İsveçrə vətəndaşı ilə qohumluq əlaqəniz varsa, onu göstərin (həyat yoldaşı, övlad və s.). Yoxdursa boş qoyun.',
    'If you are related to an EU, EEA or Swiss citizen, give the relationship (spouse, child and so on). Otherwise leave it empty.',
    'Если вы родственник гражданина ЕС, ЕЭЗ или Швейцарии, укажите степень родства (супруг, ребёнок и т. д.). Иначе оставьте пустым.',
    'AB, AEA veya İsviçre vatandaşıyla akrabalığınız varsa belirtin (eş, çocuk vb.). Yoksa boş bırakın.',
  ),
  18: L(
    'Ev ünvanınızı, e-poçt ünvanınızı və telefon nömrənizi yazın.',
    'Write your home address, e-mail address and telephone number.',
    'Укажите домашний адрес, e-mail и номер телефона.',
    'Ev adresinizi, e-posta adresinizi ve telefon numaranızı yazın.',
  ),
  19: L(
    'Vətəndaşı olduğunuz ölkədən başqa ölkədə yaşayırsınızsa "Yes" seçin və yaşayış icazəsinin nömrəsini və bitmə tarixini yazın; əks halda "No" seçin.',
    'If you live in a country other than your country of nationality, choose "Yes" and give the residence permit number and expiry date; otherwise choose "No".',
    'Если вы живёте не в стране гражданства, выберите "Yes" и укажите номер и срок вида на жительство; иначе выберите "No".',
    'Vatandaşı olduğunuz ülke dışında yaşıyorsanız "Yes" seçip oturma izninizin numarasını ve bitiş tarihini yazın; değilse "No" seçin.',
  ),
  20: L(
    'Vəzifənizi (peşənizi) yazın.',
    'Write your job title (occupation).',
    'Укажите должность (род занятий).',
    'Görevinizi (mesleğinizi) yazın.',
  ),
  21: L(
    'İş yerinizin adını, ünvanını və telefon nömrəsini yazın. Tələbələr təhsil müəssisəsinin adını və ünvanını yazır.',
    'Write your employer’s name, address and telephone number. Students write the name and address of their school or university.',
    'Укажите название, адрес и телефон работодателя. Студенты указывают название и адрес учебного заведения.',
    'İşvereninizin adını, adresini ve telefonunu yazın. Öğrenciler okulun adını ve adresini yazar.',
  ),
  22: L(
    'Səfərin məqsədini seçin: "Tourism" və ya sizə uyğun digər bənd.',
    'Choose the purpose of your journey: "Tourism" or another option that fits.',
    'Выберите цель поездки: "Tourism" или другой подходящий вариант.',
    'Seyahatin amacını seçin: "Tourism" veya size uyan başka bir seçenek.',
  ),
  23: L(
    'Sadəcə "Tourism" yaza bilərsiniz və ya səfərinizə uyğun qısa izah yazın, məsələn: "Paris, Lille, Brussels and Amsterdam", "Art and Culture".',
    'You can simply write "Tourism", or a short description that fits your trip, for example "Paris, Lille, Brussels and Amsterdam" or "Art and Culture".',
    'Можно просто написать "Tourism" или коротко описать поездку, например: "Paris, Lille, Brussels and Amsterdam", "Art and Culture".',
    'Sadece "Tourism" yazabilir veya seyahatinize uygun kısa bir açıklama yazabilirsiniz, örneğin "Paris, Lille, Brussels and Amsterdam", "Art and Culture".',
  ),
  24: L(
    'Səyahət edəcəyiniz ölkəni (ölkələri) yazın. Əsas təyinat ən uzun qalacağınız ölkədir; müraciəti bu ölkənin konsulluğuna verirsiniz.',
    'Write the country (or countries) you will visit. The main destination is where you will stay longest; you apply to that country’s consulate.',
    'Укажите страну (страны) поездки. Основная — та, где вы пробудете дольше всего; заявление подаётся в её консульство.',
    'Gideceğiniz ülkeyi (ülkeleri) yazın. Ana hedef en uzun kalacağınız ülkedir; başvuruyu o ülkenin konsolosluğuna yaparsınız.',
  ),
  25: L(
    'Şengen zonasına ilk daxil olacağınız ölkənin adını yazın.',
    'Write the Schengen country you will enter first.',
    'Укажите страну Шенгена, в которую въедете первой.',
    'Schengen bölgesine ilk gireceğiniz ülkenin adını yazın.',
  ),
  26: L(
    'Tək girişli (Single entry), iki girişli (Two entries) və ya çox girişli (Multiple entries) variantlardan birini seçin.',
    'Choose Single entry, Two entries or Multiple entries.',
    'Выберите Single entry (однократная), Two entries (двукратная) или Multiple entries (многократная).',
    'Tek girişli (Single entry), iki girişli (Two entries) veya çok girişli (Multiple entries) seçeneklerinden birini seçin.',
  ),
  27: L(
    'Şengen zonasına ilk səfərdə planlaşdırdığınız gəliş tarixini yazın.',
    'Write the date you plan to arrive in the Schengen area on your first stay.',
    'Укажите планируемую дату въезда в Шенген в первой поездке.',
    'İlk kalışınızda Schengen bölgesine planladığınız varış tarihini yazın.',
  ),
  28: L(
    'İlk səfərdən sonra Şengen zonasını tərk edəcəyiniz tarixi yazın.',
    'Write the date you will leave the Schengen area after the first stay.',
    'Укажите дату выезда из Шенгена после первой поездки.',
    'İlk kalıştan sonra Schengen bölgesinden ayrılacağınız tarihi yazın.',
  ),
  29: L(
    'Əvvəllər Şengen vizası üçün barmaq izi vermisinizsə "Yes" seçin və bilirsinizsə tarixi və viza stikerinin nömrəsini yazın; verməmisinizsə "No" seçin.',
    'If your fingerprints were taken for an earlier Schengen visa application, choose "Yes" and, if you know them, give the date and the visa sticker number; otherwise choose "No".',
    'Если отпечатки уже снимали для шенгенской визы, выберите "Yes" и, если знаете, укажите дату и номер визовой наклейки; иначе выберите "No".',
    'Daha önce Schengen vizesi için parmak iziniz alındıysa "Yes" seçip biliyorsanız tarihi ve vize etiketinin numarasını yazın; alınmadıysa "No" seçin.',
  ),
  30: L(
    'Şengendən sonra Şengenə daxil olmayan başqa ölkəyə gedirsinizsə və oraya giriş icazəsi lazımdırsa, icazəni verən ölkəni və etibarlılıq tarixlərini yazın. Yoxdursa boş qoyun.',
    'If after Schengen you travel on to a non-Schengen country that needs an entry permit, write who issued it and its validity dates. Otherwise leave it empty.',
    'Если после Шенгена вы едете в страну вне Шенгена, куда нужно разрешение на въезд, укажите, кем оно выдано и сроки действия. Иначе оставьте пустым.',
    'Schengen’den sonra giriş izni gereken Schengen dışı bir ülkeye gidiyorsanız izni veren ülkeyi ve geçerlilik tarihlerini yazın. Yoksa boş bırakın.',
  ),
  31: L(
    'Qalacağınız hotelin, ya da sizi dəvət edən şəxsin adını, ünvanını, e-poçtunu və telefonunu yazın.',
    'Write the name, address, e-mail and telephone of your hotel, or of the person who invites you.',
    'Укажите название, адрес, e-mail и телефон отеля или пригласившего вас человека.',
    'Kalacağınız otelin ya da sizi davet eden kişinin adını, adresini, e-postasını ve telefonunu yazın.',
  ),
  32: L(
    'Sizi şirkət və ya təşkilat dəvət edirsə, onun adını, ünvanını, telefonunu və əlaqə şəxsini yazın. Yoxdursa boş qoyun.',
    'If a company or organisation invites you, write its name, address, telephone and contact person. Otherwise leave it empty.',
    'Если вас приглашает компания или организация, укажите её название, адрес, телефон и контактное лицо. Иначе оставьте пустым.',
    'Sizi bir şirket veya kuruluş davet ediyorsa adını, adresini, telefonunu ve irtibat kişisini yazın. Yoksa boş bırakın.',
  ),
  33: L(
    'Səfər və yaşayış xərclərinin necə ödənəcəyini göstərin: özünüz (by the applicant himself/herself) və ya sponsor, və ödəniş vasitələri (nağd, kart, əvvəlcədən ödənilmiş yaşayış və s.).',
    'Show how travel and living costs are covered: by yourself (by the applicant himself/herself) or by a sponsor, and the means (cash, credit card, pre-paid accommodation and so on).',
    'Укажите, как покрываются расходы на поездку и проживание: вами (by the applicant himself/herself) или спонсором, и чем (наличные, карта, оплаченное жильё и т. д.).',
    'Seyahat ve konaklama masraflarının nasıl karşılanacağını belirtin: kendiniz (by the applicant himself/herself) veya sponsor ve ödeme araçları (nakit, kart, önceden ödenmiş konaklama vb.).',
  ),
  37: L(
    '"Place and date" yerində yeri və tarixi yazın, "Signature" hissəsini imzalayın. Azyaşlı üçün valideyn və ya qəyyum imzalayır.',
    'Write the place and date under "Place and date" and sign under "Signature". For a minor, a parent or guardian signs.',
    'В поле "Place and date" укажите место и дату, в поле "Signature" поставьте подпись. За несовершеннолетнего подписывает родитель или опекун.',
    '"Place and date" alanına yeri ve tarihi yazın, "Signature" kısmını imzalayın. Reşit olmayan için ebeveyn veya vasi imzalar.',
  ),
};

const withOwnerText = (fields: DraftField[]): DraftField[] =>
  fields.map((f, i) => {
    const text = SCHENGEN_FIELD_TEXT[i];
    return text ? { ...f, whatToWrite: text, verifiedBy: OWNER_VERIFIER } : f;
  });

// ---------- UK: A to Z (owner's order; official facts from GOV.UK) ----------

const UK_TRUTHFUL = L(
  'Doğru cavab verin; sizə aid deyilsə, NO seçin.',
  'Answer truthfully; if it does not apply to you, choose NO.',
  'Отвечайте правдиво; если это к вам не относится, выберите NO.',
  'Doğru cevap verin; sizin için geçerli değilse NO seçin.',
);
const UK_FALSE_INFO = L(
  'Doğru və tam cavab verin. Yanlış məlumat vermək və ya vacib faktı gizlətmək imtinaya və gələcək qadağaya səbəb ola bilər.',
  'Answer truthfully and completely. Giving false information or not disclosing relevant facts can lead to refusal and a future ban.',
  'Отвечайте правдиво и полно. Ложные сведения или сокрытие важных фактов могут привести к отказу и будущему запрету на въезд.',
  'Doğru ve eksiksiz cevap verin. Yanlış bilgi vermek veya önemli bir gerçeği gizlemek ret ve gelecekte giriş yasağına yol açabilir.',
);
const SAVE = L(
  '"SAVE AND CONTINUE" ilə davam edin.',
  'Continue with "SAVE AND CONTINUE".',
  'Продолжайте кнопкой "SAVE AND CONTINUE".',
  '"SAVE AND CONTINUE" ile devam edin.',
);
const join = (...parts: L[]): L => ({
  az: parts.map((p) => p.az).join(' '),
  en: parts.map((p) => p.en).join(' '),
  ru: parts.map((p) => p.ru).join(' '),
  tr: parts.map((p) => p.tr).join(' '),
});

const ukStep = (
  title: L,
  text: L,
  sourceUrl: string | null,
  officialUrl: string | null = null,
): DraftStep => ({ title, text, officialUrl, sourceUrl, verifiedBy: OWNER_VERIFIER });

const UK_STEPS: DraftStep[] = [
  ukStep(
    L(
      'GOV.UK-da müraciətə başlayın',
      'Start your application on GOV.UK',
      'Начните заявку на GOV.UK',
      'Başvurunuza GOV.UK’da başlayın',
    ),
    L(
      'Standard Visitor vizası səhifəsində "Apply now" düyməsini seçin. Ən tez səfərdən 3 ay əvvəl müraciət etmək olar. Qərar çıxmamış səyahəti bron etməyin.',
      'On the Standard Visitor visa page choose "Apply now". The earliest you can apply is 3 months before you travel. Do not book your travel until you get a decision.',
      'На странице визы Standard Visitor нажмите "Apply now". Подать заявку можно не раньше чем за 3 месяца до поездки. Не бронируйте поездку до получения решения.',
      'Standard Visitor vizesi sayfasında "Apply now" seçin. En erken seyahatten 3 ay önce başvurabilirsiniz. Karar çıkmadan seyahatinizi rezerve etmeyin.',
    ),
    UK_GUIDE,
    UK_APPLY_PART,
  ),
  ukStep(
    L('Dili seçin', 'Choose the language', 'Выберите язык', 'Dili seçin'),
    L(
      '"Please select your language" səhifəsində English seçin və "Next" ilə davam edin.',
      'On "Please select your language" choose English and continue with "Next".',
      'На странице "Please select your language" выберите English и нажмите "Next".',
      '"Please select your language" sayfasında English seçin ve "Next" ile devam edin.',
    ),
    null,
  ),
  ukStep(
    L(
      'Biometrik məlumat verəcəyiniz ölkəni seçin',
      'Choose where you will give your biometrics',
      'Выберите страну сдачи биометрии',
      'Biyometrik verilerinizi vereceğiniz ülkeyi seçin',
    ),
    L(
      '"Select a country to provide your biometrics" səhifəsində ölkəni (məsələn, Azerbaijan) seçin. "Check available visa application centre locations" ilə mərkəzləri yoxlayın, "I have identified the location where I will provide my biometrics" xanasını seçib "Next" ilə davam edin. Viza müraciət mərkəzi başqa ölkədə də ola bilər — vaxt ayırın.',
      'On "Select a country to provide your biometrics" choose the country (for example, Azerbaijan). Check the centres under "Check available visa application centre locations", tick "I have identified the location where I will provide my biometrics" and continue with "Next". The visa application centre could be in another country, so allow time.',
      'На странице "Select a country to provide your biometrics" выберите страну (например, Azerbaijan). Проверьте центры в "Check available visa application centre locations", отметьте "I have identified the location where I will provide my biometrics" и нажмите "Next". Визовый центр может быть в другой стране — заложите время.',
      '"Select a country to provide your biometrics" sayfasında ülkeyi (örneğin Azerbaijan) seçin. "Check available visa application centre locations" ile merkezleri kontrol edin, "I have identified the location where I will provide my biometrics" kutusunu işaretleyip "Next" ile devam edin. Vize başvuru merkezi başka bir ülkede olabilir, zaman ayırın.',
    ),
    UK_GUIDE,
    UK_VAC,
  ),
  ukStep(
    L(
      'E-poçtla qeydiyyatdan keçin',
      'Register with your email',
      'Зарегистрируйтесь по e-mail',
      'E-postanızla kaydolun',
    ),
    L(
      'Növbəti səhifədə aşağıdakı yaşıl "START NOW" düyməsini seçin və e-poçt ünvanınızla qeydiyyatdan keçin. Formu yadda saxlayıb sonra davam edə bilərsiniz.',
      'On the next page choose the green "START NOW" button at the bottom and register with your email address. You can save your form and complete it later.',
      'На следующей странице нажмите зелёную кнопку "START NOW" внизу и зарегистрируйтесь по e-mail. Анкету можно сохранить и заполнить позже.',
      'Sonraki sayfada en alttaki yeşil "START NOW" düğmesini seçin ve e-posta adresinizle kaydolun. Formu kaydedip daha sonra tamamlayabilirsiniz.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L('Əlaqə məlumatları', 'Contact details', 'Контактные данные', 'İletişim bilgileri'),
    L(
      'Səhifələr: "Who does this email address belong to?", "Do you have another email address?", "Your telephone number", "Where do you use this telephone number?", "Do you have any other telephone numbers?", "Are you able to be contacted by telephone?". Hər birinin izahı aşağıdakı forma bələdçisindədir.',
      'Pages: "Who does this email address belong to?", "Do you have another email address?", "Your telephone number", "Where do you use this telephone number?", "Do you have any other telephone numbers?", "Are you able to be contacted by telephone?". Each is explained in the form guide below.',
      'Страницы: "Who does this email address belong to?", "Do you have another email address?", "Your telephone number", "Where do you use this telephone number?", "Do you have any other telephone numbers?", "Are you able to be contacted by telephone?". Пояснения — в гиде по анкете ниже.',
      'Sayfalar: "Who does this email address belong to?", "Do you have another email address?", "Your telephone number", "Where do you use this telephone number?", "Do you have any other telephone numbers?", "Are you able to be contacted by telephone?". Her biri aşağıdaki form rehberinde açıklanır.',
    ),
    null,
  ),
  ukStep(
    L(
      'Şəxsi məlumatlar və ünvan',
      'Personal details and address',
      'Личные данные и адрес',
      'Kişisel bilgiler ve adres',
    ),
    L(
      'Səhifələr: ad və soyad, "Any other names", "What is your sex, as shown in your passport or travel document?", "What is your relationship status?", "Your address", "How long have you lived at this address?", "What is the ownership status of your home?".',
      'Pages: your name, "Any other names", "What is your sex, as shown in your passport or travel document?", "What is your relationship status?", "Your address", "How long have you lived at this address?", "What is the ownership status of your home?".',
      'Страницы: имя и фамилия, "Any other names", "What is your sex, as shown in your passport or travel document?", "What is your relationship status?", "Your address", "How long have you lived at this address?", "What is the ownership status of your home?".',
      'Sayfalar: ad ve soyad, "Any other names", "What is your sex, as shown in your passport or travel document?", "What is your relationship status?", "Your address", "How long have you lived at this address?", "What is the ownership status of your home?".',
    ),
    null,
  ),
  ukStep(
    L(
      'Pasport, şəxsiyyət vəsiqəsi və vətəndaşlıq',
      'Passport, ID card and nationality',
      'Паспорт, удостоверение и гражданство',
      'Pasaport, kimlik kartı ve vatandaşlık',
    ),
    L(
      'Səhifələr: "Your passport", "Your identity card", "Your nationality, country and date of birth", "Your other nationalities". Məlumatları sənədlərdəki kimi yazın.',
      'Pages: "Your passport", "Your identity card", "Your nationality, country and date of birth", "Your other nationalities". Enter the details exactly as in your documents.',
      'Страницы: "Your passport", "Your identity card", "Your nationality, country and date of birth", "Your other nationalities". Вводите данные точно как в документах.',
      'Sayfalar: "Your passport", "Your identity card", "Your nationality, country and date of birth", "Your other nationalities". Bilgileri belgelerinizdeki gibi girin.',
    ),
    null,
  ),
  ukStep(
    L(
      'İş, gəlir və xərclər',
      'Work, income and costs',
      'Работа, доходы и расходы',
      'İş, gelir ve masraflar',
    ),
    L(
      'Səhifələr: "Your employment status", "Your employer", "Your job", "Your income and savings", "About the cost of your visit", "About your financial situation", "Paying for your visit". GOV.UK illik gəliri və səfərin təxmini dəyərini soruşur. Gəlir, xərclər və səfər üçün ayrılan məbləğ bir-birinə uyğun olmalıdır.',
      'Pages: "Your employment status", "Your employer", "Your job", "Your income and savings", "About the cost of your visit", "About your financial situation", "Paying for your visit". GOV.UK asks how much you earn in a year and how much you think the trip will cost. Your income, spending and the amount for the trip should fit together.',
      'Страницы: "Your employment status", "Your employer", "Your job", "Your income and savings", "About the cost of your visit", "About your financial situation", "Paying for your visit". GOV.UK спрашивает годовой доход и ожидаемую стоимость поездки. Доходы, расходы и сумма на поездку должны сходиться.',
      'Sayfalar: "Your employment status", "Your employer", "Your job", "Your income and savings", "About the cost of your visit", "About your financial situation", "Paying for your visit". GOV.UK yıllık gelirinizi ve seyahatin tahmini maliyetini sorar. Gelir, harcama ve seyahat için ayrılan tutar birbiriyle uyumlu olmalıdır.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L('Səfər planı', 'Your trip', 'План поездки', 'Seyahat planı'),
    L(
      'Səhifələr: "Your planned travel information", "Spoken language preference", "Main reason for your visit", "Main reason for your holiday visit", "Your activities". Səfər tarixlərini və qısa planı yazın.',
      'Pages: "Your planned travel information", "Spoken language preference", "Main reason for your visit", "Main reason for your holiday visit", "Your activities". Give your travel dates and a short plan.',
      'Страницы: "Your planned travel information", "Spoken language preference", "Main reason for your visit", "Main reason for your holiday visit", "Your activities". Укажите даты и краткий план поездки.',
      'Sayfalar: "Your planned travel information", "Spoken language preference", "Main reason for your visit", "Main reason for your holiday visit", "Your activities". Seyahat tarihlerinizi ve kısa bir plan yazın.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L(
      'Ailə və yol yoldaşları',
      'Family and travel companions',
      'Семья и попутчики',
      'Aile ve yol arkadaşları',
    ),
    L(
      'Səhifələr: "People financially dependent on you", valideynlər haqqında məlumat, "Family who live in the UK", "Travelling as part of an organised group", "Travelling with another person". Valideynlərin adlarını və (bilirsinizsə) doğum tarixlərini yazın.',
      'Pages: "People financially dependent on you", details of your parents, "Family who live in the UK", "Travelling as part of an organised group", "Travelling with another person". Give your parents’ names and dates of birth (if known).',
      'Страницы: "People financially dependent on you", данные родителей, "Family who live in the UK", "Travelling as part of an organised group", "Travelling with another person". Укажите имена родителей и (если знаете) даты рождения.',
      'Sayfalar: "People financially dependent on you", ebeveyn bilgileri, "Family who live in the UK", "Travelling as part of an organised group", "Travelling with another person". Ebeveynlerinizin adlarını ve (biliyorsanız) doğum tarihlerini yazın.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L('Yaşayış yeri', 'Accommodation', 'Проживание', 'Konaklama'),
    L(
      'Səhifələr: "Accommodation in the UK" və "Other accommodation in the UK". Səfər zamanı harada qalacağınızı yazın.',
      'Pages: "Accommodation in the UK" and "Other accommodation in the UK". Say where you will stay during your visit.',
      'Страницы: "Accommodation in the UK" и "Other accommodation in the UK". Укажите, где будете жить во время поездки.',
      'Sayfalar: "Accommodation in the UK" ve "Other accommodation in the UK". Ziyaret sırasında nerede kalacağınızı yazın.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L('Səyahət tarixçəsi', 'Travel history', 'История поездок', 'Seyahat geçmişi'),
    L(
      'Səhifələr: "UK travel history" və "Travel to Australia, Canada, New Zealand, USA, Switzerland or the European Economic Area". GOV.UK son 10 ilin səyahət tarixçəsini soruşa bilər.',
      'Pages: "UK travel history" and "Travel to Australia, Canada, New Zealand, USA, Switzerland or the European Economic Area". GOV.UK may ask for your travel history for the past 10 years.',
      'Страницы: "UK travel history" и "Travel to Australia, Canada, New Zealand, USA, Switzerland or the European Economic Area". GOV.UK может запросить историю поездок за последние 10 лет.',
      'Sayfalar: "UK travel history" ve "Travel to Australia, Canada, New Zealand, USA, Switzerland or the European Economic Area". GOV.UK son 10 yılın seyahat geçmişini sorabilir.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L(
      'İmmiqrasiya tarixçəsi və hüquqi suallar',
      'Immigration history and legal questions',
      'Иммиграционная история и правовые вопросы',
      'Göç geçmişi ve hukuki sorular',
    ),
    join(
      L(
        'Səhifələr: "Immigration history", "Breach of UK immigration law", "Convictions and other penalties", "War crimes", "Terrorist activities, organisations and views", "Extremist organisations and views", "Person of good character", "Your employment history".',
        'Pages: "Immigration history", "Breach of UK immigration law", "Convictions and other penalties", "War crimes", "Terrorist activities, organisations and views", "Extremist organisations and views", "Person of good character", "Your employment history".',
        'Страницы: "Immigration history", "Breach of UK immigration law", "Convictions and other penalties", "War crimes", "Terrorist activities, organisations and views", "Extremist organisations and views", "Person of good character", "Your employment history".',
        'Sayfalar: "Immigration history", "Breach of UK immigration law", "Convictions and other penalties", "War crimes", "Terrorist activities, organisations and views", "Extremist organisations and views", "Person of good character", "Your employment history".',
      ),
      UK_FALSE_INFO,
    ),
    UK_SUITABILITY,
  ),
  ukStep(
    L('Əlavə məlumat', 'Additional information', 'Дополнительная информация', 'Ek bilgi'),
    L(
      '"Additional information about your application" səhifəsində müraciətiniz üçün vacib əlavə məlumat varsa, yazın.',
      'On "Additional information about your application", add anything important about your application.',
      'На странице "Additional information about your application" добавьте важные сведения о заявке, если они есть.',
      '"Additional information about your application" sayfasında başvurunuzla ilgili önemli bir bilgi varsa yazın.',
    ),
    null,
  ),
  ukStep(
    L('Cavabları yoxlayın', 'Check your answers', 'Проверьте ответы', 'Cevaplarınızı kontrol edin'),
    L(
      '"Check your answers" səhifəsində yazdıqlarınızın düzgünlüyünü yoxlayın və "CONTINUE" ilə davam edin.',
      'On "Check your answers" check that everything you wrote is correct and continue with "CONTINUE".',
      'На странице "Check your answers" проверьте правильность всех ответов и нажмите "CONTINUE".',
      '"Check your answers" sayfasında yazdıklarınızın doğruluğunu kontrol edin ve "CONTINUE" ile devam edin.',
    ),
    null,
  ),
  ukStep(
    L('Sənədlər səhifəsi', 'Documents page', 'Страница документов', 'Belgeler sayfası'),
    L(
      '"Documents" səhifəsindəki hər iki xananı oxuyub işarələyin və "SAVE AND CONTINUE" ilə davam edin. Hansı sənədlərin lazım olduğu müraciət zamanı sizə deyilir.',
      'On the "Documents" page read and tick both boxes, then continue with "SAVE AND CONTINUE". You are told during the application which documents you need.',
      'На странице "Documents" прочитайте и отметьте оба пункта, затем нажмите "SAVE AND CONTINUE". Какие документы нужны, вам сообщат в ходе заявки.',
      '"Documents" sayfasındaki iki kutuyu okuyup işaretleyin ve "SAVE AND CONTINUE" ile devam edin. Hangi belgelerin gerektiği başvuru sırasında size söylenir.',
    ),
    UK_HOW_TO,
  ),
  ukStep(
    L('Qonaq şərtləri', 'Visitor conditions', 'Условия для гостей', 'Ziyaretçi koşulları'),
    L(
      '"Visitor conditions" səhifəsində şərtləri oxuyun və "I confirm that I understand and accept these conditions" seçin. Qonaq kimi işləmək və dövlət yardımı almaq olmaz.',
      'On "Visitor conditions" read the conditions and choose "I confirm that I understand and accept these conditions". Visitors cannot work or claim public funds.',
      'На странице "Visitor conditions" прочитайте условия и выберите "I confirm that I understand and accept these conditions". Гостям нельзя работать и получать государственные пособия.',
      '"Visitor conditions" sayfasında koşulları okuyun ve "I confirm that I understand and accept these conditions" seçin. Ziyaretçiler çalışamaz ve kamu yardımı alamaz.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L('Bəyannamə', 'Declaration', 'Декларация', 'Beyan'),
    L(
      '"Declaration" səhifəsində özünüzə uyğun bəndi seçin (məsələn, "I am the applicant aged 18 or over") və "I ACCEPT ABOVE" ilə təsdiqləyin. Bununla məlumatların doğru olduğunu təsdiq edirsiniz.',
      'On "Declaration" choose the option that applies to you (for example, "I am the applicant aged 18 or over") and confirm with "I ACCEPT ABOVE". This confirms that your information is true.',
      'На странице "Declaration" выберите подходящий пункт (например, "I am the applicant aged 18 or over") и подтвердите кнопкой "I ACCEPT ABOVE". Так вы подтверждаете правдивость сведений.',
      '"Declaration" sayfasında size uyan seçeneği (örneğin "I am the applicant aged 18 or over") seçin ve "I ACCEPT ABOVE" ile onaylayın. Böylece bilgilerinizin doğru olduğunu onaylarsınız.',
    ),
    UK_SUITABILITY,
  ),
  ukStep(
    L(
      'Viza müddətini seçin',
      'Choose the visa length',
      'Выберите срок визы',
      'Vize süresini seçin',
    ),
    L(
      '"Visa options" səhifəsində müddəti seçin: 6 ay (£135), 2 il (£506), 5 il (£903) və ya 10 il (£1,128). Uzunmüddətli vizada hər səfərdə ən çox 6 ay qalmaq olar.',
      'On "Visa options" choose the length: 6 months (£135), 2 years (£506), 5 years (£903) or 10 years (£1,128). With a long-term visa you can stay up to 6 months on each visit.',
      'На странице "Visa options" выберите срок: 6 месяцев (£135), 2 года (£506), 5 лет (£903) или 10 лет (£1,128). С долгосрочной визой можно находиться до 6 месяцев за каждый визит.',
      '"Visa options" sayfasında süreyi seçin: 6 ay (£135), 2 yıl (£506), 5 yıl (£903) veya 10 yıl (£1,128). Uzun süreli vizeyle her ziyarette en fazla 6 ay kalabilirsiniz.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L('Xidmət və ödəniş', 'Service and payment', 'Услуга и оплата', 'Hizmet ve ödeme'),
    L(
      '"Choose a service" səhifəsində xidməti seçin (məsələn, Standard service) və "Your payment" səhifəsində viza rüsumunu ödəyin. Rüsum yerli valyutada göstərilə bilər.',
      'On "Choose a service" choose the service (for example, Standard service) and pay the visa fee on "Your payment". The fee may be shown in a local currency.',
      'На странице "Choose a service" выберите услугу (например, Standard service) и оплатите сбор на странице "Your payment". Сбор может быть показан в местной валюте.',
      '"Choose a service" sayfasında hizmeti (örneğin Standard service) seçin ve "Your payment" sayfasında vize ücretini ödeyin. Ücret yerel para biriminde gösterilebilir.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L(
      'Viza mərkəzində görüş təyin edin',
      'Book the visa centre appointment',
      'Запишитесь в визовый центр',
      'Vize merkezinden randevu alın',
    ),
    L(
      'Ödənişdən sonra viza müraciət mərkəzini idarə edən xarici şirkətin (kommersiya tərəfdaşının) saytı açılır; görüş gününü orada özünüz seçirsiniz. Müraciəti göndərdikdən sonra 240 gün ərzində görüşə getməlisiniz, əks halda yeni müraciət lazım olacaq. Əksər mərkəzlər 5 iş günü ərzində pulsuz görüş təklif edir; bəzi yerlərdə standart görüş £76.50-dir. Bakıdakı səfirlik viza müraciətlərinə baxmır: müraciət viza mərkəzi vasitəsilə qəbul edilir və Ankara, Dubay kimi başqa nümayəndəliklərdə baxılır.',
      'After payment the website of the external company that runs the visa application centre (the commercial partner) opens; you choose the appointment day there yourself. You must book and attend within 240 days of submitting your application, or start a new one. Most centres offer free appointments within 5 working days; in some locations a standard appointment costs £76.50. The embassy in Baku does not process visas: applications go through the visa centre and are decided at other posts such as Ankara or Dubai.',
      'После оплаты открывается сайт внешней компании, которая управляет визовым центром (коммерческого партнёра); день приёма вы выбираете там сами. Записаться и прийти нужно в течение 240 дней после отправки заявки, иначе придётся подавать новую. Большинство центров дают бесплатную запись в течение 5 рабочих дней; в некоторых местах стандартная запись стоит £76.50. Посольство в Баку визы не рассматривает: заявления принимает визовый центр, а решают их другие представительства, например в Анкаре или Дубае.',
      'Ödemeden sonra vize başvuru merkezini işleten dış şirketin (ticari ortağın) sitesi açılır; randevu gününü orada kendiniz seçersiniz. Başvuruyu gönderdikten sonra 240 gün içinde randevu alıp gitmelisiniz, yoksa yeni başvuru gerekir. Çoğu merkez 5 iş günü içinde ücretsiz randevu sunar; bazı yerlerde standart randevu £76.50’dir. Bakü’deki büyükelçilik vize başvurularına bakmaz: başvurular vize merkezi aracılığıyla alınır ve Ankara, Dubai gibi başka temsilciliklerde değerlendirilir.',
    ),
    UK_HOW_TO,
    UK_VAC,
  ),
  ukStep(
    L(
      'Sənədləri yükləyin',
      'Upload your documents',
      'Загрузите документы',
      'Belgelerinizi yükleyin',
    ),
    L(
      'Sənədlərin rəqəmsal şəklini sistemə özünüz yükləyirsiniz (yuxarıdakı "Sənədlər" siyahısına baxın). Mümkün olduqda surətlərin yox, orijinalların şəklini çəkin. İngilis dilində olmayan hər sənədə tam tərcümə əlavə edin. Skan xidməti ödənişli əlavə xidmətdir və müraciətin uğur şansını artırmır.',
      'You upload digital images of your documents yourself (see the "Documents" list above). Wherever possible, photograph the originals, not copies. Add a full translation of any document not in English. Scanning by the centre is an optional paid service and does not make your application more likely to succeed.',
      'Цифровые копии документов вы загружаете сами (см. список «Документы» выше). По возможности фотографируйте оригиналы, а не копии. К каждому документу не на английском приложите полный перевод. Сканирование в центре — платная дополнительная услуга, она не повышает шансы на одобрение.',
      'Belgelerin dijital görüntülerini sisteme kendiniz yüklersiniz (yukarıdaki "Belgeler" listesine bakın). Mümkünse kopyaların değil, orijinallerin fotoğrafını çekin. İngilizce olmayan her belgeye tam çeviri ekleyin. Merkezde tarama ücretli ek bir hizmettir ve başvurunun başarı şansını artırmaz.',
    ),
    UK_HOW_TO,
  ),
  ukStep(
    L('Görüşə gedin', 'Attend the appointment', 'Придите на приём', 'Randevuya gidin'),
    L(
      'Təyin olunan vaxtda pasportunuz, görüşün təsdiqi və şəxsiyyət vəsiqəniz ilə viza mərkəzinə gedin. Orada pasportla şəxsiyyətiniz təsdiqlənir, fotonuz çəkilir və barmaq izləriniz götürülür. Pasport həmin gün geri qaytarılır.',
      'At the booked time go to the visa centre with your passport, the appointment confirmation and your ID card. There you prove your identity with your passport and have your photo and fingerprints taken. You get your passport back the same day.',
      'В назначенное время придите в визовый центр с паспортом, подтверждением записи и удостоверением личности. Там подтверждают личность по паспорту, фотографируют и снимают отпечатки пальцев. Паспорт возвращают в тот же день.',
      'Randevu saatinde pasaportunuz, randevu onayı ve kimlik kartınızla vize merkezine gidin. Orada pasaportla kimliğiniz doğrulanır, fotoğrafınız çekilir ve parmak izleriniz alınır. Pasaport aynı gün iade edilir.',
    ),
    UK_GUIDE,
  ),
  ukStep(
    L(
      'Qərar e-poçtla gəlir',
      'The decision comes by email',
      'Решение приходит по e-mail',
      'Karar e-postayla gelir',
    ),
    L(
      'Qərar adətən 3 həftə ərzində verilir və sizə e-poçtla bildirilir (spam qovluğunu da yoxlayın). Viza pasporta vurulmur: eVisa alırsınız — şəxsiyyətinizin və statusunuzun rəqəmsal qeydi. Ona baxmaq üçün UKVI hesabı yaradın.',
      'You usually get a decision within 3 weeks and are told by email (check your spam folder too). The visa is not put in your passport: you get an eVisa — a digital record of your identity and status. Create a UKVI account to view it.',
      'Решение обычно принимают в течение 3 недель и сообщают по e-mail (проверьте и папку «Спам»). Виза не вклеивается в паспорт: вы получаете eVisa — цифровую запись о личности и статусе. Чтобы её видеть, создайте аккаунт UKVI.',
      'Karar genellikle 3 hafta içinde verilir ve size e-postayla bildirilir (istenmeyen klasörünü de kontrol edin). Vize pasaporta basılmaz: eVisa alırsınız — kimliğinizin ve statünüzün dijital kaydı. Görmek için bir UKVI hesabı oluşturun.',
    ),
    UK_HOW_TO,
    'https://www.gov.uk/evisa',
  ),
];

// ---------- UK documents: official (GOV.UK supporting documents guide), then practical ----------

const UK_DOCUMENTS: DraftDocument[] = [
  own({
    kind: 'official' as const,
    label: L(
      'Pasport — bütün qalma müddəti üçün etibarlı',
      'Passport valid for the whole of your stay',
      'Паспорт, действующий весь срок пребывания',
      'Tüm kalış süresince geçerli pasaport',
    ),
    description: L(
      'Görüşdə şəxsiyyəti təsdiqləmək üçün lazımdır; həmin gün geri qaytarılır. Sistemə pasportun əsas səhifəsini, viza və möhürlər olan səhifələri yükləyin.',
      'Needed to prove your identity at the appointment; you get it back the same day. Upload the main page and the pages with visas and stamps.',
      'Нужен для подтверждения личности на приёме; возвращают в тот же день. Загрузите главную страницу и страницы с визами и штампами.',
      'Randevuda kimliğinizi kanıtlamak için gerekir; aynı gün iade edilir. Ana sayfayı ve vize ile damga olan sayfaları yükleyin.',
    ),
    required: true,
    sourceUrl: UK_GUIDE,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'İş yerindən arayış (əmək haqqı ilə)',
      'Letter from your employer (with salary)',
      'Справка с работы (с зарплатой)',
      'İşyerinden yazı (maaşla)',
    ),
    description: L(
      'İşəgötürənin blankında vəzifə, maaş və iş stajı. Tələbələr üçün təhsil müəssisəsinin blankında qeydiyyat və məzuniyyət təsdiqi.',
      'On company headed paper with your role, salary and length of employment. Students: from the education provider, confirming enrolment and leave of absence.',
      'На фирменном бланке с должностью, зарплатой и стажем. Студентам — от учебного заведения с подтверждением зачисления и отпуска.',
      'Şirket antetli kâğıdında görev, maaş ve çalışma süresi. Öğrenciler için eğitim kurumundan kayıt ve izin onayı.',
    ),
    required: false,
    sourceUrl: UK_DOCS,
  }),
  own({
    kind: 'official' as const,
    label: L(
      'Bank çıxarışları və gəlir sübutu',
      'Bank statements and proof of earnings',
      'Банковские выписки и подтверждение дохода',
      'Banka dökümleri ve gelir kanıtı',
    ),
    description: L(
      'Vəsaitə çıxışınızı və onun mənbəyini aydın göstərməlidir. Təcrübədə əmək haqqı kartından son 6 ayın çıxarışı və bank arayışı verilir. 1 ildən köhnə çıxarışlar və kredit kartı çıxarışları az faydalıdır.',
      'They must clearly show you have access to the funds and where they come from. In practice people give the last 6 months’ salary-card statement and a bank certificate. Statements older than 1 year and credit card statements are less useful.',
      'Должны ясно показывать доступ к средствам и их происхождение. На практике подают выписку по зарплатной карте за последние 6 месяцев и справку банка. Выписки старше 1 года и выписки по кредитным картам малополезны.',
      'Paraya erişiminizi ve kaynağını açıkça göstermelidir. Uygulamada maaş kartının son 6 aylık dökümü ve banka yazısı verilir. 1 yıldan eski dökümler ve kredi kartı dökümleri az yararlıdır.',
    ),
    required: false,
    sourceUrl: UK_DOCS,
  }),
  {
    kind: 'official',
    label: L(
      'Əvvəlki pasportların surətləri (səyahət tarixçəsi)',
      'Copies of previous passports showing travel',
      'Копии прежних паспортов с отметками о поездках',
      'Seyahatleri gösteren eski pasaportların kopyaları',
    ),
    description: null,
    required: false,
    sourceUrl: UK_DOCS,
  },
  {
    kind: 'official',
    label: L(
      'Sponsor sübutları (xərcləri başqası ödəyirsə)',
      'Sponsor evidence (if someone else pays)',
      'Документы спонсора (если расходы оплачивает другой человек)',
      'Sponsor kanıtları (masrafları başkası ödüyorsa)',
    ),
    description: L(
      'Hansı dəstəyin və necə verildiyini, sponsorun kifayət qədər vəsaiti olduğunu və sizinlə əlaqəsini göstərin.',
      'Show what support is provided and how, that the sponsor has enough funds, and your relationship to them.',
      'Покажите, какая поддержка и как предоставляется, что у спонсора достаточно средств и кем он вам приходится.',
      'Hangi desteğin nasıl sağlandığını, sponsorun yeterli parası olduğunu ve sizinle ilişkisini gösterin.',
    ),
    required: false,
    sourceUrl: UK_DOCS,
  },
  own({
    kind: 'official' as const,
    label: L(
      'İngilis dilində olmayan sənədlərin tərcüməsi',
      'Translations of documents not in English',
      'Переводы документов не на английском',
      'İngilizce olmayan belgelerin çevirileri',
    ),
    description: L(
      'Tam tərcümə əlavə olunmalıdır. Hər tərcümədə tərcüməçinin dəqiqlik təsdiqi, tərcümə tarixi, tərcüməçinin tam adı, imzası və əlaqə məlumatı olmalıdır. Məsələn, nikah şəhadətnaməsi və uşaqların doğum şəhadətnamələri.',
      'A full translation must be attached. Each translation must include the translator’s confirmation that it is accurate, the date, the translator’s full name and signature, and their contact details. For example, a marriage certificate and children’s birth certificates.',
      'Нужен полный перевод. В каждом переводе — подтверждение переводчика о точности, дата, полное имя и подпись переводчика и его контакты. Например, свидетельство о браке и свидетельства о рождении детей.',
      'Tam çeviri eklenmelidir. Her çeviride çevirmenin doğruluk onayı, çeviri tarihi, çevirmenin tam adı, imzası ve iletişim bilgileri bulunmalıdır. Örneğin evlilik belgesi ve çocukların doğum belgeleri.',
    ),
    required: true,
    sourceUrl: UK_DOCS,
  }),
  {
    kind: 'official',
    label: L(
      '18 yaşdan kiçik üçün: valideynlə əlaqəni göstərən sənəd',
      'If under 18: document showing the relationship to a parent',
      'Для младше 18 лет: документ о родстве с родителем',
      '18 yaş altı için: ebeveynle ilişkiyi gösteren belge',
    ),
    description: L(
      'Məsələn, doğum şəhadətnaməsi; valideyn də müraciət etmirsə, onun pasportunun foto səhifəsinin surəti. Valideynsiz səyahətdə valideynin imzalı razılıq məktubu.',
      'For example a birth certificate; a copy of a parent’s passport photo page if they are not applying too. If not travelling with a parent, a signed consent letter from them.',
      'Например, свидетельство о рождении; копия страницы паспорта родителя с фото, если он не подаёт заявку. При поездке без родителей — подписанное ими согласие.',
      'Örneğin doğum belgesi; ebeveyn başvurmuyorsa pasaportunun fotoğraflı sayfasının kopyası. Ebeveynsiz seyahatte ebeveynin imzalı izin yazısı.',
    ),
    required: false,
    sourceUrl: UK_DOCS,
  },
  own({
    kind: 'practical' as const,
    label: L(
      'Şəxsiyyət vəsiqəsinin surəti',
      'Copy of your ID card',
      'Копия удостоверения личности',
      'Kimlik kartı kopyası',
    ),
    description: L(
      'Sistemə yükləyin və görüşə orijinalı ilə gedin.',
      'Upload it and take the original to the appointment.',
      'Загрузите копию и возьмите оригинал на приём.',
      'Sisteme yükleyin ve randevuya aslını götürün.',
    ),
    required: false,
    sourceUrl: null,
  }),
  own({
    kind: 'practical' as const,
    label: L(
      'Nikah və uşaqların doğum şəhadətnamələri',
      'Marriage and children’s birth certificates',
      'Свидетельства о браке и о рождении детей',
      'Evlilik ve çocukların doğum belgeleri',
    ),
    description: L(
      'İngilis dilinə tərcüməsi ilə (təcrübədə notarial təsdiqlə) sistemə yükləyin.',
      'Upload them with an English translation (in practice, notarised).',
      'Загрузите с переводом на английский (на практике — с нотариальным заверением).',
      'İngilizce çevirisiyle (uygulamada noter onaylı) yükleyin.',
    ),
    required: false,
    sourceUrl: null,
  }),
];

// ---------- UK online form: every page in the owner's order, with its English title ----------

const UF = {
  start: L('Başlanğıc', 'Getting started', 'Начало', 'Başlangıç'),
  contact: L('Əlaqə məlumatları', 'Contact details', 'Контактные данные', 'İletişim bilgileri'),
  personal: L(
    'Şəxsi məlumatlar və ünvan',
    'Personal details and address',
    'Личные данные и адрес',
    'Kişisel bilgiler ve adres',
  ),
  identity: L(
    'Pasport və vətəndaşlıq',
    'Passport and nationality',
    'Паспорт и гражданство',
    'Pasaport ve vatandaşlık',
  ),
  money: L('İş və maliyyə', 'Work and money', 'Работа и финансы', 'İş ve para'),
  trip: L('Səfər', 'Your trip', 'Поездка', 'Seyahat'),
  family: L(
    'Ailə və yol yoldaşları',
    'Family and companions',
    'Семья и попутчики',
    'Aile ve yol arkadaşları',
  ),
  stay: L('Yaşayış yeri', 'Accommodation', 'Проживание', 'Konaklama'),
  history: L('Səyahət tarixçəsi', 'Travel history', 'История поездок', 'Seyahat geçmişi'),
  legal: L(
    'İmmiqrasiya və hüquqi suallar',
    'Immigration and legal questions',
    'Иммиграционные и правовые вопросы',
    'Göç ve hukuki sorular',
  ),
  finish: L(
    'Yoxlama, təsdiq və ödəniş',
    'Check, declare and pay',
    'Проверка, декларация и оплата',
    'Kontrol, beyan ve ödeme',
  ),
};

let ukRef = 0;
const uf = (
  section: L,
  label: string,
  meaning: L,
  whatToWrite: L,
  sampleValue: string | null = null,
  sourceUrl: string | null = null,
  tip: L | null = null,
): DraftField => ({
  section,
  fieldRef: String(++ukRef),
  officialLabel: label,
  meaning,
  whatToWrite,
  sampleValue,
  tip,
  sourceUrl,
  verifiedBy: OWNER_VERIFIER,
});

const legal = (label: string, meaning: L): DraftField =>
  uf(UF.legal, label, meaning, UK_TRUTHFUL, null, UK_SUITABILITY, UK_FALSE_INFO);

const UK_FORM_FIELDS: DraftField[] = [
  uf(
    UF.start,
    'Please select your language',
    L('Dili seçin.', 'Choose your language.', 'Выберите язык.', 'Dilinizi seçin.'),
    L(
      'English seçin, "Next" ilə davam edin.',
      'Choose English and continue with "Next".',
      'Выберите English и нажмите "Next".',
      'English seçin, "Next" ile devam edin.',
    ),
    'English',
  ),
  uf(
    UF.start,
    'Select a country to provide your biometrics',
    L(
      'Biometrik məlumatı (foto, barmaq izi) verəcəyiniz ölkə.',
      'The country where you will give your biometrics (photo, fingerprints).',
      'Страна, где вы сдадите биометрию (фото, отпечатки).',
      'Biyometrik verilerinizi (fotoğraf, parmak izi) vereceğiniz ülke.',
    ),
    L(
      'Görüşə gedəcəyiniz ölkəni seçin, "Next" ilə davam edin.',
      'Choose the country where you will attend the appointment and continue with "Next".',
      'Выберите страну, где пойдёте на приём, и нажмите "Next".',
      'Randevuya gideceğiniz ülkeyi seçin, "Next" ile devam edin.',
    ),
    'Azerbaijan',
    UK_GUIDE,
  ),
  uf(
    UF.start,
    'Check available visa application centre locations',
    L(
      'Seçdiyiniz ölkədəki viza müraciət mərkəzləri.',
      'The visa application centres in the country you chose.',
      'Визовые центры в выбранной стране.',
      'Seçtiğiniz ülkedeki vize başvuru merkezleri.',
    ),
    L(
      'Mərkəzi yoxlayın və "I have identified the location where I will provide my biometrics (or I am unable to provide my biometrics at any location)" xanasını seçin, "Next" ilə davam edin.',
      'Check the centre and tick "I have identified the location where I will provide my biometrics (or I am unable to provide my biometrics at any location)", then continue with "Next".',
      'Проверьте центр, отметьте "I have identified the location where I will provide my biometrics (or I am unable to provide my biometrics at any location)" и нажмите "Next".',
      'Merkezi kontrol edin, "I have identified the location where I will provide my biometrics (or I am unable to provide my biometrics at any location)" kutusunu işaretleyin ve "Next" ile devam edin.',
    ),
    null,
    UK_VAC,
  ),
  uf(
    UF.start,
    'Start now / Register an email',
    L(
      'Müraciət hesabının yaradılması.',
      'Creating your application account.',
      'Создание учётной записи для заявки.',
      'Başvuru hesabının oluşturulması.',
    ),
    join(
      L(
        'Aşağıdakı yaşıl "START NOW" düyməsini seçin və e-poçt ünvanınızla qeydiyyatdan keçin.',
        'Choose the green "START NOW" button at the bottom and register with your email address.',
        'Нажмите зелёную кнопку "START NOW" внизу и зарегистрируйтесь по e-mail.',
        'En alttaki yeşil "START NOW" düğmesini seçin ve e-posta adresinizle kaydolun.',
      ),
      SAVE,
    ),
    'numune.numuneyev@example.com',
  ),
  uf(
    UF.contact,
    'Who does this email address belong to?',
    L(
      'Bu e-poçt kimindir?',
      'Whose email address is this?',
      'Чей это адрес e-mail?',
      'Bu e-posta kime ait?',
    ),
    L(
      'E-poçt sizindirsə, YOU seçin; başqasınındırsa (məsələn, sizə kömək edən şəxs), uyğun bəndi seçin.',
      'If the email is yours, choose YOU; if it belongs to someone else (for example, someone helping you), choose the option that fits.',
      'Если адрес ваш, выберите YOU; если чужой (например, помощника), выберите подходящий вариант.',
      'E-posta sizinse YOU seçin; başkasınınsa (örneğin size yardım eden kişi) uygun seçeneği seçin.',
    ),
    'YOU',
  ),
  uf(
    UF.contact,
    'Do you have another email address?',
    L(
      'Başqa e-poçtunuz varmı?',
      'Do you have another email address?',
      'Есть ли у вас другой e-mail?',
      'Başka bir e-postanız var mı?',
    ),
    join(
      L(
        'Doğru cavab verin: başqa e-poçtunuz varsa YES seçib yazın, yoxdursa NO seçin.',
        'Answer truthfully: if you have another email, choose YES and enter it; if not, choose NO.',
        'Отвечайте правдиво: если есть другой e-mail, выберите YES и укажите его; если нет — NO.',
        'Doğru cevap verin: başka e-postanız varsa YES seçip yazın, yoksa NO seçin.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.contact,
    'Your telephone number',
    L('Telefon nömrəniz.', 'Your telephone number.', 'Ваш номер телефона.', 'Telefon numaranız.'),
    L(
      'Mobil nömrənizi yazın.',
      'Enter your mobile number.',
      'Укажите номер мобильного.',
      'Cep telefonu numaranızı yazın.',
    ),
    '+994 00 000 00 00',
  ),
  uf(
    UF.contact,
    'Where do you use this telephone number?',
    L(
      'Bu nömrədən harada istifadə edirsiniz?',
      'Where do you use this number?',
      'Где вы используете этот номер?',
      'Bu numarayı nerede kullanıyorsunuz?',
    ),
    join(
      L(
        'Nömrədən harada istifadə edirsinizsə (ev, iş, mobil), həmin bəndləri seçin.',
        'Tick every option where you use the number (home, work, mobile).',
        'Отметьте все варианты, где вы используете номер (дом, работа, мобильный).',
        'Numarayı nerede kullanıyorsanız (ev, iş, mobil) o seçenekleri işaretleyin.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.contact,
    'Do you have any other telephone numbers?',
    L(
      'Başqa telefon nömrəniz varmı?',
      'Do you have other telephone numbers?',
      'Есть ли другие номера телефона?',
      'Başka telefon numaranız var mı?',
    ),
    join(
      L(
        'Doğru cavab verin: başqa nömrəniz varsa YES seçib yazın, yoxdursa NO seçin.',
        'Answer truthfully: if you have another number, choose YES and enter it; if not, choose NO.',
        'Отвечайте правдиво: если есть другой номер, выберите YES и укажите его; если нет — NO.',
        'Doğru cevap verin: başka numaranız varsa YES seçip yazın, yoksa NO seçin.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.contact,
    'Are you able to be contacted by telephone?',
    L(
      'Sizinlə telefonla əlaqə saxlamaq olarmı?',
      'Can you be contacted by telephone?',
      'Можно ли связаться с вами по телефону?',
      'Size telefonla ulaşılabilir mi?',
    ),
    join(
      L(
        'Sizinlə necə əlaqə saxlamaq olarsa, onu seçin, məsələn "I can be contacted by telephone call and text message (SMS)".',
        'Choose how you can be contacted, for example "I can be contacted by telephone call and text message (SMS)".',
        'Выберите способ связи, например "I can be contacted by telephone call and text message (SMS)".',
        'Size nasıl ulaşılabiliyorsa onu seçin, örneğin "I can be contacted by telephone call and text message (SMS)".',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.personal,
    'Your name',
    L(
      'Adınız və soyadınız.',
      'Your given names and family name.',
      'Ваши имя и фамилия.',
      'Adınız ve soyadınız.',
    ),
    join(
      L(
        'Ad və soyadınızı pasportdakı kimi yazın.',
        'Enter your names as in your passport.',
        'Укажите имя и фамилию как в паспорте.',
        'Ad ve soyadınızı pasaporttaki gibi yazın.',
      ),
      SAVE,
    ),
    'NÜMUNƏ NÜMUNƏYEV',
  ),
  uf(
    UF.personal,
    'Any other names',
    L(
      'Başqa adlarınız (məsələn, əvvəlki soyad).',
      'Any other names (for example, a previous surname).',
      'Другие имена (например, прежняя фамилия).',
      'Diğer adlarınız (örneğin önceki soyadı).',
    ),
    join(
      L(
        'Doğru cavab verin: başqa ad və ya soyad istifadə etmisinizsə YES seçib yazın, etməmisinizsə NO seçin.',
        'Answer truthfully: if you have used another name or surname, choose YES and enter it; if not, choose NO.',
        'Отвечайте правдиво: если вы использовали другое имя или фамилию, выберите YES и укажите; если нет — NO.',
        'Doğru cevap verin: başka bir ad veya soyadı kullandıysanız YES seçip yazın, kullanmadıysanız NO seçin.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.personal,
    'What is your sex, as shown in your passport or travel document?',
    L(
      'Pasportda göstərilən cinsiniz.',
      'Your sex as shown in your passport.',
      'Пол, как указано в паспорте.',
      'Pasaportunuzda yazan cinsiyetiniz.',
    ),
    L(
      'Pasportdakı kimi seçin.',
      'Choose it as shown in your passport.',
      'Выберите как в паспорте.',
      'Pasaportunuzdaki gibi seçin.',
    ),
    'Male',
  ),
  uf(
    UF.personal,
    'What is your relationship status?',
    L(
      'Ailə vəziyyətiniz.',
      'Your relationship status.',
      'Ваше семейное положение.',
      'Medeni durumunuz.',
    ),
    join(
      L(
        'Ailə vəziyyətinizi seçin.',
        'Choose your relationship status.',
        'Выберите семейное положение.',
        'Medeni durumunuzu seçin.',
      ),
      SAVE,
    ),
    'Single',
  ),
  uf(
    UF.personal,
    'Your address',
    L(
      'Hazırkı ev ünvanınız.',
      'Your current home address.',
      'Ваш текущий домашний адрес.',
      'Şu anki ev adresiniz.',
    ),
    join(
      L(
        'Ünvanınızı yazın. "Is this address also your correspondence address?" sualına məktublar da bu ünvana gəlirsə YES seçin.',
        'Enter your address. For "Is this address also your correspondence address?" choose YES if your post also goes there.',
        'Укажите адрес. На вопрос "Is this address also your correspondence address?" выберите YES, если почта приходит туда же.',
        'Adresinizi yazın. "Is this address also your correspondence address?" sorusunda postanız da oraya geliyorsa YES seçin.',
      ),
      SAVE,
    ),
    'Nümunə küç. 1, Bakı',
    UK_GUIDE,
  ),
  uf(
    UF.personal,
    'How long have you lived at this address?',
    L(
      'Bu ünvanda nə qədər yaşayırsınız?',
      'How long you have lived at this address.',
      'Сколько вы живёте по этому адресу.',
      'Bu adreste ne kadar süredir yaşıyorsunuz.',
    ),
    L(
      'Neçə il (ay) yaşadığınızı seçin.',
      'Enter how many years (months) you have lived there.',
      'Укажите, сколько лет (месяцев) вы там живёте.',
      'Kaç yıl (ay) yaşadığınızı girin.',
    ),
    '5 il',
    UK_GUIDE,
  ),
  uf(
    UF.personal,
    'What is the ownership status of your home?',
    L(
      'Evinizin mülkiyyət statusu.',
      'Who owns your home.',
      'Кому принадлежит ваше жильё.',
      'Evinizin mülkiyet durumu.',
    ),
    join(
      L(
        'Sizə uyğun bəndi seçin, məsələn ev sizindirsə "I own it".',
        'Choose the option that fits, for example "I own it" if the home is yours.',
        'Выберите подходящий вариант, например "I own it", если жильё ваше.',
        'Size uyan seçeneği seçin, örneğin ev sizinse "I own it".',
      ),
      SAVE,
    ),
    'I own it',
  ),
  uf(
    UF.identity,
    'Your passport',
    L(
      'Pasport məlumatlarınız.',
      'Your passport details.',
      'Данные паспорта.',
      'Pasaport bilgileriniz.',
    ),
    join(
      L(
        'Pasport məlumatlarını pasportdakı kimi yazın.',
        'Enter your passport details exactly as in the passport.',
        'Введите данные паспорта точно как в нём.',
        'Pasaport bilgilerinizi pasaporttaki gibi girin.',
      ),
      SAVE,
    ),
    'NÜMUNƏ-000',
  ),
  uf(
    UF.identity,
    'Your identity card',
    L(
      'Şəxsiyyət vəsiqəsi məlumatlarınız.',
      'Your national identity card details.',
      'Данные удостоверения личности.',
      'Kimlik kartı bilgileriniz.',
    ),
    join(
      L(
        'Şəxsiyyət vəsiqəsinin məlumatlarını yazın.',
        'Enter your ID card details.',
        'Введите данные удостоверения личности.',
        'Kimlik kartı bilgilerinizi girin.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.identity,
    'Your nationality, country and date of birth',
    L(
      'Vətəndaşlığınız, doğulduğunuz ölkə və tarix.',
      'Your nationality, country and date of birth.',
      'Гражданство, страна и дата рождения.',
      'Vatandaşlığınız, doğum ülkeniz ve tarihiniz.',
    ),
    join(
      L(
        'Doğum tarixinizi və yerinizi yazın.',
        'Enter your date and place of birth.',
        'Укажите дату и место рождения.',
        'Doğum tarihinizi ve yerinizi yazın.',
      ),
      SAVE,
    ),
    '01-01-1990, Bakı',
  ),
  uf(
    UF.identity,
    'Your other nationalities',
    L(
      'Digər vətəndaşlıqlarınız.',
      'Any other nationalities.',
      'Другие гражданства.',
      'Diğer vatandaşlıklarınız.',
    ),
    join(UK_TRUTHFUL, SAVE),
  ),
  uf(
    UF.money,
    'Your employment status',
    L(
      'Məşğulluq statusunuz.',
      'Your employment status.',
      'Ваш статус занятости.',
      'Çalışma durumunuz.',
    ),
    join(
      L(
        'Sizə uyğun statusu seçin, məsələn işləyirsinizsə "employed".',
        'Choose the status that fits, for example "employed" if you work.',
        'Выберите подходящий статус, например "employed", если работаете.',
        'Size uyan durumu seçin, örneğin çalışıyorsanız "employed".',
      ),
      SAVE,
    ),
    'employed',
  ),
  uf(
    UF.money,
    'Your employer',
    L('İş yeriniz.', 'Your employer.', 'Ваш работодатель.', 'İşvereniniz.'),
    join(
      L(
        'İş yerinin adını, ünvanını və telefonunu yazın.',
        'Enter your employer’s name, address and telephone number.',
        'Укажите название, адрес и телефон работодателя.',
        'İşvereninizin adını, adresini ve telefonunu yazın.',
      ),
      SAVE,
    ),
    'Nümunə MMC, Nümunə küç. 2, Bakı',
    UK_GUIDE,
  ),
  uf(
    UF.money,
    'Your job',
    L(
      'Vəzifəniz və gəliriniz.',
      'Your job and earnings.',
      'Должность и доход.',
      'Göreviniz ve geliriniz.',
    ),
    join(
      L(
        'Vəzifənizi və gəlirinizi yazın.',
        'Enter your job title and earnings.',
        'Укажите должность и доход.',
        'Görevinizi ve gelirinizi yazın.',
      ),
      SAVE,
    ),
    '24000 AZN',
    UK_GUIDE,
  ),
  uf(
    UF.money,
    'Your income and savings',
    L(
      'Əlavə gəlirləriniz və yığımlarınız.',
      'Other income and savings.',
      'Другие доходы и сбережения.',
      'Diğer gelirleriniz ve birikimleriniz.',
    ),
    join(
      L(
        'Əlavə gəliriniz və ya yığımınız varsa yazın; yoxdursa "I do not have any other income or savings" seçin.',
        'If you have other income or savings, enter them; if not, choose "I do not have any other income or savings".',
        'Если есть другие доходы или сбережения, укажите их; если нет — выберите "I do not have any other income or savings".',
        'Başka geliriniz veya birikiminiz varsa yazın; yoksa "I do not have any other income or savings" seçin.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.money,
    'About the cost of your visit',
    L(
      'Səfərin təxmini dəyəri.',
      'How much you think the trip will cost.',
      'Ожидаемая стоимость поездки.',
      'Seyahatin tahmini maliyeti.',
    ),
    join(
      L(
        'Səfər zamanı xərcləyəcəyiniz məbləği yazın.',
        'Enter how much you expect to spend on the trip.',
        'Укажите, сколько вы планируете потратить на поездку.',
        'Seyahatte harcayacağınız tutarı yazın.',
      ),
      SAVE,
    ),
    '1500 GBP',
    UK_GUIDE,
  ),
  uf(
    UF.money,
    'About your financial situation',
    L(
      'Maliyyə vəziyyətiniz.',
      'Your financial situation.',
      'Ваше финансовое положение.',
      'Mali durumunuz.',
    ),
    join(
      L(
        'Aylıq xərclərinizi yazın.',
        'Enter your monthly spending.',
        'Укажите ежемесячные расходы.',
        'Aylık harcamalarınızı yazın.',
      ),
      SAVE,
    ),
    null,
    null,
    L(
      'Məsləhət: ən vacib hissələrdən biridir. Gəlir, xərclər və səfər üçün ayrılan məbləğ bir-birinə uyğun və bank çıxarışlarınızla eyni olmalıdır.',
      'Tip: one of the most important parts. Your income, spending and the amount for the trip should fit together and match your bank statements.',
      'Совет: одна из самых важных частей. Доходы, расходы и сумма на поездку должны сходиться между собой и с банковскими выписками.',
      'İpucu: en önemli kısımlardan biridir. Gelir, harcama ve seyahat için ayrılan tutar birbiriyle ve banka dökümlerinizle uyumlu olmalıdır.',
    ),
  ),
  uf(
    UF.money,
    'Paying for your visit — Will anyone be paying towards the cost of your visit?',
    L(
      'Səfərin xərcini başqası ödəyəcəkmi?',
      'Will anyone else pay towards your visit?',
      'Будет ли кто-то оплачивать поездку?',
      'Ziyaretinizin masrafını başkası ödeyecek mi?',
    ),
    join(
      L(
        'Doğru cavab verin: kimsə ödəyirsə YES seçib onun adını və ünvanını yazın; xərcləri özünüz ödəyirsinizsə NO seçin.',
        'Answer truthfully: if someone is paying, choose YES and give their name and address; if you pay yourself, choose NO.',
        'Отвечайте правдиво: если кто-то оплачивает, выберите YES и укажите его имя и адрес; если платите сами — NO.',
        'Doğru cevap verin: biri ödüyorsa YES seçip adını ve adresini yazın; masrafları kendiniz ödüyorsanız NO seçin.',
      ),
      SAVE,
    ),
    null,
    UK_GUIDE,
  ),
  uf(
    UF.trip,
    'Your planned travel information',
    L(
      'Planlaşdırılan səfər tarixləri.',
      'The dates you plan to travel.',
      'Планируемые даты поездки.',
      'Planlanan seyahat tarihleri.',
    ),
    join(
      L(
        'Səfər tarixlərinizi yazın.',
        'Enter your travel dates.',
        'Укажите даты поездки.',
        'Seyahat tarihlerinizi yazın.',
      ),
      SAVE,
    ),
    '01-07-2027 — 10-07-2027',
    UK_GUIDE,
  ),
  uf(
    UF.trip,
    'Spoken language preference',
    L(
      'Danışıq dili seçimi.',
      'Which language you prefer to speak.',
      'Предпочитаемый язык общения.',
      'Tercih ettiğiniz konuşma dili.',
    ),
    join(
      L(
        'Rahat danışdığınız dili seçin, məsələn English.',
        'Choose a language you speak comfortably, for example English.',
        'Выберите язык, на котором вам удобно говорить, например English.',
        'Rahat konuştuğunuz dili seçin, örneğin English.',
      ),
      SAVE,
    ),
    'English',
  ),
  uf(
    UF.trip,
    'Main reason for your visit — What is the main reason for your visit to the UK?',
    L(
      'Səfərin əsas məqsədi.',
      'The main reason for your visit.',
      'Основная цель поездки.',
      'Ziyaretinizin ana nedeni.',
    ),
    join(
      L(
        'Səfərinizə uyğun məqsədi seçin, məsələn Tourism.',
        'Choose the reason that fits your trip, for example Tourism.',
        'Выберите подходящую цель, например Tourism.',
        'Seyahatinize uyan nedeni seçin, örneğin Tourism.',
      ),
      SAVE,
    ),
    'Tourism',
  ),
  uf(
    UF.trip,
    'Main reason for your holiday visit — What is the main reason for your holiday visit to the UK?',
    L(
      'Turist səfərinin əsas məqsədi.',
      'The main reason for your holiday visit.',
      'Основная цель туристической поездки.',
      'Tatil ziyaretinizin ana nedeni.',
    ),
    join(
      L(
        'Uyğun bəndi seçin, məsələn Tourism.',
        'Choose the option that fits, for example Tourism.',
        'Выберите подходящий вариант, например Tourism.',
        'Uygun seçeneği seçin, örneğin Tourism.',
      ),
      SAVE,
    ),
    'Tourism',
  ),
  uf(
    UF.trip,
    'Your activities',
    L(
      'Səfər zamanı nə edəcəyiniz.',
      'What you will do during the visit.',
      'Чем вы будете заниматься в поездке.',
      'Ziyaret sırasında ne yapacağınız.',
    ),
    join(
      L(
        'Səyahət planınızı qısa yazın.',
        'Describe your travel plan briefly.',
        'Кратко опишите план поездки.',
        'Seyahat planınızı kısaca yazın.',
      ),
      SAVE,
    ),
    'London: muzeylər və şəhər turu',
  ),
  uf(
    UF.family,
    'People financially dependent on you',
    L(
      'Maddi cəhətdən sizdən asılı olan şəxslər.',
      'People who depend on you financially.',
      'Люди, которые финансово от вас зависят.',
      'Maddi olarak size bağımlı kişiler.',
    ),
    join(UK_TRUTHFUL, SAVE),
  ),
  uf(
    UF.family,
    'Give details about your first parent / Give details about 2 of your parents',
    L(
      'Valideynləriniz haqqında məlumat.',
      'Details about your parents.',
      'Сведения о родителях.',
      'Ebeveynleriniz hakkında bilgi.',
    ),
    join(
      L(
        'Valideynlərinizin adlarını və (bilirsinizsə) doğum tarixlərini yazın.',
        'Enter your parents’ names and dates of birth (if known).',
        'Укажите имена родителей и (если знаете) даты рождения.',
        'Ebeveynlerinizin adlarını ve (biliyorsanız) doğum tarihlerini yazın.',
      ),
      SAVE,
    ),
    'Nümunə Nümunəyev 01-01-1960',
    UK_GUIDE,
  ),
  uf(
    UF.family,
    'Family who live in the UK',
    L(
      'Böyük Britaniyada yaşayan ailə üzvləri.',
      'Family members who live in the UK.',
      'Родственники, живущие в Великобритании.',
      'Birleşik Krallık’ta yaşayan aile üyeleri.',
    ),
    join(UK_TRUTHFUL, SAVE),
    null,
    UK_GUIDE,
  ),
  uf(
    UF.family,
    'Travelling as part of an organised group',
    L(
      'Təşkil olunmuş qrupla səyahət.',
      'Travelling with an organised group.',
      'Поездка в составе организованной группы.',
      'Organize bir grupla seyahat.',
    ),
    join(UK_TRUTHFUL, SAVE),
  ),
  uf(
    UF.family,
    'Travelling with another person',
    L(
      'Başqa şəxslə birlikdə səyahət.',
      'Travelling with another person.',
      'Поездка с другим человеком.',
      'Başka biriyle seyahat.',
    ),
    join(UK_TRUTHFUL, SAVE),
  ),
  uf(
    UF.stay,
    'Accommodation in the UK',
    L(
      'Böyük Britaniyada qalacağınız yer.',
      'Where you will stay in the UK.',
      'Где вы будете жить в Великобритании.',
      'Birleşik Krallık’ta kalacağınız yer.',
    ),
    join(
      L(
        'Qalacağınız yer bəllidirsə YES seçin və hotelin (və ya ev sahibinin) adını və ünvanını yazın.',
        'If you know where you will stay, choose YES and enter the hotel’s (or host’s) name and address.',
        'Если знаете, где будете жить, выберите YES и укажите название и адрес отеля (или принимающей стороны).',
        'Kalacağınız yer belliyse YES seçin ve otelin (veya ev sahibinin) adını ve adresini yazın.',
      ),
      SAVE,
    ),
    'Nümunə Hotel, 1 Example Street, London',
    UK_GUIDE,
    L(
      'GOV.UK qərar çıxmamış səyahəti bron etməməyi tövsiyə edir; otel bronu sübut kimi az faydalı sayılır.',
      'GOV.UK advises not to book your travel until you get a decision; hotel bookings are less useful as evidence.',
      'GOV.UK советует не бронировать поездку до решения; бронь отеля считается малополезным доказательством.',
      'GOV.UK karar çıkmadan seyahat rezervasyonu yapmamanızı önerir; otel rezervasyonu kanıt olarak az yararlı sayılır.',
    ),
  ),
  uf(
    UF.stay,
    'Other accommodation in the UK',
    L(
      'Böyük Britaniyada başqa yaşayış yeri.',
      'Any other place you will stay.',
      'Другое жильё в Великобритании.',
      'Birleşik Krallık’ta başka konaklama yeri.',
    ),
    join(UK_TRUTHFUL, SAVE),
  ),
  uf(
    UF.history,
    'UK travel history',
    L(
      'Böyük Britaniyaya əvvəlki səfərlər.',
      'Your previous visits to the UK.',
      'Прежние поездки в Великобританию.',
      'Birleşik Krallık’a önceki ziyaretleriniz.',
    ),
    join(
      L(
        'Doğru cavab verin: əvvəllər Böyük Britaniyada olmusunuzsa və ya viza almısınızsa YES seçib yazın; ilk dəfədirsə NO seçin.',
        'Answer truthfully: if you have been to the UK or had a UK visa before, choose YES and give details; if this is the first time, choose NO.',
        'Отвечайте правдиво: если вы были в Великобритании или получали визу, выберите YES и укажите; если впервые — NO.',
        'Doğru cevap verin: daha önce Birleşik Krallık’ta bulunduysanız veya vize aldıysanız YES seçip yazın; ilk kezse NO seçin.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.history,
    'Travel to Australia, Canada, New Zealand, USA, Switzerland or the European Economic Area',
    L(
      'Bu ölkələrə son 10 ildəki səfərləriniz.',
      'Your trips to these countries in the past 10 years.',
      'Поездки в эти страны за последние 10 лет.',
      'Son 10 yılda bu ülkelere seyahatleriniz.',
    ),
    join(
      L(
        'Son 10 ildəki bütün belə səfərləri doğru yazın.',
        'Enter all such trips in the past 10 years truthfully.',
        'Правдиво укажите все такие поездки за последние 10 лет.',
        'Son 10 yıldaki tüm bu seyahatleri doğru şekilde yazın.',
      ),
      SAVE,
    ),
    'Almaniya 2024',
    UK_GUIDE,
  ),
  legal(
    'Immigration history — For either the UK or any other country, have you ever been:',
    L(
      'Böyük Britaniyada və ya başqa ölkədə immiqrasiya tarixçəniz (imtina, deportasiya və s.).',
      'Your immigration history in the UK or any other country (refusals, removals and so on).',
      'Иммиграционная история в Великобритании или другой стране (отказы, депортации и т. п.).',
      'Birleşik Krallık’ta veya başka bir ülkede göç geçmişiniz (ret, sınır dışı vb.).',
    ),
  ),
  legal(
    'Breach of UK immigration law',
    L(
      'Böyük Britaniya immiqrasiya qanununun pozulması.',
      'Breaking UK immigration law.',
      'Нарушение иммиграционного закона Великобритании.',
      'Birleşik Krallık göç yasasının ihlali.',
    ),
  ),
  legal(
    'Convictions and other penalties',
    L(
      'Məhkumluq və digər cəzalar.',
      'Criminal convictions and other penalties.',
      'Судимости и другие наказания.',
      'Mahkûmiyetler ve diğer cezalar.',
    ),
  ),
  legal(
    'War crimes',
    L('Hərbi cinayətlər.', 'War crimes.', 'Военные преступления.', 'Savaş suçları.'),
  ),
  legal(
    'Terrorist activities, organisations and views',
    L(
      'Terror fəaliyyəti, təşkilatları və baxışları.',
      'Terrorist activities, organisations and views.',
      'Террористическая деятельность, организации и взгляды.',
      'Terör faaliyetleri, örgütleri ve görüşleri.',
    ),
  ),
  legal(
    'Extremist organisations and views',
    L(
      'Ekstremist təşkilatlar və baxışlar.',
      'Extremist organisations and views.',
      'Экстремистские организации и взгляды.',
      'Aşırıcı örgütler ve görüşler.',
    ),
  ),
  legal(
    'Person of good character',
    L(
      'Yaxşı xasiyyətli şəxs (davranış sualları).',
      'Questions about good character.',
      'Вопросы о благонадёжности.',
      'İyi karakter soruları.',
    ),
  ),
  uf(
    UF.legal,
    'Your employment history',
    L(
      'İş tarixçəniz (sadalanan sahələrdə iş).',
      'Your employment history (work in the listed fields).',
      'Ваша трудовая история (работа в перечисленных сферах).',
      'Çalışma geçmişiniz (listelenen alanlarda iş).',
    ),
    join(
      L(
        'Doğru cavab verin; sadalanan işlərdə işləməmisinizsə "I have not worked in any of the jobs listed above" seçin.',
        'Answer truthfully; if you have not worked in the listed jobs, choose "I have not worked in any of the jobs listed above".',
        'Отвечайте правдиво; если вы не работали в перечисленных сферах, выберите "I have not worked in any of the jobs listed above".',
        'Doğru cevap verin; listelenen işlerde çalışmadıysanız "I have not worked in any of the jobs listed above" seçin.',
      ),
      SAVE,
    ),
    null,
    UK_SUITABILITY,
    UK_FALSE_INFO,
  ),
  uf(
    UF.finish,
    'Additional information about your application',
    L(
      'Müraciətiniz haqqında əlavə məlumat.',
      'Additional information about your application.',
      'Дополнительная информация о заявке.',
      'Başvurunuz hakkında ek bilgi.',
    ),
    join(
      L(
        'Vacib əlavə məlumat varsa yazın.',
        'Add any important extra information.',
        'Добавьте важные дополнительные сведения, если есть.',
        'Önemli bir ek bilgi varsa yazın.',
      ),
      SAVE,
    ),
  ),
  uf(
    UF.finish,
    'Check your answers',
    L(
      'Cavablarınızı yoxlayın.',
      'Check your answers.',
      'Проверьте ответы.',
      'Cevaplarınızı kontrol edin.',
    ),
    L(
      'Hamısını diqqətlə yoxlayın, "CONTINUE" ilə davam edin.',
      'Check everything carefully and continue with "CONTINUE".',
      'Внимательно всё проверьте и нажмите "CONTINUE".',
      'Her şeyi dikkatle kontrol edin, "CONTINUE" ile devam edin.',
    ),
  ),
  uf(
    UF.finish,
    'Documents',
    L(
      'Təqdim edəcəyiniz sənədlər.',
      'The documents you will provide.',
      'Документы, которые вы предоставите.',
      'Sunacağınız belgeler.',
    ),
    join(
      L(
        'Hər iki xananı oxuyub işarələyin.',
        'Read and tick both boxes.',
        'Прочитайте и отметьте оба пункта.',
        'İki kutuyu okuyup işaretleyin.',
      ),
      SAVE,
    ),
    null,
    UK_HOW_TO,
  ),
  uf(
    UF.finish,
    'Visitor conditions',
    L(
      'Qonaq vizasının şərtləri.',
      'The conditions of a visitor visa.',
      'Условия гостевой визы.',
      'Ziyaretçi vizesinin koşulları.',
    ),
    join(
      L(
        'Şərtləri oxuyun və "I confirm that I understand and accept these conditions" seçin.',
        'Read the conditions and choose "I confirm that I understand and accept these conditions".',
        'Прочитайте условия и выберите "I confirm that I understand and accept these conditions".',
        'Koşulları okuyun ve "I confirm that I understand and accept these conditions" seçin.',
      ),
      SAVE,
    ),
    null,
    UK_GUIDE,
  ),
  uf(
    UF.finish,
    'Declaration',
    L('Bəyannamə.', 'Declaration.', 'Декларация.', 'Beyan.'),
    L(
      'Özünüzə uyğun bəndi seçin (məsələn, "I am the applicant aged 18 or over") və "I ACCEPT ABOVE" ilə təsdiqləyin.',
      'Choose the option that applies to you (for example, "I am the applicant aged 18 or over") and confirm with "I ACCEPT ABOVE".',
      'Выберите подходящий пункт (например, "I am the applicant aged 18 or over") и подтвердите кнопкой "I ACCEPT ABOVE".',
      'Size uyan seçeneği (örneğin "I am the applicant aged 18 or over") seçin ve "I ACCEPT ABOVE" ile onaylayın.',
    ),
    null,
    UK_SUITABILITY,
    UK_FALSE_INFO,
  ),
  uf(
    UF.finish,
    'Visa options',
    L('Viza müddəti.', 'Length of the visa.', 'Срок визы.', 'Vize süresi.'),
    join(
      L(
        'Lazım olan müddəti seçin: 6 ay, 2, 5 və ya 10 il.',
        'Choose the length you need: 6 months, 2, 5 or 10 years.',
        'Выберите нужный срок: 6 месяцев, 2, 5 или 10 лет.',
        'İhtiyacınız olan süreyi seçin: 6 ay, 2, 5 veya 10 yıl.',
      ),
      SAVE,
    ),
    '6-month',
    UK_GUIDE,
  ),
  uf(
    UF.finish,
    'Choose a service',
    L('Xidmət növü.', 'The type of service.', 'Тип услуги.', 'Hizmet türü.'),
    join(
      L(
        'Xidməti seçin, məsələn "Standard service". Rüsum yerli valyutada göstərilə bilər.',
        'Choose the service, for example "Standard service". The fee may be shown in a local currency.',
        'Выберите услугу, например "Standard service". Сбор может быть показан в местной валюте.',
        'Hizmeti seçin, örneğin "Standard service". Ücret yerel para biriminde gösterilebilir.',
      ),
      SAVE,
    ),
    'Standard service',
    UK_GUIDE,
  ),
  uf(
    UF.finish,
    'Your payment',
    L('Ödəniş.', 'Payment.', 'Оплата.', 'Ödeme.'),
    L(
      'Viza rüsumunu ödəyin. Sonra viza mərkəzi şirkətinin saytı açılır və görüş gününü özünüz seçirsiniz.',
      'Pay the visa fee. The visa centre company’s website then opens and you choose the appointment day yourself.',
      'Оплатите визовый сбор. Затем откроется сайт компании визового центра, где вы сами выберете день приёма.',
      'Vize ücretini ödeyin. Ardından vize merkezi şirketinin sitesi açılır ve randevu gününü kendiniz seçersiniz.',
    ),
    null,
    UK_HOW_TO,
  ),
];

// =====================================================================================
// United Kingdom — Standard Visitor visa
// =====================================================================================

const ukGuide: DraftGuide = {
  target: { destinationCode: 'GB' },
  formCode: 'uk_visitor',
  sourceUrl: UK_GUIDE,
  feesSourceUrl: UK_GUIDE,
  officialApplyUrl: UK_APPLY_PART,
  intro: L(
    'Standart qonaq (Standard Visitor) kimi Böyük Britaniyaya turizm, ailə və ya dostlara baş çəkmək və digər icazə verilən fəaliyyətlər üçün gələ bilərsiniz. Adətən 6 aya qədər qalmaq olar. Viza lazımdırsa, səfərdən əvvəl onlayn müraciət edib viza müraciət mərkəzində görüşə getməlisiniz.',
    'You can visit the UK as a Standard Visitor for tourism, to see family or friends and other permitted activities. You can usually stay for up to 6 months. If you need a visa, you must apply online before you travel and attend an appointment at a visa application centre.',
    'По стандартной гостевой визе (Standard Visitor) можно приехать в Великобританию как турист, навестить семью или друзей и для других разрешённых целей. Обычно можно оставаться до 6 месяцев. Если нужна виза, подайте заявку онлайн до поездки и придите на приём в визовый центр.',
    'Standart Ziyaretçi (Standard Visitor) olarak Birleşik Krallık’a turizm, aile veya arkadaş ziyareti ve diğer izin verilen faaliyetler için gidebilirsiniz. Genellikle 6 aya kadar kalınabilir. Vize gerekiyorsa seyahatten önce çevrim içi başvurmalı ve vize başvuru merkezindeki randevuya gitmelisiniz.',
  ),
  steps: UK_STEPS,
  mistakes: [
    {
      wrong: L(
        'Viza qərarından əvvəl bilet və otel almaq.',
        'Booking travel before you get a visa decision.',
        'Покупать билеты и отель до решения по визе.',
        'Vize kararından önce bilet ve otel almak.',
      ),
      right: L(
        'Qərarı gözləyin: rədd və ya gecikmə halında UKVI səyahət xərclərini qaytarmır.',
        'Wait for the decision: UKVI does not reimburse travel costs if your application is refused or takes longer.',
        'Дождитесь решения: при отказе или задержке UKVI не возмещает расходы на поездку.',
        'Kararı bekleyin: başvuru reddedilir veya gecikirse UKVI seyahat masraflarını karşılamaz.',
      ),
      sourceUrl: UK_HOW_TO,
    },
    {
      wrong: L(
        'Səfərə az qalmış müraciət etmək.',
        'Applying shortly before the trip.',
        'Подавать заявку незадолго до поездки.',
        'Seyahate çok az kala başvurmak.',
      ),
      right: L(
        'Ən tez 3 ay əvvəl müraciət etmək olar; qərar adətən 3 həftə çəkir, bəzən daha uzun. Vaxtında müraciət edin.',
        'You can apply up to 3 months ahead; a decision usually takes 3 weeks and sometimes longer. Apply in good time.',
        'Подать можно за 3 месяца; решение обычно занимает 3 недели, иногда дольше. Подавайте заранее.',
        'En erken 3 ay önce başvurulabilir; karar genellikle 3 hafta, bazen daha uzun sürer. Zamanında başvurun.',
      ),
      sourceUrl: UK_TIMES,
    },
    {
      wrong: L(
        'İngilis dilində olmayan sənədi tərcüməsiz vermək.',
        'Submitting a document that is not in English or Welsh without a translation.',
        'Подавать документ не на английском языке без перевода.',
        'İngilizce olmayan belgeyi çevirisiz vermek.',
      ),
      right: L(
        'Tam tərcümə əlavə edin: tərcüməçinin dəqiqlik təsdiqi, tərcümə tarixi, tam adı, imzası və əlaqə məlumatı ilə.',
        'Add a full translation with the translator’s confirmation of accuracy, the date, their full name, signature and contact details.',
        'Приложите полный перевод с подтверждением точности от переводчика, датой, его полным именем, подписью и контактами.',
        'Tam çeviri ekleyin: çevirmenin doğruluk onayı, çeviri tarihi, tam adı, imzası ve iletişim bilgileriyle.',
      ),
      sourceUrl: UK_DOCS,
    },
    {
      wrong: L(
        'Sübut kimi otel və uçuş bronlarına, səyahət sığortasına, kredit kartı çıxarışlarına və ya 1 ildən köhnə bank çıxarışlarına güvənmək.',
        'Relying on hotel or flight bookings, travel insurance, credit card statements or bank statements older than 1 year as evidence.',
        'Полагаться на брони отеля и билетов, страховку, выписки по кредитной карте или банковские выписки старше 1 года как на доказательства.',
        'Kanıt olarak otel ve uçuş rezervasyonlarına, seyahat sigortasına, kredi kartı ekstrelerine veya 1 yıldan eski banka dökümlerine güvenmek.',
      ),
      right: L(
        'GOV.UK bunları "daha az faydalı" sayır. Vəsaitin mənbəyini göstərən bank çıxarışları, iş yerindən məktub və ölkənizdəki vəziyyətinizi göstərən sənədlər verin.',
        'GOV.UK calls these less useful. Provide bank statements showing the origin of funds, an employer letter and documents about your circumstances at home.',
        'GOV.UK считает их менее полезными. Предоставьте выписки с указанием источника средств, письмо с работы и документы о вашем положении дома.',
        'GOV.UK bunları daha az faydalı sayar. Paranın kaynağını gösteren banka dökümleri, işveren yazısı ve ülkenizdeki durumunuzu gösteren belgeler verin.',
      ),
      sourceUrl: UK_DOCS,
    },
    {
      wrong: L(
        'Bütün ailə üçün bir müraciət doldurmaq.',
        'Filling in one application for the whole family.',
        'Заполнять одну заявку на всю семью.',
        'Tüm aile için tek başvuru doldurmak.',
      ),
      right: L(
        'Hər şəxsin öz müraciəti, rüsumu və viza mərkəzində öz görüşü olmalıdır.',
        'Each person needs their own application, fee and appointment at a visa application centre.',
        'У каждого должна быть своя заявка, свой сбор и своя запись в визовый центр.',
        'Her kişinin kendi başvurusu, ücreti ve vize merkezinde kendi randevusu olmalıdır.',
      ),
      sourceUrl: UK_GUIDE,
    },
    {
      wrong: L(
        'Müraciəti göndərib görüşə getməmək.',
        'Submitting the application but not attending the appointment.',
        'Отправить заявку и не прийти на приём.',
        'Başvuruyu gönderip randevuya gitmemek.',
      ),
      right: L(
        'Görüşü 240 gün ərzində təyin edib gedin, yoxsa yeni müraciət etməli olacaqsınız.',
        'Book and attend within 240 days, otherwise you need to start a new application.',
        'Запишитесь и придите в течение 240 дней, иначе придётся подавать заявку заново.',
        'Randevuyu 240 gün içinde alıp gidin, aksi halde yeni başvuru yapmanız gerekir.',
      ),
      sourceUrl: UK_HOW_TO,
    },
    {
      wrong: L(
        'eVisa məlumatlarını yoxlamadan səfərə çıxmaq.',
        'Travelling without checking your eVisa details.',
        'Ехать, не проверив данные eVisa.',
        'eVisa bilgilerini kontrol etmeden yola çıkmak.',
      ),
      right: L(
        'Səfərdən əvvəl UKVI hesabında eVisa məlumatlarını yoxlayın; səhv varsa onlayn bildirin.',
        'Check your UKVI account and eVisa details before you travel; report any error online.',
        'Перед поездкой проверьте данные eVisa в аккаунте UKVI; об ошибке сообщите онлайн.',
        'Seyahatten önce UKVI hesabınızdaki eVisa bilgilerini kontrol edin; hata varsa çevrim içi bildirin.',
      ),
      sourceUrl: UK_HOW_TO,
    },
  ],
  fees: [
    {
      category: L(
        'Standart qonaq vizası (6 aya qədər)',
        'Standard Visitor visa (up to 6 months)',
        'Стандартная гостевая виза (до 6 месяцев)',
        'Standart Ziyaretçi vizesi (6 aya kadar)',
      ),
      amountCents: 13500,
      currency: 'GBP',
      processingText: L(
        'Adətən 3 həftə ərzində (biometrik məlumat və sənədlərdən sonra)',
        'Usually within 3 weeks (after biometrics and documents)',
        'Обычно в течение 3 недель (после биометрии и документов)',
        'Genellikle 3 hafta içinde (biyometri ve belgelerden sonra)',
      ),
      sourceUrl: UK_GUIDE,
      adminNote:
        'Owner text (26 Dec 2026) vs GOV.UK: owner gives £135 ≈ 325 AZN (an estimate; not shown to users) and saw "Standard service: pay 189.00 USD" at payment; users are only told the fee may be shown in a local currency. Owner: answer in 3–15 days; GOV.UK: usually within 3 weeks (used).',
    },
    {
      category: L(
        '2 illik uzunmüddətli qonaq vizası (hər səfər 6 aya qədər)',
        '2 year long-term Standard Visitor visa (up to 6 months per visit)',
        'Долгосрочная гостевая виза на 2 года (до 6 месяцев за визит)',
        '2 yıllık uzun süreli ziyaretçi vizesi (ziyaret başına 6 aya kadar)',
      ),
      amountCents: 50600,
      currency: 'GBP',
      processingText: L(
        'Adətən 3 həftə ərzində',
        'Usually within 3 weeks',
        'Обычно в течение 3 недель',
        'Genellikle 3 hafta içinde',
      ),
      sourceUrl: UK_GUIDE,
    },
    {
      category: L(
        '5 illik uzunmüddətli qonaq vizası (hər səfər 6 aya qədər)',
        '5 year long-term Standard Visitor visa (up to 6 months per visit)',
        'Долгосрочная гостевая виза на 5 лет (до 6 месяцев за визит)',
        '5 yıllık uzun süreli ziyaretçi vizesi (ziyaret başına 6 aya kadar)',
      ),
      amountCents: 90300,
      currency: 'GBP',
      processingText: L(
        'Adətən 3 həftə ərzində',
        'Usually within 3 weeks',
        'Обычно в течение 3 недель',
        'Genellikle 3 hafta içinde',
      ),
      sourceUrl: UK_GUIDE,
    },
    {
      category: L(
        '10 illik uzunmüddətli qonaq vizası (hər səfər 6 aya qədər)',
        '10 year long-term Standard Visitor visa (up to 6 months per visit)',
        'Долгосрочная гостевая виза на 10 лет (до 6 месяцев за визит)',
        '10 yıllık uzun süreli ziyaretçi vizesi (ziyaret başına 6 aya kadar)',
      ),
      amountCents: 112800,
      currency: 'GBP',
      processingText: L(
        'Adətən 3 həftə ərzində',
        'Usually within 3 weeks',
        'Обычно в течение 3 недель',
        'Genellikle 3 hafta içinde',
      ),
      sourceUrl: UK_GUIDE,
      adminNote:
        'Owner lists 6-month, 2- and 5-year fees only; the 10-year fee is from GOV.UK. Owner says the visa is at least 6 months and multiple-entry; GOV.UK does not state multiple entry, so users are not told. Owner says a UK visa makes US/Canada/Australia/NZ visas easier: left out (no official source).',
    },
    {
      category: L(
        'Viza mərkəzində standart görüş (yalnız bəzi yerlərdə ödənişlidir)',
        'Standard appointment at a visa application centre (paid only in some locations)',
        'Стандартная запись в визовый центр (платная только в некоторых местах)',
        'Vize merkezinde standart randevu (yalnızca bazı yerlerde ücretli)',
      ),
      amountCents: 7650,
      currency: 'GBP',
      processingText: L(
        'Əksər mərkəzlər 5 iş günü ərzində pulsuz görüş təklif edir',
        'Most centres offer free appointments within 5 working days',
        'Большинство центров дают бесплатную запись в течение 5 рабочих дней',
        'Çoğu merkez 5 iş günü içinde ücretsiz randevu sunar',
      ),
      sourceUrl: UK_HOW_TO,
      adminNote:
        'Owner (not on GOV.UK, please verify): the Baku embassy does not process visas; decisions are made in Ankara, Dubai and elsewhere. Owner enters a hotel booked in advance; GOV.UK says do not book travel before a decision and calls hotel bookings less useful. Owner notarises translations; GOV.UK asks for translator details and calls notarial certificates less useful.',
    },
  ],
  documents: UK_DOCUMENTS,
};

const ukForm: DraftForm = {
  code: 'uk_visitor',
  sourceUrl: UK_GUIDE,
  officialFormUrl: UK_APPLY_PART,
  intro: L(
    'Onlayn müraciətin səhifələri ardıcıllıqla: hər səhifənin rəsmi ingiliscə adı və nə yazmaq lazım olduğu. Hüquqi və tarixçə suallarında həmişə doğru cavab verin. Nümunə dəyərlər uydurma şəxs Nümunə Nümunəyevə aiddir, real məlumat deyil.',
    'The pages of the online application in order: each page’s official English title and what to enter. Always answer legal and history questions truthfully. Sample values belong to the fictional person Nümunə Nümunəyev, not real data.',
    'Страницы онлайн-заявки по порядку: официальное английское название каждой страницы и что в ней указать. На правовые вопросы и вопросы об истории всегда отвечайте правдиво. Примеры относятся к вымышленному лицу Nümunə Nümunəyev, это не реальные данные.',
    'Çevrim içi başvurunun sayfaları sırasıyla: her sayfanın resmî İngilizce adı ve ne yazılacağı. Hukuki ve geçmişle ilgili sorulara her zaman doğru cevap verin. Örnek değerler kurgusal kişi Nümunə Nümunəyev’e aittir, gerçek veri değildir.',
  ),
  fields: UK_FORM_FIELDS,
};

// =====================================================================================
// Schengen (shared for all 29 states) — short-stay visa
// =====================================================================================

const PROCESSING_15_45 = L(
  'Adətən 15 təqvim günü; ayrı hallarda 45 günə qədər',
  'Usually 15 calendar days; up to 45 days in individual cases',
  'Обычно 15 календарных дней; в отдельных случаях до 45 дней',
  'Genellikle 15 takvim günü; bazı durumlarda 45 güne kadar',
);

const schengenGuide: DraftGuide = {
  target: { groupCode: 'SCHENGEN' },
  formCode: 'schengen_c',
  sourceUrl: EU_APPLY,
  feesSourceUrl: EU_APPLY,
  officialApplyUrl: null,
  intro: L(
    'Şengen vizası istənilən 180 gün ərzində 90 günə qədər qısa səfər üçündür. Şengen zonasının 29 ölkəsi eyni viza qaydalarını tətbiq edir. Bu ümumi məlumatdır — ətraflı məlumat üçün əsas səfər ölkənizin səfirliyinə və ya konsulluğuna müraciət edin; konsulluq əlavə sənəd istəyə bilər.',
    'A Schengen visa is for a short stay of up to 90 days in any 180-day period. All 29 Schengen countries apply the same visa rules. This is a general overview — for details contact the embassy or consulate of your main destination; consulates may ask for more documents.',
    'Шенгенская виза — для короткой поездки до 90 дней в любом 180-дневном периоде. Все 29 стран Шенгена применяют одни правила. Это общий обзор — подробности уточняйте в посольстве или консульстве основной страны поездки; консульство может запросить дополнительные документы.',
    'Schengen vizesi, herhangi bir 180 günlük dönemde 90 güne kadar kısa kalış içindir. 29 Schengen ülkesi aynı vize kurallarını uygular. Bu genel bir özettir; ayrıntılar için ana seyahat ülkenizin büyükelçiliğine veya konsolosluğuna başvurun; konsolosluk ek belge isteyebilir.',
  ),
  steps: [
    {
      title: L(
        'Hansı ölkəyə müraciət edəcəyinizi müəyyənləşdirin',
        'Find out which country to apply to',
        'Определите, в какую страну подавать',
        'Hangi ülkeye başvuracağınızı belirleyin',
      ),
      text: L(
        'Səfər edəcəyiniz ölkənin konsulluğuna müraciət edin, bir neçə ölkədirsə — ən uzun qalacağınız ölkəyə; müddətlər bərabərdirsə — ilk gedəcəyiniz ölkəyə. Qayda olaraq qanuni yaşadığınız ölkə üzrə səlahiyyətli konsulluğa müraciət edilir.',
        'Apply at the consulate of the country you will visit; if several, the one where you will spend the longest time; if equal, the first one you will visit. As a rule, apply at the consulate responsible for the country where you legally reside.',
        'Подавайте в консульство страны поездки; если стран несколько — той, где пробудете дольше всего; если сроки равны — первой страны въезда. Как правило, подают в консульство, отвечающее за страну вашего законного проживания.',
        'Ziyaret edeceğiniz ülkenin konsolosluğuna başvurun; birden fazlaysa en uzun kalacağınız ülkeye, süreler eşitse ilk gideceğiniz ülkeye. Kural olarak yasal olarak yaşadığınız ülkeden sorumlu konsolosluğa başvurulur.',
      ),
      officialUrl: EU_APPLY,
      sourceUrl: EU_APPLY,
    },
    {
      title: L('Vaxtında müraciət edin', 'Apply in time', 'Подайте вовремя', 'Zamanında başvurun'),
      text: L(
        'Müraciət səfərin başlamasından ən çox 6 ay əvvəl və qayda olaraq ən gec 15 təqvim günü əvvəl verilir.',
        'Applications are lodged no more than 6 months and, as a rule, no later than 15 calendar days before the start of the trip.',
        'Заявление подают не раньше чем за 6 месяцев и, как правило, не позднее чем за 15 календарных дней до начала поездки.',
        'Başvuru seyahatin başlamasından en fazla 6 ay önce ve kural olarak en geç 15 takvim günü önce yapılır.',
      ),
      officialUrl: null,
      sourceUrl: VISA_CODE,
    },
    {
      title: L(
        'Lazım olsa görüş təyin edin',
        'Book an appointment if required',
        'Запишитесь на приём, если нужно',
        'Gerekirse randevu alın',
      ),
      text: L(
        'Müraciəti vermək üçün görüş tələb oluna bilər. Görüş qayda olaraq istənildiyi tarixdən iki həftə ərzində verilir.',
        'You may need an appointment to lodge the application. As a rule it takes place within two weeks of the request.',
        'Для подачи может понадобиться запись. Как правило, приём назначают в течение двух недель с даты запроса.',
        'Başvuru için randevu gerekebilir. Randevu kural olarak talepten itibaren iki hafta içinde verilir.',
      ),
      officialUrl: null,
      sourceUrl: VISA_CODE,
    },
    {
      title: L(
        'Ərizə formasını doldurub imzalayın',
        'Fill in and sign the application form',
        'Заполните и подпишите анкету',
        'Başvuru formunu doldurup imzalayın',
      ),
      text: L(
        'Hər ərizəçi vahid ərizə formasını (Visa Code, Əlavə I) doldurur və imzalayır. Səyahət sənədinə daxil olan şəxslər ayrıca forma verir. Azyaşlının formasını valideyn və ya qanuni qəyyum imzalayır.',
        'Each applicant fills in and signs the harmonised application form (Visa Code, Annex I). People included in the applicant’s travel document submit a separate form. A minor’s form is signed by a parent or legal guardian.',
        'Каждый заявитель заполняет и подписывает единую анкету (Визовый кодекс, Приложение I). Лица, вписанные в проездной документ, подают отдельную анкету. Анкету несовершеннолетнего подписывает родитель или законный опекун.',
        'Her başvuru sahibi ortak başvuru formunu (Vize Kodu, Ek I) doldurur ve imzalar. Seyahat belgesine kayıtlı kişiler ayrı form verir. Reşit olmayanın formunu ebeveyn veya yasal vasi imzalar.',
      ),
      officialUrl: EU_FORM_PDF,
      sourceUrl: VISA_CODE,
    },
    {
      title: L(
        'Müraciəti şəxsən verin: barmaq izləri və foto',
        'Lodge in person: fingerprints and photo',
        'Подайте лично: отпечатки пальцев и фото',
        'Başvuruyu şahsen yapın: parmak izi ve fotoğraf',
      ),
      text: L(
        'İlk müraciətdə şəxsən gəlirsiniz; 10 barmaq izi və foto götürülür. Əvvəlki müraciətdə barmaq izləri 59 aydan az əvvəl VIS-ə daxil edilibsə, köçürülə bilər. 12 yaşdan kiçik uşaqlar barmaq izi vermir.',
        'For the first application you appear in person; 10 fingerprints and a photo are taken. Fingerprints entered in the VIS less than 59 months earlier can be copied. Children under 12 do not give fingerprints.',
        'При первой подаче нужно прийти лично; снимают 10 отпечатков пальцев и фото. Отпечатки, внесённые в VIS менее 59 месяцев назад, могут быть скопированы. Дети до 12 лет отпечатки не сдают.',
        'İlk başvuruda şahsen gelirsiniz; 10 parmak izi ve fotoğraf alınır. 59 aydan kısa süre önce VIS’e girilen parmak izleri kopyalanabilir. 12 yaş altı çocuklar parmak izi vermez.',
      ),
      officialUrl: null,
      sourceUrl: VISA_CODE,
    },
    {
      title: L(
        'Viza rüsumunu ödəyin',
        'Pay the visa fee',
        'Оплатите визовый сбор',
        'Vize ücretini ödeyin',
      ),
      text: L(
        'Rüsum müraciət verilərkən ödənilir. Viza mərkəzi vasitəsilə müraciət etsəniz, əlavə xidmət haqqı ola bilər. Viza rədd edilsə, rüsum qaytarılmır.',
        'The fee is paid when you lodge the application. An extra service fee may apply if you go through a visa service centre. The fee is not refunded if the visa is refused.',
        'Сбор оплачивается при подаче. При подаче через визовый центр может взиматься дополнительный сервисный сбор. При отказе сбор не возвращается.',
        'Ücret başvuru sırasında ödenir. Vize hizmet merkezi üzerinden başvurursanız ek hizmet ücreti olabilir. Vize reddedilirse ücret iade edilmez.',
      ),
      officialUrl: null,
      sourceUrl: EU_APPLY,
    },
    {
      title: L('Qərarı gözləyin', 'Wait for the decision', 'Дождитесь решения', 'Kararı bekleyin'),
      text: L(
        'Qərar adətən 15 təqvim günü ərzində verilir; əlavə yoxlama lazım olsa, 45 günə qədər uzana bilər. Müraciət rədd edilsə, səbəbi və şikayət qaydası sizə bildirilir.',
        'A decision is usually taken within 15 calendar days; it can be extended up to 45 days if more scrutiny is needed. If refused, you are told why and how to appeal.',
        'Решение обычно принимают в течение 15 календарных дней; при дополнительной проверке — до 45 дней. При отказе сообщают причину и порядок обжалования.',
        'Karar genellikle 15 takvim günü içinde verilir; ek inceleme gerekirse 45 güne kadar uzayabilir. Reddedilirse nedeni ve itiraz yolu size bildirilir.',
      ),
      officialUrl: null,
      sourceUrl: EU_APPLY,
    },
  ],
  mistakes: [
    {
      wrong: L(
        'Səfərə 15 gündən az qalmış müraciət etmək.',
        'Applying less than 15 days before the trip.',
        'Подавать менее чем за 15 дней до поездки.',
        'Seyahate 15 günden az kala başvurmak.',
      ),
      right: L(
        'Ən gec 15 gün, ən tez 6 ay əvvəl müraciət edin; baxılma 45 günə qədər uzana bilər.',
        'Apply no later than 15 days and no earlier than 6 months ahead; processing can take up to 45 days.',
        'Подавайте не позднее чем за 15 дней и не раньше чем за 6 месяцев; рассмотрение может занять до 45 дней.',
        'En geç 15 gün, en erken 6 ay önce başvurun; inceleme 45 güne kadar sürebilir.',
      ),
      sourceUrl: EU_APPLY,
    },
    {
      wrong: L(
        'Yanlış ölkənin konsulluğuna müraciət etmək.',
        'Applying at the wrong country’s consulate.',
        'Подавать в консульство не той страны.',
        'Yanlış ülkenin konsolosluğuna başvurmak.',
      ),
      right: L(
        'Ən uzun qalacağınız ölkəyə, müddətlər bərabərdirsə ilk gedəcəyiniz ölkəyə müraciət edin.',
        'Apply to the country of your longest stay, or the first country you visit if stays are equal.',
        'Подавайте в страну самого долгого пребывания, при равных сроках — в страну первого въезда.',
        'En uzun kalacağınız ülkeye, süreler eşitse ilk gideceğiniz ülkeye başvurun.',
      ),
      sourceUrl: EU_APPLY,
    },
    {
      wrong: L(
        'Tələblərə uyğun olmayan pasportla müraciət etmək.',
        'Applying with a passport that does not meet the rules.',
        'Подавать с паспортом, не соответствующим требованиям.',
        'Şartlara uymayan pasaportla başvurmak.',
      ),
      right: L(
        'Pasport Şengendən çıxış tarixindən ən azı 3 ay sonra da etibarlı olmalı, ən azı 2 boş səhifəsi olmalı və son 10 ildə verilməlidir.',
        'The passport must be valid at least 3 months after you leave the Schengen area, have at least 2 blank pages and have been issued within the previous 10 years.',
        'Паспорт должен действовать не менее 3 месяцев после выезда из Шенгена, иметь минимум 2 чистые страницы и быть выдан в последние 10 лет.',
        'Pasaport Schengen’den çıkıştan en az 3 ay sonrasına kadar geçerli olmalı, en az 2 boş sayfası bulunmalı ve son 10 yıl içinde verilmiş olmalıdır.',
      ),
      sourceUrl: VISA_CODE,
    },
    {
      wrong: L(
        '30 000 avrodan az və ya bütün Şengen zonasını əhatə etməyən sığorta.',
        'Insurance below €30,000 or not valid in the whole Schengen area.',
        'Страховка меньше 30 000 € или не на всю Шенгенскую зону.',
        '30.000 €’dan az veya tüm Schengen bölgesinde geçerli olmayan sigorta.',
      ),
      right: L(
        'Sığorta ən azı 30 000 avro olmalı, bütün üzv dövlətlərdə və bütün səfər müddətində etibarlı olmalıdır.',
        'Cover must be at least €30,000, valid in all Member States and for the whole intended stay.',
        'Покрытие не менее 30 000 €, действует во всех государствах-членах и на весь срок поездки.',
        'Teminat en az 30.000 € olmalı, tüm üye devletlerde ve tüm kalış süresince geçerli olmalıdır.',
      ),
      sourceUrl: VISA_CODE,
    },
    {
      wrong: L(
        'Formanı imzalamamaq və ya bütün ailə üçün bir forma vermək.',
        'Not signing the form, or one form for the whole family.',
        'Не подписать анкету или подать одну анкету на всю семью.',
        'Formu imzalamamak veya tüm aile için tek form vermek.',
      ),
      right: L(
        'Hər ərizəçinin imzalanmış öz forması olmalıdır; azyaşlının formasını valideyn və ya qəyyum imzalayır.',
        'Each applicant needs their own signed form; a parent or guardian signs a minor’s form.',
        'У каждого заявителя — своя подписанная анкета; за несовершеннолетнего подписывает родитель или опекун.',
        'Her başvuru sahibinin imzalı kendi formu olmalı; reşit olmayanın formunu ebeveyn veya vasi imzalar.',
      ),
      sourceUrl: VISA_CODE,
    },
    {
      wrong: L(
        'Formada yanlış və ya natamam məlumat yazmaq.',
        'Giving false or incomplete information on the form.',
        'Указывать в анкете ложные или неполные сведения.',
        'Formda yanlış veya eksik bilgi vermek.',
      ),
      right: L(
        'Yalan məlumat müraciətin rədd edilməsinə və ya verilmiş vizanın ləğvinə səbəb olur. Bütün məlumatları düzgün və tam yazın.',
        'False statements lead to rejection or annulment of a visa already granted. Give correct and complete information.',
        'Ложные сведения ведут к отказу или аннулированию уже выданной визы. Указывайте верные и полные данные.',
        'Yanlış beyan başvurunun reddine veya verilmiş vizenin iptaline yol açar. Doğru ve eksiksiz bilgi verin.',
      ),
      sourceUrl: VISA_CODE,
    },
  ],
  fees: [
    {
      category: L(
        'Azərbaycan vətəndaşları (ərizəçilər)',
        'Applicants from Azerbaijan',
        'Заявители из Азербайджана',
        'Azerbaycan’dan başvuru sahipleri',
      ),
      amountCents: 3500,
      currency: 'EUR',
      processingText: PROCESSING_15_45,
      sourceUrl: EU_APPLY,
    },
    {
      category: L(
        'Böyüklər (ümumi məbləğ)',
        'Adults (general rate)',
        'Взрослые (общий тариф)',
        'Yetişkinler (genel ücret)',
      ),
      amountCents: 9000,
      currency: 'EUR',
      processingText: PROCESSING_15_45,
      sourceUrl: EU_APPLY,
      adminNote:
        'Visa Code 2020 consolidated text says €80, home-affairs page says €90 (current); verify before publishing',
    },
    {
      category: L(
        '6–12 yaşlı uşaqlar (ümumi məbləğ)',
        'Children aged 6–12 (general rate)',
        'Дети 6–12 лет (общий тариф)',
        '6–12 yaş çocuklar (genel ücret)',
      ),
      amountCents: 4500,
      currency: 'EUR',
      processingText: PROCESSING_15_45,
      sourceUrl: EU_APPLY,
    },
    {
      category: L(
        '6 yaşdan kiçik uşaqlar (rüsumdan azad)',
        'Children under 6 (fee waived)',
        'Дети до 6 лет (сбор не взимается)',
        '6 yaş altı çocuklar (ücretten muaf)',
      ),
      amountCents: 0,
      currency: 'EUR',
      processingText: PROCESSING_15_45,
      sourceUrl: VISA_CODE,
    },
    {
      category: L(
        'Viza mərkəzinin xidmət haqqı (mərkəz vasitəsilə müraciətdə)',
        'Visa service centre fee (when applying through one)',
        'Сервисный сбор визового центра (при подаче через центр)',
        'Vize hizmet merkezi ücreti (merkez üzerinden başvuruda)',
      ),
      amountCents: null,
      currency: null,
      processingText: L(
        'Məbləğ ölkəyə görə dəyişir; viza rüsumunun yarısından çox ola bilməz',
        'Amount varies by country; it may not exceed half of the visa fee',
        'Сумма зависит от страны; не может превышать половину визового сбора',
        'Tutar ülkeye göre değişir; vize ücretinin yarısını aşamaz',
      ),
      sourceUrl: VISA_CODE,
    },
  ],
  documents: SCHENGEN_DOCUMENTS,
};

// ---------- Schengen harmonised application form (Visa Code, Annex I) ----------

const S = {
  personal: L('Şəxsi məlumatlar', 'Personal details', 'Личные данные', 'Kişisel bilgiler'),
  document: L('Səyahət sənədi', 'Travel document', 'Проездной документ', 'Seyahat belgesi'),
  euFamily: L(
    'AB/AİZ/İsveçrə vətəndaşının ailə üzvü',
    'Family member of an EU, EEA or CH citizen',
    'Член семьи гражданина ЕС, ЕЭЗ или Швейцарии',
    'AB, AEA veya İsviçre vatandaşının aile üyesi',
  ),
  contact: L(
    'Ünvan, yaşayış və iş',
    'Address, residence and work',
    'Адрес, проживание и работа',
    'Adres, ikamet ve iş',
  ),
  trip: L('Səfər', 'Journey', 'Поездка', 'Seyahat'),
  host: L(
    'Dəvət edən, yaşayış yeri və xərclər',
    'Host, accommodation and costs',
    'Приглашающая сторона, проживание и расходы',
    'Davet eden, konaklama ve masraflar',
  ),
  sign: L(
    'Bəyanatlar və imza',
    'Declarations and signature',
    'Заявления и подпись',
    'Beyanlar ve imza',
  ),
};

const sf = (
  section: L,
  ref: string,
  label: string,
  meaning: L,
  whatToWrite: L,
  sampleValue: string | null,
  tip: L | null = null,
): DraftField => ({
  section,
  fieldRef: ref,
  officialLabel: label,
  meaning,
  whatToWrite,
  sampleValue,
  tip,
  sourceUrl: VISA_CODE,
});

const AS_IN_PASSPORT = L(
  'Səyahət sənədindəki məlumata uyğun yazın (1–3-cü sahələr sənədə uyğun doldurulmalıdır).',
  'Write it as in your travel document (fields 1–3 must match the travel document).',
  'Пишите как в проездном документе (поля 1–3 заполняются по данным документа).',
  'Seyahat belgenizdeki gibi yazın (1–3. alanlar belgeye göre doldurulur).',
);
const NOT_FOR_EU_FAMILY = L(
  'AB, AİZ və ya İsveçrə vətəndaşlarının ailə üzvləri bu sahəni doldurmur (* ilə işarələnib).',
  'Family members of EU, EEA or CH citizens do not fill in this field (marked with *).',
  'Члены семей граждан ЕС, ЕЭЗ или Швейцарии это поле не заполняют (отмечено *).',
  'AB, AEA veya İsviçre vatandaşlarının aile üyeleri bu alanı doldurmaz (* ile işaretli).',
);
const IF_APPLICABLE = L(
  'Yalnız sizə aiddirsə doldurun.',
  'Fill in only if it applies to you.',
  'Заполняйте, только если это к вам относится.',
  'Yalnızca sizin için geçerliyse doldurun.',
);

const schengenForm: DraftForm = {
  code: 'schengen_c',
  sourceUrl: VISA_CODE,
  officialFormUrl: EU_FORM_PDF,
  intro: L(
    'Sahələr və rəsmi adlar Visa Code-un (Reqlament (AT) 810/2009) Əlavə I-dəki vahid ərizə formasından götürülüb. Forma pulsuzdur. Nümunə dəyərlər uydurma şəxs Nümunə Nümunəyevə aiddir, real məlumat deyil.',
    'Fields and official labels are taken from the harmonised application form in Annex I of the Visa Code (Regulation (EC) No 810/2009). The form is free. Sample values belong to the fictional person Nümunə Nümunəyev, not real data.',
    'Поля и официальные названия взяты из единой анкеты в Приложении I Визового кодекса (Регламент (ЕС) № 810/2009). Анкета бесплатна. Примеры относятся к вымышленному лицу Nümunə Nümunəyev, это не реальные данные.',
    'Alanlar ve resmî adlar Vize Kodu’nun (810/2009 sayılı (AT) Tüzük) Ek I’indeki ortak başvuru formundan alınmıştır. Form ücretsizdir. Örnek değerler kurgusal kişi Nümunə Nümunəyev’e aittir, gerçek veri değildir.',
  ),
  fields: withOwnerText([
    sf(
      S.personal,
      '1',
      'Surname (Family name)',
      L('«Soyad».', '"Surname".', '«Фамилия».', '"Soyadı".'),
      AS_IN_PASSPORT,
      'NÜMUNƏYEV',
    ),
    sf(
      S.personal,
      '2',
      'Surname at birth (Former family name(s))',
      L(
        '«Doğulanda soyad (əvvəlki soyad(lar))».',
        '"Surname at birth (former family names)".',
        '«Фамилия при рождении (прежние фамилии)».',
        '"Doğumdaki soyadı (önceki soyadları)".',
      ),
      AS_IN_PASSPORT,
      'NÜMUNƏYEV',
    ),
    sf(
      S.personal,
      '3',
      'First name(s) (Given name(s))',
      L('«Ad(lar)».', '"First names".', '«Имя (имена)».', '"Ad(lar)ı".'),
      AS_IN_PASSPORT,
      'NÜMUNƏ',
    ),
    sf(
      S.personal,
      '4',
      'Date of birth (day-month-year)',
      L(
        '«Doğum tarixi (gün-ay-il)».',
        '"Date of birth (day-month-year)".',
        '«Дата рождения (день-месяц-год)».',
        '"Doğum tarihi (gün-ay-yıl)".',
      ),
      L(
        'Gün-ay-il ardıcıllığı ilə yazın.',
        'Write it in the order day-month-year.',
        'Пишите в порядке день-месяц-год.',
        'Gün-ay-yıl sırasıyla yazın.',
      ),
      '01-01-1990',
    ),
    sf(
      S.personal,
      '5',
      'Place of birth',
      L('«Doğulduğu yer».', '"Place of birth".', '«Место рождения».', '"Doğum yeri".'),
      L(
        'Doğulduğunuz şəhəri və ya yeri yazın.',
        'Enter the town or place where you were born.',
        'Укажите город или место рождения.',
        'Doğduğunuz şehri veya yeri yazın.',
      ),
      'Bakı',
    ),
    sf(
      S.personal,
      '6',
      'Country of birth',
      L('«Doğulduğu ölkə».', '"Country of birth".', '«Страна рождения».', '"Doğum ülkesi".'),
      L(
        'Doğulduğunuz ölkəni yazın.',
        'Enter the country where you were born.',
        'Укажите страну рождения.',
        'Doğduğunuz ülkeyi yazın.',
      ),
      'Azərbaycan',
    ),
    sf(
      S.personal,
      '7',
      'Current nationality / Nationality at birth, if different / Other nationalities',
      L(
        '«Hazırkı vətəndaşlıq / fərqlidirsə, doğulanda vətəndaşlıq / digər vətəndaşlıqlar».',
        '"Current nationality / nationality at birth, if different / other nationalities".',
        '«Нынешнее гражданство / гражданство при рождении, если другое / другие гражданства».',
        '"Mevcut vatandaşlık / farklıysa doğumdaki vatandaşlık / diğer vatandaşlıklar".',
      ),
      L(
        'Hazırkı vətəndaşlığınızı yazın; doğulanda başqa idisə və ya başqa vətəndaşlığınız varsa, onları da göstərin.',
        'Enter your current nationality; also give your nationality at birth if different, and any other nationalities.',
        'Укажите нынешнее гражданство; если при рождении было другое или есть другие гражданства — укажите и их.',
        'Mevcut vatandaşlığınızı yazın; doğumda farklıysa veya başka vatandaşlığınız varsa onları da belirtin.',
      ),
      'Azərbaycan',
    ),
    sf(
      S.personal,
      '8',
      'Sex',
      L(
        '«Cins»: Male / Female.',
        '"Sex": Male / Female.',
        '«Пол»: Male / Female.',
        '"Cinsiyet": Male / Female.',
      ),
      L(
        'Uyğun xananı işarələyin.',
        'Tick the box that applies.',
        'Отметьте нужный вариант.',
        'Uygun kutuyu işaretleyin.',
      ),
      'Male',
    ),
    sf(
      S.personal,
      '9',
      'Civil status',
      L(
        '«Ailə vəziyyəti»: Single, Married, Registered Partnership, Separated, Divorced, Widow(er), Other.',
        '"Civil status": Single, Married, Registered Partnership, Separated, Divorced, Widow(er), Other.',
        '«Семейное положение»: Single, Married, Registered Partnership, Separated, Divorced, Widow(er), Other.',
        '"Medeni durum": Single, Married, Registered Partnership, Separated, Divorced, Widow(er), Other.',
      ),
      L(
        'Uyğun xananı işarələyin; "Other" seçsəniz, izah edin.',
        'Tick the box that applies; if "Other", specify.',
        'Отметьте нужный вариант; при "Other" уточните.',
        'Uygun kutuyu işaretleyin; "Other" ise açıklayın.',
      ),
      'Single',
    ),
    sf(
      S.personal,
      '10',
      'Parental authority (in case of minors) /legal guardian (surname, first name, address, if different from applicant’s, telephone no., e-mail address, and nationality)',
      L(
        '«Valideyn səlahiyyəti (azyaşlılar üçün) / qanuni qəyyum».',
        '"Parental authority (minors) / legal guardian".',
        '«Родительские права (для несовершеннолетних) / законный опекун».',
        '"Velayet (reşit olmayanlar için) / yasal vasi".',
      ),
      L(
        'Yalnız azyaşlı ərizəçi üçün: valideynin və ya qəyyumun soyadı, adı, (fərqlidirsə) ünvanı, telefonu, e-poçtu və vətəndaşlığı.',
        'Only for a minor applicant: the parent’s or guardian’s surname, first name, address (if different), telephone, e-mail and nationality.',
        'Только для несовершеннолетнего: фамилия, имя, адрес (если другой), телефон, e-mail и гражданство родителя или опекуна.',
        'Yalnızca reşit olmayan başvuru sahibi için: ebeveynin veya vasinin soyadı, adı, (farklıysa) adresi, telefonu, e-postası ve vatandaşlığı.',
      ),
      null,
    ),
    sf(
      S.personal,
      '11',
      'National identity number, where applicable',
      L(
        '«Milli şəxsiyyət nömrəsi, tətbiq edilirsə».',
        '"National identity number, where applicable".',
        '«Национальный идентификационный номер, если есть».',
        '"Ulusal kimlik numarası, varsa".',
      ),
      IF_APPLICABLE,
      'XXXXXXX',
    ),
    sf(
      S.document,
      '12',
      'Type of travel document',
      L(
        '«Səyahət sənədinin növü»: Ordinary passport, Diplomatic, Service, Official, Special passport, Other.',
        '"Type of travel document": Ordinary passport, Diplomatic, Service, Official, Special passport, Other.',
        '«Тип проездного документа»: Ordinary passport, Diplomatic, Service, Official, Special passport, Other.',
        '"Seyahat belgesi türü": Ordinary passport, Diplomatic, Service, Official, Special passport, Other.',
      ),
      L(
        'Sənədinizin növünü işarələyin.',
        'Tick the type of your document.',
        'Отметьте тип вашего документа.',
        'Belgenizin türünü işaretleyin.',
      ),
      'Ordinary passport',
    ),
    sf(
      S.document,
      '13',
      'Number of travel document',
      L(
        '«Səyahət sənədinin nömrəsi».',
        '"Number of travel document".',
        '«Номер проездного документа».',
        '"Seyahat belgesi numarası".',
      ),
      L(
        'Pasportdakı nömrəni dəqiq yazın.',
        'Copy the number exactly as in the passport.',
        'Перепишите номер точно как в паспорте.',
        'Numarayı pasaporttaki gibi tam yazın.',
      ),
      'NÜMUNƏ-000',
    ),
    sf(
      S.document,
      '14',
      'Date of issue',
      L('«Verilmə tarixi».', '"Date of issue".', '«Дата выдачи».', '"Veriliş tarihi".'),
      L(
        'Pasportdakı tarixi yazın. Pasport son 10 ildə verilməlidir.',
        'Enter the date from the passport. The passport must have been issued within the previous 10 years.',
        'Укажите дату из паспорта. Паспорт должен быть выдан в последние 10 лет.',
        'Pasaporttaki tarihi yazın. Pasaport son 10 yıl içinde verilmiş olmalıdır.',
      ),
      '01-01-2022',
    ),
    sf(
      S.document,
      '15',
      'Valid until',
      L(
        '«Etibarlıdır (tarixədək)».',
        '"Valid until".',
        '«Действителен до».',
        '"Geçerlilik bitişi".',
      ),
      L(
        'Pasportdakı bitmə tarixini yazın. Şengendən çıxışdan ən azı 3 ay sonra da etibarlı olmalıdır.',
        'Enter the expiry date from the passport. It must be at least 3 months after you leave the Schengen area.',
        'Укажите дату окончания из паспорта. Она должна быть минимум на 3 месяца позже выезда из Шенгена.',
        'Pasaporttaki bitiş tarihini yazın. Schengen’den çıkıştan en az 3 ay sonra olmalıdır.',
      ),
      '01-01-2032',
    ),
    sf(
      S.document,
      '16',
      'Issued by (country)',
      L('«Verən (ölkə)».', '"Issued by (country)".', '«Кем выдан (страна)».', '"Veren (ülke)".'),
      L(
        'Pasportu verən ölkəni yazın.',
        'Enter the country that issued the passport.',
        'Укажите страну, выдавшую паспорт.',
        'Pasaportu veren ülkeyi yazın.',
      ),
      'Azərbaycan',
    ),
    sf(
      S.euFamily,
      '17',
      'Personal data of the family member who is an EU, EEA or CH citizen if applicable',
      L(
        '«AB, AİZ və ya İsveçrə vətəndaşı olan ailə üzvünün şəxsi məlumatları».',
        '"Personal data of the family member who is an EU, EEA or CH citizen".',
        '«Личные данные члена семьи — гражданина ЕС, ЕЭЗ или Швейцарии».',
        '"AB, AEA veya İsviçre vatandaşı aile üyesinin kişisel bilgileri".',
      ),
      L(
        'Yalnız sizə aiddirsə: soyadı, adı, doğum tarixi, vətəndaşlığı, pasport və ya ID kart nömrəsi.',
        'Only if it applies: surname, first name, date of birth, nationality, number of travel document or ID card.',
        'Только если относится к вам: фамилия, имя, дата рождения, гражданство, номер документа или ID-карты.',
        'Yalnızca geçerliyse: soyadı, adı, doğum tarihi, vatandaşlığı, belge veya kimlik kartı numarası.',
      ),
      null,
    ),
    sf(
      S.euFamily,
      '18',
      'Family relationship with an EU, EEA or CH citizen if applicable',
      L(
        '«AB, AİZ və ya İsveçrə vətəndaşı ilə qohumluq»: spouse, child, grandchild, dependent ascendant, Registered Partnership, other.',
        '"Family relationship with an EU, EEA or CH citizen": spouse, child, grandchild, dependent ascendant, Registered Partnership, other.',
        '«Родство с гражданином ЕС, ЕЭЗ или Швейцарии»: spouse, child, grandchild, dependent ascendant, Registered Partnership, other.',
        '"AB, AEA veya İsviçre vatandaşıyla akrabalık": spouse, child, grandchild, dependent ascendant, Registered Partnership, other.',
      ),
      IF_APPLICABLE,
      null,
    ),
    sf(
      S.contact,
      '19',
      'Applicant’s home address and e-mail address / Telephone no.',
      L(
        '«Ərizəçinin ev ünvanı və e-poçtu / telefon».',
        '"Applicant’s home address and e-mail address / telephone".',
        '«Домашний адрес и e-mail заявителя / телефон».',
        '"Başvuru sahibinin ev adresi ve e-postası / telefon".',
      ),
      L(
        'Ev ünvanınızı, e-poçtunuzu və telefon nömrənizi yazın.',
        'Enter your home address, e-mail address and telephone number.',
        'Укажите домашний адрес, e-mail и телефон.',
        'Ev adresinizi, e-postanızı ve telefon numaranızı yazın.',
      ),
      'Nümunə küç. 1, Bakı; numune.numuneyev@example.com; +994 00 000 00 00',
    ),
    sf(
      S.contact,
      '20',
      'Residence in a country other than the country of current nationality',
      L(
        '«Vətəndaşı olduğunuz ölkədən başqa ölkədə yaşayış».',
        '"Residence in a country other than your country of nationality".',
        '«Проживание в стране, отличной от страны гражданства».',
        '"Vatandaşı olduğunuz ülke dışında bir ülkede ikamet".',
      ),
      L(
        '"No" və ya "Yes" işarələyin; "Yes" olarsa, yaşayış icazəsinin nömrəsini və bitmə tarixini yazın.',
        'Tick "No" or "Yes"; if "Yes", give the residence permit number and its expiry date.',
        'Отметьте "No" или "Yes"; при "Yes" укажите номер вида на жительство и срок действия.',
        '"No" veya "Yes" işaretleyin; "Yes" ise oturma izni numarasını ve bitiş tarihini yazın.',
      ),
      'No',
    ),
    sf(
      S.contact,
      '21*',
      'Current occupation',
      L('«Hazırkı peşə».', '"Current occupation".', '«Нынешний род занятий».', '"Mevcut meslek".'),
      L(
        'Hazırkı peşənizi yazın.',
        'Enter your current occupation.',
        'Укажите нынешний род занятий.',
        'Mevcut mesleğinizi yazın.',
      ),
      'Mühəndis / Engineer',
      NOT_FOR_EU_FAMILY,
    ),
    sf(
      S.contact,
      '22*',
      'Employer and employer’s address and telephone number. For students, name and address of educational establishment',
      L(
        '«İşəgötürən, onun ünvanı və telefonu. Tələbələr üçün təhsil müəssisəsinin adı və ünvanı».',
        '"Employer, address and telephone. For students: name and address of the school".',
        '«Работодатель, его адрес и телефон. Для студентов — название и адрес учебного заведения».',
        '"İşveren, adresi ve telefonu. Öğrenciler için okulun adı ve adresi".',
      ),
      L(
        'İşəgötürənin adını, ünvanını və telefonunu yazın; tələbəsinizsə, təhsil müəssisəsini.',
        'Enter your employer’s name, address and telephone; students enter their educational establishment.',
        'Укажите название, адрес и телефон работодателя; студенты — учебное заведение.',
        'İşvereninizin adını, adresini ve telefonunu yazın; öğrenciler okullarını yazar.',
      ),
      'Nümunə MMC, Nümunə küç. 2, Bakı; +994 00 000 00 00',
      NOT_FOR_EU_FAMILY,
    ),
    sf(
      S.trip,
      '23',
      'Purpose(s) of the journey',
      L(
        '«Səfərin məqsədi»: Tourism, Business, Visiting family or friends, Cultural, Sports, Official visit, Medical reasons, Study, Airport transit, Other.',
        '"Purpose of the journey": Tourism, Business, Visiting family or friends, Cultural, Sports, Official visit, Medical reasons, Study, Airport transit, Other.',
        '«Цель поездки»: Tourism, Business, Visiting family or friends, Cultural, Sports, Official visit, Medical reasons, Study, Airport transit, Other.',
        '"Seyahat amacı": Tourism, Business, Visiting family or friends, Cultural, Sports, Official visit, Medical reasons, Study, Airport transit, Other.',
      ),
      L(
        'Səfərinizin məqsədini işarələyin.',
        'Tick the purpose of your journey.',
        'Отметьте цель поездки.',
        'Seyahat amacınızı işaretleyin.',
      ),
      'Tourism',
    ),
    sf(
      S.trip,
      '24',
      'Additional information on purpose of stay',
      L(
        '«Səfərin məqsədi barədə əlavə məlumat».',
        '"Additional information on the purpose of stay".',
        '«Дополнительные сведения о цели пребывания».',
        '"Kalış amacına dair ek bilgi".',
      ),
      IF_APPLICABLE,
      null,
    ),
    sf(
      S.trip,
      '25',
      'Member State of main destination (and other Member States of destination, if applicable)',
      L(
        '«Əsas təyinat üzv dövləti (və digər təyinat dövlətləri)».',
        '"Member State of main destination (and other destinations)".',
        '«Государство основного назначения (и другие государства назначения)».',
        '"Ana varış üye devleti (ve diğer varış devletleri)".',
      ),
      L(
        'Ən uzun qalacağınız ölkəni yazın; digər ölkələri də göstərin. Müraciəti bu ölkənin konsulluğuna verirsiniz.',
        'Enter the country where you will stay longest, and any others. You apply to this country’s consulate.',
        'Укажите страну самого долгого пребывания и другие страны. Подаёте в консульство этой страны.',
        'En uzun kalacağınız ülkeyi ve diğerlerini yazın. Bu ülkenin konsolosluğuna başvurursunuz.',
      ),
      'İtaliya',
    ),
    sf(
      S.trip,
      '26',
      'Member State of first entry',
      L(
        '«İlk giriş üzv dövləti».',
        '"Member State of first entry".',
        '«Государство первого въезда».',
        '"İlk giriş üye devleti".',
      ),
      L(
        'Şengen zonasına ilk daxil olacağınız ölkəni yazın.',
        'Enter the country where you will first enter the Schengen area.',
        'Укажите страну первого въезда в Шенгенскую зону.',
        'Schengen bölgesine ilk gireceğiniz ülkeyi yazın.',
      ),
      'İtaliya',
    ),
    sf(
      S.trip,
      '27',
      'Number of entries requested',
      L(
        '«İstənilən girişlərin sayı»: Single entry, Two entries, Multiple entries.',
        '"Number of entries requested": Single entry, Two entries, Multiple entries.',
        '«Запрашиваемое число въездов»: Single entry, Two entries, Multiple entries.',
        '"Talep edilen giriş sayısı": Single entry, Two entries, Multiple entries.',
      ),
      L(
        'Lazım olan girişlərin sayını işarələyin.',
        'Tick the number of entries you need.',
        'Отметьте нужное число въездов.',
        'İhtiyacınız olan giriş sayısını işaretleyin.',
      ),
      'Single entry',
    ),
    sf(
      S.trip,
      '27',
      'Intended date of arrival of the first intended stay in the Schengen area',
      L(
        '«Şengen zonasına ilk səfərdə nəzərdə tutulan gəliş tarixi».',
        '"Intended date of arrival for the first stay in the Schengen area".',
        '«Планируемая дата прибытия в первую поездку в Шенген».',
        '"Schengen bölgesine ilk kalış için planlanan varış tarihi".',
      ),
      L(
        'Planlaşdırdığınız gəliş tarixini yazın.',
        'Enter your planned arrival date.',
        'Укажите планируемую дату прибытия.',
        'Planladığınız varış tarihini yazın.',
      ),
      '01-07-2027',
    ),
    sf(
      S.trip,
      '27',
      'Intended date of departure from the Schengen area after the first intended stay',
      L(
        '«İlk səfərdən sonra Şengen zonasından nəzərdə tutulan çıxış tarixi».',
        '"Intended date of departure from the Schengen area after the first stay".',
        '«Планируемая дата выезда из Шенгена после первой поездки».',
        '"İlk kalıştan sonra Schengen bölgesinden planlanan ayrılış tarihi".',
      ),
      L(
        'Planlaşdırdığınız çıxış tarixini yazın.',
        'Enter your planned departure date.',
        'Укажите планируемую дату выезда.',
        'Planladığınız ayrılış tarihini yazın.',
      ),
      '10-07-2027',
    ),
    sf(
      S.trip,
      '28',
      'Fingerprints collected previously for the purpose of applying for a Schengen visa',
      L(
        '«Şengen vizası üçün əvvəllər barmaq izi götürülüb».',
        '"Fingerprints collected previously for a Schengen visa".',
        '«Ранее сдавались отпечатки пальцев для шенгенской визы».',
        '"Daha önce Schengen vizesi için parmak izi alındı".',
      ),
      L(
        '"No" və ya "Yes" işarələyin; "Yes" olarsa, bilirsinizsə tarixi və viza stikerinin nömrəsini yazın.',
        'Tick "No" or "Yes"; if "Yes", give the date and the visa sticker number if known.',
        'Отметьте "No" или "Yes"; при "Yes" укажите дату и номер визы, если известны.',
        '"No" veya "Yes" işaretleyin; "Yes" ise biliniyorsa tarihi ve vize etiketi numarasını yazın.',
      ),
      'No',
    ),
    sf(
      S.trip,
      '29',
      'Entry permit for the final country of destination, where applicable',
      L(
        '«Son təyinat ölkəsinə giriş icazəsi, tətbiq edilirsə».',
        '"Entry permit for the final country of destination, where applicable".',
        '«Разрешение на въезд в страну конечного назначения, если нужно».',
        '"Son varış ülkesine giriş izni, varsa".',
      ),
      L(
        'Yalnız sizə aiddirsə: kim tərəfindən verildiyini və etibarlılıq tarixlərini yazın.',
        'Only if it applies: who issued it and its validity dates.',
        'Только если относится к вам: кем выдано и срок действия.',
        'Yalnızca geçerliyse: veren makam ve geçerlilik tarihleri.',
      ),
      null,
    ),
    sf(
      S.host,
      '30*',
      'Surname and first name of the inviting person(s) in the Member State(s). If not applicable, name of hotel(s) or temporary accommodation(s) in the Member State(s)',
      L(
        '«Üzv dövlət(lər)də dəvət edən şəxsin soyadı və adı; yoxdursa, otelin və ya müvəqqəti yaşayış yerinin adı», ünvanı, e-poçtu və telefonu.',
        '"Inviting person(s) in the Member State(s); if none, the hotel or temporary accommodation", with address, e-mail and telephone.',
        '«Приглашающее лицо в государстве(ах)-члене(ах); если нет — отель или временное жильё», с адресом, e-mail и телефоном.',
        '"Üye devlet(ler)deki davet eden kişi; yoksa otel veya geçici konaklama yeri", adres, e-posta ve telefonla.',
      ),
      L(
        'Dəvət edən şəxsi və ya qalacağınız oteli, onun ünvanı, e-poçtu və telefonu ilə yazın.',
        'Enter the inviting person or the hotel where you will stay, with its address, e-mail and telephone.',
        'Укажите приглашающее лицо или отель, его адрес, e-mail и телефон.',
        'Davet eden kişiyi veya kalacağınız oteli adresi, e-postası ve telefonuyla yazın.',
      ),
      'Nümunə Hotel, Via Esempio 1, Roma; hotel@example.com',
      NOT_FOR_EU_FAMILY,
    ),
    sf(
      S.host,
      '31*',
      'Name and address of inviting company/organisation',
      L(
        '«Dəvət edən şirkətin/təşkilatın adı və ünvanı», əlaqə şəxsi və telefon.',
        '"Name and address of the inviting company/organisation", contact person and telephone.',
        '«Название и адрес приглашающей компании/организации», контактное лицо и телефон.',
        '"Davet eden şirketin/kuruluşun adı ve adresi", irtibat kişisi ve telefon.',
      ),
      IF_APPLICABLE,
      null,
      NOT_FOR_EU_FAMILY,
    ),
    sf(
      S.host,
      '32*',
      'Cost of travelling and living during the applicant’s stay is covered',
      L(
        '«Səfər və qalma xərcləri kim tərəfindən ödənilir»: ərizəçinin özü və ya sponsor; ödəniş vasitələri (Cash, Traveller’s cheques, Credit card, Pre-paid accommodation, Pre-paid transport, Other).',
        '"Who covers the cost of travel and stay": the applicant or a sponsor; means of support (Cash, Traveller’s cheques, Credit card, Pre-paid accommodation, Pre-paid transport, Other).',
        '«Кто оплачивает поездку и пребывание»: сам заявитель или спонсор; средства (Cash, Traveller’s cheques, Credit card, Pre-paid accommodation, Pre-paid transport, Other).',
        '"Seyahat ve kalış masraflarını kim karşılıyor": başvuru sahibi veya sponsor; ödeme araçları (Cash, Traveller’s cheques, Credit card, Pre-paid accommodation, Pre-paid transport, Other).',
      ),
      L(
        'Xərcləri kimin ödədiyini və hansı vasitələrlə ödədiyini işarələyin; sponsor varsa, onu göstərin.',
        'Tick who pays and the means of support; if a sponsor pays, specify the sponsor.',
        'Отметьте, кто платит и какими средствами; если спонсор — укажите его.',
        'Kimin ödediğini ve ödeme araçlarını işaretleyin; sponsor varsa belirtin.',
      ),
      'by the applicant himself/herself — Credit card',
      NOT_FOR_EU_FAMILY,
    ),
    sf(
      S.sign,
      '—',
      'I am aware that the visa fee is not refunded if the visa is refused.',
      L(
        '«Viza rədd edilsə, rüsumun qaytarılmadığını bilirəm».',
        '"I know the visa fee is not refunded if the visa is refused".',
        '«Мне известно, что при отказе сбор не возвращается».',
        '"Vize reddedilirse ücretin iade edilmediğini biliyorum".',
      ),
      L('Bəyanatı oxuyun.', 'Read the declaration.', 'Прочитайте заявление.', 'Beyanı okuyun.'),
      null,
    ),
    sf(
      S.sign,
      '—',
      'Applicable in case a multiple-entry visa is applied for: I am aware of the need to have an adequate travel medical insurance for my first stay and any subsequent visits to the territory of Member States.',
      L(
        'Çoxdəfəlik viza üçün: ilk və sonrakı bütün səfərlər üçün tibbi sığortanın lazım olduğunu bilirəm.',
        'For a multiple-entry visa: I know I need adequate travel medical insurance for the first and every later stay.',
        'Для многократной визы: мне известно, что страховка нужна на первую и все последующие поездки.',
        'Çok girişli vize için: ilk ve sonraki tüm kalışlar için sağlık sigortası gerektiğini biliyorum.',
      ),
      L(
        'Çoxdəfəlik viza istəyirsinizsə, bu bəyanatı imzalayırsınız.',
        'If you ask for a multiple-entry visa, you sign this statement.',
        'Если вы просите многократную визу, вы подписываете это заявление.',
        'Çok girişli vize istiyorsanız bu beyanı imzalarsınız.',
      ),
      null,
    ),
    sf(
      S.sign,
      '—',
      'I declare that to the best of my knowledge all particulars supplied by me are correct and complete.',
      L(
        '«Verdiyim bütün məlumatların düzgün və tam olduğunu bəyan edirəm».',
        '"I declare all particulars supplied are correct and complete".',
        '«Заявляю, что все сведения верны и полны».',
        '"Verdiğim tüm bilgilerin doğru ve eksiksiz olduğunu beyan ederim".',
      ),
      L(
        'Yalan məlumat müraciətin rədd edilməsinə, verilmiş vizanın ləğvinə və məsuliyyətə səbəb ola bilər.',
        'False statements lead to rejection or annulment of a visa already granted and may make you liable to prosecution.',
        'Ложные сведения ведут к отказу или аннулированию визы и могут повлечь ответственность.',
        'Yanlış beyan başvurunun reddine, verilmiş vizenin iptaline ve kovuşturmaya yol açabilir.',
      ),
      null,
    ),
    sf(
      S.sign,
      '—',
      'Place and date / Signature (signature of parental authority/legal guardian, if applicable)',
      L(
        '«Yer və tarix / İmza (lazım olsa, valideynin/qəyyumun imzası)».',
        '"Place and date / Signature (parent or guardian, if applicable)".',
        '«Место и дата / Подпись (при необходимости — родителя/опекуна)».',
        '"Yer ve tarih / İmza (gerekirse ebeveyn/vasi imzası)".',
      ),
      L(
        'Yeri və tarixi yazıb imzalayın. Forma imzalanmalıdır; azyaşlı üçün valideyn və ya qəyyum imzalayır.',
        'Enter the place and date and sign. The form must be signed; for a minor, a parent or guardian signs.',
        'Укажите место и дату и подпишите. Анкета должна быть подписана; за несовершеннолетнего — родитель или опекун.',
        'Yeri ve tarihi yazıp imzalayın. Form imzalanmalıdır; reşit olmayan için ebeveyn veya vasi imzalar.',
      ),
      'Bakı, 01-05-2027',
    ),
  ]),
};

// =====================================================================================
// United States — B1/B2 (source unavailable)
// =====================================================================================

const US_UNAVAILABLE = 'travel.state.gov returned HTTP 403 on 25 Dec 2026 (source unavailable)';

const usGuide: DraftGuide = {
  target: { destinationCode: 'US' },
  formCode: 'us_ds160',
  sourceUrl: US_VISITOR,
  feesSourceUrl: null,
  officialApplyUrl: null,
  intro: needsInput(`intro — ${US_UNAVAILABLE}`),
  steps: [
    {
      title: needsInput('steps'),
      text: needsInput(US_UNAVAILABLE),
      officialUrl: null,
      sourceUrl: US_VISITOR,
    },
  ],
  mistakes: [
    {
      wrong: needsInput('common mistakes'),
      right: needsInput(US_UNAVAILABLE),
      sourceUrl: US_VISITOR,
    },
  ],
  fees: [
    {
      category: needsInput('fee category'),
      amountCents: null,
      currency: null,
      processingText: needsInput(US_UNAVAILABLE),
      sourceUrl: US_VISITOR,
    },
  ],
  documents: [
    {
      label: needsInput('documents'),
      description: needsInput(US_UNAVAILABLE),
      required: true,
      sourceUrl: US_VISITOR,
    },
  ],
};

const usForm: DraftForm = {
  code: 'us_ds160',
  sourceUrl: US_VISITOR,
  officialFormUrl: null,
  intro: needsInput(`DS-160 field guidance — ${US_UNAVAILABLE}`),
  fields: [
    {
      section: needsInput('section'),
      fieldRef: '?',
      officialLabel: `${NEEDS}: DS-160 field label`,
      meaning: needsInput(US_UNAVAILABLE),
      whatToWrite: needsInput(US_UNAVAILABLE),
      sampleValue: null,
      tip: null,
      sourceUrl: US_VISITOR,
    },
  ],
};

// =====================================================================================
// Schengen per-country records (national ministry pages, read 26 Dec 2026)
// =====================================================================================

/**
 * National information pages the European Commission links per Schengen state (from
 * EU_APPLY, 25 Dec 2026). France-Visas is a refused application system and is never read.
 */
export const NATIONAL_INFO_PAGES: Record<string, string> = {
  AT: 'https://www.bmeia.gv.at/en/travel-stay/entrance-and-residence-in-austria/visa',
  BE: 'https://dofi.ibz.be/fr/themes/third-country-nationals/court-sejour',
  BG: 'https://www.mfa.bg/en/services-travel/consular-services/travel-bulgaria/visa-bulgaria',
  HR: 'https://mvep.gov.hr/consular-information-107317/general-visa-information-107319/107319',
  CZ: 'https://www.mzv.cz/jnp/en/information_for_aliens/index.html',
  DK: 'https://nyidanmark.dk/da/Du-vil-ans%C3%B8ge/Kort-ophold-(Visum)',
  EE: 'https://vm.ee/en/consular-visa-and-travel-information/visa-information/application-schengen-visa',
  FI: 'https://um.fi/visa-to-visit-finland',
  FR: 'https://www.france-visas.gouv.fr/',
  DE: 'https://www.auswaertiges-amt.de/en/visa-service/visabestimmungen-node',
  GR: 'https://www.mfa.gr/en/visas/',
  HU: 'https://konzinfo.mfa.gov.hu/en',
  IS: 'https://www.government.is/topics/foreign-affairs/visa-to-iceland/',
  IT: 'http://vistoperitalia.esteri.it/',
  LV: 'https://www.mfa.gov.lv/en/consular-information/obtaining-visas',
  LI: 'https://www.llv.li/en/individuals/migration-and-integration/immigration/visa',
  LT: 'https://www.migracija.lt/en/stay-less-than-3-months',
  LU: 'https://guichet.public.lu/en/citoyens/immigration.html',
  MT: 'https://identita.gov.mt/central-visa-unit-sec-page-schengen-visa/',
  NL: 'https://www.rijksoverheid.nl/onderwerpen/immigratie-naar-nederland/vraag-en-antwoord/heb-ik-een-visum-nodig-als-ik-naar-nederland-ga',
  NO: 'https://www.udi.no/',
  PL: 'https://www.msz.gov.pl/en/travel%20to%20poland/entering%20poland/',
  PT: 'https://vistos.mne.gov.pt/',
  RO: 'https://www.mae.ro/en/node/2035',
  SK: 'https://www.mzv.sk/web/en',
  SI: 'https://www.gov.si/en/topics/entry-and-residence/',
  ES: 'https://www.exteriores.gob.es/Consulados/londres/en/ServiciosConsulares/Paginas/Consular/Visados-Schengen.aspx',
  SE: 'https://www.swedenabroad.se/en/about-sweden-non-swedish-citizens/going-to-sweden/visiting-sweden/',
  CH: 'http://www.swiss-visa.ch/',
};

/**
 * National ministry hosts the owner allowed as guide sources (26 Dec 2026). The seed adds them
 * to the admin allowlist (`GuideSourceHost`, kind national_mfa), which the 7-day source watcher
 * reads, so items sourced from them are watched.
 */
export const NATIONAL_SOURCE_HOSTS = [
  'www.bmeia.gv.at',
  'dofi.ibz.be',
  'www.mfa.bg',
  'mvep.gov.hr',
  'www.mzv.cz',
  'nyidanmark.dk',
  'vm.ee',
  'um.fi',
  'www.auswaertiges-amt.de',
  'www.mfa.gr',
  'konzinfo.mfa.gov.hu',
  'www.government.is',
  'vistoperitalia.esteri.it',
  'www.mfa.gov.lv',
  'www.llv.li',
  'www.migracija.lt',
  'guichet.public.lu',
  'identita.gov.mt',
  'www.rijksoverheid.nl',
  'www.udi.no',
  'www.msz.gov.pl',
  'vistos.mne.gov.pt',
  'www.mae.ro',
  'www.mzv.sk',
  'www.gov.si',
  'www.exteriores.gob.es',
  'www.swedenabroad.se',
  'www.swiss-visa.ch',
] as const;

/**
 * The per-country placeholder seeded on 25 Dec 2026, before national sources were allowed.
 * Kept so the seed recognises it as an earlier, untouched version it may replace.
 */
export const legacyCountryGuide = (code: string): DraftGuide => {
  const page = NATIONAL_INFO_PAGES[code] ?? 'none listed';
  const why = `national ministry source needed (Commission lists: ${page})`;
  return {
    target: { destinationCode: code },
    formCode: null,
    sourceUrl: EU_APPLY,
    feesSourceUrl: null,
    officialApplyUrl: null,
    intro: needsInput(`embassy or visa centre — ${why}`),
    steps: [
      {
        title: needsInput('local steps'),
        text: needsInput(why),
        officialUrl: null,
        sourceUrl: EU_APPLY,
      },
    ],
    mistakes: [],
    fees: [
      {
        category: needsInput('local fees (service centre fee, local currency)'),
        amountCents: null,
        currency: null,
        processingText: needsInput(why),
        sourceUrl: EU_APPLY,
      },
    ],
    documents: [
      {
        label: needsInput('extra documents asked by this state'),
        description: needsInput(why),
        required: false,
        sourceUrl: EU_APPLY,
      },
    ],
  };
};

const WHERE_TITLE = L(
  'Azərbaycandan harada müraciət etmək olar',
  'Where to apply from Azerbaijan',
  'Где подавать документы из Азербайджана',
  'Azerbaycan’dan nereye başvurulur',
);
/** None of the national pages read names the Baku embassy or visa centre: always admin input. */
const whereStep = (why: string, sourceUrl: string): DraftStep => ({
  title: WHERE_TITLE,
  text: needsInput(
    `embassy/consulate or official visa centre for residents of Azerbaijan (text and official link only) — ${why}`,
  ),
  officialUrl: null,
  sourceUrl,
});
const NO_BAKU = 'the national page does not name it';

/** Country record whose national page gave no usable facts: every part needs admin input. */
const unavailableGuide = (code: string, why: string): DraftGuide => ({
  target: { destinationCode: code },
  formCode: null,
  sourceUrl: EU_APPLY,
  feesSourceUrl: null,
  officialApplyUrl: null,
  intro: needsInput(`country notes — ${why}`),
  steps: [whereStep(why, EU_APPLY)],
  mistakes: [],
  fees: [
    {
      category: needsInput('country-specific fee notes'),
      amountCents: null,
      currency: null,
      processingText: needsInput(`processing notes — ${why}`),
      sourceUrl: EU_APPLY,
    },
  ],
  documents: [
    {
      label: needsInput('extra documents asked by this state'),
      description: needsInput(why),
      required: false,
      sourceUrl: EU_APPLY,
    },
  ],
});

const ROBOTS = (host: string) =>
  `robots.txt of ${host} disallows automated reading of the listed page (source unavailable, 26 Dec 2026)`;
const REFUSED = (host: string, status: string) =>
  `${host} answered ${status}, also after one retry (source unavailable, 26 Dec 2026)`;

const UNAVAILABLE: Record<string, string> = {
  AT: ROBOTS('www.bmeia.gv.at'),
  BG: 'www.mfa.bg answered with a browser-verification page (source unavailable, 26 Dec 2026)',
  HR: 'the listed mvep.gov.hr page shows Croatian passport information, not visa rules (no visa facts)',
  CZ: 'www.mzv.cz redirects to mzv.gov.cz, which is not an allowed host (source unavailable)',
  DK: REFUSED('nyidanmark.dk', 'HTTP 503'),
  FR: 'France-Visas is off-limits; another official source is needed, e.g. the French embassy in Baku if the owner allows that host',
  DE: 'www.auswaertiges-amt.de answered with a bot-check redirect, which is not worked around (source unavailable)',
  GR: 'the www.mfa.gr visas page is an index without visa rules (no facts)',
  HU: ROBOTS('konzinfo.mfa.gov.hu'),
  IS: ROBOTS('www.government.is'),
  LV: 'www.mfa.gov.lv redirects the listed page to its home page (page moved, source unavailable)',
  LI: 'the www.llv.li page loads its text with JavaScript only (no readable facts)',
  LT: 'www.migracija.lt is a JavaScript application (no readable facts)',
  LU: 'the guichet.public.lu page is an index without visa rules (no facts)',
  MT: 'the identita.gov.mt page gives only general Schengen background (no Malta-specific facts)',
  NL: 'the listed www.rijksoverheid.nl page returns HTTP 404 (source unavailable)',
  NO: 'the www.udi.no home page has no visa rules (no facts)',
  PL: 'www.msz.gov.pl answered with a browser-verification page (source unavailable, 26 Dec 2026)',
  PT: REFUSED('vistos.mne.gov.pt', 'HTTP 403'),
  RO: REFUSED('www.mae.ro', 'HTTP 503'),
  SK: REFUSED('www.mzv.sk', 'HTTP 403'),
  SE: REFUSED('www.swedenabroad.se', 'HTTP 403'),
  CH: 'www.swiss-visa.ch redirects to the online application system, which is not read (source unavailable)',
};

const AZ_FEE = L(
  'Azərbaycan vətəndaşları (AB viza asanlaşdırma sazişi)',
  'Citizens of Azerbaijan (EU visa facilitation agreement)',
  'Граждане Азербайджана (соглашение ЕС об упрощении визового режима)',
  'Azerbaycan vatandaşları (AB vize kolaylaştırma anlaşması)',
);
const TIMING_TITLE = L(
  'Vaxtında müraciət edin',
  'Apply in time',
  'Подайте вовремя',
  'Zamanında başvurun',
);

// ---------- Estonia (vm.ee) ----------

const EE_URL = NATIONAL_INFO_PAGES.EE ?? EU_APPLY;
const eeGuide: DraftGuide = {
  target: { destinationCode: 'EE' },
  formCode: null,
  sourceUrl: EE_URL,
  feesSourceUrl: EE_URL,
  officialApplyUrl: null,
  intro: L(
    'Estoniya əsas səfər ölkənizdirsə, yaşadığınız ölkədəki Estoniya nümayəndəliyinə və ya orada Estoniyanı təmsil edən Şengen ölkəsinin nümayəndəliyinə müraciət edin. Estoniyanın fəxri konsulları viza vermir. Aşağıda yalnız Estoniyanın əlavə tələbləri verilib.',
    'If Estonia is your main destination, apply at the Estonian representation in your country of residence, or at the representation of the Schengen state that represents Estonia there. Estonian honorary consuls cannot issue visas. Only Estonia’s additional requirements are listed here.',
    'Если Эстония — основная страна поездки, подавайте в представительство Эстонии в стране проживания или в представительство страны Шенгена, которая там представляет Эстонию. Почётные консулы Эстонии визы не выдают. Здесь указаны только дополнительные требования Эстонии.',
    'Ana seyahat ülkeniz Estonya ise, yaşadığınız ülkedeki Estonya temsilciliğine veya orada Estonya’yı temsil eden Schengen ülkesinin temsilciliğine başvurun. Estonya fahri konsoloslukları vize veremez. Burada yalnızca Estonya’nın ek koşulları yer alır.',
  ),
  steps: [
    whereStep(NO_BAKU, EE_URL),
    {
      title: L(
        'Növbə alın və şəxsən gəlin',
        'Book an appointment and apply in person',
        'Запишитесь и подайте лично',
        'Randevu alın ve şahsen başvurun',
      ),
      text: L(
        'Ərizə vermək üçün növbə almaq lazımdır; hər ərizəçi, o cümlədən azyaşlılar, ayrıca növbə almalıdır. Bütün ərizələr şəxsən verilir; konsul müsahibə keçirə bilər.',
        'You need an appointment to lodge the application; every applicant, including minors, needs a separate appointment. All applications are submitted in person; the consular officer may interview you.',
        'Для подачи нужна запись; каждому заявителю, включая несовершеннолетних, нужна отдельная запись. Все заявления подаются лично; консул может провести собеседование.',
        'Başvuru için randevu gerekir; reşit olmayanlar dahil her başvuru sahibi ayrı randevu almalıdır. Tüm başvurular şahsen yapılır; konsolosluk görevlisi mülakat yapabilir.',
      ),
      officialUrl: null,
      sourceUrl: EE_URL,
    },
    {
      title: L(
        'Ərizə formasını onlayn doldurun',
        'Fill in the application form online',
        'Заполните анкету онлайн',
        'Başvuru formunu çevrim içi doldurun',
      ),
      text: L(
        'Şengen viza ərizəsi onlayn doldurulur, çap edilir və imzalanır. Azyaşlı üçün formanı valideyn hüququ olan valideyn və ya qəyyum imzalayır.',
        'The Schengen visa application form is filled in online, printed and signed. For a minor, the parent with parental responsibility or the legal guardian signs it.',
        'Анкета на шенгенскую визу заполняется онлайн, распечатывается и подписывается. За несовершеннолетнего подписывает родитель с родительскими правами или законный опекун.',
        'Schengen vize başvuru formu çevrim içi doldurulur, yazdırılır ve imzalanır. Reşit olmayanlar için formu velayet sahibi ebeveyn veya yasal vasi imzalar.',
      ),
      officialUrl: null,
      sourceUrl: EE_URL,
    },
    {
      title: TIMING_TITLE,
      text: L(
        'Ərizəni səfərdən ən azı 15 gün əvvəl, lakin ən tez 6 ay əvvəl verin. Qərar adətən ərizə qəbul edildikdən sonra 15 gün ərzində verilir; ətraflı yoxlama lazım olarsa, 45 günə qədər uzana bilər.',
        'Apply at least 15 days before the trip and no earlier than 6 months before it. A decision is usually taken within 15 days after the application is admissible; it can take up to 45 days if a closer examination is needed.',
        'Подавайте не позднее чем за 15 дней до поездки и не ранее чем за 6 месяцев. Решение обычно принимается в течение 15 дней после приёма заявления; при детальной проверке — до 45 дней.',
        'Seyahatten en az 15 gün, en erken 6 ay önce başvurun. Karar genellikle başvuru kabul edildikten sonra 15 gün içinde verilir; ayrıntılı inceleme gerekirse 45 güne kadar uzayabilir.',
      ),
      officialUrl: null,
      sourceUrl: EE_URL,
    },
    {
      title: L(
        'Bank köçürməsi ilə ödəniş',
        'Paying by bank transfer',
        'Оплата банковским переводом',
        'Banka havalesiyle ödeme',
      ),
      text: L(
        'Estoniya nümayəndəlikləri əvvəlcədən edilmiş bank köçürməsini qəbul edir. Estoniyadan kənar bankdan ödəniş 2 həftəyə qədər çata bilər, ona görə vaxtında ödəyin və ödəniş tapşırığını ərizəyə əlavə edin.',
        'Estonian representations accept bank transfers paid in advance. A payment from a bank outside Estonia may take up to 2 weeks to arrive, so pay in time and attach the payment order to the application.',
        'Представительства Эстонии принимают предварительный банковский перевод. Платёж из банка за пределами Эстонии может идти до 2 недель — платите заранее и приложите платёжное поручение к заявлению.',
        'Estonya temsilcilikleri önceden yapılan banka havalesini kabul eder. Estonya dışındaki bir bankadan ödemenin ulaşması 2 haftayı bulabilir; zamanında ödeyin ve ödeme dekontunu başvuruya ekleyin.',
      ),
      officialUrl: null,
      sourceUrl: EE_URL,
    },
  ],
  mistakes: [
    {
      wrong: L(
        'Ərizəni səfərə 15 gündən az qalmış vermək',
        'Applying less than 15 days before the trip',
        'Подавать менее чем за 15 дней до поездки',
        'Seyahate 15 günden az kala başvurmak',
      ),
      right: L(
        'Ən azı 15 gün əvvəl müraciət edin: bu, ərizənin qəbul edilməsi şərtlərindən biridir.',
        'Apply at least 15 days before: it is one of the conditions for the application to be admissible.',
        'Подавайте минимум за 15 дней: это одно из условий приёма заявления.',
        'En az 15 gün önce başvurun: bu, başvurunun kabul edilebilirlik koşullarından biridir.',
      ),
      sourceUrl: EE_URL,
    },
  ],
  fees: [
    {
      category: AZ_FEE,
      amountCents: 3500,
      currency: 'EUR',
      processingText: L(
        'Adətən 15 gün; ətraflı yoxlamada 45 günə qədər',
        'Usually 15 days; up to 45 days with a closer examination',
        'Обычно 15 дней; при детальной проверке до 45 дней',
        'Genellikle 15 gün; ayrıntılı incelemede 45 güne kadar',
      ),
      sourceUrl: EE_URL,
    },
  ],
  documents: [
    {
      label: L(
        'Kifayət qədər vəsait: Estoniyada hər gün üçün 70 avro',
        'Sufficient means: 70 euros for each day in Estonia',
        'Достаточные средства: 70 евро на каждый день в Эстонии',
        'Yeterli maddi imkân: Estonya’da her gün için 70 avro',
      ),
      description: L(
        'Həm qalacağınız müddət, həm də geri qayıdış üçün vəsaitiniz olduğunu göstərən sənəd.',
        'A document showing you have enough money for the stay and for the return journey.',
        'Документ, подтверждающий наличие средств на время пребывания и на возвращение.',
        'Kalış süresi ve dönüş için yeterli paranız olduğunu gösteren belge.',
      ),
      required: true,
      sourceUrl: EE_URL,
    },
    {
      label: L(
        'Ödəniş tapşırığı (rüsum bank köçürməsi ilə ödənilibsə)',
        'Payment order (if the fee was paid by bank transfer)',
        'Платёжное поручение (если сбор оплачен переводом)',
        'Ödeme dekontu (ücret havaleyle ödendiyse)',
      ),
      description: null,
      required: false,
      sourceUrl: EE_URL,
    },
    {
      label: L(
        'Valideyn icazəsi (azyaşlı hər iki valideynlə səyahət etmirsə)',
        'Parents’ travel authorisation (if a minor is not travelling with both parents)',
        'Разрешение родителей (если ребёнок едет не с обоими родителями)',
        'Ebeveyn izni (reşit olmayan her iki ebeveyniyle seyahat etmiyorsa)',
      ),
      description: L(
        'Azyaşlı bir valideynlə, üçüncü şəxslə və ya tək səyahət edirsə, bir və ya hər iki valideynin icazəsi.',
        'When a minor travels with one parent, with a third person or alone, the authorisation of one or both parents.',
        'Если ребёнок едет с одним родителем, с третьим лицом или один — разрешение одного или обоих родителей.',
        'Reşit olmayan tek ebeveynle, üçüncü bir kişiyle veya yalnız seyahat ediyorsa, bir veya iki ebeveynin izni.',
      ),
      required: false,
      sourceUrl: EE_URL,
    },
  ],
};

// ---------- Finland (um.fi) ----------

const FI_URL = NATIONAL_INFO_PAGES.FI ?? EU_APPLY;
const fiGuide: DraftGuide = {
  target: { destinationCode: 'FI' },
  formCode: null,
  sourceUrl: FI_URL,
  feesSourceUrl: FI_URL,
  officialApplyUrl: null,
  intro: L(
    'Finlandiya əsas səfər ölkənizdirsə, Finlandiya nümayəndəliyinin göstərdiyi viza müraciət mərkəzinə, Finlandiya nümayəndəliyinə və ya Finlandiyanı təmsil edən Şengen ölkəsinin nümayəndəliyinə müraciət edin. Ölkəyə görə sənəd tələbləri finlandvisa.fi saytında dərc olunur. Aşağıda yalnız Finlandiyanın əlavə tələbləri verilib.',
    'If Finland is your main destination, apply at the visa application centre indicated by a Finnish mission, at a Finnish mission, or at the mission of a Schengen state representing Finland. Country-specific document requirements are published on finlandvisa.fi. Only Finland’s additional requirements are listed here.',
    'Если Финляндия — основная страна поездки, подавайте в визовый центр, указанный представительством Финляндии, в представительство Финляндии или в представительство страны Шенгена, представляющей Финляндию. Требования к документам по странам публикуются на finlandvisa.fi. Здесь указаны только дополнительные требования Финляндии.',
    'Ana seyahat ülkeniz Finlandiya ise, bir Finlandiya temsilciliğinin belirttiği vize başvuru merkezine, Finlandiya temsilciliğine veya Finlandiya’yı temsil eden Schengen ülkesinin temsilciliğine başvurun. Ülkeye özel belge koşulları finlandvisa.fi sitesinde yayımlanır. Burada yalnızca Finlandiya’nın ek koşulları yer alır.',
  ),
  steps: [
    whereStep(NO_BAKU, FI_URL),
    {
      title: L(
        'Ərizə formasını doldurun',
        'Fill in the application form',
        'Заполните анкету',
        'Başvuru formunu doldurun',
      ),
      text: L(
        'Formanı finlandvisa.fi saytında doldurun; lazımi sənədləri orada hesaba daxil olmadan yoxlamaq olar. Formanı PDF şəklində əl ilə və ya kompüterdə də doldurmaq olar.',
        'Fill in the form on finlandvisa.fi; you can check the required documents there without logging in. You can also fill in the PDF form by hand or on a computer.',
        'Заполните анкету на finlandvisa.fi; там же можно без входа проверить нужные документы. Анкету в PDF можно заполнить и от руки или на компьютере.',
        'Formu finlandvisa.fi sitesinde doldurun; gerekli belgeleri orada giriş yapmadan kontrol edebilirsiniz. PDF formu elle veya bilgisayarda da doldurabilirsiniz.',
      ),
      officialUrl: null,
      sourceUrl: FI_URL,
    },
    {
      title: TIMING_TITLE,
      text: L(
        'Ərizəni vaxtında verin, lakin səfərdən ən tez 6 ay əvvəl. Maksimum baxılma müddəti 15 gündür; ətraflı yoxlama lazım olarsa, daha uzun çəkə bilər.',
        'Apply well in advance, but no earlier than 6 months before the trip. The maximum processing time is 15 days; it can take longer if a closer assessment is needed.',
        'Подавайте заранее, но не ранее чем за 6 месяцев до поездки. Максимальный срок рассмотрения — 15 дней; при детальной проверке может быть дольше.',
        'Önceden, ancak seyahatten en erken 6 ay önce başvurun. Azami işlem süresi 15 gündür; ayrıntılı değerlendirme gerekirse daha uzun sürebilir.',
      ),
      officialUrl: null,
      sourceUrl: FI_URL,
    },
    {
      title: L(
        'Müsahibəyə hazır olun',
        'Be ready for an interview',
        'Будьте готовы к собеседованию',
        'Mülakata hazır olun',
      ),
      text: L(
        'Nümayəndəlik səfərin məqsədini aydınlaşdırmaq üçün sizi şəxsi müsahibəyə çağıra bilər.',
        'The mission may invite you to a personal interview to find out the purpose of your visit.',
        'Представительство может пригласить вас на собеседование, чтобы уточнить цель поездки.',
        'Temsilcilik, ziyaretinizin amacını öğrenmek için sizi kişisel mülakata çağırabilir.',
      ),
      officialUrl: null,
      sourceUrl: FI_URL,
    },
    {
      title: L(
        'İmtina olarsa: inzibati baxış',
        'If refused: administrative review',
        'При отказе: административный пересмотр',
        'Ret hâlinde: idari inceleme',
      ),
      text: L(
        'İmtina qərarını aldıqdan sonra 30 gün ərzində Xarici İşlər Nazirliyinə fin və ya isveç dilində yazılı inzibati baxış tələbi verə bilərsiniz. Göstərişlər qərara əlavə olunur.',
        'Within 30 days of receiving a refusal you can request an administrative review from the Ministry for Foreign Affairs, in writing in Finnish or Swedish. Instructions are attached to the decision.',
        'В течение 30 дней после получения отказа можно письменно запросить административный пересмотр в МИД на финском или шведском языке. Инструкция прилагается к решению.',
        'Ret kararını aldıktan sonra 30 gün içinde Dışişleri Bakanlığı’ndan Fince veya İsveççe yazılı idari inceleme talep edebilirsiniz. Talimatlar karara eklenir.',
      ),
      officialUrl: null,
      sourceUrl: FI_URL,
    },
  ],
  mistakes: [
    {
      wrong: L(
        'Dəvət məktubunun vizaya zəmanət verdiyini düşünmək',
        'Thinking an invitation guarantees a visa',
        'Считать, что приглашение гарантирует визу',
        'Davetiyenin vizeyi garanti ettiğini düşünmek',
      ),
      right: L(
        'Dəvət viza veriləcəyinə zəmanət vermir; öz maliyyə vəziyyətiniz barədə məlumatı da ərizədə göstərin.',
        'An invitation does not guarantee a visa; also give information on your own financial situation in the application.',
        'Приглашение не гарантирует визу; укажите в заявлении и сведения о своём финансовом положении.',
        'Davetiye vize verileceğini garanti etmez; başvuruda kendi mali durumunuzla ilgili bilgi de verin.',
      ),
      sourceUrl: FI_URL,
    },
  ],
  fees: [
    {
      category: needsInput(
        'visa fee amount for Azerbaijani applicants — the page refers to the um.fi service-fee price list, which was not read; a visa application centre adds a service fee',
      ),
      amountCents: null,
      currency: null,
      processingText: L(
        'Maksimum 15 gün; ətraflı yoxlamada daha uzun',
        'Maximum 15 days; longer with a closer assessment',
        'Максимум 15 дней; при детальной проверке дольше',
        'Azami 15 gün; ayrıntılı değerlendirmede daha uzun',
      ),
      sourceUrl: FI_URL,
    },
    {
      category: L(
        'İnzibati baxış tələbi (imtinadan sonra)',
        'Request for administrative review (after a refusal)',
        'Запрос на административный пересмотр (после отказа)',
        'İdari inceleme talebi (retten sonra)',
      ),
      amountCents: 25500,
      currency: 'EUR',
      processingText: L(
        'Qərarı aldıqdan sonra 30 gün ərzində verilir',
        'Submitted within 30 days of receiving the decision',
        'Подаётся в течение 30 дней после получения решения',
        'Kararın alınmasından sonra 30 gün içinde yapılır',
      ),
      sourceUrl: FI_URL,
    },
  ],
  documents: [
    {
      label: L(
        'Kifayət qədər vəsait: Finlandiyada gündə ən azı 50 avro',
        'Sufficient means: at least 50 euros a day in Finland',
        'Достаточные средства: не менее 50 евро в день в Финляндии',
        'Yeterli maddi imkân: Finlandiya’da günde en az 50 avro',
      ),
      description: null,
      required: true,
      sourceUrl: FI_URL,
    },
    {
      label: L(
        'Sərbəst formada dəvət məktubu (ev sahibi xərcləri ödəmirsə)',
        'Free-form invitation letter (if the host does not pay)',
        'Приглашение в свободной форме (если принимающая сторона не оплачивает поездку)',
        'Serbest biçimli davet mektubu (ev sahibi masrafları ödemiyorsa)',
      ),
      description: L(
        'Ev sahibinin əlaqə məlumatları və dəvət olunanın adı, doğum tarixi, ünvanı, pasport nömrəsi, səfərin məqsədi və müddəti. Şəxsi səfərdə ev sahibinin dost, həyat yoldaşı və ya qohum olduğunu qeyd etmək tövsiyə olunur.',
        'The host’s contact details and the invited person’s name, date of birth, address, passport number, and the purpose and length of the visit. For a private visit it is advisable to say whether the host is a friend, spouse or relative.',
        'Контакты принимающей стороны и имя, дата рождения, адрес, номер паспорта приглашённого, цель и срок поездки. При частном визите желательно указать, кем вам приходится хозяин: друг, супруг(а) или родственник.',
        'Ev sahibinin iletişim bilgileri ve davet edilenin adı, doğum tarihi, adresi, pasaport numarası, ziyaretin amacı ve süresi. Özel ziyarette ev sahibinin arkadaş, eş veya akraba olduğunu belirtmeniz önerilir.',
      ),
      required: false,
      sourceUrl: FI_URL,
    },
    {
      label: L(
        'Sponsorluq forması (ev sahibi xərcləri ödəyirsə)',
        'Proof of sponsorship form (if the host pays)',
        'Форма спонсорства (если принимающая сторона оплачивает поездку)',
        'Sponsorluk formu (ev sahibi masrafları ödüyorsa)',
      ),
      description: L(
        'Notarius yanında imzalanır. Əlavələr: dəvət edənin şəxsiyyət vəsiqəsi və (Finlandiya vətəndaşı deyilsə) yaşayış icazəsinin surəti, əmək müqaviləsi, son 3 ayın maaş vərəqələri və bank çıxarışları, sizi evində qəbul edirsə, mənzilə hüququ təsdiq edən sənəd, qohumluq sübutu və ya əvvəlki görüşlərin sübutu.',
        'Signed before a notary public. Attach copies of: the inviting party’s identity card and residence permit (if not a Finnish citizen), employment contract, last three months’ payslips and bank statements, the right of possession of the dwelling if you stay there, and evidence of family ties or of previous meetings.',
        'Подписывается у нотариуса. Приложите копии: удостоверения личности и вида на жительство приглашающего (если он не гражданин Финляндии), трудового договора, расчётных листков и банковских выписок за последние 3 месяца, документа о праве на жильё (если вы живёте у него), подтверждения родства или прежних встреч.',
        'Noter huzurunda imzalanır. Şunların kopyalarını ekleyin: davet edenin kimlik kartı ve (Fin vatandaşı değilse) oturma izni, iş sözleşmesi, son 3 ayın maaş bordroları ve banka dökümleri, onun evinde kalacaksanız konuta ilişkin hak belgesi, akrabalık ya da önceki görüşmelere dair kanıt.',
      ),
      required: false,
      sourceUrl: FI_URL,
    },
  ],
};

// ---------- Slovenia (gov.si) ----------

const SI_URL = NATIONAL_INFO_PAGES.SI ?? EU_APPLY;
const siGuide: DraftGuide = {
  target: { destinationCode: 'SI' },
  formCode: null,
  sourceUrl: SI_URL,
  feesSourceUrl: SI_URL,
  officialApplyUrl: null,
  intro: L(
    'Sloveniya əsas səfər ölkənizdirsə, yaşadığınız ölkədə Sloveniyanın diplomatik və ya konsulluq nümayəndəliyinə, yaxud Sloveniya ilə təmsilçilik razılaşması olan Şengen ölkəsinə müraciət edin. Fəxri konsulluqlar viza ərizəsi qəbul etmir. Dəqiq sənəd siyahısı nümayəndəliklərin saytlarında dərc olunur. Aşağıda yalnız Sloveniyanın əlavə tələbləri verilib.',
    'If Slovenia is your main destination, apply in your country of residence at a Slovenian diplomatic mission or consular post, or at a Schengen state that has a representation arrangement with Slovenia. Honorary consulates do not accept visa applications. The exact document list is published on the missions’ websites. Only Slovenia’s additional requirements are listed here.',
    'Если Словения — основная страна поездки, подавайте в стране проживания в дипломатическое или консульское представительство Словении либо в страну Шенгена, у которой есть соглашение о представительстве со Словенией. Почётные консульства заявления не принимают. Точный список документов публикуется на сайтах представительств. Здесь указаны только дополнительные требования Словении.',
    'Ana seyahat ülkeniz Slovenya ise, yaşadığınız ülkede Slovenya’nın diplomatik veya konsolosluk temsilciliğine ya da Slovenya ile temsil anlaşması olan Schengen ülkesine başvurun. Fahri konsolosluklar vize başvurusu kabul etmez. Kesin belge listesi temsilciliklerin sitelerinde yayımlanır. Burada yalnızca Slovenya’nın ek koşulları yer alır.',
  ),
  steps: [
    whereStep(NO_BAKU, SI_URL),
    {
      title: L('Şəxsən müraciət edin', 'Apply in person', 'Подайте лично', 'Şahsen başvurun'),
      text: L(
        'Ərizə nümayəndəliyə və ya xarici xidmət təminatçısına şəxsən verilir; on barmaq izi elektron qaydada götürülür. Əvvəlcədən növbə almaq lazım ola bilər. Viza xidmət mərkəzi vasitəsilə müraciətdə əlavə xidmət haqqı tutula bilər.',
        'You apply in person at the mission or through an external service provider; all ten fingerprints are taken electronically. You may have to book an appointment first. An additional fee may apply if you go through a visa service centre.',
        'Заявление подаётся лично в представительство или через внешнего сервис-провайдера; снимаются отпечатки всех десяти пальцев. Может понадобиться предварительная запись. При подаче через визовый сервисный центр может взиматься дополнительный сбор.',
        'Başvuru temsilciliğe veya dış hizmet sağlayıcıya şahsen yapılır; on parmak izi elektronik olarak alınır. Önceden randevu almanız gerekebilir. Vize hizmet merkezi üzerinden başvuruda ek ücret alınabilir.',
      ),
      officialUrl: null,
      sourceUrl: SI_URL,
    },
    {
      title: TIMING_TITLE,
      text: L(
        'Ərizəni səfərdən ən azı 15 gün əvvəl, lakin ən tez 6 ay əvvəl verin. Adi baxılma müddəti 15 gündür; ətraflı yoxlama və ya əlavə sənəd lazım olarsa, 45 günə qədər uzana bilər.',
        'Apply at least 15 days before the trip and no earlier than 6 months before it. The normal processing time is 15 days; it can be extended to 45 days if a closer examination or more documents are needed.',
        'Подавайте не позднее чем за 15 дней до поездки и не ранее чем за 6 месяцев. Обычный срок рассмотрения — 15 дней; при детальной проверке или запросе документов — до 45 дней.',
        'Seyahatten en az 15 gün, en erken 6 ay önce başvurun. Olağan işlem süresi 15 gündür; ayrıntılı inceleme veya ek belge gerekirse 45 güne kadar uzayabilir.',
      ),
      officialUrl: null,
      sourceUrl: SI_URL,
    },
    {
      title: L(
        'İmtina olarsa: şikayət',
        'If refused: appeal',
        'При отказе: обжалование',
        'Ret hâlinde: itiraz',
      ),
      text: L(
        'İmtina, ləğv və ya geri çağırma barədə bildirişi aldıqdan sonra 8 gün ərzində qərarı vermiş səfirliyə/baş konsulluğa sloven dilində yazılı şikayət verə bilərsiniz. Şikayətə baxılarkən yeni viza ərizəsinə baxılmır.',
        'Within 8 days of receiving a refusal, annulment or revocation you can lodge a written appeal in Slovenian at the embassy or consulate general that issued the decision. A new visa application cannot be considered while the appeal is pending.',
        'В течение 8 дней после получения отказа, аннулирования или отзыва визы можно подать письменную жалобу на словенском языке в посольство или генконсульство, принявшее решение. Пока жалоба рассматривается, новое заявление не рассматривается.',
        'Ret, iptal veya geri alma bildirimini aldıktan sonra 8 gün içinde, kararı veren büyükelçiliğe veya başkonsolosluğa Slovence yazılı itiraz yapabilirsiniz. İtiraz sürerken yeni vize başvurusu değerlendirilmez.',
      ),
      officialUrl: null,
      sourceUrl: SI_URL,
    },
  ],
  mistakes: [],
  fees: [
    {
      category: AZ_FEE,
      amountCents: 3500,
      currency: 'EUR',
      processingText: L(
        'Adətən 15 gün; ətraflı yoxlamada 45 günə qədər',
        'Normally 15 days; up to 45 days with a closer examination',
        'Обычно 15 дней; при детальной проверке до 45 дней',
        'Normalde 15 gün; ayrıntılı incelemede 45 güne kadar',
      ),
      sourceUrl: SI_URL,
    },
    {
      category: L(
        'Şikayət üçün konsulluq rüsumu',
        'Consular fee for an appeal',
        'Консульский сбор за обжалование',
        'İtiraz için konsolosluk harcı',
      ),
      amountCents: 15300,
      currency: 'EUR',
      processingText: L(
        'Bildirişdən sonra 8 gün ərzində verilir',
        'Lodged within 8 days of the notification',
        'Подаётся в течение 8 дней после уведомления',
        'Bildirimden sonra 8 gün içinde yapılır',
      ),
      sourceUrl: SI_URL,
    },
  ],
  documents: [
    {
      label: L(
        'Zəmanət məktubu (letter of guarantee) və ya dəvət məktubu',
        'Letter of guarantee or invitation letter',
        'Гарантийное письмо (letter of guarantee) или приглашение',
        'Garanti mektubu (letter of guarantee) veya davet mektubu',
      ),
      description: L(
        'Ev sahibi sizə yaşayış yeri və ya vəsait təmin edirsə, Sloveniyada inzibati vahiddə təsdiqlənmiş və qeydiyyata alınmış zəmanət məktubu lazımdır. Təmin etmirsə, imzalı dəvət məktubu kifayətdir (Əcnəbilər haqqında qanunun 24-cü maddəsinə uyğun, təsdiq tələb olunmur). Sənədlər səfərin məqsədini, müddətini və qalacağınız ünvanı göstərməlidir.',
        'If the host provides accommodation or means, you need a letter of guarantee certified and registered at an administrative unit in Slovenia. If not, a signed invitation letter is enough (content as in Article 24 of the Foreigners Act, no certification needed). The documents must show the purpose, the length of stay and the address where you will stay.',
        'Если принимающая сторона обеспечивает жильё или средства, нужно гарантийное письмо, заверенное и зарегистрированное в административном органе Словении. Если нет — достаточно подписанного приглашения (по статье 24 Закона об иностранцах, без заверения). Документы должны указывать цель, срок пребывания и адрес проживания.',
        'Ev sahibi konaklama veya maddi imkân sağlıyorsa, Slovenya’da bir idari birimde onaylanıp kaydedilmiş garanti mektubu gerekir. Sağlamıyorsa imzalı davet mektubu yeterlidir (Yabancılar Kanunu 24. madde içeriğinde, onay gerekmez). Belgeler ziyaretin amacını, süresini ve kalacağınız adresi göstermelidir.',
      ),
      required: true,
      sourceUrl: SI_URL,
    },
    {
      label: L(
        'Zəmanət verənin sənədləri (istənilə bilər)',
        'Guarantor’s documents (may be requested)',
        'Документы гаранта (могут запросить)',
        'Garantörün belgeleri (istenebilir)',
      ),
      description: L(
        'Şəxsi səfər: son 3 ayın bank çıxarışları; torpaq reyestrindən çıxarış və ya mənzilin alqı-satqı/icarə müqaviləsi. İşgüzar səfər: zəmanət məktubunu yalnız Sloveniyada qeydiyyatlı hüquqi şəxs verir; əvvəlki işgüzar əməkdaşlığın sübutu (fakturalar, gömrük bəyannamələri və s.) və qüvvədə olan müqavilələr.',
        'Private visit: bank statements for the past three months; a land register extract or a purchase or lease contract for the flat. Business visit: only a legal person established in Slovenia may issue the letter; proof of previous business cooperation (invoices, customs declarations, etc.) and valid contracts.',
        'Частный визит: банковские выписки за последние 3 месяца; выписка из земельного реестра или договор купли-продажи/аренды квартиры. Деловой визит: письмо выдаёт только юрлицо, зарегистрированное в Словении; подтверждение прежнего сотрудничества (счета, таможенные декларации и т. п.) и действующие договоры.',
        'Özel ziyaret: son 3 ayın banka dökümleri; tapu sicili özeti veya dairenin satış/kira sözleşmesi. İş ziyareti: mektubu yalnızca Slovenya’da kurulu bir tüzel kişi verebilir; önceki ticari işbirliğinin kanıtı (faturalar, gümrük beyannameleri vb.) ve geçerli sözleşmeler.',
      ),
      required: false,
      sourceUrl: SI_URL,
    },
  ],
};

// ---------- Belgium (dofi.ibz.be) — partial ----------

const BE_URL = NATIONAL_INFO_PAGES.BE ?? EU_APPLY;
const beGuide: DraftGuide = {
  target: { destinationCode: 'BE' },
  formCode: null,
  sourceUrl: BE_URL,
  feesSourceUrl: null,
  officialApplyUrl: null,
  intro: L(
    'Viza ərizəsinə baxacaq Şengen ölkəsini seçmək olmaz: ərizə yeganə və ya əsas səfər ölkəsinin səlahiyyətli konsulluğuna verilir. Aşağıda Belçikaya gəldikdən sonrakı əlavə qaydalar verilib.',
    'You cannot choose which Schengen state examines your application: you apply at the competent consulate of the sole or main destination. Belgium’s additional rules after arrival are listed here.',
    'Нельзя выбрать, какая страна Шенгена рассмотрит заявление: оно подаётся в компетентное консульство единственной или основной страны поездки. Здесь указаны дополнительные правила Бельгии после прибытия.',
    'Başvurunuzu hangi Schengen ülkesinin inceleyeceğini seçemezsiniz: başvuru tek veya ana seyahat ülkesinin yetkili konsolosluğuna yapılır. Burada Belçika’ya varıştan sonraki ek kurallar yer alır.',
  ),
  steps: [
    whereStep(NO_BAKU, BE_URL),
    {
      title: L(
        'Rəsmi sərhəd keçid məntəqəsindən daxil olun',
        'Enter through an official border crossing point',
        'Въезжайте через официальный пункт пропуска',
        'Resmî bir sınır kapısından girin',
      ),
      text: L(
        'Şengen zonasına Belçikadan daxil olursunuzsa, rəsmi keçid məntəqələrindən birindən keçməlisiniz (məsələn, Brüssel-Milli (Zaventem) hava limanı). Bu qaydaya əməl etməyənə 200 avro inzibati cərimə tətbiq oluna bilər.',
        'If Belgium is where you enter the Schengen area, you must use one of the official crossing points (for example Brussels-National (Zaventem) airport). A 200 EUR administrative fine may be imposed if you do not.',
        'Если вы въезжаете в Шенген через Бельгию, нужно пройти через один из официальных пунктов пропуска (например, аэропорт Брюссель-Национальный (Завентем)). За нарушение может быть наложен административный штраф 200 евро.',
        'Schengen bölgesine Belçika’dan giriyorsanız resmî sınır kapılarından birini kullanmalısınız (örneğin Brüksel-Ulusal (Zaventem) havalimanı). Aksi hâlde 200 avro idari para cezası uygulanabilir.',
      ),
      officialUrl: null,
      sourceUrl: BE_URL,
    },
    {
      title: L(
        'Gəlişdən sonra qeydiyyat',
        'Register after arrival',
        'Регистрация после прибытия',
        'Varıştan sonra kayıt',
      ),
      text: L(
        'Qonaqların qeydiyyatı aparılan yerdə (məsələn, oteldə) qalmırsınızsa, Belçikaya girişdən sonra 3 iş günü ərzində qaldığınız yerin bələdiyyəsində qeydiyyatdan keçməlisiniz; sizə gəliş bəyannaməsi (Annex 3) verilir.',
        'If you do not stay in accommodation covered by the traveller-registration rules (such as a hotel), you must register at the municipality where you stay within 3 working days of entering Belgium; you receive an arrival declaration (Annex 3).',
        'Если вы живёте не там, где ведётся регистрация гостей (например, не в гостинице), в течение 3 рабочих дней после въезда в Бельгию нужно зарегистрироваться в коммуне по месту пребывания; вам выдадут декларацию о прибытии (Annex 3).',
        'Konuk kaydı tutulan bir yerde (örneğin otelde) kalmıyorsanız, Belçika’ya girişten sonra 3 iş günü içinde kaldığınız yerin belediyesine kaydolmalısınız; size varış beyanı (Annex 3) verilir.',
      ),
      officialUrl: null,
      sourceUrl: BE_URL,
    },
  ],
  mistakes: [],
  fees: [
    {
      category: needsInput('country-specific fee notes — not stated on the Belgian page read'),
      amountCents: null,
      currency: null,
      processingText: needsInput(
        'processing notes — the page links a separate processing-time page that was not read',
      ),
      sourceUrl: BE_URL,
    },
  ],
  documents: [
    {
      label: needsInput('extra documents asked by Belgium'),
      description: needsInput('not stated on the Belgian page read'),
      required: false,
      sourceUrl: BE_URL,
    },
  ],
};

// ---------- Italy (vistoperitalia.esteri.it) — partial ----------

const IT_URL = 'https://vistoperitalia.esteri.it/';
const itGuide: DraftGuide = {
  target: { destinationCode: 'IT' },
  formCode: null,
  sourceUrl: IT_URL,
  feesSourceUrl: null,
  officialApplyUrl: null,
  intro: L(
    'İtaliya üçün viza lazım olub-olmadığını və lazımi sənədləri İtaliya XİN-in “Il visto per l’Italia” saytında vətəndaşlıq, yaşayış ölkəsi, səfər məqsədi və müddətinə görə öyrənmək olar. Sənədlərin təqdim edilməsi vizanın veriləcəyinə zəmanət vermir.',
    'Italy’s foreign ministry site “Il visto per l’Italia” tells you, by nationality, country of residence, purpose and length of stay, whether you need a visa and which documents to provide. Submitting the documents does not guarantee a visa.',
    'На сайте МИД Италии «Il visto per l’Italia» по гражданству, стране проживания, цели и сроку поездки можно узнать, нужна ли виза и какие документы подать. Подача документов не гарантирует выдачу визы.',
    'İtalya Dışişleri Bakanlığı’nın “Il visto per l’Italia” sitesi; vatandaşlık, ikamet ülkesi, ziyaret amacı ve süresine göre vize gerekip gerekmediğini ve hangi belgelerin verileceğini gösterir. Belgeleri vermek vizeyi garanti etmez.',
  ),
  steps: [
    whereStep(NO_BAKU, IT_URL),
    {
      title: L(
        'Gəlişdən sonra 8 iş günü ərzində bəyan edin',
        'Declare your presence within 8 working days of arrival',
        'Заявите о пребывании в течение 8 рабочих дней',
        'Varıştan sonra 8 iş günü içinde bildirin',
      ),
      text: L(
        'İtaliyaya girişdən sonra 8 iş günü ərzində olduğunuzu bəyan etməli (dichiarazione di presenza) və ya yaşayış icazəsi üçün müraciət etməlisiniz — vizanızın növünə görə göstərilən qaydada.',
        'Within 8 working days of entering Italy you must declare your presence (dichiarazione di presenza) or apply for a residence permit, as indicated for your type of visa.',
        'В течение 8 рабочих дней после въезда в Италию нужно заявить о своём пребывании (dichiarazione di presenza) или подать на вид на жительство — в порядке, указанном для вашего типа визы.',
        'İtalya’ya girişten sonra 8 iş günü içinde varlığınızı bildirmeli (dichiarazione di presenza) veya vize türünüz için belirtilen şekilde oturma izni başvurusu yapmalısınız.',
      ),
      officialUrl: null,
      sourceUrl: IT_URL,
    },
  ],
  mistakes: [
    {
      wrong: L(
        'Gəlişdən sonra olduğunu vaxtında bəyan etməmək',
        'Not declaring your presence in time after arrival',
        'Не заявить о пребывании вовремя после прибытия',
        'Varıştan sonra varlığını zamanında bildirmemek',
      ),
      right: L(
        '8 iş günü ərzində bəyan edin: müddətində bəyan etməyən əcnəbiyə qarşı inzibati qaydada ölkədən çıxarılma qərarı verilə bilər (fors-major halları istisnadır).',
        'Declare within 8 working days: a foreigner who did not declare in time can be given an administrative expulsion order (unless the delay was due to force majeure).',
        'Заявите в течение 8 рабочих дней: иностранцу, не заявившему вовремя, может быть вынесено решение об административном выдворении (кроме форс-мажора).',
        '8 iş günü içinde bildirin: zamanında bildirmeyen yabancı hakkında idari sınır dışı kararı verilebilir (mücbir sebep hariç).',
      ),
      sourceUrl: IT_URL,
    },
  ],
  fees: [
    {
      category: needsInput('country-specific fee notes — not stated on the Italian page read'),
      amountCents: null,
      currency: null,
      processingText: needsInput('processing notes — not stated on the Italian page read'),
      sourceUrl: IT_URL,
    },
  ],
  documents: [
    {
      label: L(
        'Yaşayış vəsaitinin sübutu (İtaliya Daxili İşlər Nazirliyinin cədvəlinə görə)',
        'Proof of means of subsistence (per the Italian Interior Ministry table)',
        'Подтверждение средств к существованию (по таблице МВД Италии)',
        'Geçim kaynaklarının kanıtı (İtalya İçişleri Bakanlığı tablosuna göre)',
      ),
      description: L(
        'Tələb olunan məbləğlər Daxili İşlər Nazirliyinin 1 mart 2000-ci il direktivi ilə müəyyən edilir; cədvəl səfirlikdə/konsulluqda asılır.',
        'The required amounts are set by the Interior Ministry directive of 1 March 2000; the table is displayed at the embassy or consulate.',
        'Требуемые суммы установлены директивой МВД от 1 марта 2000 года; таблица вывешена в посольстве/консульстве.',
        'Gerekli tutarlar İçişleri Bakanlığı’nın 1 Mart 2000 tarihli direktifiyle belirlenir; tablo büyükelçilik/konsoloslukta asılıdır.',
      ),
      required: true,
      sourceUrl: IT_URL,
    },
  ],
};

// ---------- Spain (exteriores.gob.es, Consulate General in London page) — partial ----------

const ES_URL = NATIONAL_INFO_PAGES.ES ?? EU_APPLY;
const ES_LONDON =
  'the only Spanish page read is the Consulate General in London page (for UK residents); a page for applicants in Azerbaijan is needed';
const esGuide: DraftGuide = {
  target: { destinationCode: 'ES' },
  formCode: null,
  sourceUrl: ES_URL,
  feesSourceUrl: ES_URL,
  officialApplyUrl: null,
  intro: needsInput(`country notes — ${ES_LONDON}`),
  steps: [
    whereStep(ES_LONDON, ES_URL),
    {
      title: TIMING_TITLE,
      text: L(
        'Ərizə səfər tarixindən 6 ay ilə 15 gün əvvəl arasında verilir. Qərar üçün qanuni müddət 15 təqvim günüdür; müsahibə və ya əlavə sənəd istənərsə, 45 təqvim gününə qədər uzana bilər.',
        'Applications are submitted between 6 months and 15 days before the travel date. The legal period for a decision is 15 calendar days; it can be extended to 45 calendar days if an interview or more documents are requested.',
        'Заявление подаётся в период от 6 месяцев до 15 дней до даты поездки. Срок принятия решения — 15 календарных дней; при собеседовании или запросе документов — до 45 календарных дней.',
        'Başvuru seyahat tarihinden 6 ay ile 15 gün öncesi arasında yapılır. Karar için yasal süre 15 takvim günüdür; mülakat veya ek belge istenirse 45 takvim gününe kadar uzayabilir.',
      ),
      officialUrl: null,
      sourceUrl: ES_URL,
    },
  ],
  mistakes: [],
  fees: [
    {
      category: AZ_FEE,
      amountCents: null,
      currency: null,
      processingText: L(
        '15 təqvim günü; müsahibə və ya əlavə sənəddə 45 günə qədər',
        '15 calendar days; up to 45 with an interview or more documents',
        '15 календарных дней; до 45 при собеседовании или запросе документов',
        '15 takvim günü; mülakat veya ek belgeyle 45 güne kadar',
      ),
      sourceUrl: ES_URL,
      adminNote:
        'Spanish London page: nationals of Azerbaijan pay a different fee under the visa facilitation agreement, amount not given there (shared guide: €35). Add the amount and the Baku visa centre fee from a page for Azerbaijan.',
    },
  ],
  documents: [
    {
      label: needsInput('extra documents asked by Spain for applicants in Azerbaijan'),
      description: needsInput(ES_LONDON),
      required: false,
      sourceUrl: ES_URL,
    },
  ],
};

const drafted: Record<string, DraftGuide> = {
  EE: eeGuide,
  FI: fiGuide,
  SI: siGuide,
  BE: beGuide,
  IT: itGuide,
  ES: esGuide,
};

const countryGuide = (code: string): DraftGuide =>
  drafted[code] ??
  unavailableGuide(code, UNAVAILABLE[code] ?? `no national source listed for ${code}`);

export const guideDrafts: DraftGuide[] = [
  schengenGuide,
  ukGuide,
  usGuide,
  ...SCHENGEN_STATES.map(countryGuide),
];

export const formDrafts: DraftForm[] = [schengenForm, ukForm, usForm];
