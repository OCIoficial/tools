import { Alert, Anchor, Button, Checkbox, Group, NumberInput, ScrollArea, Table, Text, TextInput } from "@mantine/core";
import { IconPresentation, IconRefresh } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { AuthError, presentationUrl, useGoogleSlides, type Presentation, type SlidesResult } from "../google/index.ts";
import { templateColor } from "../lib/awards";
import {
  announceOrder,
  categorySettings,
  HEADER_BOX,
  HEADER_COLOR,
  planSlides,
  SEPARATOR_BOX,
  SEPARATOR_COLOR,
  SEPARATOR_EMOJI_SIZE,
  SEPARATOR_SIZE,
  separatorLines,
  slideTitle,
  TITLE_BOX,
  TITLE_FONT,
  TITLE_SIZE,
  winnerBoxes,
  type Box,
  type PlannedSlide,
} from "../lib/slides";
import { setSlideCategory, setSlideColumns, useSettings } from "../settings";
import { setError, setSlidesTarget, useStore } from "../store";
import type { Person } from "./AwardsTable";
import classes from "./SlidesPanel.module.css";

interface Props {
  people: Person[];
  /** The spreadsheet row of each person, by rank. */
  rows: string[][];
  templates: { id: string; name: string }[];
  /** Headers of the spreadsheet. */
  columns: string[];
  /** Columns already used for the names. */
  nameColumns: number[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Panel to add the slides that announce the winners to a Google Slides presentation. */
export function SlidesPanel({ people, rows, templates, columns, nameColumns }: Props) {
  const saved = useSettings((s) => s.slides);
  const target = useStore((s) => s.slidesTarget);
  const google = useGoogleSlides();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(SlidesResult & { presentation: Presentation }) | null>(null);

  const names = useMemo(() => new Map(templates.map((t) => [t.id, t.name])), [templates]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of people) m.set(p.template, (m.get(p.template) ?? 0) + 1);
    return m;
  }, [people]);
  const categories = announceOrder(templates.map((t) => t.id)).filter((id) => counts.has(id));

  // Columns other than the names, by header; a chosen one that is no longer there is ignored.
  const extraColumns = useMemo(
    () => columns.map((name, index) => ({ name, index })).filter((c) => !nameColumns.includes(c.index)),
    [columns, nameColumns],
  );
  const chosen = useMemo(() => extraColumns.filter((c) => saved.columns.includes(c.name)), [extraColumns, saved.columns]);

  const slides = useMemo(
    () =>
      planSlides(
        people.map((p) => ({ name: p.name, template: p.template, details: chosen.map((c) => rows[p.rank]?.[c.index] ?? "") })),
        templates,
        saved,
      ),
    [people, rows, templates, saved, chosen],
  );

  const generate = async (presentation: Presentation | null) => {
    setError(null);
    setResult(null);
    try {
      const chosenPresentation = presentation ?? (await google.choose());
      if (!chosenPresentation) return;
      setSlidesTarget(chosenPresentation);
      setBusy(true);
      const added = await google.add(chosenPresentation, slides);
      setResult({ ...added, presentation: chosenPresentation });
    } catch (e) {
      setError(e instanceof AuthError ? e.message : `Could not add the slides: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const link = (p: Presentation) => (
    <Anchor href={presentationUrl(p)} target="_blank" rel="noreferrer" inherit>
      {p.name}
    </Anchor>
  );

  return (
    <>
      <Text size="sm" c="dimmed" mb="sm">
        Slides to project the winners at the ceremony, added at the end of a Google Slides presentation with its
        background and colors. They go from the lowest award to the highest and, within each one, from the lowest ranking to the best.
      </Text>

      <ScrollArea>
        <Table fz="sm" verticalSpacing={4} className={classes.table}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={40}>
                <span className={classes.visuallyHidden}>Include</span>
              </Table.Th>
              <Table.Th>Template</Table.Th>
              <Table.Th>Separator slide</Table.Th>
              <Table.Th>Title on the slides</Table.Th>
              <Table.Th w={110}>Per slide</Table.Th>
              <Table.Th w={150}>Slides</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {categories.map((id) => {
              const settings = categorySettings(id, names.get(id) ?? "", saved);
              const n = counts.get(id) ?? 0;
              const name = names.get(id);
              return (
                <Table.Tr key={id} className={settings.include ? undefined : classes.excluded}>
                  <Table.Td>
                    <Checkbox
                      aria-label={`Include ${name}`}
                      checked={settings.include}
                      onChange={(e) => setSlideCategory(id, { include: e.currentTarget.checked })}
                    />
                  </Table.Td>
                  <Table.Td>
                    <Group gap={8} wrap="nowrap">
                      <span className={classes.dot} style={{ background: `var(--mantine-color-${templateColor(id)}-5)` }} />
                      {name}
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    <TextInput
                      size="xs"
                      aria-label={`Separator slide before ${name}`}
                      placeholder="None"
                      value={settings.separator}
                      disabled={!settings.include}
                      onChange={(e) => setSlideCategory(id, { separator: e.currentTarget.value })}
                    />
                  </Table.Td>
                  <Table.Td>
                    <TextInput
                      size="xs"
                      aria-label={`Title of the slides of ${name}`}
                      value={settings.title}
                      disabled={!settings.include}
                      onChange={(e) => setSlideCategory(id, { title: e.currentTarget.value })}
                    />
                  </Table.Td>
                  <Table.Td>
                    <NumberInput
                      size="xs"
                      aria-label={`People per slide of ${name}`}
                      value={settings.perSlide}
                      min={1}
                      max={15}
                      allowDecimal={false}
                      allowNegative={false}
                      disabled={!settings.include}
                      onChange={(v) => setSlideCategory(id, { perSlide: Math.min(15, Math.max(1, Math.floor(Number(v) || 1))) })}
                    />
                  </Table.Td>
                  <Table.Td c="dimmed">
                    {settings.include
                      ? `${plural(n, "person", "people")} → ${Math.ceil(n / settings.perSlide) + (settings.separator.trim() ? 1 : 0)}`
                      : "Excluded"}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </ScrollArea>

      {extraColumns.length > 0 && (
        <Checkbox.Group
          mt="md"
          label="Under each name"
          description="Other columns of the spreadsheet, shown in a second line (e.g. the school)."
          value={chosen.map((c) => c.name)}
          // Keep the order of the spreadsheet.
          onChange={(v) => setSlideColumns(extraColumns.filter((c) => v.includes(c.name)).map((c) => c.name))}
        >
          <Group gap="md" mt={6}>
            {extraColumns.map((c) => (
              <Checkbox key={c.index} value={c.name} label={c.name} />
            ))}
          </Group>
        </Checkbox.Group>
      )}

      {slides.length > 0 && (
        <>
          <Text size="sm" fw={500} mt="md" mb={6}>
            Preview ({plural(slides.length, "slide", "slides")}; the background and colors come from the presentation)
          </Text>
          <ScrollArea.Autosize mah={420}>
            <div className={classes.thumbs}>
              {slides.map((s, i) => (
                <SlideThumb key={i} slide={s} />
              ))}
            </div>
          </ScrollArea.Autosize>
        </>
      )}

      <Group mt="md" gap="sm">
        {!google.available ? (
          <Text size="sm" c="dimmed">
            The Google sign-in is not configured on this site, so the slides can't be added.
          </Text>
        ) : !google.signedIn ? (
          <Button leftSection={<IconPresentation size={16} />} loading={google.connecting} onClick={() => void google.signIn()}>
            Sign in with Google to add the slides
          </Button>
        ) : target ? (
          <>
            <Button
              leftSection={<IconRefresh size={16} />}
              loading={busy}
              disabled={slides.length === 0}
              onClick={() => void generate(target)}
            >
              Update the slides in “{target.name}”
            </Button>
            <Button variant="default" disabled={busy || slides.length === 0} onClick={() => void generate(null)}>
              Another presentation…
            </Button>
          </>
        ) : (
          <Button
            leftSection={<IconPresentation size={16} />}
            loading={busy}
            disabled={slides.length === 0}
            onClick={() => void generate(null)}
          >
            Add to a presentation…
          </Button>
        )}
      </Group>
      {google.available && (
        <Text size="xs" c="dimmed" mt={6}>
          Generating again replaces the slides added before by Diplomator; the other slides are not touched.
        </Text>
      )}

      {result && (
        <Alert color="green" mt="md" withCloseButton onClose={() => setResult(null)} role="status">
          Added {plural(result.added, "slide", "slides")} at the end of {link(result.presentation)}: slides{" "}
          {result.first}–{result.total} of {result.total}
          {result.removed > 0 && <> (and deleted the {plural(result.removed, "slide", "slides")} added before)</>}.
        </Alert>
      )}
    </>
  );
}

const rgb = (c: { red: number; green: number; blue: number }) => `rgb(${c.red * 255} ${c.green * 255} ${c.blue * 255})`;
const box = (b: Box) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });
/** Font size as a fraction of the page height, for a 16:9 thumbnail (in container width units). */
const size = (fraction: number) => `${fraction * 100 * (9 / 16)}cqw`;

const titleFont = `${TITLE_FONT}, "Arial Narrow", sans-serif`;

function SlideThumb({ slide }: { slide: PlannedSlide }) {
  if (slide.kind === "separator") {
    const lines = separatorLines(slide.title);
    return (
      <div className={classes.thumb} style={{ background: rgb(SEPARATOR_COLOR) }} aria-label={slide.title}>
        <div className={classes.text} style={{ ...box(SEPARATOR_BOX), fontFamily: titleFont }}>
          {lines.text && <div style={{ fontSize: size(SEPARATOR_SIZE), fontWeight: 700 }}>{lines.text}</div>}
          {lines.emoji && <div style={{ fontSize: size(SEPARATOR_EMOJI_SIZE) }}>{lines.emoji}</div>}
        </div>
      </div>
    );
  }
  const boxes = winnerBoxes(slide.winners.length);
  return (
    <div className={classes.thumb} aria-label={`${slide.title}: ${slide.winners.map((w) => w.name).join(", ")}`}>
      <div className={classes.shape} style={{ ...box(HEADER_BOX), background: rgb(HEADER_COLOR) }} />
      <div
        className={classes.title}
        style={{ ...box(TITLE_BOX), fontSize: size(TITLE_SIZE), fontFamily: titleFont }}
      >
        {slideTitle(slide.title)}
      </div>
      {slide.winners.map((w, i) => (
        <div key={i} className={classes.text} style={box(boxes[i])}>
          <div style={{ fontSize: size(boxes[i].nameSize), fontWeight: 700 }}>{w.name}</div>
          {w.detail && <div style={{ fontSize: size(boxes[i].detailSize) }}>{w.detail}</div>}
        </div>
      ))}
    </div>
  );
}
