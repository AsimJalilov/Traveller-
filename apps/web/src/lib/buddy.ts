import 'server-only';
import {
  createKycProvider,
  createPhoneVerifier,
  isAdult,
  type KycDecision,
  type KycProvider,
  type PhoneVerifier,
} from '@travelapp/core/buddy';
import { buddyRepo, getPrisma } from '@travelapp/db';

// One instance per server process: the mock phone verifier keeps its codes in memory.
const g = globalThis as unknown as {
  travelKyc?: KycProvider | null;
  travelPhone?: PhoneVerifier | null;
};

export function kycProvider(): KycProvider | null {
  if (g.travelKyc === undefined) g.travelKyc = createKycProvider();
  return g.travelKyc;
}

export function phoneVerifier(): PhoneVerifier | null {
  if (g.travelPhone === undefined) g.travelPhone = createPhoneVerifier();
  return g.travelPhone;
}

/** Stores a provider decision. The birth date is used for 18+ and then dropped. */
export function recordKycDecision(d: KycDecision) {
  return buddyRepo.applyIdentityDecision(
    getPrisma(),
    d.sessionId,
    d.status,
    d.status === 'approved' ? isAdult(d.dateOfBirth) : null,
  );
}
