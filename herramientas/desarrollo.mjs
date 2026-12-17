import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const compilador = spawn(process.execPath, [require.resolve("typescript/bin/tsc"), "--watch", "--preserveWatchOutput"], { stdio: "inherit" });
process.on("exit", () => compilador.kill());
for (const senal of ["SIGINT", "SIGTERM"]) {
  process.on(senal, () => { compilador.kill(); process.exit(0); });
}
await import("./servidor-local.mjs");
