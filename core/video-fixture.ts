// The smallest MP4 structure probeVideo reads, for tests.
export function fakeMp4(seconds: number, width: number, height: number, rotated = false): Uint8Array {
  const u32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const box = (type: string, body: number[]) => [...u32(body.length + 8), ...[...type].map((c) => c.charCodeAt(0)), ...body];
  const mvhd = box("mvhd", [...u32(0), ...u32(0), ...u32(0), ...u32(1000), ...u32(seconds * 1000)]);
  const matrix = rotated ? [0, 1, 0, -1, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const tkhd = box("tkhd", [...u32(0), ...matrix.flatMap((n) => u32((n * 65536) >>> 0)), ...u32(width * 65536), ...u32(height * 65536)]);
  return new Uint8Array(box("moov", [...mvhd, ...box("trak", tkhd)]));
}
