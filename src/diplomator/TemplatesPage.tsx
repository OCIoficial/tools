import type { Schema } from "@pdfme/common";
import type { Designer } from "@pdfme/ui";
import {
  ActionIcon,
  Alert,
  AppShell,
  Badge,
  Button,
  Code,
  Divider,
  FileButton,
  Group,
  NavLink,
  Popover,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconCopy,
  IconDownload,
  IconHelp,
  IconLayersSubtract,
  IconPhotoPlus,
  IconPlus,
  IconRestore,
  IconTrash,
  IconUpload,
  IconUserPlus,
} from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { AppHeader } from "../shared/AppHeader.tsx";
import { Link } from "../shared/Link.tsx";
import { OutdatedAlert } from "./components/OutdatedAlert";
import { SignerModal } from "./components/SignerModal";
import { templateColor } from "./lib/awards";
import { IMAGE_ACCEPT, loadImageFile } from "./lib/images";
import { addLogo, addSigner, type SignerInfo } from "./lib/layout";
import {
  COMMON_ID,
  commonEditorTemplate,
  editorTemplate,
  isBuiltin,
  isModified,
  VARIABLE_NAMES,
} from "./lib/templates";
import {
  addTemplate,
  applyNewDefault,
  deleteTemplate,
  exportTemplates,
  importTemplates,
  renameTemplate,
  resetSettings,
  setSchemas,
  useSettings,
} from "./settings";
import classes from "./TemplatesPage.module.css";

/** The pdfme template the Designer edits for a tab: the common layer, or a template over it. */
function designerTemplate(id: string) {
  const { common, templates } = useSettings.getState();
  // pdfme may change the objects it is given: hand it copies.
  const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  if (id === COMMON_ID) return commonEditorTemplate(copy(common.schemas));
  const template = templates.find((t) => t.id === id);
  return editorTemplate(copy(common.schemas), copy(template?.schemas ?? []));
}

function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function HelpButton() {
  return (
    <Popover width={360} position="bottom-end" withArrow shadow="md">
      <Popover.Target>
        <ActionIcon variant="subtle" color="gray" aria-label="Help">
          <IconHelp size={18} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs" fz="sm">
          <Text size="sm">
            Drag boxes from the left bar onto the page, and edit the selected one on the right. Every box is printed
            as it is shown here.
          </Text>
          <Text size="sm">
            Texts can use the variables {VARIABLE_NAMES.map((v, i) => (
              <span key={v}>
                {i > 0 && ", "}
                <Code>{`{${v}}`}</Code>
              </span>
            ))}
            : the name of each person and the event, place and date written on the main page.
          </Text>
          <Text size="sm">
            Boxes snap to the page center and edges and to the other boxes while you drag them, also several at
            once. Shift-click or drag a rectangle to select several boxes. <b>Distribute</b> evens out the gaps between them
            (the outer ones stay put), or across the whole page: handy for a row of logos or signers.
          </Text>
          <Text size="sm">
            For <b>bold</b> words inside a text, set its format to inline markdown and write <Code>**bold**</Code>.
          </Text>
          <Text size="sm">
            The <b>common layer</b> (logos, signatures) is drawn under every template. In a template it is shown but
            can't be selected. Its <b>Add logo</b> and <b>Add signer</b> buttons insert them already laid out; a
            signer added without a signature gets an empty image box (<Code>firma_N_imagen</Code>) where it can be
            uploaded later.
          </Text>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

export default function TemplatesPage() {
  const templates = useSettings((s) => s.templates);
  const common = useSettings((s) => s.common);
  const saveError = useSettings((s) => s.saveError);
  const [current, setCurrent] = useState<string>(COMMON_ID);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [signerOpen, setSignerOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const designerRef = useRef<Designer | null>(null);
  const currentRef = useRef(current);

  // One Designer for the page; switching tabs gives it another template.
  useEffect(() => {
    let designer: Designer | null = null;
    let cancelled = false;
    (async () => {
      const [{ Designer }, { loadFonts }, { designerPlugins }] = await Promise.all([
        import("@pdfme/ui"),
        import("./lib/pdfme"),
        import("./lib/designerPlugins"),
      ]);
      const font = await loadFonts();
      if (cancelled || !containerRef.current) return;
      designer = new Designer({
        domContainer: containerRef.current,
        template: designerTemplate(currentRef.current),
        plugins: designerPlugins,
        options: { font, lang: "en", theme: { token: { colorPrimary: "#228be6" } } },
      });
      designer.onChangeTemplate((t) => setSchemas(currentRef.current, t.schemas[0] ?? []));
      designerRef.current = designer;
      setReady(true);
    })().catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      designer?.destroy();
      designerRef.current = null;
    };
  }, []);

  const select = (id: string) => {
    currentRef.current = id;
    setCurrent(id);
    designerRef.current?.updateTemplate(designerTemplate(id));
  };

  const template = templates.find((t) => t.id === current);

  const onImport = async (file: File | null) => {
    if (!file) return;
    try {
      importTemplates(await file.text());
      setActionError(null);
      // The current template may not be in the file: then show the common layer.
      const id = useSettings.getState().templates.some((t) => t.id === currentRef.current) ? currentRef.current : COMMON_ID;
      select(id);
    } catch (e) {
      setActionError(`Could not import ${file.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  /** Changes the common layer from outside the Designer, and shows the change in it. */
  const changeCommon = (change: (schemas: Schema[]) => Schema[]) => {
    setSchemas(COMMON_ID, change(useSettings.getState().common.schemas));
    select(COMMON_ID);
  };

  const onLogo = (file: File | null) => {
    if (!file) return;
    loadImageFile(file)
      .then((image) => changeCommon((schemas) => addLogo(schemas, image, file.name.replace(/\.[^.]+$/, ""))))
      .catch((e: unknown) => setActionError(e instanceof Error ? e.message : String(e)));
  };

  const onSigner = (info: SignerInfo) => changeCommon((schemas) => addSigner(schemas, info));

  const onReset = () => {
    if (!window.confirm("Replace every template and the common layer with the defaults? Your changes are lost.")) return;
    resetSettings();
    select(isBuiltin(currentRef.current) ? currentRef.current : COMMON_ID);
  };

  /** Back to the default of the repo, for the template (or common layer) being edited. */
  const onResetCurrent = () => {
    const id = currentRef.current;
    const what = id === COMMON_ID ? "the common layer" : `the template “${template?.name ?? ""}”`;
    if (!window.confirm(`Replace ${what} with its default? Your changes to it are lost.`)) return;
    applyNewDefault(id);
    select(id);
  };

  const onDelete = (t: { id: string; name: string }) => {
    if (!window.confirm(`Delete the template “${t.name}”?`)) return;
    deleteTemplate(t.id);
    if (currentRef.current === t.id) select(COMMON_ID);
  };

  return (
    <AppShell header={{ height: 60 }} navbar={{ width: 260, breakpoint: "sm" }} padding={0}>
      <AppShell.Header>
        <AppHeader />
      </AppShell.Header>
      <AppShell.Navbar>
        <AppShell.Section p="sm">
          <Button component={Link} to="diplomator" variant="subtle" size="xs" leftSection={<IconArrowLeft size={14} />}>
            Back to Diplomator
          </Button>
        </AppShell.Section>
        <AppShell.Section grow component={ScrollArea} px="xs">
          <NavLink
            label="Common layer"
            description="Logos and signatures, on every diploma"
            leftSection={<IconLayersSubtract size={18} />}
            active={current === COMMON_ID}
            onClick={() => select(COMMON_ID)}
            rightSection={isModified(common) && <Badge size="xs" variant="light">edited</Badge>}
          />
          <Divider my="xs" label="Templates" labelPosition="left" />
          {templates.map((t) => (
            <NavLink
              key={t.id}
              component="div"
              role="button"
              tabIndex={0}
              className={classes.templateLink}
              label={t.name || "(no name)"}
              active={current === t.id}
              onClick={() => select(t.id)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  select(t.id);
                }
              }}
              leftSection={<span className={classes.dot} style={{ background: `var(--mantine-color-${templateColor(t.id)}-5)` }} />}
              rightSection={
                <Group gap={4} wrap="nowrap">
                  {isModified(t) && <Badge size="xs" variant="light">edited</Badge>}
                  {!isBuiltin(t.id) && (
                    <ActionIcon
                      className={classes.deleteButton}
                      size="sm"
                      variant="subtle"
                      color="red"
                      aria-label={`Delete the template ${t.name}`}
                      title="Delete"
                      onClick={(e) => {
                        // Don't also select the template.
                        e.stopPropagation();
                        onDelete(t);
                      }}
                    >
                      <IconTrash size={14} />
                    </ActionIcon>
                  )}
                </Group>
              }
            />
          ))}
          <Group gap="xs" mt="xs" px={4}>
            <Button size="xs" variant="default" leftSection={<IconPlus size={14} />} onClick={() => select(addTemplate())}>
              New
            </Button>
            <Button
              size="xs"
              variant="default"
              leftSection={<IconCopy size={14} />}
              disabled={!template}
              onClick={() => template && select(addTemplate(template.id))}
            >
              Duplicate
            </Button>
          </Group>
        </AppShell.Section>
        <AppShell.Section p="sm">
          <Stack gap={6}>
            <Button
              size="xs"
              variant="default"
              leftSection={<IconDownload size={14} />}
              onClick={() => downloadText(exportTemplates(), "diplomator-templates.json")}
            >
              Export templates
            </Button>
            <FileButton accept="application/json,.json" onChange={(f) => void onImport(f)}>
              {(props) => (
                <Button {...props} size="xs" variant="default" leftSection={<IconUpload size={14} />}>
                  Import templates
                </Button>
              )}
            </FileButton>
            <Button size="xs" variant="subtle" color="red" leftSection={<IconRestore size={14} />} onClick={onReset}>
              Reset all to defaults
            </Button>
          </Stack>
        </AppShell.Section>
      </AppShell.Navbar>
      <AppShell.Main className={classes.main}>
        <Group className={classes.toolbar} gap="sm" wrap="nowrap">
          {template ? (
            <TextInput
              aria-label="Template name"
              value={template.name}
              onChange={(e) => renameTemplate(template.id, e.currentTarget.value)}
              w={260}
            />
          ) : (
            <Text fw={600}>Common layer</Text>
          )}
          <Text size="sm" c="dimmed" className={classes.grow} truncate>
            {template
              ? "Texts of this kind of diploma. The common layer is shown behind."
              : "Logos and signatures, drawn under every template. Adding one lays out its row again."}
          </Text>
          {!template && (
            <>
              <FileButton accept={IMAGE_ACCEPT} onChange={onLogo}>
                {(props) => (
                  <Button {...props} size="xs" variant="default" leftSection={<IconPhotoPlus size={14} />}>
                    Add logo
                  </Button>
                )}
              </FileButton>
              <Button size="xs" variant="default" leftSection={<IconUserPlus size={14} />} onClick={() => setSignerOpen(true)}>
                Add signer
              </Button>
            </>
          )}
          {(!template || isBuiltin(template.id)) && (
            <Button
              size="xs"
              variant="default"
              leftSection={<IconRestore size={14} />}
              disabled={!isModified(template ?? common)}
              onClick={onResetCurrent}
            >
              Reset to default
            </Button>
          )}
          <HelpButton />
        </Group>
        {(loadError || actionError || saveError) && (
          <Stack gap="xs" p="xs">
            {loadError && <Alert color="red" title="Could not load the editor">{loadError}</Alert>}
            {actionError && (
              <Alert color="red" withCloseButton onClose={() => setActionError(null)}>
                {actionError}
              </Alert>
            )}
            {saveError && (
              <Alert color="yellow" title="Changes are not being saved">
                The browser could not save the templates ({saveError}). Try smaller images.
              </Alert>
            )}
          </Stack>
        )}
        <div className={classes.outdated}>
          <OutdatedAlert />
        </div>
        {!ready && !loadError && (
          <Text c="dimmed" p="md">
            Loading the editor…
          </Text>
        )}
        <div ref={containerRef} className={classes.designer} />
        <SignerModal opened={signerOpen} onClose={() => setSignerOpen(false)} onAdd={onSigner} />
      </AppShell.Main>
    </AppShell>
  );
}
