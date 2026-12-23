# Hesabyar — zero-budget launch validation kit

This kit is for validating demand before spending money or enabling payments. It is not an order page and must not imply that paid plans are available.

## Positioning

**Working one-line description**

حساب‌یار؛ ابزار ساده و دقیق برای اینکه دخل‌وخرج، بدهی‌ها، طلب‌ها و وضعیت مالی‌ات همیشه روشن باشد.

**Core promise**

به‌جای پراکندگی اطلاعات مالی در پیام‌ها، دفترها و فایل‌های مختلف، ثبت‌ها و گزارش‌های مالی را در یک فضای منظم و قابل فهم نگه دار.

Do not claim cloud synchronization, team collaboration, bank connectivity, automatic recurring payments, or enterprise-grade security unless those capabilities are actually implemented and independently verified.

## Audience hypotheses

### Individuals

Likely problems to validate:
- They do not know where their money goes each month.
- They forget who owes them money or whom they owe.
- They use notes, spreadsheets or several apps and lose consistency.
- They want a quick daily workflow and understandable reports.

### Small businesses

Likely problems to validate:
- Personal and business expenses get mixed.
- They need a simple record of cash flow, receivables and payables.
- They want a quick daily summary without a complex accounting system.
- More than one person may need access (this is a future capability until implemented).

Do not assume these are true; interview people and record what they actually say.

## Landing-page copy (draft)

### Headline
**حساب‌وکتابت همیشه روشن.**

### Subheadline
درآمد، هزینه، بدهی و طلب‌هایت را یک‌جا ثبت کن و تصویر واضح‌تری از وضعیت مالی‌ات داشته باش.

### Benefits
- ثبت و دسته‌بندی تراکنش‌ها
- پیگیری بدهی‌ها و طلب‌ها
- مشاهده گزارش و روند مالی
- نگهداری اطلاعات روی دستگاه و تهیه نسخه پشتیبان (describe the current implementation precisely; do not imply cloud backup)

### Call to action
**برای آزمایش نسخه حساب‌یار اعلام علاقه کن.**

Supporting text: «این فرم فقط برای اعلام علاقه و دریافت دعوت آزمایش است؛ سفارش یا خرید محسوب نمی‌شود و در حال حاضر پرداختی دریافت نمی‌کنیم.»

## Interview script — individuals (10 minutes)

1. در حال حاضر درآمدها و هزینه‌هایت را کجا ثبت می‌کنی؟
2. آخرین باری که فهمیدن وضعیت مالی‌ات سخت شد، چه اتفاقی افتاد؟
3. چطور بدهی‌ها و طلب‌ها را پیگیری می‌کنی؟
4. چه چیزی در روش فعلی‌ات بیشتر اذیتت می‌کند؟
5. تا حالا چه اپلیکیشن یا روشی را امتحان کرده‌ای؟ چرا ادامه ندادی؟
6. اگر قرار باشد فقط یک مشکل مالی روزمره‌ات حل شود، آن چیست؟
7. بعد از دیدن نمونه حساب‌یار، کدام قسمت واقعاً به کارت می‌آید و کدام قسمت نه؟
8. برای چنین ابزاری چه مدل پرداختی منطقی‌تر است؟ ماهانه، سالانه یا رایگان با امکانات محدود؟ چرا؟

## Interview script — small businesses (10–15 minutes)

1. فروش، هزینه‌ها و پرداخت‌های روزانه را چطور ثبت می‌کنید؟
2. چطور هزینه‌های شخصی را از هزینه‌های کسب‌وکار جدا می‌کنید؟
3. گزارش مالی موردنیازتان را هر چند وقت یک‌بار تهیه می‌کنید؟
4. پیگیری طلب مشتریان و بدهی به تأمین‌کنندگان چطور انجام می‌شود؟
5. چه کسی باید به اطلاعات مالی دسترسی داشته باشد و با چه سطح دسترسی؟
6. کدام کار تکراری بیشترین زمان را از شما می‌گیرد؟
7. برای یک ابزار مالی ساده چه چیزی باعث می‌شود آن را به‌طور مداوم استفاده کنید؟
8. چه چیزی مانع اعتماد شما به یک ابزار مالی جدید می‌شود؟
9. ترجیح پرداخت شما ماهانه است یا سالانه؟ چه چیزی باید در محصول باشد تا پرداخت را توجیه کند؟

## Evidence log

For each conversation, record only non-sensitive notes:
- Segment: individual / small business
- Current method: notebook / spreadsheet / app / other
- Main problem in the interviewee's own words
- Frequency and consequence of the problem
- Existing alternatives tried
- Most valuable requested capability
- Pricing reaction (do not treat a hypothetical answer as a purchase commitment)
- Follow-up permission: yes / no

Never ask for bank credentials, card details, national ID, account screenshots or actual financial records during discovery.

## Free, low-friction validation loop

1. Show the existing live PWA to 5 individuals and 5 small-business owners.
2. Ask them to complete one real workflow using sample data, not their sensitive financial information.
3. Observe where they hesitate; do not lead them toward positive feedback.
4. Ask what they would stop using to adopt Hesabyar.
5. Ask what would make them trust it with financial records.
6. Record objections and prioritize repeated problems, not the loudest single request.
7. Only after the message is clear, publish the landing-page copy on a free channel (social profile, community post or a simple free page).

## Suggested validation targets (not achieved yet)

- 10 interviews: 5 individuals and 5 small businesses.
- At least 6 interviewees independently describe a problem Hesabyar addresses.
- At least 4 agree to try a follow-up prototype.
- At least 3 return for a second session and complete a workflow.
- Capture the top 5 trust objections and top 5 missing capabilities.

These are decision thresholds for the experiment, not claims about current demand.

## Privacy and payment guardrails

- Do not collect sensitive financial data in a waitlist or interview.
- If collecting contact details, explain purpose, retention and deletion method; collect only what is needed and obtain consent.
- No deposits, pre-orders or payment links during this phase.
- No promise of a launch date, cloud sync, business multi-user access or recurring billing until implemented and tested.
- No paid subscriptions, domains, servers, SMS credits or advertising without the owner's explicit approval.

## Decision after the first 10 interviews

Choose one initial wedge based on evidence:
- Individual personal-finance tracking; or
- Daily cash-flow tracking for small businesses.

Do not try to market both with equal emphasis until one segment shows stronger repeated pain and actual continued use.
