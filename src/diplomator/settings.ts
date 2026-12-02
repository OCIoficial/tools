import type { Schema } from "@pdfme/common";
import { create } from "zustand";
import { DEFAULT_COUNTS, type MedalCounts } from "./lib/awards";
import { DEFAULT_SLIDES, type CategorySettings, type SlidesSettings } from "./lib/slides";
import {
  BUILTIN_IDS,
  COMMON_ID,
  defaultCommon,
  defaultEvent,
  defaultHash,
  defaultTemplate,
  defaultTemplates,
  isBuiltin,
  isModified,
  legacyDefaultHash,
  migrateEvent,
  migrateSchemas,
  type CommonLayer,
  type DiplomaTemplate,
  type EventInfo,
} from "./lib/templates";

/**
 * The templates, the common layer, the event texts and the medal counts. They are saved in the
 * browser (localStorage), so the next time the app opens they are as they were left.
 */
interface Settings {
  common: CommonLayer;
  templates: DiplomaTemplate[];
  event: EventInfo;
  counts: MedalCounts;
  /** The slides that announce the winners: what was changed from the defaults. */
  slides: SlidesSettings;
  /** Why the last save failed (e.g. the images are too large for the browser storage). */
  saveError: string | null;
}

type Saved = Pick<Settings, "common" | "templates" | "event" | "counts" | "slides">;

const KEY = "oci-diplomator:v1";
/** Where the app saved its data when it was called "Diplomas"; read if KEY is empty. */
const OLD_KEY = "oci-diplomas:v2";
/** Format of exported files; files exported as "Diplomas" have the old one. */
const FORMAT = "oci-diplomator";
const OLD_FORMAT = "oci-diplomas";

/**
 * Brings saved data up to date with the defaults in the repo: a built-in template (or the common
 * layer) that was not changed here follows its default; one that was changed is kept, and
 * `outdated` reports it. Missing built-in templates are added back.
 */
function reconcile(saved: Saved): Saved {
  const common =
    saved.common.baseHash !== defaultHash(COMMON_ID) && !isModified(saved.common) ? defaultCommon() : saved.common;
  const templates = saved.templates.map((t) =>
    isBuiltin(t.id) && t.baseHash !== defaultHash(t.id) && !isModified(t) ? { ...defaultTemplate(t.id), name: t.name } : t,
  );
  for (const id of BUILTIN_IDS) {
    if (!templates.some((t) => t.id === id)) templates.splice(BUILTIN_IDS.indexOf(id), 0, defaultTemplate(id));
  }
  return { ...saved, common, templates };
}

/** Renames the old (Spanish) variables in saved templates; see migrateSchemas. */
function migrate(templates: DiplomaTemplate[]): DiplomaTemplate[] {
  return templates.map((t) => {
    const schemas = migrateSchemas(t.schemas);
    // Started from the default before the rename: it now follows the renamed default.
    const baseHash = isBuiltin(t.id) && t.baseHash === legacyDefaultHash(t.id) ? defaultHash(t.id) : t.baseHash;
    return schemas === t.schemas && baseHash === t.baseHash ? t : { ...t, schemas, baseHash };
  });
}

function load(): Saved {
  const fresh: Saved = { common: defaultCommon(), templates: defaultTemplates(), event: defaultEvent(), counts: DEFAULT_COUNTS, slides: DEFAULT_SLIDES };
  try {
    let raw = localStorage.getItem(KEY);
    if (raw === null) {
      // Saved when the app was called "Diplomas": move it to the new key.
      raw = localStorage.getItem(OLD_KEY);
      if (raw !== null) {
        localStorage.setItem(KEY, raw);
        localStorage.removeItem(OLD_KEY);
      }
    }
    if (!raw) return fresh;
    const saved = JSON.parse(raw) as Partial<Omit<Saved, "event">> & { event?: Record<string, unknown> };
    if (!saved.common || !Array.isArray(saved.templates)) return fresh;
    return reconcile({
      common: saved.common,
      templates: migrate(saved.templates),
      event: { ...fresh.event, ...migrateEvent(saved.event) },
      counts: { ...DEFAULT_COUNTS, ...saved.counts },
      slides: { ...DEFAULT_SLIDES, ...saved.slides },
    });
  } catch {
    // Unreadable or blocked storage: start from the defaults.
    return fresh;
  }
}

export const useSettings = create<Settings>(() => ({ ...load(), saveError: null }));

const set = useSettings.setState;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

useSettings.subscribe((state, prev) => {
  if (
    state.common === prev.common &&
    state.templates === prev.templates &&
    state.event === prev.event &&
    state.counts === prev.counts &&
    state.slides === prev.slides
  ) {
    return;
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const { common, templates, event, counts, slides } = useSettings.getState();
    try {
      localStorage.setItem(KEY, JSON.stringify({ common, templates, event, counts, slides }));
      if (useSettings.getState().saveError) set({ saveError: null });
    } catch (e) {
      set({ saveError: e instanceof Error ? e.message : String(e) });
    }
  }, 400);
});

/** Built-in templates (or the common layer, as COMMON_ID) changed here whose default changed since. */
export function outdated(state: Pick<Settings, "common" | "templates">): string[] {
  const ids: string[] = [];
  if (state.common.baseHash !== defaultHash(COMMON_ID)) ids.push(COMMON_ID);
  for (const t of state.templates) if (isBuiltin(t.id) && t.baseHash !== defaultHash(t.id)) ids.push(t.id);
  return ids;
}

/** Replaces a template (or the common layer) with its current default. */
export function applyNewDefault(id: string) {
  if (id === COMMON_ID) set({ common: defaultCommon() });
  else if (isBuiltin(id)) {
    set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...defaultTemplate(id), name: t.name } : t)) }));
  }
}

/** Keeps a changed template (or the common layer) and stops reporting that its default changed. */
export function keepMine(id: string) {
  if (id === COMMON_ID) set((s) => ({ common: { ...s.common, baseHash: defaultHash(COMMON_ID) } }));
  else if (isBuiltin(id)) {
    set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, baseHash: defaultHash(id) } : t)) }));
  }
}

export const setEvent = (change: Partial<EventInfo>) => set((s) => ({ event: { ...s.event, ...change } }));
export const setCounts = (counts: MedalCounts) => set({ counts });

/** Changes the slides of one category (template). */
export function setSlideCategory(id: string, change: Partial<CategorySettings>) {
  set((s) => ({
    slides: { ...s.slides, categories: { ...s.slides.categories, [id]: { ...s.slides.categories[id], ...change } } },
  }));
}

export const setSlideColumns = (columns: string[]) => set((s) => ({ slides: { ...s.slides, columns } }));

export function setSchemas(id: string, schemas: Schema[]) {
  if (id === COMMON_ID) set((s) => ({ common: { ...s.common, schemas } }));
  else set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, schemas } : t)) }));
}

export function renameTemplate(id: string, name: string) {
  set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, name } : t)) }));
}

const newId = () => `t-${Math.random().toString(36).slice(2, 10)}`;

/** Adds a template, empty or a copy of another one. Returns its id. */
export function addTemplate(copyOf?: string): string {
  const id = newId();
  set((s) => {
    const source = s.templates.find((t) => t.id === copyOf);
    const template: DiplomaTemplate = source
      ? { id, name: `${source.name} (copy)`, schemas: JSON.parse(JSON.stringify(source.schemas)) as Schema[] }
      : { id, name: "New template", schemas: [] };
    return { templates: [...s.templates, template] };
  });
  return id;
}

export function deleteTemplate(id: string) {
  if (isBuiltin(id)) return;
  set((s) => ({ templates: s.templates.filter((t) => t.id !== id) }));
}

/** Back to the templates, common layer, event, counts and slides of the repo. */
export function resetSettings() {
  set({
    common: defaultCommon(),
    templates: defaultTemplates(),
    event: defaultEvent(),
    counts: DEFAULT_COUNTS,
    slides: DEFAULT_SLIDES,
  });
}

/** The templates and the common layer, to save as a file. */
export function exportTemplates(): string {
  const { common, templates } = useSettings.getState();
  return JSON.stringify(
    {
      format: FORMAT,
      version: 1,
      common: { schemas: common.schemas },
      templates: templates.map(({ id, name, schemas }) => ({ id, name, schemas })),
    },
    null,
    2,
  );
}

/** Replaces the templates and the common layer with those of an exported file. */
export function importTemplates(json: string) {
  const data = JSON.parse(json) as {
    format?: string;
    common?: { schemas?: Schema[] };
    templates?: { id?: string; name?: string; schemas?: Schema[] }[];
  };
  if ((data.format !== FORMAT && data.format !== OLD_FORMAT) || !Array.isArray(data.common?.schemas) || !Array.isArray(data.templates)) {
    throw new Error("This is not a file exported from Diplomator");
  }
  const templates: DiplomaTemplate[] = data.templates.map((t) => {
    const id = typeof t.id === "string" && t.id ? t.id : newId();
    return {
      id,
      name: t.name || "Template",
      schemas: migrateSchemas(Array.isArray(t.schemas) ? t.schemas : []),
      // Imported built-in templates are kept as they are, without reporting newer defaults.
      ...(isBuiltin(id) ? { baseHash: defaultHash(id) } : {}),
    };
  });
  const common = { schemas: data.common.schemas, baseHash: defaultHash(COMMON_ID) };
  set((s) => reconcile({ ...s, common, templates }));
}
