import { create } from "zustand";
import type { Presentation } from "./google/index.ts";
import { EMPTY_MAPPING, type Mapping } from "./lib/fields";
import { autoMap, detectHeader, parseTable, readFile, type Rows } from "./lib/table";

/**
 * The loaded participants and the manual changes to them. It lives outside React, so the data
 * is still there after switching to another app and back. It is not saved: reloading the page
 * clears it (the template is kept, see settings.ts).
 */
interface State {
  rows: Rows | null;
  /** Where the rows came from (file name or "pasted text"). */
  source: string;
  hasHeader: boolean;
  mapping: Mapping;
  /** Template chosen by hand, by rank (0-based position in the list). */
  awardOverrides: Record<number, string>;
  /** Name typed by hand, by rank. */
  nameOverrides: Record<number, string>;
  /** People left out (unchecked), by rank: they get no diploma and no slide. */
  excluded: Record<number, true>;
  /** Rank of the person shown in the preview. */
  preview: number;
  /** The presentation the winner slides were last added to, to update them again. */
  slidesTarget: Presentation | null;
  error: string | null;
}

export const useStore = create<State>(() => ({
  rows: null,
  source: "",
  hasHeader: false,
  mapping: EMPTY_MAPPING,
  awardOverrides: {},
  nameOverrides: {},
  excluded: {},
  preview: 0,
  slidesTarget: null,
  error: null,
}));

const set = useStore.setState;

/** Changes which rows or columns are read: the manual changes no longer match the people. */
function setData(data: Partial<State>) {
  set({ ...data, awardOverrides: {}, nameOverrides: {}, excluded: {}, preview: 0 });
}

function loadRows(rows: Rows, source: string) {
  const hasHeader = detectHeader(rows);
  setData({ rows, source, hasHeader, mapping: autoMap(rows, hasHeader), error: null });
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function loadText(text: string, source: string) {
  try {
    loadRows(parseTable(text), source);
  } catch (e) {
    set({ error: `Error loading data: ${message(e)}` });
  }
}

export async function loadFile(file: File) {
  try {
    loadRows(await readFile(file), file.name);
  } catch (e) {
    set({ error: `Error loading ${file.name}: ${message(e)}` });
  }
}

export function setHasHeader(hasHeader: boolean) {
  const { rows } = useStore.getState();
  setData(rows ? { hasHeader, mapping: autoMap(rows, hasHeader) } : { hasHeader });
}

export const setMapping = (mapping: Mapping) => setData({ mapping });
export const setError = (error: string | null) => set({ error });
export const setPreview = (preview: number) => set({ preview });
export const setSlidesTarget = (slidesTarget: Presentation | null) => set({ slidesTarget });

export function setAward(rank: number, award: string | null) {
  set((s) => {
    const awardOverrides = { ...s.awardOverrides };
    if (award === null) delete awardOverrides[rank];
    else awardOverrides[rank] = award;
    return { awardOverrides };
  });
}

export function setName(rank: number, name: string | null) {
  set((s) => {
    const nameOverrides = { ...s.nameOverrides };
    if (name === null) delete nameOverrides[rank];
    else nameOverrides[rank] = name;
    return { nameOverrides };
  });
}

/** Includes or leaves out the people at `ranks`. */
export function setIncluded(ranks: number[], included: boolean) {
  set((s) => {
    const excluded = { ...s.excluded };
    for (const rank of ranks) {
      if (included) delete excluded[rank];
      else excluded[rank] = true;
    }
    return { excluded };
  });
}

export const clearAwardOverrides = () => set({ awardOverrides: {} });
