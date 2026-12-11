/**
 * The course map: every chapter, every planned lesson and every learning objective, written or not.
 *
 * Building drones, from theory to building to testing, for Hebrew-speaking learners who study alone.
 *
 * Objectives live here, not only in lesson front matter, so that the question banks of every chapter can exist
 * before its lessons are written. A written lesson must declare exactly the objectives listed here (lint-content).
 *
 * Objective texts are plain text (lesson header, My Path, the test report): no TeX.
 */

export interface Objective {
  id: string;
  text: string;
}

export interface PlannedLesson {
  id: string;
  title: string;
  objectives: Objective[];
  /** an optional lesson: marked so on the contents page and in its lesson, left out of the core review */
  enrichment?: boolean;
}

export interface Chapter {
  n: number;
  title: string;
  /** one line under the chapter title on the contents page */
  blurb: string;
  /** outside the core path: labelled so on the contents page and in its lessons */
  beyondSyllabus?: boolean;
  lessons: PlannedLesson[];
}

/** Builds a lesson's objectives from their texts: OBJ-<lesson>-1, -2, … in order. */
const L = (id: string, title: string, texts: string[], extra: { enrichment?: boolean } = {}): PlannedLesson => ({
  id,
  title,
  objectives: texts.map((text, i) => ({ id: `OBJ-${id}-${i + 1}`, text })),
  ...extra,
});

export const chapters: Chapter[] = [];

/** "1.5" → "1-5": lesson ids contain a dot, URLs do not. */
export const lessonSlug = (id: string) => id.replace('.', '-');

export function chapterOf(id: string): Chapter | undefined {
  const n = Number(id.split('.')[0]);
  return chapters.find((c) => c.n === n);
}

/** All planned lessons in course order. */
export const lessonOrder: PlannedLesson[] = chapters.flatMap((c) => c.lessons);

/** Every objective of the course, in course order. */
export const allObjectives: Objective[] = lessonOrder.flatMap((l) => l.objectives);

/** The objectives of one chapter, in course order. */
export const chapterObjectives = (n: number): Objective[] => chapters.find((c) => c.n === n)?.lessons.flatMap((l) => l.objectives) ?? [];
