import { ActionIcon, Badge, Button, Checkbox, Group, NumberInput, ScrollArea, Select, Table, Text, TextInput, Tooltip } from "@mantine/core";
import { IconArrowBackUp, IconEye } from "@tabler/icons-react";
import { templateColor, type MedalCounts } from "../lib/awards";
import { isBuiltin } from "../lib/templates";
import classes from "./AwardsTable.module.css";

export interface Person {
  rank: number;
  /** Name from the spreadsheet, normalized. */
  autoName: string;
  name: string;
  /** Unchecked people get no diploma and no slide, and don't take a medal. */
  included: boolean;
  /** Id of the template of the diploma; empty if not included. */
  template: string;
  nameEdited: boolean;
  templateEdited: boolean;
}

interface Props {
  people: Person[];
  templates: { id: string; name: string }[];
  counts: MedalCounts;
  preview: number;
  onCounts: (counts: MedalCounts) => void;
  onIncluded: (ranks: number[], included: boolean) => void;
  onName: (rank: number, name: string | null) => void;
  onTemplate: (rank: number, template: string | null) => void;
  onPreview: (rank: number) => void;
  onClearTemplates: () => void;
}

export function AwardsTable(props: Props) {
  const { people, templates, counts, preview, onCounts, onIncluded, onName, onTemplate, onPreview, onClearTemplates } = props;
  const includedCount = people.filter((p) => p.included).length;
  const edited = people.some((p) => p.templateEdited);
  const options = templates.map((t) => ({ value: t.id, label: t.name }));
  const count = (key: keyof MedalCounts, label: string) => (
    <NumberInput
      label={label}
      value={counts[key]}
      onChange={(v) => onCounts({ ...counts, [key]: Math.max(0, Math.floor(Number(v) || 0)) })}
      min={0}
      allowDecimal={false}
      allowNegative={false}
      w={90}
    />
  );

  return (
    <>
      <Text size="sm" c="dimmed" mb="sm">
        The list is in ranking order: the first people get the medals and the rest a participation diploma. Change
        the template of anyone by hand (ties, honorable mentions, other templates) and fix names if needed. Uncheck
        someone to leave them out: they get no diploma and no slide, and their medal goes to the next one.
      </Text>
      <Group align="flex-end" gap="md" mb="md">
        {count("gold", "Gold")}
        {count("silver", "Silver")}
        {count("bronze", "Bronze")}
        <Group gap={6} mb={6}>
          {templates.map((t) => {
            const n = people.filter((p) => p.template === t.id).length;
            return n > 0 || isBuiltin(t.id) ? (
              <Badge key={t.id} color={templateColor(t.id)} variant="light">
                {t.name}: {n}
              </Badge>
            ) : null;
          })}
        </Group>
        {edited && (
          <Button variant="subtle" size="xs" mb={4} onClick={onClearTemplates}>
            Undo template changes
          </Button>
        )}
      </Group>

      <ScrollArea.Autosize mah={480}>
        <Table stickyHeader fz="sm" className={classes.table} verticalSpacing={4}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={36}>
                <Checkbox
                  aria-label="Include everyone"
                  checked={includedCount === people.length}
                  indeterminate={includedCount > 0 && includedCount < people.length}
                  onChange={() => onIncluded(people.map((p) => p.rank), includedCount < people.length)}
                />
              </Table.Th>
              <Table.Th w={40}>#</Table.Th>
              <Table.Th>Name on the diploma</Table.Th>
              <Table.Th w={240}>Template</Table.Th>
              <Table.Th w={44}>
                <span className={classes.visuallyHidden}>Preview</span>
              </Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {people.map((p) => (
              <Table.Tr
                key={p.rank}
                className={classes.row}
                data-active={p.rank === preview || undefined}
                data-excluded={!p.included || undefined}
              >
                <Table.Td>
                  <Checkbox
                    aria-label={`Include #${p.rank + 1}`}
                    checked={p.included}
                    onChange={(e) => onIncluded([p.rank], e.currentTarget.checked)}
                  />
                </Table.Td>
                <Table.Td c="dimmed">{p.rank + 1}</Table.Td>
                <Table.Td>
                  <TextInput
                    size="xs"
                    aria-label={`Name of #${p.rank + 1}`}
                    value={p.name}
                    onChange={(e) => onName(p.rank, e.currentTarget.value)}
                    onFocus={() => onPreview(p.rank)}
                    rightSection={
                      p.nameEdited && (
                        <Tooltip label={`Back to “${p.autoName}”`}>
                          <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Undo name change" onClick={() => onName(p.rank, null)}>
                            <IconArrowBackUp size={14} />
                          </ActionIcon>
                        </Tooltip>
                      )
                    }
                  />
                </Table.Td>
                <Table.Td>
                  <Group gap={4} wrap="nowrap">
                    <Select
                      size="xs"
                      w={190}
                      aria-label={`Template of #${p.rank + 1}`}
                      data={options}
                      value={p.included ? p.template : null}
                      placeholder="Left out"
                      disabled={!p.included}
                      onChange={(v) => v && onTemplate(p.rank, v)}
                      allowDeselect={false}
                      leftSection={<span className={classes.dot} style={{ background: `var(--mantine-color-${templateColor(p.template)}-5)` }} />}
                      fw={p.templateEdited ? 700 : undefined}
                      onFocus={() => onPreview(p.rank)}
                    />
                    {p.included && p.templateEdited && (
                      <Tooltip label="Back to the template by ranking">
                        <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Undo template change" onClick={() => onTemplate(p.rank, null)}>
                          <IconArrowBackUp size={14} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Group>
                </Table.Td>
                <Table.Td>
                  <ActionIcon
                    variant={p.rank === preview ? "light" : "subtle"}
                    color={p.rank === preview ? undefined : "gray"}
                    aria-label={`Preview the diploma of #${p.rank + 1}`}
                    disabled={!p.included}
                    onClick={() => onPreview(p.rank)}
                  >
                    <IconEye size={16} />
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea.Autosize>
    </>
  );
}
