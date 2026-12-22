// The brand the wizard writes to config/brand.json. Templates get it as CSS variables. Pure.
export type Brand = {
  colors: { primary: string; accent: string; background: string; text: string };
  font: string;
  background: "color" | "gradient" | "photo";
  logo: string | null;
};

export const DEFAULT_BRAND: Brand = { colors: { primary: "#4f46e5", accent: "#f59e0b", background: "#ffffff", text: "#1c1917" }, font: "Inter", background: "color", logo: null };
