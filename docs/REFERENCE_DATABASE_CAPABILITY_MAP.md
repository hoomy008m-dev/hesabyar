# نقشه قابلیت‌های دیتابیس مرجع حسابداری برای حساب‌یار

## هدف و روش استفاده

این سند حاصل استخراج ساختار دو فایل SQL Server موجود در مخزن مرجع است. از دیتابیس به‌عنوان **مرجع دامنه و رفتارهای مورد انتظار** استفاده می‌شود؛ نه برای کپی‌کردن مستقیم پیاده‌سازی قدیمی یا انتقال اطلاعات نمونه/شخصی. نام‌گذاری قدیمی جدول‌ها حفظ شده تا ردیابی روابط و رویه‌ها ممکن باشد.

## پوشش استخراج تأییدشده

| دیتابیس | جدول | View | Stored Procedure | Trigger | کلید اصلی | کلید خارجی ثبت‌شده |
|---|---:|---:|---:|---:|---:|---:|
| AccountingData | 8 | 0 | 14 | 0 | 7 | 0 |
| DB11405 | 114 | 6 | 164 | 0 | 110 | 0 |

برای هر دو دیتابیس، ستون‌ها، نوع داده، ایندکس‌ها، قیود، شمار ردیف‌ها و متن تعریف اشیای برنامه‌پذیر استخراج شده است. این گزارش، **استخراج ساختار و منطق SQL** است؛ نه کپی همه رکوردهای عملیاتی به حساب‌یار.

## الگوی داده واقعی موجود در DB11405

این دیتابیس فقط یک اسکلت خالی نیست؛ رکوردهای عملیاتی هم دارد. توزیع ثبت‌شده نشان می‌دهد نمونه مرجع به‌شدت روی فروش رستورانی و تولید مواد/محصول متمرکز است:

- ۲۰۴ قلم کالا و خدمت، ۳۵ گروه کالا و ۵۶ طرف حساب.
- ۳۸۵ سند اصلی و ۶۸۸ ردیف سند.
- ۳۶۵ سند دریافت/پرداخت و ۷۳۰ ردیف پرداخت.
- ۵۱ فرمول تولید، ۲۰۷ ردیف مواد اولیه و ۵۱ ردیف هزینه فرمول.
- در کدهای نوع سند، ۳۸۱ فروش رستورانی، یک خرید، دو سند تولید و یک سند موجودی اول دوره دیده می‌شود؛ پرداخت‌ها نیز عمدتاً دریافت هستند.
- دیتابیس ۲۵ حساب کدینگ و یک انبار دارای رکورد دارد؛ بعضی زیرسامانه‌ها مثل بارکد، فهرست قیمت و پروژه در داده فعلی خالی‌اند.

نتیجه: ساختار مرجع قابلیت‌های وسیع‌تری از داده‌های نمونه دارد، اما نباید تصور کنیم همه ماژول‌ها در این پایگاه داده به یک اندازه استفاده شده‌اند. پیاده‌سازی حساب‌یار هم باید هم هسته عمومی حسابداری و هم گردش‌های ویژه فروش رستورانی/تولید را پوشش دهد.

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
- تعریف کالا و خدمت با گروه منوی رستورانی، تفکیک ماده اولیه/محصول نهایی، چهار گروه قیمت مشتری و قیمت اختصاصی هر کالا، کد، واحد، بهای اولیه، نرخ مالیات و موجودی اول دوره در انبار انتخابی.
- تعریف چند انبار، انتقال موجودی بین انبارها، شمارش و اصلاح کسری/اضافی و ثبت فاکتور فروش، خرید و برگشت؛ انتقال سریال‌محور با کنترل موجودی هر شماره سریال، جابه‌جایی محل نگهداری و تاریخچه ممیزی.
- فروش سریع صندوق (POS) با قیمت گروهی مشتری، سبد چندقلمی، کنترل موجودی و تسویه فوری.
- تعریف حساب‌های خزانه/بانک با کد دفتر کل و ثبت دریافت و پرداخت چک؛ گردش چک شامل دریافت/صدور، واگذاری، وصول، برگشت و عودت همراه با اسناد دوبل متوازن و تاریخچه وضعیت.
- مدیریت شعب، اتصال انبار و کارکن به شعبه، ثبت پرونده کارکن و حقوق ماهانه با تفکیک ناخالص، کسورات و خالص پرداختنی.
- گزارش خلاصه خریدوفروش، مالیات خروجی/ورودی، ارزش موجودی به تفکیک انبار، سن مطالبات و جریان نقدی صندوق/بانک.
- برنامه‌ریزی ۲ تا ۶۰ قسط برای مانده فاکتور، توزیع باقیمانده مبلغ بین اقساط، تسویه قسط با سند دوبل و همگام‌سازی اقساط هنگام تسویه عادی فاکتور.
- ورود صورت‌حساب بانکی CSV، تطبیق خودکار فقط بر اساس تاریخ و مبلغ دقیق با گردش دفتر کل، انتخاب دستی سند در موارد مبهم، جلوگیری از تطبیق مجدد یک سند و نمایش موارد نامنطبق.
- جلوگیری از ورود دوبارهٔ یک صورت‌حساب کامل برای همان حساب بانکی با امضای قطعی و مستقل از ترتیب ردیف‌ها (تاریخ، مبلغ، شناسه مرجع و شرح)؛ تغییر واقعی محتوا به‌عنوان صورت‌حساب متفاوت پذیرفته می‌شود.
- ثبت گردش موجودی با جلوگیری از موجودی منفی و ارزش‌گذاری میانگین موزون در سطح کالا/انبار.
- تولید سند دوبل متوازن برای فاکتورها، مالیات، بهای تمام‌شده، موجودی اول دوره و تسویه‌ها؛ اسناد این ماژول در همگام‌سازی دفتر کل حفظ می‌شوند.
- تعریف فرمول تولید، مصرف مواد اولیه، ثبت محصول ساخته‌شده، هزینه سربار و انتقال ارزش مواد به موجودی محصول نهایی.
- ثبت وضعیت چک‌های دریافتی و پرداختی با کنترل انتقال وضعیت و ثبت سند شناسایی، وصول/پرداخت و برگشت.
- خروجی CSV فاکتورها.

این بخش، پیاده‌سازی عملیاتی نخست است؛ هنوز معادل کامل همه ۱۶۴ رویه ذخیره‌شده دیتابیس نیست. قابلیت‌های باقیمانده شامل کدینگ تفصیلی کامل و اسناد دستی پیشرفته، اتصال کامل چک به فاکتور و تسویه خودکار، لیست قیمت و تخفیف‌های پلکانی، سریال/ویژگی کالا، مراکز هزینه و پروژه، محاسبه خودکار بیمه/مالیات حقوق طبق مقررات و گزارش‌های رسمی مالیاتی است. کد/بارکد یکتای کالا، اسکن در صندوق فروش، واحدهای جایگزین و تبدیل مقدار به واحد پایه در موجودی و بهای تمام‌شده اضافه شده‌اند. تطبیق دستی موارد مبهم بانکی و جلوگیری از ورود مجدد ردیف‌های دارای شناسه یکتا نیز پیاده‌سازی شده‌اند.

## اصول اقتباس

- ساختار داده و قواعد کسب‌وکار بازطراحی می‌شوند تا با معماری امن فعلی حساب‌یار و مخزن رمزگذاری‌شده آن سازگار باشند.
- هیچ رکورد نمونه یا اطلاعات محرمانه دیتابیس مرجع وارد محصول یا تست‌ها نمی‌شود.
- هر گردش مالی باید اتمیک باشد: سند، موجودی، مانده طرف حساب و پرداخت یا همگی ثبت شوند یا همگی rollback شوند.
- حذف فیزیکی سوابق مالی ممنوع؛ اصلاح/ابطال باید تاریخچه و ردپای ممیزی را حفظ کند.
- سازگاری با نسخه‌های قبلی vault و امکان مهاجرت برگشت‌پذیر الزامی است.

## Implemented in Hesabyar (2026-12-15)

The new business-operations.js module adds an operational first slice of the reference database domain:
- Customer, supplier and combined business partners.
- Product/service master data, unique product codes/barcodes, base and alternate units with conversion to base stock quantities, prices, tax rate and opening stock.
- Warehouses and quantity stock ledger with negative-stock protection.
- Sales, purchases and both return document types.
- Integer-money line calculations, discounts, VAT, initial settlement and outstanding balances.
- Double-entry voucher generation and source-keyed persistence.
- Weighted-average stock valuation, manufacturing recipes and production cost posting.
- Treasury account setup and incoming/outgoing cheque lifecycle with balanced accounting vouchers.
- Secure bootstrap loading, PWA precache and syntax/test-suite integration.
- Invoice installment plans and settlement through balanced vouchers, including synchronization when invoices are settled outside the installment workflow.
- Bank CSV statement import, exact date/amount matching against bank-ledger movements, duplicate source protection and unmatched-row reporting.
- Cash-flow reporting across cash and active bank accounts, plus UI integration and browser regression coverage for installment and reconciliation workflows.

This is an initial implementation, not a claim of full parity with the reference SQL Server product. Fixed assets and payroll are available in the core application; fixed-asset records support unique asset codes and serial numbers, categories, deployment locations, custodians and an auditable custody/relocation history in addition to straight-line depreciation; cost centers and projects are implemented with validation, budget/date metadata, transaction tagging and journal-line analytical dimensions. The dimension report now reads posted journal lines and exposes debit/credit and account-level totals; manual journal voucher entry/editing now supports per-line cost-center and project dimensions with validation and edit-state retention; richer drill-downs remain. Bank statement imports and automatic/manual matches now write append-only audit events with batch, row, account, amount, date and source references. Incoming and outgoing cheques may be linked to a compatible open invoice; receipt/issue updates the invoice balance and installment allocations, while bounce/return reverses the linked allocation and re-receipt/re-issue reapplies it without duplicating cash movement. Remaining reference-domain work includes richer reconciliation review screens, item property/attribute matrices beyond serial tracking, statutory payroll calculations and official tax filings, plus full legacy database migration. The reference MDF/LDF files are not embedded into the application; only business-domain behavior is being reimplemented.

### Quantity-based product price tiers

Product master data supports quantity breaks scoped to the existing customer price groups (consumer, retail, wholesale, agent). The highest eligible minimum-quantity threshold determines the unit price; alternate-unit sales evaluate the threshold in converted base units. Invoice and quick-sale editors recalculate the suggested price when customer, unit, or quantity changes. Invalid groups, duplicate thresholds, non-positive quantities, and invalid prices are rejected.

 
## Cost centers and projects
Hesabyar now supports separately identified cost centers and projects with unique optional codes, active-state validation, project budgets, date ranges and optional project-to-cost-center ownership. Posted invoices, production orders and payroll entries carry validated analytical dimension identifiers. A project may inherit its assigned cost center when no explicit center is selected; conflicting center/project combinations are rejected. Manual journal voucher lines can also be tagged independently with a cost center and project; project-owned cost centers are inherited when omitted, conflicting or inactive dimensions are rejected, and dimensions are retained when a manual voucher is edited. Historical records are retained and no operational or accounting records are physically deleted.


### تکمیل چرخه دارایی ثابت — خروج و واگذاری
- ثبت خروج/فروش دارایی با تاریخ، مبلغ دریافتی و حساب دریافت وجه.
- محاسبه ارزش دفتری در تاریخ خروج با لحاظ استهلاک انباشته تا همان تاریخ؛ توقف استهلاک پس از خروج.
- تولید سند خودکار متوازن شامل وجه دریافتی، استهلاک انباشته، بهای دارایی و سود/زیان واگذاری؛ کلید یکتای سند مانع ثبت تکراری می‌شود.
- دارایی واگذار‌شده در ارزش خالص دارایی‌ها منظور نمی‌شود و سابقه آن برای ممیزی حفظ می‌شود.
- ثبت خروج برگشت‌ناپذیر از رابط کاربری؛ برای اصلاح، گردش اصلاحی مستقل لازم است.
