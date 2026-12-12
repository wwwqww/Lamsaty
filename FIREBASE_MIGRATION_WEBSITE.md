# نقل موقع Lamsaty إلى Firebase

## الحالة والنطاق

نُقلت شيفرة الموقع إلى Firebase Web SDK وFirebase Admin SDK. يبقى Next.js على Vercel، ويُستخدم مشروع Firebase نفسه الخاص بتطبيق Flutter. أُزيلت اعتمادات Supabase من موقع Next.js، لكن ملفات `supabase/migrations/` محفوظة كمرجع فقط.

اعتمد التنفيذ مخطط Firestore المقترح أدناه، ويفترض بدء حسابات جديدة على Firebase Auth. حسابات Supabase وكلمات مرورها وبياناتها **لم تُنقل**؛ لن يتمكن أصحابها من تسجيل الدخول إلى الموقع حتى تُنفّذ لهم عملية ترحيل مستقلة.

يجب أن يقرأ/يكتب التطبيق والموقع العقد نفسه، ولا سيما `profiles/{uid}`, `usernames/{username}` للروابط المخصصة والقديمة، `profiles/{uid}/links/{kind}`, `profiles/{uid}/gallery/{itemId}`, ومحفظة `users/{uid}`.

## ما تم تنفيذه

- تسجيل البريد وكلمة المرور، تأكيد البريد، تسجيل الدخول، تسجيل الخروج، واستعادة كلمة المرور عبر Firebase Auth. لا توجد واجهة Google OAuth أو مصادقة هاتف.
- جلسة خادمية في cookie من نوع `httpOnly`، تُنشأ بعد التحقق من Firebase ID token وبريد موثّق. الصفحات والإجراءات الخادمية تتحقق من الجلسة؛ لم يعد هناك middleware يثق بوجود cookie فقط.
- إنشاء الملف فور قبول التسجيل، قبل إرسال رسالة التحقق، دون طلب اسم مستخدم؛ يكون `public_id` هو Firebase Auth UID، وهو رابط الخطة المجانية الثابت. الاسم المخصص متاح للخطة المميزة فقط، وتبقى الأسماء القديمة كروابط بديلة تعيد التوجيه.
- قراءة وكتابة صفحات الملف الشخصي العامة، لوحة التحكم، صور Cloud Storage، الإحصاءات، المحفظة، الطلبات ولوحة الإدارة عبر Firebase.
- دور الإدارة هو custom claim باسم `admin: true`؛ يُمنح من أداة خادمية محلية، وليس من بيانات يحررها المستخدم.
- قواعد Firestore وStorage وإعداد Firebase CLI في `firebase.json`.

## عقد المستندات

- `profiles/{uid}`: `user_id`, `public_id` (يساوي UID وثابت), `username` (يساوي `public_id` للمجاني، أو رابطًا مخصصًا للمميز), `full_name`, `job_title`, `company`, `bio`, `photo_url`, `logo_url`, `theme_template`, `theme_color`, `language`, `services`, `plan`, `is_published`, `work_category`, `work_nature`, `created_at`, `updated_at`.
- `usernames/{normalizedUsername}`: `uid` وحقل توقيت؛ يُستخدم لحجز روابط Premium والاحتفاظ بأسماء قديمة لإعادة توجيهها. لا يُنشأ لكل حساب مجاني جديد.
- `profiles/{uid}/links/{kind}`: `kind`, `value`, `sort_order`, `user_id`.
- `profiles/{uid}/gallery/{itemId}`: `image_url`, `alt_text`, `sort_order`, `user_id`.
- `profiles/{uid}/events/{eventId}`: `event_type`, `device_type`, `target`, `occurred_at`. الكتابة عبر الخادم فقط.
- `users/{uid}/contactLists/{listId}` و`users/{uid}/contacts/{profileUid}` للمحفظة.
- `orders/{orderId}`: `customer_id`, `quantity`, `card_type`, `status`, `created_at`, `updated_at`.

Firebase Auth UID هو المعرّف المشترك بين التطبيق والموقع والرابط العام الثابت للحساب المجاني. يستخدم الموقع صفحة عامة تعتمد Firebase Admin؛ نقص أي من متغيرات `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` في بيئة Vercel يؤدي إلى خطأ خادمي عند فتح الروابط. تستخدم روابط التخزين المسارات `{uid}/profile/{file}` و`{uid}/gallery/{file}`.

## الإعداد والنشر

1. متغيرات Vercel الخادمية الإلزامية هي `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, و`FIREBASE_ADMIN_PRIVATE_KEY`. استخدم معرّف المشروع `lamsaty-adb36`، وبريد حساب خدمة Firebase Admin، والمفتاح الخاص الكامل من JSON الخاص بحساب الخدمة. يمكن لصق المفتاح بأسطره أو تخزين فواصل الأسطر كـ`\n`؛ يحولها الخادم إلى أسطر PEM. لا تضف علامات اقتباس إضافية ولا تضع المفتاح في متغير `NEXT_PUBLIC_*` ولا ترسله إلى المحادثة. `NEXT_PUBLIC_SITE_URL=https://lamsaty.vercel.app` موصى به للرابط القانوني. إعدادات `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, و`NEXT_PUBLIC_FIREBASE_APP_ID` اختيارية عند استخدام إعدادات المشروع الافتراضية، وإلزامية فقط إذا كان الموقع يتصل بمشروع مختلف؛ يجب أن يطابق مشروع الويب `FIREBASE_ADMIN_PROJECT_ID`.
2. في Firebase Console فعّل Email/Password، ثم أضف `lamsaty.vercel.app` وأي نطاق مخصص مستخدم (مثل `lamsaty.ma`) إلى Authentication > Settings > Authorized domains؛ أضف اسم النطاق فقط دون `https://`. اضبط قوالب التحقق وإعادة تعيين كلمة المرور لاستخدام معالج الإجراء المخصص `https://<domain>/auth/callback`. أنشئ Firestore وStorage في المشروع نفسه الذي يستخدمه تطبيق Flutter.
3. انشر القواعد والفهارس من جذر المشروع باستخدام Firebase CLI: `npx firebase-tools deploy --project lamsaty-adb36 --only firestore,storage`.
4. اضبط `NEXT_PUBLIC_SITE_URL=https://lamsaty.vercel.app` إلى النطاق القانوني الذي أُضيف إلى Authorized domains، وأضف متغيرات Admin السرية إلى بيئة Vercel (Preview وProduction بحسب الحاجة). صفحة التسجيل لا تحتاج بقية متغيرات الويب العامة إذا كانت تستخدم الإعداد الافتراضي للمشروع نفسه.
5. امنح حساب الإدارة claim بعد إنشاء حسابه والتحقق من بريده، باستخدام UID من Firebase Auth: `npm run set-admin -- <firebase-auth-uid>`. سجّل الخروج والدخول كي تُحدّث مطالبة ID token.
6. شغّل `npm run typecheck`, `npm run lint`, `npm run build`، ثم اختبر التسجيل والتحقق والدخول والملف العام والرفع والمحفظة وصلاحيات الإدارة على بيئة معاينة.

### إعداد Vercel وAndroid App Links

- يجب أن يكون Vercel مربوطًا بجذر مستودع الموقع الذي يحتوي `app/`, `lib/`, و`package.json`، مع Framework Preset من نوع Next.js وBuild Command `npm run build`. اترك Output Directory على إعداد Next.js الافتراضي؛ لا تستخدم `out` أو `next export` لأن ذلك يمنع نشر Route Handlers الديناميكية. لا تستخدم `types/` أو `types/types/` كجذر؛ فهما نسختان قديمتان ولا تمثلان تطبيق Firebase الحالي. بعد إعادة النشر، يجب أن يرجع `POST /api/auth/signup-profile` بجسم `{}` استجابة JSON بحالة 400، لا صفحة HTML عامة بحالة 500.
- ملف `public/.well-known/assetlinks.json` يربط `lamsaty.vercel.app` مؤقتًا بالتطبيق `com.example.lamsaty` باستخدام بصمة شهادة debug المحلية. هذا للاختبار فقط؛ أضف بصمة شهادة الإصدار أو Play App Signing قبل النشر، ولا تعتمد شهادة debug للإنتاج.
- يتطلب Android App Links أن يطابق `applicationId` في التطبيق واسم الحزمة في `assetlinks.json`، وأن تكون البصمة للشهادة التي وُقّع بها التطبيق المثبّت. إذا تغيّر اسم الحزمة أو النطاق، حدّث إعدادات التطبيق وFirebase وملف الارتباط معًا.

لإنشاء بيانات العرض محليًا: ضع `DEMO_PASSWORD` بطول 12 محرفًا على الأقل في `.env.local` ثم شغّل `npm run seed`. ينشئ الأمر حسابين تجريبيين على Firebase؛ لا تشغّله على بيانات إنتاجية دون مراجعة.

## ملاحظات أمنية وتشغيلية

- Firebase Admin SDK يتجاوز قواعد Firestore؛ لذلك تتحقق كل Server Action وRoute Handler من الجلسة، وتتحقق عمليات الإدارة من custom claim.
- لا يُستخدم فحص cookie في middleware كبديل عن التحقق الخادمي. cookie الجلسة `httpOnly`, `SameSite=Lax` وتنتهي بعد خمسة أيام.
- قواعد Firestore لا ترشّح نتائج الاستعلامات؛ يجب أن تظل استعلامات Flutter متوافقة مع القواعد المنشورة.
- صلاحيات تحديث الخطة محصورة بالخادم/الإدارة، وأحداث التحليلات لا تقبل UID من العميل.
- حفظ `supabase/migrations/` مؤقتًا مقصود للمرجعية. لا تُحذف قواعد البيانات أو البيانات القديمة تلقائيًا؛ لا توجد عملية مزامنة أو رجوع بين Supabase وFirebase.
