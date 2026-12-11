/**
 * Regulation as STRUCTURE (lesson 1.5): the questions a regulator asks about a drone flight, and, per jurisdiction, only
 * the answers the course has VERIFIED, each with its facts-file item id, its source, and the date it was read.
 *
 * Facts policy (CLAUDE.md "Drone conventions" Law, facts file `.claude/sources/facts-2026-12-11.md`):
 *  - an answer exists only for a VERIFIED item. UNVERIFIED items are listed by id in `UNVERIFIED` as "not verified",
 *    never as a fact; where a question has no current verified answer, the figure says to check the regulator's site.
 *  - Israel (F16, F2): the texts of both 2024 regulations were read on Nevo, each marked as the version current on
 *    11-11-2024 (later amendments, if any, are not reflected; every answer says so through its source line). The
 *    operating rules shown are those of the טיסן regulations (F16.9): which regulation covers a recreational home-built
 *    quad is UNVERIFIED (F16.5), so the CATEGORY question has no current answer and the card sends the learner to the
 *    CAAI. The 2024 fees (F2.2 to F2.5) and the commercial insurance rule (F2.6) come from Reshumot. The Knesset-draft
 *    items (F2.7 to F2.9) and the 2018/2022 historical items (F2.10, F2.11, F2.13) are superseded by the regulation
 *    texts and are no longer shown.
 *  - EU (F3, F17): EASA open-category structure from EASA pages; the 80 J registration wording from Regulation (EU)
 *    2019/947 Art. 14(5) as adopted (F17.1), which describes what the aircraft CAN transfer, not a given flight.
 *  - Facts used: F2.1, F2.2, F2.3, F2.4, F2.6, F16.1, F16.2, F16.3, F16.4, F16.6, F16.7, F16.9, F3.1, F3.2, F3.3, F3.4,
 *    F3.5, F3.6, F3.7, F3.8, F3.9, F17.1, F17.3 (the F3.7 table line is qualified: it describes limited sub-250 g drones,
 *    e.g. a privately built A1 craft under 250 g and 19 m/s, ½·0.249·19² ≈ 45 J; by the regulation text, F17.1, a
 *    lighter craft that can transfer more than 80 J still registers). Unverified, listed as unknowns: F16.5 (Israel, category), F16.11.
 */

export type Jurisdiction = 'il' | 'eu';
export const JURISDICTIONS: Jurisdiction[] = ['il', 'eu'];

/** the date every fact below was read at its source (facts file header) */
export const VERIFIED_DATE = '2026-12-11';

/** the learner's planned flight: the five answers of the walk */
export type MassClass = 'under250' | 'mid' | 'over25';
export type Place = 'open' | 'people' | 'builtup' | 'airport';
export type HeightBin = 'upto50' | 'to100' | 'to120' | 'over120';
export type Purpose = 'recreational' | 'commercial';
export type Sight = 'vlos' | 'beyond';

export type QuestionId =
  | 'category'
  | 'mass'
  | 'people'
  | 'airports'
  | 'builtup'
  | 'height'
  | 'sight'
  | 'daynight'
  | 'purpose'
  | 'registration'
  | 'competency'
  | 'insurance';

export interface Question {
  id: QuestionId;
  /** the question as the learner reads it */
  he: string;
  /** why a regulator asks it (physics or risk, not a rule) */
  why: string;
}

export const QUESTIONS: Question[] = [
  { id: 'category', he: 'לאיזו קטגוריית הפעלה, או לאיזו תקנה, הטיסה שייכת?', why: 'רגולטורים מחלקים את ההפעלות לפי סוג ורמת סיכון, ולכל קטגוריה כללים אחרים.' },
  { id: 'mass', he: 'כמה הרחפן שוקל?', why: 'מסה גדולה יותר פירושה יותר אנרגיה קינטית בפגיעה, ולכן הרבה כללים מתחילים בסף מסה.' },
  { id: 'people', he: 'האם הטיסה קרובה לאנשים או מעליהם?', why: 'פגיעה באדם היא הסיכון העיקרי, ולכן יש כללי מרחק מאנשים.' },
  { id: 'airports', he: 'האם הטיסה קרובה לשדה תעופה או למסלול של כלי טיס מאוישים?', why: 'כלי טיס מאוישים ורחפן באותו מרחב אוויר מסוכנים זה לזה.' },
  { id: 'builtup', he: 'האם הטיסה מעל שטח בנוי או באזור מאוכלס?', why: 'ככל שיש יותר אנשים ורכוש מתחת, יש יותר מה לפגוע בו אם הרחפן נופל.' },
  { id: 'height', he: 'באיזה גובה מעל הקרקע?', why: 'גובה מרחיק מאנשים על הקרקע, אך מקרב לכלי טיס מאוישים.' },
  { id: 'sight', he: 'האם הרחפן נשאר בקו ראייה של המטיס?', why: 'מי שלא רואה את הרחפן לא יכול להבחין בכלי טיס אחר או במכשול.' },
  { id: 'daynight', he: 'האם הטיסה ביום או בלילה?', why: 'בלילה קשה יותר לראות את הרחפן ואת מה שסביבו.' },
  { id: 'purpose', he: 'האם הטיסה לשעשוע או לעבודה (מסחרית)?', why: 'הפעלה מסחרית נעשית שוב ושוב ובסביבת אנשים אחרים, ולכן רגולטורים מחמירים בה.' },
  { id: 'registration', he: 'האם צריך לרשום את הרחפן או את המפעיל?', why: 'רישום מקשר כלי טיס שנמצא באוויר לאדם אחראי.' },
  { id: 'competency', he: 'האם המטיס צריך הכשרה, מבחן או רישיון?', why: 'מטיס שעבר מבחן יודע את הכללים ואת הסיכונים לפני שהוא ממריא.' },
  { id: 'insurance', he: 'האם נדרש ביטוח?', why: 'ביטוח מבטיח שמי שניזוק יפוצה.' },
];

export type AnswerStatus = 'current' | 'draft' | 'historical';

export interface Answer {
  /** facts-file item ids (all VERIFIED) */
  facts: string[];
  /** what the source says, no more */
  text: string;
  /** the source's name, as the card shows it */
  source: string;
  url: string;
  /** current (a text read as in force), draft (read in committee), historical (superseded) */
  status: AnswerStatus;
  /** the date the course read the source */
  verified: string;
  /** shown only for these mass classes (all when absent) */
  masses?: MassClass[];
  /** an extra Hebrew line when the learner's plan falls outside what the source describes */
  warn?: { height?: HeightBin[]; sight?: Sight[]; text: string };
}

const RESHUMOT = {
  source: 'רשומות, קובץ התקנות 11410 (11 באוגוסט 2024): אגרות',
  url: 'https://www.gov.il/BlobFolder/generalpage/1-proposals-licenses-uav/he/%D7%AA%D7%A7%D7%A0%D7%95%D7%AA%20%D7%94%D7%98%D7%99%D7%A1%20%28%D7%90%D7%92%D7%A8%D7%95%D7%AA%20%D7%A8%D7%99%D7%A9%D7%95%D7%9D%2C%20%D7%A8%D7%99%D7%A9%D7%95%D7%99%20%D7%95%D7%AA%D7%99%D7%A2%D7%95%D7%93%29%20%28%D7%AA%D7%99%D7%A7%D7%95%D7%9F%29%2C.pdf',
};
const TISAN = {
  source: 'תקנות הטיס (הפעלת טיסן), התשפ״ד-2024, בנבו, בנוסח המעודכן ל-11.11.2024 (בדקו תיקונים מאוחרים)',
  url: 'https://www.nevo.co.il/law_html/law00/229445.htm',
};
const UAS = {
  source: 'תקנות הטיס (הפעלת מערכת כטב״ם קטן), התשפ״ד-2024, בנבו, בנוסח המעודכן ל-11.11.2024 (בדקו תיקונים מאוחרים)',
  url: 'https://www.nevo.co.il/law_html/law00/229444.htm',
};
const LAW = { source: 'חוק הטיס, התשע״א-2011 (עותק בוויקיטקסט)', url: 'https://he.wikisource.org/wiki/חוק_הטיס' };
const EASA_OPEN = { source: 'EASA, Open Category: Low Risk', url: 'https://www.easa.europa.eu/en/node/119320' };
const EASA_FAQ = { source: 'EASA, FAQ: understanding the open category', url: 'https://www.easa.europa.eu/en/the-agency/faqs/understanding-open-category' };
const EASA_REG = { source: 'EASA, Drone Operator Registration, Authorisations and Pilot Competency', url: 'https://www.easa.europa.eu/en/node/143656' };
const EU_947 = { source: 'Regulation (EU) 2019/947, Art. 14 (בנוסח שאומץ, legislation.gov.uk)', url: 'https://www.legislation.gov.uk/eur/2019/947/article/14/adopted' };

const at = VERIFIED_DATE;

export const ANSWERS: Record<Jurisdiction, Partial<Record<QuestionId, Answer[]>>> = {
  il: {
    // category: deliberately no CURRENT answer. Which regulation covers a recreational home-built quad is UNVERIFIED
    // (F16.5); the definitions are under `mass`, and the card sends the learner to the CAAI.
    mass: [
      {
        facts: ['F16.1', 'F16.2', 'F16.3'],
        text: 'בתקנות הטיסן: טיסן הוא טיסן ממונע נהוג רדיו, לא מאויש, ״המשמש או המיועד לשמש למטרות פנאי או ספורט״, שמסת ההמראה שלו פחות מ-150 ק"ג. ״טיסן זעיר״: 250 גרם לכל היותר; ״טיסן גדול״: יותר מ-25 ק"ג. המסה היא מסת ההמראה, כולל כל מה שהטיסן נושא ומה שמחובר אליו (גם הסוללה).',
        ...TISAN,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F16.4'],
        text: 'בתקנות כטב"ם קטן: ״כטב"ם קטן״ הוא כטב"ם שמסת ההמראה שלו פחות מ-25 ק"ג; ״כטב"ם זעיר״: 250 גרם לכל היותר.',
        ...UAS,
        status: 'current',
        verified: at,
      },
    ],
    people: [
      {
        facts: ['F16.9'],
        text: 'בתקנות הטיסן: אסור להפעיל טיסן מעל אדם, אלא אם האדם משתתף ישיר בהפעלה, ואסור שהמרחק בין הטיסן לאדם יהיה קטן מגובה הטיסה או מ-50 מטרים, לפי הגדול מביניהם. לטיסן זעיר יש חריג בתנאים מסוימים (תקנה 32(ב)): קראו אותו במקור.',
        ...TISAN,
        status: 'current',
        verified: at,
      },
    ],
    builtup: [
      {
        facts: ['F16.9'],
        text: 'בתקנות הטיסן: אסור שהמרחק בין הטיסן לתשתית יהיה קטן מ-150 מטרים. בהגדרה שבתקנות, ״תשתית״ כוללת גם אזור מאוכלס.',
        ...TISAN,
        status: 'current',
        verified: at,
      },
    ],
    airports: [
      {
        facts: ['F16.9'],
        text: 'בתקנות הטיסן: אסור להפעיל טיסן בתחום שהמרחק ממנו לכל נקודה על מסלול של שדה תעופה או של מנחת קטן מ-2 קילומטרים.',
        ...TISAN,
        status: 'current',
        verified: at,
      },
    ],
    height: [
      {
        facts: ['F16.9'],
        text: 'בתקנות הטיסן: גובה הטיסה לא יעלה על 50 מטרים מעל פני השטח, אלא אם נקבע אחרת בפמ"ת (פרסום המידע התעופתי). עוד: המטיס פחות מ-500 מטרים מהטיסן, ראות של 3 ק"מ לפחות, ולפחות 150 מטרים מתחת לענן.',
        ...TISAN,
        status: 'current',
        verified: at,
        warn: { height: ['to100', 'to120', 'over120'], text: 'התכנון שלכם גבוה מ-50 מטרים: בתקנות הטיסן זה אסור, אלא אם נקבע אחרת בפמ"ת.' },
      },
    ],
    sight: [
      {
        facts: ['F16.9'],
        text: 'בתקנות הטיסן: במשך כל ההפעלה המטיס, או צופה שמסייע לו, מקיים קשר עין ישיר עם הטיסן. לפי ההגדרה, רואים את הטיסן בעיניים (מותרות עדשות מתקנות).',
        ...TISAN,
        status: 'current',
        verified: at,
        warn: { sight: ['beyond'], text: 'טיסה מחוץ לקו ראייה סותרת את הכלל הזה.' },
      },
    ],
    daynight: [
      {
        facts: ['F16.9'],
        text: 'בתקנות הטיסן: לא יפעיל אדם טיסן בלילה.',
        ...TISAN,
        status: 'current',
        verified: at,
      },
    ],
    purpose: [
      {
        facts: ['F16.1'],
        text: 'בחוק הטיס, טיסן הוא דגם ״המשמש או המיועד לשמש למטרות פנאי או ספורט״. ההגדרה מבחינה לפי המטרה, לא לפי צורת כלי הטיס.',
        ...LAW,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F2.3', 'F2.6'],
        text: 'בתקנות 2024 יש הפעלה מסחרית של כטב"ם קטן לפי ״הרשאה להפעלה מיוחדת״; אגרת הבקשה להרשאה היא 200 ש"ח.',
        ...RESHUMOT,
        status: 'current',
        verified: at,
      },
    ],
    registration: [
      {
        facts: ['F16.7'],
        text: 'בתקנות הטיסן: לא מפעילים טיסן, למעט טיסן זעיר (250 גרם לכל היותר), אלא אם הוא רשום ויש לו תעודת רישום תקפה. תעודה תקפה ארבע שנים, ולא רושמים טיסן על שם מי שטרם מלאו לו 12. ברחפן שבניתם בעצמכם הבקשה שואלת על המספר הסידורי של בקר הטיסה, או של אחד המנועים.',
        ...TISAN,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F16.7', 'F2.2'],
        text: 'בתקנות כטב"ם קטן: כטב"ם קטן חייב להיות רשום, בלי חריג לכטב"ם זעיר. אגרת הבקשה לרישום: 30 ש"ח לכל כטב"ם קטן.',
        ...UAS,
        status: 'current',
        verified: at,
      },
    ],
    competency: [
      {
        facts: ['F16.6', 'F2.4'],
        text: 'בתקנות הטיסן: לא מפעילים טיסן בלי רישיון מטיסן תקף (או רישיון מטיס של כטב"ם קטן), אלא בהשגחה של בעל רישיון. רישיון מטיסן ניתן מגיל 12, אחרי מבחן מקוון בידע תעופתי; האגרה 30 ש"ח. לא נמצא בתקנה פטור מרישיון לטיסן זעיר.',
        ...TISAN,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F16.7', 'F2.3'],
        text: 'בתקנות כטב"ם קטן: רישיון מטיס דורש גיל 16. אגרת הבקשה לרישיון 730 ש"ח, ולמבחן ראשוני בידע תעופתי 400 ש"ח.',
        ...UAS,
        status: 'current',
        verified: at,
      },
    ],
    insurance: [
      {
        facts: ['F2.6'],
        text: 'בהפעלה מסחרית של כטב"ם קטן לפי הרשאה להפעלה מיוחדת: המנהל לא ייתן הרשאה למפעיל אווירי שלא הציג אישור קיום ביטוח. כלל ביטוח לטיסה לשעשוע לא נמצא.',
        ...RESHUMOT,
        status: 'current',
        verified: at,
      },
    ],
  },
  eu: {
    category: [
      {
        facts: ['F3.1'],
        text: 'EASA מחלקת הפעלות של רחפנים לשלוש קטגוריות לפי סיכון: פתוחה (סיכון נמוך), ייחודית (סיכון בינוני) ומאושרת (סיכון גבוה).',
        ...EASA_OPEN,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F3.2'],
        text: 'בקטגוריה הפתוחה יש שלוש תת-קטגוריות: A1 (מעל אנשים, אך לא מעל התקהלויות), A2 (קרוב לאנשים), A3 (רחוק מאנשים).',
        ...EASA_OPEN,
        status: 'current',
        verified: at,
      },
    ],
    mass: [
      {
        facts: ['F3.5'],
        text: 'בקטגוריה הפתוחה יש תוויות מחלקה C0 עד C4. מחלקה C0 היא מתחת ל-250 גרם.',
        ...EASA_FAQ,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F3.4'],
        text: 'אחת הדרכים להיכלל בקטגוריה הפתוחה: רחפן שנבנה באופן פרטי ושוקל פחות מ-25 ק"ג; מחלקה C4 היא ״מתחת ל-25 ק"ג״.',
        ...EASA_FAQ,
        status: 'current',
        verified: at,
      },
    ],
    people: [
      {
        facts: ['F3.8'],
        text: 'בקטגוריה הפתוחה לא טסים ישירות מעל אנשים, אלא אם לרחפן יש תווית מחלקה או שהוא קל מ-250 גרם.',
        ...EASA_FAQ,
        status: 'current',
        verified: at,
      },
    ],
    height: [
      {
        facts: ['F3.3'],
        text: 'בקטגוריה הפתוחה: גובה טיסה של עד 120 מטרים.',
        ...EASA_FAQ,
        status: 'current',
        verified: at,
        warn: { height: ['over120'], text: 'התכנון שלכם גבוה מהגובה שהמקור הזה מציין.' },
      },
    ],
    sight: [
      {
        facts: ['F3.9'],
        text: 'בקטגוריה הפתוחה: הרחפן נשאר בקו ראייה ישיר (VLOS), או שהמטיס נעזר במשקיף; בלי חומרים מסוכנים ובלי הפלת חומר.',
        ...EASA_FAQ,
        status: 'current',
        verified: at,
        warn: { sight: ['beyond'], text: 'טיסה מחוץ לקו ראייה היא מעבר למה שהמקור הזה מתאר.' },
      },
    ],
    registration: [
      {
        facts: ['F3.6'],
        text: 'לרוב על המפעיל להירשם כשהרחפן שוקל 250 גרם ומעלה, או שיש בו מצלמה או חיישן שיכולים ללכוד נתונים אישיים, או שהוא יכול להעביר יותר מ-80 ג׳אול של אנרגיה קינטית בפגיעה. הרישום הוא של המפעיל.',
        ...EASA_REG,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F17.1'],
        text: 'בנוסח התקנה: מפעיל נרשם כשהוא מפעיל בקטגוריה הפתוחה כלי טיס במסת המראה מרבית של 250 גרם ומעלה, או כזה ש״במקרה של פגיעה יכול להעביר לאדם אנרגיה קינטית של יותר מ-80 ג׳אול״, או כזה שיש בו חיישן שיכול לקלוט מידע אישי (אלא אם הוא צעצוע לפי ההנחיה לצעצועים). זו יכולת של כלי הטיס, לא האנרגיה בטיסה מסוימת.',
        ...EU_947,
        status: 'current',
        verified: at,
      },
      {
        facts: ['F3.7', 'F17.3'],
        text: 'בטבלה של EASA לרחפנים מתחת ל-250 גרם: אין רישום, אלא אם יש מצלמה או חיישן והרחפן אינו צעצוע. הטבלה מתארת רחפנים מוגבלים מהסוג הזה (למשל רחפן בבנייה פרטית מתחת ל-250 גרם ומתחת ל-19 מטרים בשנייה, שב-249 גרם נושא לכל היותר כ-45 ג׳אול). לפי נוסח התקנה, גם רחפן קל יותר שיכול להעביר יותר מ-80 ג׳אול חייב ברישום.',
        ...EASA_OPEN,
        status: 'current',
        verified: at,
        masses: ['under250'],
      },
    ],
  },
};

/** Unverified items per jurisdiction and question: listed as unknowns, never as facts. */
export const UNVERIFIED: Record<Jurisdiction, Partial<Record<QuestionId, string[]>>> = {
  il: {
    category: ['F16.5', 'F16.11'],
  },
  eu: {},
};

export const REGULATOR: Record<Jurisdiction, { name: string; unknown: string }> = {
  il: { name: 'ישראל', unknown: 'לא אומת: בדקו באתר רשות התעופה האזרחית' },
  eu: { name: 'האיחוד האירופי (EASA)', unknown: 'לא נאסף בקורס: בדקו באתר EASA ובאתר הרשות הלאומית' },
};

/** shown above every list of answers */
export const WARNING = 'כללים משתנים. לפני כל טיסה בדקו את הכללים העדכניים באתר הרגולטור. מה שכתוב כאן הוא מה שהקורס קרא במקור בתאריך שנכתב ליד כל פריט (ובתקנות הישראליות: בנוסח המעודכן ל-11.11.2024), לא ייעוץ משפטי.';

/** the answers of a jurisdiction that are not historical or draft: what the course can call "read as in force" */
export const currentAnswers = (j: Jurisdiction, q: QuestionId): Answer[] => (ANSWERS[j][q] ?? []).filter((a) => a.status === 'current');
