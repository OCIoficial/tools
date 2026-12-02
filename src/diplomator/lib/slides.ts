import { isBuiltin, type BuiltinId } from "./templates";

/*
 * The slides that announce the winners at the ceremony, added to a Google Slides presentation.
 * This file plans them (which people go on which slide) and lays them out; google/slides.ts
 * turns the layout into Slides API requests.
 */

/** Settings of the slides of one category (template), as chosen in the app. */
export interface CategorySettings {
  include: boolean;
  /** Most people on one slide. */
  perSlide: number;
  title: string;
}

/** What is saved: only what was changed from the defaults, by template id. */
export interface SlidesSettings {
  categories: Record<string, Partial<CategorySettings>>;
  /** Headers of the columns shown under each name. */
  columns: string[];
}

export const DEFAULT_SLIDES: SlidesSettings = { categories: {}, columns: [] };

const BUILTIN_SLIDES: Record<BuiltinId, Omit<CategorySettings, "include">> = {
  participation: { perSlide: 4, title: "Participación" },
  honorable: { perSlide: 3, title: "Mención Honrosa" },
  bronze: { perSlide: 3, title: "Medalla de Bronce" },
  silver: { perSlide: 1, title: "Medalla de Plata" },
  gold: { perSlide: 1, title: "Medalla de Oro" },
};

/** From the lowest award to the highest: the order in which they are announced. */
const ANNOUNCE_ORDER: BuiltinId[] = ["participation", "honorable", "bronze", "silver", "gold"];

/** Color of the accent of the medals (RGB, 0–1); the other categories use the theme's accent. */
export const MEDAL_ACCENTS: Partial<Record<BuiltinId, { red: number; green: number; blue: number }>> = {
  gold: { red: 0.83, green: 0.66, blue: 0.13 },
  silver: { red: 0.66, green: 0.68, blue: 0.71 },
  bronze: { red: 0.72, green: 0.45, blue: 0.2 },
};

/** The settings of a category: the defaults with what was changed in the app. */
export function categorySettings(id: string, templateName: string, saved: SlidesSettings): CategorySettings {
  const defaults = isBuiltin(id) ? BUILTIN_SLIDES[id] : { perSlide: 3, title: templateName };
  return { include: true, ...defaults, ...saved.categories[id] };
}

/**
 * Template ids in the order they are announced: the templates added in the app first (in the
 * order of the list), then participation, honorable mention, bronze, silver and gold.
 */
export function announceOrder(templateIds: string[]): string[] {
  const added = templateIds.filter((id) => !isBuiltin(id));
  return [...added, ...ANNOUNCE_ORDER.filter((id) => templateIds.includes(id))];
}

/** Splits `items` into the fewest groups of at most `max`, as even as possible (7 by 3 → 3, 2, 2). */
export function balancedGroups<T>(items: T[], max: number): T[][] {
  if (items.length === 0) return [];
  const count = Math.ceil(items.length / Math.max(1, Math.floor(max)));
  const base = Math.floor(items.length / count);
  const extra = items.length % count;
  const groups: T[][] = [];
  let start = 0;
  for (let i = 0; i < count; i++) {
    const size = base + (i < extra ? 1 : 0);
    groups.push(items.slice(start, start + size));
    start += size;
  }
  return groups;
}

export interface Winner {
  name: string;
  /** The chosen columns, joined ("Colegio · Región"); empty if there are none. */
  detail: string;
}

export interface PlannedSlide {
  templateId: string;
  title: string;
  winners: Winner[];
}

export interface SlidePerson {
  name: string;
  template: string;
  /** The values of the chosen columns. */
  details: string[];
}

/** The slides, in the order they are shown. `people` are in ranking order. */
export function planSlides(
  people: SlidePerson[],
  templates: { id: string; name: string }[],
  saved: SlidesSettings,
): PlannedSlide[] {
  const names = new Map(templates.map((t) => [t.id, t.name]));
  const slides: PlannedSlide[] = [];
  for (const id of announceOrder(templates.map((t) => t.id))) {
    const settings = categorySettings(id, names.get(id) ?? "", saved);
    if (!settings.include) continue;
    const winners = people
      .filter((p) => p.template === id)
      .map((p) => ({ name: p.name, detail: p.details.map((d) => d.trim()).filter(Boolean).join(" · ") }));
    for (const group of balancedGroups(winners, settings.perSlide)) {
      slides.push({ templateId: id, title: settings.title, winners: group });
    }
  }
  return slides;
}

/** A box on the slide, as fractions of the page width and height. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WinnerBox extends Box {
  /** Font sizes as a fraction of the page height. */
  nameSize: number;
  detailSize: number;
}

export const TITLE_BOX: Box = { x: 0.05, y: 0.06, w: 0.9, h: 0.16 };
export const TITLE_SIZE = 0.09;
export const ACCENT_BOX: Box = { x: 0.44, y: 0.225, w: 0.12, h: 0.012 };
/** Where the names go. */
const AREA: Box = { x: 0.05, y: 0.29, w: 0.9, h: 0.63 };

/**
 * Where each of `n` winners goes: one column up to 4, then two, then three. The cells are
 * filled row by row and an incomplete last row is centered.
 */
export function winnerBoxes(n: number): WinnerBox[] {
  if (n <= 0) return [];
  const cols = n <= 4 ? 1 : n <= 10 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const cellW = AREA.w / cols;
  const cellH = AREA.h / rows;
  // A single winner is big; otherwise the size follows the height of the row, capped by the
  // width of the column so that a long name (~30 letters) fits in one line on a 16:9 page.
  const nameSize = n === 1 ? 0.12 : Math.min([0.085, 0.055, 0.04][cols - 1], cellH * 0.42);
  const detailSize = nameSize * 0.55;
  const boxes: WinnerBox[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const col = i % cols;
    const offset = ((cols - inRow) * cellW) / 2;
    boxes.push({ x: AREA.x + offset + col * cellW, y: AREA.y + row * cellH, w: cellW, h: cellH, nameSize, detailSize });
  }
  return boxes;
}
