import { describe, expect, it } from "vitest";
import { announceOrder, balancedGroups, categorySettings, DEFAULT_SLIDES, planSlides, winnerBoxes } from "./slides";

const TEMPLATES = [
  { id: "gold", name: "Oro" },
  { id: "silver", name: "Plata" },
  { id: "bronze", name: "Bronce" },
  { id: "honorable", name: "Mención" },
  { id: "participation", name: "Participación" },
  { id: "t-extra", name: "Premio especial" },
];

const person = (name: string, template: string, details: string[] = []) => ({ name, template, details });

describe("balancedGroups", () => {
  it("splits into the fewest even groups", () => {
    const sizes = (n: number, max: number) => balancedGroups(Array.from({ length: n }, (_, i) => i), max).map((g) => g.length);
    expect(sizes(7, 3)).toEqual([3, 2, 2]);
    expect(sizes(6, 3)).toEqual([3, 3]);
    expect(sizes(9, 4)).toEqual([3, 3, 3]);
    expect(sizes(10, 4)).toEqual([4, 3, 3]);
    expect(sizes(2, 1)).toEqual([1, 1]);
    expect(sizes(0, 3)).toEqual([]);
  });

  it("keeps the order", () => {
    expect(balancedGroups(["a", "b", "c", "d", "e"], 3)).toEqual([["a", "b", "c"], ["d", "e"]]);
  });
});

describe("announceOrder", () => {
  it("goes from the added templates to gold", () => {
    expect(announceOrder(TEMPLATES.map((t) => t.id))).toEqual(["t-extra", "participation", "honorable", "bronze", "silver", "gold"]);
  });
});

describe("categorySettings", () => {
  it("has defaults and keeps the changes", () => {
    expect(categorySettings("participation", "Participación", DEFAULT_SLIDES)).toEqual({
      include: true,
      perSlide: 4,
      title: "Participación",
    });
    expect(categorySettings("t-extra", "Premio especial", DEFAULT_SLIDES)).toEqual({
      include: true,
      perSlide: 3,
      title: "Premio especial",
    });
    const saved = { ...DEFAULT_SLIDES, categories: { gold: { title: "Oro" } } };
    expect(categorySettings("gold", "", saved)).toEqual({ include: true, perSlide: 1, title: "Oro" });
  });
});

describe("planSlides", () => {
  const people = [
    person("Ana", "gold", ["Liceo A", ""]),
    person("Bea", "silver"),
    person("Carla", "silver"),
    person("Dani", "bronze", ["Liceo B", "Biobío"]),
    person("Eli", "participation"),
  ];

  it("groups by category from the lowest award, in ranking order", () => {
    const slides = planSlides(people, TEMPLATES, DEFAULT_SLIDES);
    expect(slides.map((s) => [s.title, s.winners.map((w) => w.name)])).toEqual([
      ["Participación", ["Eli"]],
      ["🥉 Medalla de Bronce", ["Dani"]],
      ["🥈 Medalla de Plata", ["Bea"]],
      ["🥈 Medalla de Plata", ["Carla"]],
      ["🥇 Medalla de Oro", ["Ana"]],
    ]);
  });

  it("joins the non-empty details", () => {
    const slides = planSlides(people, TEMPLATES, DEFAULT_SLIDES);
    expect(slides[1].winners[0].detail).toBe("Liceo B · Biobío");
    expect(slides[4].winners[0].detail).toBe("Liceo A");
  });

  it("leaves out excluded categories", () => {
    const saved = { ...DEFAULT_SLIDES, categories: { participation: { include: false }, silver: { perSlide: 2 } } };
    expect(planSlides(people, TEMPLATES, saved).map((s) => s.templateId)).toEqual(["bronze", "silver", "gold"]);
  });
});

describe("winnerBoxes", () => {
  it("stays inside the page and centers the last row", () => {
    for (let n = 1; n <= 15; n++) {
      const boxes = winnerBoxes(n);
      expect(boxes).toHaveLength(n);
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(1);
        expect(b.y + b.h).toBeLessThanOrEqual(1);
      }
    }
    const five = winnerBoxes(5);
    expect(five[4].x + five[4].w / 2).toBeCloseTo(0.5);
  });
});
