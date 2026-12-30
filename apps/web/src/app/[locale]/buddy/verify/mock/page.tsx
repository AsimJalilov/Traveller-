import { notFound } from 'next/navigation';
import { FlaskConical } from 'lucide-react';
import { buddyRepo, getPrisma } from '@travelapp/db';
import { getMessages, isLocale } from '@travelapp/i18n';
import { requireUser } from '@/lib/auth/session';
import { kycProvider } from '@/lib/buddy';
import { mockKycDecisionAction } from '../../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** Stand-in for the KYC provider's hosted page. Exists only when KYC_PROVIDER=mock. */
export default async function MockKycPage({
  params,
  searchParams,
}: PageProps<'/[locale]/buddy/verify/mock'>) {
  const { locale } = await params;
  if (!isLocale(locale) || kycProvider()?.name !== 'mock') notFound();
  const user = await requireUser(locale, '/buddy/verify');
  const session = String((await searchParams).session ?? '');
  const s = await buddyRepo.getIdentitySession(getPrisma(), session);
  if (!s || s.userId !== user.id) notFound();
  const t = getMessages(locale).buddy.mock;
  const options = [
    ['adult', t.approve, 'bg-emerald-600 hover:bg-emerald-700 text-on-fill'],
    ['minor', t.approveMinor, 'bg-amber-600 hover:bg-amber-700 text-on-fill'],
    ['resubmit', t.resubmit, 'bg-surface ring-1 ring-ink-200 hover:bg-ink-50'],
    ['decline', t.decline, 'bg-rose-600 hover:bg-rose-700 text-on-fill'],
  ] as const;
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-md content-center px-4 py-10">
      <div className="rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-amber-200">
        <h1 className="flex items-center gap-2 text-lg font-bold">
          <FlaskConical className="size-5 text-amber-600" aria-hidden /> {t.title}
        </h1>
        <p className="mt-2 text-sm text-ink-500">{t.intro}</p>
        <form action={mockKycDecisionAction} className="mt-5 grid gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="session" value={session} />
          {options.map(([value, label, cls]) => (
            <button
              key={value}
              name="outcome"
              value={value}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${cls}`}
            >
              {label}
            </button>
          ))}
        </form>
      </div>
    </main>
  );
}
