import { NextResponse } from 'next/server';
import { isDeleteConfirmed, parsePassportExpiry, parseProfileInput } from '@travelapp/core';
import { billingRepo, getPrisma, passportRepo } from '@travelapp/db';
import { apiError, apiJson, apiUser } from '@/lib/api';
import { deleteUserEverywhere } from '@/lib/auth/delete-account';
import { userInclude, type AppUser } from '@/lib/auth/session';
import { offlineUserKey } from '@/lib/offline-key';

async function view(user: AppUser) {
  const plan = await billingRepo.entitlements(getPrisma(), user.id);
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    passportCountryCode: user.passports[0]?.countryCode ?? 'AZ',
    /** Only the expiry date is kept (decrypted for the owner); never a passport number. */
    passport: {
      countryCode: user.passports[0]?.countryCode ?? 'AZ',
      expiresOn: passportRepo.passportExpiryOf(user.passports[0]),
      remindExpiry: user.passports[0]?.remindExpiry ?? true,
    },
    homeAirport: user.homeAirport,
    locale: user.locale,
    currency: user.currency,
    premium: plan.premium,
    /** SHA-256 of the id: the phone checks its offline packs belong to this account. */
    offlineKey: offlineUserKey(user.id),
  };
}

export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  return apiJson(await view(user));
}

/** Same rules as the web profile form. */
export async function PATCH(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object') return apiError('invalid_body', 400);
  const parsed = parseProfileInput({
    passportCountryCode: raw.passportCountryCode ?? user.passports[0]?.countryCode ?? 'AZ',
    homeAirport: raw.homeAirport ?? user.homeAirport ?? '',
    locale: raw.locale ?? user.locale ?? 'az',
    currency: raw.currency ?? user.currency,
    displayName: raw.displayName ?? user.displayName ?? '',
  });
  // passportExpiresOn: "YYYY-MM-DD" | null (clear) | absent (keep).
  const expiry =
    'passportExpiresOn' in raw ? parsePassportExpiry(raw.passportExpiresOn) : { ok: true as const };
  if (!parsed.ok || !expiry.ok)
    return apiJson(
      {
        error: 'invalid',
        fields: [...(parsed.ok ? [] : parsed.fields), ...(expiry.ok ? [] : ['passportExpiresOn'])],
      },
      { status: 400 },
    );
  if ('remindPassportExpiry' in raw && typeof raw.remindPassportExpiry !== 'boolean')
    return apiJson({ error: 'invalid', fields: ['remindPassportExpiry'] }, { status: 400 });
  const { passportCountryCode, homeAirport, locale, currency, displayName } = parsed.data;
  const prisma = getPrisma();
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { homeAirport, locale, currency, displayName },
    });
    // In place: an ordinary save keeps the expiry; a new passport country clears it.
    await passportRepo.savePrimaryPassport(tx, user.id, {
      countryCode: passportCountryCode,
      expiresOn: 'value' in expiry ? expiry.value : undefined,
      remindExpiry:
        typeof raw.remindPassportExpiry === 'boolean' ? raw.remindPassportExpiry : undefined,
    });
  });
  const fresh = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    include: userInclude,
  });
  return apiJson(await view(fresh));
}

/**
 * Deletes the account and all its data (same as the website): `{ "confirm": "DELETE" }`.
 * 400 `confirm` when the word is wrong; 409 `billing` when a Premium subscription could not be
 * stopped (nothing is deleted then). The app signs out afterwards.
 */
export async function DELETE(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const raw = (await req.json().catch(() => null)) as { confirm?: unknown } | null;
  if (!isDeleteConfirmed(raw?.confirm)) return apiError('confirm', 400);
  if ((await deleteUserEverywhere(user)) === 'billing') return apiError('billing', 409);
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
