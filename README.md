# בונים רחפנים — ספר לימוד חי

קורס אינטראקטיבי בעברית ללימוד עצמי של בניית רחפנים: מהפיזיקה של הטיסה, המנועים, הסוללות והאלקטרוניקה, דרך בנייה,
כיוונון ובקרה, ועד רחפן אוטונומי, תכנון רחפן מדרישות ובקר טיסה שכותבים בעצמכם.

הקורס בנוי סביב סולם של בניות: מתקן מדידת דחף, רחפן זעיר, מתקן בקרה על ציר אחד, רחפן ספורט, רחפן GPS אוטונומי,
רחפן בתכנון עצמי, רחפן עם מחשב מלווה וראייה, ובקר טיסה מקוד שלכם. כל פרק תיאורטי מוביל לבנייה, וכל בנייה נגמרת
בניסוי שבודק את התיאוריה: מחשבים קודם, מודדים אחר כך, ומסבירים את הפער.

פרקים 1–10 הם הליבה (עד רחפן GPS שטס משימה לבד); פרקים 11–16 הם המסלול המתקדם.

הפלטפורמה לקוחה מהקורס quantum1lab (Astro 7, Preact, MDX ו-KaTeX, בעיצוב של "ספר חי"), בלי התוכן שלו.

**מצב:** הפלטפורמה מוכנה; מפת הקורס, מנוע הפיזיקה ופרק 1 בכתיבה.

```powershell
npm install
npm run dev            # http://localhost:4321
npx vitest run         # unit and physics tests (from PowerShell, cwd with an uppercase drive letter)
npm run lint:content   # schemas, TeX, objectives, question-bank completeness
npm run check          # astro check
npm run build          # static site -> dist/
npm run e2e            # Playwright against the preview server on :4441
```
