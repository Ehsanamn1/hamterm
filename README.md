# هم‌ترم | HamTerm

هم‌ترم یک دستیار دانشجویی فارسی و Agent-first برای گفت‌وگو، برنامه‌ریزی ترم، تمرکز، اتاق‌های مطالعه و شبکهٔ دانشجویی است.

- **نسخهٔ آنلاین:** https://ehsanamn1.github.io/hamterm/
- **مخزن:** https://github.com/Ehsanamn1/hamterm
- **زبان رابط:** فارسی، RTL، Vazirmatn
- **ساختار فرانت‌اند:** HTML/CSS/JavaScript استاتیک + PWA
- **Backend:** Supabase Auth / Postgres / Edge Functions / Realtime / Vault / pg_cron

## پنج بخش اصلی

- **گفت‌وگو:** چت با Agent، اجرای ابزارهای تحصیلی، Retry، جست‌وجوی گفتگو و حالت سه‌همیاری.
- **برنامه:** درس‌ها، تکالیف، تقویم و ورود ICS.
- **تمرکز:** تایمر ۲۵/۵۰/۹۰ دقیقه، تاریخچه، مجموع مطالعه، زنجیره و نمودار هفت‌روزه.
- **اتاق:** اتاق مطالعه، حضور زنده، دوست‌یابی، دعوت، پیام و فید.
- **بیشتر:** هدف‌ها، دفتر ایده‌ها، فایل‌ها، حافظه، تنظیمات شخصیت Agent، یادآوری‌ها و اتصال Moodle.

## اجرای محلی

پروژه فرانت‌اند استاتیک است و به نصب وابستگی در زمان اجرا نیاز ندارد:

```bash
python -m http.server 8000
```

سپس `http://localhost:8000` را باز کن. برای احراز هویت ناشناس، Realtime و Edge Functions باید Supabase URL و publishable key موجود در پیکربندی فرانت‌اند معتبر باشند. استفاده از localhost یا HTTPS برای PWA بهتر است.

## Backend

- `hamterm-agent`: Edge Function احراز هویت‌شده برای چت و ابزارهای Agent.
- `hamterm-university`: Edge Function احراز هویت‌شده برای Moodle Web Services.
- `agent_jobs` و `notifications`: صف یادآوری زمان‌بندی‌شده با pg_cron.
- Supabase Vault: نگه‌داری رمزگذاری‌شدهٔ Moodle Web Service Token.
- RLS: جداسازی داده‌ها در سطح کاربر.

## راه‌اندازی اتصال Moodle

اتصال فقط با Web Service Token رسمی کار می‌کند. مدیر سامانه باید Web Services و REST را فعال کند، External Service با توابع موردنیاز بسازد و توکن صادر کند. در HamTerm فقط همان Token وارد می‌شود؛ نه رمز عبور، Cookie یا کد MFA.

دامنهٔ فعلی پیکربندی‌شده: `https://elearn.ut.ac.ir`. اگر دانشگاه سرویس را فعال نکرده باشد، اتصال انجام نمی‌شود. بهستان هنوز API رسمی تأییدشده ندارد.

## تست‌ها

```bash
node --check app.js
node --check cloud-client.js
node --check companion.js
node --check workspace.js
node --check phase1.js
node --check product-v2.js
node --check sw.js
node scripts/validate.mjs
```

GitHub Actions بررسی نحوی، تست رجیستری ابزارها، Type-check دو Edge Function و اعتبارسنجی ساختار برنامه را اجرا می‌کند.

جزئیات تست‌های انجام‌شده و محدودیت‌های تست واقعی در `docs/QA_STATUS.md` آمده است.

## محدودیت‌های مهم

- حالت صوتی از Web Speech API مرورگر استفاده می‌کند؛ تمام‌دوطرفه و مستقل از مرورگر نیست.
- چندعاملی شامل سه نقش داخلی و یک مرحلهٔ تلفیق است، نه شبکه‌ای از Agentهای مستقل کاربران.
- صف پس‌زمینه فعلاً یادآوری را اجرا و اعلان را در دیتابیس ثبت می‌کند. Web Push هنگام بسته‌بودن PWA فعال نیست.
- کنترل Chrome/کامپیوتر، ارسال خودکار ایمیل، خرید و اجرای فرم در سایت‌های دیگر وجود ندارد.
- اتصال Moodle تا زمان دریافت Token معتبر و فعال‌سازی سرویس از طرف دانشگاه تأییدشده نیست.
- تست کامل مرورگر واقعی و دو حساب مستقل هنوز انجام نشده است.
