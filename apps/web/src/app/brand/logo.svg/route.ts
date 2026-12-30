import { logoBytes, logoEtag, logoFile } from '@travelapp/brand';

/**
 * The platform logo from its single source (`packages/brand/logo.svg`, or `logo.png` — served
 * here with its real content type). Long cache, revalidated by the content-hash ETag, so a
 * replaced file shows after the next deploy without any other change.
 */
export function GET(req: Request) {
  const etag = logoEtag();
  const headers = {
    'Content-Type': logoFile().contentType,
    'Cache-Control': 'public, max-age=86400, must-revalidate',
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  };
  if (req.headers.get('if-none-match') === etag)
    return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(logoBytes()), { headers });
}
