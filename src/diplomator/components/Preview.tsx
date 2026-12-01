import type { Schema } from "@pdfme/common";
import { Alert, Loader, Paper } from "@mantine/core";
import { lazy, Suspense, useEffect, useState } from "react";
import type { Variables } from "../lib/templates";
import classes from "./Preview.module.css";

// pdf.js is loaded on demand, only once there is something to preview.
const PdfViewer = lazy(() => import("./PdfViewer").then((m) => ({ default: m.PdfViewer })));

/** Delay after the last edit before the preview is rendered again. */
const DEBOUNCE_MS = 250;

interface Props {
  common: Schema[];
  schemas: Schema[];
  variables: Variables;
}

/** Live preview of one diploma, rendered again (after a pause) whenever an input changes. */
export function Preview({ common, schemas, variables }: Props) {
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      import("../lib/pdfme")
        .then((m) => m.renderDiplomas(common, [{ schemas, pages: [variables] }], variables.name))
        .then((bytes) => {
          if (cancelled) return;
          setPdf(bytes);
          setError(null);
        })
        .catch((e: unknown) => {
          if (!cancelled) setError(e instanceof Error ? e.message : String(e));
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [common, schemas, variables]);

  const loading = (
    <Paper withBorder className={classes.loading}>
      <Loader size="sm" />
    </Paper>
  );

  return (
    <>
      {error && (
        <Alert color="red" mb="sm" title="Could not render the diploma">
          {error}
        </Alert>
      )}
      {pdf ? (
        <Suspense fallback={loading}>
          <PdfViewer data={pdf} />
        </Suspense>
      ) : (
        loading
      )}
    </>
  );
}
