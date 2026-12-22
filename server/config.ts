import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { DEFAULT_CONFIG, parseConfig, type PlannerConfig } from "../core/config.ts";
import { configure } from "../core/settings.ts";
import { configPath } from "./paths.ts";

export const CONFIG_FILE = configPath("planner.config.json");

/** Reads the config (defaults when the wizard has not run) and applies timezone and slots to the pure modules. */
export function loadConfig(file = CONFIG_FILE): PlannerConfig {
  const parsed = existsSync(file) ? parseConfig(readFileSync(file, "utf8")) : DEFAULT_CONFIG;
  if ("error" in parsed) throw new Error(parsed.error);
  configure({ timezone: parsed.timezone, slots: parsed.slots });
  return parsed;
}

export function saveConfig(config: PlannerConfig, file = CONFIG_FILE): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
}
