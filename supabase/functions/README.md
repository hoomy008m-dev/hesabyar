# توابع پرداخت (Supabase Edge Functions)

- `payment-start`: کاربر وارد شده، با `{workspaceId, planCode}` فراخوانی می‌کند؛ مبلغ از جدول `plans` خوانده می‌شود، نه از مرورگر. آدرس پرداخت زرین‌پال را برمی‌گرداند.
- `payment-verify`: بازگشت مرورگر از درگاه. پرداخت فقط پس از استعلام server-to-server (`verify.json`، کد ۱۰۰ یا ۱۰۱) اشتراک را فعال می‌کند. با `--no-verify-jwt` مستقر شود.

Secretهای لازم (با `supabase secrets set`؛ هرگز در مخزن نگذارید):
`ZARINPAL_MERCHANT_ID`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`PAYMENT_CALLBACK_URL` (آدرس https تابع payment-verify), `PAYMENT_RETURN_URL` (صفحه‌ی بازگشت در برنامه), `ALLOWED_ORIGIN` (دامنه‌ی برنامه).
