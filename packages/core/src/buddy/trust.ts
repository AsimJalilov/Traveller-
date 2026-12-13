/** What a member has proven. All three, plus 18+, are needed to post plans or ask to join. */
export interface TrustFacts {
  emailVerified: boolean;
  phoneVerified: boolean;
  identity: 'none' | 'started' | 'approved' | 'declined' | 'resubmission' | 'review' | 'expired';
  over18: boolean | null;
  /** Suspended by an admin after reports. */
  suspended?: boolean;
}

export function isBuddyVerified(f: TrustFacts): boolean {
  return (
    !f.suspended &&
    f.emailVerified &&
    f.phoneVerified &&
    f.identity === 'approved' &&
    f.over18 === true
  );
}

/** Steps still to do, in the order the UI shows them. */
export function missingSteps(f: TrustFacts): Array<'email' | 'phone' | 'identity' | 'age'> {
  const out: Array<'email' | 'phone' | 'identity' | 'age'> = [];
  if (!f.emailVerified) out.push('email');
  if (!f.phoneVerified) out.push('phone');
  if (f.identity !== 'approved') out.push('identity');
  else if (f.over18 !== true) out.push('age');
  return out;
}
