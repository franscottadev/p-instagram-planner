// Step-by-step setup guides for the external services, as data. The UI renders them (stepper, illustrated "where is it" panel,
// live format check); tests check they are complete. Pure. Menu names of third-party sites change: panels are schematic.
export type MockRow = { label: string; highlight?: boolean };
export type Mock = { window: string; rows: MockRow[]; note: string };
export type Check = { kind: "digits"; min: number; max: number } | { kind: "prefix"; prefix: string } | { kind: "min"; length: number } | { kind: "slug" };
export type Step =
  | { id: string; type: "info"; title: string; body: string; link?: { url: string; label: string }; confirm: string; help?: string; mock?: Mock }
  | { id: string; type: "field"; title: string; body: string; key: string; label: string; secret: boolean; check: Check; hint: string; link?: { url: string; label: string }; mock: Mock };
export type GuideId = "instagram" | "media";
export type Guide = { id: GuideId; name: string; why: string; optional?: boolean; help: string; steps: Step[] };

export const GUIDES: Guide[] = [
  {
    id: "media", name: "Hosting de imágenes (Cloudinary)", help: "hosting-media",
    why: "Instagram descarga cada imagen o video de una dirección pública de internet. Cloudinary las guarda por vos (plan gratuito).",
    steps: [
      { id: "account", type: "info", title: "Creá tu cuenta en Cloudinary", body: "Registrate (es gratis). Cuando termines vas a ver el panel principal, llamado Dashboard.", link: { url: "https://cloudinary.com/users/register_free", label: "Abrir Cloudinary" }, confirm: "Ya estoy en mi Dashboard" },
      { id: "cloud", type: "field", title: "Copiá el Cloud name", body: "En el Dashboard, arriba, aparece el nombre de tu «cloud». Copialo y pegalo acá.", key: "CLOUDINARY_CLOUD_NAME", label: "Cloud name", secret: false, check: { kind: "slug" }, hint: "Letras, números y guiones, sin espacios. Ej: dxyz123abc",
        mock: { window: "Cloudinary · Dashboard", note: "Cloud name", rows: [{ label: "Cloud name", highlight: true }, { label: "API Key" }, { label: "API Secret" }] } },
      { id: "key", type: "field", title: "Copiá la API key", body: "En el mismo Dashboard, buscá «API Keys» (o Settings > API Keys). Copiá la clave.", key: "CLOUDINARY_API_KEY", label: "API key", secret: false, check: { kind: "digits", min: 12, max: 18 }, hint: "Es un número largo, de unos 15 dígitos.",
        mock: { window: "Cloudinary · API Keys", note: "API Key", rows: [{ label: "Cloud name" }, { label: "API Key", highlight: true }, { label: "API Secret" }] } },
      { id: "secret", type: "field", title: "Copiá el API secret", body: "Está junto a la API key (hay que apretar el ojo para mostrarlo). Es privado: no lo compartas con nadie.", key: "CLOUDINARY_API_SECRET", label: "API secret", secret: true, check: { kind: "min", length: 20 }, hint: "Mezcla de letras y números, de unos 27 caracteres.",
        mock: { window: "Cloudinary · API Keys", note: "API Secret (privado)", rows: [{ label: "Cloud name" }, { label: "API Key" }, { label: "API Secret", highlight: true }] } },
    ],
  },
  {
    id: "instagram", name: "Instagram (Composio)", help: "composio",
    why: "Composio se conecta a tu Instagram con tu permiso y publica los posts programados. Sin esto igual podés armar y programar, pero no sale nada.",
    steps: [
      { id: "pro", type: "info", title: "Tu Instagram tiene que ser profesional", body: "La cuenta debe ser Empresa o Creador y estar vinculada a una Página de Facebook. Si no lo está, seguí la guía y volvé.", help: "instagram-cuenta", confirm: "Mi cuenta ya es profesional y está vinculada a una Página",
        mock: { window: "Instagram · Configuración", note: "Tipo de cuenta", rows: [{ label: "Tipo de cuenta y herramientas", highlight: true }, { label: "Página de Facebook vinculada", highlight: true }, { label: "Privacidad" }] } },
      { id: "account", type: "info", title: "Creá tu cuenta en Composio", body: "Registrate en Composio. Tiene plan gratuito.", link: { url: "https://composio.dev", label: "Abrir Composio" }, confirm: "Ya entré a mi panel de Composio" },
      { id: "apikey", type: "field", title: "Copiá tu API key de Composio", body: "En la configuración de tu proyecto hay una API key. Copiala y pegala acá. Es secreta.", key: "COMPOSIO_API_KEY", label: "Composio API key", secret: true, check: { kind: "min", length: 16 }, hint: "Cadena larga de letras y números, sin espacios.",
        mock: { window: "Composio · Settings", note: "API Key", rows: [{ label: "Project name" }, { label: "API Key", highlight: true }, { label: "Webhooks" }] } },
      { id: "connect", type: "info", title: "Conectá tu Instagram", body: "En Composio buscá la integración «Instagram», elegí conectar una cuenta y autorizá con tu usuario. Te va a pedir permisos de publicación.", confirm: "Ya conecté mi Instagram",
        mock: { window: "Composio · Integraciones", note: "Conectar", rows: [{ label: "Instagram", highlight: true }, { label: "Estado: Conectado" }] } },
      { id: "userid", type: "field", title: "Copiá el user ID de la conexión", body: "Es el identificador del usuario con el que quedó creada la conexión. Si no elegiste otro, suele ser «default».", key: "COMPOSIO_USER_ID", label: "Composio user ID", secret: false, check: { kind: "min", length: 2 }, hint: "Texto corto, a menudo «default».",
        mock: { window: "Composio · Connected accounts", note: "User ID", rows: [{ label: "Instagram · Activa" }, { label: "User ID", highlight: true }] } },
      { id: "igid", type: "field", title: "Copiá el ID de tu cuenta de Instagram", body: "Es un número largo. Ejecutá en Composio la acción de Instagram «Get user info» y copiá el campo id.", key: "INSTAGRAM_BUSINESS_ACCOUNT_ID", label: "ID de la cuenta de Instagram", secret: false, check: { kind: "digits", min: 8, max: 20 }, hint: "Solo números, entre 8 y 20 dígitos.",
        mock: { window: "Composio · Respuesta de la acción", note: "id", rows: [{ label: "username: tunegocio" }, { label: "id", highlight: true }, { label: "followers_count" }] } },
    ],
  },
];

export type CheckResult = { level: "empty" | "ok" | "warn"; message: string };

/** Live feedback while pasting a value. Never blocks (formats change): "warn" asks the person to double check. */
export function checkValue(check: Check, raw: string): CheckResult {
  const v = raw.trim();
  if (!v) return { level: "empty", message: "" };
  if (/\s/.test(v)) return { level: "warn", message: "Tiene espacios: revisá que hayas copiado solo el valor." };
  switch (check.kind) {
    case "digits": return /^\d+$/.test(v) && v.length >= check.min && v.length <= check.max ? { level: "ok", message: "Se ve bien." } : { level: "warn", message: `Suele ser solo números (${check.min} a ${check.max} dígitos).` };
    case "prefix": return v.startsWith(check.prefix) ? { level: "ok", message: "Se ve bien." } : { level: "warn", message: `Suele empezar con ${check.prefix}` };
    case "min": return v.length >= check.length ? { level: "ok", message: "Se ve bien." } : { level: "warn", message: "Parece demasiado corto." };
    case "slug": return /^[A-Za-z0-9_-]{3,}$/.test(v) ? { level: "ok", message: "Se ve bien." } : { level: "warn", message: "Solo letras, números, guiones y guion bajo." };
  }
}

export const guideOf = (id: string): Guide | undefined => GUIDES.find((g) => g.id === id);
export const fieldSteps = (g: Guide) => g.steps.filter((s): s is Extract<Step, { type: "field" }> => s.type === "field");
