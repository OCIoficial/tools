import { Button, Group, Stack, Text, UnstyledButton } from "@mantine/core";
import { IconUpload } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { FILE_ACCEPT } from "../lib/table";
import classes from "./InputPanel.module.css";

interface Props {
  onFile: (file: File) => void;
  onText: (text: string, source: string) => void;
  compact: boolean;
}

export function InputPanel({ onFile, onText, compact }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const loadSample = async () => {
    // Shared with Credentials (public/sample/), in ranking order (Puntaje).
    const res = await fetch(`${import.meta.env.BASE_URL}sample/participants.csv`);
    onText(await res.text(), "participants.csv");
  };

  return (
    <Stack gap="xs" align="stretch">
      <UnstyledButton
        className={classes.dropzone}
        data-over={dragOver || undefined}
        data-compact={compact || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files[0];
          if (file) onFile(file);
        }}
        onClick={() => fileRef.current?.click()}
      >
        <input
          ref={fileRef}
          type="file"
          accept={FILE_ACCEPT}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = "";
          }}
        />
        <Group gap="xs" justify="center" wrap="nowrap">
          <IconUpload size={18} />
          <Text fw={600}>{compact ? "Load another spreadsheet" : "Drop a spreadsheet here"}</Text>
        </Group>
        <Text size="sm" c="dimmed">
          CSV, Excel or LibreOffice, or click to browse. To paste rows (e.g. copied from Google Sheets), press Ctrl+V
          anywhere on the page.
        </Text>
      </UnstyledButton>
      {!compact && (
        <Group>
          <Button variant="subtle" onClick={() => void loadSample()}>
            Try with sample data
          </Button>
        </Group>
      )}
    </Stack>
  );
}
