import Papa from "papaparse";
import { EMPTY_MAPPING, FIELDS, type FieldKey, type Mapping } from "./fields";

export type Rows = string[][];

/** Pads rows to the same width and drops rows with no content. */
function normalizeRows(rows: unknown[][]): Rows {
  const data = rows
    .map((r) => r.map((c) => (c ?? "").toString()))
    .filter((r) => r.some((c) => c.trim() !== ""));
  if (data.length === 0) throw new Error("No rows found");
  const width = Math.max(...data.map((r) => r.length));
  return data.map((row) => {
    while (row.length < width) row.push("");
    return row;
  });
}

/**
 * Parse CSV/TSV text. The delimiter is auto-detected so that content copied
 * from a spreadsheet (tab separated) works the same as a CSV file.
 */
export function parseTable(text: string): Rows {
  const result = Papa.parse<string[]>(text.replace(/^﻿/, ""), {
    delimiter: "",
    delimitersToGuess: ["\t", ",", ";", "|"],
    skipEmptyLines: "greedy",
  });
  if (result.data.length === 0) {
    const err = result.errors[0];
    throw new Error(err ? err.message : "No rows found");
  }
  return normalizeRows(result.data);
}

const WORKBOOK_EXTENSIONS = ["xlsx", "xlsm", "xls", "ods"];

/** For the file picker. */
export const FILE_ACCEPT = [".csv", ".tsv", ".txt", ...WORKBOOK_EXTENSIONS.map((e) => `.${e}`)].join(",");

/** Reads a CSV or the first non-empty sheet of an Excel/LibreOffice workbook. */
export async function readFile(file: File): Promise<Rows> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!WORKBOOK_EXTENSIONS.includes(extension)) return parseTable(await file.text());
  // SheetJS is downloaded only the first time a workbook is loaded.
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
  for (const name of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, raw: false, defval: "" });
    if (rows.some((r) => r.some((c) => String(c).trim() !== ""))) return normalizeRows(rows);
  }
  throw new Error(`"${file.name}" has no cells`);
}

export function normalizeHeader(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fieldForHeader(header: string): FieldKey | null {
  const h = normalizeHeader(header);
  if (!h) return null;
  for (const f of FIELDS) if (f.aliases.includes(h)) return f.key;
  return null;
}

/** Guess whether the first row is a header row. */
export function detectHeader(rows: Rows): boolean {
  if (rows.length === 0) return false;
  return rows[0].some((c) => fieldForHeader(c) !== null);
}

/**
 * Suggest a mapping. With a header row, columns are matched by name; without
 * one, the first columns are taken as first names and last names.
 */
export function autoMap(rows: Rows, hasHeader: boolean): Mapping {
  const mapping: Mapping = { ...EMPTY_MAPPING };
  const ncols = rows[0]?.length ?? 0;
  if (hasHeader) {
    rows[0].forEach((h, i) => {
      const key = fieldForHeader(h);
      if (key && mapping[key] === null) mapping[key] = i;
    });
  } else {
    FIELDS.forEach((f, i) => {
      if (i < ncols) mapping[f.key] = i;
    });
  }
  return mapping;
}

export function columnNames(rows: Rows, hasHeader: boolean): string[] {
  const ncols = rows[0]?.length ?? 0;
  return Array.from({ length: ncols }, (_, i) => {
    const h = hasHeader ? rows[0][i]?.trim() : "";
    return h || `Column ${i + 1}`;
  });
}

export function dataRows(rows: Rows, hasHeader: boolean): Rows {
  return hasHeader ? rows.slice(1) : rows;
}

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/**
 * The full name in each row, in the order of the rows, skipping rows without one. Only the
 * mapped columns are joined, so a single "full name" column works too.
 */
export function rowNames(rows: Rows, mapping: Mapping): string[] {
  return namedRows(rows, mapping).map((r) => r.name);
}

/** Like rowNames, with the row each name comes from (for its other columns). */
export function namedRows(rows: Rows, mapping: Mapping): { name: string; row: string[] }[] {
  const get = (row: string[], k: FieldKey) => {
    const i = mapping[k];
    return i === null ? "" : clean(row[i]);
  };
  return rows
    .map((row) => ({ name: `${get(row, "firstName")} ${get(row, "lastName")}`.trim(), row }))
    .filter((r) => r.name);
}
