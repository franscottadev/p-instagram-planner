import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

// First run: build the UI once so `npm start` works right after `npm install`.
if (!existsSync("ui/dist/index.html")) {
  console.log("Preparando la interfaz (solo la primera vez)...");
  execFileSync("npx", ["vite", "build"], { stdio: "inherit" });
}
