import { EvisasVisaRuleSource, type VisaRuleSource } from './refresh';
import { SherpaVisaRuleSource } from './sherpa-source';

/** VISA_REFRESH_SOURCE: sherpa (default) | evisas. */
export function createVisaRuleSource(env: Record<string, string | undefined>): VisaRuleSource {
  const name = (env.VISA_REFRESH_SOURCE || 'sherpa').toLowerCase();
  if (name === 'evisas')
    return new EvisasVisaRuleSource({
      baseUrl: env.EVISAS_API_URL,
      apiKey: env.EVISAS_API_KEY,
      delayMs: 250,
    });
  if (name === 'sherpa')
    return new SherpaVisaRuleSource({
      baseUrl: env.SHERPA_API_URL,
      apiKey: env.SHERPA_API_KEY,
      delayMs: 250,
    });
  throw new Error(`Unknown VISA_REFRESH_SOURCE "${name}" (expected sherpa | evisas)`);
}
