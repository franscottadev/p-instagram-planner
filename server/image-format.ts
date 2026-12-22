import sharp from "sharp";
// Instagram feed images: JPEG, aspect ratio between 4:5 (0.8) and 1.91:1, 320-1440 px wide, <= 8 MB. Ratio rules: image-fit.ts.
import { describeFit, describeStoryFit, MAX_WIDTH, paddedSize, type Fit } from "../core/image-fit.ts";

/** Any image -> Instagram-ready JPEG. Out-of-range feed ratios are padded with the image's dominant color; width is capped at 1440. A story keeps its ratio. */
export async function toInstagramJpeg(input: Buffer, { story = false } = {}): Promise<Buffer> {
  // Apply EXIF rotation first so the real width and height are known; sharp keeps only the LAST resize() on one pipeline,
  // which is why each step below is its own pipeline.
  const { data, info } = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  if (!info.width || !info.height) throw new Error("bad image");
  const target = story ? { width: info.width, height: info.height } : paddedSize(info.width, info.height);
  let current = data;
  if (target.width !== info.width || target.height !== info.height) {
    const { dominant } = await sharp(data).stats();
    const left = Math.floor((target.width - info.width) / 2);
    const top = Math.floor((target.height - info.height) / 2);
    current = await sharp(data)
      .extend({ left, right: target.width - info.width - left, top, bottom: target.height - info.height - top, background: { r: dominant.r, g: dominant.g, b: dominant.b } })
      .toBuffer();
  }
  return sharp(current).resize({ width: MAX_WIDTH, withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
}

export type PreparedImage = { buffer: Buffer; width: number; height: number; original: { width: number; height: number }; fit: Fit };

/** toInstagramJpeg plus what happened: the original size, the final size and the message for the user. */
export async function prepareImage(input: Buffer, { story = false } = {}): Promise<PreparedImage> {
  const { info } = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const buffer = await toInstagramJpeg(input, { story });
  const out = await sharp(buffer).metadata();
  return { buffer, width: out.width as number, height: out.height as number, original: { width: info.width, height: info.height }, fit: (story ? describeStoryFit : describeFit)(info.width, info.height) };
}
