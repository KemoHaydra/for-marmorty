# for-marmorty Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** موقع موبايل لمراجعة 6 مواد تمريض بخمس أنواع أسئلة قبل امتحانات تبدأ 9 يناير 2027.

**Architecture:** موقع ثابت من غير build. المحتوى ملفات JSON لكل مادة، والمنطق JavaScript (ES modules)، والتقدم في localStorage.

**Tech Stack:** HTML، CSS، JavaScript، `node --test`، Vercel.

**Spec:** `design.md`

## Global Constraints
- الاسم: `for-marmorty`. واجهة عربي RTL، الأسئلة بالإنجليزي مع زرار ترجمة عربي.
- موبايل أندرويد أولًا: عرض 360px من غير تمرير أفقي، أزرار 44px على الأقل.
- ألوان هادية: أزرق، أخضر، برتقالي دافي. من غير لوجو الكلية.
- من غير حسابات ولا مكتبات خارجية.
- كل سؤال له مصدر (ملف + صفحة). المحاضرة هي المعتمدة، والمخالف `review: true`.
- `noindex`. ملفات PDF والبنوك لا تُرفع (`.vercelignore`).
- git مستقل داخل الفولدر (مستودع الـ home لا يُلمس).

## Review Focus
1. localStorage فاضي أو بايظ: الموقع يفتح بتقدم صفر.
2. ID سؤال محفوظ واتشال من البيانات: يتتجاهل في "غلطاتي" و"المهم".
3. إجابة "أكمل" بحروف كبيرة أو مسافات زيادة: تتحسب صح.
4. refresh أو قفل الموبايل وسط امتحان: الامتحان يكمل بنفس الوقت المتبقي.
5. فلتر فاضي (مفيش غلطات): رسالة واضحة بدل شاشة فاضية.

## Data shape
`data/<subject>.json`: `{id, nameAr, chapters:[{id,title,summaryAr:[string]}], questions:[Q]}`

`Q = {id, chapter, type, q, qAr, source:{file,page}, origin:"lecture"|"bank", review?:true, explainAr?}` مع:
- `mcq`: `options:[string]`, `answer:int`
- `tf`: `answer:bool`
- `complete`: `answers:[string]`
- `match`: `pairs:[[left,right]]`
- `essay`: `points:[string]`

subjects: `maternity, pediatric, biostat, research, health-ed, english`

## Tasks

### Task 1: المنطق
**Files:** `js/logic.js`, `tests/logic.test.js`, `package.json`, `.vercelignore`, `.gitignore`
**Produces:** `grade(q, response) -> number 0..1` · `loadProgress(storage) -> {wrong:Set, flagged:Set, seen:Set, exam:object|null}` · `saveProgress(storage, p)` · `pickExam(questions, n, rand) -> Q[]` · `remainingMs(exam, now) -> number`
- [ ] اختبارات: `grade(complete,"  Placenta ") === 1` · `grade(match, نصها صح) === 0.5` · `grade(essay,[0,1] من 4) === 0.5` · `loadProgress` بقيمة `"{bad"` يرجّع فاضي · `pickExam` بدون تكرار وطوله `min(n,len)` · `remainingMs` لا ينزل عن 0
- [ ] `node --test` يفشل، تنفيذ، ينجح، commit

### Task 2: فاحص البيانات
**Files:** `tools/validate.js`, `tests/data.test.js`
**Produces:** `validate(subjectJson) -> string[]`
- [ ] اختبار: id مكرر، `answer` برا المدى، `source.page` ناقص، `chapter` غير معروف: كل واحد يطلع خطأ
- [ ] تنفيذ، والاختبار يمر على كل `data/*.json`، commit

### Task 3: الواجهة
**Files:** `index.html`, `css/app.css`, `js/app.js`, `js/views.js`
**Consumes:** Task 1 و Data shape
- [ ] الرئيسية (6 مواد ونسبة الإنجاز وعدّاد الأيام)، المادة (ملخص، تدريب، غلطاتي، المهم، امتحان)
- [ ] الأنواع الخمسة، زرار الترجمة، المصدر، "راجعيها"
- [ ] تحقق في المتصفح بعرض 360px لكل بند في Review Focus، commit

اسم مادة `maternity` في الواجهة: **نساء**. ملفات كل مادة وبنكها في `6 courses/<المادة>/`.

### Task 4: محتوى نساء + أول رفع
**Files:** `data/maternity.json`
- [ ] أسئلة وملخص لكل module من الخمسة أنواع، من نص الملف
- [ ] دمج أسئلة البنوك (`origin:"bank"`) ومراجعتها على المحاضرة
- [ ] `node --test`، مراجعة الإجابات على الصفحات، commit
- [ ] رفع على Vercel

### Tasks 5–9: مادة لكل task
`pediatric`, `english`, `health-ed`, `research`, `biostat` بنفس خطوات Task 4. الترتيب يتغير حسب جدول الامتحانات.
