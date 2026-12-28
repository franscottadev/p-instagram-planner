import type { StyleKey, StyleSummary } from "../core/template.ts";
import type { Brand } from "../core/brand.ts";
import type { PlannerConfig } from "../core/config.ts";
import type { PostRow } from "../server/posts.ts";
import type { NewPost } from "../core/post-core.ts";
import { configure } from "../core/settings.ts";

export type AgentProposal = { id: string; kind: string; status: "pending" | "accepted" | "rejected" | "failed"; payload: Record<string, any>; result: Record<string, any> | null; created_at: string };
export type AgentChange = { id: number; op: "create" | "edit" | "delete" | "move"; path: string; to_path: string | null; undone: boolean; created_at: string };
export type AgentSetup = { command: string; args: string[]; env: Record<string, string> };
export type FileEntry = { name: string; type: "file" | "dir"; size?: number };

export type Template = { id: string; name: string; description?: string; format?: "post" | "square" | "story"; width?: number; height?: number; fields?: Record<string, { type: "text" | "list" | "image"; required?: boolean; description?: string }>; version?: string; problem?: string; factory?: boolean; own?: boolean };
export type ServiceStatus = { id: string; name: string; configured: boolean; missing: string[]; help: string };
export type State = { configured: boolean; business: PlannerConfig["business"]; timezone: string; slots: string[]; publishEnabled: boolean; scheduler: { running: boolean; lastTick: string | null }; services: ServiceStatus[]; pending: number; cards: number; canQuit: boolean; wake: { supported: boolean; next: string | null }; update: { changes: string[] } | null; app: { hash: string; date: string; checkedAt: string | null; canCheck: boolean } | null };

async function call<T>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    headers: init.form ? undefined : { "content-type": "application/json" },
    body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Error ${res.status}`);
  return json as T;
}

export const api = {
  async state(): Promise<State> {
    const s = await call<State>("/state");
    configure({ timezone: s.timezone, slots: s.slots }); // the pure modules in core/ run in the browser too
    return s;
  },
  ping: () => call<{ ok: true }>("/ping", { method: "POST" }),
  checkUpdate: () => call<{ upToDate: boolean }>("/update/check", { method: "POST" }),
  updateApp: () => call<{ ok: true }>("/update", { method: "POST" }),
  quit: (cancelWake = false) => call<{ ok: true; pending: number }>("/quit", { method: "POST", body: { cancelWake } }),
  config: () => call<PlannerConfig>("/config"),
  saveConfig: (c: PlannerConfig) => call<{ ok: true }>("/config", { method: "PUT", body: c }),
  secrets: () => call<Record<string, boolean>>("/secrets"),
  saveSecrets: (s: Record<string, string>) => call<{ ok: true }>("/secrets", { method: "PUT", body: s }),
  test: (service: string) => call<{ ok: boolean; error?: string }>(`/test/${service}`, { method: "POST" }),
  posts: () => call<{ posts: PostRow[] }>("/posts").then((r) => r.posts),
  post: (id: string) => call<{ post: PostRow }>(`/posts/${id}`).then((r) => r.post),
  create: (p: NewPost & { scheduledAt?: string }) => call<{ id: string; status: string; warnings: string[] }>("/posts", { method: "POST", body: p }),
  update: (id: string, p: NewPost) => call<{ ok: true; warnings: string[] }>(`/posts/${id}`, { method: "PATCH", body: p }),
  schedule: (id: string, when: string) => call<{ ok: true }>(`/posts/${id}/schedule`, { method: "POST", body: { when } }),
  unschedule: (id: string) => call<{ ok: true }>(`/posts/${id}/unschedule`, { method: "POST" }),
  remove: (id: string) => call<{ ok: true; mode: string }>(`/posts/${id}`, { method: "DELETE" }),
  upload(file: File, story: boolean) {
    const form = new FormData();
    form.set("file", file);
    form.set("story", String(story));
    return call<{ path: string; type: "image" | "video"; w?: number; h?: number; fit?: { level: string; message: string | null } }>("/media", { method: "POST", form });
  },
  templates: () => call<{ templates: Template[]; examples: Template[]; canRender: boolean; globalStyle: boolean; style: StyleSummary & { css: string } }>("/templates"),
  removeGlobalStyle: () => call<{ ok: true }>("/styles/global/remove", { method: "POST" }),
  removeOwnStyle: (id: string) => call<{ ok: true }>(`/templates/${id}/own-style/remove`, { method: "POST" }),
  brand: () => call<{ brand: Brand; overridden: StyleKey[] }>("/brand"),
  saveBrand: (b: Brand) => call<{ ok: true }>("/brand", { method: "PUT", body: b }),
  previewBrand: (b: Brand) => call<{ slides: string[] }>("/brand/preview", { method: "POST", body: b }),
  async uploadLogo(file: File) {
    const form = new FormData();
    form.set("file", file);
    const res = await fetch("/api/brand/logo", { method: "POST", body: form });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
    return json as { path: string };
  },
  addExample: (id: string) => call<{ ok: true }>(`/templates/examples/${id}/add`, { method: "POST" }),
  removeTemplate: (id: string) => call<{ ok: true }>(`/templates/${id}/remove`, { method: "POST" }),
  agent: {
    pending: () => call<{ proposals: AgentProposal[]; changes: AgentChange[]; update: { ok: boolean; message: string; at: string } | null }>("/pending"),
    accept: (id: string, body: { when?: string } = {}) => call<Record<string, any>>(`/proposals/${id}/accept`, { method: "POST", body }),
    reject: (id: string) => call<{ ok: true }>(`/proposals/${id}/reject`, { method: "POST" }),
    undo: (id: number) => call<{ ok: true }>(`/changes/${id}/undo`, { method: "POST" }),
    files: (path?: string) => call<{ entries: FileEntry[] }>(`/files${path ? `?path=${encodeURIComponent(path)}` : ""}`).then((r) => r.entries),
    fileUrl: (path: string) => `/api/file?path=${encodeURIComponent(path)}`,
    setup: () => call<AgentSetup | null>("/agent-setup"),
  },
  helpPages: () => call<{ pages: string[] }>("/help").then((r) => r.pages),
  help: (slug: string) => call<{ markdown: string }>(`/help/${slug}`).then((r) => r.markdown),
};
