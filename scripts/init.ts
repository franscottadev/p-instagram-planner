import { createInterface } from "node:readline/promises";
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, extname } from "node:path";
import { configPath, homePath } from "../server/paths.ts";
import { QUESTIONS, SECTIONS, asList, buildFiles, validate, visible, withDefaults, type Answers, type Question } from "../core/wizard-spec.ts";

// Terminal wizard. Same questions and same output as the web wizard (core/wizard-spec.ts).
//   npm run init                       asks everything
//   npm run init -- --answers a.json   non-interactive (for agents): answers as JSON, validated then written
process.on("uncaughtException", (e) => { console.error(`Error: ${e.message}`); process.exit(1); });

const argIdx = process.argv.indexOf("--answers");
const previous: Answers = existsSync(configPath("answers.json")) ? JSON.parse(readFileSync(configPath("answers.json"), "utf8")) : {};

function write(answers: Answers) {
  const a = { ...answers };
  const logo = typeof a.logo === "string" ? a.logo.trim() : "";
  if (logo && !logo.startsWith("config/brand/")) {
    if (!existsSync(logo)) throw new Error(`No encuentro el logo en ${logo}`);
    mkdirSync(configPath("brand"), { recursive: true });
    const dest = `config/brand/logo${extname(logo).toLowerCase()}`;
    copyFileSync(logo, homePath(dest));
    a.logo = dest;
  }
  const errors = validate(a);
  if (Object.keys(errors).length) throw new Error(Object.entries(errors).map(([k, v]) => `${k}: ${v}`).join("\n"));
  const files = { ...buildFiles(a), "config/answers.json": JSON.stringify(a, null, 2) + "\n" };
  for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(homePath(path)), { recursive: true }); writeFileSync(homePath(path), text); }
  console.log("\nListo. Archivos escritos:\n" + Object.keys(files).map((f) => `  ${f}`).join("\n"));
  console.log("\nSiguiente: npm start  (y conectá Instagram en Configuración; guías en docs/ayuda/)");
}

if (argIdx > -1) {
  const file = process.argv[argIdx + 1];
  if (!file || !existsSync(file)) throw new Error("Pasá un archivo JSON: npm run init -- --answers respuestas.json");
  write(withDefaults(JSON.parse(readFileSync(file, "utf8"))));
} else {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answers: Answers = withDefaults(previous);
  const show = (v: Answers[string]) => (Array.isArray(v) ? v.join(" ") : v === true ? "si" : v === false ? "no" : String(v ?? ""));

  async function ask(q: Question): Promise<Answers[string]> {
    const cur = answers[q.id];
    console.log(`\n${q.label}${q.required ? " *" : ""}`);
    if (q.help) console.log(`  (${q.help})`);
    if (q.options) q.options.forEach((o, i) => console.log(`  ${i + 1}) ${o.label}`));
    for (;;) {
      const raw = (await rl.question(`> ${cur !== undefined && cur !== "" ? `[${show(cur)}] ` : ""}`)).trim();
      if (!raw) return cur;
      if (q.type === "choice") { const o = q.options![Number(raw) - 1] ?? q.options!.find((x) => x.value === raw); if (o) return o.value; console.log("  Elegí un número de la lista."); continue; }
      if (q.type === "multi") { const picked = raw.split(/[,\s]+/).map((t) => (q.options![Number(t) - 1] ?? q.options!.find((x) => x.value === t))?.value); if (picked.every(Boolean)) return picked as string[]; console.log("  Números de la lista, separados por coma."); continue; }
      if (q.type === "bool") return /^(s|si|sí|y|yes)$/i.test(raw);
      if (q.type === "slots") return asList(raw);
      return raw;
    }
  }

  console.log("Asistente de configuración. Enter deja la respuesta que aparece entre corchetes.\n");
  for (const s of SECTIONS) {
    console.log(`\n=== ${s.title} ===\n${s.intro}`);
    for (const q of QUESTIONS.filter((x) => x.section === s.id)) {
      if (!visible(q, answers)) continue;
      for (;;) {
        answers[q.id] = await ask(q);
        const err = validate(answers)[q.id];
        if (!err) break;
        console.log(`  ${err}`);
      }
    }
  }
  rl.close();
  write(answers);
}
