/** An uploaded image as a PNG data URL, with its size in pixels. */
export interface ImageData {
  dataUrl: string;
  width: number;
  height: number;
}

/** Larger images are scaled down: enough for print and small enough to save in the browser. */
const MAX_SIDE = 1200;

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml";

/**
 * Converts an uploaded image (PNG, JPEG, SVG, …) to a PNG data URL. Transparent areas are kept,
 * so signatures can overlap their line.
 */
export async function loadImageFile(file: File): Promise<ImageData> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error(`"${file.name}" is not an image the browser can read`);
    });
    // SVGs without an intrinsic size report 0 × 0.
    let width = img.naturalWidth || 600;
    let height = img.naturalHeight || 300;
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    ctx.drawImage(img, 0, 0, width, height);
    return { dataUrl: canvas.toDataURL("image/png"), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
