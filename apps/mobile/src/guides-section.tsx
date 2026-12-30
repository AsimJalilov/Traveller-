import { useRouter, type Href } from 'expo-router';
import { AppIcon, type IonName, type SfName } from './app-icon';
import { useI18n } from './i18n';
import { useSession } from './session';
import { semantic } from './theme';
import { ListRow, ListSection } from './ui';

/**
 * "Bələdçilər" at the end of Kəşf et: every feature without a tab of its own, one tap away
 * (same list as the web hub; kill switches from /api/v1/config).
 */
export function GuidesSection() {
  const { t } = useI18n();
  const router = useRouter();
  const session = useSession();
  const c = session.config;
  const rows: { key: string; label: string; href: Href; sf: SfName; ion: IonName }[] = [
    ...(c?.holidaysEnabled !== false
      ? [
          {
            key: 'holidays',
            label: t.holidays.navLabel,
            href: '/holidays' as Href,
            sf: 'calendar.badge.clock' as SfName,
            ion: 'calendar-outline' as IonName,
          },
        ]
      : []),
    {
      key: 'calendar',
      label: t.calendar.title,
      href: '/calendar',
      sf: 'calendar',
      ion: 'calendar-number-outline',
    },
    ...(c?.travelTipsEnabled !== false
      ? [
          {
            key: 'tips',
            label: t.mobile.menu.tips,
            href: '/tips' as Href,
            sf: 'lightbulb' as SfName,
            ion: 'bulb-outline' as IonName,
          },
        ]
      : []),
    ...(c?.discountCodesEnabled
      ? [
          {
            key: 'codes',
            label: t.mobile.menu.discountCodes,
            href: '/discount-codes' as Href,
            sf: 'tag' as SfName,
            ion: 'pricetag-outline' as IonName,
          },
        ]
      : []),
    {
      key: 'buddy',
      label: t.mobile.menu.buddy,
      href: '/buddy',
      sf: 'person.2',
      ion: 'people-outline',
    },
    {
      key: 'claims',
      label: t.mobile.menu.claims,
      href: '/claims',
      sf: 'airplane.departure',
      ion: 'airplane-outline',
    },
    ...(c?.travelMapEnabled && session.me
      ? [
          {
            key: 'travel-map',
            label: t.travelMap.title,
            href: '/travel-map' as Href,
            sf: 'map' as SfName,
            ion: 'map-outline' as IonName,
          },
        ]
      : []),
    {
      key: 'passport',
      label: t.passportValidity.menu,
      href: '/passport',
      sf: 'person.text.rectangle',
      ion: 'id-card-outline',
    },
    {
      key: 'expenses',
      label: t.expenses.shared.title,
      href: '/expenses/join',
      sf: 'list.bullet.rectangle',
      ion: 'receipt-outline',
    },
  ];
  return (
    <ListSection title={t.nav.hub.guides}>
      {rows.map((r) => (
        <ListRow
          key={r.key}
          title={r.label}
          icon={<AppIcon sf={r.sf} ion={r.ion} size={17} color={semantic.tint} />}
          onPress={() => router.push(r.href)}
        />
      ))}
    </ListSection>
  );
}
