/** Align and distribute boxes on the page (mm), for the Designer's Align panel. */

export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** A new position for one box along one axis. */
export interface Move {
  id: string;
  axis: "x" | "y";
  value: number;
}

export type AlignKind = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type Axis = "horizontal" | "vertical";
/** "selection": the outer boxes stay put; "page": equal gaps up to the page edges too. */
export type DistributeWithin = "selection" | "page";

const round = (n: number) => Math.round(n * 100) / 100;

const geometry = (axis: "x" | "y") =>
  axis === "x"
    ? { pos: (b: Box) => b.x, size: (b: Box) => b.width, page: (p: Size) => p.width }
    : { pos: (b: Box) => b.y, size: (b: Box) => b.height, page: (p: Size) => p.height };

/**
 * Same as pdfme's own Align buttons: a single box aligns to the page, several
 * boxes align to the edges (or center) of the selection.
 */
export function align(boxes: Box[], kind: AlignKind, page: Size): Move[] {
  if (boxes.length === 0) return [];
  const axis = kind === "left" || kind === "center" || kind === "right" ? "x" : "y";
  const g = geometry(axis);
  const start = boxes.length === 1 ? 0 : Math.min(...boxes.map(g.pos));
  const end = boxes.length === 1 ? g.page(page) : Math.max(...boxes.map((b) => g.pos(b) + g.size(b)));
  const place = (b: Box) => {
    if (kind === "center" || kind === "middle") return (start + end - g.size(b)) / 2;
    if (kind === "right" || kind === "bottom") return end - g.size(b);
    return start;
  };
  return boxes.map((b) => ({ id: b.id, axis, value: round(place(b)) }));
}

/** Least boxes each kind of distribution needs to do something. */
export const MIN_TO_DISTRIBUTE: Record<DistributeWithin, number> = { selection: 3, page: 1 };

/**
 * Equal gaps between the boxes, in the order they sit on the page (not the
 * order they were created, unlike pdfme's own buttons).
 */
export function distribute(boxes: Box[], direction: Axis, within: DistributeWithin, page: Size): Move[] {
  if (boxes.length < MIN_TO_DISTRIBUTE[within]) return [];
  const axis: Move["axis"] = direction === "horizontal" ? "x" : "y";
  const g = geometry(axis);
  const sorted = [...boxes].sort((a, b) => g.pos(a) - g.pos(b) || g.size(a) - g.size(b));
  const total = sorted.reduce((sum, b) => sum + g.size(b), 0);
  let next: number;
  let gap: number;
  if (within === "page") {
    gap = (g.page(page) - total) / (sorted.length + 1);
    next = gap;
  } else {
    next = Math.min(...sorted.map(g.pos));
    const end = Math.max(...sorted.map((b) => g.pos(b) + g.size(b)));
    gap = (end - next - total) / (sorted.length - 1);
  }
  return sorted.map((b) => {
    const move = { id: b.id, axis, value: round(next) };
    next += g.size(b) + gap;
    return move;
  });
}
