import 'server-only';

/**
 * Operator details for the privacy policy and footer. Set them in the environment
 * (LEGAL_NAME, LEGAL_ADDRESS, SUPPORT_EMAIL); until then the policy shows bracketed placeholders.
 */
export function legalInfo() {
  const clean = (v: string | undefined) => v?.trim() || null;
  return {
    company: clean(process.env.LEGAL_NAME),
    address: clean(process.env.LEGAL_ADDRESS),
    email: clean(process.env.SUPPORT_EMAIL),
  };
}

/** Date of the current privacy policy text (update when the text changes). */
export const PRIVACY_UPDATED = '2026-12-14';
