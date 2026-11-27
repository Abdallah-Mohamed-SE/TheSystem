# قالب المهام اليومية (Daily Tasks & Prayer Timeline)

تطبيق ويب أحادي الصفحة باللغة العربية (RTL) لإدارة المهام اليومية، ومواقيت الصلاة (Aladhan API)، والمهام المتغيرة، والنوم المرن، والمنبّهات داخل المتصفح — بدون أي مكتبات خارجية أو أدوات بناء.

## التشغيل المحلي والبناء (Vite)

يعتمد التطبيق على وحدات ES Modules الأصلية (`<script type="module">`) وأداة Vite للبناء والتطوير المحلي (مناسب للنشر على Vercel والتغليف لاحقاً عبر Capacitor):

```bash
npm install
npm run dev
```

لبناء نسخة الإنتاج في مجلد `dist/`:

```bash
npm run build
```

ولمعاينة نسخة الإنتاج محلياً:

```bash
npm run preview
```

## البنية المعمارية (Layered Architecture)

اتجاه الاعتمادية: `ui -> services -> data & domain` (طبقة `domain` نقية تماماً ولا تستورد من أي طبقة أخرى).

- `index.html` — الهيكل الدلالي للتبويبات الثلاثة ونافذة المنبّه.
- `styles/` — أنماط CSS مقسمة (`theme.css`, `base.css`, `layout.css`, `components.css`).
- `src/main.js` — نقطة البداية وربط الأحداث الأساسية.
- `src/domain/` — دوال نقية بدون DOM أو `localStorage` أو `fetch`:
  - `time.js` — حسابات الوقت والتاريخ واللف حول منتصف الليل.
  - `periods.js` — ثوابت الفترات والصلوات وتصنيف الأوقات.
  - `scheduling.js` — جدولة المهام المتغيرة، النوم المرن، وكشف التداخلات والدورات.
  - `alarms.js` — فحص استحقاق المنبّهات وبناء قائمة المنبّهات.
  - `migration.js` — الترحيل الآمن للبيانات المحفوظة.
- `src/data/` — طبقة البيانات:
  - `storage.js` — قراءة/كتابة `localStorage` داخل `try/catch`.
  - `prayerApi.js` — جلب وتخزين تقويم Aladhan الشهري مع العمل دون اتصال.
- `src/services/` — خدمات التطبيق:
  - `dailyReset.js` — التصفير اليومي التلقائي.
  - `media.js` — Web Audio API وBrowser Notifications وScreen Wake Lock.
  - `alarmRunner.js` — مؤقّت فحص المنبّهات كل ثانية وإدارة الغفوة والإيقاف.
- `src/ui/` — طبقة الواجهة:
  - `store.js` — حالة التطبيق الموحدة.
  - `dragDrop.js` — السحب والإفلات بالماوس واللمس.
  - `components/` — مكونات الواجهة القابلة لإعادة الاستخدام.
  - `tabs/` — تبويبات `daily.js` و`today.js` و`variable.js`.
- `tests/` — اختبارات الوحدات والتكامل (`test_pure.js`, `test_e2e_dom.js`, `test_auth.js`).

## إعداد Supabase (اختياري للمزامنة والحسابات)

يعمل التطبيق محلياً بالكامل بدون حساب عند غياب متغيرات البيئة. لتفعيل المصادقة وتجهيز قاعدة البيانات:

1. أنشئ مشروعاً جديداً على [Supabase](https://supabase.com).
2. افتح **SQL Editor** في لوحة تحكم Supabase، وانسخ محتوى الملف `supabase/schema.sql` ثم نفّذه.
3. انسخ **Project URL** و**anon public key** من `Project Settings -> API` (لا تستخدم أبداً `service_role` في الواجهة الأمامية).
4. **محلياً**: انسخ `.env.example` إلى `.env` وأضف القيم:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
5. **على Vercel**: أضف `VITE_SUPABASE_URL` و`VITE_SUPABASE_ANON_KEY` في `Project Settings -> Environment Variables`، ثم أعد البناء (`npm run build` يخرج إلى `dist/`).
