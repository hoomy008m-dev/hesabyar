# چک‌لیست انتشار تجاری حساب‌یار

## ۱) ترتیب ادغام PRها
#227 ← #242 ← #243 ← #244 ← #245 ← #246 ← #228 ← #247
(هر PR روی قبلی سوار است. اگر #243 و #228 هر دو کش را v229 کرده‌اند، دومی باید v230 شود؛ #247 اکنون v230 است.)

## ۲) Supabase
1. پروژه بساز؛ در `cloud-config.js` فقط آدرس و کلید عمومی (anon) را بگذار. کلید service_role هرگز در مخزن نباشد.
2. مایگریشن‌ها را به ترتیب نام فایل اجرا کن (`supabase db push`).
3. تست جداسازی مشتریان: `supabase/tests/run.sh` روی Postgres.

## ۳) پرداخت زرین‌پال
1. `supabase secrets set ZARINPAL_MERCHANT_ID=... SITE_URL=...`
2. `supabase functions deploy payment-start` و `supabase functions deploy payment-verify --no-verify-jwt`
3. در جدول `plans` قیمت پلن‌ها (تومان) را وارد کن. مبلغ فقط از همین جدول خوانده می‌شود.
4. یک پرداخت آزمایشی (sandbox) انجام بده و ردیف `subscriptions` را بررسی کن.

## ۴) تست سخت‌افزار
چاپ فیش روی چاپگر حرارتی واقعی (۵۸ و ۸۰ میلی‌متر) و اسکنر بارکد.

## ۵) پیش از انتشار
- `npm run test:syntax` و `node --test tests/*.test.cjs`
- نسخه کش `sw.js` بالا رفته باشد.
- خروجی پشتیبان را باز و بازیابی کن.
