/**
 * 2027 holiday periods (AZ), drafted on 28 Dec 2026 by the developer agent from official pages
 * only. DRAFTS: hidden from users until an admin checks them against the official text, adds the
 * transferred rest days from the Cabinet of Ministers' 2027 day-transfer decision and publishes.
 *
 * Sources read:
 * - Labour Code, art. 105 (extract on the President's site and on the Cabinet's site): fixed
 *   holidays and which of them are non-working days (part 2), part 5 (a holiday on a weekend
 *   moves that rest day to the next working day) and part 7 (the Cabinet may move days).
 * - Cabinet of Ministers decision No. 418 of 16 Dec 2026 "2027-ci il üçün Ramazan, Novruz və
 *   Qurban bayramları günlərinin müəyyən edilməsi haqqında": Ramazan 9–10 March, Novruz
 *   20–24 March, Qurban 16–17 May 2027.
 * - Not found: the Cabinet's 2027 decision on moving working / rest days (nk.gov.az documents
 *   up to No. 9985 checked on 28 Dec 2026). So no transferred rest days are entered.
 * - e-qanun.az (Labour Code full text): the API answered with the code's metadata, the text file
 *   itself returned 403 to the agent; not used.
 *
 * Only Labour Code days that are non-working (art. 105.2) are entered; days that are holidays
 * but working days (Dövlət Suverenliyi Günü, Müstəqilliyin Bərpası Günü, Konstitusiya Günü,
 * Milli Dirçəliş Günü) are left out, as they are not rest days.
 */
import type { HolidayKind } from '@travelapp/core';

export const HOLIDAY_DRAFT_DATE = new Date('2026-12-28T00:00:00Z');

const LABOUR_CODE_PRESIDENT = 'https://president.az/az/pages/view/azerbaijan/holidays';
const LABOUR_CODE_CABINET = 'https://nk.gov.az/az/azerbaycan/bayramlar';
const DECISION_418 =
  'https://nk.gov.az/az/senedler/qerarlar/2027-ci-il-ucun-ramazan-novruz-ve-qurban-bayramlar-9947';
const DECISION_418_PDF = 'https://nk.gov.az/uploads/doc/docs/6b226f97ae739.pdf';

const COMMON_NOTE =
  'Draft by draft-agent (28 Dec 2026) from official pages; check against the official text before publishing. ' +
  'Transferred rest days: none entered — the Cabinet of Ministers decision moving 2027 working / rest days was not ' +
  'published yet (nk.gov.az checked 28 Dec 2026). Enter them from that decision. ' +
  'Before publishing, add president.az and nk.gov.az to Admin → Mənbələr (official hosts), otherwise publishing ' +
  'stops with "source not allowed".';
const WEEKEND_NOTE = (days: string) =>
  ` Labour Code art. 105.5: ${days} fall(s) on a weekend, so that rest day moves to the next working day — ` +
  'confirm the exact day in the Cabinet decision and add it under "Köçürülmüş istirahət günləri".';

export interface HolidayDraft {
  id: string;
  countryCode: 'AZ';
  year: number;
  kind: HolidayKind;
  lunar: boolean;
  nameAz: string;
  nameEn: string;
  nameRu: string;
  nameTr: string;
  holidayDates: string[];
  sourceUrls: string[];
  adminNote: string;
}

export const holidayDrafts2027: readonly HolidayDraft[] = [
  {
    id: 'holiday-2027-new-year',
    countryCode: 'AZ',
    year: 2027,
    kind: 'new_year',
    lunar: false,
    nameAz: 'Həmrəylik günü və Yeni il bayramı',
    nameEn: 'Solidarity Day and New Year',
    nameRu: 'День солидарности и Новый год',
    nameTr: 'Dayanışma Günü ve Yılbaşı',
    holidayDates: ['2026-12-31', '2027-01-01', '2027-01-02'],
    sourceUrls: [LABOUR_CODE_PRESIDENT, LABOUR_CODE_CABINET],
    adminNote: COMMON_NOTE + WEEKEND_NOTE('2 January (Saturday)'),
  },
  {
    id: 'holiday-2027-ramazan',
    countryCode: 'AZ',
    year: 2027,
    kind: 'ramazan',
    lunar: true,
    nameAz: 'Qadınlar günü və Ramazan bayramı',
    nameEn: "Women's Day and Ramadan Bayram (Eid al-Fitr)",
    nameRu: 'Женский день и Рамазан байрамы',
    nameTr: 'Kadınlar Günü ve Ramazan Bayramı',
    holidayDates: ['2027-03-08', '2027-03-09', '2027-03-10'],
    sourceUrls: [DECISION_418, DECISION_418_PDF, LABOUR_CODE_PRESIDENT],
    adminNote:
      COMMON_NOTE +
      ' Ramazan 9–10 March from decision No. 418 (16 Dec 2026); 8 March (Women’s Day, Labour Code) joins it, so it is one rest span.',
  },
  {
    id: 'holiday-2027-novruz',
    countryCode: 'AZ',
    year: 2027,
    kind: 'novruz',
    lunar: false,
    nameAz: 'Novruz bayramı',
    nameEn: 'Novruz',
    nameRu: 'Новруз байрамы',
    nameTr: 'Nevruz Bayramı',
    holidayDates: ['2027-03-20', '2027-03-21', '2027-03-22', '2027-03-23', '2027-03-24'],
    sourceUrls: [DECISION_418, DECISION_418_PDF, LABOUR_CODE_PRESIDENT],
    adminNote:
      COMMON_NOTE +
      ' Novruz 20–24 March from decision No. 418.' +
      WEEKEND_NOTE('20 March (Saturday) and 21 March (Sunday)'),
  },
  {
    id: 'holiday-2027-may-9',
    countryCode: 'AZ',
    year: 2027,
    kind: 'other',
    lunar: false,
    nameAz: 'Faşizm üzərində Qələbə günü',
    nameEn: 'Victory over Fascism Day',
    nameRu: 'День Победы над фашизмом',
    nameTr: 'Faşizme Karşı Zafer Günü',
    holidayDates: ['2027-05-09'],
    sourceUrls: [LABOUR_CODE_PRESIDENT, LABOUR_CODE_CABINET],
    adminNote: COMMON_NOTE + WEEKEND_NOTE('9 May (Sunday)'),
  },
  {
    id: 'holiday-2027-qurban',
    countryCode: 'AZ',
    year: 2027,
    kind: 'qurban',
    lunar: true,
    nameAz: 'Qurban bayramı',
    nameEn: 'Qurban Bayram (Eid al-Adha)',
    nameRu: 'Гурбан байрамы',
    nameTr: 'Kurban Bayramı',
    holidayDates: ['2027-05-16', '2027-05-17'],
    sourceUrls: [DECISION_418, DECISION_418_PDF, LABOUR_CODE_PRESIDENT],
    adminNote:
      COMMON_NOTE + ' Qurban 16–17 May from decision No. 418.' + WEEKEND_NOTE('16 May (Sunday)'),
  },
  {
    id: 'holiday-2027-independence',
    countryCode: 'AZ',
    year: 2027,
    kind: 'independence',
    lunar: false,
    nameAz: 'Müstəqillik Günü',
    nameEn: 'Independence Day',
    nameRu: 'День независимости',
    nameTr: 'Bağımsızlık Günü',
    holidayDates: ['2027-05-28'],
    sourceUrls: [LABOUR_CODE_PRESIDENT, LABOUR_CODE_CABINET],
    adminNote: COMMON_NOTE,
  },
  {
    id: 'holiday-2027-june-15',
    countryCode: 'AZ',
    year: 2027,
    kind: 'other',
    lunar: false,
    nameAz: 'Azərbaycan xalqının Milli Qurtuluş Günü',
    nameEn: 'National Salvation Day',
    nameRu: 'День национального спасения азербайджанского народа',
    nameTr: 'Azerbaycan Halkının Milli Kurtuluş Günü',
    holidayDates: ['2027-06-15'],
    sourceUrls: [LABOUR_CODE_PRESIDENT, LABOUR_CODE_CABINET],
    adminNote: COMMON_NOTE,
  },
  {
    id: 'holiday-2027-june-26',
    countryCode: 'AZ',
    year: 2027,
    kind: 'other',
    lunar: false,
    nameAz: 'Silahlı Qüvvələr Günü',
    nameEn: 'Armed Forces Day',
    nameRu: 'День Вооружённых сил',
    nameTr: 'Silahlı Kuvvetler Günü',
    holidayDates: ['2027-06-26'],
    sourceUrls: [LABOUR_CODE_PRESIDENT, LABOUR_CODE_CABINET],
    adminNote: COMMON_NOTE + WEEKEND_NOTE('26 June (Saturday)'),
  },
  {
    id: 'holiday-2027-victory',
    countryCode: 'AZ',
    year: 2027,
    kind: 'victory',
    lunar: false,
    nameAz: 'Zəfər Günü və Dövlət Bayrağı Günü',
    nameEn: 'Victory Day and National Flag Day',
    nameRu: 'День Победы и День государственного флага',
    nameTr: 'Zafer Günü ve Devlet Bayrağı Günü',
    holidayDates: ['2027-11-08', '2027-11-09'],
    sourceUrls: [LABOUR_CODE_PRESIDENT, LABOUR_CODE_CABINET],
    adminNote: COMMON_NOTE,
  },
  {
    id: 'holiday-2027-new-year-2028',
    countryCode: 'AZ',
    year: 2027,
    kind: 'new_year',
    lunar: false,
    nameAz: 'Həmrəylik günü və Yeni il bayramı',
    nameEn: 'Solidarity Day and New Year',
    nameRu: 'День солидарности и Новый год',
    nameTr: 'Dayanışma Günü ve Yılbaşı',
    holidayDates: ['2027-12-31', '2028-01-01', '2028-01-02'],
    sourceUrls: [LABOUR_CODE_PRESIDENT, LABOUR_CODE_CABINET],
    adminNote:
      COMMON_NOTE +
      ' 1–2 January 2028 are the Labour Code New Year days; the 2028 lunar dates are not part of this row.' +
      WEEKEND_NOTE('1 January (Saturday) and 2 January (Sunday) 2028'),
  },
];
