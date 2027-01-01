import type { IndustryKey } from "./platform.js";

export type CapabilityStatus = "implemented" | "partial" | "planned";
export type IndustryImplementationStatus = "partial" | "planned";

export interface ManifestCapability {
  id: string;
  label: string;
  status: CapabilityStatus;
}

export interface ManifestNavigationItem {
  id: string;
  label: string;
  route: string;
  requiredPermission: string;
  status: CapabilityStatus;
}

export interface IndustryPanelManifest {
  key: IndustryKey;
  label: string;
  routeBase: string;
  shell: {
    id: string;
    status: IndustryImplementationStatus;
    evidence: string;
  };
  navigation: readonly ManifestNavigationItem[];
  workflows: readonly ManifestCapability[];
  forms: readonly ManifestCapability[];
  kpis: readonly ManifestCapability[];
  reports: readonly ManifestCapability[];
  permissions: readonly string[];
  modules: readonly string[];
  implementationStatus: IndustryImplementationStatus;
  limitations: readonly string[];
}

const partial = (id: string, label: string): ManifestCapability => ({
  id, label, status: "partial"
});

const nav = (id: string, label: string): ManifestNavigationItem => ({
  id, label, route: `/${id}`, requiredPermission: `${id}.read`, status: "partial"
});

/**
 * Honest capability inventory for every currently accepted industry profile.
 * "partial" is deliberate: current page classification and module wiring do not
 * prove a complete independent shell or end-to-end tenant isolation.
 */
export const INDUSTRY_PANEL_MANIFESTS = {
  general: {
    key: "general", label: "عمومی", routeBase: "/app/general",
    shell: { id: "general-shell", status: "partial", evidence: "Shared HesabYar application shell; not an independently verified industry shell." },
    navigation: [nav("overview", "نمای کلی"), nav("accounting", "حسابداری"), nav("reports", "گزارش‌ها")],
    workflows: [partial("financial-posting", "ثبت و گردش اسناد مالی"), partial("period-close", "بستن دوره مالی")],
    forms: [partial("invoice", "فاکتور"), partial("journal-entry", "سند حسابداری")],
    kpis: [partial("cash-balance", "مانده نقد"), partial("receivables", "مطالبات")],
    reports: [partial("financial-statements", "گزارش‌های مالی"), partial("cash-flow", "جریان نقد")],
    permissions: ["accounting.read", "accounting.write", "reports.read"],
    modules: ["app-core.js", "financial-reports.js", "financial-posting.js"],
    implementationStatus: "partial",
    limitations: ["Tenant lifecycle isolation is not proven end-to-end.", "This is the shared platform workspace, not a vertical-specific shell."]
  },
  restaurant: {
    key: "restaurant", label: "کافه و رستوران", routeBase: "/app/restaurant",
    shell: { id: "restaurant-shell", status: "partial", evidence: "Restaurant-specific runtime modules exist; complete independent shell and all operational gates remain unverified." },
    navigation: [nav("dashboard", "داشبورد رستوران"), nav("pos", "صندوق و سفارش"), nav("tables", "سالن و میزها"), nav("kitchen", "آشپزخانه"), nav("recipes", "رسپی و مواد اولیه"), nav("inventory", "انبار"), nav("reports", "گزارش‌های رستوران")],
    workflows: [partial("order-to-kitchen", "ثبت سفارش تا آشپزخانه"), partial("table-service", "مدیریت میز و سالن"), partial("recipe-costing", "بهای تمام‌شده رسپی"), partial("thermal-printing", "چاپ فیش و KOT")],
    forms: [partial("restaurant-order", "سفارش"), partial("recipe", "رسپی"), partial("stock-receipt", "رسید مواد اولیه")],
    kpis: [partial("daily-sales", "فروش روز"), partial("open-orders", "سفارش‌های باز"), partial("food-cost", "درصد هزینه مواد")],
    reports: [partial("sales-mix", "ترکیب فروش"), partial("waste", "ضایعات"), partial("recipe-margin", "حاشیه سود رسپی")],
    permissions: ["restaurant.orders.read", "restaurant.orders.write", "restaurant.kitchen.manage", "restaurant.inventory.manage", "restaurant.reports.read"],
    modules: ["cafe-core.js", "cafe-pos.js", "cafe-checkout.js", "cafe-kds.js", "restaurant-core.js", "restaurant-ops.js", "restaurant-escpos.js"],
    implementationStatus: "partial",
    limitations: ["Full restaurant database coverage and printer matrix require verification.", "Tenant isolation and complete end-to-end workflows are not yet certified."]
  },
  retail: {
    key: "retail", label: "فروشگاه و خرده‌فروشی", routeBase: "/app/retail",
    shell: { id: "retail-shell", status: "partial", evidence: "Standalone retail vertical slice exists in PR #273; full workflow coverage is incomplete." },
    navigation: [nav("overview", "نمای کلی فروشگاه"), nav("pos", "صندوق"), nav("goods", "کالا و بارکد"), nav("stock", "موجودی"), nav("customers", "مشتریان"), nav("cash-shifts", "شیفت صندوق"), nav("reports", "گزارش فروش")],
    workflows: [partial("sale", "فروش"), partial("stock-control", "کنترل موجودی"), partial("returns", "مرجوعی و تعویض")],
    forms: [partial("product", "کالا"), partial("sale", "فاکتور فروش"), partial("stock-adjustment", "اصلاح موجودی")],
    kpis: [partial("daily-sales", "فروش روز"), partial("low-stock", "کالای کم‌موجود"), partial("gross-margin", "حاشیه سود")],
    reports: [partial("sales", "گزارش فروش"), partial("inventory", "گزارش موجودی")],
    permissions: ["retail.pos.read", "retail.pos.write", "retail.stock.manage", "retail.reports.read"],
    modules: ["retail-shifts.js", "apparel-variants.js"],
    implementationStatus: "partial",
    limitations: ["Purchases, returns, supplier workflows and role-specific permissions remain incomplete."]
  },
  manufacturing: {
    key: "manufacturing", label: "تولید و صنعت", routeBase: "/app/manufacturing",
    shell: { id: "manufacturing-shell", status: "partial", evidence: "Standalone manufacturing vertical slice exists in PR #274; ERP completeness is not established." },
    navigation: [nav("overview", "نمای کلی تولید"), nav("bom", "فرمول ساخت"), nav("execution", "اجرای تولید"), nav("capacity", "ظرفیت"), nav("quality", "کنترل کیفیت"), nav("materials", "مواد اولیه"), nav("costing", "بهای تمام‌شده")],
    workflows: [partial("production-order", "دستور تولید"), partial("material-consumption", "مصرف مواد"), partial("quality-inspection", "کنترل کیفیت")],
    forms: [partial("bill-of-materials", "فرمول ساخت"), partial("production-order", "دستور تولید"), partial("quality-check", "فرم کنترل کیفیت")],
    kpis: [partial("scheduled-orders", "سفارش برنامه‌ریزی‌شده"), partial("late-orders", "سفارش دیرکرد")],
    reports: [partial("production-cost", "هزینه تولید"), partial("capacity-utilization", "بهره‌برداری ظرفیت")],
    permissions: ["manufacturing.production.manage", "manufacturing.quality.manage", "manufacturing.inventory.read"],
    modules: ["production-planning.js"],
    implementationStatus: "partial",
    limitations: ["Multi-stage routing, maintenance, advanced QC and procurement remain incomplete."]
  },
  services: {
    key: "services", label: "خدمات و پیمانکاری", routeBase: "/app/services",
    shell: { id: "services-shell", status: "partial", evidence: "Current services workspace includes shared pages and focused contracting/work-order modules." },
    navigation: [nav("overview", "نمای کلی خدمات"), nav("crm", "مشتریان و CRM"), nav("work-orders", "سفارش‌کار"), nav("contracts", "قراردادها"), nav("invoices", "صورت‌وضعیت"), nav("reports", "گزارش پروژه")],
    workflows: [partial("work-order-lifecycle", "چرخه سفارش‌کار"), partial("contract-progress", "پیشرفت پیمان"), partial("billing", "صورت‌وضعیت و صورتحساب")],
    forms: [partial("work-order", "دستورکار"), partial("contract", "قرارداد"), partial("progress-statement", "صورت‌وضعیت")],
    kpis: [partial("open-work-orders", "سفارش‌کار باز"), partial("contract-progress", "پیشرفت قرارداد")],
    reports: [partial("project-profitability", "سودآوری پروژه"), partial("work-order-aging", "عمر سفارش‌کار")],
    permissions: ["services.workorders.manage", "services.contracts.manage", "services.reports.read"],
    modules: ["service-workorders.js", "contracting-progress.js"],
    implementationStatus: "partial",
    limitations: ["Dedicated services shell and complete project lifecycle are not yet verified."]
  },
  clinic: {
    key: "clinic", label: "کلینیک", routeBase: "/app/clinic",
    shell: { id: "clinic-shell", status: "partial", evidence: "Clinic appointment module exists; independent shell is not verified." },
    navigation: [nav("overview", "نمای کلی کلینیک"), nav("appointments", "نوبت‌دهی"), nav("patients", "پرونده مراجعان"), nav("billing", "مالی و تسویه"), nav("reports", "گزارش‌ها")],
    workflows: [partial("appointment", "نوبت‌دهی و پذیرش"), partial("patient-visit", "مراجعه بیمار"), partial("settlement", "تسویه")],
    forms: [partial("appointment", "ثبت نوبت"), partial("patient", "پرونده بیمار")],
    kpis: [partial("today-appointments", "نوبت امروز"), partial("provider-load", "ظرفیت ارائه‌دهنده")],
    reports: [partial("appointments", "گزارش نوبت‌ها"), partial("revenue", "درآمد خدمات")],
    permissions: ["clinic.appointments.manage", "clinic.patients.read", "clinic.reports.read"],
    modules: ["clinic-appointments.js"],
    implementationStatus: "partial",
    limitations: ["Clinical record scope, privacy controls and independent shell require further implementation and review."]
  },
  education: {
    key: "education", label: "آموزش", routeBase: "/app/education",
    shell: { id: "education-shell", status: "partial", evidence: "Tuition and enrollment module exists; independent shell is not verified." },
    navigation: [nav("overview", "نمای کلی آموزش"), nav("courses", "دوره‌ها"), nav("enrollments", "ثبت‌نام"), nav("tuition", "شهریه"), nav("reports", "گزارش‌ها")],
    workflows: [partial("course-enrollment", "ثبت‌نام دوره"), partial("tuition-collection", "دریافت شهریه"), partial("installments", "اقساط")],
    forms: [partial("course", "تعریف دوره"), partial("enrollment", "ثبت‌نام هنرجو")],
    kpis: [partial("active-enrollments", "ثبت‌نام فعال"), partial("overdue-tuition", "شهریه معوق")],
    reports: [partial("enrollment-report", "گزارش ثبت‌نام"), partial("tuition-aging", "مانده شهریه")],
    permissions: ["education.courses.manage", "education.enrollments.manage", "education.reports.read"],
    modules: ["education-tuition.js"],
    implementationStatus: "partial",
    limitations: ["Academic scheduling, attendance and complete learner lifecycle remain incomplete."]
  },
  apparel: {
    key: "apparel", label: "پوشاک", routeBase: "/app/apparel",
    shell: { id: "apparel-shell", status: "partial", evidence: "Variant module exists; standalone apparel shell is not verified." },
    navigation: [nav("overview", "نمای کلی پوشاک"), nav("pos", "فروش"), nav("variants", "سایز و رنگ"), nav("stock", "موجودی"), nav("reports", "گزارش‌ها")],
    workflows: [partial("variant-management", "مدیریت سایز و رنگ"), partial("sales", "فروش پوشاک")],
    forms: [partial("variant-matrix", "ماتریس تنوع کالا"), partial("product", "کالای پوشاک")],
    kpis: [partial("variant-stock", "موجودی بر اساس سایز و رنگ"), partial("sales", "فروش")],
    reports: [partial("size-performance", "عملکرد سایزها"), partial("inventory", "موجودی")],
    permissions: ["apparel.variants.manage", "apparel.sales.write", "apparel.reports.read"],
    modules: ["apparel-variants.js"],
    implementationStatus: "partial",
    limitations: ["Dedicated apparel shell and full size/color inventory lifecycle remain incomplete."]
  },
  watch: {
    key: "watch", label: "ساعت و جواهر", routeBase: "/app/watch",
    shell: { id: "watch-shell", status: "planned", evidence: "No dedicated shell verified; current profile uses shared workspace classification." },
    navigation: [nav("overview", "نمای کلی"), nav("catalog", "کاتالوگ"), nav("serials", "سریال و اصالت"), nav("sales", "فروش"), nav("reports", "گزارش‌ها")],
    workflows: [partial("serial-tracking", "رهگیری سریال"), partial("warranty", "گارانتی و اصالت")],
    forms: [partial("watch-item", "ثبت ساعت"), partial("warranty", "ثبت گارانتی")],
    kpis: [partial("serial-stock", "موجودی سریالی"), partial("warranty-expiry", "گارانتی‌های در آستانه پایان")],
    reports: [partial("serial-history", "تاریخچه سریال"), partial("margin", "حاشیه سود")],
    permissions: ["watch.catalog.manage", "watch.serials.manage", "watch.reports.read"],
    modules: [],
    implementationStatus: "planned",
    limitations: ["Industry-specific data model, workflows, modules and shell are not implemented."]
  },
  mobile: {
    key: "mobile", label: "موبایل و دیجیتال", routeBase: "/app/mobile",
    shell: { id: "mobile-shell", status: "planned", evidence: "No dedicated shell verified; current profile uses shared workspace classification." },
    navigation: [nav("overview", "نمای کلی"), nav("devices", "دستگاه‌ها"), nav("serials", "IMEI و سریال"), nav("repairs", "تعمیرات"), nav("sales", "فروش")],
    workflows: [partial("imei-tracking", "رهگیری IMEI"), partial("repair-intake", "پذیرش تعمیر"), partial("device-sale", "فروش دستگاه")],
    forms: [partial("device", "ثبت دستگاه"), partial("repair", "فرم تعمیر")],
    kpis: [partial("device-stock", "موجودی دستگاه"), partial("repair-backlog", "تعمیرات باز")],
    reports: [partial("imei-history", "تاریخچه IMEI"), partial("repair-margin", "سود تعمیرات")],
    permissions: ["mobile.devices.manage", "mobile.repairs.manage", "mobile.reports.read"],
    modules: [],
    implementationStatus: "planned",
    limitations: ["IMEI, repair lifecycle, trade-in and dedicated shell are not implemented."]
  },
  supermarket: {
    key: "supermarket", label: "سوپرمارکت", routeBase: "/app/supermarket",
    shell: { id: "supermarket-shell", status: "planned", evidence: "No dedicated shell verified; current profile uses shared workspace classification." },
    navigation: [nav("overview", "نمای کلی"), nav("pos", "صندوق سریع"), nav("goods", "کالا و بارکد"), nav("expiry", "تاریخ انقضا"), nav("stock", "موجودی")],
    workflows: [partial("barcode-checkout", "فروش بارکدی"), partial("expiry-control", "کنترل انقضا"), partial("replenishment", "تأمین مجدد")],
    forms: [partial("perishable-batch", "سری ساخت و انقضا"), partial("replenishment", "درخواست تأمین")],
    kpis: [partial("fast-moving", "کالاهای پرفروش"), partial("expiry-risk", "کالای نزدیک انقضا")],
    reports: [partial("category-margin", "سود گروه کالا"), partial("expiry-loss", "ضایعات انقضا")],
    permissions: ["supermarket.pos.write", "supermarket.stock.manage", "supermarket.reports.read"],
    modules: [],
    implementationStatus: "planned",
    limitations: ["Perishable batch, expiry, scale/barcode integration and dedicated shell are not implemented."]
  },
  autoparts: {
    key: "autoparts", label: "لوازم یدکی", routeBase: "/app/autoparts",
    shell: { id: "autoparts-shell", status: "planned", evidence: "No dedicated shell verified; current profile uses shared workspace classification." },
    navigation: [nav("overview", "نمای کلی"), nav("catalog", "کاتالوگ قطعات"), nav("compatibility", "سازگاری خودرو"), nav("stock", "انبار"), nav("sales", "فروش")],
    workflows: [partial("part-compatibility", "سازگاری قطعه و خودرو"), partial("serial-tracking", "رهگیری سریال"), partial("procurement", "تأمین قطعات")],
    forms: [partial("part", "تعریف قطعه"), partial("vehicle-fitment", "سازگاری خودرو")],
    kpis: [partial("stock-coverage", "پوشش موجودی"), partial("dead-stock", "قطعات کم‌گردش")],
    reports: [partial("fitment-demand", "تقاضای سازگاری"), partial("inventory-aging", "عمر موجودی")],
    permissions: ["autoparts.catalog.manage", "autoparts.stock.manage", "autoparts.reports.read"],
    modules: [],
    implementationStatus: "planned",
    limitations: ["Vehicle fitment catalog, interchange data and dedicated shell are not implemented."]
  }
} as const satisfies Record<IndustryKey, IndustryPanelManifest>;

export function getIndustryPanelManifest(industry: IndustryKey): IndustryPanelManifest {
  return INDUSTRY_PANEL_MANIFESTS[industry];
}

export function isIndustryPanelComplete(industry: IndustryKey): boolean {
  return INDUSTRY_PANEL_MANIFESTS[industry].implementationStatus === "partial"
    ? false
    : INDUSTRY_PANEL_MANIFESTS[industry].shell.status === "partial";
}
