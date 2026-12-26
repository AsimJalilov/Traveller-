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
  sourceUrl: string;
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
  sourceUrl: string;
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
  sourceUrl: string;
}
export interface DraftForm {
  code: 'schengen_c' | 'us_ds160' | 'uk_visitor';
  intro: L;
  officialFormUrl: string | null;
  sourceUrl: string;
  fields: DraftField[];
}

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
  steps: [
    {
      title: L(
        'Viza lazım olub-olmadığını yoxlayın',
        'Check if you need a visa',
        'Проверьте, нужна ли вам виза',
        'Vizeye ihtiyacınız olup olmadığını kontrol edin',
      ),
      text: L(
        'Vətəndaşlığınızdan asılı olaraq ya viza, ya elektron səyahət icazəsi (ETA) lazımdır, ya da heç biri lazım deyil. GOV.UK-dakı "check if you need a visa" alətindən istifadə edin.',
        'Depending on your nationality you need a visa, an electronic travel authorisation (ETA), or neither. Use the "check if you need a visa" tool on GOV.UK.',
        'В зависимости от гражданства нужна виза, электронное разрешение на поездку (ETA) или ни то ни другое. Воспользуйтесь инструментом "check if you need a visa" на GOV.UK.',
        'Vatandaşlığınıza göre vize, elektronik seyahat izni (ETA) gerekir ya da hiçbiri gerekmez. GOV.UK’daki "check if you need a visa" aracını kullanın.',
      ),
      officialUrl: 'https://www.gov.uk/check-uk-visa',
      sourceUrl: UK_GUIDE,
    },
    {
      title: L(
        'İcazə verilən fəaliyyətləri və tələbləri yoxlayın',
        'Check permitted activities and eligibility',
        'Проверьте разрешённые цели и требования',
        'İzin verilen faaliyetleri ve şartları kontrol edin',
      ),
      text: L(
        'Səfərin sonunda ölkəni tərk edəcəyinizi, özünüzü və himayənizdəkiləri təmin edə biləcəyinizi və geri və ya sonrakı səfəri ödəyə biləcəyinizi göstərməlisiniz. Pasport bütün qalma müddəti üçün etibarlı olmalıdır. Qonaq kimi işləmək və dövlət yardımı almaq olmaz.',
        'You must be able to show that you will leave the UK at the end of your visit, that you can support yourself and your dependants, and that you can pay for your return or onward journey. Your passport should be valid for the whole of your stay. Visitors cannot work or claim public funds.',
        'Нужно показать, что вы уедете из страны в конце поездки, сможете обеспечить себя и иждивенцев и оплатить обратную или дальнейшую дорогу. Паспорт должен действовать весь срок пребывания. Гостям нельзя работать и получать государственные пособия.',
        'Ziyaret sonunda ülkeden ayrılacağınızı, kendinizi ve bakmakla yükümlü olduklarınızı geçindirebileceğinizi ve dönüş ya da devam yolculuğunu ödeyebileceğinizi göstermelisiniz. Pasaport tüm kalış süresince geçerli olmalıdır. Ziyaretçiler çalışamaz ve kamu yardımı alamaz.',
      ),
      officialUrl: 'https://www.gov.uk/standard-visitor',
      sourceUrl: UK_GUIDE,
    },
    {
      title: L(
        'Sənədləri və sübutları hazırlayın',
        'Prepare your documents and evidence',
        'Подготовьте документы и подтверждения',
        'Belgelerinizi ve kanıtlarınızı hazırlayın',
      ),
      text: L(
        'İngilis və ya uels dilində olmayan hər sənədin təsdiqlənmiş tərcüməsini əlavə edin. Mümkün olduqda surətlərin yox, orijinal sənədlərin rəqəmsal şəklini çəkin.',
        'Provide a certified translation of any document that is not in English or Welsh. Wherever possible, take digital images of original documents, not copies.',
        'Приложите заверенный перевод каждого документа не на английском или валлийском языке. По возможности фотографируйте оригиналы документов, а не копии.',
        'İngilizce veya Galce olmayan her belgenin onaylı çevirisini ekleyin. Mümkünse kopyaların değil, orijinal belgelerin dijital görüntüsünü alın.',
      ),
      officialUrl: UK_DOCS,
      sourceUrl: UK_DOCS,
    },
    {
      title: L(
        'Onlayn müraciət edin və rüsumu ödəyin',
        'Apply online and pay the fee',
        'Подайте заявку онлайн и оплатите сбор',
        'Çevrim içi başvurun ve ücreti ödeyin',
      ),
      text: L(
        'Ən tez səfərdən 3 ay əvvəl müraciət etmək olar. Formu yadda saxlayıb sonra davam edə bilərsiniz. Ailə üzvləri ilə müraciət edirsinizsə, hər kəsin ayrıca müraciəti və rüsumu olmalıdır.',
        'The earliest you can apply is 3 months before you travel. You can save your form and complete it later. If you apply with family members, each person needs their own application and fee.',
        'Подать заявку можно не раньше чем за 3 месяца до поездки. Анкету можно сохранить и заполнить позже. Если вы подаёте с членами семьи, у каждого должна быть своя заявка и свой сбор.',
        'En erken seyahatten 3 ay önce başvurabilirsiniz. Formu kaydedip daha sonra tamamlayabilirsiniz. Aile üyeleriyle başvuruyorsanız her kişinin kendi başvurusu ve ücreti olmalıdır.',
      ),
      officialUrl: UK_APPLY_PART,
      sourceUrl: UK_GUIDE,
    },
    {
      title: L(
        'Viza müraciət mərkəzində görüşə gedin',
        'Attend your visa application centre appointment',
        'Придите на приём в визовый центр',
        'Vize başvuru merkezindeki randevuya gidin',
      ),
      text: L(
        'Görüşü müraciətin bir hissəsi kimi təyin edirsiniz. Orada pasportla şəxsiyyətinizi təsdiqləyir, barmaq izi və foto verir, sənədləri təqdim edirsiniz. Müraciəti göndərdikdən sonra 240 gün ərzində görüşə getməlisiniz, əks halda yeni müraciət lazım olacaq. Mərkəz başqa ölkədə ola bilər — vaxt ayırın.',
        'You book the appointment as part of your application. There you prove your identity with your passport, give fingerprints and a photo, and provide your documents. You must book and attend within 240 days of submitting your application, or start a new one. The centre could be in another country, so allow time.',
        'Приём назначается в рамках заявки. Там вы подтверждаете личность паспортом, сдаёте отпечатки пальцев и фото и передаёте документы. Записаться и прийти нужно в течение 240 дней после отправки заявки, иначе придётся подавать новую. Центр может быть в другой стране — заложите время.',
        'Randevuyu başvurunun bir parçası olarak alırsınız. Orada pasaportla kimliğinizi kanıtlar, parmak izi ve fotoğraf verir, belgelerinizi sunarsınız. Başvuruyu gönderdikten sonra 240 gün içinde randevu alıp gitmelisiniz, yoksa yeni başvuru gerekir. Merkez başka bir ülkede olabilir, zaman ayırın.',
      ),
      officialUrl: 'https://www.gov.uk/find-a-visa-application-centre',
      sourceUrl: UK_HOW_TO,
    },
    {
      title: L('Qərarı gözləyin', 'Wait for the decision', 'Дождитесь решения', 'Kararı bekleyin'),
      text: L(
        'Onlayn müraciət, şəxsiyyətin təsdiqi və sənədlərdən sonra qərar adətən 3 həftə ərzində verilir. Qərardan əvvəl səyahət bron etməyin və viza təsdiqlənməmiş səfərə çıxmayın.',
        'After you apply online, prove your identity and provide your documents, you usually get a decision within 3 weeks. Do not book travel until you get a decision, and do not travel before your visa is approved.',
        'После онлайн-заявки, подтверждения личности и подачи документов решение обычно принимают в течение 3 недель. Не бронируйте поездку до решения и не выезжайте, пока виза не одобрена.',
        'Çevrim içi başvuru, kimlik doğrulama ve belgelerden sonra karar genellikle 3 hafta içinde verilir. Karar çıkmadan seyahat rezervasyonu yapmayın ve vize onaylanmadan yola çıkmayın.',
      ),
      officialUrl: UK_TIMES,
      sourceUrl: UK_TIMES,
    },
    {
      title: L(
        'eVisa-ya daxil olun',
        'Access your eVisa',
        'Получите доступ к eVisa',
        'eVisa’nıza erişin',
      ),
      text: L(
        'Müraciət uğurlu olsa, eVisa (şəxsiyyətinizin və immiqrasiya statusunuzun rəqəmsal qeydi) alırsınız. Bunun üçün UKVI hesabı yaradın, şəxsiyyətinizi təsdiqləyin və hesabı eVisa ilə əlaqələndirin. Səfərdən əvvəl eVisa məlumatlarının düzgün olduğunu yoxlayın.',
        'If your application is successful you get an eVisa (a digital record of your identity and immigration status). Create a UKVI account, confirm your identity and link the account to your eVisa. Check your eVisa details are correct before you travel.',
        'При одобрении вы получаете eVisa (цифровую запись о личности и иммиграционном статусе). Создайте аккаунт UKVI, подтвердите личность и привяжите аккаунт к eVisa. Перед поездкой проверьте, что данные eVisa верны.',
        'Başvurunuz olumlu sonuçlanırsa eVisa (kimliğinizin ve göçmenlik statünüzün dijital kaydı) alırsınız. Bir UKVI hesabı oluşturun, kimliğinizi doğrulayın ve hesabı eVisa’nıza bağlayın. Seyahatten önce eVisa bilgilerinizin doğru olduğunu kontrol edin.',
      ),
      officialUrl: 'https://www.gov.uk/evisa',
      sourceUrl: UK_GUIDE,
    },
  ],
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
    },
  ],
  documents: [
    {
      label: L(
        'Pasport və ya səyahət sənədi — bütün qalma müddəti üçün etibarlı',
        'Passport or travel document valid for the whole of your stay',
        'Паспорт или проездной документ, действующий весь срок пребывания',
        'Tüm kalış süresince geçerli pasaport veya seyahat belgesi',
      ),
      description: L(
        'Görüşdə şəxsiyyəti təsdiqləmək üçün də lazımdır; pasport həmin gün geri qaytarılır.',
        'Also needed to prove your identity at the appointment; you get it back the same day.',
        'Нужен и для подтверждения личности на приёме; паспорт возвращают в тот же день.',
        'Randevuda kimliğinizi kanıtlamak için de gerekir; pasaport aynı gün iade edilir.',
      ),
      required: true,
      sourceUrl: UK_GUIDE,
    },
    {
      label: L(
        'İş və ya təhsil yerindən məktub',
        'Letter from your employer or education provider',
        'Письмо с места работы или учёбы',
        'İşveren veya eğitim kurumundan yazı',
      ),
      description: L(
        'İşəgötürənin blankında vəzifə, maaş və iş stajı; və ya təhsil müəssisəsinin blankında qeydiyyat və məzuniyyət təsdiqi.',
        'On company headed paper with your role, salary and length of employment; or from your education provider confirming enrolment and leave of absence.',
        'На фирменном бланке с должностью, зарплатой и стажем; или от учебного заведения с подтверждением зачисления и отпуска.',
        'Şirket antetli kâğıdında görev, maaş ve çalışma süresi; ya da eğitim kurumundan kayıt ve izin onayı.',
      ),
      required: false,
      sourceUrl: UK_DOCS,
    },
    {
      label: L('Maliyyə sənədləri', 'Financial documents', 'Финансовые документы', 'Mali belgeler'),
      description: L(
        'Vəsaitə çıxışınızı və onun mənbəyini aydın göstərən bank çıxarışları və ya gəlir sübutu.',
        'Bank statements or proof of earnings that clearly show you have access to the funds and where they come from.',
        'Банковские выписки или подтверждение дохода, ясно показывающие доступ к средствам и их происхождение.',
        'Paraya erişiminizi ve kaynağını açıkça gösteren banka dökümleri veya gelir kanıtı.',
      ),
      required: false,
      sourceUrl: UK_DOCS,
    },
    {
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
    {
      label: L(
        'İngilis/uels dilində olmayan sənədlərin təsdiqlənmiş tərcüməsi',
        'Certified translations of documents not in English or Welsh',
        'Заверенные переводы документов не на английском или валлийском',
        'İngilizce veya Galce olmayan belgelerin onaylı çevirileri',
      ),
      description: null,
      required: true,
      sourceUrl: UK_GUIDE,
    },
    {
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
  ],
};

const ukSecInfo = L(
  'Onlayn müraciətdə soruşulan məlumat',
  'Information asked in the online application',
  'Сведения, которые спрашивают в онлайн-заявке',
  'Çevrim içi başvuruda sorulan bilgiler',
);
const ukSecMaybe = L(
  'Vəziyyətinizdən asılı olaraq',
  'Depending on your circumstances',
  'В зависимости от обстоятельств',
  'Durumunuza bağlı olarak',
);

const ukField = (
  section: L,
  ref: string,
  label: string,
  meaning: L,
  whatToWrite: L,
  sampleValue: string | null,
): DraftField => ({
  section,
  fieldRef: ref,
  officialLabel: label,
  meaning,
  whatToWrite,
  sampleValue,
  tip: null,
  sourceUrl: UK_GUIDE,
});

const ukForm: DraftForm = {
  code: 'uk_visitor',
  sourceUrl: UK_GUIDE,
  officialFormUrl: UK_APPLY_PART,
  intro: L(
    'GOV.UK onlayn formanın hər sahəsini təsvir etmir; aşağıdakılar GOV.UK-nın "müraciətdə verməli olduğunuz məlumat" siyahısıdır (rəsmi ingiliscə ifadə ilə). Nümunə dəyərlər uydurma şəxs Nümunə Nümunəyevə aiddir.',
    'GOV.UK does not describe every field of the online form; below is GOV.UK’s list of the information you must give in your application (in its official English wording). Sample values belong to the fictional person Nümunə Nümunəyev.',
    'GOV.UK не описывает каждое поле онлайн-анкеты; ниже — список GOV.UK со сведениями, которые нужно указать в заявке (в официальной английской формулировке). Примеры относятся к вымышленному лицу Nümunə Nümunəyev.',
    'GOV.UK çevrim içi formun her alanını açıklamaz; aşağıda GOV.UK’nın başvuruda vermeniz gereken bilgiler listesi (resmî İngilizce ifadesiyle) yer alır. Örnek değerler kurgusal kişi Nümunə Nümunəyev’e aittir.',
  ),
  fields: [
    ukField(
      ukSecInfo,
      '1',
      'the dates you’re planning to travel to the UK',
      L(
        'Böyük Britaniyaya səfər tarixləriniz.',
        'The dates of your planned trip to the UK.',
        'Даты планируемой поездки в Великобританию.',
        'Birleşik Krallık’a planladığınız seyahat tarihleri.',
      ),
      L(
        'Planlaşdırdığınız gəliş və gediş tarixlərini yazın. Ən tez səfərdən 3 ay əvvəl müraciət etmək olar.',
        'Enter the arrival and departure dates you plan. The earliest you can apply is 3 months before you travel.',
        'Укажите планируемые даты приезда и отъезда. Подать заявку можно не раньше чем за 3 месяца.',
        'Planladığınız geliş ve dönüş tarihlerini yazın. En erken seyahatten 3 ay önce başvurulabilir.',
      ),
      '01-07-2027 — 10-07-2027',
    ),
    ukField(
      ukSecInfo,
      '2',
      'where you’ll be staying during your visit',
      L(
        'Səfər zamanı qalacağınız yer.',
        'Where you will stay during the visit.',
        'Где вы будете жить во время поездки.',
        'Ziyaret sırasında kalacağınız yer.',
      ),
      L(
        'Qalacağınız yerin adını və ünvanını yazın.',
        'Enter the name and address of the place you will stay.',
        'Укажите название и адрес места проживания.',
        'Kalacağınız yerin adını ve adresini yazın.',
      ),
      'Nümunə Hotel, 1 Example Street, London',
    ),
    ukField(
      ukSecInfo,
      '3',
      'how much you think your trip will cost',
      L(
        'Səfərin təxmini ümumi dəyəri.',
        'Your estimate of the total trip cost.',
        'Примерная стоимость поездки.',
        'Seyahatin tahmini toplam maliyeti.',
      ),
      L(
        'Səfərin sizcə nə qədər tutacağını yazın.',
        'Enter how much you think the trip will cost.',
        'Укажите, сколько, по-вашему, будет стоить поездка.',
        'Seyahatin size göre ne kadar tutacağını yazın.',
      ),
      '1500 GBP',
    ),
    ukField(
      ukSecInfo,
      '4',
      'your current home address and how long you’ve lived there',
      L(
        'Hazırkı ev ünvanınız və orada nə qədər yaşadığınız.',
        'Your current home address and how long you have lived there.',
        'Текущий домашний адрес и как долго вы там живёте.',
        'Şu anki ev adresiniz ve orada ne kadar süredir yaşadığınız.',
      ),
      L(
        'Tam ünvanı və orada yaşadığınız müddəti yazın.',
        'Enter the full address and how long you have lived there.',
        'Укажите полный адрес и срок проживания.',
        'Tam adresi ve orada yaşadığınız süreyi yazın.',
      ),
      'Nümunə küç. 1, Bakı — 5 il',
    ),
    ukField(
      ukSecInfo,
      '5',
      'your parents’ names and dates of birth (if known)',
      L(
        'Valideynlərinizin adları və doğum tarixləri (bilinirsə).',
        'Your parents’ names and dates of birth (if known).',
        'Имена и даты рождения родителей (если известны).',
        'Ebeveynlerinizin adları ve doğum tarihleri (biliniyorsa).',
      ),
      L(
        'Bildiyiniz qədər yazın.',
        'Enter them as far as you know them.',
        'Укажите, насколько они вам известны.',
        'Bildiğiniz kadarıyla yazın.',
      ),
      'Nümunə Nümunəyev 01-01-1960; Nümunə Nümunəyeva 01-01-1962',
    ),
    ukField(
      ukSecInfo,
      '6',
      'how much you earn in a year (if you have an income)',
      L(
        'İllik gəliriniz (gəliriniz varsa).',
        'Your yearly income (if you have one).',
        'Ваш годовой доход (если есть).',
        'Yıllık geliriniz (varsa).',
      ),
      L(
        'Bir ildə nə qədər qazandığınızı yazın.',
        'Enter how much you earn in a year.',
        'Укажите, сколько вы зарабатываете в год.',
        'Bir yılda ne kadar kazandığınızı yazın.',
      ),
      '24000 AZN',
    ),
    ukField(
      ukSecInfo,
      '7',
      'details of any criminal, civil or immigration offences you may have committed',
      L(
        'Törətmiş ola biləcəyiniz cinayət, mülki və ya immiqrasiya pozuntuları.',
        'Any criminal, civil or immigration offences you may have committed.',
        'Уголовные, гражданские или иммиграционные нарушения, если были.',
        'İşlemiş olabileceğiniz cezai, hukuki veya göçmenlik ihlalleri.',
      ),
      L(
        'Varsa, təfərrüatları yazın.',
        'If there are any, give the details.',
        'Если были, укажите подробности.',
        'Varsa ayrıntıları yazın.',
      ),
      'Yoxdur / None',
    ),
    ukField(
      ukSecMaybe,
      '8',
      'details of your travel history for the past 10 years',
      L(
        'Son 10 ildə səyahət tarixçəniz.',
        'Your travel history for the past 10 years.',
        'История поездок за последние 10 лет.',
        'Son 10 yıldaki seyahat geçmişiniz.',
      ),
      L(
        'Soruşulduqda, son 10 ildəki səfərləri yazın.',
        'If asked, enter your trips of the past 10 years.',
        'Если спрашивают, укажите поездки за 10 лет.',
        'Sorulursa son 10 yıldaki seyahatleri yazın.',
      ),
      'Türkiyə 2024; Gürcüstan 2025',
    ),
    ukField(
      ukSecMaybe,
      '9',
      'your employer’s address and telephone number',
      L(
        'İşəgötürənin ünvanı və telefon nömrəsi.',
        'Your employer’s address and telephone number.',
        'Адрес и телефон работодателя.',
        'İşvereninizin adresi ve telefon numarası.',
      ),
      L(
        'Soruşulduqda yazın.',
        'Enter them if asked.',
        'Укажите, если спрашивают.',
        'Sorulursa yazın.',
      ),
      'Nümunə MMC, Nümunə küç. 2, Bakı; +994 00 000 00 00',
    ),
    ukField(
      ukSecMaybe,
      '10',
      'your partner’s name, date of birth and passport number',
      L(
        'Həyat yoldaşınızın/partnyorunuzun adı, doğum tarixi və pasport nömrəsi.',
        'Your partner’s name, date of birth and passport number.',
        'Имя, дата рождения и номер паспорта партнёра.',
        'Eşinizin/partnerinizin adı, doğum tarihi ve pasaport numarası.',
      ),
      L(
        'Soruşulduqda yazın.',
        'Enter them if asked.',
        'Укажите, если спрашивают.',
        'Sorulursa yazın.',
      ),
      'Nümunə Nümunəyeva, 01-01-1992, NÜMUNƏ-000',
    ),
    ukField(
      ukSecMaybe,
      '11',
      'the name and address of anyone paying for your trip',
      L(
        'Səfəri ödəyən şəxsin adı və ünvanı.',
        'The name and address of anyone paying for your trip.',
        'Имя и адрес того, кто оплачивает поездку.',
        'Seyahatinizi ödeyen kişinin adı ve adresi.',
      ),
      L(
        'Səfəri başqası ödəyirsə yazın.',
        'Enter this if someone else pays for the trip.',
        'Укажите, если поездку оплачивает другой человек.',
        'Seyahati başkası ödüyorsa yazın.',
      ),
      null,
    ),
    ukField(
      ukSecMaybe,
      '12',
      'the name, address and passport number of any family members you have in the UK',
      L(
        'Böyük Britaniyadakı ailə üzvlərinizin adı, ünvanı və pasport nömrəsi.',
        'The name, address and passport number of family members in the UK.',
        'Имя, адрес и номер паспорта родственников в Великобритании.',
        'Birleşik Krallık’taki aile üyelerinizin adı, adresi ve pasaport numarası.',
      ),
      L('Varsa yazın.', 'Enter them if you have any.', 'Укажите, если есть.', 'Varsa yazın.'),
      'Yoxdur / None',
    ),
  ],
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
  documents: [
    {
      label: L('Etibarlı pasport', 'Valid passport', 'Действующий паспорт', 'Geçerli pasaport'),
      description: L(
        'Şengendən çıxış tarixindən ən azı 3 ay sonra da etibarlı, ən azı 2 boş səhifə, son 10 ildə verilmiş.',
        'Valid at least 3 months after you leave the Schengen area, at least 2 blank pages, issued within the previous 10 years.',
        'Действует не менее 3 месяцев после выезда из Шенгена, минимум 2 чистые страницы, выдан в последние 10 лет.',
        'Schengen’den çıkıştan en az 3 ay sonrasına kadar geçerli, en az 2 boş sayfa, son 10 yılda verilmiş.',
      ),
      required: true,
      sourceUrl: VISA_CODE,
    },
    {
      label: L(
        'Doldurulmuş və imzalanmış ərizə forması',
        'Completed and signed application form',
        'Заполненная и подписанная анкета',
        'Doldurulmuş ve imzalanmış başvuru formu',
      ),
      description: null,
      required: true,
      sourceUrl: VISA_CODE,
    },
    {
      label: L(
        'ICAO standartlarına uyğun foto',
        'Photo meeting ICAO standards',
        'Фото по стандартам ICAO',
        'ICAO standartlarına uygun fotoğraf',
      ),
      description: null,
      required: true,
      sourceUrl: EU_APPLY,
    },
    {
      label: L(
        'Səyahət tibbi sığortası (ən azı 30 000 €)',
        'Travel medical insurance (at least €30,000)',
        'Медицинская страховка для поездки (не менее 30 000 €)',
        'Seyahat sağlık sigortası (en az 30.000 €)',
      ),
      description: L(
        'Təcili tibbi yardım, xəstəxana müalicəsi və tibbi səbəbdən (o cümlədən ölüm halında) vətənə qaytarılmanı əhatə etməli; bütün üzv dövlətlərdə və bütün səfər müddətində etibarlı olmalıdır.',
        'Must cover urgent medical care, emergency hospital treatment and repatriation for medical reasons (including death); valid in all Member States for the whole stay.',
        'Должна покрывать неотложную помощь, экстренную госпитализацию и репатриацию по медицинским причинам (включая смерть); действует во всех государствах-членах на весь срок.',
        'Acil tıbbi bakım, acil hastane tedavisi ve tıbbi nedenle (ölüm dahil) ülkeye geri dönüşü kapsamalı; tüm üye devletlerde ve tüm kalış süresince geçerli olmalıdır.',
      ),
      required: true,
      sourceUrl: VISA_CODE,
    },
    {
      label: L(
        'Səfərin məqsədini göstərən sənədlər',
        'Documents showing the purpose of the journey',
        'Документы о цели поездки',
        'Seyahat amacını gösteren belgeler',
      ),
      description: L(
        'Turizm üçün: təşkil olunmuş tur bronu və ya səfər planını göstərən digər sənəd.',
        'For tourism: confirmation of an organised trip booking or another document showing your travel plans.',
        'Для туризма: подтверждение брони тура или другой документ о планах поездки.',
        'Turizm için: organize tur rezervasyonu veya seyahat planını gösteren başka bir belge.',
      ),
      required: true,
      sourceUrl: VISA_CODE,
    },
    {
      label: L(
        'Yaşayış yeri ilə bağlı sənədlər',
        'Documents about accommodation',
        'Документы о проживании',
        'Konaklama belgeleri',
      ),
      description: L(
        'Ev sahibinin dəvəti və ya qalacağınız müəssisədən sənəd; ya da yaşayışı ödəmək üçün kifayət qədər vəsaitin sübutu.',
        'An invitation from your host or a document from the place you will stay; or proof of enough means to pay for accommodation.',
        'Приглашение от принимающей стороны или документ от места проживания; либо подтверждение средств на проживание.',
        'Ev sahibinin daveti veya kalacağınız yerden belge; ya da konaklamayı karşılayacak yeterli paranın kanıtı.',
      ),
      required: true,
      sourceUrl: VISA_CODE,
    },
    {
      label: L(
        'Kifayət qədər vəsaitin sübutu',
        'Proof of sufficient means of subsistence',
        'Подтверждение достаточных средств',
        'Yeterli geçim parasının kanıtı',
      ),
      description: L(
        'Həm qalma müddəti, həm də geri qayıtmaq üçün.',
        'For the whole stay and for the return journey.',
        'На весь срок пребывания и на обратную дорогу.',
        'Tüm kalış süresi ve dönüş yolculuğu için.',
      ),
      required: true,
      sourceUrl: VISA_CODE,
    },
    {
      label: L(
        'Geri qayıtmaq niyyətini göstərən sənədlər',
        'Documents showing you intend to return',
        'Документы о намерении вернуться',
        'Geri dönme niyetinizi gösteren belgeler',
      ),
      description: L(
        'Məsələn: gediş-dönüş bilet bronu, yaşadığınız ölkədə maliyyə vəsaiti, iş sübutu, daşınmaz əmlak, ailə bağları və peşə statusu.',
        'For example: a return ticket reservation, financial means in your country of residence, proof of employment, real estate, family ties and professional status.',
        'Например: бронь билета туда и обратно, средства в стране проживания, подтверждение работы, недвижимость, семейные связи и профессиональный статус.',
        'Örneğin: gidiş-dönüş bilet rezervasyonu, ikamet ülkenizdeki mali imkânlar, iş kanıtı, taşınmaz mülk, aile bağları ve mesleki durum.',
      ),
      required: true,
      sourceUrl: VISA_CODE,
    },
    {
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
  ],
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
  fields: [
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
  ],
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
