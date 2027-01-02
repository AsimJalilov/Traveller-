# Test saytı: Netlify (pulsuz, GitHub-dan)

Sayt pulsuz `https://<ad>.netlify.app` ünvanında açılır. Baza Netlify-ın pulsuz Postgres bazasıdır (Netlify DB / Neon). Giriş test şifrəsi ilə olur, e-poçt göndərilmir. Bilet, otel və ödənişlər test rejimindədir.

**Test saytında işləməyənlər:** worker (qiymət yoxlamaları, xatırlatmalar, Telegram) Netlify-da işləmir.

## 1. Saytı yaradın

1. https://app.netlify.com → **Add new project** → **Import an existing project** → **GitHub**.
2. `AsimJalilov/Traveller-` repozitoriyasını seçin.
3. **Base directory**: `apps/web`. Qalan sahələri boş saxlayın (ayarlar `apps/web/netlify.toml`-dan gəlir).
4. Hələ **Deploy** basmayın. Əvvəl 2-ci və 3-cü addımı edin. Basmısınızsa, problem deyil: ilk build bazasız alınmayacaq. 2–3-cü addımdan sonra yenidən başladın.

## 2. Baza (pulsuz)

Layihə → **Extensions** → **Neon** → **Add database** (və ya **Netlify DB**). Netlify `NETLIFY_DATABASE_URL` ayarını özü əlavə edir. Sayt bu ayarı özü oxuyur.

## 3. Ayarlar

Layihə → **Project configuration** → **Environment variables** → **Add a variable**:

| Ad | Dəyər |
|---|---|
| `AUTH_PROVIDER` | `dev` |
| `ALLOW_DEV_AUTH` | `1` |
| `DEV_AUTH_PASSWORD` | Test şifrəsi: özünüz seçin |
| `DEV_AUTH_SECRET` | 32+ simvollu təsadüfi mətn (gizli) |
| `FIELD_ENCRYPTION_KEY` | 32 baytlıq təsadüfi açar, base64 (gizli) |
| `ADMIN_EMAILS` | Admin olacaq e-poçt(lar), vergüllə |
| `SITE_NOINDEX` | `1` |
| `CURRENCY_RATES` | `cbar` |
| `ALLOW_MOCK_PAYMENTS` | `1` |
| `ALLOW_MOCK_BOOKING` | `1` |
| `KYC_PROVIDER` | `mock` |
| `ALLOW_MOCK_KYC` | `1` |
| `PHONE_VERIFIER` | `mock` |
| `ALLOW_MOCK_PHONE` | `1` |

İki təsadüfi açar (`DEV_AUTH_SECRET`, `FIELD_ENCRYPTION_KEY`) yaratmaq üçün: [docs/deploy-vercel.md](deploy-vercel.md), "Təsadüfi açarlar" bölməsi.

## 4. Yerləşdirmə

**Deploys** → **Trigger deploy** → **Deploy site**. İlk build bazada cədvəlləri yaradır və ölkə/viza məlumatlarını yükləyir. Bitəndə yuxarıdakı `https://<ad>.netlify.app` linkini açın. **Daxil ol**: istənilən e-poçt + test şifrəsi.

Sonrakı hər `main` dəyişikliyində Netlify saytı özü yeniləyir.
