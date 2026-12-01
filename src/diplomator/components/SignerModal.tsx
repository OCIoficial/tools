import { Button, FileButton, Group, Image, Modal, Stack, Text, TextInput } from "@mantine/core";
import { IconUpload } from "@tabler/icons-react";
import { useState } from "react";
import { IMAGE_ACCEPT, loadImageFile, type ImageData } from "../lib/images";
import type { SignerInfo } from "../lib/layout";

interface Props {
  opened: boolean;
  onClose: () => void;
  onAdd: (info: SignerInfo) => void;
}

/** Asks for the name, role and (optionally) signature of a new signer. */
export function SignerModal({ opened, onClose, onAdd }: Props) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [signature, setSignature] = useState<ImageData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setName("");
    setRole("");
    setSignature(null);
    setError(null);
    onClose();
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    loadImageFile(file)
      .then((image) => {
        setSignature(image);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <Modal opened={opened} onClose={close} title="Add signer">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAdd({ name: name.trim(), role: role.trim(), signature });
          close();
        }}
      >
        <Stack gap="sm">
          <TextInput label="Name" placeholder="Catherine Espinoza Rebolledo" value={name} onChange={(e) => setName(e.currentTarget.value)} data-autofocus />
          <TextInput
            label="Role"
            placeholder="Directora Ejecutiva, Olimpiada Chilena de Informática"
            value={role}
            onChange={(e) => setRole(e.currentTarget.value)}
          />
          <div>
            <Text size="sm" fw={500} mb={4}>
              Signature <Text span c="dimmed" size="sm">(optional)</Text>
            </Text>
            <Group gap="sm">
              {signature && <Image src={signature.dataUrl} alt="Signature" h={56} w="auto" fit="contain" bg="white" />}
              <FileButton accept={IMAGE_ACCEPT} onChange={onFile}>
                {(props) => (
                  <Button {...props} variant="default" size="xs" leftSection={<IconUpload size={14} />}>
                    {signature ? "Replace" : "Upload image"}
                  </Button>
                )}
              </FileButton>
              {signature && (
                <Button variant="subtle" color="red" size="xs" onClick={() => setSignature(null)}>
                  Remove
                </Button>
              )}
            </Group>
            <Text size="xs" c="dimmed" mt={4}>
              A PNG with a transparent background looks best. Without one, the line is left blank to sign by hand; you
              can also upload it later in the image box.
            </Text>
            {error && (
              <Text size="xs" c="red" mt={4}>
                {error}
              </Text>
            )}
          </div>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Add</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
