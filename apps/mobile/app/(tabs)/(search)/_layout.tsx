import { useI18n } from '@/i18n';
import { TabStack } from '@/tab-stack';

export default function Layout() {
  const { t } = useI18n();
  return <TabStack screen="search" title={t.mobile.tabs.search} />;
}
