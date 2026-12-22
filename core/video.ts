// Reads duration and size from an MP4/MOV file (the boxes moov > mvhd and trak > tkhd), so videos can be checked without ffmpeg. Pure.
export type VideoInfo = { seconds: number; width: number; height: number };

type Box = { type: string; start: number; end: number };
const u32 = (b: Uint8Array, at: number): number => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;

function boxes(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  for (let at = from; at + 8 <= to; ) {
    let size = u32(b, at), head = 8;
    if (size === 1) { size = u32(b, at + 8) * 2 ** 32 + u32(b, at + 12); head = 16; } else if (size === 0) size = to - at;
    if (size < head || at + size > to) break;
    out.push({ type: String.fromCharCode(...b.subarray(at + 4, at + 8)), start: at + head, end: at + size });
    at += size;
  }
  return out;
}

export function probeVideo(b: Uint8Array): VideoInfo | null {
  const moov = boxes(b, 0, b.length).find((x) => x.type === "moov");
  if (!moov) return null;
  const inside = boxes(b, moov.start, moov.end);
  const mvhd = inside.find((x) => x.type === "mvhd");
  if (!mvhd) return null;
  const v1 = b[mvhd.start] === 1;
  const scale = u32(b, mvhd.start + (v1 ? 20 : 12));
  const duration = v1 ? u32(b, mvhd.start + 24) * 2 ** 32 + u32(b, mvhd.start + 28) : u32(b, mvhd.start + 16);
  if (!scale) return null;
  for (const trak of inside.filter((x) => x.type === "trak")) {
    const tkhd = boxes(b, trak.start, trak.end).find((x) => x.type === "tkhd");
    if (!tkhd) continue;
    // The last 44 bytes are the 3x3 matrix (36) and width/height as 16.16 fixed point (8). Audio tracks have 0x0.
    const width = u32(b, tkhd.end - 8) / 65536, height = u32(b, tkhd.end - 4) / 65536;
    if (!width || !height) continue;
    const rotated = u32(b, tkhd.end - 44) === 0; // phones record sideways and rotate on playback
    return { seconds: duration / scale, width: Math.round(rotated ? height : width), height: Math.round(rotated ? width : height) };
  }
  return null;
}

/** Spanish reason a video cannot be used for this kind of post, plus advice that does not block. */
export function videoProblems(info: VideoInfo, kind: "reel" | "story"): { errors: string[]; tips: string[] } {
  const max = kind === "story" ? 60 : 90;
  const errors = info.seconds < 3 || info.seconds > max + 0.5 ? [`El video dura ${info.seconds.toFixed(1)} s; ${kind === "story" ? "una historia" : "un reel"} va de 3 a ${max} s.`] : [];
  const tips = Math.abs(info.width / info.height - 9 / 16) > 0.01 ? [`El video es ${info.width}x${info.height}; lo recomendado es 9:16 (1080x1920).`] : [];
  return { errors, tips };
}
