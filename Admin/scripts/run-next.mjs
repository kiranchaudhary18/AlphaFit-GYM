import { copyFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const localEnvPath = resolve(appDirectory, ".env.local");
const exampleEnvPath = resolve(appDirectory, ".env.local.example");
const isBuild = process.argv[2] === "build";

if (!isBuild && !existsSync(localEnvPath)) {
  copyFileSync(exampleEnvPath, localEnvPath);
  console.info("Created Admin/.env.local from .env.local.example.");
}

const nextCliPath = resolve(appDirectory, "node_modules/next/dist/bin/next");
const result = spawnSync(process.execPath, [nextCliPath, ...process.argv.slice(2)], {
  cwd: appDirectory,
  env: process.env,
  stdio: "inherit",
});

if (result.error) {
  throw result.error;
}

process.exitCode = result.status ?? 1;
