/** A session blocks re-creation when it was issued before (or with no known time vs.) the deletion. */
export function sessionPredatesDeletion(deletedAt: Date, issuedAt: number | undefined): boolean {
  return issuedAt === undefined || issuedAt <= deletedAt.getTime();
}

/** `iat` of a JWT (seconds) as milliseconds; the token itself is verified elsewhere. */
export function jwtIssuedAt(token: string | undefined): number | undefined {
  const payload = token?.split('.')[1];
  if (!payload) return undefined;
  try {
    const iat = (JSON.parse(Buffer.from(payload, 'base64url').toString()) as { iat?: unknown }).iat;
    return typeof iat === 'number' ? iat * 1000 : undefined;
  } catch {
    return undefined;
  }
}
