# HamTerm — Release & QA Checklist

آخرین بازبینی: ۱۴۰۵/۱۰/۰۶

## بررسی‌های خودکار

- [x] Syntax check فایل‌های JavaScript اصلی، Workspace، ماسکات، Product V2 و Service Worker.
- [x] تست رجیستری ابزارهای Agent و parser قصد.
- [x] Type-check تابع hamterm-agent.
- [x] Type-check تابع hamterm-university.
- [x] اعتبارسنجی ساختار برنامه، شناسه‌ها و دارایی‌های ارجاع‌شده.
- [x] بررسی وجود فایل‌های Migration موردنیاز.
- [x] اعتبارسنجی رابط تایمر، هدف‌ها، یادآوری، حالت زنده، چندعاملی و Moodle connector.
- [x] ساخت Browser Preview Artifact در CI.
- [x] انتشار GitHub Pages با Service Worker cache v25.

## Smoke testهای دیتابیس که اجرا شدند

- [x] صف یادآوری: ایجاد job سررسیدشده در تراکنش rollback-only، اجرای process_due_agent_jobs و بررسی ایجاد notification و completed شدن job.
- [x] لغو یادآوری: اجرای cancel_agent_job تحت نقش authenticated و بررسی نتیجه.
- [x] Supabase Vault: ذخیره، به‌روزرسانی، خواندن با service_role و حذف توکن تصادفی در تراکنش rollback-only.
- [x] مجوزها: authenticated اجازهٔ اجرای read/store/delete توکن Moodle ندارد؛ service_role مجاز است.
- [x] Student Ideas: خواندن و به‌روزرسانی رکورد مالک در تراکنش rollback-only.
- [x] pg_cron: job فعال است و cron.job_run_details اجرای موفق زمان‌بند را نشان داده است.

## وضعیت انتشار Backend

- [x] hamterm-agent فعال، verify_jwt=true.
- [x] hamterm-university فعال، verify_jwt=true.
- [x] Supabase Vault برای توکن Moodle.
- [x] pg_cron برای صف یادآوری.
- [x] RLS روی جداول کاربرمحور.

## بررسی‌های دستی که هنوز لازم‌اند

- [ ] بازکردن نسخهٔ آنلاین در Chrome دسکتاپ و مرورگر موبایل.
- [ ] تست طراحی و پیمایش در عرض‌های 320px، 360px، 390px، تبلت و دسکتاپ.
- [ ] نصب PWA روی Android و iOS و بررسی آفلاین.
- [ ] تست میکروفون و SpeechRecognition فارسی روی دستگاه‌های مختلف.
- [ ] تست SpeechSynthesis و صدای فارسی روی دستگاه‌های مختلف.
- [ ] تست حضور زنده، درخواست دوستی، اتاق و پیام با دو حساب ناشناس مستقل.
- [ ] تست واقعی اتصال Moodle با Web Service Token معتبر و مجوزهای واقعی دانشگاه.
- [ ] بررسی اعلان‌ها روی مرورگر واقعی و رفتار هنگام بسته بودن PWA.
- [ ] نصب Browser Companion از artifact و تست مجوز per-origin و خواندن صفحه.
- [ ] تست پرکردن فیلد متنی امن پس از تأیید؛ اطمینان از عدم ارسال فرم.

## محدودیت‌های صریح تست

- تست‌های CI، syntax، type-check و smoke test دیتابیس موفق بوده‌اند؛ این‌ها جایگزین E2E مرورگر واقعی نیستند.
- تست اتصال Moodle با توکن واقعی انجام نشده است؛ فقط مسیر امن Vault و کد connector بررسی شده‌اند.
- Web Push برای PWA بسته فعال نشده است؛ job سرور اجرا می‌شود و notification را در دیتابیس ذخیره می‌کند.
- صدای زنده به پشتیبانی Web Speech API مرورگر وابسته است.
- به‌علت نبود دسترسی به دو مرورگر کاربر و توکن دانشگاه، حضور زندهٔ واقعی بین دو حساب و Moodle واقعی تأیید نشده‌اند.

## معیار انتشار

تا زمانی که چک‌لیست‌های دستی انجام نشده‌اند، محصول را «نسخهٔ آزمایشی آنلاین» معرفی کن، نه محصول E2E تأییدشده یا آمادهٔ انتشار عمومی.
