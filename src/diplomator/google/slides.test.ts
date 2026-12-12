import { describe, expect, it } from "vitest";
import { DEFAULT_SLIDES, planSlides } from "../lib/slides";
import { blankLayout, GENERATED_PREFIX, slideRequests } from "./slides";

const TEMPLATES = [
  { id: "gold", name: "Oro" },
  { id: "participation", name: "Participación" },
];

const person = (name: string, template: string, details: string[] = []) => ({ name, template, details });

describe("slide requests", () => {
  const page = { width: 9144000, height: 5143500 };

  it("creates marked slides on the given layout, with a gray band", () => {
    const slides = planSlides([person("Ana", "gold", ["Liceo A"])], TEMPLATES, DEFAULT_SLIDES).filter(
      (s) => s.kind === "winners",
    );
    const requests = slideRequests(slides, page, "layout1", "run") as Record<string, any>[];
    const create = requests[0].createSlide;
    expect(create.objectId.startsWith(GENERATED_PREFIX)).toBe(true);
    expect(create.slideLayoutReference).toEqual({ layoutId: "layout1" });
    const texts = requests.filter((r) => r.insertText).map((r) => r.insertText.text);
    expect(texts).toEqual(["🥇 MEDALLA DE ORO", "Ana\nLiceo A"]);
    const shapes = requests.filter((r) => r.updateShapeProperties?.shapeProperties.outline);
    expect(shapes.map((r) => r.updateShapeProperties.objectId.slice(-2))).toEqual(["_h"]);
    expect(shapes[0].updateShapeProperties.shapeProperties.shapeBackgroundFill.solidFill.color.rgbColor).toBeDefined();
    const title = requests.find((r) => r.updateParagraphStyle?.objectId.endsWith("_t"));
    expect(title?.updateParagraphStyle.style.alignment).toBe("START");
    // Ids are unique and valid for the Slides API.
    const ids = requests.flatMap((r) => [r.createSlide?.objectId, r.createShape?.objectId]).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-zA-Z0-9_][a-zA-Z0-9_\-:]{4,49}$/);
  });

  it("makes the separator a gray page with the text and the emoji below", () => {
    const slides = planSlides([person("Ana", "gold")], TEMPLATES, DEFAULT_SLIDES);
    const requests = slideRequests(slides, page, "l", "run") as Record<string, any>[];
    expect(requests.filter((r) => r.createSlide)).toHaveLength(2);
    expect(requests.find((r) => r.updatePageProperties)?.updatePageProperties.objectId).toMatch(/_0$/);
    expect(requests.filter((r) => r.insertText).map((r) => r.insertText.text)).toEqual(["MEDALLAS DE ORO\n🥇", "🥇 MEDALLA DE ORO", "Ana"]);
  });

  it("styles the name and the detail separately", () => {
    const slides = planSlides([person("Ñandú Pérez", "participation", ["Liceo"])], TEMPLATES, DEFAULT_SLIDES).filter(
      (s) => s.kind === "winners",
    );
    const requests = slideRequests(slides, page, "l", "run") as Record<string, any>[];
    const ranges = requests
      .filter((r) => r.updateTextStyle?.objectId.endsWith("_w0"))
      .map((r) => [r.updateTextStyle.textRange.startIndex, r.updateTextStyle.textRange.endIndex, r.updateTextStyle.style.bold]);
    expect(ranges).toEqual([
      [0, 11, true],
      [12, 17, false],
    ]);
  });
});

describe("blankLayout", () => {
  const layouts = [
    { objectId: "a-title", layoutProperties: { name: "TITLE", masterObjectId: "a" }, pageElements: [{}, {}] },
    { objectId: "a-blank", layoutProperties: { name: "BLANK", masterObjectId: "a" }, pageElements: [] },
    { objectId: "b-title", layoutProperties: { name: "TITLE", masterObjectId: "b" }, pageElements: [{}] },
    { objectId: "b-custom", layoutProperties: { name: "CUSTOM", displayName: "En blanco", masterObjectId: "b" } },
  ];
  const pageSize = { width: {}, height: {} };

  it("uses the blank layout of the master of the last own slide", () => {
    const slides = [
      { objectId: "s1", slideProperties: { masterObjectId: "a" } },
      { objectId: "s2", slideProperties: { masterObjectId: "b" } },
      { objectId: `${GENERATED_PREFIX}x_0`, slideProperties: { masterObjectId: "a" } },
    ];
    expect(blankLayout({ pageSize, slides, layouts })).toBe("b-custom");
    expect(blankLayout({ pageSize, slides: slides.slice(0, 1), layouts })).toBe("a-blank");
  });

  it("falls back to the layout with the fewest boxes", () => {
    expect(blankLayout({ pageSize, slides: [], layouts: [layouts[0], layouts[2]] })).toBe("b-title");
  });
});
