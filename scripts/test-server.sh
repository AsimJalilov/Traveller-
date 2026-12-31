#!/usr/bin/env bash
# Local production-mode web server for smoke tests and screenshots:
# test sign-in with a shared password and mock providers. Never use on a public host.
#   scripts/test-server.sh build   # build first, then start on :3000
#   scripts/test-server.sh         # start the last build
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
# Keys exported in the calling shell win over empty .env values (stable sessions and encrypted
# test data shared with a worker started from the same shell).
_shell_fek="${FIELD_ENCRYPTION_KEY:-}" _shell_das="${DEV_AUTH_SECRET:-}"
set -a
[ -f ../../.env ] && . ../../.env
set +a
FIELD_ENCRYPTION_KEY="${FIELD_ENCRYPTION_KEY:-$_shell_fek}" DEV_AUTH_SECRET="${DEV_AUTH_SECRET:-$_shell_das}"
export NEXT_TELEMETRY_DISABLED=1 AUTH_PROVIDER=dev ALLOW_DEV_AUTH=1
export DEV_AUTH_SECRET="${DEV_AUTH_SECRET:-local-test-$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')}"
export DEV_AUTH_PASSWORD="${DEV_AUTH_PASSWORD:-local-test}"
export FIELD_ENCRYPTION_KEY="${FIELD_ENCRYPTION_KEY:-$(head -c 32 /dev/urandom | base64)}"
export PHONE_VERIFIER=mock ALLOW_MOCK_PHONE=1 KYC_PROVIDER=mock ALLOW_MOCK_KYC=1
export ALLOW_MOCK_PAYMENTS=1 ALLOW_MOCK_BOOKING=1 ALLOW_MOCK_ROUTES=1 ALLOW_MOCK_FLIGHT_STATUS=1
# Duffel webhook test secret (the smoke test signs with the same default).
export DUFFEL_WEBHOOK_SECRET="${DUFFEL_WEBHOOK_SECRET:-local-test-duffel-webhook}"
# Live routes are off by default; the smoke test turns the mock on to check the block.
export TRANSIT_ROUTES_PROVIDER="${TRANSIT_ROUTES_PROVIDER:-mock}"
# A placeholder embed key so the click-to-load map renders (Google rejects it; only the iframe
# URL is checked). Set a real referrer-restricted key in .env to see the real map.
export NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY="${NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY:-local-test-embed-key}"
# Show the fictional visa-guide dev sample (seeded with GUIDE_DEV_SAMPLE=1). Local test server only.
export GUIDE_SHOW_ILLUSTRATIVE=1
if [ "${1:-}" = build ]; then npx next build; fi
exec npx next start --port "${PORT:-3000}"
