import { ImageResponse } from 'next/og';
import { LOCALES, getMessages, isLocale } from '@travelapp/i18n';

/** Share preview (Telegram, WhatsApp, Facebook…) for every page of a locale. */
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
const BRAND = 'TravelApp';
export const alt = BRAND;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function OpenGraphImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = getMessages(isLocale(locale) ? locale : 'az');
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        background: 'linear-gradient(135deg, #eaf3ff 0%, #ffffff 55%, #e8fbf3 100%)',
        color: '#101828',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 20,
            background: '#0866d4',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 38,
            fontWeight: 700,
          }}
        >
          {BRAND.charAt(0)}
        </div>
        <div style={{ fontSize: 36, fontWeight: 700 }}>{BRAND}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>
          {t.hero.title}
        </div>
        <div style={{ fontSize: 34, color: '#475467', lineHeight: 1.3, maxWidth: 1000 }}>
          {t.hero.subtitle}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 14 }}>
        {[t.visaType.visa_free, t.visaType.evisa, t.visaType.visa_on_arrival].map((label, i) => (
          <div
            key={label}
            style={{
              display: 'flex',
              padding: '10px 22px',
              borderRadius: 999,
              fontSize: 26,
              fontWeight: 600,
              background: ['#d1fadf', '#fef0c7', '#d1e9ff'][i],
              color: ['#05603a', '#93370d', '#175cd3'][i],
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
