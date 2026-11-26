# قالب المهام اليومية (Daily Tasks & Prayer Timeline)

تطبيق ويب أحادي الصفحة باللغة العربية (RTL) لإدارة المهام اليومية، ومواقيت الصلاة (Aladhan API)، والمهام المتغيرة، والنوم المرن، والمنبّهات داخل المتصفح — بدون أي مكتبات خارجية أو أدوات بناء.

## التشغيل المحلي (مهم)

يعتمد التطبيق على وحدات ES Modules الأصلية (`<script type="module">`)، لذلك **يجب تشغيله عبر خادم HTTP محلي** وليس بفتح `index.html` عبر `file://`:

```bash
python -m http.server 8002
```

ثم افتح `http://localhost:8002` في المتصفح.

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
- `tests/` — اختبارات الوحدات والتكامل (`test_pure.js`, `test_e2e_dom.js`).
