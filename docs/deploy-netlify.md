# Test saytı: Netlify

Test saytı: **https://freevisly.netlify.app** (Netlify layihəsi `freevisly`). Baza Netlify Database-dir (Postgres). Giriş test şifrəsi ilə olur, e-poçt göndərilmir. Bilet, otel və ödənişlər test rejimindədir. Sayt axtarış sistemlərində görünmür (`SITE_NOINDEX=1`).

**Test saytında işləməyənlər:**
- Worker işləmir: qiymət yoxlamaları, xatırlatmalar, Telegram.
- Redis yoxdur. Sorğu limitləri bağlanmır (fail-open), keş işləmir.

## Necə qurulub

- `apps/web/netlify.toml`: monorepo. Base repo köküdür, package qovluğu `apps/web`, publish `apps/web/.next`.
- Baza Netlify Database-dir (`POST /api/v1/sites/{id}/database`). `apps/web`-də `@netlify/database` paketi olduğu üçün Netlify hər yükləmədə yazma hüquqlu `NETLIFY_DB_URL` ünvanını funksiyalara özü verir. Kod `DATABASE_URL` yoxdursa bu ünvanı oxuyur.
  - API-nin verdiyi ünvan `netlifydb_readonly` istifadəçisidir, yəni yalnız oxuyur. Onu `DATABASE_URL` kimi yazmayın: sayt yaza bilmir və giriş işləmir.
- Bazanın ünvanı `*.db.netlify.com`-dur və yalnız Netlify-ın içindən açılır. Ona görə cədvəllər və başlanğıc məlumatlar `apps/web/netlify/database/migrations/20270102000000_initial/migration.sql` faylındadır. Netlify onu yükləmə zamanı bir dəfə tətbiq edir.
  - Bu fayl boş bazada `db:deploy` işlədilib (push + seed), sonra `pg_dump --inserts` ilə çıxarılıb.
  - Sxem dəyişəndə yeni migration qovluğu lazımdır. Köhnəsini dəyişmək olmaz: Netlify tətbiq olunmuş migration-ları kilidləyir.
- Build zamanı `DB_DEPLOY_SKIP=1` verilir: `db:deploy` bazaya qoşulmur.

## Yenidən yükləmək (bu konteynerdən)

Lazım olanlar:
- `api.netlify.com` (Bearer) və `api.netlifysdk.com` (`Netlify-SDK-Build-Bot-Token` başlığı) üçün Netlify açarı, şəbəkə sirri kimi saxlanmış.
- `NODE_USE_ENV_PROXY=1`: Node proxy-dən keçsin.

```bash
NETLIFY_AUTH_TOKEN=proxy-injected NODE_USE_ENV_PROXY=1 DB_DEPLOY_SKIP=1 netlify deploy --prod --filter @travelapp/web --site <site-id>
```

Əmri repo kökündən işlədin. `apps/web`-dən işlədəndə funksiyaların yolu iki dəfə yazılır və səhifələr 404 verir.

## Ayarlar (Netlify → Project configuration → Environment variables)

Bu ayarlar artıq yazılıb:

`AUTH_PROVIDER=dev`, `ALLOW_DEV_AUTH=1`, `DEV_AUTH_PASSWORD` (test şifrəsi), `DEV_AUTH_SECRET`, `FIELD_ENCRYPTION_KEY`, `SITE_NOINDEX=1`, `CURRENCY_RATES=cbar`, `ALLOW_MOCK_PAYMENTS=1`, `ALLOW_MOCK_BOOKING=1`, `KYC_PROVIDER=mock`, `ALLOW_MOCK_KYC=1`, `PHONE_VERIFIER=mock`, `ALLOW_MOCK_PHONE=1`, `NEXT_PUBLIC_SITE_URL`. `DATABASE_URL` yazılmayıb: baza ünvanını Netlify özü verir.

Admin olmaq üçün `ADMIN_EMAILS` ayarına e-poçtunuzu özünüz əlavə edin. Sonra saytı yenidən yükləyin.

Netlify-ın "login protection" (SSO) qorunması söndürülüb ki, link brauzerdə açılsın.
