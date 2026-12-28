import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, sep } from "node:path";
import { AREAS, MAX_READ_BYTES, MAX_WRITE_BYTES, cleanPath, extOf, readProblem, writeProblem } from "../../core/mcp/paths.ts";

// The folder the assistant works in: a few named areas inside the person's data folder, with every path checked twice
// (by name in core/agent/paths.ts, and here by real location so a symlink cannot lead outside). Every change keeps a copy to undo it.
export type Entry = { name: string; type: "dir" | "file"; size?: number };
export type Resolved = { rel: string; abs: string };
export type Snap = { snapshot: string | null };

export class Workspace {
  readonly root: string;
  readonly historyDir: string;
  constructor(root: string, historyDir: string) {
    this.root = root;
    this.historyDir = historyDir;
  }

  /** Creates the areas that are missing. Never touches what is already there. */
  ensure(): void {
    for (const a of AREAS) mkdirSync(join(this.root, a), { recursive: true });
    mkdirSync(this.historyDir, { recursive: true });
  }

  /** The starter templates the person added get the example text shipped later, unless they edited them. */
  refreshTemplates(sourceDir: string): void {
    if (!existsSync(sourceDir)) return;
    for (const d of readdirSync(sourceDir, { withFileTypes: true })) {
      if (d.isDirectory()) this.addSample(join(sourceDir, d.name, "plantilla.json"), join(this.root, "plantillas", d.name, "plantilla.json"));
    }
  }

  /** Copies one shipped template into plantillas/. A folder the person already has is left alone. */
  addTemplate(sourceDir: string, id: string): boolean {
    const to = join(this.root, "plantillas", id);
    if (existsSync(to)) return false;
    mkdirSync(to, { recursive: true });
    for (const f of readdirSync(join(sourceDir, id))) copyFileSync(join(sourceDir, id, f), join(to, f));
    return true;
  }

  /** Takes a template out of plantillas/. Nothing is deleted: the folder, with any change of theirs, goes to the history. */
  removeTemplate(id: string): boolean {
    const r = this.resolve(`plantillas/${id}`);
    if ("error" in r || !existsSync(r.abs)) return false;
    const to = join(this.historyDir, "plantillas-quitadas");
    mkdirSync(to, { recursive: true });
    renameSync(r.abs, join(to, `${id}-${Date.now()}`));
    return true;
  }

  /** Gives an untouched starter template the example text shipped later; an edited manifest stays as it is. */
  private addSample(from: string, to: string): void {
    try {
      const { sample, ...shipped } = JSON.parse(readFileSync(from, "utf8"));
      const mine = JSON.parse(readFileSync(to, "utf8"));
      if (sample && JSON.stringify(mine) === JSON.stringify(shipped)) copyFileSync(from, to);
    } catch { /* missing or not JSON: leave it */ }
  }

  /** Takes a style file out of plantillas/, keeping it in the history. */
  removeStyle(rel: string): boolean {
    const r = this.resolve(rel);
    if ("error" in r || !existsSync(r.abs)) return false;
    const to = join(this.historyDir, "estilos-quitados");
    mkdirSync(to, { recursive: true });
    renameSync(r.abs, join(to, `${Date.now()}-${r.rel.split("/").slice(1).join("-")}`));
    return true;
  }

  /** Adds a new binary file (imported media). Never replaces one. */
  add(input: unknown, bytes: Buffer): { rel: string } | { error: string } {
    const r = this.resolve(input);
    if ("error" in r) return r;
    if (existsSync(r.abs)) return { error: `Ya existe «${r.rel}»: elegí otro nombre.` };
    mkdirSync(dirname(r.abs), { recursive: true });
    writeFileSync(r.abs, bytes);
    return { rel: r.rel };
  }

  /**
   * Keeps skills/ up to date with the playbooks shipped with the app. A copy the person edited is never touched.
   * `.shipped.json` remembers what was last copied; a differing copy with no record there is set aside as .anterior.
   */
  seedSkills(sourceDir: string): string[] {
    if (!existsSync(sourceDir)) return [];
    const dir = join(this.root, "skills");
    mkdirSync(dir, { recursive: true });
    const record = join(dir, ".shipped.json");
    let shipped: Record<string, string> = {};
    try { shipped = JSON.parse(readFileSync(record, "utf8")); } catch { /* first run */ }
    const hash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
    const names = readdirSync(sourceDir).filter((f) => f.endsWith(".md"));
    // Playbooks of the old built-in chat that are no longer shipped and name tools that do not exist.
    for (const f of readdirSync(dir)) {
      const at = join(dir, f);
      if (f.endsWith(".md") && !names.includes(f) && statSync(at).isFile() && /\b(render_carousel|render_story|design_list|design_save|cover, item, text, cta)\b/.test(readFileSync(at, "utf8"))) renameSync(at, `${at}.anterior`);
    }
    const added: string[] = [];
    for (const f of names) {
      const from = join(sourceDir, f);
      const to = join(dir, f);
      const next = hash(from);
      if (existsSync(to)) {
        const current = hash(to);
        if (current === next) { shipped[f] = next; continue; }
        if (shipped[f] && current !== shipped[f]) continue;
        if (!shipped[f]) renameSync(to, `${to}.anterior`);
      }
      copyFileSync(from, to);
      shipped[f] = next;
      added.push(f);
    }
    writeFileSync(record, JSON.stringify(shipped, null, 2));
    return added;
  }

  /** Name rules + real location. For a path that does not exist yet, its closest existing folder must be inside the area. */
  resolve(input: unknown): Resolved | { error: string } {
    const c = cleanPath(input);
    if ("error" in c) return c;
    const abs = join(this.root, ...c.path.split("/"));
    let realRoot: string;
    try { realRoot = realpathSync(this.root); } catch { return { error: "La carpeta de trabajo no existe." }; }
    let probe = abs;
    while (!existsSync(probe) && probe !== dirname(probe)) probe = dirname(probe);
    let real: string;
    try { real = realpathSync(probe); } catch { return { error: "No se puede acceder a esa ruta." }; }
    if (real !== realRoot && !real.startsWith(realRoot + sep)) return { error: "Esa ruta sale de la carpeta de trabajo." };
    if (existsSync(abs) && lstatSync(abs).isSymbolicLink()) return { error: "No se permiten accesos directos (enlaces simbólicos)." };
    return { rel: c.path, abs };
  }

  list(input?: unknown): Entry[] | { error: string } {
    if (input === undefined || input === "" || input === ".") return AREAS.map((a) => ({ name: a, type: "dir" as const }));
    const r = this.resolve(input);
    if ("error" in r) return r;
    if (!existsSync(r.abs) || !statSync(r.abs).isDirectory()) return { error: `«${r.rel}» no es una carpeta.` };
    return readdirSync(r.abs, { withFileTypes: true })
      .filter((e) => !e.name.startsWith(".") && !e.isSymbolicLink())
      .map((e): Entry => (e.isDirectory() ? { name: e.name, type: "dir" } : { name: e.name, type: "file", size: statSync(join(r.abs, e.name)).size }))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
  }

  read(input: unknown): { rel: string; text: string; truncated: boolean } | { error: string } {
    const r = this.resolve(input);
    if ("error" in r) return r;
    const bad = readProblem(r.rel);
    if (bad) return { error: bad };
    if (!existsSync(r.abs) || !statSync(r.abs).isFile()) return { error: `No existe «${r.rel}».` };
    if (!/\.(md|json|txt|csv|svg|html|css)$/.test(extOf(r.rel))) return { error: "Eso no es un texto: para imágenes usá view_image." };
    const buf = readFileSync(r.abs);
    return { rel: r.rel, text: buf.subarray(0, MAX_READ_BYTES).toString("utf8"), truncated: buf.length > MAX_READ_BYTES };
  }

  /** Files under `from` (or all areas) whose text contains `query`, with the matching lines. */
  search(query: string, from?: unknown): { rel: string; line: number; text: string }[] | { error: string } {
    const start = from ? this.resolve(from) : null;
    if (start && "error" in start) return start;
    const q = query.toLowerCase();
    const hits: { rel: string; line: number; text: string }[] = [];
    const walk = (abs: string, rel: string) => {
      if (hits.length >= 50) return;
      for (const e of readdirSync(abs, { withFileTypes: true })) {
        if (e.name.startsWith(".") || e.isSymbolicLink()) continue;
        const a = join(abs, e.name), r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) walk(a, r);
        else if (/\.(md|json|txt|csv|html|css)$/.test(e.name) && statSync(a).size <= MAX_READ_BYTES) {
          readFileSync(a, "utf8").split("\n").forEach((l, i) => { if (hits.length < 50 && l.toLowerCase().includes(q)) hits.push({ rel: r, line: i + 1, text: l.trim().slice(0, 160) }); });
        }
      }
    };
    if (start) { if (existsSync(start.abs) && statSync(start.abs).isDirectory()) walk(start.abs, start.rel); }
    else for (const a of AREAS) if (existsSync(join(this.root, a))) walk(join(this.root, a), a);
    return hits;
  }

  exists(rel: string): boolean { const r = this.resolve(rel); return !("error" in r) && existsSync(r.abs); }

  private snapshot(abs: string): string | null {
    if (!existsSync(abs) || !statSync(abs).isFile()) return null;
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${basename(abs)}`;
    mkdirSync(this.historyDir, { recursive: true });
    copyFileSync(abs, join(this.historyDir, name));
    return name;
  }

  write(input: unknown, content: string): ({ rel: string; existed: boolean } & Snap) | { error: string } {
    const r = this.resolve(input);
    if ("error" in r) return r;
    const bad = writeProblem(r.rel);
    if (bad) return { error: bad };
    if (Buffer.byteLength(content) > MAX_WRITE_BYTES) return { error: `El archivo pasa de ${MAX_WRITE_BYTES / 1000} KB.` };
    if (existsSync(r.abs) && statSync(r.abs).isDirectory()) return { error: `«${r.rel}» es una carpeta.` };
    if (r.rel.endsWith(".json")) { try { JSON.parse(content); } catch { return { error: "El contenido no es un JSON válido." }; } }
    const existed = existsSync(r.abs);
    const snapshot = this.snapshot(r.abs);
    mkdirSync(dirname(r.abs), { recursive: true });
    writeFileSync(r.abs, content);
    return { rel: r.rel, existed, snapshot };
  }

  edit(input: unknown, oldText: string, newText: string): ({ rel: string } & Snap) | { error: string } {
    const cur = this.read(input);
    if ("error" in cur) return cur;
    if (cur.truncated) return { error: "El archivo es demasiado grande para editarlo por partes." };
    if (!oldText) return { error: "old_text no puede estar vacío." };
    const n = cur.text.split(oldText).length - 1;
    if (n === 0) return { error: "No encontré ese texto en el archivo. Leelo de nuevo y copiá el fragmento exacto." };
    if (n > 1) return { error: `Ese texto aparece ${n} veces: agregá más contexto para que sea único.` };
    const w = this.write(cur.rel, cur.text.replace(oldText, () => newText));
    return "error" in w ? w : { rel: w.rel, snapshot: w.snapshot };
  }

  remove(input: unknown): ({ rel: string } & Snap) | { error: string } {
    const r = this.resolve(input);
    if ("error" in r) return r;
    const bad = writeProblem(r.rel);
    if (bad) return { error: bad };
    if (!existsSync(r.abs) || !statSync(r.abs).isFile()) return { error: `No existe el archivo «${r.rel}».` };
    const snapshot = this.snapshot(r.abs);
    rmSync(r.abs);
    return { rel: r.rel, snapshot };
  }

  move(from: unknown, to: unknown): { from: string; to: string } | { error: string } {
    const a = this.resolve(from), b = this.resolve(to);
    if ("error" in a) return a;
    if ("error" in b) return b;
    for (const p of [a.rel, b.rel]) { const bad = writeProblem(p); if (bad) return { error: bad }; }
    if (!existsSync(a.abs) || !statSync(a.abs).isFile()) return { error: `No existe el archivo «${a.rel}».` };
    if (existsSync(b.abs)) return { error: `Ya existe «${b.rel}».` };
    mkdirSync(dirname(b.abs), { recursive: true });
    renameSync(a.abs, b.abs);
    return { from: a.rel, to: b.rel };
  }

  /** Puts back what a change replaced. `op` is what the change did. */
  undo(op: "create" | "edit" | "delete" | "move", path: string, toPath: string | null, snapshot: string | null): { ok: true } | { error: string } {
    const a = this.resolve(path);
    if ("error" in a) return a;
    if (op === "move") {
      const b = this.resolve(toPath);
      if ("error" in b) return b;
      if (!existsSync(b.abs)) return { error: "El archivo movido ya no está en su lugar." };
      if (existsSync(a.abs)) return { error: `Ya existe «${a.rel}».` };
      mkdirSync(dirname(a.abs), { recursive: true });
      renameSync(b.abs, a.abs);
      return { ok: true };
    }
    if (op === "create" && !snapshot) { if (existsSync(a.abs)) rmSync(a.abs); return { ok: true }; }
    if (!snapshot) return { error: "No hay copia para restaurar." };
    const from = join(this.historyDir, snapshot);
    if (!existsSync(from)) return { error: "La copia de seguridad ya no existe." };
    mkdirSync(dirname(a.abs), { recursive: true });
    copyFileSync(from, a.abs);
    return { ok: true };
  }

  /** Bytes of a picture or text file for the UI preview. */
  bytes(input: unknown): { buf: Buffer; ext: string } | { error: string } {
    const r = this.resolve(input);
    if ("error" in r) return r;
    if (!existsSync(r.abs) || !statSync(r.abs).isFile()) return { error: "No existe." };
    return { buf: readFileSync(r.abs), ext: extOf(r.rel) };
  }
}
