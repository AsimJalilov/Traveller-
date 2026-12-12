/**
 * Main arrival city (IATA city or airport code) per destination country.
 * City codes (IST, MOW, LON…) cover all airports of the city in Aviasales data.
 */
export const DESTINATION_AIRPORTS: Readonly<Record<string, string>> = {
  AZ: 'BAK',
  GE: 'TBS',
  TR: 'IST',
  UZ: 'TAS',
  KZ: 'ALA',
  KG: 'FRU',
  RU: 'MOW',
  BY: 'MSQ',
  MD: 'KIV',
  RS: 'BEG',
  MY: 'KUL',
  MV: 'MLE',
  ID: 'DPS',
  LK: 'CMB',
  AE: 'DXB',
  EG: 'CAI',
  DE: 'BER',
  IT: 'ROM',
  GB: 'LON',
};

export const IATA_CODE = /^[A-Z]{3}$/;

export function isIataCode(value: string): boolean {
  return IATA_CODE.test(value);
}
