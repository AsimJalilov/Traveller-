# Test versiyası: Vercel + Supabase (domensiz)

Bu təlimatla sayt pulsuz `https://<ad>.vercel.app` ünvanında açılır. Bilet, otel, ödəniş, KYC və SMS demo rejimində işləyir, real açar lazım deyil.

**Test versiyasında işləməyənlər:** worker (qiymət xəbərdarlığı yoxlamaları, xatırlatmalar, Telegram, iddiaların göndərilməsi) Vercel-də işləmir. Bunlar üçün ayrıca server lazımdır, real hostinqdə qoşulacaq.

## 1. Supabase: baza ünvanı

1. https://supabase.com/dashboard → layihəniz. Layihə **Paused** yazırsa, **Restore project** basın.
2. Yuxarıda **Connect** → **Connection string** → **Session pooler** seçin.
3. Ünvanı kopyalayın, `[YOUR-PASSWORD]` yerinə baza şifrəsini yazın:
   `postgresql://postgres.<ref>:<şifrə>@aws-0-<region>.pooler.supabase.com:5432/postgres`
   Şifrəni bilmirsinizsə: **Project Settings → Database → Reset database password**.
4. **Project Settings → API Keys**: `service_role` (secret) açarı lazım olacaq. Hesab silinəndə Supabase girişini də silmək üçün istifadə olunur.

## 2. Vercel: layihə

1. https://vercel.com → **Sign up / Log in with GitHub**.
2. **Add New → Project** → `AsimJalilov/Traveller-` → **Import**.
3. **Root Directory**: `apps/web` seçin (Edit). Framework: Next.js. Qalan ayarlara toxunmayın, build əmri `apps/web/vercel.json` faylındadır.
4. **Environment Variables** bölməsinə aşağıdakıları əlavə edin, sonra **Deploy**.

| Ad                                     | Dəyər                                           |
| -------------------------------------- | ----------------------------------------------- |
| `DATABASE_URL`                         | 1-ci addımdakı Session pooler ünvanı (gizli)    |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://jcayvxkoemanphiylwne.supabase.co`      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` açarınız                     |
| `SUPABASE_SERVICE_ROLE_KEY`            | `service_role` açarı (gizli)                    |
| `FIELD_ENCRYPTION_KEY`                 | 32 baytlıq təsadüfi açar (gizli), aşağıya baxın |
| `ADMIN_EMAILS`                         | Admin olacaq e-poçt(lar), vergüllə              |
| `SITE_NOINDEX`                         | `1` (test sayt Google-da görünməsin)            |
| `CURRENCY_RATES`                       | `cbar`                                          |
| `ALLOW_MOCK_PAYMENTS`                  | `1`                                             |
| `ALLOW_MOCK_BOOKING`                   | `1`                                             |
| `KYC_PROVIDER`                         | `mock`                                          |
| `ALLOW_MOCK_KYC`                       | `1`                                             |
| `PHONE_VERIFIER`                       | `mock`                                          |
| `ALLOW_MOCK_PHONE`                     | `1`                                             |

`FIELD_ENCRYPTION_KEY` yaratmaq üçün kompüterdə terminalda:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Bu açarı saxlayın: dəyişsə, şifrələnmiş məlumatlar (Telegram, bildiriş abunələri, iddialar) oxunmaz.

İlk deploy bazada cədvəlləri yaradır və ölkə/viza məlumatlarını yükləyir. Sonrakı deploy-lar məlumatlara toxunmur (admin dəyişiklikləri qalır).

## 3. Supabase: giriş linkləri

Deploy bitəndən sonra Vercel ünvanı görünür (məs. `https://traveller-abc.vercel.app`).

Supabase → **Authentication → URL Configuration**:

- **Site URL**: `https://traveller-abc.vercel.app`
- **Redirect URLs**: `https://traveller-abc.vercel.app/**`

Bunsuz e-poçtdakı giriş linki işləməz. Supabase-in pulsuz e-poçt xidməti saatda yalnız bir neçə məktub göndərir. Çox test edəcəksinizsə, **Authentication → SMTP** bölməsində Resend kimi öz SMTP-nizi qoşun.

## 4. Yoxlama

- Sayta daxil olun, `ADMIN_EMAILS`-dəki e-poçtla giriş edin. Menyuda **Admin** görünməlidir.
- Səyahət yoldaşında SMS kodu demo rejimindədir: kod Vercel → layihə → **Logs** bölməsində görünür.
- Premium və bilet bronu test ödənişi ilə işləyir, pul tutulmur.

## Real hostinqə keçəndə

`SITE_NOINDEX` silinir, `NEXT_PUBLIC_SITE_URL` domenə yazılır, `ALLOW_MOCK_*` silinir, real açarlar əlavə olunur və worker ayrıca serverdə işə salınır.
