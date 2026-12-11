/**
 * The four kinds of drone of lesson 1.1 as data: what holds each up, whether it can hover, how it steers, qualitative
 * strengths, and the comparison-table cells; plus the mission cards of the DroneTypes figure.
 *
 * Facts policy (CLAUDE.md "Drone conventions", facts file `.claude/sources/facts-2026-12-11.md`):
 *  - `facts` lists the VERIFIED items a class's text rests on (item id plus what the quote supports). Nothing here
 *    quotes a number.
 *  - "A wing needs airspeed for lift" and "a rotor makes thrust from its own spin" are explained from first
 *    principles (F10.7 and F10.8, which would state them outright, are UNVERIFIED, so they are never cited).
 *  - Endurance, range and efficiency comparisons are UNVERIFIED as general claims (F10.9: the one paper opened finds
 *    the answer depends on the trajectory). They appear only as "בדרך כלל" with the physical reason, never as a
 *    number and never as "always".
 *  - Facts used: F10.1, F10.2, F10.3, F10.4, F10.5, F10.6, F6.6.
 */

export type DroneClassId = 'multirotor' | 'fixed-wing' | 'helicopter' | 'vtol';
export const DRONE_CLASS_IDS: DroneClassId[] = ['multirotor', 'fixed-wing', 'helicopter', 'vtol'];

/** a qualitative level; the table shows a symbol AND a word, never colour alone */
export type Level = 'high' | 'mid' | 'low';
export const LEVEL_HE: Record<Level, { symbol: string; word: string }> = {
  high: { symbol: '▲', word: 'גבוהה' },
  mid: { symbol: '◆', word: 'בינונית' },
  low: { symbol: '▼', word: 'נמוכה' },
};

export interface FactRef {
  /** facts-file item id, status VERIFIED */
  id: string;
  /** what the item supports in this entry */
  supports: string;
}

export interface DroneClass {
  id: DroneClassId;
  /** Hebrew name as the glossary fixes it */
  name: string;
  /** which parts make the lift */
  lift: 'rotors' | 'wing' | 'both';
  /** short Hebrew label for the part that lifts */
  liftHe: string;
  /** what holds it up (first principles) */
  holdsUp: string;
  /** does its lifting force vanish without airspeed? (true only if nothing lifts it at rest) */
  needsAirspeed: boolean;
  canHover: boolean;
  hoverWhy: string;
  steering: string;
  strengths: string[];
  weaknesses: string[];
  table: {
    cruise: Level;
    cruiseWhy: string;
    simplicity: Level;
    simplicityWhy: string;
    use: string;
  };
  facts: FactRef[];
}

export const DRONE_CLASSES: Record<DroneClassId, DroneClass> = {
  multirotor: {
    id: 'multirotor',
    name: 'רב-רוטור',
    lift: 'rotors',
    liftHe: 'רוטורים',
    holdsUp: 'כמה רוטורים אופקיים. כל רוטור דוחף אוויר כלפי מטה בסיבוב של עצמו, והדחף הכולל מחזיק את המשקל. הדחף לא תלוי בתנועה קדימה.',
    needsAirspeed: false,
    canHover: true,
    hoverWhy: 'כשסך הדחף שווה למשקל, הרחפן נשאר במקום: הרוטורים מייצרים דחף גם כשהרחפן עומד.',
    steering: 'משנים את מהירות הסיבוב של כל רוטור בנפרד: רוטור מהיר יותר דוחף חזק יותר, וכך הרחפן נוטה ומסתובב. אין חלקים שזזים מלבד הרוטורים עצמם.',
    strengths: ['ממריא ונוחת אנכית, ומרחף במקום', 'בדרך כלל פשוט מכנית: הרוטורים הם כמעט החלקים הנעים היחידים', 'עוצר ומסתובב בקלות, ולכן מתאים לחללים צרים'],
    weaknesses: ['בשיוט ארוך הוא בדרך כלל צורך יותר הספק מכנף, כי הרוטורים דוחפים אוויר כלפי מטה בלי הפסקה'],
    table: {
      cruise: 'low',
      cruiseWhy: 'הרוטורים ממשיכים לשאת את כל המשקל גם בשיוט, וכל רוטור קטן דוחף מעט אוויר מהר. בדרך כלל, ולא תמיד: תלוי במסלול.',
      simplicity: 'high',
      simplicityWhy: 'רוטורים עם להבים קבועים, והיגוי בשינוי מהירות בלבד.',
      use: 'צילום, בדיקה מקרוב, טיסה בתוך מבנים',
    },
    facts: [
      { id: 'F10.1', supports: 'רב-רוטור הוא כלי טיס עם יותר משני רוטורים מרימים המופרדים אופקית' },
      { id: 'F10.2', supports: 'מנווטים בשינוי המהירות היחסית של כל רוטור, ובכך משנים דחף ומומנט' },
    ],
  },
  'fixed-wing': {
    id: 'fixed-wing',
    name: 'כנף קבועה',
    lift: 'wing',
    liftHe: 'כנף',
    holdsUp: 'עילוי של הכנף: כשכלי הטיס נע קדימה, אוויר זורם על הכנף המעוצבת ויוצר כוח כלפי מעלה. בלי זרימה אין עילוי, ולכן הכנף צריכה מהירות אוויר.',
    needsAirspeed: true,
    canHover: false,
    hoverWhy: 'העילוי בא מזרימת האוויר על הכנף. כשהמהירות יורדת לאפס אין זרימה, העילוי נעלם והמשקל גובר.',
    steering: 'משטחים קטנים שזזים בכנף ובזנב משנים את זרימת האוויר סביבם, וכך המטוס נוטה לצדדים, מרים או מוריד את האף ופונה.',
    strengths: ['בדרך כלל מגיע רחוק וטס זמן רב לאותה אנרגיה, כי בתנועה קדימה הכנף פוגשת בכל שנייה הרבה אוויר חדש ונותנת לו מהירות קטנה כלפי מטה: הרבה אוויר לאט עולה פחות אנרגיה', 'מתאים למסלולים ארוכים ושטחים גדולים'],
    weaknesses: ['לא יכול לרחף: חייב להישאר בתנועה', 'צריך מקום או שיטה להמראה ולנחיתה'],
    table: {
      cruise: 'high',
      cruiseWhy: 'הכנף נושאת את המשקל מתנועה קדימה, והמנוע רק מתגבר על הגרר. בדרך כלל, ולא תמיד: תלוי במסלול.',
      simplicity: 'mid',
      simplicityWhy: 'הכנף פשוטה, אבל יש משטחי בקרה ומנגנונים להנעתם. (פשטות מכנית, לא קלות טיסה.)',
      use: 'מיפוי שטחים גדולים, בדיקת מסלולים ארוכים',
    },
    facts: [
      { id: 'F10.3', supports: 'כנף קבועה טסה בעילוי אווירודינמי; כשהיא נעה קדימה האוויר זורם על כנפיים שמעוצבות ליצור עילוי' },
      { id: 'F6.6', supports: 'משטח הגה אחד לכל ציר: כיוון = סבסוב, גובה = עלרוד, ומשטחי הכנף = גלגול' },
    ],
  },
  helicopter: {
    id: 'helicopter',
    name: 'מסוק',
    lift: 'rotors',
    liftHe: 'רוטור ראשי',
    holdsUp: 'רוטור ראשי גדול אחד, שמספק גם עילוי וגם דחף. הדחף בא מסיבוב הלהבים, בלי תלות בתנועה קדימה.',
    needsAirspeed: false,
    canHover: true,
    hoverWhy: 'הרוטור הראשי יוצר דחף מהסיבוב של עצמו, ולכן המסוק יכול להמריא ולנחות אנכית ולרחף.',
    steering: 'משנים את הזווית שבה הלהבים של הרוטור הראשי פוגשים את האוויר, ורוטור קטן בזנב מונע מגוף המסוק להסתובב לצד ההפוך לסיבוב הרוטור.',
    strengths: ['מרחף, ממריא ונוחת אנכית', 'הרוטור הגדול מכסה בדרך כלל שטח גדול יותר מהרוטורים של רב-רוטור באותו משקל, ומזיז הרבה אוויר לאט, ולכן חסכוני יותר בריחוף (שיעור 2.2)'],
    weaknesses: ['מכניקה מורכבת: מנגנון לשינוי זווית הלהבים ורוטור זנב', 'יקר יותר לבנייה ולתחזוקה'],
    table: {
      cruise: 'mid',
      cruiseWhy: 'הרוטור צריך להמשיך לשאת את המשקל בשיוט, אבל הוא מכסה בדרך כלל שטח גדול יותר. בדרך כלל.',
      simplicity: 'low',
      simplicityWhy: 'זווית הלהבים משתנה, יש רוטור זנב, ויש הרבה חלקים נעים.',
      use: 'עבודה שדורשת ריחוף עם רוטור גדול ויעיל',
    },
    facts: [
      { id: 'F10.4', supports: 'מסוק: עילוי ודחף מרוטורים מסתובבים אופקית; ממריא ונוחת אנכית, מרחף וטס קדימה, אחורה ולצדדים' },
      { id: 'F10.5', supports: 'הבקרה: כלל הלהבים יחד, זווית הלהבים במחזוריות, ורוטור זנב נגד המומנט' },
    ],
  },
  vtol: {
    id: 'vtol',
    name: 'המראה ונחיתה אנכית',
    lift: 'both',
    liftHe: 'רוטורים וכנף',
    holdsUp: 'שני מקורות: רוטורים מחזיקים אותו בהמראה, בנחיתה ובריחוף, וכשהמהירות עולה הכנף לוקחת את המשקל.',
    needsAirspeed: false,
    canHover: true,
    hoverWhy: 'כשהמהירות נמוכה הרוטורים נושאים את המשקל כמו ברב-רוטור, ולכן הוא יכול לרחף. הכנף לבדה לא הייתה מחזיקה אותו.',
    steering: 'כשהוא עומד באוויר, בשינוי מהירות הרוטורים; כשהוא טס מהר, גם במשטחים שזזים בכנף.',
    strengths: ['ממריא ונוחת בלי מסלול ויכול לרחף', 'בשיוט נושא את המשקל על הכנף: בדרך כלל מתאים למסלול ארוך שמצריך גם עצירה'],
    weaknesses: ['נושא רוטורי הרמה שלא עובדים בשיוט, ולכן הוא כבד יותר ומורכב יותר מכנף קבועה'],
    table: {
      cruise: 'mid',
      cruiseWhy: 'בשיוט הכנף נושאת את המשקל, אבל רוטורי ההרמה הם משקל ועומס נוסף. בדרך כלל.',
      simplicity: 'low',
      simplicityWhy: 'צריך גם רוטורים וגם כנף עם משטחי בקרה, ולעבור ביניהם.',
      use: 'מסלול ארוך שגם דורש עצירה וריחוף במקום',
    },
    facts: [
      { id: 'F10.6', supports: 'VTOL הוא כלי טיס שלא צריך מסלול כלל; מבנה ״טילטרוטור״ משלב את יכולת ה-VTOL של מסוק עם המהירות והטווח של כנף קבועה' },
    ],
  },
};

export type Verdict = 'best' | 'ok' | 'poor';

export interface Mission {
  id: string;
  title: string;
  text: string;
  /** the defensible answers are `best`; `ok` can be argued but a better one exists */
  verdict: Record<DroneClassId, Verdict>;
  /** a Hebrew reason for every choice, shown after the learner picks */
  reason: Record<DroneClassId, string>;
}

export const MISSIONS: Mission[] = [
  {
    id: 'survey-hover',
    title: 'סקר לאורך חוף, ועצירה לבדיקה',
    text: 'צריך לסקור קטע חוף ארוך של כמה קילומטרים, ובנוסף לעצור ולרחף מעל נקודה אחת כדי לבדוק אותה מקרוב.',
    verdict: { multirotor: 'ok', 'fixed-wing': 'poor', helicopter: 'ok', vtol: 'best' },
    reason: {
      multirotor: 'אפשר להצדיק: הוא עומד בדרישה שאי אפשר לוותר עליה, העצירה מעל הנקודה. אבל קטע ארוך דורש שיוט ארוך, ורב-רוטור בדרך כלל צורך בשיוט יותר הספק מכנף: יהיו הרבה החלפות סוללה.',
      'fixed-wing': 'הוא מתאים לקטע הארוך, אבל לא יכול לרחף מעל נקודה: בלי תנועה אין עילוי.',
      helicopter: 'אפשר להצדיק: הוא מרחף ויכול לטוס רחוק. אבל המכניקה מורכבת ויקרה, ויש בחירה טובה יותר למשימה כזאת.',
      vtol: 'הכנף נושאת אותו בשיוט הארוך, והרוטורים מאפשרים לעצור ולרחף מעל הנקודה. זה השילוב שהמשימה דורשת.',
    },
  },
  {
    id: 'indoor',
    title: 'בדיקה בתוך מחסן',
    text: 'צריך לבדוק פינות וקורות בתוך מחסן: חללים צרים, עצירות תכופות והסתובבות במקום.',
    verdict: { multirotor: 'best', 'fixed-wing': 'poor', helicopter: 'poor', vtol: 'poor' },
    reason: {
      multirotor: 'הוא מרחף, עוצר ומסתובב במקום, והרוטורים הקטנים שלו מתאימים לחלל צר.',
      'fixed-wing': 'הוא חייב להישאר בתנועה קדימה ולא יכול לעצור בפינה או להסתובב בחלל צר.',
      helicopter: 'הוא יכול לרחף, אבל רוטור ראשי גדול מסוכן ולא מתאים לחלל צר.',
      vtol: 'הכנף והרוטורים יחד גדולים וכבדים לחלל צר, ואין לו יתרון שם: הכנף לא עובדת כשהוא מרחף.',
    },
  },
  {
    id: 'big-field',
    title: 'מיפוי שדה גדול',
    text: 'צריך למפות שדה גדול בטיסה אחת ארוכה, בלי צורך לרחף או לעצור.',
    verdict: { multirotor: 'poor', 'fixed-wing': 'best', helicopter: 'poor', vtol: 'ok' },
    reason: {
      multirotor: 'הוא יכול לטוס שם, אבל כל מסלול ארוך יעלה הרבה אנרגיה, כי הרוטורים דוחפים אוויר כלפי מטה בלי הפסקה.',
      'fixed-wing': 'המשימה לא דורשת ריחוף, והכנף נושאת את המשקל בתנועה: בדרך כלל זו הבחירה המתאימה למסלול ארוך.',
      helicopter: 'הוא יכול לרחף, אבל המשימה לא צריכה את זה, והמכניקה המורכבת היא מחיר מיותר.',
      vtol: 'אפשר להצדיק, במיוחד אם אין מקום להמראה. אבל רוטורי ההרמה הם משקל מיותר כשלא צריך לרחף, ולכן כנף קבועה מתאימה יותר.',
    },
  },
  {
    id: 'balcony',
    title: 'משלוח למרפסת',
    text: 'צריך להביא חבילה קטנה למרפסת קרובה, כמה עשרות מטרים מנקודת ההמראה: לעצור מול המרפסת ולרדת אנכית אליה.',
    verdict: { multirotor: 'best', 'fixed-wing': 'poor', helicopter: 'ok', vtol: 'ok' },
    reason: {
      multirotor: 'הוא עוצר מול המרפסת ויורד אנכית, והמסלול קצר ולכן אין חשיבות לשיוט.',
      'fixed-wing': 'הוא לא יכול לעצור מול המרפסת ולא לרדת אנכית: חייב להמשיך בתנועה.',
      helicopter: 'אפשר להצדיק: הוא יורד אנכית ומרחף. אבל רוטור ראשי גדול ליד מרפסת מסוכן, ויש מתאים יותר.',
      vtol: 'אפשר להצדיק: הרוטורים מאפשרים לרדת אנכית. אבל לנסיעה קצרה כנף היא משקל מיותר, ולכן רב-רוטור מתאים יותר.',
    },
  },
];
