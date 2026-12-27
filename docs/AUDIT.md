# ممیزی فاز ۰ — ورود بی‌اصطکاک و نقطهٔ شروع چت

**تاریخ ممیزی:** 2026-12-27  
**مخزن:** [Ehsanamn1/hamterm](https://github.com/Ehsanamn1/hamterm)  
**دامنه:** بررسی وضعیت واقعی مخزن و اصلاح محدود Phase 0؛ بدون بازنویسی معماری و بدون تغییر Schema یا داده‌های Supabase.

## ۱. معماری واقعی مخزن

فرض React + Vite + Tailwind در Master Prompt با وضعیت مخزن مطابقت ندارد:

- فرانت‌اند فعلی یک وب‌اپ استاتیک HTML/CSS/JavaScript است.
- فایل‌های اصلی در ریشهٔ مخزن هستند: `index.html`, `app.js`, `cloud-client.js`, `companion.js`, `workspace.js`.
- `package.json` در ریشه وجود ندارد؛ بنابراین دستور `npm run build` برای این نسخه تعریف نشده است.
- انتشار از GitHub Pages و Workflow موجود در `.github/workflows/pages.yml` انجام می‌شود. Workflow بررسی نحوی JavaScript و `scripts/validate.mjs` را اجرا می‌کند و سپس فایل‌های استاتیک را منتشر می‌کند.
- Backend پروژهٔ Supabase با شناسهٔ `meumpgygyrwojcmupxec` است. وضعیت پروژه هنگام ممیزی `ACTIVE_HEALTHY` بود.
- Edge Function با نام `hamterm-agent` هنگام ممیزی `ACTIVE`، نسخهٔ ۱۲ و `verify_jwt=true` بود. Handler با `withSupabase({ auth: "user" })` اجرا می‌شود.

## ۲. یافته‌های Zero-Auth

### مواردی که از قبل وجود داشتند

- کلاینت Supabase از Publishable Key استفاده می‌کند؛ کلید محرمانهٔ Provider در کد مرورگر قرار نگرفته است.
- نشست با `getSession()` بررسی می‌شود.
- در نبود نشست، `signInAnonymously()` اجرا می‌شود.
- `onAuthStateChange()` برای تغییر نشست ثبت شده است.
- `persistSession: true` و `autoRefreshToken: true` فعال‌اند.
- داده‌ها با `auth.uid()` به مالک هر ردیف محدود شده‌اند.

### موارد اصلاح‌شده در این فاز

- Route یا صفحهٔ مستقل Login، Signup یا Auth Callback در HTML/ناوبری فعال وجود نداشت؛ با این حال کد قدیمیِ renderer فرم ایمیل/رمز عبور در کلاینت باقی مانده بود. این کد مرده حذف شد.
- `detectSessionInUrl` غیرفعال شد؛ در نسخهٔ فعلی مسیر OAuth/Auth Callback نداریم.
- ورود مستقیم به ریشهٔ سایت اکنون نمای گفت‌وگو را باز می‌کند، نه صفحهٔ «امروز».
- مقدار اولیهٔ کاربر کاملاً جدید از درس‌ها، تکالیف و دستورهای نمونه خالی شد تا دادهٔ ساختگی در اولین همگام‌سازی به Supabase منتقل نشود.
- داده‌های ذخیره‌شدهٔ کاربران فعلی و Schema دیتابیس تغییر یا حذف نشدند.
- نسخهٔ کش PWA و پارامتر cache-busting فایل‌های JS به v18 ارتقا یافت.
- تست‌های اعتبارسنجی Phase 0 به `scripts/validate.mjs` اضافه شدند.

## ۳. وضعیت RLS

سیاست‌های زندهٔ جدول‌های اصلی در دیتابیس با Query فقط‌خواندنی بررسی شدند. جدول‌های `profiles`, `courses`, `tasks`, `standing_instructions`, `agent_messages`, `memories`, `agent_runs`, `approvals`, `audit_events`, `calendar_events` و `documents` سیاست مالکیت‌محور دارند.

برای جدول‌های دارای `user_id`، شرط خواندن/نوشتن برابری `auth.uid()` با `user_id` است؛ جدول `profiles` مالکیت را با `id` کنترل می‌کند. نقش policyها `authenticated` است. طبق مدل Supabase، کاربر Anonymous نیز در Postgres با نقش `authenticated` کار می‌کند؛ بنابراین شرط مالکیت UID همچنان ضروری است و صرفاً محدود کردن policy به role کافی نیست.

**هیچ Migration، تغییر مجوز، حذف جدول یا تغییر داده‌ای در این فاز اجرا نشد.**

## ۴. گام دستی لازم در Supabase Dashboard

وضعیت روشن/خاموش بودن گزینهٔ Anonymous Sign-Ins از طریق ابزار مدیریتی در دسترس این ممیزی قابل خواندن نبود؛ بنابراین نباید آن را فعال فرض کرد.

لطفاً در داشبورد پروژه مسیر زیر را بررسی و در صورت خاموش بودن فعال کن:

**Authentication → Sign In / Providers → Anonymous Sign-Ins → ON**

راهنمای رسمی: https://supabase.com/docs/guides/auth/auth-anonymous

تا وقتی این گزینه روشن نباشد، ساخت نشست اولین بازدیدکننده شکست می‌خورد و بنر خطای اتصال نشان داده می‌شود. فعال‌کردن CAPTCHA/Turnstile و محدودیت نرخ برای محافظت از ایجاد انبوه کاربران ناشناس نیز پیش از انتشار گسترده باید بررسی شود.

## ۵. محدودیت‌های ذاتی نشست ناشناس

- نشست ناشناس به مرورگر و دستگاه فعلی وابسته است.
- پاک‌کردن داده‌های سایت/Local Storage یا استفاده از دستگاه دیگر، دسترسی به همان UID ناشناس را از بین می‌برد.
- در این فاز `linkIdentity` و تبدیل اختیاری حساب ناشناس به حساب ایمیلی پیاده‌سازی نشده است.
- پاک‌سازی خودکار کاربران ناشناس قدیمی سیاست‌گذاری نشده است؛ حذف دسته‌جمعی کاربران Auth بدون طراحی Retention و تأیید جداگانه انجام نمی‌شود.

## ۶. تست‌هایی که باید از CI یا مرورگر واقعی عبور کنند

- تست‌های ایستا: نبود فرم/handler ایمیل و رمز، فعال بودن نمای چت در ریشه، وجود anonymous sign-in و listener نشست، و هم‌ترازی نسخهٔ کش.
- Workflow مخزن بررسی‌های `node --check` و Validator را اجرا می‌کند؛ نتیجهٔ نهایی CI این Branch باید قبل از ادعای Build سبز بررسی شود.
- تست واقعی دو مرورگر ناشناس، Refresh و جداسازی دادهٔ دو UID هنوز از این محیط انجام نشده است.
- روشن‌بودن Anonymous Sign-Ins در Dashboard هنوز به تأیید دستی نیاز دارد.

## ۷. خارج از دامنهٔ این فاز

طراحی کامل Muse-grade، بازطراحی Mascot و هشت State، حذف ساختار چندصفحه‌ای و جایگزینی آن با Canvas، استریم واقعی پاسخ، Generative UI، Approval Engine کامل و Syllabus Parser در فازهای بعدی‌اند. این Branch هنوز به معنی تکمیل Phase 1 تا Phase 8 نیست.
