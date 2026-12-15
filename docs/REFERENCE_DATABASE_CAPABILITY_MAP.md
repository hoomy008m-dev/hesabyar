# نقشه قابلیت‌های دیتابیس مرجع حسابداری برای حساب‌یار

## هدف و روش استفاده

این سند حاصل استخراج ساختار دو فایل SQL Server موجود در مخزن مرجع است. از دیتابیس به‌عنوان **مرجع دامنه و رفتارهای مورد انتظار** استفاده می‌شود؛ نه برای کپی‌کردن مستقیم پیاده‌سازی قدیمی یا انتقال اطلاعات نمونه/شخصی. نام‌گذاری قدیمی جدول‌ها حفظ شده تا ردیابی روابط و رویه‌ها ممکن باشد.

## پوشش استخراج تأییدشده

| دیتابیس | جدول | View | Stored Procedure | Trigger | کلید اصلی | کلید خارجی ثبت‌شده |
|---|---:|---:|---:|---:|---:|---:|
| AccountingData | 8 | 0 | 14 | 0 | 7 | 0 |
| DB11405 | 114 | 6 | 164 | 0 | 110 | 0 |

برای هر دو دیتابیس، ستون‌ها، نوع داده، ایندکس‌ها، قیود، شمار ردیف‌ها و متن تعریف اشیای برنامه‌پذیر استخراج شده است. این گزارش، **استخراج ساختار و منطق SQL** است؛ نه کپی همه رکوردهای عملیاتی به حساب‌یار.

## دامنه‌های قابلیت در DB11405

### 1. دفتر حسابداری دوبل و اسناد
- هسته اسناد: `tbl_acc_doc_master`, `tbl_acc_doc_detail`, `tbl_acc_doc_desc`
- کدینگ و گروه‌بندی حساب‌ها: `tbl_coa`, `tbl_coa_gp`, `tbl_balance_nature`
- رویه‌های شاخص: `StP_ِAccounting_default_coding`, `StP_All_doc`, `StP_r_Acc_Doc_*`
- قابلیت‌های قابل اقتباس: درخت حساب‌ها، ثبت سند دستی و سیستمی، کنترل توازن بدهکار/بستانکار، دفتر روزنامه/کل/معین، تراز آزمایشی، بستن حساب‌های موقت و گزارش سود و زیان.

### 2. خزانه، دریافت و پرداخت، بانک و چک
- موجودیت‌ها: `tbl_payment_master/detail`, `tbl_cash_desk`, `tbl_banks`, `tbl_chek`, `tbl_check_category`, `tbl_clearing`
- تسهیلات و اقساط: `tbl_loans_and_installments_master/detail`, `tbl_Installment_master/detail`, `tbl_Installmen_clearing`
- رویه‌های شاخص: `StP_Doc_in_Banks`, `StP_r_Doc_in_Banks`, `SP_r_Chek_*`, `Stp_r_Installment`
- قابلیت‌های قابل اقتباس: صندوق و حساب بانکی، دریافت/پرداخت چندروش، چک دریافتی/پرداختی و وضعیت‌های چرخه عمر، واگذاری و وصول، مغایرت‌گیری، اقساط و گردش نقدینگی.

### 3. اشخاص، مشتریان، تأمین‌کنندگان و شعب
- موجودیت‌ها: `tbl_ofc`, `tbl_ofc_gp`, `tbl_person`, `tbl_person_gp`, `tbl_person_related_people`, `tbl_Branch`, `tbl_area`, `tbl_city`, `tbl_province`
- قابلیت‌های قابل اقتباس: دفتر اشخاص با نقش‌های چندگانه، مانده طرف حساب، اطلاعات تماس/نشانی، گروه‌بندی، شعب و مراکز هزینه.

### 4. کالا، خدمات، فروش و خرید
- کالا و ویژگی‌ها: `tbl_goods`, `tbl_goods_gp`, `tbl_goods_type`, `tbl_goods_barcode`, `tbl_goods_pack`, `tbl_goods_pack_value`, `tbl_property*`
- اسناد تجاری: `tbl_master`, `tbl_detail`, `tbl_detail_ex`, `tbl_master_tax_info`, `tbl_master_location`
- قیمت و تخفیف: `tbl_price_list`, `tbl_price_gp`, `tbl_cmp*`, `tbl_weekly_discounts`
- قابلیت‌های قابل اقتباس: فاکتور خرید/فروش، پیش‌فاکتور، برگشت از خرید/فروش، چندسطح قیمت، واحد و بسته‌بندی، بارکد، مالیات و تخفیف، خدمات و ردیابی سود ناخالص.

### 5. انبار و گردش موجودی
- موجودیت‌ها: `tbl_depot`, `tbl_depot_master`, `tbl_depot_detail`, `tbl_goods_stock`, `tbl_serial`, `tbl_detail_property`
- رویه‌های شاخص: `StP_Goods_Stock*`, `StP_r_Inventory*`, `StP_r_Goods_Card*`, `StP_r_Inve_Transfer`
- قابلیت‌های قابل اقتباس: چند انبار، رسید/حواله، انتقال بین انبارها، کاردکس کالا، موجودی اول دوره، شمارش و اصلاح موجودی، سریال/ویژگی کالا و کنترل کسری/اضافه.

### 6. تولید، بهای تمام‌شده و پروژه
- موجودیت‌ها: `tbl_production_formula`, `tbl_production_formula_goods_detail`, `tbl_production_formula_cost_detail`, `tbl_cost_ser_master/detail`, `tbl_projects`
- قابلیت‌های قابل اقتباس: فرمول ساخت، مصرف مواد اولیه، محصول تولیدی، هزینه مستقیم/غیرمستقیم، بهای تمام‌شده و سودآوری پروژه/سفارش.

### 7. فروش سریع، صندوق فروشگاهی و رستوران
- موجودیت‌ها: `tbl_fastSale_Reception`, `tbl_pos_setting`, `tbl_restaurant_stock`, `tbl_fact_Setting`
- قابلیت‌های قابل اقتباس: فروش سریع، اتصال فروش به صندوق و موجودی، چاپ فاکتور و جریان فروش شعبه‌ای.

### 8. منابع انسانی، دسترسی و ارتباط با مشتری
- موجودیت‌ها: `tbl_personnel_info`, `tbl_personnel_function`, `tbl_salary`, `tbl_user*`, `tbl_crm_work*`, `tbl_sms*`
- قابلیت‌های قابل اقتباس: اطلاعات کارکنان، حقوق، نقش‌ها و مجوزها، ثبت پیگیری مشتری و اعلان‌ها.

## نکته معماری مهم

در گزارش catalog برای DB11405 هیچ Foreign Key ثبت‌شده‌ای دیده نشد؛ با وجود 110 کلید اصلی. بنابراین روابط واقعی احتمالاً عمدتاً با ستون‌های شناسه و در منطق Stored Procedureها/برنامه برقرار شده‌اند. **نباید صرفاً از روی نام ستون‌ها رابطه قطعی فرض شود.** پیش از طراحی مدل جدید، joinها و قواعد هر گردش باید از متن رویه‌ها استخراج و با کلیدهای منطقی و آزمون‌های یکپارچگی مستند شوند.

## ترتیب پیشنهادی پیاده‌سازی در حساب‌یار

1. تثبیت دفتر کل، کدینگ حساب‌ها، اسناد و قواعد تولید سند خودکار.
2. تکمیل طرف حساب‌ها و گردش دریافت/پرداخت، بانک، صندوق، چک و اقساط.
3. ساخت کالا/خدمات، فاکتور خرید/فروش و اتصال قطعی آن‌ها به دفتر کل.
4. ساخت چندانباره، کاردکس و انتقال/اصلاح موجودی.
5. مالیات، تخفیف، قیمت‌گذاری، گزارش‌های مدیریتی و بهای تمام‌شده.
6. شعب، فروش سریع/POS، تولید، پروژه و حقوق و دستمزد.

## پیاده‌سازی انجام‌شده در حساب‌یار

ماژول `business-operations.js` اکنون به راه‌انداز امن برنامه و کش آفلاین PWA متصل است و داده‌ها را در کلیدهای مخزن رمزگذاری‌شده نگه می‌دارد. قابلیت‌های اجرایی فعلی:

- تعریف اشخاص با نقش مشتری، تأمین‌کننده یا هر دو.
- تعریف کالا و خدمت، کد، واحد، قیمت، بهای اولیه، نرخ مالیات و موجودی اول دوره در انبار انتخابی.
- تعریف چند انبار، انتقال موجودی بین انبارها، شمارش و اصلاح کسری/اضافی و ثبت فاکتور فروش، خرید و برگشت.
- ثبت تسویه نقدی/بانکی اولیه و تسویه‌های بعدی و محاسبه مانده اشخاص.
- ثبت گردش موجودی با جلوگیری از موجودی منفی و ارزش‌گذاری میانگین موزون در سطح کالا/انبار.
- تولید سند دوبل متوازن برای فاکتورها، مالیات، بهای تمام‌شده، موجودی اول دوره و تسویه‌ها؛ اسناد این ماژول در همگام‌سازی دفتر کل حفظ می‌شوند.
- تعریف فرمول تولید، مصرف مواد اولیه، ثبت محصول ساخته‌شده، هزینه سربار و انتقال ارزش مواد به موجودی محصول نهایی.
- خروجی CSV فاکتورها.

این بخش، پیاده‌سازی عملیاتی نخست است؛ هنوز معادل کامل همه ۱۶۴ رویه ذخیره‌شده دیتابیس نیست. قابلیت‌های باقیمانده شامل کدینگ تفصیلی کامل و اسناد دستی پیشرفته، مدیریت چک و مغایرت بانکی یکپارچه با فاکتور، بارکد و واحدهای چندگانه، لیست قیمت و تخفیف‌های پلکانی، سریال/ویژگی کالا، شعب و مراکز هزینه، پروژه و حقوق و دستمزد، فروش سریع/POS و گزارش‌های رسمی مالیاتی است.

## اصول اقتباس

- ساختار داده و قواعد کسب‌وکار بازطراحی می‌شوند تا با معماری امن فعلی حساب‌یار و مخزن رمزگذاری‌شده آن سازگار باشند.
- هیچ رکورد نمونه یا اطلاعات محرمانه دیتابیس مرجع وارد محصول یا تست‌ها نمی‌شود.
- هر گردش مالی باید اتمیک باشد: سند، موجودی، مانده طرف حساب و پرداخت یا همگی ثبت شوند یا همگی rollback شوند.
- حذف فیزیکی سوابق مالی ممنوع؛ اصلاح/ابطال باید تاریخچه و ردپای ممیزی را حفظ کند.
- سازگاری با نسخه‌های قبلی vault و امکان مهاجرت برگشت‌پذیر الزامی است.

## Implemented in Hesabyar (2026-12-15)

The new business-operations.js module adds an operational first slice of the reference database domain:
- Customer, supplier and combined business partners.
- Product/service master data, units, prices, tax rate and opening stock.
- Warehouses and quantity stock ledger with negative-stock protection.
- Sales, purchases and both return document types.
- Integer-money line calculations, discounts, VAT, initial settlement and outstanding balances.
- Double-entry voucher generation and source-keyed persistence.
- Weighted-average stock valuation and CSV invoice export.
- Secure bootstrap loading, PWA precache and syntax/test-suite integration.

This is an initial implementation, not a claim of full parity with the reference SQL Server product. Payroll, fixed assets, production, tax filings, cheque workflows, detailed general ledger dimensions, and full legacy database migration still require schema-level mapping and implementation. The reference MDF/LDF files are not embedded into the application; only business-domain behavior is being reimplemented.