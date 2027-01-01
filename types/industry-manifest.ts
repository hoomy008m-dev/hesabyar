import type { IndustryKey } from "./platform";

export type DeliveryState = "implemented" | "partial" | "planned";

export interface CapabilityEntry {
  id: string;
  label: string;
  state: DeliveryState;
  evidence?: string;
}

export interface IndustryManifest {
  key: IndustryKey;
  label: string;
  routeBase: string;
  shell: CapabilityEntry;
  navigation: readonly CapabilityEntry[];
  workflows: readonly CapabilityEntry[];
  forms: readonly CapabilityEntry[];
  kpis: readonly CapabilityEntry[];
  reports: readonly CapabilityEntry[];
  permissions: readonly CapabilityEntry[];
  modules: readonly CapabilityEntry[];
  tenantIsolation: "unverified" | "partially-tested" | "verified";
}

const item = (id: string, label: string, state: DeliveryState = "planned", evidence?: string): CapabilityEntry =>
  evidence ? { id, label, state, evidence } : { id, label, state };

const shared = {
  permissions: [
    item("role-gating", "کنترل دسترسی نقش‌محور", "partial", "محدودیت‌های فعلی UI به‌تنهایی مرز امنیتی نیستند."),
    item("tenant-scope", "محدودسازی دسترسی بر اساس کسب‌وکار", "planned"),
  ],
} as const;

/**
 * Explicit capability inventory for every supported profile.
 * "partial" and "planned" are intentional: a profile or menu entry is not proof
 * of a complete industry shell. Tenant isolation remains unverified until the
 * complete local/offline/cloud/RLS lifecycle has passing evidence.
 */
export const INDUSTRY_MANIFESTS: Readonly<Record<IndustryKey, IndustryManifest>> = {
  general: {
    key: "general", label: "عمومی و حسابداری", routeBase: "/app/general",
    shell: item("general-shell", "پوسته عمومی مشترک", "partial"),
    navigation: [item("finance", "مالی و حسابداری", "implemented"), item("reports", "گزارش‌ها", "partial"), item("vault", "مخزن امن", "partial")],
    workflows: [item("journal", "ثبت سند حسابداری", "partial"), item("cash-bank", "خزانه و بانک", "partial"), item("backup", "پشتیبان‌گیری", "partial")],
    forms: [item("journal-form", "فرم سند", "partial"), item("account-form", "فرم حساب", "partial")],
    kpis: [item("net-position", "برآیند مالی", "partial"), item("receivables", "مطالبات", "partial"), item("payables", "بدهی‌ها", "partial")],
    reports: [item("financial-reports", "گزارش‌های مالی", "partial")],
    permissions: [...shared.permissions], modules: [item("accounting-core", "هسته حسابداری", "implemented"), item("secure-vault", "مخزن رمزگذاری‌شده", "partial")],
    tenantIsolation: "unverified",
  },
  restaurant: {
    key: "restaurant", label: "کافه و رستوران", routeBase: "/app/restaurant",
    shell: item("restaurant-shell", "پوسته تخصصی کافه و رستوران", "partial", "پوسته و ماژول‌های تخصصی موجودند؛ تکمیل همه گردش‌کارها و تست‌ها تأیید نشده است."),
    navigation: [item("dashboard", "داشبورد عملیات", "partial"), item("pos", "صندوق و فروش", "partial"), item("tables", "سالن و میزها", "partial"), item("kitchen", "آشپزخانه و KOT", "partial"), item("recipes", "رسپی و مواد اولیه", "partial"), item("inventory", "انبار و تأمین", "partial"), item("printing", "چاپ و فیش", "partial")],
    workflows: [item("order-to-kitchen", "سفارش تا آشپزخانه", "partial"), item("table-service", "سرویس میز", "partial"), item("recipe-costing", "بهای تمام‌شده رسپی", "partial"), item("reprint-audit", "چاپ مجدد و ثبت رویداد", "partial")],
    forms: [item("menu-item", "تعریف آیتم منو", "partial"), item("recipe", "تعریف رسپی", "partial"), item("order", "ثبت سفارش", "partial"), item("purchase", "ثبت خرید مواد اولیه", "partial")],
    kpis: [item("daily-sales", "فروش روزانه", "partial"), item("average-ticket", "میانگین فاکتور", "planned"), item("food-cost", "درصد هزینه مواد", "planned"), item("table-turnover", "گردش میز", "planned")],
    reports: [item("sales-mix", "ترکیب فروش منو", "partial"), item("ingredient-usage", "مصرف مواد اولیه", "partial"), item("shift-close", "گزارش بستن شیفت", "partial")],
    permissions: [...shared.permissions, item("cashier-kitchen-roles", "نقش صندوق‌دار و آشپزخانه", "planned")],
    modules: [item("cafe-core", "هسته کافه", "implemented"), item("cafe-pos", "صندوق کافه", "partial"), item("cafe-kds", "نمایش آشپزخانه", "partial"), item("restaurant-escpos", "چاپ حرارتی", "partial")],
    tenantIsolation: "unverified",
  },
  retail: {
    key: "retail", label: "فروشگاه و خرده‌فروشی", routeBase: "/app/retail",
    shell: item("retail-shell", "پوسته مستقل فروشگاه", "partial", "برش عمودی مستقل وجود دارد؛ خرید، مرجوعی، تأمین‌کننده و مجوزها کامل نیستند."),
    navigation: [item("pos", "صندوق فروش", "partial"), item("goods", "کالا و بارکد", "partial"), item("stock", "موجودی", "partial"), item("customers", "مشتریان", "partial"), item("shifts", "شیفت صندوق", "partial"), item("reports", "گزارش فروش", "partial")],
    workflows: [item("sale", "فروش کالا", "partial"), item("stock-count", "شمارش موجودی", "planned"), item("purchase-return", "خرید و مرجوعی", "planned")],
    forms: [item("goods", "تعریف کالا", "partial"), item("sale", "ثبت فروش", "partial"), item("supplier", "تعریف تأمین‌کننده", "planned")],
    kpis: [item("sales", "فروش روزانه و ماهانه", "partial"), item("low-stock", "کالای زیر نقطه سفارش", "partial")],
    reports: [item("sales-report", "گزارش فروش", "partial"), item("stock-report", "گزارش موجودی", "partial")],
    permissions: [...shared.permissions, item("retail-roles", "نقش صندوق‌دار و انباردار", "planned")],
    modules: [item("retail-shell", "پوسته فروشگاه", "partial"), item("retail-shifts", "شیفت صندوق", "partial")],
    tenantIsolation: "unverified",
  },
  manufacturing: {
    key: "manufacturing", label: "تولید و صنعت", routeBase: "/app/manufacturing",
    shell: item("manufacturing-shell", "پوسته مستقل تولید", "partial", "برش عمودی تولید وجود دارد؛ چرخه کامل دستورکار و نگهداری ماشین‌آلات ناقص است."),
    navigation: [item("recipes", "فرمول ساخت و BOM", "partial"), item("production", "اجرای تولید", "partial"), item("planning", "برنامه‌ریزی ظرفیت", "partial"), item("quality", "کنترل کیفیت", "partial"), item("materials", "مواد اولیه", "partial"), item("costing", "بهای تولید", "partial")],
    workflows: [item("bom", "فرمول ساخت", "partial"), item("production-order", "دستور تولید", "partial"), item("quality-check", "بازرسی کیفیت", "partial"), item("material-consumption", "مصرف مواد", "partial")],
    forms: [item("bom-form", "فرم BOM", "partial"), item("production-order-form", "فرم دستور تولید", "partial"), item("qc-form", "فرم کنترل کیفیت", "partial")],
    kpis: [item("scheduled-orders", "سفارش‌های برنامه‌ریزی‌شده", "partial"), item("late-orders", "سفارش‌های معوق", "partial"), item("yield", "بازده تولید", "partial")],
    reports: [item("production-cost", "گزارش بهای تولید", "partial"), item("quality-report", "گزارش کیفیت", "partial")],
    permissions: [...shared.permissions, item("production-roles", "نقش برنامه‌ریز و اپراتور", "planned")],
    modules: [item("manufacturing-shell", "پوسته تولید", "partial"), item("production-planning", "برنامه‌ریزی تولید", "partial")],
    tenantIsolation: "unverified",
  },
  services: {
    key: "services", label: "خدمات و پیمانکاری", routeBase: "/app/services",
    shell: item("services-shell", "پوسته خدمات و پیمانکاری", "partial"),
    navigation: [item("crm", "مشتریان و CRM", "partial"), item("contracts", "قراردادها", "partial"), item("work-orders", "دستورکار و پروژه", "partial"), item("billing", "صورتحساب", "partial")],
    workflows: [item("contract-lifecycle", "چرخه قرارداد", "partial"), item("work-order", "اجرای دستورکار", "partial"), item("progress-billing", "صورت‌وضعیت", "partial")],
    forms: [item("contract", "فرم قرارداد", "partial"), item("work-order", "فرم دستورکار", "partial"), item("progress", "فرم پیشرفت کار", "planned")],
    kpis: [item("open-work", "کارهای باز", "partial"), item("contract-value", "ارزش قراردادها", "partial")],
    reports: [item("project-margin", "سودآوری پروژه", "planned"), item("work-order-status", "وضعیت دستورکارها", "partial")],
    permissions: [...shared.permissions, item("project-roles", "نقش مدیر پروژه و مجری", "planned")],
    modules: [item("service-workorders", "دستورکار خدماتی", "partial"), item("contracting-progress", "صورت‌وضعیت پیمانکاری", "partial")],
    tenantIsolation: "unverified",
  },
  clinic: {
    key: "clinic", label: "کلینیک و درمانگاه", routeBase: "/app/clinic",
    shell: item("clinic-shell", "پوسته کلینیک", "partial"),
    navigation: [item("appointments", "نوبت‌دهی", "partial"), item("patients", "پرونده مراجعان", "planned"), item("billing", "پذیرش و تسویه", "partial")],
    workflows: [item("appointment", "رزرو و مدیریت نوبت", "partial"), item("visit", "پذیرش مراجعه", "planned"), item("settlement", "تسویه", "partial")],
    forms: [item("appointment-form", "فرم نوبت", "partial"), item("patient-form", "فرم پرونده", "planned")],
    kpis: [item("today-appointments", "نوبت‌های امروز", "partial"), item("provider-load", "ظرفیت ارائه‌دهندگان", "planned")],
    reports: [item("appointments-report", "گزارش نوبت‌ها", "partial")],
    permissions: [...shared.permissions, item("clinic-roles", "نقش پذیرش و درمانگر", "planned")],
    modules: [item("clinic-appointments", "نوبت‌دهی کلینیک", "partial")],
    tenantIsolation: "unverified",
  },
  education: {
    key: "education", label: "آموزش و شهریه", routeBase: "/app/education",
    shell: item("education-shell", "پوسته آموزش", "partial"),
    navigation: [item("courses", "دوره‌ها", "partial"), item("enrollments", "ثبت‌نام", "partial"), item("tuition", "شهریه", "partial")],
    workflows: [item("enrollment", "ثبت‌نام دانش‌پذیر", "partial"), item("tuition-collection", "دریافت شهریه", "partial"), item("installments", "اقساط شهریه", "partial")],
    forms: [item("course-form", "فرم دوره", "partial"), item("enrollment-form", "فرم ثبت‌نام", "partial")],
    kpis: [item("active-enrollments", "ثبت‌نام‌های فعال", "partial"), item("overdue-tuition", "شهریه معوق", "partial")],
    reports: [item("tuition-report", "گزارش شهریه", "partial"), item("course-capacity", "ظرفیت دوره‌ها", "planned")],
    permissions: [...shared.permissions, item("education-roles", "نقش مدیر آموزش و مدرس", "planned")],
    modules: [item("education-tuition", "شهریه و ثبت‌نام", "partial")],
    tenantIsolation: "unverified",
  },
  apparel: {
    key: "apparel", label: "پوشاک", routeBase: "/app/apparel",
    shell: item("apparel-shell", "پوسته پوشاک", "partial"),
    navigation: [item("variants", "سایز و رنگ", "partial"), item("pos", "فروش", "partial"), item("stock", "انبار", "partial")],
    workflows: [item("variant-stock", "موجودی بر اساس سایز و رنگ", "partial"), item("returns", "تعویض و مرجوعی", "planned")],
    forms: [item("variant-form", "تعریف تنوع کالا", "partial"), item("product-form", "تعریف پوشاک", "partial")],
    kpis: [item("size-availability", "موجودی سایزها", "planned"), item("sales", "فروش", "partial")],
    reports: [item("variant-sales", "فروش بر اساس سایز و رنگ", "planned")],
    permissions: [...shared.permissions], modules: [item("apparel-variants", "تنوع کالا", "partial")],
    tenantIsolation: "unverified",
  },
  watch: {
    key: "watch", label: "ساعت و جواهر", routeBase: "/app/watch",
    shell: item("watch-shell", "پوسته ساعت و جواهر", "planned"),
    navigation: [item("serials", "سریال و اصالت کالا", "partial"), item("pos", "فروش", "partial"), item("stock", "موجودی", "partial")],
    workflows: [item("serial-trace", "رهگیری سریال و ضمانت", "planned"), item("valuation", "ارزش‌گذاری", "planned")],
    forms: [item("serial-form", "ثبت سریال", "planned"), item("warranty-form", "ثبت ضمانت", "planned")],
    kpis: [item("serial-stock", "موجودی سریال‌دار", "planned")],
    reports: [item("warranty-report", "گزارش ضمانت", "planned")],
    permissions: [...shared.permissions], modules: [],
    tenantIsolation: "unverified",
  },
  mobile: {
    key: "mobile", label: "موبایل و دیجیتال", routeBase: "/app/mobile",
    shell: item("mobile-shell", "پوسته موبایل و دیجیتال", "planned"),
    navigation: [item("serials", "IMEI و سریال", "partial"), item("pos", "فروش", "partial"), item("stock", "موجودی", "partial")],
    workflows: [item("imei-trace", "رهگیری IMEI", "planned"), item("activation", "ثبت فعال‌سازی", "planned"), item("installments", "فروش اقساطی", "planned")],
    forms: [item("imei-form", "ثبت IMEI", "planned"), item("activation-form", "فرم فعال‌سازی", "planned")],
    kpis: [item("imei-stock", "موجودی بر اساس IMEI", "planned")],
    reports: [item("device-margin", "حاشیه سود دستگاه", "planned")],
    permissions: [...shared.permissions], modules: [],
    tenantIsolation: "unverified",
  },
  supermarket: {
    key: "supermarket", label: "سوپرمارکت", routeBase: "/app/supermarket",
    shell: item("supermarket-shell", "پوسته سوپرمارکت", "planned"),
    navigation: [item("pos", "صندوق سریع", "partial"), item("stock", "موجودی و انقضا", "partial"), item("purchases", "تأمین کالا", "planned")],
    workflows: [item("expiry", "کنترل تاریخ انقضا", "planned"), item("fast-checkout", "فروش سریع", "partial"), item("replenishment", "تأمین مجدد", "planned")],
    forms: [item("barcode", "تعریف بارکد", "partial"), item("expiry-batch", "ثبت سری ساخت و انقضا", "planned")],
    kpis: [item("near-expiry", "کالاهای نزدیک انقضا", "planned"), item("daily-sales", "فروش روزانه", "partial")],
    reports: [item("expiry-report", "گزارش انقضا", "planned")],
    permissions: [...shared.permissions], modules: [],
    tenantIsolation: "unverified",
  },
  autoparts: {
    key: "autoparts", label: "لوازم یدکی", routeBase: "/app/autoparts",
    shell: item("autoparts-shell", "پوسته لوازم یدکی", "planned"),
    navigation: [item("catalog", "کاتالوگ قطعات", "planned"), item("compatibility", "سازگاری خودرو", "planned"), item("stock", "انبار", "partial"), item("pos", "فروش", "partial")],
    workflows: [item("fitment", "تطبیق قطعه با خودرو", "planned"), item("cross-reference", "معادل‌یابی قطعه", "planned")],
    forms: [item("part-form", "تعریف قطعه", "planned"), item("vehicle-form", "تعریف خودرو", "planned")],
    kpis: [item("parts-availability", "موجودی قطعات", "planned")],
    reports: [item("parts-turnover", "گردش قطعات", "planned")],
    permissions: [...shared.permissions], modules: [],
    tenantIsolation: "unverified",
  },
};

export function getIndustryManifest(key: IndustryKey): IndustryManifest {
  return INDUSTRY_MANIFESTS[key];
}

export function getIncompleteCapabilities(manifest: IndustryManifest): CapabilityEntry[] {
  return [
    manifest.shell,
    ...manifest.navigation,
    ...manifest.workflows,
    ...manifest.forms,
    ...manifest.kpis,
    ...manifest.reports,
    ...manifest.permissions,
    ...manifest.modules,
  ].filter((entry) => entry.state !== "implemented");
}
