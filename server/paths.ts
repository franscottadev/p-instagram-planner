import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Where things live. The code and its read-only assets (ui/dist, docs/, render/) are in APP_DIR; the person's data
// (database, config, renders, .env) is under HOME_DIR. Both default to the project folder, so `npm start` behaves as always;
// the desktop app points PLANNER_HOME at the OS data folder and PLANNER_APP_DIR at its own package.
export const APP_DIR = resolve(process.env.PLANNER_APP_DIR || fileURLToPath(new URL("..", import.meta.url)));
export const HOME_DIR = resolve(process.env.PLANNER_HOME || process.cwd());
export const DATA_DIR = join(HOME_DIR, "data");
export const CONFIG_DIR = join(HOME_DIR, "config");
export const OUT_DIR = join(DATA_DIR, "out");
export const DB_FILE = join(DATA_DIR, "planner.db");
export const ENV_PATH = process.env.ENV_FILE || join(HOME_DIR, ".env");

export const appPath = (...p: string[]): string => join(APP_DIR, ...p);
export const homePath = (...p: string[]): string => join(HOME_DIR, ...p);
export const configPath = (...p: string[]): string => join(CONFIG_DIR, ...p);
