import type { Schema, Template } from "@pdfme/common";
import bronze from "../templates/bronze.json";
import common from "../templates/common.json";
import gold from "../templates/gold.json";
import honorable from "../templates/honorable.json";
import participation from "../templates/participation.json";
import silver from "../templates/silver.json";

/*
 * A diploma is drawn from two layers, both pdfme schemas (positioned boxes of text, images,
 * lines, …):
 *
 *  - the common layer: logos and signatures, the same on every diploma;
 *  - a template: the texts of one kind of diploma (gold, participation, …).
 *
 * The common layer becomes the `staticSchema` of the page, so pdfme draws it under the
 * template's schemas. Texts can use the variables in `Variables`, e.g. "{name}".
 *
 * The defaults live in src/diplomator/templates/*.json.
 */

/** Templates that always exist: the ranking assigns them, so they can't be deleted. */
export const BUILTIN_IDS = ["gold", "silver", "bronze", "honorable", "participation"] as const;
export type BuiltinId = (typeof BUILTIN_IDS)[number];

const DEFAULTS: Record<BuiltinId, { name: string; schemas: unknown[] }> = { gold, silver, bronze, honorable, participation };

export const COMMON_ID = "common";

/** US letter, landscape, in millimetres. */
export const PAGE = { width: 279.4, height: 215.9 };

export interface DiplomaTemplate {
  id: string;
  name: string;
  schemas: Schema[];
  /**
   * For the built-in templates and the common layer: hash of the default (in the repo) this one
   * started from. If the current default has another hash, the default changed since.
   */
  baseHash?: string;
}

export interface CommonLayer {
  schemas: Schema[];
  baseHash: string;
}

/** Texts shared by every diploma, written once on the main page. */
export interface EventInfo {
  event: string;
  place: string;
  /** Not "date": pdfme has a built-in {date} (today), which the Designer would show instead. */
  eventDate: string;
}

/** Values the texts can use as {variable}. */
export interface Variables extends EventInfo {
  name: string;
}

export const VARIABLE_NAMES: (keyof Variables)[] = ["name", "event", "place", "eventDate"];

/** The variables had Spanish names before; templates saved or exported then still use them. */
const OLD_VARIABLES: Record<string, keyof Variables> = { nombre: "name", evento: "event", lugar: "place", fecha: "eventDate" };

/** Renames the old variables in the texts ("{nombre}" → "{name}", also inside expressions). */
export function migrateSchemas(schemas: Schema[]): Schema[] {
  const pattern = /\{(\s*)(nombre|evento|lugar|fecha)\b/g;
  return schemas.map((s) => {
    if (typeof s.content !== "string") return s;
    const content = s.content.replace(pattern, (_, space: string, old: string) => `{${space}${OLD_VARIABLES[old]}`);
    return content === s.content ? s : { ...s, content };
  });
}

/**
 * Hash of a default as it was with the old variable names. A template whose `baseHash` is this
 * one started from the same default, before the rename.
 */
export function legacyDefaultHash(id: BuiltinId): string {
  const byNew = Object.fromEntries(Object.entries(OLD_VARIABLES).map(([old, name]) => [name, old]));
  const schemas = defaultSchemas(id).map((s) =>
    typeof s.content === "string"
      ? { ...s, content: s.content.replace(/\{(name|event|place|eventDate)\}/g, (_, name: string) => `{${byNew[name]}}`) }
      : s,
  );
  return hashOf(schemas);
}

/** Event texts saved with the old keys. */
export function migrateEvent(saved: Record<string, unknown> | undefined): Partial<EventInfo> {
  const out: Partial<EventInfo> = {};
  for (const [key, value] of Object.entries(saved ?? {})) {
    const name = OLD_VARIABLES[key] ?? key;
    if (typeof value === "string" && (name === "event" || name === "place" || name === "eventDate")) out[name] = value;
  }
  return out;
}

export const isBuiltin = (id: string): id is BuiltinId => (BUILTIN_IDS as readonly string[]).includes(id);

/** A short, stable hash (FNV-1a) of a JSON value. */
export function hashOf(value: unknown): string {
  const s = JSON.stringify(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function defaultSchemas(id: BuiltinId | typeof COMMON_ID): Schema[] {
  return clone((id === COMMON_ID ? common : DEFAULTS[id]).schemas) as Schema[];
}

export const defaultHash = (id: BuiltinId | typeof COMMON_ID) => hashOf(defaultSchemas(id));

export function defaultTemplate(id: BuiltinId): DiplomaTemplate {
  return { id, name: DEFAULTS[id].name, schemas: defaultSchemas(id), baseHash: defaultHash(id) };
}

export const defaultTemplates = () => BUILTIN_IDS.map(defaultTemplate);

export const defaultCommon = (): CommonLayer => ({
  schemas: defaultSchemas(COMMON_ID),
  baseHash: defaultHash(COMMON_ID),
});

/** Changed in this browser: it no longer matches the default it started from. */
export const isModified = (t: { schemas: Schema[]; baseHash?: string }) =>
  t.baseHash !== undefined && hashOf(t.schemas) !== t.baseHash;

function today(): string {
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const d = new Date();
  return `${d.getDate()} de ${months[d.getMonth()]} de ${d.getFullYear()}`.toLocaleUpperCase("es");
}

export function defaultEvent(): EventInfo {
  return {
    event: `Final Nacional ${new Date().getFullYear()} de la Olimpiada Chilena de Informática`,
    place: "SANTIAGO",
    eventDate: today(),
  };
}

/**
 * Every box is drawn as fixed content: there are no per-person fields, only the variables.
 * (A box left editable in the Designer would otherwise come out empty.)
 */
const fixed = (schemas: Schema[]) => schemas.map((s) => ({ ...s, readOnly: true }));

/** The pdfme template of a diploma: `schemas` over the common layer. */
export function pdfmeTemplate(commonSchemas: Schema[], schemas: Schema[]): Template {
  return {
    basePdf: { ...PAGE, padding: [0, 0, 0, 0], staticSchema: fixed(commonSchemas) },
    schemas: [fixed(schemas)],
  };
}

/** The pdfme template to edit the common layer itself. */
export function commonEditorTemplate(commonSchemas: Schema[]): Template {
  return { basePdf: { ...PAGE, padding: [0, 0, 0, 0] }, schemas: [commonSchemas] };
}

/** The pdfme template to edit a template in the Designer, with the common layer behind it. */
export function editorTemplate(commonSchemas: Schema[], schemas: Schema[]): Template {
  return {
    basePdf: { ...PAGE, padding: [0, 0, 0, 0], staticSchema: fixed(commonSchemas) },
    schemas: [schemas],
  };
}
