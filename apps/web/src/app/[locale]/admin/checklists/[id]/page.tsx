import { notFound } from 'next/navigation';
import { checklistRepo, getPrisma } from '@travelapp/db';
import { getMessages, type Locale } from '@travelapp/i18n';
import { ChecklistForm } from '@/components/admin/checklist-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, isoDate, toL10n } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function EditChecklistPage({
  params,
}: PageProps<'/[locale]/admin/checklists/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const c = await checklistRepo.getChecklistById(getPrisma(), id);
  if (!c) notFound();
  const t = getMessages(locale).admin;
  return (
    <>
      <PageTitle title={t.form.editChecklist} />
      <ChecklistForm
        locale={locale}
        t={t}
        countries={await countryOptions(locale)}
        initial={{
          id: c.id,
          passportCountryCode: c.passportCountryCode,
          destinationCode: c.destinationCode ?? c.groupCode ?? '',
          intro: toL10n(c.intro),
          sourceUrl: c.sourceUrl,
          appointmentUrl: c.appointmentUrl ?? '',
          appointmentProvider: c.appointmentProvider ?? '',
          waitlist: toL10n(c.waitlistInfo),
          lastVerifiedAt: isoDate(c.lastVerifiedAt),
          verifiedBy: c.verifiedBy,
          items: c.items.map((i) => ({
            id: i.id,
            label: toL10n(i.label),
            description: toL10n(i.description),
            required: i.required,
          })),
        }}
      />
    </>
  );
}
