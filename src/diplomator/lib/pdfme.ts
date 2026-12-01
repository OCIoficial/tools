import type { Font, Schema } from "@pdfme/common";
import { generate } from "@pdfme/generator";
import { PDFDocument } from "@pdfme/pdf-lib";
import { ellipse, image, line, rectangle, text } from "@pdfme/schemas";
import { pdfmeTemplate, type Variables } from "./templates";

/** The kinds of boxes the Designer offers. */
export const plugins = { Text: text, Image: image, Line: line, Rectangle: rectangle, Ellipse: ellipse };

/** Fonts in public/diplomator/fonts, by the name templates use (SIL OFL, see OFL.txt there). */
const FONT_FILES: Record<string, string> = {
  Roboto: "roboto-400.ttf",
  "Roboto-Light": "roboto-300.ttf",
  "Roboto-Medium": "roboto-500.ttf",
  "Roboto-Bold": "roboto-700.ttf",
  "Merriweather-Bold": "merriweather-700.ttf",
};
const FALLBACK_FONT = "Roboto";

let fontsPromise: Promise<Font> | null = null;

/** Load (once) the fonts, for the Designer and the generator. */
export function loadFonts(): Promise<Font> {
  fontsPromise ??= (async () => {
    const base = `${import.meta.env.BASE_URL}diplomator/fonts/`;
    const entries = await Promise.all(
      Object.entries(FONT_FILES).map(async ([name, file]) => {
        const res = await fetch(base + file);
        if (!res.ok) throw new Error(`Could not load ${file} (${res.status})`);
        return [name, { data: await res.arrayBuffer(), fallback: name === FALLBACK_FONT, subset: true }] as const;
      }),
    );
    return Object.fromEntries(entries);
  })().catch((e) => {
    fontsPromise = null;
    throw e;
  });
  return fontsPromise;
}

/** Diplomas that share a template: one page per set of variables. */
export interface DiplomaGroup {
  schemas: Schema[];
  pages: Variables[];
}

/** One PDF with the pages of every group, in order. */
export async function renderDiplomas(commonSchemas: Schema[], groups: DiplomaGroup[], title: string): Promise<Uint8Array> {
  const font = await loadFonts();
  const parts: Uint8Array[] = [];
  for (const group of groups) {
    if (group.pages.length === 0) continue;
    parts.push(
      await generate({
        template: pdfmeTemplate(commonSchemas, group.schemas),
        inputs: group.pages.map((v) => ({ ...v })),
        plugins,
        options: { font, title, creator: "OCI Diplomator" },
      }),
    );
  }
  if (parts.length === 1) return parts[0];
  const merged = await PDFDocument.create();
  merged.setTitle(title);
  merged.setCreator("OCI Diplomator");
  for (const part of parts) {
    const doc = await PDFDocument.load(part);
    for (const page of await merged.copyPages(doc, doc.getPageIndices())) merged.addPage(page);
  }
  return merged.save();
}
