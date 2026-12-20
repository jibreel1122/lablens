import { Jimp } from "jimp";

export interface PreprocessResult {
  buffer: Buffer;
  width: number;
  height: number;
}

type Image = Awaited<ReturnType<typeof Jimp.read>>;

/**
 * Normalize an uploaded image before OCR: auto-orient, downscale to a
 * sensible OCR resolution, grayscale and boost contrast.
 */
export async function preprocessImage(
  input: Buffer,
  maxDim = 2400
): Promise<PreprocessResult> {
  let img: Image = await Jimp.read(input);
  img = img.autocrop() as Image; // drop dark borders / shadows where possible
  const { width, height } = img.bitmap;
  const longest = Math.max(width, height);
  if (longest > maxDim) {
    const scale = maxDim / longest;
    img = img.resize({ w: Math.round(width * scale), h: Math.round(height * scale) }) as Image;
  } else if (longest < 1600) {
    // Small phone previews turn lab values into a few unreadable pixels.
    // Upscale modestly before OCR; the cap avoids making tiny icons expensive.
    const scale = Math.min(4, 1600 / longest);
    img = img.resize({ w: Math.round(width * scale), h: Math.round(height * scale) }) as Image;
  }
  img = img.greyscale().contrast(0.18) as Image;
  const buffer = await img.getBuffer("image/png");
  return { buffer, width: img.bitmap.width, height: img.bitmap.height };
}
