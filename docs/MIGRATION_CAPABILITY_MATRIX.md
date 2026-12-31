# ماتریس اولیهٔ قابلیت‌ها برای مهاجرت کامل حساب‌یار

> وضعیت: snapshot اولیهٔ ممیزی مخزن `main` در ۱۴۰۵/۱۰/۱۰. این سند فهرست کشف‌شده از نام فایل‌ها و تست‌های موجود است؛ به‌تنهایی اثبات نمی‌کند هر قابلیت کامل، متصل به UI یا آمادهٔ بهره‌برداری است. وضعیت انتقال به Next.js در همهٔ ردیف‌ها «شروع نشده» است مگر بعداً با شواهد تست به‌روزرسانی شود.

## قواعد استفاده از ماتریس

- فایل‌های JavaScript فعلی مرجع رفتار legacy هستند تا زمانی که مهاجرت و برابری عملکرد هر قابلیت اثبات شود.
- فایل تستِ هم‌نام یا مرتبط، وجود پوشش آزمایشی را نشان می‌دهد؛ نه لزوماً پوشش کامل همهٔ مسیرها.
- برای هر ردیف باید پیش از انتقال، قرارداد داده، کلیدهای ذخیره‌سازی، مجوزها، side effectهای مالی، رویدادهای audit، مسیرهای UI و تست‌های وابسته شناسایی شوند.
- «مهاجرت‌شده» فقط وقتی ثبت می‌شود که کد مقصد، آزمون واحد/یکپارچه و E2E متناظر و بررسی حفظ داده وجود داشته باشد.

## ماتریس دامنهٔ کشف‌شده

| حوزه | کد مرجع موجود در مخزن | شواهد تست موجود | اولویت مهاجرت |
|---|---|---|---|
| هسته مالی و تراکنش‌ها | `app-core.js`, `domain/money.js`, `financial-posting.js`, `app-security.js` | `financial-core`, `financial-integration`, `financial-posting`, `money`, `transaction-edit`, `linked-financial-records` | هستهٔ مشترک؛ پیش‌نیاز همهٔ پنل‌ها |
| دفتر کل و گزارش‌ها | `financial-reports.js`, `financial-reports-ui.js`, `report-builder.js`, `financial-intelligence.js` | `financial-reports`, `financial-reports-ui`, `report-builder`, `financial-reports-export` | هستهٔ مشترک |
| حساب، workspace و نقش‌ها | `account.js`, `role-access.js`, `industry-workspaces.js`, `industry-profile.js` | `account-page`, `industry-workspaces`, `role-access`, `workspace-industry-profile`, `industry-profile-persistence` | هویت و tenant پیش از پنل‌ها |
| رمزنگاری، همگام‌سازی و بازیابی | `vault-bootstrap.js`, `crypto-backup.js`, `backup-validation.js`, `cloud-config.js` | `csv-crypto`, `backup-validation`, `accounting-sync-recovery`, `recovery-restore-wiring`, `workspace-vault-migration` | پیش‌نیاز مهاجرت داده |
| حسابداری و عملیات کافه/رستوران | `cafe-core.js`, `cafe-pos-core.js`, `cafe-pos.js`, `restaurant-core.js`, `restaurant-ops.js`, `restaurant-backoffice.js`, `restaurant-plus.js` | `cafe-pos`, `restaurant-core`, `restaurant-ops`, `restaurant-workflow`, `restaurant-complete` | نخستین پنل عملیاتی |
| آشپزخانه، توزیع سفارش و چاپ | `restaurant-dispatch.js`, `restaurant-escpos.js`, `restaurant-plus-ui.js`, `restaurant-backoffice-ui.js` | `restaurant-dispatch`, `restaurant-escpos`, `restaurant-station-print-routing`, `restaurant-print-width` | همراه پنل رستوران |
| وفاداری و پرداخت رستوران | `restaurant-loyalty.js` و عملیات مالی مشترک | `restaurant-loyalty`, `restaurant-loyalty-accounting`, `cafe-card2card` | همراه پنل رستوران |
| فروشگاه، پوشاک و تنوع کالا | `retail-shifts.js`, `apparel-variants.js` و `business-operations.js` | `retail-shifts`, `apparel-business`, `apparel-variants` | پس از قراردادهای هسته |
| پورسانت فروش | `sales-commission.js` | `sales-commission`, `module-ledger-dates-commission` | پنل فروش/بازرگانی |
| منابع انسانی و حضور و غیاب | `hr-attendance.js` | `hr-attendance`, `hr-wiring` | پنل منابع انسانی |
| CRM و قیف فروش | `crm-pipeline.js` | `crm-pipeline`, `crm-wiring` | پنل شرکت/خدمات |
| آموزش و شهریه | `education-tuition.js` | `education-tuition`, `education-wiring` | پنل آموزش |
| پیمانکاری و پیشرفت پروژه | `contracting-progress.js` | `contracting-progress`, `contracting-wiring` | پنل پیمانکاری |
| سفارش کار و خدمات | `service-workorders.js` | `service-workorders` | پنل شرکت/خدمات |
| پخش و مسیر توزیع | `distribution-routes.js` | `distribution-routes`, `distribution-wiring` | پنل پخش |
| برنامه‌ریزی تولید | `production-planning.js` | `production-planning`, `production-wiring` | پنل تولید |
| کلینیک و نوبت‌دهی | `clinic-appointments.js` | `clinic-appointments`, `clinic-wiring` | پنل کلینیک؛ نیازمند ممیزی حریم خصوصی |
| حواله و اسناد ماژولی | `module-vouchers.js` | `module-vouchers` | بر اساس وابستگی‌های مالی |
| موتور گردش‌کار | `workflow-engine.js`, `workflow-persistence.js` | `workflow-engine`, `workflow-persistence` | زیرساخت مشترک پنل‌ها |
| PWA و چرخهٔ عمر آفلاین | `sw.js`, `vault-bootstrap.js` | `service-worker`, `pwa-e2e/offline`, `service-worker` E2E | حفظ در تمام مراحل |

## قابلیت‌های SaaS و زیرساخت ابری

در مخزن، migrationها و توابع زیر کشف شده‌اند:
- هویت و فضای کاری: `202612140001_secure_user_accounts.sql` و `202612150001_workspace_invitations.sql`
- محدودیت‌های vault و revision: `202612150002_harden_encrypted_vault_constraint.sql` و `202612150003_guard_vault_revision.sql`
- نوع صنعت workspace: `202612260001_workspace_industry_profile.sql` و `202612280003_more_industry_keys.sql`
- اشتراک و پرداخت: `202612280001_workspace_subscriptions.sql`, `202612280002_payment_intents.sql`, و توابع `payment-start` و `payment-verify`
- آزمون‌های PostgreSQL واقعی/RLS: `supabase/tests/10_tenant_isolation.sql`, `20_subscriptions.sql`, `30_payments.sql`

وجود migration یا function به معنی کامل‌بودن چرخهٔ تجاری، فعال‌بودن تنظیمات محیط production یا اتصال همهٔ پنل‌ها نیست. مسیرهای onboarding، entitlement در تمام APIها، پرداخت واقعی، webhook/idempotency، مدیریت مرکزی SaaS و جداسازی تمام داده‌های محلی و ابری باید جداگانه ممیزی شوند.

## شکاف‌های لازم برای تکمیل ممیزی

1. استخراج تمام کلیدهای localStorage/sessionStorage و تعیین مالکیت هر کلید بر اساس user و workspace.
2. نگاشت تمام صفحه‌ها، drawerها، مسیرها، فرم‌ها و نقاط ورود به قابلیت‌های جدول بالا.
3. ترسیم وابستگی هر عملیات مالی به سند حسابداری، موجودی، خزانه، پرداخت و audit log.
4. بررسی هر ماژول از نظر مجوزهای role/tenant/industry و اثبات آزمون منفی cross-tenant.
5. ساخت تست‌های parity برای انتقال دادهٔ legacy به مدل مقصد و مسیر بازگشت.
6. تعیین وضعیت دقیق هر پنل: موجود در کد، متصل به UI، قابل استفاده، و آزمون‌شده؛ این وضعیت‌ها نباید با هم یکی فرض شوند.

## وضعیت مهاجرت Next.js

- برنامهٔ `apps/web` در حال حاضر فقط foundation مستقل App Router است.
- هنوز اتصال production به احراز هویت، PostgreSQL، داده‌های مالی legacy، tenant، billing یا پنل‌های عملیاتی اثبات نشده است.
- برنامهٔ مهاجرت باید کل ماتریس بالا را پوشش دهد؛ اولویت رستوران ترتیب تحویل را تعیین می‌کند، نه حذف یا کنارگذاشتن سایر حوزه‌ها.
