// Provider-neutral shapes for the assistant. Adapters (server/agent/adapters) translate to and from each provider's API. Pure.

export type ImagePart = { type: "image"; mime: string; data: string }; // base64
export type TextPart = { type: "text"; text: string };
export type ToolUsePart = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
/** `ref` is for the screen only: "proposal:<id>" or "change:<n>" links the result to its card. Adapters ignore it. */
export type ToolResultPart = { type: "tool_result"; id: string; content: string; isError?: boolean; ref?: string };
export type Part = TextPart | ImagePart | ToolUsePart | ToolResultPart;

/** `raw` keeps the provider's own blocks of an assistant turn (for example signed thinking) so the same provider gets them back untouched. */
export type Msg =
  | { role: "user"; content: Part[] }
  | { role: "assistant"; content: Part[]; raw?: { provider: string; model: string; blocks: unknown } };

export type ToolSchema = { type: "object"; properties: Record<string, SchemaProp>; required?: string[] };
export type SchemaProp = { type: "string" | "number" | "integer" | "boolean" | "array" | "object"; description?: string; enum?: string[]; items?: SchemaProp; properties?: Record<string, SchemaProp>; required?: string[]; maxLength?: number };

/** How a tool is treated: "read" and "local" run by themselves; "propose" never acts, it only creates a card the person must accept. */
export type ToolKind = "read" | "local" | "propose";
export type ToolSpec = { name: string; description: string; schema: ToolSchema; kind: ToolKind };

export type Usage = { input: number; output: number };
export type StopReason = "end" | "tool_use" | "max_tokens" | "refusal" | "error";

export type AgentEvent =
  | { type: "text"; delta: string }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "usage"; usage: Usage }
  | { type: "done"; stop: StopReason; raw?: { provider: string; model: string; blocks: unknown } };

/** What the UI sees while a run is in progress (Server-Sent Events). */
export type RunEvent =
  | { type: "text"; delta: string }
  | { type: "tool_start"; id: string; name: string; summary: string }
  | { type: "tool_end"; id: string; name: string; ok: boolean; summary: string }
  | { type: "proposal"; id: string }
  | { type: "change"; id: number }
  | { type: "usage"; usage: Usage }
  | { type: "notice"; text: string }
  | { type: "done"; stop: StopReason }
  | { type: "error"; message: string };

export type ModelInfo = { id: string; label?: string };
