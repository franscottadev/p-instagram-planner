// Minimal JSON-schema check for tool inputs. Models sometimes send wrong types; the error goes back to them so they retry. Pure.
import type { SchemaProp, ToolSchema } from "./types.ts";

function check(v: unknown, s: SchemaProp, at: string, out: string[]): void {
  const bad = (m: string): void => { out.push(`${at}: ${m}`); };
  switch (s.type) {
    case "string":
      if (typeof v !== "string") return bad("debe ser texto");
      if (s.enum && !s.enum.includes(v)) return bad(`debe ser uno de: ${s.enum.join(", ")}`);
      if (s.maxLength && v.length > s.maxLength) return bad(`pasa de ${s.maxLength} caracteres`);
      return;
    case "number":
      return typeof v === "number" && Number.isFinite(v) ? undefined : bad("debe ser un número");
    case "integer":
      return typeof v === "number" && Number.isInteger(v) ? undefined : bad("debe ser un entero");
    case "boolean":
      return typeof v === "boolean" ? undefined : bad("debe ser verdadero o falso");
    case "array":
      if (!Array.isArray(v)) return bad("debe ser una lista");
      if (s.items) v.forEach((x, i) => check(x, s.items!, `${at}[${i}]`, out));
      return;
    case "object": {
      if (!v || typeof v !== "object" || Array.isArray(v)) return bad("debe ser un objeto");
      const o = v as Record<string, unknown>;
      for (const k of s.required ?? []) if (o[k] === undefined) out.push(`${at}.${k}: falta`);
      for (const [k, p] of Object.entries(s.properties ?? {})) if (o[k] !== undefined) check(o[k], p, `${at}.${k}`, out);
    }
  }
}

/** Spanish problems with `input` against `schema`; empty when valid. Unknown keys are tolerated. */
export function validateInput(input: unknown, schema: ToolSchema): string[] {
  const out: string[] = [];
  check(input, { type: "object", properties: schema.properties, required: schema.required }, "entrada", out);
  return out;
}
