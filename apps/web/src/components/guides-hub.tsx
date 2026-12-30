import {
  BellRing,
  CalendarDays,
  CalendarHeart,
  FileText,
  IdCard,
  Lightbulb,
  Plane,
  ReceiptText,
  Sparkles,
  Ticket,
  TicketPercent,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';
import { accountLinks, guideLinks } from '@/lib/nav';
import { navFlags } from '@/lib/nav-flags';
import { InsetList, InsetRow } from './ui/inset-list';

const ICONS: Record<string, LucideIcon> = {
  holidays: CalendarHeart,
  calendar: CalendarDays,
  'best-time': Sparkles,
  tips: Lightbulb,
  'discount-codes': TicketPercent,
  buddy: Users,
  compensation: Plane,
  passport: IdCard,
  reminders: BellRing,
  bookings: Ticket,
  claims: FileText,
  expenses: ReceiptText,
};

/**
 * "Bələdçilər" on Kəşf et: every feature without a tab of its own, one tap away. Signed in,
 * a second group holds the pages that used to sit in the account menu.
 */
export function GuidesHub({
  t,
  locale,
  signedIn,
}: {
  t: Messages;
  locale: Locale;
  signedIn: boolean;
}) {
  const base = `/${locale}`;
  const row = (l: { key: string; href: string; label: string }) => {
    const Icon = ICONS[l.key];
    return (
      <InsetRow
        key={l.key}
        href={l.href}
        title={l.label}
        icon={Icon ? <Icon className="size-[1.125rem]" /> : undefined}
      />
    );
  };
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-8 md:grid-cols-2">
      <InsetList id="guides" title={t.nav.hub.guides}>
        {guideLinks(base, t, navFlags()).map(row)}
      </InsetList>
      {signedIn ? (
        <InsetList id="account" title={t.nav.hub.account}>
          {accountLinks(base, t).map(row)}
        </InsetList>
      ) : null}
    </div>
  );
}
