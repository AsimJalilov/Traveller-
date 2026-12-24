# Test versiyası: Vercel + Neon (pulsuz, domensiz, Supabase-siz)

Sayt pulsuz `https://<ad>.vercel.app` ünvanında açılır. Baza Vercel-in içindən qoşulan pulsuz **Neon Postgres**-dir. Giriş test şifrəsi ilə olur, e-poçt göndərilmir. Bilet, otel, ödəniş, KYC və SMS demo rejimindədir, real açar lazım deyil.

**Test versiyasında işləməyənlər:** worker (qiymət xəbərdarlığı yoxlamaları, xatırlatmalar, Telegram, iddiaların göndərilməsi) Vercel-də işləmir. Real hostinqdə ayrıca serverdə qoşulacaq. Mobil tətbiq bu test girişini hələ dəstəkləmir.

## 1. Baza (Neon, pulsuz)

1. Vercel → `traveller` layihəsi → yuxarıda **Storage** → **Create Database**.
2. **Neon** (Serverless Postgres) → **Continue**. Plan: **Free**. Region: **Frankfurt (eu-central-1)**. Ad: `traveller-db` → **Create**.
3. **Connect Project** → `traveller` layihəsini seçin, bütün mühitlər (Production, Preview, Development) seçili qalsın → **Connect**.

Vercel `DATABASE_URL` və `DATABASE_URL_UNPOOLED` ayarlarını özü əlavə edir. Əvvəl əl ilə `DATABASE_URL` yazmısınızsa, onu **Settings → Environment Variables**-dən silin.

## 2. Ayarlar

**Settings → Environment Variables**. Hər birini Production, Preview, Development üçün əlavə edin:

| Ad | Dəyər |
|---|---|
| `AUTH_PROVIDER` | `dev` |
| `ALLOW_DEV_AUTH` | `1` |
| `DEV_AUTH_PASSWORD` | Test şifrəsi: özünüz seçin, test edənlərə verəcəksiniz |
| `DEV_AUTH_SECRET` | 32+ simvollu təsadüfi mətn (gizli), aşağıya baxın |
| `FIELD_ENCRYPTION_KEY` | 32 baytlıq təsadüfi açar (gizli), aşağıya baxın |
| `ADMIN_EMAILS` | Admin olacaq e-poçt(lar), vergüllə |
| `SITE_NOINDEX` | `1` |
| `CURRENCY_RATES` | `cbar` |
| `ALLOW_MOCK_PAYMENTS` | `1` |
| `ALLOW_MOCK_BOOKING` | `1` |
| `KYC_PROVIDER` | `mock` |
| `ALLOW_MOCK_KYC` | `1` |
| `PHONE_VERIFIER` | `mock` |
| `ALLOW_MOCK_PHONE` | `1` |

Əvvəl Supabase ayarlarını (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) əlavə etmisinizsə, qala bilər: `AUTH_PROVIDER=dev` olanda istifadə olunmur.

**Təsadüfi açarlar.** Kompüterdə terminal açın (Mac: Terminal, Windows: PowerShell) və iki dəfə işlədin: biri `DEV_AUTH_SECRET`, biri `FIELD_ENCRYPTION_KEY` üçün.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Node yoxdursa, Mac-də:

```bash
openssl rand -base64 32
```

Windows PowerShell 7-də:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

## 3. Yenidən yerləşdirmə

**Deployments** → son yerləşdirmə → **⋯ → Redeploy**. İlk build bazada cədvəlləri yaradır və ölkə/viza məlumatlarını yükləyir (sonrakılar məlumatlara toxunmur). Bitəndə yuxarıda `https://traveller-....vercel.app` linki çıxır.

## 4. Yoxlama

- **Daxil ol**: istənilən e-poçt + test şifrəsi. `ADMIN_EMAILS`-dəki e-poçtla girəndə menyuda **Admin** görünür.
- Səyahət yoldaşında SMS kodu demo rejimindədir: kod Vercel → **Logs** bölməsində görünür.
- Premium və bilet bronu test ödənişidir, pul tutulmur.
- Test şifrəsini bilən hər kəs istənilən e-poçtla daxil ola bilər. Şifrəni yalnız test edənlərə verin, real şəxsi məlumat yazmayın.

## Real hostinqə keçəndə

`AUTH_PROVIDER`, `ALLOW_DEV_AUTH`, `DEV_AUTH_PASSWORD`, `SITE_NOINDEX`, `ALLOW_MOCK_*` silinir; real giriş (Supabase və ya başqa), `NEXT_PUBLIC_SITE_URL`, real açarlar əlavə olunur və worker ayrıca serverdə işə salınır.
