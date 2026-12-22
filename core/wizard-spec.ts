// The setup wizard as data. The web wizard and the terminal wizard both render these questions and both call buildFiles(),
// so the same answers always produce the same files. Pure.
import { isTimezone } from "./settings.ts";

export type Answers = Record<string, string | string[] | boolean | undefined>;
export type Option = { value: string; label: string };
export type Question = {
  id: string;
  section: string;
  label: string;
  help?: string;
  type: "text" | "longtext" | "choice" | "multi" | "bool" | "number" | "color" | "slots";
  options?: Option[];
  required?: boolean;
  default?: string | string[] | boolean;
  placeholder?: string;
  /** Question is only asked when this returns true. */
  when?: (a: Answers) => boolean;
};
export type Section = { id: string; title: string; intro: string };

export const SECTIONS: Section[] = [
  { id: "negocio", title: "Tu negocio", intro: "Con esto el planificador entiende de qué se trata y a quién le habla." },
  { id: "objetivo", title: "Qué buscás", intro: "Para elegir qué contenido tiene sentido y qué acción pedirle a la gente." },
  { id: "marca", title: "Tu marca", intro: "Colores y estilo para las imágenes y videos que se generan." },
  { id: "voz", title: "Cómo hablás", intro: "El tono de tus textos. Si tenés textos tuyos, pegalos: sirven más que cualquier descripción." },
  { id: "reglas", title: "Reglas del contenido", intro: "Lo que nunca debería aparecer en una publicación." },
  { id: "catalogo", title: "Productos o servicios", intro: "De dónde sacar datos reales (nombres, links, fotos) para no inventar nada." },
  { id: "cadencia", title: "Ritmo de publicación", intro: "Cuánto y cuándo publicar." },
];

export const TIMEZONES: Option[] = [
  ["America/Argentina/Buenos_Aires", "Argentina"], ["America/Santiago", "Chile"], ["America/Montevideo", "Uruguay"], ["America/Bogota", "Colombia"],
  ["America/Lima", "Perú"], ["America/Mexico_City", "México (centro)"], ["America/Caracas", "Venezuela"], ["America/Guayaquil", "Ecuador"],
  ["America/La_Paz", "Bolivia"], ["America/Asuncion", "Paraguay"], ["America/Sao_Paulo", "Brasil (São Paulo)"], ["America/Panama", "Panamá"],
  ["America/Costa_Rica", "Costa Rica"], ["America/New_York", "Estados Unidos (este)"], ["America/Los_Angeles", "Estados Unidos (oeste)"], ["Europe/Madrid", "España"], ["UTC", "UTC"],
].map(([value, label]) => ({ value, label }));

export const QUESTIONS: Question[] = [
  { id: "name", section: "negocio", type: "text", required: true, label: "¿Cómo se llama tu negocio?", placeholder: "Panadería Los Álamos" },
  { id: "sector", section: "negocio", type: "text", required: true, label: "¿De qué rubro es?", placeholder: "panadería artesanal, estudio de pilates, tienda de ropa…" },
  { id: "offer", section: "negocio", type: "longtext", required: true, label: "¿Qué vendés u ofrecés?", help: "Contalo como se lo contarías a un cliente nuevo: productos, servicios, qué te hace distinto." },
  { id: "audience", section: "negocio", type: "longtext", required: true, label: "¿A quién le hablás?", help: "Sé específico: «madres de la zona que buscan opciones sin TACC», no «todos»." },
  { id: "handle", section: "negocio", type: "text", label: "Usuario de Instagram", placeholder: "@tunegocio" },
  { id: "website", section: "negocio", type: "text", label: "Sitio web o link principal (opcional)", placeholder: "https://…" },
  { id: "country", section: "negocio", type: "text", label: "Ciudad y país", placeholder: "Rosario, Argentina" },

  { id: "goal", section: "objetivo", type: "choice", required: true, label: "¿Cuál es el objetivo principal en Instagram?", options: [
    { value: "ventas", label: "Vender productos" }, { value: "reservas", label: "Conseguir turnos o reservas" }, { value: "autoridad", label: "Mostrar que sé del tema (autoridad)" }, { value: "comunidad", label: "Armar comunidad" }] },
  { id: "cta", section: "objetivo", type: "choice", required: true, label: "¿Qué querés que haga la gente al ver un post?", options: [
    { value: "dm", label: "Escribirme por mensaje directo" }, { value: "link", label: "Entrar al link de mi perfil" }, { value: "whatsapp", label: "Escribirme por WhatsApp" }, { value: "visita", label: "Visitar el local" }, { value: "seguir", label: "Seguirme y guardar el post" }] },
  { id: "ctaDetail", section: "objetivo", type: "text", label: "Dato para esa acción (WhatsApp, dirección, horario…)", help: "Aparece solo si lo cargás acá. Si lo dejás vacío, los textos no lo inventan.", when: (a) => ["whatsapp", "visita", "link"].includes(String(a.cta)) },

  { id: "colorPrimary", section: "marca", type: "color", required: true, label: "Color principal", default: "#4f46e5" },
  { id: "colorAccent", section: "marca", type: "color", label: "Color secundario", default: "#f59e0b" },
  { id: "colorBg", section: "marca", type: "color", label: "Color de fondo", default: "#ffffff" },
  { id: "colorText", section: "marca", type: "color", label: "Color del texto", default: "#1c1917" },
  { id: "font", section: "marca", type: "choice", required: true, label: "Tipografía", default: "Archivo", options: ["Archivo", "Inter", "Poppins", "Montserrat", "Playfair Display", "Lora", "Bebas Neue"].map((f) => ({ value: f, label: f })) },
  { id: "bgStyle", section: "marca", type: "choice", required: true, label: "Fondo de las imágenes", default: "color", options: [{ value: "color", label: "Color liso de la marca" }, { value: "gradient", label: "Degradé" }, { value: "photo", label: "Mis fotos" }] },
  { id: "logo", section: "marca", type: "text", label: "Logo (opcional)", help: "En la app se sube el archivo; en la terminal, la ruta a un PNG o SVG." },

  { id: "tone", section: "voz", type: "multi", required: true, label: "¿Cómo suena tu marca? (hasta 3)", options: ["cercano", "profesional", "divertido", "elegante", "directo", "educativo", "inspirador"].map((v) => ({ value: v, label: v })) },
  { id: "address", section: "voz", type: "choice", required: true, label: "¿Cómo le hablás a la gente?", default: "vos", options: [{ value: "vos", label: "De vos (voseo)" }, { value: "tu", label: "De tú" }, { value: "usted", label: "De usted" }] },
  { id: "emoji", section: "voz", type: "choice", required: true, label: "Emojis en los textos", default: "pocos", options: [{ value: "nunca", label: "Nunca" }, { value: "pocos", label: "Pocos (1 o 2)" }, { value: "muchos", label: "Libremente" }] },
  { id: "wordsUse", section: "voz", type: "text", label: "Palabras que usás seguido", placeholder: "rico, casero, de la casa" },
  { id: "wordsAvoid", section: "voz", type: "text", label: "Palabras que nunca dirías", placeholder: "barato, oferta imperdible" },
  { id: "samples", section: "voz", type: "longtext", label: "Pegá 2 o 3 textos tuyos (opcional)", help: "Captions de Instagram, mensajes a clientes… Es lo que mejor enseña tu voz." },

  { id: "showPrices", section: "reglas", type: "bool", label: "¿Se pueden mostrar precios en las publicaciones?", default: false },
  { id: "showDiscounts", section: "reglas", type: "bool", label: "¿Se pueden anunciar descuentos y promociones?", default: false },
  { id: "showStock", section: "reglas", type: "bool", label: "¿Se puede mencionar stock («últimas unidades»)?", default: false },
  { id: "regulated", section: "reglas", type: "choice", required: true, label: "¿Tu rubro tiene reglas especiales?", default: "no", options: [{ value: "no", label: "No" }, { value: "salud", label: "Salud o bienestar" }, { value: "finanzas", label: "Finanzas o seguros" }, { value: "alimentos", label: "Alimentos (alérgenos, propiedades)" }, { value: "otro", label: "Otro" }] },
  { id: "forbidden", section: "reglas", type: "longtext", label: "Cosas que nunca hay que decir o mostrar", help: "Promesas, comparaciones con otras marcas, temas sensibles…" },

  { id: "catalog", section: "catalogo", type: "choice", required: true, label: "¿De dónde saco los datos de tus productos o servicios?", default: "none", options: [
    { value: "none", label: "No tengo (hablamos de temas y consejos)" }, { value: "file", label: "Un archivo CSV o JSON" }, { value: "google-sheet", label: "Una planilla de Google Sheets" }] },
  { id: "catalogSource", section: "catalogo", type: "text", required: true, label: "Ruta del archivo o link de la planilla publicada", help: "En Sheets: Archivo > Compartir > Publicar en la web > CSV. Guía en Ayuda.", when: (a) => a.catalog === "file" || a.catalog === "google-sheet" },

  { id: "perWeek", section: "cadencia", type: "number", required: true, label: "¿Cuántas publicaciones por semana?", default: "4", help: "Más vale pocas y constantes. Entre 3 y 5 es un buen comienzo." },
  { id: "formats", section: "cadencia", type: "multi", required: true, label: "¿Qué formatos querés usar?", default: ["carousel", "image", "story"], options: [{ value: "reel", label: "Reels" }, { value: "carousel", label: "Carruseles" }, { value: "image", label: "Imágenes" }, { value: "story", label: "Historias" }] },
  { id: "timezone", section: "cadencia", type: "choice", required: true, label: "Zona horaria", default: "America/Argentina/Buenos_Aires", options: TIMEZONES },
  { id: "slots", section: "cadencia", type: "slots", required: true, label: "Horarios sugeridos de publicación", default: ["09:00", "13:00", "20:00"], help: "Formato 24 h. Se usan para sugerir cuándo programar." },
];

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const asList = (v: Answers[string]): string[] => (Array.isArray(v) ? v : typeof v === "string" && v ? v.split(/[,\s]+/).filter(Boolean) : []);
export const visible = (q: Question, a: Answers): boolean => !q.when || q.when(a);

/** Answers with defaults filled in. */
export const withDefaults = (a: Answers): Answers => {
  const out: Answers = { ...a };
  for (const q of QUESTIONS) if (out[q.id] === undefined && q.default !== undefined) out[q.id] = q.default;
  return out;
};

/** Spanish error per question id; empty when the answers are good. */
export function validate(input: Answers): Record<string, string> {
  const a = withDefaults(input);
  const errors: Record<string, string> = {};
  for (const q of QUESTIONS) {
    if (!visible(q, a)) continue;
    const v = a[q.id];
    const empty = v === undefined || v === "" || (Array.isArray(v) && !v.length);
    if (empty) { if (q.required) errors[q.id] = "Completá este dato."; continue; }
    if (q.type === "color" && !/^#[0-9a-fA-F]{6}$/.test(String(v))) errors[q.id] = "Color inválido (ej. #4f46e5).";
    if (q.type === "choice" && !q.options?.some((o) => o.value === v)) errors[q.id] = "Elegí una de las opciones.";
    if (q.type === "multi" && !asList(v).every((x) => q.options?.some((o) => o.value === x))) errors[q.id] = "Opción inválida.";
    if (q.type === "number" && !(Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 21)) errors[q.id] = "Un número entre 1 y 21.";
    if (q.type === "slots" && !asList(v).every((s) => HHMM.test(s))) errors[q.id] = "Horarios en formato 24 h, como 09:00 13:00.";
  }
  if (!errors.tone && asList(a.tone).length > 3) errors.tone = "Elegí hasta 3.";
  if (a.timezone && !isTimezone(String(a.timezone))) errors.timezone = "Zona horaria inválida.";
  return errors;
}

const L = (a: Answers, id: string): string => String(a[id] ?? "").trim();
const optLabel = (id: string, value: string): string => QUESTIONS.find((q) => q.id === id)?.options?.find((o) => o.value === value)?.label ?? value;
const yes = (v: Answers[string]) => v === true || v === "si";

/** Everything the wizard writes, keyed by file path under config/. Deterministic. */
export function buildFiles(input: Answers): Record<string, string> {
  const a = withDefaults(input);
  const formats = asList(a.formats);
  const slots = asList(a.slots).sort();
  const adapter = String(a.catalog);
  const config = {
    business: { name: L(a, "name"), sector: L(a, "sector"), handle: L(a, "handle").replace(/^@/, ""), website: L(a, "website"), country: L(a, "country") },
    timezone: L(a, "timezone"), slots, postsPerWeek: Number(a.perWeek), formats,
    catalog: { adapter, options: adapter === "none" ? {} : { source: L(a, "catalogSource") } },
    rules: { showPrices: yes(a.showPrices), showDiscounts: yes(a.showDiscounts), showStock: yes(a.showStock) },
  };
  const brand = { colors: { primary: L(a, "colorPrimary"), accent: L(a, "colorAccent") || L(a, "colorPrimary"), background: L(a, "colorBg"), text: L(a, "colorText") }, font: L(a, "font"), background: L(a, "bgStyle"), logo: L(a, "logo") || null };

  const business = `# Negocio

- **Nombre:** ${L(a, "name")}
- **Rubro:** ${L(a, "sector")}
- **Instagram:** ${L(a, "handle") ? "@" + L(a, "handle").replace(/^@/, "") : "(sin cargar)"}
- **Sitio:** ${L(a, "website") || "(sin cargar)"}
- **Lugar:** ${L(a, "country") || "(sin cargar)"}

## Qué ofrece
${L(a, "offer")}

## A quién le habla
${L(a, "audience")}

## Objetivo principal
${optLabel("goal", L(a, "goal"))}. Acción que se le pide a la gente: ${optLabel("cta", L(a, "cta"))}${L(a, "ctaDetail") ? ` (${L(a, "ctaDetail")})` : ""}.
`;

  const voice = `# voice.md

Lo leen todas las skills antes de escribir. Editalo cuando quieras.

## Quién soy
- **Nombre:** ${L(a, "name")}
- **Usuario:** ${L(a, "handle") || "(sin cargar)"}
- **Qué hago, en una frase:** ${L(a, "sector")}. ${L(a, "offer").split("\n")[0]}
- **A quién le hablo:** ${L(a, "audience")}

## Cómo sueno
- **Tono:** ${asList(a.tone).join(", ")}
- **Trato:** ${optLabel("address", L(a, "address"))}
- **Emojis:** ${optLabel("emoji", L(a, "emoji"))}
- **Palabras que uso:** ${L(a, "wordsUse") || "(sin cargar)"}
- **Palabras que nunca digo:** ${L(a, "wordsAvoid") || "(sin cargar)"}

## Textos míos que suenan como yo
${L(a, "samples") || "(sin cargar: pegá 2 o 3 y pedile a tu agente «actualizá mi voice.md con estos textos»)"}
`;

  const regulatedNote: Record<string, string> = {
    salud: "No prometer curas ni resultados. No dar consejos médicos. Agregar «consultá a un profesional» cuando corresponda.",
    finanzas: "No prometer rendimientos ni ganancias. No dar asesoramiento financiero. Aclarar condiciones cuando se mencionen.",
    alimentos: "No afirmar propiedades saludables ni «sin alérgenos» sin que esté confirmado. Mencionar alérgenos solo si están cargados.",
    otro: "Rubro con reglas propias: revisar cada texto con cuidado antes de aprobarlo.",
  };
  const rules = `# rules.md

Reglas duras: el planificador y las skills no las rompen y avisan si un texto las incumple.

- **Precios en publicaciones:** ${yes(a.showPrices) ? "permitidos solo si salen de los datos cargados" : "NUNCA (ni en imagen, video ni texto)"}
- **Descuentos y promociones:** ${yes(a.showDiscounts) ? "permitidos solo si están cargados con fecha" : "NUNCA se anuncian"}
- **Stock («últimas unidades»):** ${yes(a.showStock) ? "permitido solo con dato real" : "NUNCA se menciona"}
- **Datos inventados:** nunca se inventan precios, plazos de entrega, fechas, cifras ni testimonios. Si falta el dato, no se dice.
${a.regulated !== "no" ? `- **Rubro regulado (${optLabel("regulated", L(a, "regulated"))}):** ${regulatedNote[L(a, "regulated")] ?? regulatedNote.otro}\n` : ""}
## Cosas que nunca se dicen ni se muestran
${L(a, "forbidden") || "(nada cargado todavía)"}

## Aprobación
Todo se crea como borrador. Se programa solo con un sí explícito y una fecha. Nunca se publica sin pasar por esa confirmación.
`;

  const perFormat = formats.map((f) => optLabel("formats", f)).join(", ");
  const plan = `# Plan de contenido

- **Objetivo:** ${optLabel("goal", L(a, "goal"))}
- **Ritmo:** ${a.perWeek} publicaciones por semana
- **Formatos:** ${perFormat}
- **Horarios sugeridos (${L(a, "timezone")}):** ${slots.join(", ")}
- **Fuente de datos:** ${optLabel("catalog", adapter)}

## Reglas del ritmo
- No repetir el mismo tema ni el mismo producto dos veces seguidas.
- Alternar formatos; no dos publicaciones del mismo formato consecutivas si hay más de uno elegido.
- Todo empieza como borrador.
`;

  return {
    "config/planner.config.json": JSON.stringify(config, null, 2) + "\n",
    "config/brand.json": JSON.stringify(brand, null, 2) + "\n",
    "config/business.md": business,
    "config/voice.md": voice,
    "config/rules.md": rules,
    "config/plan.md": plan,
  };
}
