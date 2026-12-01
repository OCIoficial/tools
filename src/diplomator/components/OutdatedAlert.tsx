import { Alert, Button, Group, Stack, Text } from "@mantine/core";
import { COMMON_ID } from "../lib/templates";
import { applyNewDefault, keepMine, outdated, useSettings } from "../settings";

/** Reports built-in templates changed in this browser whose default (in the repo) changed since. */
export function OutdatedAlert() {
  const common = useSettings((s) => s.common);
  const templates = useSettings((s) => s.templates);
  const ids = outdated({ common, templates });
  if (ids.length === 0) return null;
  const nameOf = (id: string) => (id === COMMON_ID ? "Common layer" : (templates.find((t) => t.id === id)?.name ?? id));
  return (
    <Alert color="blue" title="New default templates">
      <Text size="sm" mb="xs">
        These templates were updated in the app, but you changed them in this browser. Use the new version (your
        changes are lost) or keep yours.
      </Text>
      <Stack gap={6}>
        {ids.map((id) => (
          <Group key={id} gap="xs">
            <Text size="sm" fw={600} miw={140}>
              {nameOf(id)}
            </Text>
            <Button size="compact-xs" onClick={() => applyNewDefault(id)}>
              Use the new version
            </Button>
            <Button size="compact-xs" variant="default" onClick={() => keepMine(id)}>
              Keep mine
            </Button>
          </Group>
        ))}
      </Stack>
    </Alert>
  );
}
