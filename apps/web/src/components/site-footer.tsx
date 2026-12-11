import { format, type Messages } from '@travelapp/i18n';

export function SiteFooter({ t }: { t: Messages }) {
  return (
    <footer className="mt-10 border-t border-ink-100 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-ink-500 sm:flex-row sm:justify-between sm:px-6">
        <p>{t.footer.disclaimer}</p>
        <p>{format(t.footer.rights, { year: new Date().getFullYear() })}</p>
      </div>
    </footer>
  );
}
