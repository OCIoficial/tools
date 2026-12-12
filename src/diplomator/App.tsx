import {
  Alert,
  Anchor,
  AppShell,
  Button,
  Center,
  Checkbox,
  Container,
  Grid,
  Group,
  Loader,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import { IconDownload, IconFileZip, IconPencil, IconPrinter } from "@tabler/icons-react";
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppProps } from "../apps.ts";
import { AppHeader } from "../shared/AppHeader.tsx";
import { Link } from "../shared/Link.tsx";
import classes from "./App.module.css";
import { AwardsTable, type Person } from "./components/AwardsTable";
import { ColumnMapper } from "./components/ColumnMapper";
import { InputPanel } from "./components/InputPanel";
import { OutdatedAlert } from "./components/OutdatedAlert";
import { Preview } from "./components/Preview";
import { SlidesPanel } from "./components/SlidesPanel";
import { assignTemplates } from "./lib/awards";
import { FIELDS } from "./lib/fields";
import { formatName, pdfFileNames, safeFileName } from "./lib/names";
import type { DiplomaGroup } from "./lib/pdfme";
import { columnNames, dataRows, namedRows } from "./lib/table";
import type { Variables } from "./lib/templates";
import { setCounts, setEvent, useSettings } from "./settings";
import {
  clearAwardOverrides,
  loadFile,
  loadText,
  setAward,
  setError,
  setHasHeader,
  setIncluded,
  setMapping,
  setName,
  setPreview,
  useStore,
} from "./store";

// The Designer (pdfme + antd) is loaded only on its own page.
const TemplatesPage = lazy(() => import("./TemplatesPage"));

const SAMPLE_NAME = "Nombre Apellido Apellido";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: "application/pdf" });

/** A numbered step of the page. */
function Step({ num, title, children, right }: { num: number; title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="lg" component="section">
      <Group gap="sm" mb="md" justify="space-between">
        <Group gap="sm" wrap="nowrap">
          <ThemeIcon radius="xl" size={28}>
            <Text size="sm" fw={700} span>
              {num}
            </Text>
          </ThemeIcon>
          <Title order={2} size="h4">
            {title}
          </Title>
        </Group>
        {right}
      </Group>
      {children}
    </Paper>
  );
}

export default function Diplomator({ subpath }: AppProps) {
  if (subpath === "templates") {
    return (
      <Suspense
        fallback={
          <Center h="100vh">
            <Loader />
          </Center>
        }
      >
        <TemplatesPage />
      </Suspense>
    );
  }
  return <MainPage />;
}

function MainPage() {
  const rows = useStore((s) => s.rows);
  const source = useStore((s) => s.source);
  const hasHeader = useStore((s) => s.hasHeader);
  const mapping = useStore((s) => s.mapping);
  const awardOverrides = useStore((s) => s.awardOverrides);
  const nameOverrides = useStore((s) => s.nameOverrides);
  const excluded = useStore((s) => s.excluded);
  const preview = useStore((s) => s.preview);
  const error = useStore((s) => s.error);
  const templates = useSettings((s) => s.templates);
  const common = useSettings((s) => s.common);
  const event = useSettings((s) => s.event);
  const counts = useSettings((s) => s.counts);
  const saveError = useSettings((s) => s.saveError);
  const [busy, setBusy] = useState<"print" | "zip" | null>(null);

  // Warm up the PDF libraries and fonts while the user loads the data.
  useEffect(() => {
    void import("./lib/pdfme").then((m) => m.loadFonts()).catch(() => {});
  }, []);

  // Paste anywhere on the page (outside of form fields) loads the data.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const text = e.clipboardData?.getData("text/plain");
      if (text?.trim()) {
        e.preventDefault();
        loadText(text, "pasted text");
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const byId = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const columns = useMemo(() => (rows ? columnNames(rows, hasHeader) : []), [rows, hasHeader]);
  const body = useMemo(() => (rows ? dataRows(rows, hasHeader) : []), [rows, hasHeader]);
  const samples = useMemo(
    () =>
      columns.map((_, i) =>
        body
          .map((r) => r[i]?.trim() ?? "")
          .filter(Boolean)
          .slice(0, 3),
      ),
    [columns, body],
  );
  const mapped = mapping.firstName !== null || mapping.lastName !== null;
  const named = useMemo(() => (mapped ? namedRows(body, mapping) : []), [mapped, body, mapping]);
  const names = useMemo(() => named.map((r) => formatName(r.name)), [named]);
  const personRows = useMemo(() => named.map((r) => r.row), [named]);
  const nameColumns = useMemo(
    () => [mapping.firstName, mapping.lastName].filter((i): i is number => i !== null),
    [mapping],
  );
  const people = useMemo<Person[]>(() => {
    const assigned = assignTemplates(names.length, counts, awardOverrides, (id) => byId.has(id), excluded);
    return names.map((autoName, rank) => ({
      rank,
      autoName,
      name: nameOverrides[rank] ?? autoName,
      included: assigned[rank] !== null,
      template: assigned[rank] ?? "",
      nameEdited: rank in nameOverrides,
      templateEdited: assigned[rank] === awardOverrides[rank],
    }));
  }, [names, counts, awardOverrides, nameOverrides, byId, excluded]);
  /** The people who get a diploma and a slide. */
  const included = useMemo(() => people.filter((p) => p.included), [people]);

  // Without data, the preview shows a sample diploma of each template. `preview` is the rank of
  // the person, or the index of the sample.
  const previewOptions = useMemo(
    () =>
      included.length > 0
        ? included.map((p) => ({
            rank: p.rank,
            name: p.name,
            template: p.template,
            label: `${p.rank + 1}. ${p.name} — ${byId.get(p.template)?.name}`,
          }))
        : templates.map((t, i) => ({ rank: i, name: SAMPLE_NAME, template: t.id, label: `Sample — ${t.name}` })),
    [included, templates, byId],
  );
  const previewIndex = Math.max(
    0,
    included.length > 0
      ? (() => {
          // The person, or the next one included if they were left out.
          const i = previewOptions.findIndex((o) => o.rank >= preview);
          return i === -1 ? previewOptions.length - 1 : i;
        })()
      : Math.min(preview, previewOptions.length - 1),
  );
  const previewItem = previewOptions[previewIndex];
  const previewName = previewItem.name;
  const previewVariables = useMemo<Variables>(() => ({ ...event, name: previewName }), [event, previewName]);
  const previewTemplate = byId.get(previewItem.template);

  // Print order: by template (in the order of the list of templates), then by rank.
  const ordered = useMemo(() => {
    const order = new Map(templates.map((t, i) => [t.id, i]));
    return [...included].sort((a, b) => (order.get(a.template) ?? 0) - (order.get(b.template) ?? 0) || a.rank - b.rank);
  }, [included, templates]);
  const emptyNames = included.filter((p) => !p.name.trim()).length;

  const run = async (kind: "print" | "zip") => {
    setBusy(kind);
    setError(null);
    try {
      const { renderDiplomas } = await import("./lib/pdfme");
      const title = `Diplomas ${event.event}`.trim();
      const schemasOf = (id: string) => byId.get(id)?.schemas ?? [];
      if (kind === "print") {
        const groups: DiplomaGroup[] = [];
        for (const p of ordered) {
          const last = groups[groups.length - 1];
          const page = { ...event, name: p.name };
          if (last && last.schemas === schemasOf(p.template)) last.pages.push(page);
          else groups.push({ schemas: schemasOf(p.template), pages: [page] });
        }
        downloadBlob(pdfBlob(await renderDiplomas(common.schemas, groups, title)), `${safeFileName(title)}.pdf`);
      } else {
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        const width = String(ordered.length).length;
        const files = pdfFileNames(
          ordered.map((p, i) => `${String(i + 1).padStart(width, "0")} ${byId.get(p.template)?.name} - ${p.name}`),
        );
        for (let i = 0; i < ordered.length; i++) {
          const p = ordered[i];
          const pdf = await renderDiplomas(
            common.schemas,
            [{ schemas: schemasOf(p.template), pages: [{ ...event, name: p.name }] }],
            p.name,
          );
          zip.file(files[i], pdf);
        }
        downloadBlob(await zip.generateAsync({ type: "blob" }), `${safeFileName(title)}.zip`);
      }
    } catch (e) {
      setError(`Error generating the diplomas: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const downloadPreview = async () => {
    const { renderDiplomas } = await import("./lib/pdfme");
    const schemas = previewTemplate?.schemas ?? [];
    const bytes = await renderDiplomas(common.schemas, [{ schemas, pages: [previewVariables] }], previewName);
    downloadBlob(pdfBlob(bytes), `${safeFileName(`${previewTemplate?.name} - ${previewName}`)}.pdf`);
  };

  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <AppHeader />
      </AppShell.Header>
      <AppShell.Main>
        <Container size="xl" px={0}>
          <Stack gap="md">
            <Text c="dimmed">
              Generate the medal and participation diplomas of the national final from the ranking. Everything runs in
              your browser.
            </Text>

            {error && (
              <Alert color="red" title="Something went wrong" withCloseButton onClose={() => setError(null)}>
                {error}
              </Alert>
            )}
            {saveError && (
              <Alert color="yellow" title="Changes are not being saved">
                The browser could not save the templates ({saveError}). They still work until you close the page; try
                smaller images.
              </Alert>
            )}
            <OutdatedAlert />

            <Step num={1} title="Load participants">
              {rows && (
                <Text size="sm" c="dimmed" mb="sm">
                  Loaded {body.length} {body.length === 1 ? "row" : "rows"} and {columns.length} columns from {source}.
                </Text>
              )}
              <InputPanel onFile={(file) => void loadFile(file)} onText={loadText} compact={rows !== null} />
            </Step>

            {rows && (
              <Step num={2} title="Match columns">
                <Checkbox
                  label="First row is a header"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.currentTarget.checked)}
                />
                <ColumnMapper
                  columns={columns}
                  samples={samples}
                  mapping={mapping}
                  required={FIELDS.map((f) => f.key)}
                  onChange={setMapping}
                />
                <Text size="sm" c="dimmed" mt="sm">
                  {mapped
                    ? "The names are the first names followed by the last names. Other columns are ignored."
                    : "Assign the column with the first names, the last names, or both."}
                </Text>
              </Step>
            )}

            {people.length > 0 && (
              <Step num={3} title="Templates">
                <AwardsTable
                  people={people}
                  templates={templates}
                  counts={counts}
                  preview={included.length > 0 ? previewItem.rank : -1}
                  onCounts={setCounts}
                  onIncluded={setIncluded}
                  onName={setName}
                  onTemplate={setAward}
                  onPreview={setPreview}
                  onClearTemplates={clearAwardOverrides}
                />
              </Step>
            )}

            <Step
              num={people.length > 0 ? 4 : rows ? 3 : 2}
              title="Diploma"
              right={
                <Button
                  component={Link}
                  to="diplomator/templates"
                  variant="default"
                  size="xs"
                  leftSection={<IconPencil size={14} />}
                >
                  Edit templates
                </Button>
              }
            >
              <Grid gap="md">
                <Grid.Col span={{ base: 12, md: 4 }}>
                  <Stack gap="sm">
                    <TextInput
                      label="Event"
                      description="{event} in the templates"
                      value={event.event}
                      onChange={(e) => setEvent({ event: e.currentTarget.value })}
                    />
                    <SimpleGrid cols={{ base: 1, xs: 2, md: 1 }} spacing="sm">
                      <TextInput
                        label="Place"
                        description="{place}"
                        value={event.place}
                        onChange={(e) => setEvent({ place: e.currentTarget.value })}
                      />
                      <TextInput
                        label="Date"
                        description="{eventDate}"
                        value={event.eventDate}
                        onChange={(e) => setEvent({ eventDate: e.currentTarget.value })}
                      />
                    </SimpleGrid>
                    <Text size="xs" c="dimmed">
                      They are written on the diplomas as they are here. Everything else (texts, logos, signatures) is
                      edited in the templates.
                    </Text>
                  </Stack>
                </Grid.Col>
                <Grid.Col span={{ base: 12, md: 8 }}>
                  <Group gap="sm" mb="sm" align="flex-end">
                    <Select
                      label="Preview"
                      className={classes.grow}
                      data={previewOptions.map((o, i) => ({ value: String(i), label: o.label }))}
                      value={String(previewIndex)}
                      onChange={(v) => v && setPreview(previewOptions[Number(v)].rank)}
                      allowDeselect={false}
                      searchable={included.length > 0}
                    />
                    <Button
                      variant="default"
                      leftSection={<IconDownload size={16} />}
                      onClick={() => void downloadPreview().catch((e: unknown) => setError(String(e)))}
                    >
                      This diploma
                    </Button>
                  </Group>
                  <Preview common={common.schemas} schemas={previewTemplate?.schemas ?? []} variables={previewVariables} />
                </Grid.Col>
              </Grid>
            </Step>

            {people.length > 0 && (
              <Step num={5} title="Download">
                <Text size="sm" c="dimmed" mb="sm">
                  {included.length} diplomas, ordered by template and ranking
                  {included.length < people.length && <> ({people.length - included.length} left out)</>}.
                </Text>
                {emptyNames > 0 && (
                  <Alert color="yellow" mb="sm">
                    {emptyNames} {emptyNames === 1 ? "diploma has" : "diplomas have"} an empty name.
                  </Alert>
                )}
                <div className={classes.downloads}>
                  <Button
                    leftSection={<IconPrinter size={16} />}
                    loading={busy === "print"}
                    disabled={busy !== null}
                    onClick={() => void run("print")}
                  >
                    One PDF to print
                  </Button>
                  <Button
                    variant="default"
                    leftSection={<IconFileZip size={16} />}
                    loading={busy === "zip"}
                    disabled={busy !== null}
                    onClick={() => void run("zip")}
                  >
                    One PDF per person (.zip)
                  </Button>
                </div>
              </Step>
            )}

            {people.length > 0 && (
              <Step num={6} title="Winner slides">
                <SlidesPanel
                  people={included}
                  rows={personRows}
                  templates={templates}
                  columns={columns}
                  nameColumns={nameColumns}
                />
              </Step>
            )}

            <Text size="sm" c="dimmed" ta="center">
              Your data never leaves this page, except the winners you add to Google Slides.{" "}
              <Anchor href="https://github.com/OCIoficial/tools/tree/main/src/diplomator" size="sm">
                Source
              </Anchor>
            </Text>
          </Stack>
        </Container>
      </AppShell.Main>
    </AppShell>
  );
}
