import type { Schema } from "@pdfme/common";
import type { ImageData } from "./images";
import { PAGE } from "./templates";

/*
 * Helpers that add logos and signers to the common layer, laid out like the 2023–2024 diplomas.
 * After adding, every box can still be moved in the Designer; adding another logo (or signer)
 * lays out the row again.
 *
 * Measures are in millimetres.
 */

const MARGIN = 20;
const CONTENT_W = PAGE.width - 2 * MARGIN;
const MIN_GAP = 8;

/** Logos are the images whose top is in this band at the top of the page. */
const TOP_BAND = 45;
const TOP_Y = 17.6;
export const LOGO_HEIGHT = 20;

const SIGNER = /^firma_(\d+)_(imagen|linea|nombre|cargo)$/;
const LINE_Y = 182.4;
const LINE_W = 84;
const SIGNATURE_H = 23;
const TEXT_COLOR = "#141414";

const r = (x: number) => Math.round(x * 100) / 100;

function uniqueName(schemas: Schema[], base: string): string {
  const names = new Set(schemas.map((s) => s.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base}_${i}`)) return `${base}_${i}`;
}

const isTopLogo = (s: Schema) => s.type === "image" && s.position.y < TOP_BAND && !SIGNER.test(s.name);

/**
 * Lays out the logos at the top: one is centered; several are spread from the left margin to the
 * right one (scaled down together if they don't fit), vertically centered on the row.
 */
export function layoutLogos(schemas: Schema[]): Schema[] {
  const logos = schemas.filter(isTopLogo).sort((a, b) => a.position.x - b.position.x);
  if (logos.length === 0) return schemas;
  const total = logos.reduce((sum, s) => sum + s.width, 0);
  const scale = Math.min(1, (CONTENT_W - MIN_GAP * (logos.length - 1)) / total);
  const rowH = Math.max(...logos.map((s) => s.height)) * scale;
  const gap = logos.length > 1 ? (CONTENT_W - total * scale) / (logos.length - 1) : 0;
  let x = logos.length === 1 ? (PAGE.width - logos[0].width * scale) / 2 : MARGIN;
  const placed = new Map<string, Schema>();
  for (const logo of logos) {
    const width = logo.width * scale;
    const height = logo.height * scale;
    placed.set(logo.name, { ...logo, width: r(width), height: r(height), position: { x: r(x), y: r(TOP_Y + (rowH - height) / 2) } });
    x += width + gap;
  }
  return schemas.map((s) => placed.get(s.name) ?? s);
}

/** "UTFSM" → "logo_utfsm"; "logo-globo.png" → "logo_globo". */
function logoName(fileName: string): string {
  const slug = fileName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return slug.startsWith("logo") ? slug : `logo_${slug || "image"}`;
}

/** Adds a logo at the right end of the top row and lays out the row again. */
export function addLogo(schemas: Schema[], image: ImageData, name: string): Schema[] {
  const height = LOGO_HEIGHT;
  const width = (height * image.width) / image.height;
  const logo: Schema = {
    name: uniqueName(schemas, logoName(name)),
    type: "image",
    content: image.dataUrl,
    position: { x: PAGE.width, y: TOP_Y },
    width: r(width),
    height,
    readOnly: true,
  };
  return layoutLogos([...schemas, logo]);
}

export interface SignerInfo {
  name: string;
  role: string;
  signature: ImageData | null;
}

const text = (name: string, content: string, y: number, fontSize: number, fontName: string): Schema => ({
  name,
  type: "text",
  content,
  position: { x: 0, y },
  width: 0,
  height: r(fontSize * 0.3528 * 1.4),
  alignment: "center",
  verticalAlignment: "middle",
  fontSize,
  lineHeight: 1,
  characterSpacing: 0,
  fontColor: TEXT_COLOR,
  backgroundColor: "",
  fontName,
  dynamicFontSize: { min: Math.round(fontSize / 2), max: fontSize, fit: "horizontal" },
  readOnly: true,
});

/** The boxes of each signer, by number, in the order they appear from left to right. */
function signerGroups(schemas: Schema[]): Schema[][] {
  const groups = new Map<string, Schema[]>();
  for (const s of schemas) {
    const m = SIGNER.exec(s.name);
    if (!m) continue;
    const list = groups.get(m[1]) ?? [];
    list.push(s);
    groups.set(m[1], list);
  }
  const center = (group: Schema[]) => {
    const line = group.find((s) => s.name.endsWith("_linea")) ?? group[0];
    return line.position.x + line.width / 2;
  };
  return [...groups.values()].sort((a, b) => center(a) - center(b));
}

/**
 * Spreads the signers evenly across the width. Each one keeps its vertical position; its boxes
 * are moved together and the line and texts take the width of its slot.
 */
export function layoutSigners(schemas: Schema[]): Schema[] {
  const groups = signerGroups(schemas);
  if (groups.length === 0) return schemas;
  const slotW = CONTENT_W / groups.length;
  const lineW = Math.min(LINE_W, slotW - 10);
  const placed = new Map<string, Schema>();
  groups.forEach((group, i) => {
    const cx = MARGIN + slotW * (i + 0.5);
    for (const s of group) {
      const width = s.name.endsWith("_imagen") ? Math.min(s.width, lineW) : s.name.endsWith("_linea") ? lineW : slotW - 4;
      placed.set(s.name, { ...s, width: r(width), position: { x: r(cx - width / 2), y: s.position.y } });
    }
  });
  return schemas.map((s) => placed.get(s.name) ?? s);
}

/**
 * Adds a signer (signature image, line, name and role) at the bottom, at the same height as the
 * other signers, and spreads all of them across the width.
 */
export function addSigner(schemas: Schema[], info: SignerInfo): Schema[] {
  const groups = signerGroups(schemas);
  const numbers = schemas.map((s) => Number(SIGNER.exec(s.name)?.[1] ?? 0));
  const n = Math.max(0, ...numbers) + 1;
  const existingLine = groups[0]?.find((s) => s.name.endsWith("_linea"));
  const lineY = existingLine?.position.y ?? LINE_Y;

  let imageW = LINE_W * 0.8;
  let imageH = SIGNATURE_H;
  if (info.signature) {
    const scale = Math.min(SIGNATURE_H / info.signature.height, (LINE_W * 0.9) / info.signature.width);
    imageW = info.signature.width * scale;
    imageH = info.signature.height * scale;
  }
  const group: Schema[] = [
    {
      name: `firma_${n}_imagen`,
      type: "image",
      content: info.signature?.dataUrl ?? "",
      // Like a hand signature, it slightly crosses the line.
      position: { x: PAGE.width, y: r(lineY + 1.4 - imageH) },
      width: r(imageW),
      height: r(imageH),
      readOnly: true,
    },
    {
      name: `firma_${n}_linea`,
      type: "line",
      position: { x: PAGE.width, y: lineY },
      width: LINE_W,
      height: 0.3,
      rotate: 0,
      opacity: 1,
      color: TEXT_COLOR,
      readOnly: true,
    },
    text(`firma_${n}_nombre`, info.name || "Nombre", r(lineY + 2), 13, "Roboto-Bold"),
    text(`firma_${n}_cargo`, info.role || "Cargo", r(lineY + 8.2), 12, "Roboto-Light"),
  ];
  return layoutSigners([...schemas, ...group]);
}
