import { describe, expect, it } from "vitest";
import { align, distribute, type Box, type Move } from "./arrange";
import { assignTemplates, DEFAULT_COUNTS, templateByRank } from "./awards";
import { addLogo, addSigner } from "./layout";
import { formatName, pdfFileNames } from "./names";
import { autoMap, detectHeader, parseTable, rowNames } from "./table";
import {
  BUILTIN_IDS,
  defaultCommon,
  defaultTemplates,
  hashOf,
  isModified,
  legacyDefaultHash,
  migrateEvent,
  migrateSchemas,
  pdfmeTemplate,
} from "./templates";

describe("templates by ranking", () => {
  const all = () => true;
  it("gives 1 gold, 3 silver and 6 bronze by default, then participation", () => {
    const ids = assignTemplates(12, DEFAULT_COUNTS, {}, all);
    expect(ids.slice(0, 5)).toEqual(["gold", "silver", "silver", "silver", "bronze"]);
    expect(ids.filter((id) => id === "bronze")).toHaveLength(6);
    expect(ids.slice(10)).toEqual(["participation", "participation"]);
  });
  it("follows the counts and the manual changes", () => {
    expect(templateByRank(1, { gold: 2, silver: 0, bronze: 0 })).toBe("gold");
    expect(templateByRank(2, { gold: 2, silver: 0, bronze: 0 })).toBe("participation");
    expect(assignTemplates(4, { gold: 1, silver: 1, bronze: 1 }, { 2: "silver", 3: "honorable" }, all)).toEqual([
      "gold",
      "silver",
      "silver",
      "honorable",
    ]);
  });
  it("gives no template to the excluded people, and their medal to the next ones", () => {
    expect(assignTemplates(4, { gold: 1, silver: 1, bronze: 0 }, { 1: "honorable" }, all, { 0: true })).toEqual([
      null,
      "honorable",
      "silver",
      "participation",
    ]);
  });
  it("ignores manual changes to templates that no longer exist", () => {
    expect(assignTemplates(2, DEFAULT_COUNTS, { 1: "deleted" }, (id) => id !== "deleted")).toEqual(["gold", "silver"]);
  });
});

describe("names", () => {
  it("normalizes capitalization, keeping Spanish particles in lower case", () => {
    expect(formatName("  VALENTINA andrea   rojas DE LA fuente ")).toBe("Valentina Andrea Rojas de la Fuente");
    expect(formatName("de la cruz josé")).toBe("De la Cruz José");
    expect(formatName("o'higgins riquelme-soto")).toBe("O'Higgins Riquelme-Soto");
  });
  it("makes unique file names", () => {
    expect(pdfFileNames(["a/b", "a/b", "c"])).toEqual(["a_b.pdf", "a_b (2).pdf", "c.pdf"]);
  });
});

describe("table", () => {
  it("maps first and last names by header and joins them", () => {
    const rows = parseTable("Colegio,Nombres,Apellidos\nINBA,Ana María,Soto\nX,,\nY,Luis,");
    expect(detectHeader(rows)).toBe(true);
    const mapping = autoMap(rows, true);
    expect(mapping).toEqual({ firstName: 1, lastName: 2 });
    expect(rowNames(rows.slice(1), mapping)).toEqual(["Ana María Soto", "Luis"]);
  });
  it("takes the first two columns without a header", () => {
    const rows = parseTable("Ana\tSoto\t3\nLuis\tPérez\t4");
    expect(detectHeader(rows)).toBe(false);
    expect(autoMap(rows, false)).toEqual({ firstName: 0, lastName: 1 });
  });
});

describe("default templates", () => {
  it("has the five built-in templates, using the name variable", () => {
    const templates = defaultTemplates();
    expect(templates.map((t) => t.id)).toEqual([...BUILTIN_IDS]);
    for (const t of templates) {
      expect(t.schemas.some((s) => s.content === "{name}")).toBe(true);
      expect(isModified(t)).toBe(false);
    }
  });
  it("notices changes", () => {
    const [gold] = defaultTemplates();
    expect(isModified({ ...gold, schemas: [...gold.schemas, gold.schemas[0]] })).toBe(true);
    expect(hashOf({ a: 1 })).not.toBe(hashOf({ a: 2 }));
  });
  it("draws the common layer under the template, as fixed content", () => {
    const [gold] = defaultTemplates();
    const editable = gold.schemas.map((s) => ({ ...s, readOnly: false }));
    const template = pdfmeTemplate(defaultCommon().schemas, editable);
    expect(template.schemas[0].every((s) => s.readOnly)).toBe(true);
    expect((template.basePdf as { staticSchema: unknown[] }).staticSchema).toHaveLength(1);
  });
});

describe("common layer layout", () => {
  const image = { dataUrl: "data:image/png;base64,AA==", width: 400, height: 100 };

  it("centers one logo and spreads several from margin to margin", () => {
    const one = defaultCommon().schemas;
    expect(one[0].position.x + one[0].width / 2).toBeCloseTo(279.4 / 2, 1);
    const two = addLogo(one, image, "UTFSM");
    expect(two).toHaveLength(2);
    const [left, right] = [...two].sort((a, b) => a.position.x - b.position.x);
    expect(left.name).toBe("logo_oci");
    expect(left.position.x).toBeCloseTo(20, 1);
    expect(right.name).toBe("logo_utfsm");
    expect(addLogo(one, image, "logo-globo").at(-1)?.name).toBe("logo_globo");
    expect(right.position.x + right.width).toBeCloseTo(279.4 - 20, 1);
    expect(right.width / right.height).toBeCloseTo(4, 1);
  });

  it("adds signers as groups spread evenly across the width", () => {
    let schemas = addSigner([], { name: "Ana", role: "Directora", signature: image });
    expect(schemas.map((s) => s.name)).toEqual(["firma_1_imagen", "firma_1_linea", "firma_1_nombre", "firma_1_cargo"]);
    const line1 = schemas.find((s) => s.name === "firma_1_linea")!;
    expect(line1.position.x + line1.width / 2).toBeCloseTo(279.4 / 2, 1);
    schemas = addSigner(schemas, { name: "Luis", role: "", signature: null });
    const centers = ["firma_1_linea", "firma_2_linea"].map((n) => {
      const s = schemas.find((x) => x.name === n)!;
      return s.position.x + s.width / 2;
    });
    expect(centers[0]).toBeCloseTo(20 + 239.4 / 4, 1);
    expect(centers[1]).toBeCloseTo(20 + (3 * 239.4) / 4, 1);
    expect(schemas.find((s) => s.name === "firma_2_imagen")?.content).toBe("");
    expect(schemas.find((s) => s.name === "firma_2_cargo")?.content).toBe("Cargo");
  });
});

describe("old variable names", () => {
  const text = (name: string, content: string) => ({ name, type: "text", content, position: { x: 0, y: 0 }, width: 1, height: 1 });
  it("renames them in texts, also inside expressions", () => {
    const schemas = [
      text("a", "{nombre}"),
      text("b", "{lugar}, {fecha}"),
      text("c", "{ evento.toUpperCase() }"),
      text("d", "nombre {nombres} sin cambios"),
    ];
    expect(migrateSchemas(schemas).map((s) => s.content)).toEqual([
      "{name}",
      "{place}, {eventDate}",
      "{ event.toUpperCase() }",
      "nombre {nombres} sin cambios",
    ]);
    const unchanged = [text("x", "{name}")];
    expect(migrateSchemas(unchanged)[0]).toBe(unchanged[0]);
  });
  it("recognizes the defaults before the rename", () => {
    const [gold] = defaultTemplates();
    const old = gold.schemas.map((s) =>
      s.content === "{name}" ? { ...s, content: "{nombre}" } : s.content === "{event}" ? { ...s, content: "{evento}" } : s.content === "{place}, {eventDate}" ? { ...s, content: "{lugar}, {fecha}" } : s,
    );
    expect(legacyDefaultHash("gold")).toBe(hashOf(old));
    expect(hashOf(migrateSchemas(old))).toBe(gold.baseHash);
  });
  it("reads event texts saved with the old keys", () => {
    expect(migrateEvent({ evento: "Final", lugar: "VALPARAÍSO", fecha: "1 DE ENERO", otro: "x" })).toEqual({
      event: "Final",
      place: "VALPARAÍSO",
      eventDate: "1 DE ENERO",
    });
  });
});

describe("align and distribute", () => {
  const page = { width: 200, height: 100 };
  const box = (id: string, x: number, width: number, y = 0, height = 10): Box => ({ id, x, y, width, height });
  const xs = (moves: Move[]) => Object.fromEntries(moves.map((m) => [m.id, m.value]));

  it("aligns one box to the page and several to the selection", () => {
    expect(xs(align([box("a", 10, 20)], "center", page))).toEqual({ a: 90 });
    expect(xs(align([box("a", 10, 20), box("b", 50, 40)], "right", page))).toEqual({ a: 70, b: 50 });
  });

  it("distributes between the outer boxes in page order, not creation order", () => {
    // Created c, a, b but laid out a, b, c from left to right.
    const moves = distribute([box("c", 150, 30), box("a", 0, 10), box("b", 20, 20)], "horizontal", "selection", page);
    // Span 0..180, boxes take 60: two gaps of 60.
    expect(xs(moves)).toEqual({ a: 0, b: 70, c: 150 });
    expect(distribute([box("a", 0, 10), box("b", 20, 20)], "horizontal", "selection", page)).toEqual([]);
  });

  it("distributes across the page with gaps at the edges too", () => {
    expect(xs(distribute([box("a", 0, 20)], "horizontal", "page", page))).toEqual({ a: 90 });
    // Two signers of 80 on 200: three gaps of 13.33.
    expect(xs(distribute([box("b", 120, 80), box("a", 5, 80)], "horizontal", "page", page))).toEqual({ a: 13.33, b: 106.67 });
    const vertical = distribute([box("a", 0, 10, 0, 20), box("b", 0, 10, 5, 20)], "vertical", "page", page);
    expect(vertical).toEqual([
      { id: "a", axis: "y", value: 20 },
      { id: "b", axis: "y", value: 60 },
    ]);
  });
});
