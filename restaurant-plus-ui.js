/* بسته کافه و رستوران حساب‌یار — رابط کاربری فاز چهارم.
 * پنل‌های نقشه سالن، صف تحویل، ایستگاه‌های آشپزخانه، قیمت‌گذاری و کد تخفیف، باشگاه مشتریان، کاربران و PIN مدیر،
 * تحلیل فروش و مهندسی منو، گزارش Z، سطح نگهداری و پیشنهاد خرید، منوی دیجیتال و QR؛ و کنترل‌های کارت سفارش.
 * این فایل فقط رابط است: همه قواعد، اعتبارسنجی، مجوز و ثبت حسابداری در business-operations.js و restaurant-plus.js
 * انجام می‌شود و این‌جا فقط API عمومی HesabyarBusiness فراخوانی می‌شود. پیش از business-operations.js بارگذاری می‌شود
 * و mountRestaurantUI آن را با ctx (ابزارهای همان صفحه: run/notify/make/…) سوار می‌کند. */
(function(root){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DAYS=[['6','شنبه'],['0','یکشنبه'],['1','دوشنبه'],['2','سه‌شنبه'],['3','چهارشنبه'],['4','پنجشنبه'],['5','جمعه']];
const ROLE_OPTIONS=[['waiter','پیشخدمت'],['cashier','صندوقدار'],['barista','باریستا'],['cook','آشپز'],['manager','مدیر']];
const ME_ACTIONS={star:'حفظ کیفیت و جایگاه برجسته',plowhorse:'بازنگری قیمت یا کاهش بهای مواد',puzzle:'معرفی بیشتر و جای بهتر در منو',dog:'حذف یا بازطراحی'};
const STATUS_COLORS={free:'var(--green)',occupied:'#b7791f',bill:'var(--red)',reserved:'#5a67d8'};
const panel=(title,hint,body,id,group)=>'<div class="panel rp-panel" id="'+id+'" data-restaurant-page="'+id+'" data-restaurant-group="'+group+'" style="margin-top:12px"><div class="heading"><h3>'+title+'</h3>'+(hint?'<span class="hint">'+hint+'</span>':'')+'</div>'+body+'</div>';
const field=(id,label,input)=>'<div class="field"><label for="'+id+'">'+label+'</label>'+input+'</div>';
const STYLE='.rp-zone{margin:10px 0}.rp-zone h4{margin:6px 0}.rp-tables{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.rp-table{border:1px solid var(--line);border-top:5px solid var(--green);border-radius:14px;padding:10px;background:var(--panel);display:flex;flex-direction:column;gap:6px;min-width:0}.rp-table b{font-size:16px}.rp-table small{color:var(--muted)}.rp-table .actions{display:flex;flex-wrap:wrap;gap:6px}.rp-queue{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.rp-queue section{border:1px solid var(--line);border-radius:14px;padding:10px;background:var(--panel2)}.rp-queue-no{display:inline-grid;place-items:center;min-width:58px;min-height:58px;margin:4px;border-radius:14px;background:var(--panel);border:1px solid var(--line);font-size:24px;font-weight:800;font-variant-numeric:tabular-nums}.rp-queue .ready .rp-queue-no{border-color:var(--green);color:var(--green)}.rp-chips{display:flex;flex-wrap:wrap;gap:6px}.rp-panel .full{grid-column:1/-1}#restaurantSection table{background:var(--panel2)}#restaurantSection table td{color:var(--text)}#rpZoneList .rest-chip{flex-wrap:wrap;align-items:center;gap:6px}#rpZoneList .smallbtn{white-space:nowrap}.rp-zone-rename{display:inline-block}.rp-zone-rename[open]{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap}.rp-zone-rename summary{cursor:pointer;color:var(--gold);font-size:12px}.rp-list .tx{align-items:center}.rp-order-plus{display:grid;gap:8px;margin-top:10px;padding:10px;border:1px dashed var(--line);border-radius:12px}.rp-order-plus .actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.rp-badge{display:inline-block;padding:2px 10px;border-radius:999px;background:var(--panel2);border:1px solid var(--gold);color:var(--gold);font-weight:800}.rp-operator{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;margin:8px 0;border:1px solid var(--line);border-radius:12px;background:var(--panel2)}.rp-table-wrap{overflow:auto}.rp-table-wrap table{min-width:420px}.rp-menu-preview{width:100%;min-height:420px;border:1px solid var(--line);border-radius:12px;background:#fff}#restaurantSection .metric-card{display:flex;flex-direction:column;gap:4px;min-width:0;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel2)}#restaurantSection .metric-card span{color:var(--muted);font-size:12px}#restaurantSection .metric-card strong{overflow-wrap:anywhere}.rp-panel h4.full{grid-column:1/-1;margin:10px 0 0}@media(max-width:760px){.rp-queue{grid-template-columns:minmax(0,1fr)}#restaurantSection .rp-panel>.heading{display:block;text-align:right}#restaurantSection .rp-panel>.heading>.hint{display:block;max-width:none;margin-top:4px;text-align:right}}';

/** پنل‌های فاز چهارم (پیش از ساخت صفحه‌های فضای کاری به بخش رستوران افزوده می‌شوند و با عنوان h3 در صفحه خود قرار می‌گیرند). */
function panelsHtml(){
 const roleOpts=ROLE_OPTIONS.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('');
 const dayChecks=DAYS.map(([v,t])=>'<label class="rest-chip"><input type="checkbox" class="rp-rule-day" value="'+v+'" checked>'+t+'</label>').join('');
 return '<style id="rpStyle">'+STYLE+'</style>'+
 panel('نقشه سالن و میزها','بخش‌ها، وضعیت لحظه‌ای میز، مدت نشستن، جمع صورت‌حساب و رزرو نزدیک',
  '<div class="actions" style="display:flex;flex-wrap:wrap;gap:8px;align-items:end"><form id="rpZoneForm" style="display:flex;gap:8px;align-items:end">'+field('rpZoneName','بخش جدید سالن','<input id="rpZoneName" maxlength="40" required placeholder="حیاط">')+'<button class="secondary" type="submit">افزودن بخش</button></form><button class="secondary" type="button" id="rpZoneDefaults">بخش‌های پیش‌فرض (سالن، تراس، VIP)</button></div>'+
  '<div id="rpZoneList" class="rp-chips" style="margin:8px 0"></div><div class="rp-chips" aria-hidden="true"><span class="rest-chip" style="border-color:var(--green)">آزاد</span><span class="rest-chip" style="border-color:#b7791f">اشغال</span><span class="rest-chip" style="border-color:var(--red)">درخواست صورت‌حساب</span><span class="rest-chip" style="border-color:#5a67d8">رزرو</span></div><div id="rpTableMap" aria-live="polite"></div>','rpFloorPanel','floor')+
 panel('صف تحویل بیرون‌بر و پیشخوان','شماره صف روزانه؛ هر روز کاری از ۱ شروع می‌شود',
  '<div id="rpPickup" class="rp-queue" aria-live="polite"></div>','rpPickupPanel','orders')+
 panel('ارسال و پیک','تخصیص پیک به سفارش ارسالی، خروج، تحویل یا ناموفق با دلیل، و عملکرد هر پیک',
  '<form id="rpDispatchForm" class="grid">'+field('rpDispatchOrder','سفارش ارسالی','<select id="rpDispatchOrder" required></select>')+field('rpDispatchStaff','پیک از کارکنان','<select id="rpDispatchStaff"></select>')+field('rpDispatchCourier','یا نام پیک بیرونی','<input id="rpDispatchCourier" maxlength="80" placeholder="مثلاً پیک موتوری">')+'<div class="field"><button class="primary" type="submit">تخصیص پیک</button></div></form>'+
  '<div id="rpDispatchList" class="rp-list" style="margin-top:8px" aria-live="polite"></div>'+
  '<form id="rpCourierForm" class="report-filter-grid" style="margin-top:10px">'+field('rpCourierFrom','عملکرد پیک از تاریخ','<input id="rpCourierFrom" maxlength="10">')+field('rpCourierTo','تا تاریخ','<input id="rpCourierTo" maxlength="10">')+'<div class="field"><button class="secondary" type="submit">گزارش پیک‌ها</button></div></form><div id="rpCourierReport" aria-live="polite"></div>','rpDispatchPanel','orders')+
 panel('ایستگاه‌های آشپزخانه','مسیریابی تیکت بر اساس دسته یا قلم؛ هر ایستگاه چاپگر و نمای KDS خود را دارد',
  '<form id="rpStationForm" class="grid"><input type="hidden" id="rpStationId">'+field('rpStationName','نام ایستگاه','<input id="rpStationName" maxlength="40" required placeholder="بار/کافه">')+
  field('rpStationPrinter','چاپگر','<select id="rpStationPrinter"><option value="html">چاپ معمولی (HTML)</option><option value="escpos">چاپگر حرارتی ESC/POS</option></select>')+
  field('rpStationCategories','دسته‌های منو (با ویرگول)','<input id="rpStationCategories" maxlength="400" placeholder="نوشیدنی گرم، نوشیدنی سرد">')+
  field('rpStationGoods','اقلام مشخص (اولویت بر دسته)','<select id="rpStationGoods" multiple size="4"></select>')+
  '<div class="field"><label class="rest-chip"><input type="checkbox" id="rpStationDefault"> ایستگاه پیش‌فرض</label></div><div class="field"><button class="primary" type="submit" id="rpStationSubmit">ذخیره ایستگاه</button></div></form>'+
  '<div class="actions" style="display:flex;gap:8px;margin:8px 0"><button class="secondary" type="button" id="rpStationDefaults">ایستگاه‌های پیش‌فرض</button></div><div id="rpStationList" class="rp-list"></div>'+
  '<div class="field" style="margin-top:10px"><label for="rpStationView">تیکت‌های باز ایستگاه</label><select id="rpStationView"></select></div><div id="rpStationBoard" aria-live="polite"></div>','rpStationPanel','kitchen')+
 panel('قیمت‌گذاری، ساعت خوش و کد تخفیف','قاعده زمان‌دار به‌طور خودکار روی قلم سفارش اعمال می‌شود؛ بهترین تخفیف انتخاب و در حسابرسی ثبت می‌شود',
  '<form id="rpRuleForm" class="grid"><h4 class="full">قاعده قیمت / ساعت خوش</h4>'+field('rpRuleName','نام قاعده','<input id="rpRuleName" maxlength="80" required placeholder="ساعت خوش عصر">')+
  field('rpRuleType','نوع','<select id="rpRuleType"><option value="percent">درصدی</option><option value="amount">مبلغی (هر واحد)</option></select>')+
  field('rpRuleValue','مقدار','<input id="rpRuleValue" type="number" min="0" step="0.01" required>')+
  field('rpRuleFrom','از ساعت','<input id="rpRuleFrom" type="time" value="16:00" required>')+field('rpRuleTo','تا ساعت','<input id="rpRuleTo" type="time" value="18:00" required>')+
  '<div class="field full"><label>روزهای هفته</label><div class="rp-chips">'+dayChecks+'</div></div>'+
  field('rpRuleCategories','فقط دسته‌ها (اختیاری، با ویرگول)','<input id="rpRuleCategories" maxlength="400">')+field('rpRuleGoods','فقط اقلام (اختیاری)','<select id="rpRuleGoods" multiple size="4"></select>')+
  '<div class="field"><button class="primary" type="submit">ذخیره قاعده</button></div></form>'+
  '<form id="rpPromoForm" class="grid" style="margin-top:12px"><h4 class="full">کد تخفیف</h4>'+field('rpPromoCode','کد (لاتین/عدد)','<input id="rpPromoCode" maxlength="20" required dir="ltr" placeholder="WELCOME10">')+
  field('rpPromoType','نوع','<select id="rpPromoType"><option value="percent">درصدی</option><option value="amount">مبلغی</option></select>')+field('rpPromoValue','مقدار','<input id="rpPromoValue" type="number" min="0" step="0.01" required>')+
  field('rpPromoMin','حداقل مبلغ سفارش','<input id="rpPromoMin" type="number" min="0" step="1" value="0">')+field('rpPromoMax','سقف دفعات استفاده (۰ = نامحدود)','<input id="rpPromoMax" type="number" min="0" step="1" value="0">')+
  field('rpPromoFrom','اعتبار از (شمسی)','<input id="rpPromoFrom" maxlength="10" placeholder="۱۴۰۵/۱۰/۰۱">')+field('rpPromoTo','اعتبار تا (شمسی)','<input id="rpPromoTo" maxlength="10">')+
  '<div class="field"><button class="primary" type="submit">ذخیره کد تخفیف</button></div></form><div id="rpPricingList" class="rp-list" style="margin-top:10px"></div>','rpPricingPanel','club')+
 panel('باشگاه مشتریان','امتیاز روی فروش خالص فاکتور کاملاً تسویه‌شده؛ ارزش امتیاز طبق IFRS 15 تا زمان استفاده در «تعهد امتیاز باشگاه مشتریان» (۲۳۰۵) می‌ماند',
  '<form id="rpLoyaltyForm" class="grid"><div class="field"><label class="rest-chip"><input type="checkbox" id="rpLoyaltyEnabled" checked> باشگاه فعال است</label></div>'+
  field('rpLoyaltyEvery','هر چند تومان خرید خالص','<input id="rpLoyaltyEvery" type="number" min="1" step="1" required>')+field('rpLoyaltyPoints','امتیاز به ازای هر آستانه','<input id="rpLoyaltyPoints" type="number" min="1" step="1" required>')+
  field('rpLoyaltyValue','ارزش هر امتیاز هنگام استفاده (تومان)','<input id="rpLoyaltyValue" type="number" min="0" step="1" required>')+field('rpLoyaltyMin','حداقل امتیاز قابل استفاده','<input id="rpLoyaltyMin" type="number" min="0" step="1" value="0">')+field('rpLoyaltyExpiry','اعتبار امتیاز (ماه؛ ۰ = بدون انقضا)','<input id="rpLoyaltyExpiry" type="number" min="0" max="120" step="1" value="0">')+
  '<div class="field"><button class="primary" type="submit">ذخیره قواعد باشگاه</button></div></form><div id="rpLoyaltySummary" class="metric-grid" style="margin-top:10px" aria-live="polite"></div>'+
  '<div class="actions" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px"><button class="secondary" type="button" id="rpLoyaltyExpire">ثبت انقضای امتیازهای سررسیده</button><span class="hint" id="rpLoyaltyExpiryNote"></span></div>'+
  '<form id="rpCustomerLookup" class="grid" style="margin-top:10px">'+field('rpCustomerPhone','جست‌وجوی مشتری با تلفن','<input id="rpCustomerPhone" inputmode="tel" maxlength="20" required>')+'<div class="field"><button class="secondary" type="submit">نمایش سابقه مشتری</button></div></form><div id="rpCustomerProfile" aria-live="polite"></div>','rpLoyaltyPanel','club')+
 panel('کاربران، نقش‌ها و PIN مدیر','سمت روی پرونده کارمند ثبت می‌شود؛ ابطال، مهمانی، تخفیف، برگشت، تغییر قیمت و گزارش Z پس از تعریف مدیر با PIN فقط برای مدیر مجاز است',
  '<div id="rpOperator" class="rp-operator" role="status" aria-live="polite"></div>'+
  '<form id="rpPinSessionForm" class="grid">'+field('rpPinSessionMinutes','قفل خودکار پس از چند دقیقه بی‌کاری (۱ تا ۶۰)','<input id="rpPinSessionMinutes" type="number" min="1" max="60" step="1" required>')+'<div class="field"><button class="secondary" type="submit">ذخیره مدت قفل</button></div><p class="hint full">ورود فقط روی همین دستگاه و همین زبانه نگه داشته می‌شود و پس از تازه‌سازی صفحه تا پایان این مدت باقی می‌ماند؛ PIN ذخیره نمی‌شود.</p></form>'+
  '<form id="rpSignInForm" class="grid">'+field('rpSignInStaff','ورود کاربر','<select id="rpSignInStaff" required></select>')+field('rpSignInPin','PIN','<input id="rpSignInPin" type="password" inputmode="numeric" autocomplete="off" maxlength="12">')+'<div class="field"><button class="primary" type="submit">ورود</button> <button class="secondary" type="button" id="rpSignOut">خروج</button></div></form>'+
  '<form id="rpStaffForm" class="grid" style="margin-top:10px"><h4 class="full">تعیین سمت و PIN</h4>'+field('rpStaffEmployee','کارمند','<select id="rpStaffEmployee"></select>')+field('rpStaffName','نام (برای کارمند جدید)','<input id="rpStaffName" maxlength="120">')+
  field('rpStaffRole','سمت','<select id="rpStaffRole">'+roleOpts+'</select>')+field('rpStaffPin','PIN جدید (۴ تا ۱۲ رقم؛ برای مدیر الزامی)','<input id="rpStaffPin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">')+
  '<div class="field"><button class="primary" type="submit">ذخیره کاربر</button></div></form><div id="rpStaffList" class="rp-list" style="margin-top:8px"></div>','rpUsersPanel','people')+
 panel('تحلیل فروش و مهندسی منو','فروش به تفکیک قلم، دسته، ساعت، نوع سفارش، پیشخدمت و روش پرداخت؛ کلاس‌بندی کاساوانا–اسمیت؛ خروجی CSV',
  '<form id="rpSalesForm" class="report-filter-grid">'+field('rpSalesFrom','از تاریخ','<input id="rpSalesFrom" maxlength="10">')+field('rpSalesTo','تا تاریخ','<input id="rpSalesTo" maxlength="10">')+'<div class="field"><button class="primary" type="submit">نمایش تحلیل</button></div></form><div id="rpSales" aria-live="polite"></div>','rpSalesPanel','reports')+
 panel('گزارش Z پایان روز','جمع فروش، پرداخت‌ها، انعام، ابطال، ضایعات، برگشت و سفارش‌های باز؛ چاپ ۸۰/۵۸ میلی‌متر و CSV',
  '<form id="rpZForm" class="report-filter-grid">'+field('rpZDate','تاریخ روز کاری','<input id="rpZDate" maxlength="10" required>')+'<div class="field"><button class="primary" type="submit">تهیه گزارش Z</button></div></form><div class="actions" style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0"><button class="secondary" type="button" id="rpZPrint80">چاپ ۸۰ میلی‌متر</button><button class="secondary" type="button" id="rpZPrint58">چاپ ۵۸ میلی‌متر</button><button class="secondary" type="button" id="rpZCsv">دریافت CSV</button></div><div id="rpZ" aria-live="polite"></div>','rpZPanel','reports')+
 panel('سطح نگهداری و پیشنهاد خرید','کمبود نسبت به سطح نگهداری، پیشنهاد خرید از مصرف واقعی و پیش‌نویس فاکتور خرید مشترک',
  '<form id="rpParForm" class="grid">'+field('rpParGood','ماده اولیه','<select id="rpParGood" required></select>')+field('rpParWarehouse','انبار','<select id="rpParWarehouse" required></select>')+
  field('rpParLevel','سطح نگهداری (مقدار)','<input id="rpParLevel" type="number" min="0.001" step="0.001" required>')+field('rpParLead','زمان تأمین (روز)','<input id="rpParLead" type="number" min="0" step="1" value="1">')+
  field('rpParSupplier','تأمین‌کننده (اختیاری)','<select id="rpParSupplier"></select>')+'<div class="field"><button class="primary" type="submit">ذخیره سطح نگهداری</button></div></form>'+
  '<div id="rpParList" class="rp-list" style="margin-top:8px"></div><div id="rpLowStock" role="status" aria-live="polite"></div>'+
  '<form id="rpSuggestForm" class="grid" style="margin-top:10px">'+field('rpSuggestDays','مصرف چند روز اخیر','<input id="rpSuggestDays" type="number" min="1" max="90" step="1" value="14">')+field('rpSuggestSupplier','تأمین‌کننده پیش‌نویس','<select id="rpSuggestSupplier"></select>')+field('rpSuggestWarehouse','انبار پیش‌نویس','<select id="rpSuggestWarehouse"></select>')+'<div class="field"><button class="secondary" type="button" id="rpSuggestRun">محاسبه پیشنهاد خرید</button> <button class="primary" type="submit">ساخت پیش‌نویس خرید</button></div></form>'+
  '<div id="rpSuggest" aria-live="polite"></div><h4>پیش‌نویس‌های خرید رستوران</h4><div id="rpDrafts" class="rp-list"></div>','rpParPanel','stock')+
 panel('منوی دیجیتال و QR','منوی قابل چاپ با دسته‌ها، قیمت و وضعیت موجود بودن؛ QR بدون سرویس بیرونی ساخته می‌شود',
  '<form id="rpMenuForm" class="grid">'+field('rpMenuTitle','عنوان منو','<input id="rpMenuTitle" maxlength="80" value="منوی کافه">')+field('rpMenuUrl','نشانی منوی آنلاین برای QR (اختیاری)','<input id="rpMenuUrl" maxlength="200" dir="ltr" placeholder="https://…">')+
  '<div class="field"><button class="primary" type="submit">پیش‌نمایش منو</button> <button class="secondary" type="button" id="rpMenuPrint">چاپ</button> <button class="secondary" type="button" id="rpMenuDownload">دریافت HTML</button></div></form><iframe id="rpMenuPreview" class="rp-menu-preview" title="پیش‌نمایش منوی دیجیتال" sandbox="allow-same-origin" hidden></iframe>','rpMenuPanel','menu');
}
/** گروه‌بندی صفحه‌های فضای کاری برای پنل‌های فاز چهارم (با عنوان h3). */
const GROUP_MATCHERS={floor:/نقشه سالن و میزها/,orders:/صف تحویل بیرون‌بر و پیشخوان|ارسال و پیک/,kitchen:/ایستگاه‌های آشپزخانه/,club:/قیمت‌گذاری، ساعت خوش و کد تخفیف|باشگاه مشتریان/,people:/کاربران، نقش‌ها و PIN مدیر/,reports:/تحلیل فروش و مهندسی منو|گزارش Z پایان روز/,stock:/سطح نگهداری و پیشنهاد خرید/,menu:/منوی دیجیتال و QR/};
const CLUB_GROUP={id:'club',label:'تخفیف و باشگاه',icon:'club',path:'M20 12v9H4v-9 M2 7h20v5H2z M12 21V7 M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7z M12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z'};

let ctx=null,idleTimer=null;
const $=id=>document.getElementById(id);
const csvDownload=(name,text,type='text/csv;charset=utf-8')=>{const blob=new Blob([type.startsWith('text/csv')?'\ufeff'+text:text],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)};
const multiValues=sel=>[...(sel?.selectedOptions||[])].map(o=>o.value).filter(Boolean);
const listOf=text=>String(text||'').split(/[،,]/).map(x=>x.trim()).filter(Boolean);
const safe=(fn,fallback)=>{try{return fn()}catch{return fallback}};

function mount(c){
 ctx=c;const {api,el,run,notify}=c;
 /* سالن */
 el('rpZoneForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const r=api.createRestaurantZone(el('rpZoneName').value);e.target.reset();return r},r=>'بخش «'+r.name+'» اضافه شد.')};
 el('rpZoneDefaults').onclick=()=>run(()=>api.ensureRestaurantZones(),'بخش‌های سالن آماده است.');
 /* ایستگاه */
 el('rpStationDefaults').onclick=()=>run(()=>api.ensureRestaurantStations(),'ایستگاه‌های پیش‌فرض آماده است.');
 el('rpStationForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const r=api.saveRestaurantStation({id:el('rpStationId').value||undefined,name:el('rpStationName').value,printer:el('rpStationPrinter').value,categories:listOf(el('rpStationCategories').value),goodsIds:multiValues(el('rpStationGoods')),isDefault:el('rpStationDefault').checked});e.target.reset();el('rpStationId').value='';return r},r=>'ایستگاه «'+r.name+'» ذخیره شد.')};
 el('rpStationView').onchange=()=>renderStationBoard();
 /* قیمت‌گذاری */
 el('rpRuleForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const r=api.saveRestaurantPriceRule({name:el('rpRuleName').value,type:el('rpRuleType').value,value:el('rpRuleValue').value,from:el('rpRuleFrom').value,to:el('rpRuleTo').value,days:[...document.querySelectorAll('.rp-rule-day:checked')].map(x=>Number(x.value)),categories:listOf(el('rpRuleCategories').value),goodsIds:multiValues(el('rpRuleGoods'))});e.target.reset();document.querySelectorAll('.rp-rule-day').forEach(x=>{x.checked=true});return r},r=>'قاعده «'+r.name+'» ذخیره شد.')};
 el('rpPromoForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const r=api.saveRestaurantPromo({code:el('rpPromoCode').value,type:el('rpPromoType').value,value:el('rpPromoValue').value,minSubtotal:el('rpPromoMin').value,maxUses:el('rpPromoMax').value,validFrom:el('rpPromoFrom').value,validTo:el('rpPromoTo').value});e.target.reset();el('rpPromoMin').value='0';el('rpPromoMax').value='0';return r},r=>'کد تخفیف '+r.code+' ذخیره شد.')};
 /* باشگاه */
 el('rpLoyaltyForm').onsubmit=async e=>{e.preventDefault();await run(()=>api.setRestaurantLoyaltyRules({enabled:el('rpLoyaltyEnabled').checked,earnEveryToman:el('rpLoyaltyEvery').value,pointsPerStep:el('rpLoyaltyPoints').value,pointValue:el('rpLoyaltyValue').value,minRedeem:el('rpLoyaltyMin').value,expiryMonths:el('rpLoyaltyExpiry').value}),'قواعد باشگاه مشتریان ذخیره شد.')};
 el('rpLoyaltyExpire').onclick=()=>run(()=>api.expireRestaurantLoyalty(),r=>r.disabled?'انقضای امتیاز خاموش است (اعتبار ۰ ماه).':r.points?ctx.fmt(r.points)+' امتیاز منقضی و '+ctx.fmt(r.value)+' تومان به درآمد امتیاز منقضی‌شده (۴۰۱۳) منتقل شد.':'امتیاز سررسیده‌ای نیست.');
 el('rpCustomerLookup').onsubmit=e=>{e.preventDefault();try{const party=api.findRestaurantCustomerByPhone(el('rpCustomerPhone').value);if(!party)throw Error('مشتری با این شماره در باشگاه نیست.');renderProfile($('rpCustomerProfile'),api.restaurantCustomerProfile(party.id))}catch(err){$('rpCustomerProfile').textContent=err.message}};
 /* کاربران */
 el('rpSignInForm').onsubmit=async e=>{e.preventDefault();await run(async()=>{const r=await api.restaurantSignIn(el('rpSignInStaff').value,el('rpSignInPin').value);el('rpSignInPin').value='';return r},r=>'خوش آمدی '+r.name+' ('+r.roleLabel+').')};
 el('rpSignOut').onclick=()=>run(()=>api.restaurantSignOut(),'کاربر خارج شد.');
 el('rpPinSessionForm').onsubmit=async e=>{e.preventDefault();await run(()=>api.setRestaurantPinSession(el('rpPinSessionMinutes').value),m=>'قفل خودکار پس از '+ctx.fmt(m)+' دقیقه بی‌کاری.')};
 // فعالیت در فضای کاری نشست را تمدید می‌کند؛ بی‌کاری بیش از مدت تعیین‌شده قفل خودکار می‌زند.
 const section=document.getElementById('restaurantSection')||document;let lastTouch=0;
 const activity=()=>{const t=Date.now();if(t-lastTouch<5000)return;lastTouch=t;try{api.touchRestaurantSession()}catch{}};
 for(const ev of ['pointerdown','keydown'])section.addEventListener(ev,activity,{capture:true,passive:true});
 const idleCheck=()=>{try{if(api.restaurantLockIfIdle()){renderOperator();renderStaff();notify('به دلیل بی‌کاری از حساب کاربر رستوران خارج شدی؛ برای عملیات حساس دوباره PIN بزن.',true)}else renderOperatorTimer()}catch{}};
 idleCheck();if(!idleTimer)idleTimer=setInterval(idleCheck,5000);
 /* ارسال و پیک */
 el('rpDispatchForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const staffId=el('rpDispatchStaff').value;const r=api.assignRestaurantCourier(el('rpDispatchOrder').value,staffId?{courierId:staffId}:{courier:el('rpDispatchCourier').value});e.target.reset();return r},r=>'پیک '+r.courier+' برای سفارش '+r.orderNumber+' تعیین شد.')};
 el('rpCourierForm').onsubmit=e=>{e.preventDefault();try{renderCourierReport(api.restaurantCourierReport(el('rpCourierFrom').value||c.dateNow(),el('rpCourierTo').value||el('rpCourierFrom').value||c.dateNow()))}catch(err){notify(err.message,true)}};
 try{const lr=api.restaurantLoyaltyOverview().rules;if(lr.expiryMonths>0&&api.restaurantLoyaltyOverview().expiringDue>0)api.expireRestaurantLoyalty().then(r=>{if(r&&r.points)notify(ctx.fmt(r.points)+' امتیاز سررسیده منقضی شد.')}).catch(()=>{})}catch{}
 el('rpStaffForm').onsubmit=async e=>{e.preventDefault();await run(async()=>{const r=await api.saveRestaurantStaff({employeeId:el('rpStaffEmployee').value||undefined,name:el('rpStaffName').value,role:el('rpStaffRole').value,pin:el('rpStaffPin').value||undefined});e.target.reset();return r},r=>r.name+' با سمت '+r.roleLabel+(r.hasPin?' و PIN':'')+' ذخیره شد.');c.refreshStaff?.()};
 /* گزارش‌ها */
 el('rpSalesForm').onsubmit=e=>{e.preventDefault();try{renderSales(api.restaurantSalesAnalysis({from:el('rpSalesFrom').value||c.dateNow(),to:el('rpSalesTo').value||c.dateNow()}))}catch(err){notify(err.message,true)}};
 const zDate=()=>el('rpZDate').value||c.dateNow();
 el('rpZForm').onsubmit=async e=>{e.preventDefault();await run(()=>api.restaurantZReport(zDate()),z=>{renderZ(z);return 'گزارش Z تهیه شد.'})};
 const zPrint=w=>{try{c.printHtml(api.restaurantZReportHtml(zDate(),{width:w,audit:false}),'bill','z-'+zDate())}catch(err){notify(err.message,true)}};
 el('rpZPrint80').onclick=()=>zPrint('80');el('rpZPrint58').onclick=()=>zPrint('58');
 el('rpZCsv').onclick=()=>{try{const csv=api.restaurantZReportCsv(zDate(),{audit:false});csvDownload('z-report-'+String(zDate()).replace(/\//g,'-')+'.csv',csv)}catch(err){notify(err.message,true)}};
 /* سطح نگهداری و خرید */
 el('rpParForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const r=api.setRestaurantParLevel({goodsId:el('rpParGood').value,warehouseId:el('rpParWarehouse').value,par:el('rpParLevel').value,leadDays:el('rpParLead').value,supplierId:el('rpParSupplier').value||null});el('rpParLevel').value='';return r},'سطح نگهداری ذخیره شد.')};
 el('rpSuggestRun').onclick=()=>{try{renderSuggestion(api.restaurantPurchaseSuggestion({days:el('rpSuggestDays').value}))}catch(err){notify(err.message,true)}};
 el('rpSuggestForm').onsubmit=async e=>{e.preventDefault();await run(()=>api.createRestaurantPurchaseDraft({supplierId:el('rpSuggestSupplier').value,warehouseId:el('rpSuggestWarehouse').value,days:el('rpSuggestDays').value}),r=>'پیش‌نویس خرید با '+r.lines.length+' ردیف ساخته شد؛ از فهرست پیش‌نویس‌ها ثبت قطعی کن.')};
 /* منوی دیجیتال */
 const menuHtml=()=>api.restaurantDigitalMenuHtml({title:el('rpMenuTitle').value,url:el('rpMenuUrl').value});
 el('rpMenuForm').onsubmit=e=>{e.preventDefault();try{const f=$('rpMenuPreview');f.srcdoc=menuHtml();f.hidden=false}catch(err){notify(err.message,true)}};
 el('rpMenuPrint').onclick=()=>{try{c.printHtml(menuHtml(),null,null)}catch(err){notify(err.message,true)}};
 el('rpMenuDownload').onclick=()=>{try{csvDownload('digital-menu.html',menuHtml(),'text/html;charset=utf-8')}catch(err){notify(err.message,true)}};
 if(!el('rpZDate').value)el('rpZDate').value=c.dateNow();
}

function renderProfile(host,p){
 host.replaceChildren();const {make,fmt}=ctx;
 host.append(make('div',{className:'metric-grid'},[['مشتری',p.name+(p.phone?' · '+p.phone:'')],['تعداد مراجعه',fmt(p.visits)],['جمع خرید',fmt(p.spend)+' تومان'],['میانگین خرید',fmt(p.average)+' تومان'],['آخرین مراجعه',p.lastVisit||'—'],['امتیاز',fmt(p.points)+(p.reserved?' (رزرو '+fmt(p.reserved)+')':'')]].map(([k,v])=>make('div',{className:'metric-card'},[make('span',{text:k}),make('strong',{text:String(v),className:k==='امتیاز'?'rp-points':''})]))));
 if(p.history&&p.history.length)host.append(make('p',{className:'hint',text:'سوابق اخیر: '+p.history.map(h=>h.orderNumber+' · '+h.date+' · '+fmt(h.total)).join(' | ')}));
}

function render(snap){
 if(!ctx||!$('rpTableMap'))return;
 const {api}=ctx;
 const steps=[renderOperator,renderFloor,renderPickup,renderDispatch,renderStations,renderPricing,renderLoyalty,renderStaff,renderPar,renderDrafts];
 for(const step of steps){try{step(snap)}catch(e){console.error('restaurant plus ui',step.name,e)}}
 void api;
}
function renderOperatorTimer(){
 const t=$('rpOperatorTimer');if(!t||!ctx)return;const st=ctx.api.restaurantPermissionState();
 t.textContent=st.operator&&st.remainingSeconds!==null?'قفل خودکار در '+ctx.fmt(Math.ceil(st.remainingSeconds/60))+' دقیقه بی‌کاری':'';
}
function renderOperator(){
 const {api,make}=ctx,state=api.restaurantPermissionState(),host=$('rpOperator');host.replaceChildren();
 const pm=$('rpPinSessionMinutes');if(pm&&document.activeElement!==pm)pm.value=String(state.sessionMinutes);
 host.append(make('strong',{text:state.operator?'کاربر فعلی: '+state.operator.name+' ('+state.operator.roleLabel+')':'کاربری وارد نشده است'}),make('span',{className:'hint',text:state.enforced?'کنترل دسترسی فعال است: عملیات حساس فقط با ورود مدیر.':'حالت تک‌کاربره: تا تعریف مدیر با PIN همه عملیات مجاز است.'}),make('span',{className:'hint',id:'rpOperatorTimer'}));renderOperatorTimer();
 const badge=$('rpOperatorBadge');if(badge)badge.textContent=state.operator?state.operator.name+' · '+state.operator.roleLabel:(state.enforced?'بدون ورود':'تک‌کاربره');
}
function renderFloor(){
 const {api,make,button,run,fmt}=ctx,host=$('rpTableMap');host.replaceChildren();
 const zones=api.restaurantZones(),zl=$('rpZoneList');zl.replaceChildren();
 for(const z of zones){const chip=make('span',{className:'rest-chip',text:z.name+' · '+fmt(z.tableCount)+' میز'});if(!z.implicit){const rn=make('details',{className:'rp-zone-rename'});rn.append(make('summary',{text:'تغییر نام',aria:'تغییر نام بخش '+z.name}));const inp=make('input',{value:z.name,maxLength:40,aria:'نام تازه بخش '+z.name,style:'max-width:120px'});rn.append(inp,button('ذخیره',()=>run(()=>api.renameRestaurantZone(z.id,inp.value),'نام بخش تغییر کرد.'),'smallbtn','ذخیره نام بخش '+z.name));chip.append(rn,button('حذف',()=>run(()=>api.removeRestaurantZone(z.id),'بخش حذف شد.'),'smallbtn danger','حذف بخش '+z.name))}zl.append(chip)}
 const map=api.restaurantTableMap();
 if(!map.some(z=>z.tables.length)){host.append(make('p',{className:'empty',text:'هنوز میزی تعریف نشده است؛ از «تعریف میز» میز بساز و بخش آن را انتخاب کن.'}));return}
 for(const z of map){
  const wrap=make('section',{className:'rp-zone'});wrap.dataset.zone=z.zone;wrap.append(make('h4',{text:z.zone}));const grid=make('div',{className:'rp-tables'});
  for(const t of z.tables){
   const card=make('article',{className:'rp-table'});card.dataset.table=t.name;card.dataset.status=t.status;card.style.borderTopColor=STATUS_COLORS[t.status]||'var(--line)';card.setAttribute('aria-label','میز '+t.name+' · '+t.label);
   card.append(make('b',{text:t.name}),make('small',{text:t.label+' · '+t.seats+' نفر'}));
   if(t.orderNumber)card.append(make('small',{text:[t.orderNumber,t.minutes!==null?fmt(t.minutes)+' دقیقه':'',t.total!==null?fmt(t.total)+' تومان':'',t.waiterName||''].filter(Boolean).map(x=>'\u2068'+x+'\u2069').join(' · ')}));
   if(t.reservation)card.append(make('small',{text:'رزرو '+t.reservation.time+' · '+t.reservation.name+' · '+t.reservation.partySize+' نفر'}));
   const actions=make('div',{className:'actions'});
   if(t.status==='free'||t.status==='reserved')actions.append(button('سفارش جدید',()=>ctx.startOrderAtTable(t.id),'smallbtn','سفارش جدید میز '+t.name));
   if(t.orderId)actions.append(button(t.billRequested?'لغو درخواست صورت‌حساب':'درخواست صورت‌حساب',()=>run(()=>api.requestRestaurantBill(t.orderId,!t.billRequested),t.billRequested?'درخواست صورت‌حساب لغو شد.':'درخواست صورت‌حساب ثبت شد.'),'smallbtn'),button('نمایش سفارش',()=>ctx.focusOrder(t.orderNumber),'smallbtn'));
   const edit=make('details');edit.append(make('summary',{text:'ویرایش'}));const nm=make('input',{value:t.name,maxLength:40,aria:'نام میز '+t.name}),seats=make('input',{type:'number',min:'1',max:'100',value:String(t.seats),aria:'ظرفیت میز '+t.name}),zs=make('select',{aria:'بخش میز '+t.name});for(const z2 of zones)zs.append(make('option',{value:z2.name,text:z2.name}));zs.value=t.area;
   edit.append(nm,seats,zs,button('ذخیره میز',()=>run(()=>api.updateDiningTable(t.id,{name:nm.value,seats:seats.value,area:zs.value}),'میز به‌روز شد.'),'smallbtn'));if(t.status==='free')edit.append(button('حذف میز',()=>run(()=>api.removeDiningTable(t.id),'میز حذف شد.'),'smallbtn danger','حذف میز '+t.name));
   card.append(actions,edit);grid.append(card);
  }
  wrap.append(grid);host.append(wrap);
 }
 const area=$('restTableArea');if(area&&area.tagName==='INPUT'){const dl=$('rpZoneOptions')||document.body.appendChild(Object.assign(document.createElement('datalist'),{id:'rpZoneOptions'}));dl.replaceChildren(...zones.map(z=>make('option',{value:z.name})));area.setAttribute('list','rpZoneOptions')}
}
function renderPickup(){
 const {api,make,button,run}=ctx,b=api.restaurantPickupBoard(),host=$('rpPickup');host.replaceChildren();
 const col=(title,rows,cls,ready)=>{const s=make('section',{className:cls});s.append(make('h4',{text:title+' ('+rows.length+')'}));if(!rows.length)s.append(make('p',{className:'empty',text:'—'}));for(const r of rows){const item=make('div',{className:'actions',style:'display:flex;align-items:center;gap:8px'});item.dataset.queue=String(r.queueNumber);item.append(make('span',{className:'rp-queue-no',text:String(r.queueNumber)}),make('span',{text:r.orderNumber+(r.customerName?' · '+r.customerName:'')+(r.settled?' · پرداخت‌شده':'')}));if(ready)item.append(button('تحویل شد',()=>run(()=>api.markRestaurantPickedUp(r.orderId),'سفارش شماره '+r.queueNumber+' تحویل شد.'),'smallbtn','تحویل سفارش شماره '+r.queueNumber));s.append(item)}return s};
 host.append(col('در حال آماده‌سازی',b.preparing,'preparing',false),col('آماده تحویل',b.ready,'ready',true));
}
const DISPATCH_NEXT={assigned:[['out_for_delivery','خروج از رستوران','primary'],['cancelled','لغو ارسال','secondary']],out_for_delivery:[['delivered','تحویل شد','primary'],['failed','ناموفق','secondary danger']]};
function renderDispatch(){
 const {api,make,button,run,fill}=ctx,host=$('rpDispatchList');if(!host)return;
 fill($('rpDispatchOrder'),api.restaurantDeliveryOrders().map(o=>({id:o.id,name:o.number+(o.customerName?' · '+o.customerName:'')+(o.address?' · '+o.address.slice(0,40):'')+(o.status==='settled'?' (تسویه‌شده)':'')})),'انتخاب سفارش ارسالی');
 fill($('rpDispatchStaff'),api.restaurantStaff().map(s=>({id:s.id,name:s.name+' · '+s.roleLabel})),'پیک بیرونی');
 host.replaceChildren();const rows=api.restaurantDispatches({limit:30});
 if(!rows.length){host.append(make('p',{className:'empty',text:'ارسالی ثبت نشده است.'}));return}
 for(const d of rows){
  const row=make('div',{className:'tx'});row.dataset.dispatch=d.orderNumber;row.dataset.status=d.status;
  const acts=(DISPATCH_NEXT[d.status]||[]).map(([to,label,cls])=>button(label,()=>{let why='';if(to==='failed'){const box=row.querySelector('.rp-fail-reason');why=box?box.value:'';if(String(why).trim().length<3){notifyFail(row);return}}return run(()=>api.advanceRestaurantDispatch(d.id,to,why),label+' · '+d.orderNumber)},'smallbtn '+cls,label+' '+d.orderNumber));
  if(d.status==='out_for_delivery')acts.unshift(make('input',{className:'rp-fail-reason',maxLength:200,placeholder:'دلیل ناموفق',aria:'دلیل ارسال ناموفق '+d.orderNumber,style:'max-width:160px'}));
  row.append(make('div',{style:'min-width:0'},[make('strong',{text:'\u2068'+d.orderNumber+'\u2069 · '+d.courier+' · '+d.statusLabel}),make('div',{className:'tx-meta',text:[d.address,d.phone,d.failedReason?'دلیل: '+d.failedReason:''].filter(Boolean).join(' · ')})]),make('div',{className:'tx-right actions',style:'display:flex;flex-wrap:wrap;gap:6px'},acts));
  host.append(row);
 }
}
function notifyFail(row){ctx.notify('برای ارسال ناموفق دلیل (حداقل ۳ نویسه) بنویس.',true);row.querySelector('.rp-fail-reason')?.focus()}
function renderCourierReport(rows){
 const {make,fmt}=ctx,host=$('rpCourierReport');host.replaceChildren();
 if(!rows.length){host.append(make('p',{className:'empty',text:'در این بازه ارسالی نیست.'}));return}
 const t=make('table'),b=make('tbody');t.append(make('thead',{},[make('tr',{},['پیک','کل','تحویل','ناموفق','لغو','فعال','میانگین دقیقه','موفقیت ٪'].map(x=>make('th',{text:x})))]));
 for(const r of rows)b.append(make('tr',{},[r.courier,fmt(r.total),fmt(r.delivered),fmt(r.failed),fmt(r.cancelled),fmt(r.active),r.avgMinutes===null?'—':String(r.avgMinutes),r.successPct===null?'—':String(r.successPct)].map(x=>make('td',{text:String(x)}))));
 t.append(b);host.append(make('div',{className:'rp-table-wrap'},[t]));
}
function renderStations(snap){
 const {api,make,button,run,fill}=ctx,stations=api.restaurantStations(),host=$('rpStationList');host.replaceChildren();
 const goodsRows=ctx.menuGoods();for(const id of ['rpStationGoods','rpRuleGoods']){const s=$(id);const sel=multiValues(s);s.replaceChildren(...goodsRows.map(g=>make('option',{value:g.id,text:g.name,selected:sel.includes(g.id)})))}
 if(!stations.length)host.append(make('p',{className:'empty',text:'ایستگاهی تعریف نشده؛ همه تیکت‌ها در یک صف هستند.'}));
 for(const s of stations){
  const names=(s.goodsIds||[]).map(id=>goodsRows.find(g=>g.id===id)?.name||'').filter(Boolean);
  host.append(make('div',{className:'tx'},[make('div',{},[make('strong',{text:s.name+(s.isDefault?' (پیش‌فرض)':'')}),make('div',{className:'tx-meta',text:(s.printer==='escpos'?'چاپگر حرارتی':'چاپ معمولی')+(s.categories.length?' · دسته‌ها: '+s.categories.join('، '):'')+(names.length?' · اقلام: '+names.join('، '):'')})]),make('div',{className:'tx-right'},[button('ویرایش',()=>{$('rpStationId').value=s.id;$('rpStationName').value=s.name;$('rpStationPrinter').value=s.printer;$('rpStationCategories').value=s.categories.join('، ');$('rpStationDefault').checked=!!s.isDefault;for(const o of $('rpStationGoods').options)o.selected=(s.goodsIds||[]).includes(o.value);$('rpStationName').focus()},'smallbtn','ویرایش ایستگاه '+s.name),button('حذف',()=>run(()=>api.removeRestaurantStation(s.id),'ایستگاه حذف شد.'),'smallbtn danger','حذف ایستگاه '+s.name)])]));
 }
 const view=$('rpStationView');fill(view,stations.map(s=>({id:s.id,name:s.name})),'همه ایستگاه‌ها');
 const kds=$('restKdsStation');if(kds)fill(kds,stations.map(s=>({id:s.id,name:s.name})),'همه ایستگاه‌ها');
 renderStationBoard();void snap;
}
function renderStationBoard(){
 const {api,make,button}=ctx,host=$('rpStationBoard');if(!host)return;host.replaceChildren();const sid=$('rpStationView').value||undefined;
 const board=api.restaurantKdsBoard(undefined,{stationId:sid});
 if(!board.length){host.append(make('p',{className:'empty',text:'تیکت بازی برای این ایستگاه نیست.'}));return}
 for(const g of board){const row=make('div',{className:'tx'});row.dataset.stationOrder=g.orderNumber;row.append(make('div',{},[make('strong',{text:g.orderNumber+' · '+(g.tableName||'')+' · '+g.elapsed}),make('div',{className:'tx-meta',text:g.tickets.map(t=>ctx.qtyFmt(t.quantity)+'× '+t.itemName+' ('+(ctx.statusFa[t.status]||t.status)+')').join('، ')})]));if(sid)row.append(button('چاپ KOT ایستگاه',()=>{try{const station=api.restaurantStations().find(x=>x.id===sid);if(station?.printer==='escpos'){ctx.printDoc('kot',g.orderId,{stationId:sid})}else{ctx.printHtml(api.restaurantKotHtml(g.orderId,{stationId:sid}),'kot',g.orderId)}}catch(e){ctx.notify(e.message,true)}},'smallbtn'));host.append(row)}
}
function renderPricing(){
 const {api,make,button,run,fmt}=ctx,p=api.restaurantPricing(),host=$('rpPricingList');host.replaceChildren();
 const dayName=d=>(DAYS.find(x=>Number(x[0])===d)||[])[1]||'';
 for(const r of p.rules)host.append(make('div',{className:'tx'},[make('div',{},[make('strong',{text:'قاعده · '+r.name+(r.active===false?' (غیرفعال)':'')}),make('div',{className:'tx-meta',text:(r.type==='percent'?r.value+'٪':fmt(r.value)+' تومان')+' · '+r.from+' تا '+r.to+' · '+(r.days.length===7?'همه روزها':r.days.map(dayName).join('، '))+(r.categories.length?' · دسته: '+r.categories.join('، '):'')})]),button(r.active===false?'فعال کن':'غیرفعال کن',()=>run(()=>api.setRestaurantPricingActive(r.id,r.active===false),'وضعیت قاعده تغییر کرد.'),'smallbtn')]));
 for(const r of p.promos)host.append(make('div',{className:'tx'},[make('div',{},[make('strong',{text:'کد '+r.code+(r.active===false?' (غیرفعال)':'')}),make('div',{className:'tx-meta',text:(r.type==='percent'?r.value+'٪':fmt(r.value)+' تومان')+' · استفاده: '+fmt(r.uses)+(r.maxUses?' از '+fmt(r.maxUses):'')+(r.minSubtotal?' · حداقل '+fmt(r.minSubtotal):'')+(r.validFrom||r.validTo?' · اعتبار '+(r.validFrom||'…')+' تا '+(r.validTo||'…'):'')})]),button(r.active===false?'فعال کن':'غیرفعال کن',()=>run(()=>api.setRestaurantPricingActive(r.id,r.active===false),'وضعیت کد تخفیف تغییر کرد.'),'smallbtn','تغییر وضعیت کد '+r.code)]));
 if(!p.rules.length&&!p.promos.length)host.append(make('p',{className:'empty',text:'قاعده قیمت یا کد تخفیفی تعریف نشده است.'}));
}
function renderLoyalty(){
 const {api,make,fmt}=ctx,o=api.restaurantLoyaltyOverview(),r=o.rules,form=$('rpLoyaltyForm');
 if(!form.contains(document.activeElement)){$('rpLoyaltyEnabled').checked=r.enabled;$('rpLoyaltyEvery').value=String(r.earnEveryToman);$('rpLoyaltyPoints').value=String(r.pointsPerStep);$('rpLoyaltyValue').value=String(r.pointValue);$('rpLoyaltyMin').value=String(r.minRedeem);$('rpLoyaltyExpiry').value=String(r.expiryMonths||0)}
 const host=$('rpLoyaltySummary');host.replaceChildren(...[['اعضای دارای امتیاز',fmt(o.customers)],['امتیاز صادرشده',fmt(o.pointsIssued)],['امتیاز استفاده‌شده',fmt(o.pointsRedeemed||0)],['امتیاز برگشتی',fmt(o.pointsReversed||0)],['امتیاز بازگشته به مشتری',fmt(o.pointsRestored||0)],['امتیاز منقضی‌شده',fmt(o.pointsExpired||0)],['درآمد انقضا (۴۰۱۳)',fmt(o.breakage||0)+' تومان'],['تعهد باز (۲۳۰۵)',fmt(o.liability)+' تومان']].map(([k,v])=>make('div',{className:'metric-card'},[make('span',{text:k}),make('strong',{text:v})])));
 if(!(r.pointValue>0))host.append(make('p',{className:'hint',text:'ارزش هر امتیاز صفر است: امتیاز شمرده می‌شود ولی سند و استفاده ندارد تا ارزش آن تعیین شود.'}));
 const note=$('rpLoyaltyExpiryNote');if(note)note.textContent=r.expiryMonths>0?'امتیاز پس از '+fmt(r.expiryMonths)+' ماه (FIFO) منقضی می‌شود'+(o.expiringDue?' · سررسیده: '+fmt(o.expiringDue)+' امتیاز':' · امتیاز سررسیده‌ای نیست'):'انقضای امتیاز خاموش است.';
}
function renderStaff(){
 const {api,make,button,run,fill}=ctx,staff=api.restaurantStaff(),emps=ctx.employees();
 fill($('rpSignInStaff'),staff.map(s=>({id:s.id,name:s.name+' · '+s.roleLabel+(s.hasPin?' 🔒':'')})),'انتخاب کاربر');
 fill($('rpStaffEmployee'),emps.map(e=>({id:e.id,name:e.name+(e.restaurantRole?' · '+(ROLE_OPTIONS.find(r=>r[0]===e.restaurantRole)||[])[1]:'')})),'کارمند جدید');
 const host=$('rpStaffList');host.replaceChildren();
 if(!staff.length)host.append(make('p',{className:'empty',text:'هنوز سمتی برای کارکنان تعیین نشده است.'}));
 for(const s of staff)host.append(make('div',{className:'tx'},[make('span',{text:s.name+' · '+s.roleLabel+(s.hasPin?' · PIN دارد':' · بدون PIN')}),button('حذف از کارکنان رستوران',()=>run(()=>api.removeRestaurantStaff(s.id),s.name+' از کارکنان رستوران خارج شد.'),'smallbtn danger','حذف '+s.name)]));
}
function renderPar(){
 const {api,make,button,run,fill,fmt,qtyFmt}=ctx;
 fill($('rpParGood'),ctx.stockGoods().map(g=>({id:g.id,name:g.name+' ('+(g.unit||'')+')'})),'انتخاب ماده اولیه');
 const whs=ctx.warehouses().map(w=>({id:w.id,name:w.name})),sup=ctx.suppliers().map(p=>({id:p.id,name:p.name}));
 fill($('rpParWarehouse'),whs,'انتخاب انبار');fill($('rpSuggestWarehouse'),whs,'انتخاب انبار');fill($('rpParSupplier'),sup,'بدون تأمین‌کننده');fill($('rpSuggestSupplier'),sup,'انتخاب تأمین‌کننده');
 const host=$('rpParList');host.replaceChildren();const levels=api.restaurantParLevels();
 if(!levels.length)host.append(make('p',{className:'empty',text:'سطح نگهداری تعریف نشده است.'}));
 for(const p of levels)host.append(make('div',{className:'tx'},[make('span',{text:p.name+' · '+p.warehouseName+' · موجودی '+qtyFmt(p.balance)+' از سطح '+qtyFmt(p.par)+' '+(p.unit||'')+(p.source==='minStock'?' (حداقل موجودی کالا)':'')+(p.leadDays?' · تأمین '+p.leadDays+' روز':'')}),p.source==='par'?button('حذف',()=>run(()=>api.removeRestaurantParLevel(p.id),'سطح نگهداری حذف شد.'),'smallbtn danger','حذف سطح '+p.name):null]));
 const low=api.restaurantLowStock(),lh=$('rpLowStock');lh.replaceChildren();
 if(low.length)lh.append(make('p',{className:'hint',role:'alert',style:'color:#b42318',text:'کمبود: '+low.map(x=>x.name+' ('+x.warehouseName+') '+qtyFmt(x.balance)+' از '+qtyFmt(x.par)+' · کسری '+qtyFmt(x.missing)).join(' | ')}));
 void fmt;
}
function renderSuggestion(rows){
 const {make,fmt,qtyFmt}=ctx,host=$('rpSuggest');host.replaceChildren();
 if(!rows.length){host.append(make('p',{className:'empty',text:'نیازی به خرید نیست.'}));return}
 const t=make('table'),b=make('tbody');t.append(make('thead',{},[make('tr',{},['ماده','انبار','موجودی','سطح','مصرف روزانه','پیشنهاد خرید','بهای برآوردی'].map(x=>make('th',{text:x})))]));
 for(const r of rows)b.append(make('tr',{},[r.name,ctx.warehouses().find(w=>w.id===r.warehouseId)?.name||'',qtyFmt(r.balance),qtyFmt(r.par),qtyFmt(r.avgDaily||0),qtyFmt(r.quantity)+' '+(r.unit||''),fmt(r.estimate||0)].map(x=>make('td',{text:String(x)}))));
 t.append(b);host.append(make('div',{className:'rp-table-wrap'},[t]));
}
function renderDrafts(){
 const {api,make,button,run,fmt}=ctx,host=$('rpDrafts');host.replaceChildren();
 const drafts=safe(()=>api.restaurantPurchaseDrafts(),[]);
 if(!drafts.length){host.append(make('p',{className:'empty',text:'پیش‌نویس خریدی وجود ندارد.'}));return}
 for(const d of drafts){const row=make('div',{className:'tx'});row.dataset.draft=d.id;row.append(make('span',{text:d.supplierName+' · '+d.warehouseName+' · '+d.lines.map(l=>l.name+' '+ctx.qtyFmt(l.quantity)).join('، ')+' · '+fmt(d.total)+' تومان'}),make('div',{className:'tx-right'},[button('انتقال به فرم خرید',()=>ctx.loadPurchaseDraft(d),'smallbtn'),button('ثبت قطعی خرید',()=>run(async()=>{const inv=await api.postInvoiceFromSharedDraft(d.id);api.refresh?.();return inv},r=>'فاکتور خرید '+r.number+' از پیش‌نویس ثبت شد.'),'smallbtn primary','ثبت قطعی پیش‌نویس خرید')]));host.append(row)}
}
function renderSales(a){
 const {make,fmt,api}=ctx,host=$('rpSales');host.replaceChildren();
 const table=(title,head,rows,dim)=>{const t=make('table'),b=make('tbody');t.append(make('caption',{text:title}),make('thead',{},[make('tr',{},head.map(h=>make('th',{text:h})))]));for(const r of rows)b.append(make('tr',{},r.map(x=>make('td',{text:String(x)}))));t.append(b);const wrap=make('div',{className:'rp-table-wrap',style:'margin-top:8px'},[t]);if(dim)wrap.append(ctx.button('CSV '+title,()=>{try{csvDownload('sales-'+dim+'.csv',api.restaurantSalesCsv({from:$('rpSalesFrom').value||ctx.dateNow(),to:$('rpSalesTo').value||ctx.dateNow()},dim))}catch(e){ctx.notify(e.message,true)}},'smallbtn'));return wrap};
 host.append(make('div',{className:'metric-grid'},[['تعداد سفارش',fmt(a.orderCount||0)],['فروش خالص اقلام',fmt(a.itemsNet||0)],['جمع با مالیات',fmt(a.total||0)]].map(([k,v])=>make('div',{className:'metric-card'},[make('span',{text:k}),make('strong',{text:v})]))));
 host.append(table('فروش به تفکیک قلم',['قلم','دسته','تعداد','فروش خالص'],a.byItem.map(r=>[r.name,r.category,ctx.qtyFmt(r.quantity),fmt(r.net)]),'item'));
 host.append(table('فروش به تفکیک دسته',['دسته','تعداد','فروش خالص'],a.byCategory.map(r=>[r.label,ctx.qtyFmt(r.quantity),fmt(r.net)]),'category'));
 host.append(table('فروش ساعتی',['ساعت','سفارش','فروش خالص'],a.byHour.map(r=>[r.label,fmt(r.count),fmt(r.net)]),'hour'));
 host.append(table('نوع سفارش',['نوع','سفارش','فروش خالص'],a.byOrderType.map(r=>[r.label,fmt(r.count),fmt(r.net)]),'type'));
 host.append(table('پیشخدمت',['پیشخدمت','سفارش','فروش خالص'],a.byWaiter.map(r=>[r.label,fmt(r.count),fmt(r.net)]),'waiter'));
 host.append(table('روش پرداخت',['روش','تعداد','مبلغ'],a.byPayment.map(r=>[r.label,fmt(r.count),fmt(r.amount)]),'payment'));
 host.append(table('مهندسی منو',['قلم','کلاس','تعداد','حاشیه واحد','حاشیه کل','پیشنهاد'],a.menuEngineering.items.map(r=>[r.name,r.classLabel,ctx.qtyFmt(r.quantity),r.margin===null||r.margin===undefined?'—':fmt(r.margin),r.totalMargin===null||r.totalMargin===undefined?'—':fmt(r.totalMargin),ME_ACTIONS[r.class]||'ثبت دستور تهیه برای محاسبه بها']),'menu'));
 host.append(make('p',{className:'hint',text:'پرفروش‌ها: '+(a.bestSellers.map(x=>x.name+' ('+ctx.qtyFmt(x.quantity)+')').join('، ')||'—')}));
}
function renderZ(z){
 const {make,fmt}=ctx,host=$('rpZ');host.replaceChildren();
 const m=(k,v)=>make('div',{className:'metric-card'},[make('span',{text:k}),make('strong',{text:v})]);
 host.append(make('div',{className:'metric-grid'},[m('تاریخ',z.date),m('تعداد سفارش',fmt(z.orderCount)),m('جمع فروش',fmt(z.total)),m('انعام',fmt(z.tips)),m('ابطال',fmt(z.voidCount)+' · '+fmt(z.voidValue)),m('برگشت',fmt(z.refundCount)+' · '+fmt(z.refundTotal)),m('ضایعات',fmt(z.wasteCount)+' · '+fmt(z.wasteTotal)),m('امتیاز استفاده‌شده',fmt(z.loyaltyRedeemed||0)),m('سفارش باز',fmt(z.openOrderCount)+' · '+fmt(z.openOrderTotal)),m('تهیه‌کننده',z.by||'—')]));
 if(z.payments&&z.payments.length)host.append(make('p',{className:'hint',text:'پرداخت‌ها: '+z.payments.map(p=>p.label+' '+fmt(p.amount)).join(' | ')}));
}

/** کنترل‌های فاز چهارم روی کارت سفارش باز: شماره صف، مشتری باشگاه، امتیاز، کد تخفیف، تخفیف قلم، درخواست صورت‌حساب و ارسال اقلام نگه‌داشته. */
function orderExtras(order,bill){
 if(!ctx)return null;
 const {api,make,button,run,fmt}=ctx,box=make('div',{className:'rp-order-plus'});box.dataset.orderPlus=order.number;
 const head=make('div',{className:'actions'});
 if(order.queueNumber)head.append(make('span',{className:'rp-badge',text:'شماره صف '+order.queueNumber}));
 if(order.promo)head.append(make('span',{className:'rest-chip',text:'کد '+order.promo.code}));
 if(order.loyaltyRedeem&&order.loyaltyRedeem.points)head.append(make('span',{className:'rest-chip',text:'امتیاز استفاده‌شده: '+fmt(order.loyaltyRedeem.points)+' ('+fmt(order.loyaltyRedeem.value)+' تومان)'}));
 if(order.billRequestedAt)head.append(make('span',{className:'rest-chip',style:'border-color:var(--red)',text:'صورت‌حساب درخواست شده'}));
 if(order.serviceType==='delivery'){const d=safe(()=>api.restaurantDispatches().find(x=>x.orderId===order.id),null);if(d)head.append(make('span',{className:'rest-chip rp-dispatch-chip',text:'وضعیت ارسال: '+d.statusLabel+' · '+d.courier}))}
 const held=order.lines.map((l,i)=>({l,i})).filter(x=>x.l.hold&&x.l.state!=='void');
 if(held.length)head.append(button('ارسال اقلام نگه‌داشته ('+held.length+')',()=>run(()=>api.fireRestaurantHeldItems(order.id),'اقلام نگه‌داشته به آشپزخانه ارسال شد.'),'smallbtn','ارسال اقلام نگه‌داشته '+order.number));
 if(order.serviceType==='dine_in')head.append(button(order.billRequestedAt?'لغو درخواست صورت‌حساب':'درخواست صورت‌حساب',()=>run(()=>api.requestRestaurantBill(order.id,!order.billRequestedAt),'وضعیت درخواست صورت‌حساب به‌روز شد.'),'smallbtn'));
 if(head.childNodes.length)box.append(head);
 const split=!!(order.split&&order.split.guests&&order.split.guests.length);
 // باشگاه مشتریان
 const phone=make('input',{inputMode:'tel',maxLength:20,aria:'تلفن مشتری باشگاه '+order.number,placeholder:'تلفن مشتری باشگاه',value:order.customerPhone||''}),name=make('input',{maxLength:120,aria:'نام مشتری جدید '+order.number,placeholder:'نام (برای عضو جدید)'});
 const info=make('span',{className:'hint rp-member'});
 let member=null;try{const party=order.partyId?ctx.parties().find(p=>p.id===order.partyId):null;if(party&&party.phone)member=api.restaurantCustomerProfile(party.id)}catch{}
 if(member)info.textContent='عضو: '+member.name+' · امتیاز '+fmt(member.points)+(member.reserved?' (رزرو '+fmt(member.reserved)+')':'');
 box.append(make('div',{className:'actions'},[phone,name,button('پیوند مشتری',()=>run(()=>api.attachRestaurantCustomer(order.id,{phone:phone.value,name:name.value}),r=>(r.created?'مشتری تازه عضو باشگاه شد: ':'مشتری پیوند شد: ')+r.party.name+' · امتیاز '+fmt(r.profile.points)),'smallbtn','پیوند مشتری '+order.number),info]));
 if(!split){
  const pts=make('input',{type:'number',min:'0',step:'1',value:String(order.loyaltyRedeem?.points||''),aria:'امتیاز قابل استفاده '+order.number,placeholder:'تعداد امتیاز',style:'max-width:140px'});
  const code=make('input',{maxLength:20,dir:'ltr',aria:'کد تخفیف '+order.number,placeholder:'کد تخفیف',value:order.promo?.code||'',style:'max-width:160px'});
  box.append(make('div',{className:'actions'},[pts,button('استفاده از امتیاز',()=>run(()=>api.redeemRestaurantPoints(order.id,pts.value||0),b=>'تخفیف امتیاز '+fmt(b.loyaltyDiscount)+' تومان؛ قابل پرداخت '+fmt(b.total)),'smallbtn','استفاده از امتیاز '+order.number),order.loyaltyRedeem?button('لغو امتیاز',()=>run(()=>api.redeemRestaurantPoints(order.id,0),'استفاده از امتیاز لغو شد.'),'smallbtn'):null,code,button('اعمال کد',()=>run(()=>api.applyRestaurantPromo(order.id,code.value),b=>'کد تخفیف اعمال شد: '+fmt(b.promoDiscount)+' تومان'),'smallbtn','اعمال کد تخفیف '+order.number),order.promo?button('حذف کد',()=>run(()=>api.removeRestaurantPromo(order.id),'کد تخفیف حذف شد.'),'smallbtn'):null]));
  const active=order.lines.map((l,i)=>({l,i})).filter(x=>x.l.state!=='void'&&x.l.state!=='comp');
  if(active.length){const ls=make('select',{aria:'قلم تخفیف '+order.number});for(const x of active)ls.append(make('option',{value:String(x.i),text:x.l.name+' × '+x.l.quantity+(x.l.priceRule?' · '+x.l.priceRule.name:'')}));const lt=make('select',{aria:'نوع تخفیف قلم '+order.number});for(const [v,t] of [['amount','مبلغی'],['percent','درصدی'],['none','حذف تخفیف']])lt.append(make('option',{value:v,text:t}));const lv=make('input',{type:'number',min:'0',step:'0.01',aria:'مقدار تخفیف قلم '+order.number,placeholder:'مقدار',style:'max-width:110px'}),lr=make('input',{maxLength:240,aria:'دلیل تخفیف قلم '+order.number,placeholder:'دلیل تخفیف قلم'});
   box.append(make('div',{className:'actions'},[ls,lt,lv,lr,button('تخفیف قلم',()=>run(()=>api.setRestaurantLineDiscount(order.id,Number(ls.value),{type:lt.value,value:lv.value,reason:lr.value}),b=>'تخفیف قلم ثبت شد؛ قابل پرداخت '+fmt(b.total)),'smallbtn','ثبت تخفیف قلم '+order.number)]))}
 }else{
  box.append(make('p',{className:'hint',text:'صورت‌حساب تقسیم شده است: هر مهمان روی فاکتور خود امتیاز می‌گیرد؛ تخفیف امتیاز فقط روی فاکتور مهمانِ استفاده‌کننده می‌نشیند. کد تخفیف پیش از تقسیم اعمال می‌شود.'}));
  if(!order.split.guests.some(g=>g.invoiceId||g.status==='settled')){
   const pts=make('input',{type:'number',min:'0',step:'1',value:String(order.loyaltyRedeem?.points||''),aria:'امتیاز قابل استفاده '+order.number,placeholder:'تعداد امتیاز',style:'max-width:140px'});
   const who=make('select',{aria:'مهمان استفاده‌کننده از امتیاز '+order.number});for(const g of order.split.guests)who.append(make('option',{value:String(g.guest),text:'برای مهمان '+g.guest}));who.value=String(order.split.loyaltyGuest||order.loyaltyRedeem?.guest||1);
   box.append(make('div',{className:'actions'},[pts,who,button('استفاده از امتیاز',()=>run(()=>api.redeemRestaurantPoints(order.id,pts.value||0,{guest:Number(who.value)}),b=>'تخفیف امتیاز '+fmt(b.loyaltyDiscount)+' تومان روی فاکتور مهمان '+who.value),'smallbtn','استفاده از امتیاز '+order.number),order.loyaltyRedeem?button('لغو امتیاز',()=>run(()=>api.redeemRestaurantPoints(order.id,0,{guest:Number(who.value)}),'استفاده از امتیاز لغو شد.'),'smallbtn'):null]));
  }
 }
 const rules=order.lines.filter(l=>l.priceRule&&l.state!=='void');
 if(rules.length)box.append(make('p',{className:'hint',text:'ساعت خوش/قاعده قیمت: '+rules.map(l=>l.name+' · '+l.priceRule.name+' · '+fmt(l.discount)+' تومان').join(' | ')}));
 if(bill&&(bill.loyaltyDiscount||bill.promoDiscount))box.append(make('p',{className:'hint',text:(bill.promoDiscount?'کد تخفیف: '+fmt(bill.promoDiscount)+' تومان · ':'')+(bill.loyaltyDiscount?'امتیاز باشگاه: '+fmt(bill.loyaltyDiscount)+' تومان':'')}));
 return box;
}

const api={panelsHtml,mount,render,orderExtras,GROUP_MATCHERS,CLUB_GROUP,renderProfile};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.HesabyarRestaurantPlusUI=api;
})(typeof window!=='undefined'?window:globalThis);
