# Mobile release (EAS → TestFlight / Google Play)

The app in `apps/mobile` is built and submitted with EAS. EAS cloud builds use your Expo plan
(free tier has limited builds); Apple Developer (99 USD/year) and Google Play (25 USD once)
memberships are separate.

## What is already set up

| Item                | Where                                  | Notes                                                                                                                                             |
| ------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build profiles      | `apps/mobile/eas.json`                 | `development` (dev client, internal), `preview` (internal, Android APK), `production` (store, build number auto-increments, versions kept by EAS) |
| App config          | `apps/mobile/app.config.ts`            | reads `EAS_PROJECT_ID`, `EXPO_PUBLIC_API_URL`, `APP_VARIANT`; preview/store builds stop if the API address is not `https://`                      |
| App ids             | `app.config.ts`                        | store: `com.travelapp.mobile`; test builds add `.development` / `.preview` so they install next to the store app                                  |
| Icons               | `apps/mobile/assets/`                  | `icon.png` (1024², no transparency, iOS), `adaptive-icon.png` (Android foreground on brand blue)                                                  |
| Export compliance   | `ITSAppUsesNonExemptEncryption: false` | the app uses only standard HTTPS                                                                                                                  |
| Android permissions | `blockedPermissions`                   | only internet and notifications are used                                                                                                          |
| Account deletion    | Profile → "Delete account"             | required by Apple (5.1.1(v)) and Google; same as the website (`DELETE /api/v1/me`)                                                                |
| Development client  | `expo-dev-client`                      | needed to receive push notifications in test builds (Expo Go cannot)                                                                              |

## One-time setup (you)

1. Create a free account at expo.dev, then from `apps/mobile`:
   ```bash
   npx eas-cli@latest login
   ```
   ```bash
   npx eas-cli@latest init
   ```
   The project id is already in `app.config.ts` (`75dcaf91-…`); `eas init` should find it. Use `EAS_PROJECT_ID` only to point at a different project.
2. Set the server address for test and store builds (use your real domain):
   ```bash
   npx eas-cli@latest env:create --name EXPO_PUBLIC_API_URL --value https://YOUR-DOMAIN --environment preview --environment production --visibility plaintext
   ```
3. Apple: enroll in the Apple Developer Program and create the app `com.travelapp.mobile` in App Store Connect. EAS creates the signing certificates on the first iOS build.
4. Google: create the app in Play Console. The first Android upload must be done by hand (Play rule); later ones can use `eas submit` with a service-account key that you keep outside the repository.

## Builds

```bash
npx eas-cli@latest build --profile preview --platform android
```

```bash
npx eas-cli@latest build --profile production --platform all
```

```bash
npx eas-cli@latest submit --profile production --platform ios
```

A finished build or a queued submission is not yet a release: check TestFlight processing in App Store Connect and the Play Console track before telling testers.

## Store forms — data the app handles

For the App Store privacy label and the Google Play "Data safety" form. Nothing is sold or used
for tracking/advertising; data is encrypted in transit (HTTPS) and personal fields at rest; users
can delete the account in the app and export their data on the website.

| Data                                                                              | Why                                                               | Linked to user |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------- |
| Email address                                                                     | sign-in, notifications                                            | yes            |
| Name (display name)                                                               | profile, travel buddy                                             | yes            |
| Phone number                                                                      | travel buddy verification (website), shown to accepted companions | yes            |
| Identity check result (approved / 18+ only; documents stay with the KYC provider) | travel buddy safety                                               | yes            |
| Messages (buddy chat, encrypted)                                                  | in-app chat between accepted companions                           | yes            |
| Compensation claim data (name, booking reference, IBAN; encrypted)                | claims, payouts                                                   | yes            |
| Passport country and home airport (no passport number)                            | visa rules, search                                                | yes            |
| Passport expiry date (optional, encrypted; no passport number)                    | passport validity check, expiry reminders                         | yes            |
| Tracked flights (flight number + date, last status; encrypted)                    | live flight alerts                                                | yes            |
| Push token                                                                        | notifications                                                     | yes            |
| Crash/diagnostic data (only if Sentry is configured; PII scrubbed)                | app stability                                                     | no             |

Offline trip packs are stored only on your device, encrypted, and removed on sign-out (iOS Keychain / Android Keystore via `expo-secure-store`, this device only; nothing new on the server).

**Privacy policy URL** for both stores: `https://<your-domain>/az/privacy` (also in en/ru/tr).
Set `LEGAL_NAME`, `LEGAL_ADDRESS` and `SUPPORT_EMAIL` on the server first, so no placeholders show.

**Still needed from you before submitting:** a support URL/email (mandatory in both stores), store screenshots, and a lawyer's review of the privacy policy and
the compensation documents.
