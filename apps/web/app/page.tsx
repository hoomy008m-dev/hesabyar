const capabilities = [
  { title: "هستهٔ مالی", detail: "دفتر حسابداری، خزانه و گزارش‌های مالی", status: "هستهٔ فعلی حفظ می‌شود" },
  { title: "پنل کافه و رستوران", detail: "صندوق، میزها، سفارش، آشپزخانه و چاپ", status: "اولویت نخست مهاجرت" },
  { title: "پنل‌های تخصصی", detail: "فروشگاهی، تولیدی، خدماتی، درمانی و آموزشی", status: "معماری چندصنفی" },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex items-center justify-between gap-4 border-b border-[var(--hy-line)] pb-6">
        <div>
          <p className="text-sm text-[var(--hy-muted)]">پلتفرم یکپارچه مدیریت کسب‌وکار</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">حساب‌یار</h1>
        </div>
        <span className="rounded-full border border-[var(--hy-line)] px-3 py-2 text-xs text-[var(--hy-accent)]">معماری نسل جدید</span>
      </header>

      <section className="py-12 sm:py-16">
        <p className="mb-4 text-sm font-bold text-[var(--hy-accent)]">یک حساب، یک خدمت، پنل تخصصی هر صنف</p>
        <h2 className="max-w-3xl text-3xl font-extrabold leading-[1.7] sm:text-5xl">
          مدیریت مالی و عملیات کسب‌وکار، در یک تجربهٔ یکپارچه.
        </h2>
        <p className="mt-5 max-w-2xl text-base leading-8 text-[var(--hy-muted)]">
          این پوستهٔ Next.js نقطهٔ شروع مهاجرت تدریجی است. نسخهٔ فعلی حساب‌یار و داده‌های آن در این مرحله دست‌نخورده باقی می‌مانند؛ اتصال قابلیت‌ها پس از انتقال و آزمون هر بخش انجام می‌شود.
        </p>
      </section>

      <section aria-label="دامنهٔ محصول" className="grid gap-4 md:grid-cols-3">
        {capabilities.map((item) => (
          <article key={item.title} className="rounded-2xl border border-[var(--hy-line)] bg-[var(--hy-panel)] p-5 sm:p-6">
            <h3 className="text-lg font-bold">{item.title}</h3>
            <p className="mt-3 min-h-14 text-sm leading-7 text-[var(--hy-muted)]">{item.detail}</p>
            <p className="mt-5 border-t border-[var(--hy-line)] pt-4 text-xs font-semibold text-[var(--hy-accent)]">{item.status}</p>
          </article>
        ))}
      </section>

      <footer className="mt-auto pt-12 text-xs leading-6 text-[var(--hy-muted)]">
        پوستهٔ آزمایشی توسعه · هنوز به داده‌های عملیاتی یا سامانهٔ ورود فعلی متصل نیست.
      </footer>
    </main>
  );
}
