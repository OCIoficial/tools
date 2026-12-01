import type { Plugin, PropPanelWidgetProps, Schema } from "@pdfme/common";
import { align, distribute, MIN_TO_DISTRIBUTE, type AlignKind, type Axis, type Box, type DistributeWithin, type Move } from "./arrange";
import { plugins } from "./pdfme";
import { PAGE } from "./templates";
import classes from "./designerPlugins.module.css";

/*
 * pdfme lays out the right panel as its own fields followed by the plugin's.
 * A plugin field named like one of pdfme's replaces it in place, so every
 * plugin gets an Align field that draws pdfme's six align buttons plus a
 * Distribute row, and hides "Editable" and "Required": every box of a diploma
 * is fixed (see pdfmeTemplate), there are no fields to fill in.
 */

// Lucide icons (ISC), the set pdfme uses for its own buttons.
const ICONS = {
  left: '<rect width="9" height="6" x="6" y="14" rx="2"/><rect width="16" height="6" x="6" y="4" rx="2"/><path d="M2 2v20"/>',
  center:
    '<path d="M12 2v20"/><path d="M8 10H4a2 2 0 0 1-2-2V6c0-1.1.9-2 2-2h4"/><path d="M16 10h4a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-4"/><path d="M8 20H7a2 2 0 0 1-2-2v-2c0-1.1.9-2 2-2h1"/><path d="M16 14h1a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-1"/>',
  right: '<rect width="16" height="6" x="2" y="4" rx="2"/><rect width="9" height="6" x="9" y="14" rx="2"/><path d="M22 22V2"/>',
  top: '<rect width="6" height="16" x="4" y="6" rx="2"/><rect width="6" height="9" x="14" y="6" rx="2"/><path d="M22 2H2"/>',
  middle:
    '<path d="M2 12h20"/><path d="M10 16v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4"/><path d="M10 8V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v4"/><path d="M20 16v1a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-1"/><path d="M14 8V7c0-1.1.9-2 2-2h2a2 2 0 0 1 2 2v1"/>',
  bottom: '<rect width="6" height="16" x="4" y="2" rx="2"/><rect width="6" height="9" x="14" y="9" rx="2"/><path d="M22 22H2"/>',
  // align-*-space-between: the outer boxes against the edges.
  horizontalSelection: '<rect width="6" height="14" x="3" y="5" rx="2"/><rect width="6" height="10" x="15" y="7" rx="2"/><path d="M3 2v20"/><path d="M21 2v20"/>',
  verticalSelection: '<rect width="14" height="6" x="5" y="15" rx="2"/><rect width="10" height="6" x="7" y="3" rx="2"/><path d="M2 21h20"/><path d="M2 3h20"/>',
  // align-*-space-around: gaps up to the edges too.
  horizontalPage: '<rect width="6" height="10" x="9" y="7" rx="2"/><path d="M4 22V2"/><path d="M20 22V2"/>',
  verticalPage: '<rect width="10" height="6" x="7" y="9" rx="2"/><path d="M22 20H2"/><path d="M22 4H2"/>',
};

const ALIGN_BUTTONS: { kind: AlignKind; label: string }[] = [
  { kind: "left", label: "Align left" },
  { kind: "center", label: "Align horizontal centers" },
  { kind: "right", label: "Align right" },
  { kind: "top", label: "Align top" },
  { kind: "middle", label: "Align vertical centers" },
  { kind: "bottom", label: "Align bottom" },
];

const DISTRIBUTE_GROUPS: { within: DistributeWithin; buttons: { direction: Axis; icon: keyof typeof ICONS; label: string }[] }[] = [
  {
    within: "selection",
    buttons: [
      { direction: "horizontal", icon: "horizontalSelection", label: "Distribute horizontally (select 3 or more)" },
      { direction: "vertical", icon: "verticalSelection", label: "Distribute vertically (select 3 or more)" },
    ],
  },
  {
    within: "page",
    buttons: [
      { direction: "horizontal", icon: "horizontalPage", label: "Distribute horizontally across the page" },
      { direction: "vertical", icon: "verticalPage", label: "Distribute vertically across the page" },
    ],
  },
];

function button(icon: string, label: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = classes.button;
  b.title = label;
  b.setAttribute("aria-label", label);
  b.disabled = disabled;
  b.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`;
  b.addEventListener("click", onClick);
  return b;
}

function element(tag: string, className: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  return e;
}

function arrangeWidget({ rootElement, activeElements, schemas, changeSchemas, theme, i18n }: PropPanelWidgetProps) {
  const ids = new Set(activeElements.map((e) => e.id));
  const boxes: Box[] = schemas
    .filter((s) => ids.has(s.id))
    .map((s) => ({ id: s.id, x: s.position.x, y: s.position.y, width: s.width, height: s.height }));
  const apply = (moves: Move[]) => {
    if (moves.length) changeSchemas(moves.map((m) => ({ key: `position.${m.axis}`, value: m.value, schemaId: m.id })));
  };

  const root = element("div", classes.root);
  root.style.setProperty("--primary", theme.colorPrimary);

  root.append(element("div", classes.label, i18n("align")));
  const alignGroup = element("div", classes.group);
  for (const { kind, label } of ALIGN_BUTTONS) alignGroup.append(button(ICONS[kind], label, boxes.length === 0, () => apply(align(boxes, kind, PAGE))));
  root.append(alignGroup);

  root.append(element("div", classes.label, "Distribute"));
  const row = element("div", classes.row);
  for (const { within, buttons } of DISTRIBUTE_GROUPS) {
    const group = element("div", classes.group);
    for (const { direction, icon, label } of buttons) {
      group.append(button(ICONS[icon], label, boxes.length < MIN_TO_DISTRIBUTE[within], () => apply(distribute(boxes, direction, within, PAGE))));
    }
    row.append(group);
  }
  root.append(row);
  rootElement.append(root);
}

const ARRANGE_WIDGET = "DiplomatorArrange";

function withPanel(plugin: Plugin): Plugin {
  const { schema, widgets } = plugin.propPanel;
  return {
    ...plugin,
    propPanel: {
      ...plugin.propPanel,
      schema: (props) => ({
        ...(typeof schema === "function" ? schema(props) : schema),
        editable: { type: "boolean", hidden: true },
        required: { type: "boolean", hidden: true },
        align: { type: "void", widget: ARRANGE_WIDGET },
      }),
      widgets: { ...widgets, [ARRANGE_WIDGET]: arrangeWidget },
    },
  };
}

/** The plugins for the Designer: the same as for generating, with the right panel adjusted. */
export const designerPlugins = Object.fromEntries(Object.entries(plugins).map(([name, p]) => [name, withPanel(p as Plugin<Schema>)]));
